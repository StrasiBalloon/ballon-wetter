import { J, logEv, norm, getUser, checkPw, makeCookie, body, pub, enabled, tooMany } from '../../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request), email = norm(b.email);
  if (await tooMany(env, 'in:' + email)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals oder Passwort zurücksetzen' }, 429);
  const u = await getUser(env, email);
  if (!u || !(await checkPw(String(b.passwort || ''), u.pw))) return J({ error: true, reason: 'E-Mail oder Passwort falsch' }, 401);
  await logEv(env, email, 'Angemeldet', (request.headers.get('user-agent') || '').slice(0, 120));
  return J({ ok: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, u) });
}
