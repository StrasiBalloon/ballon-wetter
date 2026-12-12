/* Wetterarchiv füllen (GitHub-Lauf «Wetterarchiv», alle 6 Stunden – Zeitplan erst nach «freigeben» aktiv).
   Holt für jedes Modell und Gebiet (lib/wxarch.js) die Prognose für heute und morgen (UTC), legt sie verdichtet in Tagesblöcke im Cloudflare-Speicher
   und löscht Tage, die älter als 30 Tage sind. Mehrfaches Laufen schadet nicht (gleiche Stunden werden nur durch frischere Prognosen ersetzt).
   Kosten-Deckel:
     WXA_OM_CAP  gewichtete Open-Meteo-Abrufe je Lauf (Standard 9000; Open-Meteo zählt je Ort und je angefangene 10 Variablen)
     WXA_MB_CAP  meteoblue-Abrufe je Tag (Standard 80; jeder Punkt ist ein Abruf) – ohne MB_KEY wird meteoblue übersprungen
     WXA_MB_RUNS meteoblue-Läufe je Tag (Standard 1)
   Öffentliches Protokoll: nur Zähler und Dauer – keine Adressen, Schlüssel oder Orte. */
const path = require('path'), { make } = require('./kv.js');
const R = path.join(__dirname, '..');
const CHUNK = 100;
function core() { if (!globalThis.B) require(path.join(R, 'core.js')); return globalThis.B }
const iso = t => new Date(t).toISOString().slice(0, 13) + ':00';
async function get(fetcher, u, tries) { let e = null; for (let i = 0; i < (tries || 2); i++) { try { const r = await fetcher(u); if (r.ok) return await r.json(); e = new Error('HTTP ' + r.status); if (r.status === 400 || r.status === 401 || r.status === 403) break } catch (x) { e = x } if (i + 1 < (tries || 2)) await new Promise(r => setTimeout(r, 400)) } throw e }
/* Open-Meteo: ein Gebiet eines Modells, heute 00 bis morgen 23 UTC, in Stücken zu 100 Orten → { t, pts:[{el,h}] } */
async function omGrid(A, m, r, d0, env, fetcher, cnt) {
  const g = A.grid(r), pts = []; for (const la of g.lats) for (const lo of g.lons) pts.push([la, lo]);
  const vars = A.PL.map(p => ['wind_speed_' + p + 'hPa', 'wind_direction_' + p + 'hPa', 'geopotential_height_' + p + 'hPa', 'cloud_cover_' + p + 'hPa']).flat();
  const host = env.OM_KEY ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com', out = []; let t = null;
  for (let i = 0; i < pts.length; i += CHUNK) { const c = pts.slice(i, i + CHUNK);
    const q = new URLSearchParams({ latitude: c.map(p => p[0]).join(','), longitude: c.map(p => p[1]).join(','), hourly: vars.join(','), models: m, wind_speed_unit: 'kmh', timezone: 'GMT', start_hour: iso(d0), end_hour: iso(d0 + 47 * 36e5) });
    if (env.OM_KEY) q.set('apikey', env.OM_KEY);
    const j = await get(fetcher, host + '/v1/forecast?' + q.toString()); cnt.om += c.length * Math.ceil(vars.length / 10);
    const L = Array.isArray(j) ? j : [j]; if (L.length !== c.length) throw new Error('unvollständig');
    for (const x of L) { if (!x.hourly || !x.hourly.time) throw new Error('ohne Daten'); if (!t) t = x.hourly.time.map(s => Date.parse(s + ':00Z')); out.push({ el: x.elevation, h: x.hourly }) } }
  return { t, pts: out };
}
/* meteoblue: jeder Punkt ein Abruf (Paket profilewind-1h_profileheight-1h, 2 Tage) → { t, pts, run } */
async function mbGrid(A, d0, env, fetcher, cnt, cap) {
  const B = core(), g = A.grid('mb'), out = []; let t = null, run = 0;
  for (const la of g.lats) for (const lo of g.lons) { if (cnt.mb >= cap) throw new Error('Deckel');
    const u = new URL(B.mbUrl(la, lo, env.MB_KEY)); u.searchParams.set('forecastDays', '2'); cnt.mb++;
    const j = B.mbFind(await get(fetcher, u.toString(), 1)), S = B.mbParse(j, la, lo); if (!t) t = S.t; if (S.t.length !== t.length || S.t[0] !== t[0]) throw new Error('Zeitachse');
    if (S.run && !run) { const x = Date.parse(String(S.run).replace(' ', 'T') + (String(S.run).length <= 16 ? ':00Z' : '')); if (isFinite(x)) run = x }
    out.push({ el: S.elev, h: S.h }) }
  return { t, pts: out, run };
}
async function run(o) {
  o = o || {}; const env = o.env || process.env, kv = o.kv || make(env), fetcher = o.fetch || fetch, now = o.now || Date.now(), t0 = Date.now();
  const A = await import(path.join(R, 'lib/wxarch.js'));
  const OMCAP = +(env.WXA_OM_CAP || 9000), MBCAP = +(env.WXA_MB_CAP || 80), MBRUNS = +(env.WXA_MB_RUNS || 1);
  const cnt = { bloecke: 0, stunden: 0, om: 0, mb: 0, uebersprungen: 0, fehler: 0, geloescht: 0, bytes: 0 };
  const idx = (await kv.get(A.IDX).catch(() => null)) || {}; idx.d = idx.d || {}; idx.mb = idx.mb || {}; idx.mbr = idx.mbr || {};
  const d0 = Date.parse(A.dayOf(now) + 'T00:00:00Z'), days = [A.dayOf(d0), A.dayOf(d0 + 864e5)];
  /* Reihenfolge = Vorrang beim Deckel: erst die Alpen aller Modelle, dann Europa, zuletzt meteoblue */
  const jobs = []; for (const r of ['alp', 'eu', 'mb']) for (const M of A.MODELS) if (M.reg.includes(r)) jobs.push({ M, r });
  const save = async (M, r, H, run) => {
    for (const d of days) { const k = A.bkey(d, M.id, r), B = A.unpack(await kv.get(k).catch(() => null)) || A.blank(d, M.id, r);
      const w = A.merge(B, H, now, run); if (!w) continue; const P = A.pack(B), s = JSON.stringify(P);
      await kv.put(k, P, A.TTL); cnt.bloecke++; cnt.stunden += w; cnt.bytes += s.length;
      (idx.d[d] = idx.d[d] || {})[M.id + '|' + r] = { n: A.filled(B), b: s.length, at: now } } };
  for (const { M, r } of jobs) {
    try {
      if (M.src === 'om') { const g = A.grid(r), need = g.lats.length * g.lons.length * Math.ceil(A.PL.length * 4 / 10);
        if (cnt.om + need > OMCAP) { cnt.uebersprungen++; continue }
        await save(M, r, await omGrid(A, M.id, r, d0, env, fetcher, cnt), 0) }
      else { if (!env.MB_KEY) { cnt.uebersprungen++; continue }
        const today = days[0], used = idx.mb[today] || 0, runs = idx.mbr[today] || 0, g = A.grid('mb'), need = g.lats.length * g.lons.length;
        if (runs >= MBRUNS || used + need > MBCAP) { cnt.uebersprungen++; continue }
        const c = { mb: 0 }; try { const H = await mbGrid(A, d0, env, fetcher, c, MBCAP - used); await save(M, r, H, H.run) } finally { idx.mb[today] = used + c.mb; idx.mbr[today] = runs + 1; cnt.mb += c.mb } }
    } catch (e) { cnt.fehler++ } }
  /* rollierend löschen: Tage älter als 30 Tage (Blöcke laufen zusätzlich von selbst ab) */
  for (const k of A.prune(idx, now)) { try { await kv.del(k); cnt.geloescht++ } catch (e) { cnt.fehler++ } }
  cnt.dauer = Math.round((Date.now() - t0) / 1000);
  idx.last = Object.assign({ at: now }, cnt); await kv.put(A.IDX, idx);
  return cnt;
}
module.exports = { run };
if (require.main === module) (async () => {
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt – übersprungen.'); return }
  const c = await run({ kv });
  console.log('Wetterarchiv: Blöcke ' + c.bloecke + ' · Stunden ' + c.stunden + ' · Open-Meteo (gewichtet) ' + c.om + ' · meteoblue ' + c.mb + ' · übersprungen ' + c.uebersprungen + ' · gelöscht ' + c.geloescht + ' · Fehler ' + c.fehler + ' · ' + Math.round(c.bytes / 1024) + ' KB · ' + c.dauer + ' s');
})().catch(() => { console.log('Abbruch (Einzelheiten nicht im öffentlichen Protokoll)'); process.exit(1) });
