import { J, DB, session, body, rnd, sha, trackOk, logEv } from '../../../lib/auth.js';
import { TK, rkey, bkey, okId, pointsSince, putRide, putBlock, decPath, cleanPlan, pubRide, nachRec } from '../../../lib/track.js';
/* Live-Tracking «Fahrt verfolgen» – nur für die Konten in TRACK_USERS (trackOk). Beide sehen dieselben Fahrten; ändern darf nur, wer sie angelegt hat.
   GET               → { rides } (Übersicht)
   GET ?ride=&since= → { ride, pts } (nur Punkte mit Laufnummer > since)
   GET ?ride=&plan=1 → { trip } Planung (gespeicherte Fahrt) des SENDENDEN, die beim Anlegen zugeordnet wurde – nur diese eine, nur die Modelldaten
   POST { action:'learn', id, rec } → nach der Landung einmal je Fahrt ein Lerneintrag für das Strasi-Modell (darf jedes der beiden Konten auslösen)
   POST { action: create | update | token | land | end | arch | del, … } */
const NO = () => J({ error: true, code: 'track', reason: 'Kein Zugang' }, 403);
async function gate(request, env) {
  const s = await session(request, env);
  if (!s) return { res: J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401) };
  if (!trackOk(env, s.email)) return { res: NO() };
  return { s };
}
async function all(env) {
  const out = []; let cur;
  do { const l = await DB(env).list({ prefix: 'trk:', cursor: cur }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r && trackOk(env, r.owner)) out.push(r) } cur = l.list_complete ? null : l.cursor } while (cur);
  return out;
}
const num = (v, a, b) => { v = +v; return isFinite(v) && v >= a && v <= b ? v : null };

export async function onRequestGet({ request, env }) {
  const g = await gate(request, env); if (g.res) return g.res; const s = g.s;
  const u = new URL(request.url), id = u.searchParams.get('ride');
  if (!id) {
    const L = (await all(env)).map(r => { const p = pubRide(r, s.email); delete p.plan; delete p.drops; return p }).sort((a, b) => (b.t0 || b.created) - (a.t0 || a.created));
    return J({ rides: L, me: s.email });
  }
  if (!okId(id)) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
  const r = await DB(env).get(rkey(id), { type: 'json' });
  if (!r || !trackOk(env, r.owner)) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
  if (u.searchParams.get('plan') === '1') {
    const t = r.trip ? await DB(env).get('trip:' + r.owner + ':' + r.trip, { type: 'json' }) : null;
    return J({ trip: t ? { id: t.id, title: t.title, kind: t.kind, created: t.created, last: t.last || null, t0: t.t0, t1: t.t1, site: t.site, set: t.set, sum: t.sum, path: t.path, vers: t.vers || [] } : null, owner: r.ownerName || '' });
  }
  const since = Math.max(0, Math.floor(+u.searchParams.get('since') || 0));
  const pts = await pointsSince(DB(env), r, since), p = pubRide(r, s.email);
  if (since > 0) delete p.plan;
  return J({ ride: p, pts, now: Date.now() });
}

export async function onRequestPost({ request, env }) {
  const g = await gate(request, env); if (g.res) return g.res; const s = g.s, kv = DB(env), now = Date.now();
  const b = await body(request);
  if (b.action === 'create') {
    const mine = (await all(env)).filter(r => r.owner === s.email && r.status !== 'ended' && !r.arch);
    if (mine.length >= TK.MAXACT) return J({ error: true, reason: 'Höchstens ' + TK.MAXACT + ' offene Fahrten – bitte zuerst eine beenden oder löschen' }, 409);
    let plan = [], t0 = num(b.t0, now - 864e5, now + 30 * 864e5), title = String(b.title || '').trim().slice(0, 120), kind = ['hot', 'gas', 'alpen', 'weit', 'eco'].includes(b.kind) ? b.kind : 'hot';
    if (b.trip) {
      const t = await kv.get('trip:' + s.email + ':' + String(b.trip).replace(/[^a-f0-9]/g, ''), { type: 'json' });
      if (!t) return J({ error: true, reason: 'Gespeicherte Fahrt nicht gefunden' }, 404);
      plan = cleanPlan(decPath(t.path)); if (t0 == null) t0 = t.t0; if (!title) title = t.title; kind = t.kind || kind;
    } else if (Array.isArray(b.plan)) plan = cleanPlan(b.plan);
    if (t0 == null) t0 = plan.length && plan[0].t ? plan[0].t : now;
    const r = { id: rnd(8), owner: s.email, ownerName: ((s.u.vorname || '') + ' ' + (s.u.name || '')).trim().slice(0, 80), title: title || 'Fahrt ' + new Date(t0).toISOString().slice(0, 10), kind, created: now, t0,
      status: 'plan', plan, trip: b.trip ? String(b.trip).replace(/[^a-f0-9]/g, '').slice(0, 16) : null, seq: 0, n: 0, tail: [], blk: [], rec: [], drops: [], arch: false };
    if (JSON.stringify(r).length > 80000) return J({ error: true, reason: 'Geplante Bahn zu gross' }, 413);
    await putRide(kv, r, now); await logEv(env, s.email, 'Fahrt verfolgen: angelegt', r.title);
    return J({ ok: true, id: r.id, ride: pubRide(r, s.email) });
  }
  const id = String(b.id || ''); if (!okId(id)) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
  const r = await kv.get(rkey(id), { type: 'json' });
  if (!r || !trackOk(env, r.owner)) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
  if (b.action === 'learn') {
    if (r.status !== 'landed' && r.status !== 'ended') return J({ error: true, reason: 'Lernen erst nach der Landung' }, 409);
    if (r.learned) return J({ ok: true, already: true, at: r.learned });
    const rec = nachRec(b.rec, r, now); if (!rec) return J({ error: true, reason: 'Keine auswertbaren Abschnitte' }, 400);
    if (JSON.stringify(rec).length > 200000) return J({ error: true, reason: 'Lerneintrag zu gross' }, 413);
    await kv.put('nach:' + r.owner + ':' + rec.id, JSON.stringify(rec)); r.learned = now; await putRide(kv, r, now);
    await logEv(env, s.email, 'Fahrt verfolgen: gelernt', r.title);
    return J({ ok: true, at: now, n: rec.tracks[0].seg.length });
  }
  if (r.owner !== s.email) return J({ error: true, reason: 'Nur wer die Fahrt angelegt hat, kann sie ändern' }, 403);
  await logEv(env, s.email, 'Fahrt verfolgen: ' + String(b.action).slice(0, 10), r.title);
  if (b.action === 'del') {
    for (const [n] of r.blk || []) await kv.delete(bkey(id, n));
    await kv.delete(rkey(id)); return J({ ok: true, deleted: true });
  }
  if (b.action === 'update') {
    if (b.title != null) r.title = String(b.title).trim().slice(0, 120) || r.title;
    const t0 = num(b.t0, now - 864e5, now + 30 * 864e5); if (t0 != null) r.t0 = t0;
    if (b.note != null) r.note = String(b.note).slice(0, 300);
  } else if (b.action === 'token') {
    /* Geräte-Token: wird genau einmal angezeigt, gespeichert ist nur der Fingerabdruck. Ein neues Token ersetzt das alte. */
    const tok = id + '.' + rnd(20); r.dev = await sha(tok); await putRide(kv, r, now);
    return J({ ok: true, token: tok });
  } else if (b.action === 'untoken') { r.dev = null }
  else if (b.action === 'land') {
    if (!r.last) return J({ error: true, reason: 'Noch keine Position – keine Landung zu melden' }, 409);
    r.status = 'landed'; r.landed = { t: r.last.t, la: r.last.la, lo: r.last.lo, a: r.last.a, how: 'manuell' };
  } else if (b.action === 'end') { r.status = 'ended'; r.ended = now; r.dev = null; if (!r.landed && r.last) r.landed = { t: r.last.t, la: r.last.la, lo: r.last.lo, a: r.last.a, how: 'beendet' } }
  else if (b.action === 'reopen') { if (r.status === 'ended') { r.status = r.last ? 'landed' : 'plan'; r.ended = null } }
  else if (b.action === 'arch') {
    r.arch = !!b.on;
    /* Blöcke mit neuer Aufbewahrung (archiviert: ohne Ablauf) neu schreiben */
    for (const [n] of r.blk || []) { const pts = await kv.get(bkey(id, n), { type: 'json' }); if (pts) await putBlock(kv, r, { n, pts }, now) }
  } else return J({ error: true, reason: 'unbekannte Aktion' }, 400);
  await putRide(kv, r, now);
  return J({ ok: true, ride: pubRide(r, s.email) });
}
