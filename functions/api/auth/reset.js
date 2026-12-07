import { J, logEv, getUser, putUser, hashPw, makeCookie, body, pub, enabled, DB, sha, pwOk } from '../../../lib/auth.js';
/* Neues Passwort mit dem Link aus der E-Mail setzen. Der Link gilt einmal; alle alten Sitzungen werden ungültig. */
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request), tok = String(b.token || '').replace(/[^a-f0-9]/g, '');
  if (tok.length !== 64) return J({ error: true, reason: 'Link ungültig' }, 400);
  if (!pwOk(b.passwort)) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400);
  const k = 'rst:' + await sha(tok), rec = await DB(env).get(k, { type: 'json' });
  if (!rec || Date.now() - rec.t > 3600000) return J({ error: true, reason: 'Link abgelaufen oder schon verwendet – bitte neu anfordern' }, 410);
  const u = await getUser(env, rec.email); if (!u) return J({ error: true, reason: 'Konto nicht gefunden' }, 404);
  u.pw = await hashPw(b.passwort); u.pv = (u.pv || 0) + 1;
  await putUser(env, u); await logEv(env, u.email, 'Neues Passwort gesetzt', ''); await DB(env).delete(k); await DB(env).delete('rstq:' + u.email); await DB(env).delete('try:in:' + u.email);
  return J({ ok: true, me: pub(env, u, u.email) }, 200, { 'set-cookie': await makeCookie(env, u) });
}
