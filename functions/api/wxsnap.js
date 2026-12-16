import { J, DB, session, mbAllowed, tooMany, body } from '../../lib/auth.js';
/* Momentaufnahme der meteoblue-Daten einer Fahrt («Prognose vor dem Start»), nur für Konten mit meteoblue (lib/auth.js mbOf).
   Die App legt hier ab, was sie für die Fahrt ohnehin von meteoblue geladen hat. Dieser Endpunkt ruft meteoblue NIE selbst auf (0 Credits).
   POST { trip, t0, t1, lats, lons, rows:[[ { t:[ms], h:{ wind_speed_<p>hPa:[…], wind_direction_<p>hPa, geopotential_height_<p>hPa }, elev, run, lat, lon } ]] }  → { ok, n }
   GET  ?la0=&la1=&lo0=&lo1=&t0=&t1=   → { snap: { reg:'snap', pl, lats, lons, rows (Open-Meteo-Format), runs } | null }  – jüngste passende Momentaufnahme des Kontos
   Ablage: wxs:<konto>:<t0-Stunde>:<fahrt>, 30 Tage. Begrenzt: höchstens 9 Punkte, 96 Stunden, 200 KB. */
export const KEEP = 30 * 86400, MAXB = 200000, MAXH = 96, MAXPT = 9;
const PL = [950, 900, 850, 800, 750, 700, 650, 600, 550, 500], H = 36e5;
const iso = t => new Date(t).toISOString().slice(0, 16);
const NC = { 'cache-control': 'private, no-store' };
const num = x => typeof x === 'number' && isFinite(x) ? Math.round(x * 100) / 100 : null;
/* Eingabe prüfen und auf den Fahrtzeitraum kürzen → Open-Meteo-Zeilen */
export function pack(b) {
  const t0 = +b.t0, t1 = +b.t0 === +b.t0 ? +b.t1 : NaN; if (!isFinite(t0) || !isFinite(t1) || t1 < t0 || t1 - t0 > (MAXH - 2) * H) return null;
  const lats = (b.lats || []).map(Number), lons = (b.lons || []).map(Number), R = b.rows; if (!Array.isArray(R) || !lats.length || !lons.length || lats.length * lons.length > MAXPT || R.length !== lats.length || !lats.every(isFinite) || !lons.every(isFinite)) return null;
  const a = Math.floor(t0 / H) * H - H, z = Math.ceil(t1 / H) * H + H; let run = 0; const rows = [];
  for (let y = 0; y < lats.length; y++) { if (!Array.isArray(R[y]) || R[y].length !== lons.length) return null; const row = [];
    for (let x = 0; x < lons.length; x++) { const S = R[y][x]; if (!S || !Array.isArray(S.t) || !S.h) return null;
      const idx = []; S.t.forEach((t, i) => { if (t >= a && t <= z) idx.push(i) }); if (!idx.length) return null;
      const hr = { time: idx.map(i => iso(S.t[i])) }; let n = 0;
      for (const p of PL) { const sp = S.h['wind_speed_' + p + 'hPa'], dr = S.h['wind_direction_' + p + 'hPa'], g = S.h['geopotential_height_' + p + 'hPa']; if (!sp || !dr || !g) continue;
        hr['wind_speed_' + p + 'hPa'] = idx.map(i => num(sp[i])); hr['wind_direction_' + p + 'hPa'] = idx.map(i => num(dr[i])); hr['geopotential_height_' + p + 'hPa'] = idx.map(i => num(g[i])); n++ }
      if (!n) return null; const r = Date.parse(String(S.run || '').replace(' ', 'T') + (String(S.run || '').length <= 16 ? ':00Z' : '')); if (isFinite(r) && r > run) run = r;
      row.push({ latitude: lats[y], longitude: lons[x], elevation: num(S.elev) || 0, utc_offset_seconds: 0, hourly: hr }) }
    rows.push(row) }
  const o = { v: 1, t0: a, t1: z, run, reg: 'snap', pl: PL.filter(p => rows[0][0].hourly['wind_speed_' + p + 'hPa']), lats, lons, rows, runs: run ? [run] : [] };
  return JSON.stringify(o).length > MAXB ? null : o;
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (!(await mbAllowed(env, s.email))) return J({ error: true, code: 'mb_paket', reason: 'meteoblue ist nicht im Paket' }, 403);
  if (await tooMany(env, 'wxs:' + s.email, 20)) return J({ error: true, code: 'limit', reason: 'Zu viele Speicherungen – bitte 15 Minuten warten.' }, 429);
  const b = await body(request), o = pack(b); if (!o) return J({ error: true, code: 'action', reason: 'Ungültige Momentaufnahme' }, 400);
  const trip = String(b.trip || '').replace(/[^\w.-]/g, '').slice(0, 40);
  await DB(env).put('wxs:' + s.email + ':' + Math.round(o.t0 / H) + ':' + trip, JSON.stringify(o), { expirationTtl: KEEP });
  return J({ ok: true, n: o.lats.length * o.lons.length }, 200, NC);
}
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (!(await mbAllowed(env, s.email))) return J({ snap: null }, 200, NC);
  const q = new URL(request.url).searchParams, box = ['la0', 'la1', 'lo0', 'lo1', 't0', 't1'].map(k => +q.get(k)); if (!box.every(isFinite)) return J({ error: true, code: 'action', reason: 'Ungültiger Ausschnitt' }, 400);
  const [la0, la1, lo0, lo1, t0, t1] = box, L = await DB(env).list({ prefix: 'wxs:' + s.email + ':' }); let best = null;
  for (const k of (L.keys || []).map(x => x.name).slice(0, 60)) { const o = await DB(env).get(k, { type: 'json' }).catch(() => null); if (!o || !o.rows) continue;
    const mg = 0.5; if (o.t0 > t0 - H || o.t1 < t1 || la0 < Math.min(...o.lats) - mg || la1 > Math.max(...o.lats) + mg || lo0 < Math.min(...o.lons) - mg || lo1 > Math.max(...o.lons) + mg) continue;
    if (!best || o.t0 > best.t0) best = o }
  return J({ snap: best }, 200, NC);
}
