import { J, DB, session, tooMany } from '../../../lib/auth.js';
import { unameFree } from '../../../lib/profile.js';
/* Live-Prüfung des Usernamens beim Tippen: GET ?n=<Name> → { free: true|false } – sonst nichts (keine Adresse, kein Konto).
   Gebremst je Adresse; reservierte, anstössige und ungültige Namen gelten als «vergeben». */
export async function onRequestGet({ request, env }) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  if (await tooMany(env, 'unq:' + ip, 90)) return J({ error: true, code: 'limit', reason: 'Zu viele Abfragen – bitte kurz warten.' }, 429);
  const s = await session(request, env).catch(() => null), n = new URL(request.url).searchParams.get('n') || '';
  return J({ free: await unameFree(DB(env), n, s ? s.email : null) });
}
