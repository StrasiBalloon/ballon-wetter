import { J, DB, session, body, rnd, sha, trackOk, logEv, getUser, sendMail, mailReady, payEmail, tooMany, isAdmin, seeOf } from '../../../lib/auth.js';
import { finishRide } from '../../../lib/trackdone.js';
import { no, TK, rkey, bkey, okId, pointsSince, putRide, putBlock, decPath, cleanPlan, pubRide, nachRec, ownerCheck, typeOf, akey, putAna, withAna, pilotOf, actList, actSet, actDrop, bookList, bookAdd, bookDrop, pidOf, archAdd, archDrop } from '../../../lib/track.js';
/* Live-Tracking «Fahrt verfolgen» – für alle Konten mit Zugang (trackOk). Sichtbar sind nur die Fahrten, die seeOf erlaubt (eigene; Team/Admin alle;
   «Meine Piloten» ausserhalb der Testphase);
   ändern darf nur, wer sie angelegt hat. Ohne Konto sieht man eine einzelne Fahrt nur über ihren Ansichts-Link (view.js).
   GET               → { rides } (Übersicht) · GET ?live=1 → { live: Anzahl gerade sendender Fahrten }
   GET ?ride=&since= → { ride, pts } (nur Punkte mit Laufnummer > since)
   GET ?ride=&plan=1 → { trip } Planung (gespeicherte Fahrt) des SENDENDEN, die beim Anlegen zugeordnet wurde – nur diese eine, nur die Modelldaten
   POST { action:'ana', id, ana } → Analyse des sendenden Geräts (Planung, Modelle, Strasi, Wind) – nur der Sender
   POST { action:'learn', id, rec } → Lerneintrag für das Strasi-Modell, laufend während der Fahrt AKTUALISIERT (gleicher Schlüssel nach:<Sender>:live<id>,
        Zähler ver, nie addiert) – so lernt tools/learn.js auch aus abgebrochenen Fahrten, jede Fahrt zählt einmal. Nur der Sender (eine Quelle je Fahrt).
   POST { action: create | update | token | land | end | arch | del, … } */
const NO = () => no('track', 403);
async function gate(request, env) {
  const s = await session(request, env);
  if (!s) return { res: no('login', 401) };
  if (!(await trackOk(env, s.email, s.u))) return { res: NO() };
  return { s };
}
/* Fahrten für die Übersicht: aktive und vor höchstens 48 h beendete aus dem Index tidx:act, dazu die neusten 20 aus dem eigenen Fahrtenbuch.
   Kein Durchsuchen aller Fahrten – wächst mit der Zahl gleichzeitiger Fahrten, nicht mit der Zahl der Nutzer. */
async function all(env, email, see) {
  const kv = DB(env), ids = new Set(), out = [], okO = ownerCheck(env, trackOk);
  for (const x of await actList(kv)) ids.add(x.id); if (email) for (const id of (await bookList(kv, email)).slice(-20)) ids.add(id);
  for (const id of ids) { const r = await kv.get(rkey(id), { type: 'json' }); if (!r) { await actDrop(kv, id); continue } if ((!see || see(r.owner)) && await okO(r.owner)) out.push(r) }
  return out;
}
const num = (v, a, b) => { v = +v; return isFinite(v) && v >= a && v <= b ? v : null };

export async function onRequestGet({ request, env }) {
  const g = await gate(request, env); if (g.res) return g.res; const s = g.s, see = seeOf(env, s.email, s.u);
  const u = new URL(request.url), id = u.searchParams.get('ride');
  /* leichter Abruf für den roten Hinweis am Reiter: wie viele Fahrten senden gerade (Spur jünger als 3 min, nicht beendet) */
  if (u.searchParams.get('live')) { const now = Date.now(), L = (await all(env, null, see)).filter(r => r.status !== 'ended' && r.last && now - r.last.t < 180000); return J({ live: L.length, who: L.map(r => ({ id: r.id, pilot: r.pilot || '', type: typeOf(r.type, r.kind) })) }) }
  if (!id) {
    const pc = {}, L = [];
    for (const r of await all(env, s.email, see)) { const p = pubRide(r, s.email); delete p.plan; delete p.drops; p.pid = pc[r.owner] || (pc[r.owner] = await pidOf(sha, r.owner)); L.push(p) }
    L.sort((a, b) => (b.t0 || b.created) - (a.t0 || a.created));
    return J(Object.assign({ rides: L, me: s.email }, isAdmin(env, s.email) ? { admin: true } : {}));
  }
  if (!okId(id)) return no('gone', 404);
  const r = await DB(env).get(rkey(id), { type: 'json' });
  if (!r || !see(r.owner) || !(isAdmin(env, s.email) || await trackOk(env, r.owner))) return no('gone', 404);
  if (u.searchParams.get('plan') === '1') {
    const t = r.trip ? await DB(env).get('trip:' + r.owner + ':' + r.trip, { type: 'json' }) : null;
    return J({ trip: t ? { id: t.id, title: t.title, kind: t.kind, created: t.created, last: t.last || null, t0: t.t0, t1: t.t1, site: t.site, set: t.set, sum: t.sum, path: t.path, vers: t.vers || [] } : null });
  }
  const since = Math.max(0, Math.floor(+u.searchParams.get('since') || 0));
  const pts = await pointsSince(DB(env), r, since), p = pubRide(r, s.email); p.pid = await pidOf(sha, r.owner);
  if (since > 0) delete p.plan;
  await withAna(DB(env), r, p, u.searchParams.get('ana'));
  return J({ ride: p, pts, now: Date.now() });
}

export async function onRequestPost({ request, env }) {
  const g = await gate(request, env); if (g.res) return g.res; const s = g.s, kv = DB(env), now = Date.now();
  const b = await body(request);
  if (b.action === 'create') {
    const mine = (await all(env)).filter(r => r.owner === s.email && r.status !== 'ended');
    if (mine.length >= TK.MAXACT) return no('maxact', 409);
    let plan = [], t0 = num(b.t0, now - 864e5, now + 30 * 864e5), title = String(b.title || '').trim().slice(0, 120), kind = ['hot', 'gas', 'alpen', 'weit', 'eco'].includes(b.kind) ? b.kind : (b.type === 'gas' ? 'gas' : 'hot');
    if (b.trip) {
      const t = await kv.get('trip:' + s.email + ':' + String(b.trip).replace(/[^a-f0-9]/g, ''), { type: 'json' });
      if (!t) return no('trip', 404);
      plan = cleanPlan(decPath(t.path)); if (t0 == null) t0 = t.t0; if (!title) title = t.title; kind = t.kind || kind;
    } else if (Array.isArray(b.plan)) plan = cleanPlan(b.plan);
    if (t0 == null) t0 = plan.length && plan[0].t ? plan[0].t : now;
    const r = { id: rnd(8), owner: s.email, pilot: pilotOf(s.u), title: title || 'Fahrt ' + new Date(t0).toISOString().slice(0, 10), kind, created: now, t0,
      type: null, status: 'plan', site: String(b.site || '').trim().slice(0, 80), plan, tz: /^[A-Za-z][A-Za-z0-9_+\-\/]{1,39}$/.test(String(b.tz || '')) ? String(b.tz) : null, trip: b.trip ? String(b.trip).replace(/[^a-f0-9]/g, '').slice(0, 16) : null, seq: 0, n: 0, tail: [], blk: [], rec: [], drops: [], arch: false };
    r.type = typeOf(b.type, kind);
    if (JSON.stringify(r).length > 80000) return no('plan', 413);
    await putRide(kv, r, now); await actSet(kv, r.id, r.owner, 0); await logEv(env, s.email, 'Fahrt verfolgen: angelegt', r.title);
    return J({ ok: true, id: r.id, ride: pubRide(r, s.email) });
  }
  const id = String(b.id || ''); if (!okId(id)) return no('gone', 404);
  const r = await kv.get(rkey(id), { type: 'json' });
  if (!r || !(await trackOk(env, r.owner))) return no('gone', 404);
  /* Der Betreiber darf eine fremde Fahrt nur löschen (Datenschutz, auf Anfrage) – mit Grund, protokolliert */
  const adminDel = r.owner !== s.email && b.action === 'del' && isAdmin(env, s.email);
  if (r.owner !== s.email && !adminDel) return no('owner', 403);
  if (adminDel) { const why = String(b.why || '').trim().slice(0, 200); if (why.length < 3) return no('why', 400); await logEv(env, s.email, 'Admin: fremde Fahrt gelöscht', (r.pilot || '') + ' · ' + id + ' · ' + why) }
  if (b.action === 'ana') {
    const a = b.ana && typeof b.ana === 'object' ? b.ana : null, txt = a ? JSON.stringify(a) : '';
    if (!a || txt.length > TK.MAXANA) return no('ana', 413);
    if (/@/.test(txt)) return no('ana', 400);
    const A = (await kv.get(akey(id), { type: 'json' })) || {}; A.at = now; A.ana = a; await putAna(kv, r, A, now); return J({ ok: true, at: now });
  }
  if (b.action === 'post') {
    /* Nachrechnung des sendenden Geräts nach dem Ende – einmal je Fahrt (Version), danach genau eine Zusammenfassungs-Mail an den Sender */
    if (r.status !== 'ended' && r.status !== 'landed') return no('early', 409);
    const res = await finishRide(env, kv, r, b.post, { getUser, sendMail, mailReady, payEmail, tooMany, origin: new URL(request.url).origin });
    return J(Object.assign({ ok: true }, res));
  }
  if (b.action === 'learn') {
    const k = 'nach:' + r.owner + ':live' + r.id, prev = await kv.get(k, { type: 'json' }), rec = nachRec(b.rec, r, now, prev);
    if (!rec) return no('ana', 400);
    if (JSON.stringify(rec).length > 200000) return no('ana', 413);
    await kv.put(k, JSON.stringify(rec)); const A = (await kv.get(akey(id), { type: 'json' })) || {}; A.learn = { at: now, n: rec.tracks[0].seg.length, ver: rec.ver }; await putAna(kv, r, A, now);
    if (!prev) await logEv(env, s.email, 'Fahrt verfolgen: Strasi lernt', r.title);
    return J({ ok: true, at: now, n: A.learn.n, ver: rec.ver });
  }
  if (b.action !== 'view') await logEv(env, s.email, 'Fahrt verfolgen: ' + String(b.action).slice(0, 10), r.title);
  if (b.action === 'del') {
    for (const [n] of r.blk || []) await kv.delete(bkey(id, n));
    { const k = 'nach:' + r.owner + ':live' + id, x = await kv.get(k, { type: 'json' }); if (x) { x.name = 'Live-Fahrt'; x.ride = null; await kv.put(k, JSON.stringify(x)) } } /* Lerneintrag bleibt nur als Vergleichswerte */
    await kv.delete(akey(id)); await kv.delete(rkey(id)); await actDrop(kv, id); await bookDrop(kv, r.owner, id); await archDrop(kv, r); return J({ ok: true, deleted: true });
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
  else if (b.action === 'view') {
    /* Ansichts-Link: zufälliger Schlüssel (160 Bit), gespeichert nur als Fingerabdruck. Ein neuer ersetzt den alten; er verfällt mit der Fahrt. */
    const key = id + '.' + rnd(20); r.view = await sha(key); r.viewAt = now; await putRide(kv, r, now);
    return J({ ok: true, key, ride: pubRide(r, s.email) });
  } else if (b.action === 'unview') { r.view = null; r.viewAt = null }
  else if (b.action === 'land') {
    if (!r.last) return no('nopos', 409);
    r.status = 'landed'; r.landed = { t: r.last.t, la: r.last.la, lo: r.last.lo, a: r.last.a, how: 'manuell' };
  } else if (b.action === 'end') { r.status = 'ended'; r.ended = now; r.dev = null; if (!r.landed && r.last) r.landed = { t: r.last.t, la: r.last.la, lo: r.last.lo, a: r.last.a, how: 'beendet' }
    /* Fahrtenbuch: jede beendete Fahrt bleibt dauerhaft – alle Punkte in voller Auflösung mit allen Feldern, Analyse und Nachrechnung.
       Höchstens TK.MAXBOOK je Konto; ist es voll, läuft die älteste Fahrt nach 30 Tagen ab (Hinweis an ihr und in der Antwort). */
    await actSet(kv, id, r.owner, now);
    if (r.n) { const book = await bookList(kv, s.email);
      if (!r.arch && !book.includes(id) && book.length >= TK.MAXBOOK) { const oid = book[0], o = await kv.get(rkey(oid), { type: 'json' });
        await bookDrop(kv, s.email, oid);
        if (o) { o.arch = false; o.note = 'Fahrtenbuch voll (' + TK.MAXBOOK + ' Fahrten) – diese älteste Fahrt wird am ' + new Date(now + TK.KEEP).toISOString().slice(0, 10) + ' gelöscht. Vorher als GPX/KML sichern, wenn du sie brauchst.';
          for (const [k] of o.blk || []) { const pts = await kv.get(bkey(oid, k), { type: 'json' }); if (pts) await putBlock(kv, o, { n: k, pts }, now) } { const A = await kv.get(akey(oid), { type: 'json' }); if (A) await putAna(kv, o, A, now) }
          o.landed = o.landed || (o.last ? { t: now } : null); await putRide(kv, o, now); await archDrop(kv, o); r.note = 'Fahrtenbuch voll: die älteste Fahrt «' + String(o.title || '').slice(0, 60) + '» läuft in 30 Tagen ab.' } }
      r.arch = true; await bookAdd(kv, s.email, id);
      for (const [k] of r.blk || []) { const pts = await kv.get(bkey(id, k), { type: 'json' }); if (pts) await putBlock(kv, r, { n: k, pts }, now) }
      { const A = await kv.get(akey(id), { type: 'json' }); if (A) await putAna(kv, r, A, now) }
      await archAdd(kv, r, await pidOf(sha, r.owner)) } }
  else if (b.action === 'reopen') { if (r.status === 'ended') { r.status = r.last ? 'landed' : 'plan'; r.ended = null; await actSet(kv, id, r.owner, 0); await archDrop(kv, r) } }
  else if (b.action === 'arch') {
    /* beendete Fahrten bleiben immer im Fahrtenbuch (ohne Ablauf) */
    r.arch = r.status === 'ended' ? true : !!b.on;
    /* Blöcke mit neuer Aufbewahrung (archiviert: ohne Ablauf) neu schreiben */
    for (const [n] of r.blk || []) { const pts = await kv.get(bkey(id, n), { type: 'json' }); if (pts) await putBlock(kv, r, { n, pts }, now) }
    { const A = await kv.get(akey(id), { type: 'json' }); if (A) await putAna(kv, r, A, now) }
  } else return no('action', 400);
  await putRide(kv, r, now);
  return J({ ok: true, ride: pubRide(r, s.email) });
}
