import { J, DB, session } from '../../lib/auth.js';
/* Strasi in der Höhe, für einen Ort: Radiosonden und Flugzeug-Gebiete im Umkreis (höchstens 8, bis 350 km) mit Lernstand je Modell, Vorlauf und Höhenstufe
   und der letzten Messung. Daten: sw:h aus dem Lauf tools/strasihoehe.js. Der Browser rechnet daraus den Vertikalschnitt (strasihoehe.js). Nur Europa. Braucht eine Anmeldung. */
export function near(D, lat, lon, max) { const r = Math.PI / 180, L = []; for (const id in (D && D.st) || {}) { const x = D.st[id], a = Math.sin((x.la - lat) * r / 2) ** 2 + Math.cos(lat * r) * Math.cos(x.la * r) * Math.sin((x.lo - lon) * r / 2) ** 2, km = 12742 * Math.asin(Math.sqrt(a)); if (km <= 350) L.push({ id, k: x.k, n: x.n, km: Math.round(km), M: x.M || {}, o: x.o || null }) } return L.sort((a, b) => a.km - b.km).slice(0, max || 8) }
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const q = new URL(request.url).searchParams, lat = +q.get('lat'), lon = +q.get('lon');
  if (!q.get('lat') || !q.get('lon') || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return J({ error: true, reason: 'ungültige Adresse' }, 400);
  if (!(lat >= 34 && lat <= 72 && lon >= -12 && lon <= 32)) return J({ eu: false }, 200, { 'cache-control': 'private, max-age=3600' });
  const D = await DB(env).get('sw:h', { type: 'json' }).catch(() => null);
  return J({ eu: true, at: (D && D.at) || 0, st: near(D, lat, lon) }, 200, { 'cache-control': 'private, max-age=600' });
}
