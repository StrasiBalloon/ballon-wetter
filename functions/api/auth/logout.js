import { J, clearCookie, session, getUser, putUser, logEv } from '../../../lib/auth.js';
/* Abmelden; { all: true } meldet alle Geräte ab (Sitzungs-Version pv +1 → alle bisherigen Cookies ungültig) */
export async function onRequest({ request, env }) {
  if (request.method === 'POST') { let b = {}; try { b = await request.clone().json() } catch (e) {}
    if (b && b.all) { const s = await session(request, env).catch(() => null); if (s) { const u = await getUser(env, s.email); if (u) { u.pv = (u.pv || 0) + 1; await putUser(env, u); await logEv(env, s.email, 'Überall abgemeldet', '') } } } }
  return J({ ok: true }, 200, { 'set-cookie': clearCookie });
}
