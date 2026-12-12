import { J, session, pub, enabled, mailReady, ppReady, remindDue, trackOk } from '../../lib/auth.js';
/* Wer ist angemeldet, welcher Tarif? auth:false = eigene Anmeldung ist hier nicht eingeschaltet. */
export async function onRequest({ request, env, waitUntil }) {
  if (!enabled(env, request.url)) return J({ auth: false });
  const s = await session(request, env); if (!s) return J({ auth: true, login: false, access: request.headers.get('x-bm-access') || null });
  try { const job = remindDue(env, new URL(request.url).origin).catch(() => 0); if (waitUntil) waitUntil(job) } catch (e) {}
  return J(Object.assign({ auth: true, login: true, feat: true, mail: mailReady(env), pay: ppReady(env), track: await trackOk(env, s.email, s.u) }, pub(env, s.u, s.email)));
}
