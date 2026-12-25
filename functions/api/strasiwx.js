import { J, DB, session } from '../../lib/auth.js';
/* Strasi-Wetter für einen Ort: die Wetterstationen im Umkreis (höchstens 8, bis 90 km; Flugplätze und MeteoSchweiz) mit Lernstand je Modell und Vorlauf (Tag 1–3), letzter Messung und der Prognose der Modelle
   für dieselbe Stunde. Der Browser rechnet daraus die Strasi-Ampel (strasiwx-calc.js). Nur Europa – ausserhalb { eu:false } (kein Strasi-Modell).
   Daten: Kacheln sw:t:<Breite>:<Länge> aus dem Lauf tools/strasiwx.js (alle 3 Stunden). Braucht eine Anmeldung. */
const TILE = 5, EU = { la0: 34, la1: 72, lo0: -12, lo1: 32 };
function km(la1, lo1, la2, lo2) { const R = 6371, r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)) }
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const q = new URL(request.url).searchParams, lat = +q.get('lat'), lon = +q.get('lon');
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return J({ error: true, reason: 'ungültige Adresse' }, 400);
  if (!(lat >= EU.la0 && lat <= EU.la1 && lon >= EU.lo0 && lon <= EU.lo1)) return J({ eu: false }, 200, { 'cache-control': 'private, max-age=3600' });
  const kv = DB(env), keys = new Set(), d = 1.1;
  for (const a of [lat - d, lat, lat + d]) for (const b of [lon - d * 1.5, lon, lon + d * 1.5]) keys.add(Math.floor(a / TILE) * TILE + ':' + Math.floor(b / TILE) * TILE);
  const L = []; let at = 0;
  for (const k of keys) { const t = await kv.get('sw:t:' + k, { type: 'json' }).catch(() => null); if (!t || !t.st) continue; if (t.at > at) at = t.at;
    for (const id in t.st) { const x = t.st[id], dkm = km(lat, lon, x.la, x.lo); if (dkm <= 90 && x.M) L.push({ id, name: x.n || id, km: Math.round(dkm), M: x.M, obs: x.o || null, now: x.now || null }) } }
  L.sort((a, b) => a.km - b.km);
  return J({ eu: true, at, st: L.slice(0, 8) }, 200, { 'cache-control': 'private, max-age=600' });
}
