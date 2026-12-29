/* Cloudflare Pages Function: /api/camfog – Lernstand «Nebelwarnung des Modells gegen Webcams» je Gegend (David 29.12.2026).
   Die App vergleicht am Fahrtag, bei Tageslicht, was das Modell zu Nebel sagt (mf) mit dem, was die Webcams auf Starthöhe zeigen (of),
   und meldet das Paar hierher. Gespeichert wird nur eine Zählung je Feld von 0,1° (rund 10 km): [Nebel gesagt und da, Nebel gesagt und keiner,
   nicht gesagt und da, nicht gesagt und keiner] – abklingend, höchstens ein Vergleich je Feld und Stunde. Kein Bild, kein Name, kein Ort eines Nutzers.
   GET ?lat=&lon= → { f:[4], n } · POST { lat, lon, mf, of } → { ok, f, n }. Beides nur für Angemeldete. Wirkung: nur Strasi-Ampel (strasiwx-calc.js). */
import { J, DB, session } from '../../lib/auth.js';
const DECAY = 0.97, NS = { 'cache-control': 'private, no-store' };
const keyOf = (lat, lon) => 'camfog:' + lat.toFixed(1) + ',' + lon.toFixed(1), okPt = (lat, lon) => isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const clean = v => { const f = v && Array.isArray(v.f) && v.f.length === 4 && v.f.every(x => typeof x === 'number' && isFinite(x) && x >= 0) ? v.f : [0, 0, 0, 0]; return { f, h: v && +v.h || 0 } };
const out = v => ({ f: v.f.map(x => Math.round(x * 100) / 100), n: Math.round((v.f[0] + v.f[1]) * 100) / 100 });
export async function onRequestGet({ request, env }) {
  if (!(await session(request, env))) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401, NS);
  const q = new URL(request.url).searchParams, lat = +q.get('lat'), lon = +q.get('lon');
  if (!q.get('lat') || !q.get('lon') || !okPt(lat, lon)) return J({ error: true, reason: 'ungültige Adresse' }, 400, NS);
  const v = clean(await DB(env).get(keyOf(lat, lon), { type: 'json' }).catch(() => null));
  return J(out(v), 200, NS);
}
export async function onRequestPost({ request, env }) {
  if (!(await session(request, env))) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401, NS);
  let b = null; try { b = await request.json() } catch (e) {}
  const lat = b ? +b.lat : NaN, lon = b ? +b.lon : NaN;
  if (!b || typeof b.lat !== 'number' || typeof b.lon !== 'number' || !okPt(lat, lon) || ![0, 1].includes(b.mf) || ![0, 1].includes(b.of)) return J({ error: true, reason: 'ungültige Adresse' }, 400, NS);
  const kv = DB(env), k = keyOf(lat, lon), v = clean(await kv.get(k, { type: 'json' }).catch(() => null)), h = Math.floor(Date.now() / 3600e3);
  if (v.h === h) return J(Object.assign({ ok: false, dup: true }, out(v)), 200, NS);
  v.f = v.f.map(x => x * DECAY); v.f[b.mf ? (b.of ? 0 : 1) : (b.of ? 2 : 3)] += 1; v.h = h;
  try { await kv.put(k, JSON.stringify({ f: v.f.map(x => Math.round(x * 1000) / 1000), h })) } catch (e) { return J({ error: true }, 500, NS) }
  return J(Object.assign({ ok: true }, out(v)), 200, NS);
}
