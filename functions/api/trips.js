import { J, DB, session, body, planOf, rnd, logEv } from '../../lib/auth.js';
import { tabOk } from '../../lib/plans.js';
import { rkey, bkey, akey, actList, actDrop, bookList, bookDrop, archDrop } from '../../lib/track.js';
import { kShr, kIdx } from '../../lib/share.js';
/* Reiter, die nicht zum Paket gehören (z. B. Alpen/Gas/Eco in «Aufwind»): gesicherte Fahrten bleiben lesbar (locked), Speichern, Neurechnen und Beobachten nur mit dem Paket */
const LOCKMSG = 'Gehört zu «Höhenflug» – mit Höhenflug wieder bearbeitbar.';
/* Gespeicherte Fahrten je Nutzer (KV: trip:<email>:<id>).
   Überwachte Fahrt: wird alle 12 Stunden neu gerechnet (GitHub-Aktion «Überwachung»); bei wesentlicher Änderung kommt eine E-Mail.
   Nach dem Fahrtag verschwindet sie von selbst – ausser sie liegt im Archiv (dann bleibt sie zum Nachrechnen).
   GET → { trips } · GET ?trk=<id> → { trk } (Spur der gefahrenen Fahrt) · POST { action: save | archive | watch | cancel | flown | del, … }
   cancel: Fahrt abgesagt (bleibt bis zum Fahrtag sichtbar unter «Abgesagt/Archiv», Überwachung aus) · flown: Kurzwerte der gefahrenen Spur aus dem Cockpit
   (Start, Landung, Strecke, grösste Höhe, Abstand zur geplanten Landung) – die Fahrt bleibt dann wie eine archivierte erhalten («Gefahren»). Keine Spur, nur Zahlen. */
const MAXA = 20, MAXARC = 200;
/* Arten beobachteter Fahrten; «region» = Standardfahrt ab einem Startplatz in einem Fenster (Auftrag David 16.12.2026) */
const KINDS = ['alpen', 'weit', 'eco', 'gas', 'region'];
const key = (email, id) => 'trip:' + email + ':' + id;
/* Spur einer gefahrenen Fahrt (aus dem Cockpit): eigener Eintrag ohne Ablauf, nur im Konto. Format «lat,lon,t,alt;Δ…» (1e-5°, s, m), höchstens MAXTRK Zeichen */
const tkey = (email, id) => 'tripk:' + email + ':' + id, MAXTRK = 24000, okTrk = x => typeof x === 'string' && x.length <= MAXTRK && /^-?\d+(,-?\d+){3}(;-?\d+(,-?\d+){3})*$/.test(x);
/* Ablauf: Ende des Fahrtags (Landung + 36 h Reserve), mindestens eine Stunde in der Zukunft */
const ttl = t => Math.max(3600, Math.round((t.t1 + 36 * 36e5 - Date.now()) / 1000));
const put = (env, t) => DB(env).put(key(t.email, t.id), JSON.stringify(t), t.arch || t.flown ? {} : { expirationTtl: ttl(t) });
async function list(env, email) {
  const out = []; let cur;
  do { const l = await DB(env).list({ prefix: 'trip:' + email + ':', cursor: cur }); for (const k of l.keys) { const t = await DB(env).get(k.name, { type: 'json' }); if (t) out.push(t) } cur = l.list_complete ? null : l.cursor } while (cur);
  return out.sort((a, b) => b.t0 - a.t0);
}
/* Schangnau = Räbloch (David 16.12.2026): beobachtete Fahrten mit dem alten Startplatz auf Räbloch umbiegen (beim Lesen, einmal gespeichert) */
export const RAEB = { id: 'raebloch', n: 'Räbloch', lat: 46.82093, lon: 7.84607 };
export function siteFix(t) { if (!t || !t.site || t.site.id !== 'schangnau') return false; Object.assign(t.site, RAEB, { g: t.site.g || 'Berg' }); if (/Schangnau/.test(t.title || '')) t.title = t.title.replace(/Schangnau/g, 'Räbloch'); return true }
const num = (v, a, b) => { v = +v; return isFinite(v) && v >= a && v <= b ? v : null };
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const tq = new URL(request.url).searchParams.get('trk'); if (tq) { const id = String(tq).replace(/[^a-f0-9]/g, ''); return J({ trk: id ? await DB(env).get(tkey(s.email, id)) : null }, 200, { 'cache-control': 'private, no-store' }) }
  const plan = planOf(env, s.u, s.email);
  const L = await list(env, s.email); for (const t of L) if (siteFix(t)) await put(env, t);
  return J({ trips: L.map(t => tabOk(plan, t.kind) ? t : Object.assign(t, { locked: true })), mail: !!(env.RESEND_KEY && env.MAIL_FROM) });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const b = await body(request);
  if (b.action === 'save') {
    if (planOf(env, s.u, s.email) === 'std') return J({ error: true, code: 'plan', reason: 'Fahrten speichern und beobachten gehört zu «Aufwind» und «Höhenflug».' }, 403);
    const x = b.trip || {}, t0 = num(x.t0, Date.now() - 864e5, Date.now() + 12 * 864e5), t1 = num(x.t1, t0 || 0, (t0 || 0) + 4 * 864e5);
    const site = x.site || {}, la = num(site.lat, -90, 90), lo = num(site.lon, -180, 180);
    if (KINDS.includes(x.kind) && !tabOk(planOf(env, s.u, s.email), x.kind)) return J({ error: true, code: 'plan', reason: LOCKMSG }, 403);
    if (!KINDS.includes(x.kind) || t0 == null || t1 == null || la == null || lo == null || !x.sum || typeof x.set !== 'object') return J({ error: true, reason: 'Fahrt unvollständig' }, 400);
    const t = { id: rnd(8), email: s.email, kind: x.kind, title: String(x.title || 'Fahrt').slice(0, 140), created: Date.now(), t0, t1, site: Object.assign({ id: String(site.id || '').slice(0, 40), n: String(site.n || '').slice(0, 80), lat: la, lon: lo, elev0: num(site.elev0, -100, 5000) || 500 }, /^(Tal|Berg|Eig|Fav)$/.test(String(site.g || '')) ? { g: site.g } : {}),
      set: x.set, sum: x.sum, path: String(x.path || '').slice(0, 20000), watch: b.watch !== false, arch: false, hist: [], runs: 0 };
    /* Go gegen die Systemempfehlung (Schritt Entscheidung): Stufe und Gründe, gekürzt */
    { const d = x.dec; if (d && d.v === 'go' && (d.lv === 1 || d.lv === 2)) t.dec = { v: 'go', lv: d.lv, why: (Array.isArray(d.why) ? d.why : []).slice(0, 4).map(w => String(w).slice(0, 200)), at: num(d.at, Date.now() - 7 * 864e5, Date.now() + 60000) || Date.now() } }
    t.vers = [{ at: t.created, sum: t.sum, path: t.path.slice(0, 8000), by: 'save' }];
    if (JSON.stringify(t).length > 60000) return J({ error: true, reason: 'Fahrt zu gross zum Speichern' }, 413);
    const all = await list(env, s.email);
    if (all.filter(q => !q.arch && !q.flown).length >= MAXA) return J({ error: true, reason: 'Höchstens ' + MAXA + ' laufende Fahrten – bitte zuerst eine löschen oder archivieren' }, 409);
    const dup = all.find(q => !q.arch && q.kind === t.kind && q.site.id === t.site.id && Math.abs(q.t0 - t.t0) < 60000);
    if (dup) { dup.watch = t.watch; dup.sum = t.sum; dup.set = t.set; dup.path = t.path; dup.title = t.title; dup.t1 = t.t1; dup.dec = t.dec || null; await put(env, dup); return J({ ok: true, id: dup.id, updated: true }) }
    await put(env, t); await logEv(env, s.email, 'Fahrt beobachten', t.title); return J({ ok: true, id: t.id });
  }
  const id = String(b.id || '').replace(/[^a-f0-9]/g, ''), t = id ? await DB(env).get(key(s.email, id), { type: 'json' }) : null;
  if (!t) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
  await logEv(env, s.email, 'Fahrt: ' + String(b.action).slice(0, 12) + (b.on != null ? (b.on ? ' ein' : ' aus') : ''), t.title);
  /* Löschen (Auftrag David 16.12.2026): alles zu dieser Fahrt – Plan und Überwachung, Kurzwerte, Spur, meteoblue-Momentaufnahme, Teilen-Links (gleicher Titel und Start),
     verknüpfte Live-Fahrten (Punkte, Analyse, Fahrtenbuch). Eine Live-Fahrt, die noch läuft, zuerst beenden. Nur der Eigentümer (Schlüssel mit seiner Adresse). */
  if (b.action === 'del') { const kv = DB(env), act = await actList(kv), rides = [];
    for (const rid of new Set((await bookList(kv, s.email)).concat(act.map(x => x.id)))) { const r = await kv.get(rkey(rid), { type: 'json' }).catch(() => null); if (r && r.owner === s.email && r.trip === id) rides.push(r) }
    if (rides.some(r => r.status === 'live' || r.status === 'landed')) return J({ error: true, code: 'running', reason: 'Die Fahrt läuft noch – zuerst im Cockpit «Fahrt beenden», dann löschen.' }, 409);
    for (const r of rides) { for (const [n] of r.blk || []) await kv.delete(bkey(r.id, n)); await kv.delete(akey(r.id)); await kv.delete(rkey(r.id)); await actDrop(kv, r.id); await bookDrop(kv, s.email, r.id); await archDrop(kv, r) }
    let cur; do { const l = await kv.list({ prefix: 'wxs:' + s.email + ':', cursor: cur }); for (const k of l.keys) if (k.name.endsWith(':' + id)) await kv.delete(k.name); cur = l.list_complete ? null : l.cursor } while (cur);
    cur = null; do { const l = await kv.list({ prefix: 'shrx:' + s.email + ':', cursor: cur }); for (const k of l.keys) { const x = await kv.get(k.name, { type: 'json' }).catch(() => null), sid = k.name.split(':').pop();
        if (x && x.title === t.title && Math.abs((+x.t0 || 0) - t.t0) < 60000) { await kv.delete(kShr(sid)); await kv.delete(kIdx(s.email, sid)) } } cur = l.list_complete ? null : l.cursor } while (cur);
    await kv.delete(tkey(s.email, id)); await kv.delete(key(s.email, id)); return J({ ok: true, deleted: true, rides: rides.length }) }
  if ((b.action === 'update' || (b.action === 'watch' && b.on)) && !tabOk(planOf(env, s.u, s.email), t.kind)) return J({ error: true, code: 'plan', reason: LOCKMSG }, 403);
  /* neu gerechnet (in der App, mit dem neusten Wetter): neuer Stand kommt als weitere Fassung dazu – die erste (gespeicherte) und die letzten fünf bleiben für den Vergleich */
  if (b.action === 'update') { if (!b.sum || typeof b.sum !== 'object') return J({ error: true, reason: 'Stand fehlt' }, 400);
    const v = { at: Date.now(), sum: b.sum, path: String(b.path || '').slice(0, 8000), by: 'user' }; if (JSON.stringify(v).length > 12000) return J({ error: true, reason: 'Stand zu gross' }, 413);
    const vs = (t.vers && t.vers.length ? t.vers : [{ at: t.created, sum: t.base || t.sum, path: '', by: 'save' }]).concat([v]); t.vers = vs.length > 6 ? [vs[0]].concat(vs.slice(-5)) : vs;
    t.sum = v.sum; t.base = v.sum; if (v.path) t.path = v.path; t.last = v.at; t.runs = (t.runs || 0) + 1; t.note = ''; const t1 = +b.t1; if (isFinite(t1) && t1 > t.t0 && t1 < t.t0 + 4 * 864e5) t.t1 = t1;
    await put(env, t); return J({ ok: true, trip: t }) }
  if (b.action === 'watch') { t.watch = !!b.on; await put(env, t); return J({ ok: true }) }
  if (b.action === 'cancel') { t.cancel = !!b.on; if (t.cancel) t.watch = false; await put(env, t); return J({ ok: true }) }
  if (b.action === 'flown') {
    const f = b.fl || {}, a0 = num(f.t0, t.t0 - 864e5, t.t0 + 2 * 864e5), a1 = num(f.t1, a0 || 0, (a0 || 0) + 4 * 864e5), E = f.end || {}, la = num(E.lat, -90, 90), lo = num(E.lon, -180, 180);
    if (a0 == null || a1 == null) return J({ error: true, reason: 'Fahrtzeit fehlt' }, 400);
    if (!t.flown && (await list(env, s.email)).filter(q => q.arch || q.flown).length >= MAXARC) return J({ error: true, reason: 'Archiv voll (' + MAXARC + ')' }, 409);
    t.flown = { at: Date.now(), t0: a0, t1: a1, dist: num(f.dist, 0, 5000) || 0, maxAlt: num(f.maxAlt, -500, 12000), end: la != null && lo != null ? { lat: +la.toFixed(4), lon: +lo.toFixed(4) } : null, dev: num(f.dev, 0, 5000), n: num(f.n, 0, 100000) };
    if (b.trk != null) { if (!okTrk(b.trk)) return J({ error: true, reason: 'Spur ungültig oder zu gross' }, 413); await DB(env).put(tkey(s.email, id), b.trk); t.flown.trk = true }
    t.watch = false; t.cancel = false; await put(env, t); return J({ ok: true, flown: t.flown }) }
  if (b.action === 'archive') {
    if (b.on && (await list(env, s.email)).filter(q => q.arch).length >= MAXARC) return J({ error: true, reason: 'Archiv voll (' + MAXARC + ')' }, 409);
    if (!b.on && t.t1 + 36 * 36e5 < Date.now()) { await DB(env).delete(key(s.email, id)); return J({ ok: true, deleted: true }) }
    t.arch = !!b.on; await put(env, t); return J({ ok: true });
  }
  return J({ error: true, reason: 'unbekannte Aktion' }, 400);
}
