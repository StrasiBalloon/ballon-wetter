import { J, remindDue, enabled, mailReady } from '../../../lib/auth.js';
/* Zeitplaner: wird einmal täglich von aussen aufgerufen (GitHub-Aktion «Erinnerungen») und verschickt die fälligen Erinnerungen zur Verlängerung.
   Die Adresse ist ohne Anmeldung erreichbar. Das ist unbedenklich: Sie nimmt keine Eingaben an, der Lauf startet höchstens einmal am Tag,
   und verschickt wird nur, was ohnehin fällig ist. */
export async function onRequest({ request, env }) {
  if (!enabled(env, request.url)) return J({ ok: false, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  if (!mailReady(env)) return J({ ok: false, reason: 'E-Mail-Versand nicht eingerichtet' }, 503);
  const sent = await remindDue(env, new URL(request.url).origin).catch(() => -1);
  return sent < 0 ? J({ ok: false, reason: 'Lauf fehlgeschlagen' }, 500) : J({ ok: true, sent });
}
