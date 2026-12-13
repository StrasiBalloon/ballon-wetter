import { J, DB, session, body, sha, trackOk, trackOf, trackUsers, getUser, putUser, tooMany, mailReady, logEv, seeOf } from '../../../lib/auth.js';
import { pushKeys } from '../../../lib/push.js';
import { no, pidxFind, pidxById, pidxPut, pidOf, folSet, actList, bookList, colOf, typeOf, rkey } from '../../../lib/track.js';
/* Favoriten und Benachrichtigung «… ist live» – nur für freigeschaltete Konten.
   GET → { ready, pub, subs, mail, mailReady, favs:[{ id, name, live }] }   (Namen nur Vorname + Initial, nie Adressen)
   POST { action: search (q) | follow (id, on) | sub | unsub | mail }
   Skalierung: Suche über den Namensindex pidx (ein Schlüssel, höchstens 8 Treffer, gebremst), Favoriten über u.follow und fol:<Pilot> –
   kein Durchsuchen aller Konten je Anfrage. Nur wenn pidx fehlt, wird er einmal aus den Konten aufgebaut. */
async function ensureIdx(env, me) {
  const kv = DB(env), have = await kv.get('pidx', { type: 'json' }).catch(() => null);
  if (have) { /* Startliste TRACK_USERS und das eigene Konto nachtragen (wenige Abrufe) */
    const known = new Set(have.map(x => x.e)); for (const e of trackUsers(env).concat(me ? [me.email] : [])) if (!known.has(e)) { known.add(e); const u = e === (me && me.email) ? me : await getUser(env, e); if (u && trackOf(env, e, u)) await pidxPut(kv, sha, u, true) } return }
  let cur; const L = [];
  do { const l = await kv.list({ prefix: 'u:', cursor: cur }); for (const k of l.keys) { const u = await kv.get(k.name, { type: 'json' }); if (u && trackOf(env, u.email, u)) L.push(u) } cur = l.list_complete ? null : l.cursor } while (cur);
  await kv.put('pidx', '[]'); for (const u of L) await pidxPut(kv, sha, u, true);
}
async function gate(request, env) { const s = await session(request, env); if (!s) return { res: no('login', 401) }; if (!(await trackOk(env, s.email, s.u))) return { res: no('track', 403) }; return { s } }
export async function onRequestGet({ request, env }) {
  const g = await gate(request, env); if (g.res) return g.res; const s = g.s, kv = DB(env); await ensureIdx(env, s.u);
  const f = s.u.follow || [], ids = []; for (const e of f) ids.push(await pidOf(sha, e));
  const now = Date.now(), liveO = new Map(); for (const x of await actList(kv)) if (!x.e) { const r = await kv.get('trk:' + x.id, { type: 'json' }); if (r && r.status !== 'ended' && r.last && now - r.last.t < 180000) liveO.set(r.owner, r.id) }
  /* «Meine Piloten»: Anzeigename, Pilotenfarbe, live (mit Fahrt), Push je Pilot (Standard an – ältere Favoriten ohne Einstellung gelten als «an») */
  const fp = s.u.fpush || {}, see = seeOf(env, s.email, s.u);
  const favs = (await pidxById(kv, ids)).map(x => ({ id: x.id, name: x.n, col: colOf(x.e), live: see(x.e) && liveO.has(x.e), ride: see(x.e) ? liveO.get(x.e) || null : null, push: fp[x.e] !== false })).sort((a, b) => (b.live - a.live) || a.name.localeCompare(b.name, 'de-CH', { sensitivity: 'base' }));
  const subs = (await kv.get('push:' + s.email, { type: 'json' })) || [];
  const K = await pushKeys(env, kv);
  /* stale: ein Abo wurde vom Pushdienst abgelehnt oder passt nicht mehr zum Schlüssel → das Gerät soll still neu abonnieren */
  const stale = !!(await kv.get('pushstale:' + s.email).catch(() => null)) || (K ? subs.some(q => q.kid && q.kid !== K.VAPID_PUBLIC) : false);
  return J({ ready: !!K, pub: K ? K.VAPID_PUBLIC : null, subs: subs.length, stale, mail: !!s.u.pushMail, mailReady: mailReady(env), favs });
}
export async function onRequestPost({ request, env }) {
  const g = await gate(request, env); if (g.res) return g.res; const s = g.s, b = await body(request), kv = DB(env), u = s.u;
  if (b.action === 'search') {
    if (await tooMany(env, 'psearch:' + s.email, 120)) return no('limit', 429);
    await ensureIdx(env, u); const f = new Set(u.follow || []), mine = await pidOf(sha, s.email);
    const L = (await pidxFind(kv, b.q, 8, s.email)).filter(x => x.id !== mine); const fid = new Set(); for (const e of f) fid.add(await pidOf(sha, e));
    return J({ hits: L.map(x => ({ id: x.id, name: x.name, fav: fid.has(x.id) })) });
  }
  if (b.action === 'follow') {
    await ensureIdx(env, u); const p = (await pidxById(kv, [String(b.id || '')]))[0]; if (!p || p.e === s.email) return no('pilot', 404);
    u.follow = (u.follow || []).filter(e => e !== p.e); if (b.on) u.follow.push(p.e); if (u.fpush) delete u.fpush[p.e]; u.follow = u.follow.slice(-200); await putUser(env, u); await folSet(kv, p.e, s.email, !!b.on);
    await logEv(env, s.email, 'Favorit ' + (b.on ? 'gesetzt' : 'entfernt'), p.n); return J({ ok: true, fav: !!b.on });
  }
  /* Push je Pilot an/aus: der Favorit bleibt, nur die Nachricht beim Live-Start (Index fol:<Pilot>) */
  if (b.action === 'fpush') {
    const p = (await pidxById(kv, [String(b.id || '')]))[0]; if (!p || !(u.follow || []).includes(p.e)) return no('pilot', 404);
    u.fpush = u.fpush || {}; if (b.on) delete u.fpush[p.e]; else u.fpush[p.e] = false; await putUser(env, u); await folSet(kv, p.e, s.email, !!b.on); return J({ ok: true, push: !!b.on });
  }
  /* letzte beendete Fahrt eines Favoriten (für das kleine Blatt): nur Kernzahlen, nie Adressen */
  if (b.action === 'pilot') {
    const p = (await pidxById(kv, [String(b.id || '')]))[0]; if (!p) return no('pilot', 404);
    const L = seeOf(env, s.email, u)(p.e) ? await bookList(kv, p.e) : []; let last = null;
    for (let i = L.length - 1; i >= 0 && i >= L.length - 5; i--) { const r = await kv.get(rkey(L[i]), { type: 'json' }); if (r && r.status === 'ended') { const t1 = r.landed ? r.landed.t : r.last ? r.last.t : null; last = { id: r.id, title: String(r.title || '').slice(0, 80), t: r.tStart || r.t0, dur: r.tStart && t1 ? t1 - r.tStart : null, dist: r.dist || null, maxA: r.maxA == null ? null : r.maxA, type: typeOf(r.type, r.kind) }; break } }
    return J({ ok: true, id: p.id, name: p.n, col: colOf(p.e), fav: (u.follow || []).includes(p.e), push: !(u.fpush && u.fpush[p.e] === false), last });
  }
  if (b.action === 'sub') {
    const x = b.sub || {}, ep = String(x.endpoint || ''), k = x.keys || {};
    if (!/^https:\/\/[^\s]{10,900}$/.test(ep) || !/^[\w-]{80,100}$/.test(k.p256dh || '') || !/^[\w-]{16,30}$/.test(k.auth || '')) return no('badsub', 400);
    const K = await pushKeys(env, kv); if (!K) return no('nokeys', 503);
    /* Abo mit dem Schlüssel merken, unter dem es angelegt wurde (kid); Abos zu einem alten Schlüssel fallen weg */
    const L = ((await kv.get('push:' + s.email, { type: 'json' })) || []).filter(q => q.endpoint !== ep && !(q.kid && q.kid !== K.VAPID_PUBLIC)); L.push({ endpoint: ep, keys: { p256dh: k.p256dh, auth: k.auth }, kid: K.VAPID_PUBLIC, at: Date.now() });
    const was = !!(await kv.get('pushstale:' + s.email).catch(() => null)); if (was) await kv.delete('pushstale:' + s.email);
    await kv.put('push:' + s.email, JSON.stringify(L.slice(-5))); return J({ ok: true, subs: Math.min(5, L.length), was });
  }
  if (b.action === 'unsub') { const L = ((await kv.get('push:' + s.email, { type: 'json' })) || []).filter(q => q.endpoint !== String(b.endpoint || '')); await kv.put('push:' + s.email, JSON.stringify(L)); return J({ ok: true, subs: L.length }) }
  if (b.action === 'mail') { u.pushMail = !!b.on; await putUser(env, u); return J({ ok: true, mail: u.pushMail }) }
  return no('action', 400);
}
