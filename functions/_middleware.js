/* Balloon Manager – Türsteher. Nur aktiv, wenn die eigene Anmeldung eingeschaltet ist (AUTH=on oder DEV-Adresse, siehe lib/auth.js);
   sonst läuft jede Anfrage unverändert durch (Hauptseite: Cloudflare Access wie bisher).
   Aktiv: Seite und Schnittstellen brauchen eine gültige Sitzung. Die E-Mail aus der Sitzung wird als cf-access-authenticated-user-email
   an die übrigen Funktionen weitergegeben; ein vom Browser oder von Access mitgeschickter Kopf gleichen Namens wird vorher entfernt. */
import { session, J, isAdmin, enabled, DB, accessEmail } from '../lib/auth.js';
/* track/ingest: Geräte senden mit Geräte-Token ohne Sitzung – der Endpunkt prüft selbst (Token oder Sitzung).
   track/view: Ansichts-Link einer einzelnen Fahrt ohne Konto – nur mit gültigem Schlüssel, liefert nur Spur und Bordwerte dieser Fahrt.
   Die Ansichtsseite track.html und ihre Skripte, Stile und Kartendaten sind statische Dateien und laufen laut _routes.json gar nicht durch diesen Türsteher. */
const OPEN = /^\/api\/(auth\/[a-z]+|me|pay\/config|pay\/ipn|cron\/remind|track\/ingest|track\/view)$/;
export async function onRequest({ request, env, next }) {
  if (!enabled(env, request.url)) {
    /* Hauptseite (Cloudflare Access): liegt ein geprüfter Access-Nachweis vor, gilt dessen E-Mail – auch wenn Access den E-Mail-Kopf nicht mitschickt. */
    const hasTok = request.headers.get('cf-access-jwt-assertion') || /(^|;\s*)CF_Authorization=/.test(request.headers.get('cookie') || '');
    if (!hasTok) return next();
    const em = await accessEmail(request, env), h0 = new Headers(request.headers);
    if (em) h0.set('cf-access-authenticated-user-email', em); else h0.delete('cf-access-authenticated-user-email');
    return next(new Request(request, { headers: h0 }));
  }
  const url = new URL(request.url), p = url.pathname;
  if (!DB(env)) return new Response('Anmeldung noch nicht eingerichtet (Speicher fehlt).', { status: 503 });
  const h = new Headers(request.headers);
  /* Nur auf den DEV-Adressen steht Cloudflare Access davor – nur dort gilt dessen E-Mail als Nachweis für das Anlegen des Admin-Kontos. */
  const acc = /^dev\.(balloonmanager\.com|ballon-wetter\.pages\.dev)$/.test(url.hostname) ? await accessEmail(request, env) : '';
  h.delete('x-bm-access'); if (acc) h.set('x-bm-access', acc);
  h.delete('cf-access-authenticated-user-email');
  const s = await session(request, env);
  if (s) h.set('cf-access-authenticated-user-email', s.email);
  const req = new Request(request, { headers: h });
  if (OPEN.test(p)) return next(req);
  /* ohne Sitzung: Schnittstellen 401; die Startseite zeigt die Einstiegsseite in der Sprache des Browsers (/de/, /en/, /fr/), alles andere die Anmeldung */
  if (!s) { if (p.startsWith('/api/')) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
    if (p === '/' || p === '/index.html') { const al = String(request.headers.get('accept-language') || '').toLowerCase(), m = /(?:^|,)\s*(de|en|fr)\b/.exec(al), lang = m ? m[1] : 'de'; return new Response(null, { status: 302, headers: { location: url.origin + '/' + lang + '/', 'cache-control': 'no-store', vary: 'Cookie, Accept-Language' } }) }
    return Response.redirect(url.origin + '/login.html', 302) }
  /* Konto angelegt, E-Mail aber noch nicht bestätigt: die Seite lädt (dort steht der Hinweis), die Schnittstellen bleiben zu */
  if (s.u.ver === false && !isAdmin(env, s.email) && p.startsWith('/api/')) return J({ error: true, code: 'verify', reason: 'Bitte zuerst die E-Mail-Adresse bestätigen' }, 403, { 'x-bm-code': 'verify' });
  if (p.startsWith('/api/admin/') && !isAdmin(env, s.email)) return J({ error: true, reason: 'nur Admin' }, 403);
  return next(req);
}
