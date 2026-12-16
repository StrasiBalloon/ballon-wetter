/* Wetterarchiv: die letzten 30 Tage der Wetterprognosen aller genutzten Modelle (ICON-D2, ICON-EU, ECMWF, GFS, meteoblue), rollierend.
   Geschrieben vom GitHub-Lauf «Wetterarchiv» (tools/wxarch.js), gelesen von /api/wxarch für «Nachrechnen» und das Nachrechnen der Live-Fahrten.

   Ablage im Cloudflare-Speicher (KV), ein Block je Tag, Modell und Gebiet:
     wxa:<JJJJ-MM-TT>:<modell>:<gebiet>  → { v, day, m, r, pl, nla, nlo, el:[Höhe je Punkt], at:[24 Abrufzeiten in min], run:[24 Modellläufe in min|0], d:<base64> }
     wxa:idx                             → { d: { Tag: { 'modell|gebiet': { n: belegte Stunden, b: Bytes, at } } }, mb: { 'JJJJ-MM-TT': Abrufe }, mbr: { Tag: Läufe }, om: { Tag: gewichtete Open-Meteo-Abrufe },
                                             runs: { 'modell|gebiet': { run: Start des zuletzt archivierten Modelllaufs in ms (0 = unbekannt), at } }, last: { at, … Zähler } }
   d: je Stunde (0–23 UTC), Punkt und Druckfläche 5 Bytes: u, v (Wind wohin, int8, 0.5 m/s), Höhe der Fläche (uint16, m), Wolken (uint8 %, 255 = fehlt).
   u = -128 heisst «keine Daten». Jeder Block trägt ein Ablaufdatum (KEEP_DAYS + 2 Tage), der Lauf löscht zusätzlich Tage älter als KEEP_DAYS aus dem Index.

   Regel je Stunde: Ein neuer Abruf ersetzt eine Stunde, die zum Abrufzeitpunkt noch in der Zukunft lag (frischere Prognose vor dem Ereignis).
   Stunden, die schon vorbei waren, behalten die letzte Prognose von vorher – sie werden nur gefüllt, wenn sie noch leer sind.
   So steht im Archiv je Stunde die jüngste Prognose, die man vor dem Start hätte haben können. */
export const KEEP_DAYS = 30;
export const PL = [1000, 950, 925, 900, 850, 800, 700, 600, 500];
export const PL_MB = [950, 900, 850, 800, 750, 700, 650, 600, 550, 500];
/* Gebiete: Schweiz und Alpenrand fein (0.25°, 12 × 23 Punkte), Europa grob (2.5°, 15 × 19 Punkte), meteoblue dünn über der Schweiz (0.5°, jeder Punkt ein Abruf) */
export const REG = {
  alp: { la0: 45.5, la1: 48.25, dla: 0.25, lo0: 5.5, lo1: 11, dlo: 0.25 },
  eu: { la0: 35, la1: 70, dla: 2.5, lo0: -10, lo1: 35, dlo: 2.5 },
  mb: { la0: 45.5, la1: 48, dla: 0.5, lo0: 5.5, lo1: 11, dlo: 0.5 }
};
export const MODELS = [
  { id: 'icon_d2', name: 'ICON-D2', src: 'om', reg: ['alp'] },
  { id: 'icon_eu', name: 'ICON-EU', src: 'om', reg: ['alp', 'eu'] },
  { id: 'ecmwf_ifs025', name: 'ECMWF', src: 'om', reg: ['alp', 'eu'] },
  { id: 'gfs_seamless', name: 'GFS', src: 'om', reg: ['alp', 'eu'] },
  { id: 'mb', name: 'meteoblue', src: 'mb', reg: ['mb'] }
];
export const plOf = m => m === 'mb' ? PL_MB : PL;
const r3 = x => Math.round(x * 1000) / 1000;
export function grid(r) { const g = typeof r === 'string' ? REG[r] : r, lats = [], lons = [];
  for (let y = g.la0; y <= g.la1 + 1e-9; y += g.dla) lats.push(r3(y)); for (let x = g.lo0; x <= g.lo1 + 1e-9; x += g.dlo) lons.push(r3(x)); return { lats, lons } }
export const dayOf = t => new Date(t).toISOString().slice(0, 10);
export const bkey = (day, m, r) => 'wxa:' + day + ':' + m + ':' + r;
export const IDX = 'wxa:idx';
const B5 = 5;

/* ---------- base64 ohne Buffer (läuft in Workers und Node) ---------- */
export function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
export function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u }

export function blank(day, m, r) { const g = grid(r), pl = plOf(m), n = g.lats.length * g.lons.length, d = new Uint8Array(24 * n * pl.length * B5);
  for (let i = 0; i < d.length; i += B5) { d[i] = 128; d[i + 4] = 255 }
  return { v: 1, day, m, r, pl, nla: g.lats.length, nlo: g.lons.length, el: new Array(n).fill(0), at: new Array(24).fill(0), run: new Array(24).fill(0), u8: d } }
export const pack = B => ({ v: B.v, day: B.day, m: B.m, r: B.r, pl: B.pl, nla: B.nla, nlo: B.nlo, el: B.el, at: B.at, run: B.run, d: b64(B.u8) });
export const unpack = o => o && o.d ? Object.assign({}, o, { u8: unb64(o.d) }) : null;
export const filled = B => B.at.filter(x => x > 0).length;

const q8 = x => Math.max(-127, Math.min(127, Math.round(x * 2)));
/* Ein Abruf (Zeitpunkt at, Modelllauf run) für einen Tag: H = { t:[ms], pts:[{ el, h }] }, h im Open-Meteo-Format
   (wind_speed_<p>hPa in km/h, wind_direction_<p>hPa, geopotential_height_<p>hPa, cloud_cover_<p>hPa). Gibt die Zahl der geschriebenen Stunden zurück. */
export function merge(B, H, at, run) {
  const n = B.nla * B.nlo, L = B.pl.length, d0 = Date.parse(B.day + 'T00:00:00Z'); let w = 0;
  if (!H || !H.pts || H.pts.length !== n) return 0;
  for (let k = 0; k < H.t.length; k++) { const h = Math.round((H.t[k] - d0) / 36e5); if (h < 0 || h > 23) continue;
    const hs = d0 + h * 36e5; if (B.at[h] && hs < at - 36e5) continue; /* schon vorbei beim Abruf und belegt → behalten */
    let ok = 0;
    for (let p = 0; p < n; p++) { const P = H.pts[p], hh = P.h; if (P.el != null) B.el[p] = Math.round(P.el);
      for (let l = 0; l < L; l++) { const pl = B.pl[l], sp = (hh['wind_speed_' + pl + 'hPa'] || [])[k], dr = (hh['wind_direction_' + pl + 'hPa'] || [])[k], z = (hh['geopotential_height_' + pl + 'hPa'] || [])[k], c = (hh['cloud_cover_' + pl + 'hPa'] || [])[k], o = ((h * n + p) * L + l) * B5;
        if (sp == null || dr == null || z == null) { B.u8[o] = 128; continue }
        const ms = sp / 3.6, r = dr * Math.PI / 180, u = -ms * Math.sin(r), v = -ms * Math.cos(r);
        B.u8[o] = q8(u) & 255; B.u8[o + 1] = q8(v) & 255; const zz = Math.max(0, Math.min(65535, Math.round(z))); B.u8[o + 2] = zz & 255; B.u8[o + 3] = zz >> 8; B.u8[o + 4] = c == null ? 255 : Math.max(0, Math.min(100, Math.round(c))); ok++ } }
    if (ok) { B.at[h] = Math.round(at / 60000); B.run[h] = run ? Math.round(run / 60000) : 0; w++ } }
  return w;
}
const s8 = b => b > 127 ? b - 256 : b;
/* Wert an Stunde h, Punkt p, Fläche l: { u, v (m/s), z (m), c (%|null) } oder null */
export function cell(B, h, p, l) { const o = ((h * B.nla * B.nlo + p) * B.pl.length + l) * B5; if (B.u8[o] === 128) return null;
  return { u: s8(B.u8[o]) / 2, v: s8(B.u8[o + 1]) / 2, z: B.u8[o + 2] | (B.u8[o + 3] << 8), c: B.u8[o + 4] === 255 ? null : B.u8[o + 4] } }

/* ---------- Lesen für «Nachrechnen» ----------
   box = { la0, la1, lo0, lo1, t0, t1 } (ms). Wählt je Modell das feinste Gebiet, das den Kasten (mit Rand) abdeckt,
   lädt die Tagesblöcke und liefert die Gitterzeilen im Open-Meteo-Format (B.parseOM/B.buildField im Browser nehmen sie direkt).
   Fehlt eine Stunde oder ein Tag, gilt das Modell als «nicht im Archiv» (miss) – der Browser holt es dann bei Open-Meteo (Historical Forecast). */
export const MAXPTS = 400, MAXH = 96;
const pad = x => String(x).padStart(2, '0');
const isoH = t => { const d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + ':00' };
export function pickReg(m, box) { const M = MODELS.find(x => x.id === m); if (!M) return null;
  for (const r of M.reg) { const g = REG[r], mg = r === 'eu' ? 2.5 : 0.25; if (box.la0 - mg >= g.la0 - 1e-9 && box.la1 + mg <= g.la1 + 1e-9 && box.lo0 - mg >= g.lo0 - 1e-9 && box.lo1 + mg <= g.lo1 + 1e-9) return r }
  return null }
export async function readBox(kv, box, now, only) {
  now = now || Date.now(); const out = {}, t0 = Math.floor(box.t0 / 36e5) * 36e5 - 36e5, t1 = Math.ceil(box.t1 / 36e5) * 36e5 + 36e5;
  if (now - t0 > (KEEP_DAYS + 1) * 864e5) { for (const M of MODELS) out[M.id] = { miss: 'alt' }; return out }
  if ((t1 - t0) / 36e5 > MAXH) { for (const M of MODELS) out[M.id] = { miss: 'lang' }; return out }
  for (const M of MODELS) { if (only && !only.includes(M.id)) { out[M.id] = { miss: 'aus' }; continue }
    const r = pickReg(M.id, box); if (!r) { out[M.id] = { miss: 'gebiet' }; continue }
    const g = grid(r), G = REG[r], mg = r === 'eu' ? 2.5 : r === 'mb' ? 0.5 : 0.25;
    const iy0 = Math.max(0, Math.floor((box.la0 - mg - G.la0) / G.dla)), iy1 = Math.min(g.lats.length - 1, Math.ceil((box.la1 + mg - G.la0) / G.dla));
    const ix0 = Math.max(0, Math.floor((box.lo0 - mg - G.lo0) / G.dlo)), ix1 = Math.min(g.lons.length - 1, Math.ceil((box.lo1 + mg - G.lo0) / G.dlo));
    if ((iy1 - iy0 + 1) * (ix1 - ix0 + 1) > MAXPTS || iy1 - iy0 < 1 || ix1 - ix0 < 1) { out[M.id] = { miss: 'gross' }; continue }
    const blocks = {}, hrs = []; let miss = null;
    for (let t = t0; t <= t1; t += 36e5) { const d = dayOf(t); if (!(d in blocks)) blocks[d] = unpack(await kv.get(bkey(d, M.id, r), { type: 'json' }).catch(() => null));
      const B = blocks[d], h = new Date(t).getUTCHours(); if (!B || !B.at[h]) { miss = 'luecke'; break } hrs.push([t, B, h]) }
    if (miss) { out[M.id] = { miss }; continue }
    const L = plOf(M.id), rows = [], runs = new Set();
    for (const [, B, h] of hrs) if (B.run[h]) runs.add(B.run[h] * 60000);
    for (let iy = iy0; iy <= iy1; iy++) { const row = [];
      for (let ix = ix0; ix <= ix1; ix++) { const p = iy * g.lons.length + ix, hr = { time: hrs.map(x => isoH(x[0])) };
        for (const pl of L) { hr['wind_speed_' + pl + 'hPa'] = []; hr['wind_direction_' + pl + 'hPa'] = []; hr['geopotential_height_' + pl + 'hPa'] = []; if (M.src === 'om') hr['cloud_cover_' + pl + 'hPa'] = [] }
        for (const [, B, h] of hrs) L.forEach((pl, l) => { const c = cell(B, h, p, l), sp = c ? Math.hypot(c.u, c.v) * 3.6 : null, dr = c ? (Math.atan2(-c.u, -c.v) * 180 / Math.PI + 360) % 360 : null;
          hr['wind_speed_' + pl + 'hPa'].push(sp == null ? null : Math.round(sp * 10) / 10); hr['wind_direction_' + pl + 'hPa'].push(dr == null ? null : Math.round(dr)); hr['geopotential_height_' + pl + 'hPa'].push(c ? c.z : null); if (M.src === 'om') hr['cloud_cover_' + pl + 'hPa'].push(c ? c.c : null) });
        row.push({ latitude: g.lats[iy], longitude: g.lons[ix], elevation: hrs[0][1].el[p] || 0, utc_offset_seconds: 0, hourly: hr }) }
      rows.push(row) }
    out[M.id] = { reg: r, pl: L, lats: g.lats.slice(iy0, iy1 + 1), lons: g.lons.slice(ix0, ix1 + 1), rows, runs: [...runs].sort() } }
  return out;
}

/* ---------- Index und rollierendes Löschen ---------- */
export function prune(idx, now) { const lim = dayOf(now - KEEP_DAYS * 864e5), gone = [];
  for (const d of Object.keys(idx.d || {})) if (d < lim) { for (const k of Object.keys(idx.d[d])) { const [m, r] = k.split('|'); gone.push(bkey(d, m, r)) } delete idx.d[d] }
  for (const d of Object.keys(idx.mb || {})) if (d < lim) delete idx.mb[d];
  for (const d of Object.keys(idx.mbr || {})) if (d < lim) delete idx.mbr[d];
  for (const d of Object.keys(idx.om || {})) if (d < lim) delete idx.om[d];
  return gone }
export const TTL = (KEEP_DAYS + 2) * 86400;
