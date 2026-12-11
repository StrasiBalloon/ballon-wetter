import { J, DB, session, body, sha, trackOk, trackOf, getUser, putUser, tooMany, mailReady, logEv } from '../../../lib/auth.js';
import { pushKeys, pushUser } from '../../../lib/push.js';
/* Benachrichtigung «Freund ist live»: nur für freigeschaltete Konten, Opt-in je Gerät.
   GET → { ready, pub, subs, mail, mailReady, people:[{ id, name, follow }] } – Personen nur mit Vorname und Initial, ohne Adressen.
   POST { action: sub | unsub | follow | mail | test } */
const nameOf = u => { const v = String(u.vorname || '').trim(), n = String(u.name || '').trim(); return (v || 'Pilot') + (n ? ' ' + n[0].toUpperCase() + '.' : '') };
async function people(env, me) {
  const out = []; let cur;
  do { const l = await DB(env).list({ prefix: 'u:', cursor: cur }); for (const k of l.keys) { const u = await DB(env).get(k.name, { type: 'json' }); if (u && u.email !== me.email && trackOf(env, u.email, u)) out.push({ id: (await sha('f|' + u.email)).slice(0, 16), name: nameOf(u), email: u.email }) } cur = l.list_complete ? null : l.cursor } while (cur);
  return out;
}
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (!(await trackOk(env, s.email, s.u))) return J({ error: true, code: 'track', reason: 'Kein Zugang' }, 403);
  const K = await pushKeys(env, DB(env)), f = s.u.follow || [], subs = (await DB(env).get('push:' + s.email, { type: 'json' })) || [];
  return J({ ready: !!K, pub: K ? K.VAPID_PUBLIC : null, subs: subs.length, ends: subs.map(x => x.endpoint.slice(-24)), mail: !!s.u.pushMail, mailReady: mailReady(env), people: (await people(env, s.u)).map(p => ({ id: p.id, name: p.name, follow: f.includes(p.email) })) });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (!(await trackOk(env, s.email, s.u))) return J({ error: true, code: 'track', reason: 'Kein Zugang' }, 403);
  const b = await body(request), kv = DB(env), u = s.u;
  if (b.action === 'sub') {
    const x = b.sub || {}, ep = String(x.endpoint || ''), k = x.keys || {};
    if (!/^https:\/\/[^\s]{10,900}$/.test(ep) || !/^[\w-]{80,100}$/.test(k.p256dh || '') || !/^[\w-]{16,30}$/.test(k.auth || '')) return J({ error: true, reason: 'Abo ungültig' }, 400);
    const L = ((await kv.get('push:' + s.email, { type: 'json' })) || []).filter(q => q.endpoint !== ep); L.push({ endpoint: ep, keys: { p256dh: k.p256dh, auth: k.auth }, at: Date.now() });
    await kv.put('push:' + s.email, JSON.stringify(L.slice(-5))); return J({ ok: true, subs: Math.min(5, L.length) });
  }
  if (b.action === 'unsub') { const L = ((await kv.get('push:' + s.email, { type: 'json' })) || []).filter(q => q.endpoint !== String(b.endpoint || '')); await kv.put('push:' + s.email, JSON.stringify(L)); return J({ ok: true, subs: L.length }) }
  if (b.action === 'follow') {
    const p = (await people(env, u)).find(q => q.id === String(b.id || '')); if (!p) return J({ error: true, reason: 'Person nicht gefunden' }, 404);
    u.follow = (u.follow || []).filter(e => e !== p.email); if (b.on) u.follow.push(p.email); u.follow = u.follow.slice(0, 50); await putUser(env, u);
    await logEv(env, s.email, 'Benachrichtigung ' + (b.on ? 'ein' : 'aus'), p.name); return J({ ok: true });
  }
  if (b.action === 'mail') { u.pushMail = !!b.on; await putUser(env, u); return J({ ok: true, mail: u.pushMail }) }
  if (b.action === 'test') {
    if (await tooMany(env, 'pushtest:' + s.email, 5)) return J({ error: true, reason: 'Zu viele Tests – bitte in 15 Minuten nochmals' }, 429);
    if (!(await pushKeys(env, kv))) return J({ error: true, code: 'nopush', reason: 'Push ist auf dem Server noch nicht eingerichtet (VAPID-Schlüssel fehlen).' }, 503);
    const n = await pushUser(env, kv, s.email, { title: 'Balloon Manager', body: 'Testnachricht – Benachrichtigungen funktionieren.', url: '/#live' });
    return J({ ok: n > 0, n, reason: n ? '' : 'Kein Gerät hat die Nachricht angenommen' });
  }
  return J({ error: true, reason: 'unbekannte Aktion' }, 400);
}
