import { J, DB, session, body, planOf, rnd, tooMany, logEv } from '../../lib/auth.js';
import { tabOk } from '../../lib/plans.js';
import { displayName } from '../../lib/profile.js';
import { SHR, TAB, okSid, kShr, kIdx, clean, expOf } from '../../lib/share.js';
/* Geplante Fahrt teilen – Verwaltung durch den Teilenden (mit Sitzung).
   GET → { list: [{ id, title, t0, exp, made }] } · POST { action: 'make', snap, name } → { id, exp } · POST { action: 'del', id } */
async function mine(kv, email) {
  const out = []; let cur;
  do { const l = await kv.list({ prefix: 'shrx:' + email + ':', cursor: cur }); for (const k of l.keys) { const x = await kv.get(k.name, { type: 'json' }); if (x && x.exp > Date.now()) out.push(Object.assign({ id: k.name.split(':').pop() }, x)) } cur = l.list_complete ? null : l.cursor } while (cur);
  return out.sort((a, b) => b.made - a.made);
}
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  return J({ list: await mine(DB(env), s.email) });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const kv = DB(env), b = await body(request);
  if (b.action === 'del') {
    const id = String(b.id || ''); if (!okSid(id) || !(await kv.get(kIdx(s.email, id)))) return J({ error: true, reason: 'Nicht gefunden' }, 404);
    await kv.delete(kShr(id)); await kv.delete(kIdx(s.email, id)); return J({ ok: true });
  }
  if (b.action !== 'make') return J({ error: true, reason: 'unbekannte Aktion' }, 400);
  const c = clean(b.snap); if (c.err) return J({ error: true, reason: c.err }, 400);
  if (!tabOk(planOf(env, s.u, s.email), TAB[c.snap.kind])) return J({ error: true, code: 'plan', reason: 'Teilen gehört zu einem Paket mit diesem Reiter.' }, 403);
  if ((await mine(kv, s.email)).length >= SHR.MAXACT) return J({ error: true, code: 'max', reason: 'Höchstens ' + SHR.MAXACT + ' geteilte Fahrten gleichzeitig – bitte zuerst eine zurückziehen.' }, 409);
  if (await tooMany(env, 'shr:' + s.email, SHR.MKMAX)) return J({ error: true, code: 'limit', reason: 'Zu viele geteilte Fahrten in kurzer Zeit – bitte später nochmals.' }, 429);
  const now = Date.now(), id = rnd(18), exp = expOf(c.snap, now), ttl = Math.max(60, Math.ceil((exp - now) / 1000));
  const rec = Object.assign(c.snap, { pilot: b.name === false ? '' : displayName(s.u || {}).slice(0, 40), made: now, exp });
  await kv.put(kShr(id), JSON.stringify(rec), { expirationTtl: ttl, metadata: { o: s.email } });
  await kv.put(kIdx(s.email, id), JSON.stringify({ title: rec.title, t0: rec.t0, exp, made: now }), { expirationTtl: ttl });
  await logEv(env, s.email, 'Fahrt geteilt', '');
  return J({ ok: true, id, exp });
}
