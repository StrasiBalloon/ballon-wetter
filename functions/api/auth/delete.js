import { J, session, body, checkPw, isAdmin, wipeUser, notify, clearCookie, enabled, tooMany } from '../../../lib/auth.js';
/* Eigenes Konto löschen (mit Passwort bestätigt): Konto, gespeicherte Fahrten, Nachrechnungen, Protokoll und Fehlerberichte werden entfernt.
   Kein Geld zurück für laufende Tarife (Nutzungsbedingungen). Das Admin-Konto kann sich nicht selbst löschen. */
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (isAdmin(env, s.email)) return J({ error: true, reason: 'Das Admin-Konto kann nicht gelöscht werden' }, 400);
  if (await tooMany(env, 'del:' + s.email, 5)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals' }, 429);
  const b = await body(request); if (!(await checkPw(String(b.passwort || ''), s.u.pw))) return J({ error: true, reason: 'Passwort falsch' }, 401);
  await wipeUser(env, s.email);
  await notify(env, 'Konto gelöscht', [(s.u.vorname || '') + ' ' + (s.u.name || '') + ' <' + s.email + '>', 'Vom Nutzer selbst gelöscht, mit allen gespeicherten Fahrten, Nachrechnungen und dem Protokoll.']);
  return J({ ok: true }, 200, { 'set-cookie': clearCookie });
}
