import { J, DB, session } from '../../../lib/auth.js';
import { unameFree } from '../../../lib/profile.js';
/* Live-Prüfung des Usernamens beim Tippen: GET ?n=<Name> → { free: true|false } – sonst nichts (keine Adresse, kein Konto).
   Gebremst je Adresse (höchstens LIM Abfragen in 15 min) – im Speicher der Instanz, nicht im KV: jeder Tastendruck schrieb sonst einen KV-Eintrag,
   und diese Adresse ist ohne Anmeldung erreichbar (B-06, Schreibkontingent). Dazu gilt die allgemeine Bremse des Türstehers.
   Reservierte, anstössige und ungültige Namen gelten als «vergeben». */
export const LIM = 90;
const HITS = new Map(); export const _unqReset = () => HITS.clear();
export function unqBusy(ip, now) {
  now = now || Date.now(); let e = HITS.get(ip); if (!e || now - e.t > 900000) { e = { t: now, n: 0 }; HITS.set(ip, e) }
  if (HITS.size > 5000) for (const [k, v] of HITS) if (now - v.t > 900000) HITS.delete(k);
  return ++e.n > LIM;
}
export async function onRequestGet({ request, env }) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  if (unqBusy(ip)) return J({ error: true, code: 'limit', reason: 'Zu viele Abfragen – bitte kurz warten.' }, 429);
  const s = await session(request, env).catch(() => null), n = new URL(request.url).searchParams.get('n') || '';
  return J({ free: await unameFree(DB(env), n, s ? s.email : null) });
}
