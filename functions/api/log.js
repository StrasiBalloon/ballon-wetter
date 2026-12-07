import { J, session, body, logPut } from '../../lib/auth.js';
/* Nutzer-Protokoll: die App meldet gebündelt, was angetippt und geändert wurde und was fehlschlug. 30 Tage aufbewahrt, nur für den Admin lesbar. */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ ok: false }, 401);
  const b = await body(request), ev = (Array.isArray(b.ev) ? b.ev : []).slice(0, 150).map(e => ({ t: +e.t || Date.now(), k: String(e.k || '').slice(0, 40), d: String(e.d || '').slice(0, 240) })).filter(e => e.k);
  if (ev.length) await logPut(env, s.email, ev);
  return J({ ok: true, n: ev.length });
}
