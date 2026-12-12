import { J, DB, session, sha } from '../../lib/auth.js';
/* Strasi-Lernmodell: Korrektur des Modellwinds aus allen nachgerechneten Fahrten (wöchentlich neu berechnet, liegt unter cfg:learn).
   Enthält nur zusammengefasste Zahlen, keine Angaben zu einzelnen Nutzern oder Fahrten. */
/* Nur angemeldet (Türsteher); jede Antwort trägt eine unauffällige Kennung des Kontos (wm) und ein Ablaufdatum – so lässt sich ein weitergegebenes Modell zuordnen. */
export async function onRequestGet({ request, env }) {
  const s = request ? await session(request, env).catch(() => null) : null, wk = Math.floor(Date.now() / (7 * 864e5)), wm = s ? (await sha('wm|' + s.email + '|' + wk)).slice(0, 12) : null;
  return J({ learn: (await DB(env).get('cfg:learn', { type: 'json' }).catch(() => null)) || null, wm, exp: Date.now() + 864e5 }, 200, { 'cache-control': 'private, no-store', 'x-bm-wm': wm || '' }) }
