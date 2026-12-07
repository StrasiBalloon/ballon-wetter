/* Balloon Manager – Türsteher. Nur aktiv, wenn die eigene Anmeldung eingeschaltet ist (AUTH=on oder DEV-Adresse, siehe lib/auth.js);
   sonst läuft jede Anfrage unverändert durch (Hauptseite: Cloudflare Access wie bisher).
   Aktiv: Seite und Schnittstellen brauchen eine gültige Sitzung. Die E-Mail aus der Sitzung wird als cf-access-authenticated-user-email
   an die übrigen Funktionen weitergegeben; ein vom Browser oder von Access mitgeschickter Kopf gleichen Namens wird vorher entfernt. */
import { session, J, isAdmin, enabled, DB } from '../lib/auth.js';
const OPEN = /^\/api\/(auth\/[a-z]+|me|pay\/config|pay\/ipn)$/;
export async function onRequest({ request, env, next }) {
  if (!enabled(env, request.url)) return next();
  const url = new URL(request.url), p = url.pathname;
  if (!DB(env)) return new Response('Anmeldung noch nicht eingerichtet (Speicher fehlt).', { status: 503 });
  const h = new Headers(request.headers);
  /* Nur auf den DEV-Adressen steht Cloudflare Access davor – nur dort gilt dessen E-Mail als Nachweis für das Anlegen des Admin-Kontos. */
  const acc = /^dev\.(balloonmanager\.com|ballon-wetter\.pages\.dev)$/.test(url.hostname) ? (request.headers.get('cf-access-authenticated-user-email') || '').toLowerCase() : '';
  h.delete('x-bm-access'); if (acc) h.set('x-bm-access', acc);
  h.delete('cf-access-authenticated-user-email');
  const s = await session(request, env);
  if (s) h.set('cf-access-authenticated-user-email', s.email);
  const req = new Request(request, { headers: h });
  if (OPEN.test(p)) return next(req);
  if (!s) return p.startsWith('/api/') ? J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401) : Response.redirect(url.origin + '/login.html', 302);
  if (p.startsWith('/api/admin/') && !isAdmin(env, s.email)) return J({ error: true, reason: 'nur Admin' }, 403);
  return next(req);
}
