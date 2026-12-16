/* Wetterarchiv füllen (GitHub-Lauf «Wetterarchiv», stündlich – Zeitplan erst nach «freigeben» aktiv).
   Je Open-Meteo-Modell fragt der Lauf zuerst, welcher Modelllauf der jüngste ist (https://api.open-meteo.com/data/<modell>/static/meta.json,
   Feld last_run_initialisation_time; diese Abfrage zählt laut Open-Meteo nicht zu den Abrufgrenzen). Nur bei einem NEUEN Lauf holt er die Prognose
   für heute und morgen (UTC), legt sie verdichtet in Tagesblöcke im Cloudflare-Speicher und löscht Tage, die älter als 30 Tage sind.
   Bereits archivierte Läufe werden nie nochmals geholt (idx.runs). Mehrfaches Laufen schadet nicht.
   Kosten-Deckel:
     WXA_MODELS    welche Modelle archiviert werden, Komma-getrennt aus icon_d2, icon_eu, ecmwf_ifs025, gfs_seamless, mb (meteoblue; «meteoblue» geht auch).
                   Standard im Code: alle. Im Workflow steht nur «mb»: Seit 16.12.2026 sichert das Archiv nur noch meteoblue, die Open-Meteo-Modelle
                   holt «Nachrechnen» im Browser bei Open-Meteo (Historical Forecast). Der Open-Meteo-Teil bleibt im Code; zum Einschalten WXA_MODELS erweitern.
     WXA_OM_CAP    gewichtete Open-Meteo-Abrufe je Lauf (Standard 9000; Open-Meteo zählt je Ort und je angefangene 10 Variablen)
     WXA_OM_DAY    gewichtete Open-Meteo-Abrufe je UTC-Tag (Standard 40000; Europa fällt zuerst weg)
     WXA_OM_PERMIN gewichtete Abrufe je Minute ohne OM_KEY (Standard 450; die freie Schnittstelle erlaubt 600), mit OM_KEY keine Bremse
     WXA_MB_CAP    meteoblue-Abrufe je Tag (Standard 80; jeder Punkt ist ein Abruf) – ohne MB_KEY wird meteoblue übersprungen
     WXA_MB_RUNS   meteoblue-Läufe je Tag (Standard 1)
     WXA_MB_HOUR   frühestens ab dieser UTC-Stunde holt der Lauf meteoblue (Standard 5, nach dem Nachtlauf von meteoblue)
   Öffentliches Protokoll: nur Zähler und Dauer – keine Adressen, Schlüssel oder Orte. */
const path = require('path'), { make } = require('./kv.js');
const R = path.join(__dirname, '..');
const CHUNK = 100;
function core() { if (!globalThis.B) require(path.join(R, 'core.js')); return globalThis.B }
const iso = t => new Date(t).toISOString().slice(0, 13) + ':00';
const sleepT = ms => new Promise(r => setTimeout(r, ms));
/* Abruf mit Wiederholung. Zählt nur Statuscodes (cnt.http), nie Texte. Bei 429 (Minutengrenze) wartet er 65 s. */
async function get(fetcher, u, tries, X) { X = X || {}; let e = null; const sl = X.sleep || sleepT;
  for (let i = 0; i < (tries || 2); i++) { let wait = 400;
    try { const r = await fetcher(u); if (r.ok) return await r.json(); e = new Error('HTTP ' + r.status); if (X.cnt) { const h = X.cnt.http = X.cnt.http || {}; h[r.status] = (h[r.status] || 0) + 1 } if (r.status === 429) wait = 65000; if (r.status === 400 || r.status === 401 || r.status === 403) break }
    catch (x) { e = x; if (X.cnt) { const h = X.cnt.http = X.cnt.http || {}; h.netz = (h.netz || 0) + 1 } }
    if (i + 1 < (tries || 2)) await sl(wait) }
  throw e }
/* Bremse für die freie Schnittstelle: höchstens perMin gewichtete Abrufe in 60 s */
function pacer(perMin, clock, sleep) { const L = []; return async w => { if (!perMin) return;
  for (;;) { const t = clock(); while (L.length && L[0][0] <= t - 60000) L.shift(); const sum = L.reduce((a, x) => a + x[1], 0); if (sum + w <= perMin || !L.length) { L.push([t, w]); return } await sleep(Math.max(1000, L[0][0] + 60000 - t + 500)) } } }
/* Modell → Namen der Open-Meteo-Metadaten (erster, der antwortet; die Namen sind aus der Doku, nicht gegen den Dienst geprüft) */
const META = { icon_d2: ['dwd_icon_d2', 'dwd_icon_d2_native'], icon_eu: ['dwd_icon_eu', 'dwd_icon_eu_native'], ecmwf_ifs025: ['ecmwf_ifs025'], gfs_seamless: ['ncep_gfs025'] };
/* jüngster Modelllauf: { init, avail } in ms oder null (unbekannt) */
async function omMeta(m, env, fetcher, now, X) {
  const host = env.OM_KEY ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com';
  for (const k of META[m] || []) { try { const j = await get(fetcher, host + '/data/' + k + '/static/meta.json?cache_buster=' + now, 1, X), ms = x => +x < 1e11 ? +x * 1000 : +x;
    if (j && isFinite(j.last_run_initialisation_time) && +j.last_run_initialisation_time > 0) return { init: ms(j.last_run_initialisation_time), avail: isFinite(j.last_run_availability_time) ? ms(j.last_run_availability_time) : 0 } } catch (e) {} }
  return null }
/* Open-Meteo: ein Gebiet eines Modells, heute 00 bis morgen 23 UTC, in Stücken zu 100 Orten → { t, pts:[{el,h}] } */
async function omGrid(A, m, r, d0, env, fetcher, cnt, X) {
  const g = A.grid(r), pts = []; for (const la of g.lats) for (const lo of g.lons) pts.push([la, lo]);
  const vars = A.PL.map(p => ['wind_speed_' + p + 'hPa', 'wind_direction_' + p + 'hPa', 'geopotential_height_' + p + 'hPa', 'cloud_cover_' + p + 'hPa']).flat();
  const host = env.OM_KEY ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com', out = []; let t = null;
  for (let i = 0; i < pts.length; i += CHUNK) { const c = pts.slice(i, i + CHUNK);
    const q = new URLSearchParams({ latitude: c.map(p => p[0]).join(','), longitude: c.map(p => p[1]).join(','), hourly: vars.join(','), models: m, wind_speed_unit: 'kmh', timezone: 'GMT', start_hour: iso(d0), end_hour: iso(d0 + 47 * 36e5) });
    if (env.OM_KEY) q.set('apikey', env.OM_KEY);
    const w = c.length * Math.ceil(vars.length / 10); if (X.pace) await X.pace(w); const j = await get(fetcher, host + '/v1/forecast?' + q.toString(), 3, X); cnt.om += w;
    const L = Array.isArray(j) ? j : [j]; if (L.length !== c.length) throw new Error('unvollständig');
    for (const x of L) { if (!x.hourly || !x.hourly.time) throw new Error('ohne Daten'); if (!t) t = x.hourly.time.map(s => Date.parse(s + ':00Z')); out.push({ el: x.elevation, h: x.hourly }) } }
  return { t, pts: out };
}
/* meteoblue: jeder Punkt ein Abruf (Paket profilewind-1h_profileheight-1h, 2 Tage) → { t, pts, run } */
async function mbGrid(A, d0, env, fetcher, cnt, cap) {
  const B = core(), g = A.grid('mb'), out = []; let t = null, run = 0;
  for (const la of g.lats) for (const lo of g.lons) { if (cnt.mb >= cap) throw new Error('Deckel');
    const u = new URL(B.mbUrl(la, lo, env.MB_KEY)); u.searchParams.set('forecastDays', '2'); cnt.mb++;
    const j = B.mbFind(await get(fetcher, u.toString(), 1, { cnt })), S = B.mbParse(j, la, lo); if (!t) t = S.t; if (S.t.length !== t.length || S.t[0] !== t[0]) throw new Error('Zeitachse');
    if (S.run && !run) { const x = Date.parse(String(S.run).replace(' ', 'T') + (String(S.run).length <= 16 ? ':00Z' : '')); if (isFinite(x)) run = x }
    out.push({ el: S.elev, h: S.h }) }
  return { t, pts: out, run };
}
async function run(o) {
  o = o || {}; const env = o.env || process.env, kv = o.kv || make(env), fetcher = o.fetch || fetch, now = o.now || Date.now(), t0 = Date.now(), sleep = o.sleep || sleepT, clock = o.clock || Date.now;
  const A = await import(path.join(R, 'lib/wxarch.js'));
  const OMCAP = +(env.WXA_OM_CAP || 9000), OMDAY = +(env.WXA_OM_DAY || 40000), MBCAP = +(env.WXA_MB_CAP || 80), MBRUNS = +(env.WXA_MB_RUNS || 1), MBHOUR = env.WXA_MB_HOUR === undefined || env.WXA_MB_HOUR === '' ? 5 : +env.WXA_MB_HOUR;
  const PERMIN = env.OM_KEY ? 0 : +(env.WXA_OM_PERMIN || 450), AVAIL_WAIT = 10 * 60000, FALLBACK = 6 * 36e5;
  const cnt = { bloecke: 0, stunden: 0, om: 0, mb: 0, neu: 0, unveraendert: 0, ohneMeta: 0, uebersprungen: 0, fehler: 0, geloescht: 0, bytes: 0, http: {} };
  const X = { cnt, sleep, pace: pacer(PERMIN, clock, sleep) };
  const idx = (await kv.get(A.IDX).catch(() => null)) || {}; idx.d = idx.d || {}; idx.mb = idx.mb || {}; idx.mbr = idx.mbr || {}; idx.om = idx.om || {}; idx.runs = idx.runs || {};
  const d0 = Date.parse(A.dayOf(now) + 'T00:00:00Z'), days = [A.dayOf(d0), A.dayOf(d0 + 864e5)], today = days[0]; let dirty = false;
  /* Reihenfolge = Vorrang beim Deckel: erst die Alpen aller Modelle, dann Europa, zuletzt meteoblue */
  const want = String(env.WXA_MODELS || '').split(',').map(x => x.trim().toLowerCase().replace(/^meteoblue$/, 'mb')).filter(Boolean), on = M => !want.length || want.includes(M.id);
  const jobs = []; for (const r of ['alp', 'eu', 'mb']) for (const M of A.MODELS) if (M.reg.includes(r) && on(M)) jobs.push({ M, r });
  const arch = A.MODELS.filter(on).map(M => M.id); if (JSON.stringify(idx.arch || []) !== JSON.stringify(arch)) { idx.arch = arch; dirty = true }
  const save = async (M, r, H, run) => {
    for (const d of days) { const k = A.bkey(d, M.id, r), B = A.unpack(await kv.get(k).catch(() => null)) || A.blank(d, M.id, r);
      const w = A.merge(B, H, now, run); if (!w) continue; const P = A.pack(B), s = JSON.stringify(P);
      await kv.put(k, P, A.TTL); cnt.bloecke++; cnt.stunden += w; cnt.bytes += s.length;
      (idx.d[d] = idx.d[d] || {})[M.id + '|' + r] = { n: A.filled(B), b: s.length, at: now } } };
  const metas = {};
  for (const { M, r } of jobs) {
    try {
      if (M.src === 'om') { const g = A.grid(r), need = g.lats.length * g.lons.length * Math.ceil(A.PL.length * 4 / 10), key = M.id + '|' + r, prev = idx.runs[key];
        /* neuer Modelllauf? Abfrage der Metadaten (einmal je Modell und Lauf), sonst alle 6 h als Notlösung */
        if (!(M.id in metas)) metas[M.id] = await omMeta(M.id, env, fetcher, now, X); const mt = metas[M.id]; let run = 0;
        if (mt) { if (mt.avail && now < mt.avail + AVAIL_WAIT) { cnt.unveraendert++; continue } /* gerade erst bereit: nächster Lauf */
          if (prev && prev.run >= mt.init) { cnt.unveraendert++; continue } run = mt.init }
        else { cnt.ohneMeta++; if (prev && now - prev.at < FALLBACK) { cnt.unveraendert++; continue } }
        if (cnt.om + need > OMCAP || (idx.om[today] || 0) + cnt.om + need > OMDAY) { cnt.uebersprungen++; continue }
        const before = cnt.om; try { await save(M, r, await omGrid(A, M.id, r, d0, env, fetcher, cnt, X), run) } finally { idx.om[today] = (idx.om[today] || 0) + (cnt.om - before); dirty = true }
        idx.runs[key] = { run, at: now }; cnt.neu++; dirty = true }
      else { if (!env.MB_KEY) { cnt.uebersprungen++; continue }
        const used = idx.mb[today] || 0, runs = idx.mbr[today] || 0, g = A.grid('mb'), need = g.lats.length * g.lons.length;
        if (new Date(now).getUTCHours() < MBHOUR) { cnt.unveraendert++; continue }
        if (runs >= MBRUNS || used + need > MBCAP) { cnt.unveraendert++; continue }
        const c = { mb: 0, http: {} }; try { const H = await mbGrid(A, d0, env, fetcher, c, MBCAP - used); await save(M, r, H, H.run) } finally { idx.mb[today] = used + c.mb; idx.mbr[today] = runs + 1; cnt.mb += c.mb; dirty = true; for (const h in c.http) cnt.http[h] = (cnt.http[h] || 0) + c.http[h] } }
    } catch (e) { cnt.fehler++ } }
  /* rollierend löschen: Tage älter als 30 Tage (Blöcke laufen zusätzlich von selbst ab) */
  for (const k of A.prune(idx, now)) { try { await kv.del(k); cnt.geloescht++; dirty = true } catch (e) { cnt.fehler++ } }
  cnt.dauer = Math.round((Date.now() - t0) / 1000);
  /* Index nur schreiben, wenn sich etwas geändert hat (spart Schreibvorgänge im Cloudflare-Speicher), sonst höchstens alle 6 h als Lebenszeichen */
  if (dirty || cnt.fehler || !idx.last || now - idx.last.at >= FALLBACK) { idx.last = Object.assign({ at: now }, cnt); await kv.put(A.IDX, idx); cnt.idxGeschrieben = 1 }
  return cnt;
}
module.exports = { run };
if (require.main === module) (async () => {
  if (/^(none|aus|off)$/i.test(String(process.env.WXA_MODELS || '').trim())) { console.log('Wetterarchiv ist abgeschaltet (WXA_MODELS=none) – nichts geholt.'); return }
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt – übersprungen.'); return }
  const c = await run({ kv }), codes = Object.entries(c.http).length ? ' (HTTP ' + Object.entries(c.http).map(([k, n]) => (/^\d+$/.test(k) ? k : 'Netz') + '×' + (+n || 0)).join(' ') + ')' : '';
  console.log('Wetterarchiv: Blöcke ' + c.bloecke + ' · Stunden ' + c.stunden + ' · neue Läufe ' + c.neu + ' · unverändert ' + c.unveraendert + ' · ohne Metadaten ' + c.ohneMeta + ' · Open-Meteo (gewichtet) ' + c.om + ' · meteoblue ' + c.mb + ' · übersprungen ' + c.uebersprungen + ' · gelöscht ' + c.geloescht + ' · Fehler ' + c.fehler + codes + ' · ' + Math.round(c.bytes / 1024) + ' KB · ' + c.dauer + ' s');
})().catch(() => { console.log('Abbruch (Einzelheiten nicht im öffentlichen Protokoll)'); process.exit(1) });
