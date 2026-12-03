import { J, session, getUser, pub } from '../../lib/auth.js';
export async function onRequest({ request, env }) {
  const email = await session(request, env); if (!email) return J({ login: false });
  const u = await getUser(env, email); return J(Object.assign({ login: true }, pub(env, u, email)));
}
