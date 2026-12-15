/* Register «Stationen» weltweit (stationen.js, Wunsch David 15.12.2026) – NUR mit Attrappen geprüft (Netz gesperrt):
   Schweiz: Ballonteam Frieden + MeteoSchweiz (CSV) + METAR, Dubletten zusammengeführt; Frankreich und USA: nur METAR; nichts in 60 km → bis 150 km mit Hinweis;
   Alter > 60 min grau; Spalte «Quelle»; Quellenangaben; Abrufe nur beim Öffnen; MeteoSchweiz nur für Stationen, die Frieden nicht schon hat.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_stationen.mjs [--shots]   Bilder: /tmp/stationen-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : 30, dir: 300 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const now = Math.floor(Date.now() / 1000), p2 = x => String(x).padStart(2, '0'), ref = t => { const d = new Date(t * 1000); return p2(d.getUTCDate()) + '.' + p2(d.getUTCMonth() + 1) + '.' + d.getUTCFullYear() + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) };
/* Attrappen */
const FRIEDEN = { stations: [{ name: 'Bern / Zollikofen', lat: 46.9908, lon: 7.4639, height: 553, wind_mean: 6, gust: 11, wind_dir: 250, temp: 3.1, dewpoint: 1.0, humidity: 86, qnh: 1021, wind_ts: now - 600 },
  { name: 'Alte Station', lat: 46.93, lon: 7.40, height: 600, wind_mean: 4, gust: 7, wind_dir: 200, temp: 2, dewpoint: 1.8, humidity: 98, qnh: 1020, wind_ts: now - 3 * 3600 }] };
const META = 'station_abbr;station_name;station_canton;station_height_masl;station_coordinates_wgs84_lat;station_coordinates_wgs84_lon\nBER;Bern / Zollikofen;BE;552;46.990744;7.464061\nPAY;Payerne;VD;490;46.811567;6.942472\nNAP;Napf;BE;1404;47.004619;7.940122\n';
const NOWCSV = id => 'station_abbr;reference_timestamp;tre200s0;ure200s0;tde200s0;pp0qnhs0;fkl010z1;fkl010z0;dkl010z0;fu3010z0;fu3010z1\n' + [1800, 1200, 600].map(a => id.toUpperCase() + ';' + ref(now - a) + ';2.5;80;-0.5;1022.3;' + (id === 'nap' ? '9.0;6.0;310' : '4.0;2.5;240') + ';;').join('\n') + '\n';
const MET = [{ icaoId: 'LSZB', name: 'Bern/Belp', lat: 46.912, lon: 7.499, elev: 510, wdir: 230, wspd: 5, wgst: null, temp: 3, dewp: 1, altim: 1021, obsTime: now - 1500 },
  { icaoId: 'LFLL', name: 'Lyon/St-Exupery', lat: 45.726, lon: 5.081, elev: 250, wdir: 180, wspd: 8, wgst: 15, temp: 7, dewp: 4, altim: 1018, obsTime: now - 900 },
  { icaoId: 'KABQ', name: 'Albuquerque Intl', lat: 35.04, lon: -106.61, elev: 1631, wdir: 'VRB', wspd: 3, temp: -2, dewp: -9, altim: 1025, obsTime: now - 1200 },
  { icaoId: 'KLOL', name: 'Lovelock/Derby Fld', lat: 40.07, lon: -118.55, elev: 1190, wdir: 270, wspd: 12, wgst: 22, temp: 4, dewp: -6, altim: 1019, obsTime: now - 1800 }];
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const CALLS = [];
async function ctxFor(view, dark) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: dark ? 'dark' : 'light', viewport: view, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u);
    if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) { try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } }
    if (/ballonfrieden/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(FRIEDEN) });
    if (/meta_stations/.test(u)) return r.fulfill({ contentType: 'text/csv', body: META });
    const m = /ogd-smn_([a-z]{3})_t_now/.exec(u); if (m) return r.fulfill({ contentType: 'text/csv', body: NOWCSV(m[1]) });
    if (/aviationweather.*metar/.test(u)) { const b = new URL(u).searchParams.get('bbox').split(',').map(Number); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(MET.filter(x => x.lat >= b[0] && x.lat <= b[2] && x.lon >= b[1] && x.lon <= b[3])) }) }
    return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(/tile\.|opentopomap|overpass|meteoblue|rainviewer|google|gstatic/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
  await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(4000);
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
  await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese Bern;46.9585;7.4650;560;Tal;0;0\nLyon Test;45.7600;4.8400;170;Tal;0;0\nAlbuquerque Test;35.0800;-106.6500;1500;Tal;0;0\nNevada Test;39.5000;-117.0000;1700;Tal;0;0\n') }); await p.waitForTimeout(1500);
  await p.goto(H + '/#region'); await p.waitForTimeout(6000);
  return { ctx, p, ERR } }
const { ctx, p, ERR } = await ctxFor({ width: 1180, height: 820 }, true);
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
const at = async nm => { await ev(nm => { const s = BW.ST.surf.find(x => x.n.startsWith(nm)); BW.Q.site = s.id; BWSTN.S.rows = null }, nm); const c0 = CALLS.length; await ev(() => BWSTN.load(true)); for (let i = 0; i < 20 && await ev(() => BWSTN.S.busy); i++) await wait(300); await wait(300);
  return Object.assign(await ev(() => ({ rows: BWSTN.S.rows.map(r => ({ src: r.src, also: r.also || null, n: r.name, d: Math.round(r.d), ts: r.ts })), wide: BWSTN.S.wide, html: document.querySelector('#r-stn').innerHTML, txt: document.querySelector('#r-stn').textContent })), { calls: CALLS.slice(c0) }) };
/* Schweiz */
const c0 = CALLS.length; await ev(() => document.querySelector('#wx-reg') ); 
let r = await at('Testwiese');
const srcs = [...new Set(r.rows.map(x => x.src))].sort().join(',');
ok(srcs === 'Frieden,METAR,MeteoSchweiz', 'Schweiz: drei Quellen (' + srcs + ')');
ok(r.rows.filter(x => /Bern \/ Zollikofen/.test(x.n)).length === 1 && r.rows.find(x => /Zollikofen/.test(x.n)).src === 'Frieden', 'Dublette Bern/Zollikofen (Frieden + MeteoSchweiz) zusammengeführt, Frieden zuerst');
ok(!r.calls.some(u => /ogd-smn_ber_t_now/.test(u)) && r.calls.some(u => /ogd-smn_pay_t_now/.test(u)), 'MeteoSchweiz nur für Stationen, die Frieden nicht schon liefert');
ok(r.rows.every((x, i, a) => !i || a[i - 1].d <= x.d) && r.rows.length <= 10 && !r.wide, 'nächste zuerst, höchstens 10, Umkreis 60 km (' + r.rows.map(x => x.n.split(' ')[0] + ' ' + x.d + ' km').join(', ') + ')');
ok(/<th>Quelle<\/th>/.test(r.html) && /<tr data-src="Frieden"><td><span class="lamp l0"><\/span><\/td><td><b>Bern \/ Zollikofen/.test(r.html) && /vor 10 min/.test(r.txt) && /class="stnold"[^>]*>.*Alte Station/.test(r.html.replace(/\n/g, '')) && /lamp lx/.test(r.html), 'Spalte «Quelle»; Messung älter als 60 min grau');
ok(/Quelle: MeteoSchweiz/.test(r.txt) && /METAR: NOAA aviationweather\.gov/.test(r.txt) && /Ballonteam Frieden/.test(r.txt), 'Quellenangaben unter der Tabelle');
const pay = await ev(() => BWSTN.S.rows.find(x => x.src === 'MeteoSchweiz' && /Payerne/.test(x.name)) || BWSTN.S.rows.find(x => x.src === 'MeteoSchweiz'));
ok(pay && Math.abs(pay.wind_mean - 9) < 0.01 && pay.gust > 14 && pay.wind_dir === 240 && Math.abs(pay.temp - 2.5) < 1e-6 && Math.abs(Date.now() / 1000 - pay.ts - 600) < 120, 'MeteoSchweiz-CSV gelesen: neuste 10-min-Zeile, m/s → km/h, Zeit UTC');
if (SHOTS) { await ev(() => { document.querySelector('#tabs button[data-tab="wetter"]').click() }); await wait(600); await ev(() => { const b = document.querySelector('#wx-reg [data-wxr="stationen"]'); if (b) b.click() }); await wait(1500); await ev(() => { const e = document.querySelector('#r-stn'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(400); await p.screenshot({ path: '/tmp/stationen-ch-tablet-dunkel.png' }); await ev(() => document.querySelector('#tabs button[data-tab="region"]').click()); await wait(600) }
/* Frankreich: nur METAR */
r = await at('Lyon');
ok(r.rows.length >= 1 && r.rows.every(x => x.src === 'METAR') && !r.calls.some(u => /ballonfrieden|meteoschweiz/.test(u)), 'Frankreich: nur METAR, kein Abruf bei Frieden/MeteoSchweiz (' + r.rows.map(x => x.n).join(', ') + ')');
/* USA */
r = await at('Albuquerque');
ok(r.rows.length === 1 && r.rows[0].src === 'METAR' && /KABQ/.test(r.rows[0].n) && /still/.test(r.txt) && !/MeteoSchweiz/.test(r.txt), 'USA: nur METAR (KABQ, Wind VRB → still), keine Schweizer Quellenangabe');
if (SHOTS) { await ev(() => { document.querySelector('#tabs button[data-tab="wetter"]').click() }); await wait(600); await ev(() => { const b = document.querySelector('#wx-reg [data-wxr="stationen"]'); if (b) b.click() }); await wait(800); await ev(() => BWSTN.render()); await ev(() => { const e = document.querySelector('#r-stn'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(400); await p.screenshot({ path: '/tmp/stationen-usa-tablet-dunkel.png' }); await ev(() => document.querySelector('#tabs button[data-tab="region"]').click()); await wait(600) }
/* Umkreis erweitern */
r = await at('Nevada');
ok(r.wide && r.rows.length === 1 && r.rows[0].d > 60 && r.rows[0].d <= 150 && /Umkreis auf 150 km erweitert/.test(r.txt), 'nichts in 60 km → bis 150 km erweitert, mit Hinweis (' + (r.rows[0] && r.rows[0].d) + ' km)');
/* gar nichts */
await ev(() => { const s = BW.ST.surf.find(x => x.n.startsWith('Nevada')); s._lat = s.lat; s.lat = -40; s.lon = -120 });
r = await at('Nevada'); ok(r.rows.length === 0 && /Keine Messstation in der Nähe/.test(r.txt), 'keine Station bis 150 km: «Keine Messstation in der Nähe»');
/* Karte: dieselben Stationen wie heute plus die zusätzlichen Quellen */
await at('Testwiese'); ok(await ev(() => MapData.stations.some(s => s.src === 'Frieden') && MapData.stations.some(s => s.src === 'MeteoSchweiz')), 'Stationen auf den Karten: Frieden und MeteoSchweiz');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
/* Handy hell (Bild) */
if (SHOTS) { const H2 = await ctxFor({ width: 390, height: 844 }, false); const q = H2.p; await q.evaluate(() => { const s = BW.ST.surf.find(x => x.n.startsWith('Testwiese')); BW.Q.site = s.id }); await q.evaluate(() => document.querySelector('#tabs button[data-tab="wetter"]').click()); await q.waitForTimeout(600); await q.evaluate(() => { const b = document.querySelector('#wx-reg [data-wxr="stationen"]'); if (b) b.click(); BWSTN.load(true) }); await q.waitForTimeout(2500); await q.evaluate(() => { const e = document.querySelector('#r-stn'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }); await q.waitForTimeout(400); await q.screenshot({ path: '/tmp/stationen-ch-handy-hell.png' }); await H2.ctx.close() }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Stationen-Tests fehlgeschlagen' : 'alle ' + n + ' Stationen-Tests bestanden'); process.exit(bad ? 1 : 0);
