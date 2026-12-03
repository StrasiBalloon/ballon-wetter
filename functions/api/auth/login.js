import { J, norm, getUser, checkPw, makeCookie, body, pub } from '../../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  const b = await body(request), email = norm(b.email), u = await getUser(env, email);
  if (!u || !(await checkPw(String(b.passwort || ''), u.pw))) return J({ error: true, reason: 'E-Mail oder Passwort falsch' }, 401);
  return J({ ok: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, email) });
}
