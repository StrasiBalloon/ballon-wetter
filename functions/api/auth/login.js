import { J, logEv, norm, getUser, checkPw, hashPw, makeCookie, body, pub, enabled, tooMany } from '../../../lib/auth.js';
/* gleiche Rechenzeit, ob es das Konto gibt oder nicht (kein Rückschluss über die Antwortzeit) */
let DUMMY = null;
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request), email = norm(b.email);
  /* Honigtopf: das unsichtbare Feld füllen nur Programme */
  if (b.website) return J({ error: true, reason: 'E-Mail oder Passwort falsch' }, 401);
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  if (await tooMany(env, 'in:' + email) || await tooMany(env, 'inip:' + ip, 30)) return J({ error: true, code: 'limit', reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals oder Passwort zurücksetzen' }, 429);
  const u = await getUser(env, email);
  if (!DUMMY) DUMMY = await hashPw('x'.repeat(12));
  const okPw = await checkPw(String(b.passwort || ''), u ? u.pw : DUMMY);
  if (!u || !okPw) return J({ error: true, reason: 'E-Mail oder Passwort falsch' }, 401);
  await logEv(env, email, 'Angemeldet', (request.headers.get('user-agent') || '').slice(0, 120));
  return J({ ok: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, u) });
}
