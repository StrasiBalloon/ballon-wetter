import { J, session, pub, enabled, mailReady, ppReady } from '../../lib/auth.js';
/* Wer ist angemeldet, welcher Tarif? auth:false = eigene Anmeldung ist hier nicht eingeschaltet. */
export async function onRequest({ request, env }) {
  if (!enabled(env, request.url)) return J({ auth: false });
  const s = await session(request, env); if (!s) return J({ auth: true, login: false, access: request.headers.get('x-bm-access') || null });
  return J(Object.assign({ auth: true, login: true, mail: mailReady(env), pay: ppReady(env) }, pub(env, s.u, s.email)));
}
