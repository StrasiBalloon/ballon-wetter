/* Wetterarchiv (lib/wxarch.js, tools/wxarch.js, /api/wxarch): Verdichten, Stunden-Regel, Lauf mit Attrappen für Open-Meteo und meteoblue,
   Deckel, Wiederholung ohne Doppelungen, Lücke, 30-Tage-Grenze, rollierendes Löschen, Lesen im Open-Meteo-Format, Admin-Status unsichtbar.
   Alle Wetterdaten sind erfunden (Attrappe) – kein Netzabruf. Aufruf: node test/t_wxarch.mjs */
import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
const A = await import(R + 'lib/wxarch.js'), T = require(R + 'tools/wxarch.js'), Auth = await import(R + 'lib/auth.js'), EP = await import(R + 'functions/api/wxarch.js'), MW = await import(R + 'functions/_middleware.js');
require(R + 'core.js'); const B = globalThis.B;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
/* KV wie tools/kv.js (get → Objekt, put(k, v, ttl)) und wie in den Functions (get(k,{type:'json'})) – derselbe Speicher */
const mem = new Map(), ttl = new Map();
const kvT = { ok: true, get: async k => mem.has(k) ? JSON.parse(mem.get(k)) : null, put: async (k, v, t) => { mem.set(k, JSON.stringify(v)); if (t) ttl.set(k, t) }, del: async k => { mem.delete(k) }, list: async p => [...mem.keys()].filter(k => k.startsWith(p)) };
const kvF = { get: async (k, o) => { const v = mem.get(k); return v == null ? null : o && o.type === 'json' ? JSON.parse(v) : v }, put: async (k, v) => { mem.set(k, typeof v === 'string' ? v : JSON.stringify(v)) }, delete: async k => { mem.delete(k) }, list: async ({ prefix }) => ({ keys: [...mem.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };

/* erfundenes Wetter: Wind je Fläche und Stunde aus Ort und Zeit, damit sich Abrufe unterscheiden lassen (ver = Abrufnummer) */
let ver = 1; const calls = { om: 0, mb: 0, omFail: 0 }; let failOM = null;
const wind = (la, lo, p, t) => ({ sp: 10 + (1000 - p) / 20 + ver, dr: (200 + la + lo + t / 36e5 % 24) % 360, z: Math.round(44330 * (1 - Math.pow(p / 1013.25, 0.1903))), c: (p / 10 + ver) % 100 });
function omResp(u) { const q = u.searchParams, la = q.get('latitude').split(',').map(Number), lo = q.get('longitude').split(',').map(Number), s = Date.parse(q.get('start_hour') + ':00Z'), e = Date.parse(q.get('end_hour') + ':00Z'), vars = q.get('hourly').split(','), time = [];
  for (let t = s; t <= e; t += 36e5) time.push(new Date(t).toISOString().slice(0, 16));
  return la.map((a, i) => { const h = { time }; for (const v of vars) { const m = /^(wind_speed|wind_direction|geopotential_height|cloud_cover)_(\d+)hPa$/.exec(v), p = +m[2]; h[v] = time.map(ts => { const w = wind(a, lo[i], p, Date.parse(ts + ':00Z')); return m[1] === 'wind_speed' ? w.sp : m[1] === 'wind_direction' ? w.dr : m[1] === 'geopotential_height' ? w.z : w.c }) } return { latitude: a, longitude: lo[i], elevation: 500, hourly: h } }) }
function mbResp(u) { const la = +u.searchParams.get('lat'), lo = +u.searchParams.get('lon'), d = +u.searchParams.get('forecastDays'), t0 = Date.parse(new Date(NOW).toISOString().slice(0, 10) + 'T00:00:00Z'), time = [];
  for (let t = t0; t < t0 + d * 864e5; t += 36e5) time.push(t / 1000); const D = { time };
  for (const p of B.PL_MB) { D['windspeedprofile_' + p + '_mb'] = time.map(t => wind(la, lo, p, t * 1000).sp); D['winddirectionprofile_' + p + '_mb'] = time.map(t => wind(la, lo, p, t * 1000).dr); D['heightprofile_' + p + '_mb'] = time.map(() => wind(la, lo, p, 0).z) }
  return { metadata: { latitude: la, longitude: lo, height: 480, modelrun_utc: new Date(t0).toISOString().slice(0, 16).replace('T', ' ') }, data_1h: D } }
/* Metadaten: Open-Meteo-Name → jüngster Lauf (Sekunden, wie bei Open-Meteo); metaOff = Modelle ohne Antwort */
const META = {}, metaOff = new Set(); let metaCalls = 0, fail429 = 0; const setMeta = (init, avail) => { for (const k of ['dwd_icon_d2', 'dwd_icon_eu', 'ecmwf_ifs025', 'ncep_gfs025']) META[k] = { last_run_initialisation_time: init / 1000, last_run_availability_time: (avail == null ? init + 90 * 6e4 : avail) / 1000, update_interval_seconds: 10800 } };
const SL = []; const sleepF = async ms => { SL.push(ms) };
const fetcher = async url => { const u = new URL(url);
  if (/open-meteo/.test(u.hostname) && /^\/data\//.test(u.pathname)) { metaCalls++; const k = u.pathname.split('/')[2]; if (metaOff.has(k) || !META[k]) return new Response('x', { status: 404 }); return new Response(JSON.stringify(META[k]), { status: 200 }) }
  if (/open-meteo/.test(u.hostname)) { if (fail429 > 0) { fail429--; calls.omFail++; return new Response('x', { status: 429 }) } calls.om++; if (failOM && failOM(u)) { calls.omFail++; return new Response('x', { status: 502 }) } return new Response(JSON.stringify(omResp(u)), { status: 200 }) }
  if (/meteoblue/.test(u.hostname)) { calls.mb++; return new Response(JSON.stringify(mbResp(u)), { status: 200 }) }
  return new Response('nein', { status: 404 }) };
let NOW = Date.parse('2026-12-10T05:20:00Z'); const H = x => Date.parse('2026-12-10T' + x + ':00Z'); setMeta(H('00:00'));
let puts = 0; const put0 = kvT.put; kvT.put = async (...a) => { puts++; return put0(...a) };

/* 1 Verdichten: Hin und zurück */
{ const Bk = A.blank('2026-12-10', 'icon_eu', 'alp'), npts = Bk.nla * Bk.nlo, t = [Date.parse('2026-12-10T06:00:00Z')], pts = [];
  for (let p = 0; p < npts; p++) { const h = {}; for (const pl of A.PL) { h['wind_speed_' + pl + 'hPa'] = [36]; h['wind_direction_' + pl + 'hPa'] = [270]; h['geopotential_height_' + pl + 'hPa'] = [1500]; h['cloud_cover_' + pl + 'hPa'] = [40] } pts.push({ el: 450, h }) }
  const w = A.merge(Bk, { t, pts }, NOW, 0), c = A.cell(A.unpack(A.pack(Bk)), 6, 5, 3);
  ok(w === 1 && Math.abs(c.u - 10) < 0.26 && Math.abs(c.v) < 0.26 && c.z === 1500 && c.c === 40 && A.cell(Bk, 7, 5, 3) === null, 'Verdichten: Westwind 36 km/h → u = 10 m/s (±0.25), Höhe exakt, Wolken; leere Stunde = keine Daten');
  ok(Bk.u8.length === 24 * npts * A.PL.length * 5, 'Block: 5 Bytes je Stunde, Punkt und Fläche (' + Math.round(A.pack(Bk).d.length / 1024) + ' KB als Text für die Schweiz)') }

/* 2 Stunden-Regel: Zukunft wird ersetzt, Vergangenes bleibt, Leeres wird gefüllt */
{ const Bk = A.blank('2026-12-10', 'gfs_seamless', 'eu'), npts = Bk.nla * Bk.nlo, mk = sp => { const t = [], pts = []; for (let h = 0; h < 24; h++) t.push(Date.parse('2026-12-10T00:00:00Z') + h * 36e5);
    for (let p = 0; p < npts; p++) { const hh = {}; for (const pl of A.PL) { hh['wind_speed_' + pl + 'hPa'] = t.map(() => sp); hh['wind_direction_' + pl + 'hPa'] = t.map(() => 180); hh['geopotential_height_' + pl + 'hPa'] = t.map(() => 1000) } pts.push({ el: 0, h: hh }) } return { t, pts } };
  A.merge(Bk, mk(18), Date.parse('2026-12-10T02:00:00Z'), 0); const w2 = A.merge(Bk, mk(36), Date.parse('2026-12-10T12:10:00Z'), 0);
  ok(Math.abs(A.cell(Bk, 5, 0, 0).v - 5) < 0.3 && Math.abs(A.cell(Bk, 18, 0, 0).v - 10) < 0.3 && w2 === 12, 'Stunden-Regel: 05 UTC behält die Prognose von 02 UTC, 18 UTC nimmt die frischere von 12 UTC (12–23 UTC ersetzt)') }

/* 3 Lauf mit Attrappen: alle Modelle und Gebiete, meteoblue, Index, Ablaufdatum */
const env = { MB_KEY: 'attrappe', WXA_OM_CAP: '100000', WXA_MB_CAP: '80', WXA_MB_RUNS: '1', OM_KEY: 'attrappe' };
puts = 0; let c1 = await T.run({ env, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF }); const putsFirst = puts;
const idx1 = await kvT.get(A.IDX), d1 = '2026-12-10', d2 = '2026-12-11';
ok(c1.fehler === 0 && c1.bloecke === 16 && c1.mb === 72 && Object.keys(idx1.d[d1]).length === 8 && Object.keys(idx1.d[d2]).length === 8, 'Lauf: 8 Modell-Gebiete × 2 Tage geschrieben, meteoblue 72 Abrufe (Zähler im Index)');
ok(idx1.d[d1]['icon_eu|alp'].n === 24 && idx1.d[d2]['ecmwf_ifs025|eu'].n === 24 && ttl.get(A.bkey(d1, 'icon_d2', 'alp')) === A.TTL, 'Index: 24 Stunden je Block belegt; jeder Block mit Ablaufdatum (' + A.TTL / 86400 + ' Tage)');
const perDay = Object.values(idx1.d[d1]).reduce((s, x) => s + x.b, 0); ok(perDay > 1e5 && perDay < 8e6, 'Grösse je Tag gemessen: ' + Math.round(perDay / 1024) + ' KB (alle Modelle) → 30 Tage ≈ ' + Math.round(perDay * 30 / 1048576) + ' MB');
ok(c1.neu === 7 && c1.unveraendert === 0 && metaCalls === 4 && Object.values(idx1.runs).every(x => x.run === H('00:00')) && A.unpack(await kvT.get(A.bkey(d1, 'icon_d2', 'alp'))).run[9] === H('00:00') / 6e4, 'Neue Läufe: 4 Metadaten-Abfragen (je Modell eine), 7 Modell-Gebiete geholt, Modelllauf je Stunde im Block vermerkt');
ok(putsFirst === 16 + 1, 'Schreibvorgänge im ersten Lauf: 16 Blöcke + 1 Index = ' + putsFirst);
console.log('     Open-Meteo gewichtet je Lauf: ' + c1.om + ' · meteoblue je Tag: ' + c1.mb);
/* 4 Kein neuer Modelllauf → nichts holen, nichts schreiben; neuer Lauf → nur dieser, meteoblue nur einmal je Tag */
{ const om0 = calls.om, mb0 = calls.mb; puts = 0; NOW += 36e5; const c2 = await T.run({ env, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF });
  ok(c2.neu === 0 && c2.unveraendert === 8 && calls.om === om0 && calls.mb === mb0 && puts === 0 && c2.bloecke === 0, 'Stündlicher Lauf ohne neuen Modelllauf: 0 Abrufe, 0 Schreibvorgänge (auch kein Index), 8 Modell-Gebiete «unverändert»') }
ver = 2; setMeta(H('06:00')); NOW = H('11:20'); puts = 0; const mbBefore = calls.mb; let c3a = await T.run({ env, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF }), putsRun = puts;
const idx2 = await kvT.get(A.IDX);
ok(c3a.neu === 7 && c3a.mb === 0 && calls.mb === mbBefore && idx2.mb[d1] === 72 && idx2.d[d1]['icon_eu|alp'].n === 24 && [...mem.keys()].filter(k => k.startsWith('wxa:2026-12')).length === 16 && putsRun === 15, 'Neuer Lauf (06 UTC): 7 Modell-Gebiete neu, 14 Blöcke + 1 Index = ' + putsRun + ' Schreibvorgänge, keine doppelten Blöcke, meteoblue an diesem Tag nicht nochmals');
{ const Bk = A.unpack(await kvT.get(A.bkey(d1, 'icon_eu', 'alp'))); ok(Bk.at[4] === Math.round(H('05:20') / 60000) && Bk.at[20] === Math.round(NOW / 60000) && Bk.run[4] === H('00:00') / 6e4 && Bk.run[20] === H('06:00') / 6e4, 'Stunden-Regel im Lauf: vergangene Stunden behalten den ersten Abruf (Lauf 00 UTC), kommende Stunden den neuen (Lauf 06 UTC)') }
/* Modelllauf gerade erst bereit (weniger als 10 min) → warten */
{ setMeta(H('09:00'), H('12:15')); const om0 = calls.om; NOW = H('12:20'); const c = await T.run({ env: { OM_KEY: 'x' }, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF }); ok(c.neu === 0 && calls.om === om0, 'Modelllauf vor weniger als 10 min bereit → noch nicht holen (nächster stündlicher Lauf holt ihn)');
  NOW = H('12:30'); const c4 = await T.run({ env: { OM_KEY: 'x', WXA_OM_CAP: '100000' }, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF }); ok(c4.neu === 7, 'Zehn Minuten später: Lauf wird geholt') }
/* 5 Deckel Open-Meteo und fehlender meteoblue-Schlüssel */
{ setMeta(H('12:00')); NOW = H('14:30'); const c3 = await T.run({ env: { WXA_OM_CAP: '2500', OM_KEY: 'x' }, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF }); ok(c3.om <= 2500 && c3.uebersprungen >= 5 && c3.mb === 0, 'Deckel: höchstens 2500 gewichtete Open-Meteo-Abrufe (' + c3.om + '), Rest übersprungen; ohne MB_KEY kein meteoblue') }
/* 6 Fehler eines Teils: übrige Blöcke werden geschrieben, der fehlerhafte nicht halb */
{ failOM = u => u.searchParams.get('models') === 'gfs_seamless'; const before = (await kvT.get(A.bkey(d2, 'gfs_seamless', 'alp'))).at.slice(); ver = 3; setMeta(H('15:00')); NOW = H('17:30');
  const c4 = await T.run({ env: { WXA_OM_CAP: '100000', OM_KEY: 'x' }, kv: kvT, fetch: fetcher, now: NOW, sleep: sleepF }); failOM = null;
  const after = (await kvT.get(A.bkey(d2, 'gfs_seamless', 'alp'))).at; ok(c4.fehler === 2 && c4.http[502] >= 2 && JSON.stringify(before) === JSON.stringify(after) && c4.bloecke === 10, 'Teilausfall (GFS): 2 Fehler gezählt, GFS-Block unverändert, alle anderen geschrieben') }

/* 7 Lesen für «Nachrechnen»: Open-Meteo-Format, direkt in buildField */
const box = { la0: 46.8, la1: 47.1, lo0: 7.3, lo1: 7.9, t0: Date.parse('2026-12-10T07:00:00Z'), t1: Date.parse('2026-12-10T09:30:00Z') };
const rb = await A.readBox(kvF, box, NOW);
{ const x = rb.icon_d2, S = x && x.rows ? x.rows.map(r => B.parseOM(r)) : null, F = S ? B.buildField(S, x.lats, x.lons, x.pl) : null;
  const wv = F ? B.windF0(F, 47, 7.5, 1500, Date.parse('2026-12-10T08:00:00Z')) : null;
  ok(x && x.reg === 'alp' && x.rows.length >= 3 && x.rows[0][0].hourly.time.length === 6 && wv && isFinite(wv[0]), 'Lesen: ICON-D2 aus dem feinen Schweiz-Gitter, 6 Stunden (mit Rand), im Browser direkt als Windfeld nutzbar');
  ok(rb.mb && rb.mb.rows && rb.mb.reg === 'mb' && rb.ecmwf_ifs025.rows && rb.gfs_seamless.rows && rb.icon_eu.rows, 'Lesen: alle fünf Modelle inkl. meteoblue vorhanden') }
{ const exp = wind(47, 7.5, 850, Date.parse('2026-12-10T08:00:00Z')), x = rb.icon_eu, iy = x.lats.indexOf(47), ix = x.lons.indexOf(7.5), h = x.rows[iy][ix].hourly, i = h.time.indexOf('2026-12-10T08:00');
  ok(Math.abs(h['wind_speed_850hPa'][i] - (10 + 150 / 20 + 1)) < 1.5 && Math.abs(((h['wind_direction_850hPa'][i] - exp.dr + 540) % 360) - 180) < 3, 'Lesen: Wind am Gitterpunkt entspricht der Prognose vor dem Start (Abweichung durch Verdichtung < 1.5 km/h, < 3°)') }
/* 8 Lücke, Gebiet, 30-Tage-Grenze */
{ const g = await A.readBox(kvF, Object.assign({}, box, { t1: Date.parse('2026-12-12T03:00:00Z') }), NOW); ok(g.icon_d2.miss === 'luecke' && g.mb.miss === 'luecke', 'Lücke im Archiv (Tag fehlt) → Modell «nicht im Archiv», Browser nimmt Open-Meteo') }
{ const g = await A.readBox(kvF, { la0: 52, la1: 53, lo0: 4, lo1: 6, t0: box.t0, t1: box.t1 }, NOW); ok(g.icon_d2.miss === 'gebiet' && g.mb.miss === 'gebiet' && g.icon_eu.reg === 'eu' && g.icon_eu.rows, 'Ausserhalb der Schweiz: ICON-D2 und meteoblue nicht im Gebiet, ICON-EU/ECMWF/GFS aus dem Europa-Gitter') }
{ const g = await A.readBox(kvF, box, NOW + 32 * 864e5); ok(Object.values(g).every(x => x.miss === 'alt'), 'Älter als 30 Tage → nicht aus dem Archiv') }
/* 9 rollierendes Löschen */
{ const L = Date.parse('2027-01-10T05:00:00Z'); await T.run({ env: { WXA_OM_CAP: '0' }, kv: kvT, fetch: fetcher, now: L, sleep: sleepF }); const ix = await kvT.get(A.IDX);
  ok(!ix.d[d1] && ix.d[d2] && !mem.has(A.bkey(d1, 'icon_eu', 'alp')) && mem.has(A.bkey(d2, 'icon_eu', 'alp')) && !ix.mb[d1], 'Rollierend: Tag älter als 30 Tage aus Index und Speicher gelöscht, jüngere bleiben');
  const c5 = await T.run({ env: { WXA_OM_CAP: '0' }, kv: kvT, fetch: fetcher, now: L, sleep: sleepF }); ok(c5.geloescht === 0 && c5.fehler === 0, 'Löschen nochmals: nichts mehr zu tun (idempotent)') }
/* 9b Ohne Metadaten, Bremse, 429, Tagesdeckel, meteoblue-Stunde */
{ mem.clear(); metaOff.add('dwd_icon_d2'); metaOff.add('dwd_icon_d2_native'); metaOff.add('dwd_icon_eu'); metaOff.add('dwd_icon_eu_native'); metaOff.add('ecmwf_ifs025'); metaOff.add('ncep_gfs025'); const T0 = H('08:00');
  const e = { OM_KEY: 'x', WXA_OM_CAP: '100000' }; let c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: T0, sleep: sleepF }), x = await kvT.get(A.IDX);
  ok(c.ohneMeta === 7 && c.neu === 7 && x.runs['icon_d2|alp'].run === 0, 'Metadaten nicht erreichbar: Ersatz = Abruf, aber nur wenn der letzte vor mehr als 6 h war (erster Lauf holt)');
  c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: T0 + 2 * 36e5, sleep: sleepF }); ok(c.neu === 0 && c.unveraendert === 7, 'Ohne Metadaten: nach 2 h nicht nochmals');
  c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: T0 + 7 * 36e5, sleep: sleepF }); ok(c.neu === 7, 'Ohne Metadaten: nach 7 h wieder (Ersatz alle 6 h)');
  metaOff.clear(); setMeta(H('06:00')) }
{ mem.clear(); SL.length = 0; const t = [H('09:00')]; const clk = () => t[0], sl = async ms => { SL.push(ms); t[0] += ms };
  const c = await T.run({ env: { WXA_OM_CAP: '100000', WXA_OM_DAY: '100000' }, kv: kvT, fetch: fetcher, now: H('09:00'), sleep: sl, clock: clk }); const waits = SL.filter(m => m > 1000);
  ok(c.neu === 7 && waits.length >= 6, 'Ohne OM_KEY: Bremse auf höchstens 450 gewichtete Abrufe je Minute (' + waits.length + ' Pausen, ' + Math.round(waits.reduce((a, b) => a + b, 0) / 1000) + ' s Wartezeit)');
  mem.clear(); SL.length = 0; await T.run({ env: { OM_KEY: 'x', WXA_OM_CAP: '100000' }, kv: kvT, fetch: fetcher, now: H('09:00'), sleep: sl, clock: clk }); ok(SL.length === 0, 'Mit OM_KEY keine Bremse') }
{ mem.clear(); SL.length = 0; fail429 = 1; const c = await T.run({ env: { OM_KEY: 'x', WXA_OM_CAP: '100000' }, kv: kvT, fetch: fetcher, now: H('09:00'), sleep: sleepF }); ok(c.neu === 7 && c.fehler === 0 && c.http[429] === 1 && SL.includes(65000), '429 (Minutengrenze): 65 s warten, dann nochmals – Lauf gelingt, Statuscode nur als Zähler') }
{ mem.clear(); const c = await T.run({ env: { OM_KEY: 'x', WXA_OM_CAP: '100000', WXA_OM_DAY: '2500' }, kv: kvT, fetch: fetcher, now: H('09:00'), sleep: sleepF }), x = await kvT.get(A.IDX); ok(x.om['2026-12-10'] <= 2500 && c.uebersprungen >= 5, 'Tagesdeckel WXA_OM_DAY: höchstens 2500 gewichtete Abrufe am Tag (' + x.om['2026-12-10'] + ')') }
{ mem.clear(); const e = { MB_KEY: 'x', OM_KEY: 'x', WXA_OM_CAP: '0' }; let c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: H('03:00'), sleep: sleepF }); ok(c.mb === 0, 'meteoblue vor 05 UTC nicht (Nachtlauf von meteoblue noch nicht da)');
  c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: H('05:10'), sleep: sleepF }); ok(c.mb === 72, 'meteoblue ab 05 UTC: ein Lauf'); c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: H('06:10'), sleep: sleepF }); ok(c.mb === 0, 'meteoblue am selben Tag nicht nochmals') }
{ mem.clear(); const T0 = H('09:00'), e = { OM_KEY: 'x', WXA_OM_CAP: '100000' }; await T.run({ env: e, kv: kvT, fetch: fetcher, now: T0, sleep: sleepF }); let w = 0; const put1 = kvT.put; kvT.put = async (...a) => { w++; return put1(...a) };
  let day = 0; for (let h = 1; h <= 24; h++) { if (h % 3 === 0) { setMeta(H('06:00') + h * 36e5 - 36e5); } const c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: T0 + h * 36e5 + 2e5, sleep: sleepF }); day += c.neu } kvT.put = put1;
  ok(day === 8 * 7 && w <= 8 * 15 + 4, 'Tagesbilanz (8 neue Läufe, stündlich geprüft): ' + w + ' Schreibvorgänge in 24 Stunden (Grenze Cloudflare Free: 1000/Tag)') }
/* 9c Nur meteoblue (WXA_MODELS=mb, Standard im Workflow): keine Open-Meteo-Abrufe, Lesen überspringt die anderen Modelle */
{ mem.clear(); const om0 = calls.om, meta0 = metaCalls, mb0 = calls.mb; puts = 0; const e = { MB_KEY: 'x', WXA_MODELS: 'meteoblue' }; const c = await T.run({ env: e, kv: kvT, fetch: fetcher, now: H('05:17'), sleep: sleepF }), x = await kvT.get(A.IDX);
  ok(calls.om === om0 && metaCalls === meta0 && calls.mb - mb0 === 72 && c.bloecke === 2 && c.fehler === 0 && JSON.stringify(x.arch) === '["mb"]' && Object.keys(x.d['2026-12-10']).join() === 'mb|mb', 'WXA_MODELS=meteoblue: nur meteoblue (72 Abrufe), kein Open-Meteo, keine Metadaten, Index trägt arch = [mb]');
  ok(puts === 3, 'Schreibvorgänge je Tag nur meteoblue: ' + puts + ' (2 Blöcke heute/morgen + Index)');
  const sz = Object.values(x.d['2026-12-10']).reduce((a, y) => a + y.b, 0); console.log('     meteoblue je Tag: ' + Math.round(sz / 1024) + ' KB → 30 Tage ≈ ' + (Math.round(sz * 30 / 1048576 * 10) / 10) + ' MB (zwei Tagesblöcke je Lauf, der Tag selbst nur einmal gezählt)');
  const c2 = await T.run({ env: e, kv: kvT, fetch: fetcher, now: H('05:17') + 864e5, sleep: sleepF }); ok(c2.mb === 72 && c2.neu === 0, 'Am nächsten Tag wieder ein meteoblue-Lauf');
  const g = await A.readBox(kvF, box, H('08:00'), x.arch); ok(g.icon_d2.miss === 'aus' && g.gfs_seamless.miss === 'aus' && g.mb.rows && !g.mb.miss, 'Lesen mit arch: Open-Meteo-Modelle «nicht im Archiv» (Browser holt sie bei Open-Meteo), meteoblue aus dem Archiv');
  const e2 = { MB_KEY: 'x', OM_KEY: 'x', WXA_MODELS: 'icon_d2', WXA_OM_CAP: '100000' }; setMeta(H('06:00')); const c3 = await T.run({ env: e2, kv: kvT, fetch: fetcher, now: H('09:00'), sleep: sleepF }); ok(c3.neu === 1 && c3.mb === 0, 'Open-Meteo-Teil lässt sich per WXA_MODELS wieder einschalten (nur ICON-D2)') }
/* 10 Schnittstelle: Status nur für den Betreiber, sonst wie ein unbekannter Pfad; Lesen nur angemeldet */
{ const E = { CACHE: kvF, AUTH: 'on', ADMIN: 'admin@example.org' };
  for (const [em] of [['admin@example.org'], ['p@example.org']]) await kvF.put('u:' + em, JSON.stringify({ email: em, vorname: 'X', name: 'Y', pv: 0, ver: true }));
  const ca = (await Auth.makeCookie(E, { email: 'admin@example.org', pv: 0 })).split(';')[0], cp = (await Auth.makeCookie(E, { email: 'p@example.org', pv: 0 })).split(';')[0];
  const call = (q, ck) => EP.onRequestGet({ request: new Request('https://dev.balloonmanager.com/api/wxarch' + q, { headers: ck ? { cookie: ck } : {} }), env: E, next: async () => new Response('UNBEKANNT', { status: 404 }) });
  const a = await call('?status=1', ca), p = await call('?status=1', cp), o = await call('?status=1');
  const ja = await a.json(); ok(a.status === 200 && ja.models.length === 5 && ja.d[d2] && ja.last && p.status === 404 && await p.text() === 'UNBEKANNT' && o.status === 404, 'Status: Betreiber sieht das Archiv; Pilot und Unangemeldete bekommen exakt die Antwort eines unbekannten Pfads');
  const r = await call('?la0=46.8&la1=47.1&lo0=7.3&lo1=7.9&t0=' + box.t0 + '&t1=' + box.t1, cp), u = await call('?la0=46.8&la1=47.1&lo0=7.3&lo1=7.9&t0=' + box.t0 + '&t1=' + box.t1);
  ok(r.status === 200 && (await r.json()).models && u.status === 401 && (await call('?la0=x', cp)).status === 400, 'Lesen: angemeldet erlaubt, ohne Anmeldung 401, Unsinn 400');
  const NF = 'NF', ASSETS = { fetch: async q => new URL(q.url).pathname === '/404.html' ? new Response(NF) : new Response('JS') };
  const mw = (pth, ck) => MW.onRequest({ request: new Request('https://dev.balloonmanager.com' + pth, { headers: Object.assign({ 'accept-language': 'de' }, ck ? { cookie: ck } : {}) }), env: Object.assign({ ASSETS }, E), next: async () => new Response('JS') });
  const s1 = await mw('/wxarch-admin.js', cp), s2 = await mw('/wxarch-admin.js', ca); ok(s1.status === 404 && await s1.text() === NF && await s2.text() === 'JS', 'wxarch-admin.js nur für den Betreiber, sonst 404') }
/* 11 Öffentliches Protokoll: nur Zähler */
{ const src = require('fs').readFileSync(R + 'tools/wxarch.js', 'utf8'), logs = src.match(/console\.log\([^;]*\)/g) || []; ok(logs.length === 4 && logs.every(l => !/lat|lon|KEY|url|\.message/i.test(l)), 'Protokoll des Laufs: nur Zähler und Dauer, keine Orte, Adressen oder Fehlertexte') }
{ const y = require('fs').readFileSync(R + '.github/workflows/wetterarchiv.yml', 'utf8'); ok(/WXA_MODELS: 'none'/.test(y) && /#\s*- cron: '17 5 \* \* \*'/.test(y) && /^\s*#\s*schedule:/m.test(y) && !/^\s*schedule:/m.test(y) && /workflow_dispatch/.test(y), 'Zeitplan des Laufs ist aus (erst nach «freigeben»), Workflow archiviert nur meteoblue, Zeile 17 5 * * * vorbereitet') }
/* 12 Momentaufnahme je Fahrt (/api/wxsnap): nur berechtigte Konten, nie ein meteoblue-Abruf, nur der Fahrtzeitraum */
{ const SN = await import(R + 'functions/api/wxsnap.js'), E = { CACHE: kvF, AUTH: 'on', ADMIN: 'admin@example.org' };
  for (const [em, u] of [['admin@example.org', {}], ['p@example.org', {}], ['mbpilot@example.org', { mb: true }]]) await kvF.put('u:' + em, JSON.stringify(Object.assign({ email: em, vorname: 'X', name: 'Y', pv: 0, ver: true }, u)));
  const ck = async em => (await Auth.makeCookie(E, { email: em, pv: 0 })).split(';')[0];
  const t0 = H('08:00'), t1 = H('10:00'), pl = B.PL_MB, mk = () => { const t = []; for (let x = H('00:00'); x <= H('23:00'); x += 36e5) t.push(x); const h = {}; for (const p of pl) { h['wind_speed_' + p + 'hPa'] = t.map(() => 20); h['wind_direction_' + p + 'hPa'] = t.map(() => 270); h['geopotential_height_' + p + 'hPa'] = t.map(() => 1500) } return { t, h, elev: 500, run: '2026-12-10 00:00' } };
  const lats = [46.9, 47.2], lons = [7.2, 7.8], rows = lats.map(() => lons.map(mk)), bodyJ = { trip: 'T1', t0, t1, lats, lons, rows };
  const post = async (em, b) => SN.onRequestPost({ request: new Request('https://dev.balloonmanager.com/api/wxsnap', { method: 'POST', headers: { cookie: await ck(em), 'content-type': 'application/json' }, body: JSON.stringify(b) }), env: E });
  const get = async em => SN.onRequestGet({ request: new Request('https://dev.balloonmanager.com/api/wxsnap?la0=46.95&la1=47.1&lo0=7.3&lo1=7.7&t0=' + t0 + '&t1=' + t1, { headers: { cookie: await ck(em) } }), env: E });
  const mb0 = calls.mb, om0 = calls.om;
  const pr = await post('p@example.org', bodyJ); ok(pr.status === 403 && ![...mem.keys()].some(k => k.startsWith('wxs:p@')), 'Momentaufnahme: Konto ohne meteoblue → 403, nichts gespeichert');
  const ar = await post('admin@example.org', bodyJ), mr = await post('mbpilot@example.org', bodyJ); ok(ar.status === 200 && mr.status === 200, 'Momentaufnahme: Admin und Konto mit mb:true speichern');
  const st = JSON.parse(mem.get([...mem.keys()].find(k => k.startsWith('wxs:admin@')))); ok(st.rows[0][0].hourly.time.length === 5 && st.rows[0][0].hourly.time[0] === '2026-12-10T07:00' && st.lats.length === 2 && JSON.stringify(st).length < 30000, 'Momentaufnahme: nur der Fahrtzeitraum mit 1 h Rand (5 Stunden statt 24), ' + JSON.stringify(st).length + ' Bytes');
  const g1 = await (await get('admin@example.org')).json(), g2 = await (await get('p@example.org')).json(); ok(g1.snap && g1.snap.rows.length === 2 && B.parseOM(g1.snap.rows[0][0]) && g2.snap === null, 'Lesen: Berechtigte bekommen die Momentaufnahme im Open-Meteo-Format, andere null');
  const big = await post('admin@example.org', Object.assign({}, bodyJ, { lats: [1, 2, 3, 4], lons: [1, 2, 3], rows: [] })); ok(big.status === 400, 'Momentaufnahme: zu viele Punkte abgelehnt');
  ok(calls.mb === mb0 && calls.om === om0, 'Momentaufnahme: 0 meteoblue- und 0 Open-Meteo-Abrufe') }
/* 13 Keine andere Stelle ausser der App (über /api/get) und dem abgeschalteten Archiv ruft meteoblue: Überwachung, Lernen, Server-Funktionen */
{ const fs = require('fs'), bad = []; for (const d of ['tools', 'functions/api', 'lib']) for (const f of fs.readdirSync(R + d)) { if (!/\.(js|mjs)$/.test(f) || /^wxarch\.js$/.test(f)) continue; const x = fs.readFileSync(R + d + '/' + f, 'utf8').replace('!!(env.MB_KEY || env.METEOBLUE_KEY)', ''); /* Dashboard zeigt nur, ob ein Schlüssel hinterlegt ist – kein Abruf */ if (/mbUrl|mbAirUrl|my\.meteoblue\.com|MB_KEY/.test(x) && !/^(get|ping|getlist)\.js$/.test(f) && !/^(tools\/)?wxarch/.test(f)) bad.push(d + '/' + f) }
  ok(!bad.length, 'Überwachung, Lernen und alle Server-Funktionen ausser /api/get rufen meteoblue nicht auf' + (bad.length ? ': ' + bad.join() : ''));
  const y = fs.readFileSync(R + '.github/workflows/wetterarchiv.yml', 'utf8'); ok(/WXA_MODELS: 'none'/.test(y), 'Wetterarchiv-Workflow: abgeschaltet (WXA_MODELS=none), Zeitplan bleibt aus') }
console.log(bad ? bad + ' von ' + n + ' Wetterarchiv-Tests fehlgeschlagen' : 'alle ' + n + ' Wetterarchiv-Tests bestanden'); process.exit(bad ? 1 : 0);
