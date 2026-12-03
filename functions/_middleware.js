/* Abo-Version: jede Anfrage braucht eine gültige Sitzung und ein aktives Jahresabo.
   Offen: Anmelde-/Abo-Seiten, Logos und die Auth-/Zahlungs-Schnittstellen. Die E-Mail aus der Sitzung wird als
   cf-access-authenticated-user-email an die übrigen Funktionen (Zwischenserver, ping) weitergegeben – ein vom Browser
   mitgeschickter Kopf gleichen Namens wird vorher entfernt. */
import { session, getUser, active, J, isAdmin } from '../lib/auth.js';
const OPEN = /^\/(login\.html|abo\.html|agb\.html|pro\.css|logo_full\.png|logo_mark\.png|favicon\.png|api\/auth\/|api\/pay\/|api\/me$)/;
export async function onRequest(ctx) {
  const { request, env, next } = ctx, url = new URL(request.url), p = url.pathname;
  if (!env.SESSION_SECRET) return new Response('Abo-Version noch nicht eingerichtet (SESSION_SECRET fehlt).', { status: 503 });
  if (/^\/(lib|functions|tools|test|\.github)\//.test(p) || /^\/(schluessel\.js|LIESMICH\.txt|README\.md|EINRICHTUNG-ABO\.md)$/.test(p)) return new Response('Nicht gefunden', { status: 404 });
  const h = new Headers(request.headers); h.delete('cf-access-authenticated-user-email');
  const email = await session(request, env);
  if (email) h.set('cf-access-authenticated-user-email', email);
  const req = new Request(request, { headers: h });
  if (OPEN.test(p)) return next(req);
  const api = p.startsWith('/api/');
  if (!email) return api ? J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401) : Response.redirect(url.origin + '/login.html', 302);
  const u = await getUser(env, email);
  if (!active(env, u, email)) return api ? J({ error: true, code: 'abo', reason: 'Kein aktives Jahresabo' }, 402) : Response.redirect(url.origin + '/abo.html', 302);
  if (p.startsWith('/api/admin/') && !isAdmin(env, email)) return J({ error: true, reason: 'nur Admin' }, 403);
  return next(req);
}
