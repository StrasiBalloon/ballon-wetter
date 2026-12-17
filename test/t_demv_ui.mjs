/* Feines Gelände im Vertikalprofil und in der Sicherheit (Browser): Standardfahrt ab Lützelflüh, Profil zuerst mit dem eingebauten Gelände,
   dann laden die Teilstücke über /api/dem nach (Ereignis bm-dem) und Profil und Sicherheitskasten zeichnen sich neu – ohne neu zu rechnen.
   Gelände: erfunden (Tal in Fahrtrichtung, Boden 585 m, Hänge bis 1100 m in 2 km) oder echt mit DEMDIR=<Ordner mit a_/e_-Paketen> (Bilder vorher/nachher mit --shots, SHOTDIR).
   Wind erfunden (konstant 12 km/h aus 200°). Aufruf: NODE_PATH=$(npm root -g) node test/t_demv_ui.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: 12, dir: 200 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const SHOTS = process.argv.includes('--shots'), SD = process.env.SHOTDIR || '/tmp', DIR = process.env.DEMDIR || null;
const tool = require(R + 'tools/dem-vfp.js'), D = require(R + 'demv.js');
/* Pakete: echt (DEMDIR) oder erfunden (Tal durch Lützelflüh in Richtung 20°) */
const LAT0 = 47.008, LON0 = 7.692, CS = Math.cos(LAT0 * Math.PI / 180), br = 20 * Math.PI / 180;
const synT = (la, lo) => { const y = (la - LAT0) * 111320, x = (lo - LON0) * 111320 * CS, d = Math.abs(x * Math.cos(br) - y * Math.sin(br)); return Math.round(d <= 500 ? 585 : d >= 2000 ? 1100 : 585 + (d - 500) / 1500 * 515) };
const PK = {}; let IDX;
if (DIR) { const t = { a: [], e: [] }; for (const f of fs.readdirSync(DIR)) { const m = /^([ae])_(\w+)\.bin$/.exec(f); if (m) { t[m[1]].push(m[2]); PK[m[1] + m[2]] = fs.readFileSync(DIR + '/' + f) } } IDX = { ver: 'gelaende-v1', a: { n: 361, tiles: t.a }, e: { n: 121, tiles: t.e } } }
else { for (const tl of ['N46E007', 'N47E007']) { const la = +tl.slice(1, 3), S = 1201, z = new Int16Array(S * S); for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) z[r * S + c] = synT(la + 1 - r / 1200, 7 + c / 1200); PK['e' + tl] = tool.pack({ S, z }).buf }
  IDX = { ver: 'gelaende-test', a: { n: 361, tiles: [] }, e: { n: 121, tiles: ['N46E007', 'N47E007'] } } }
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const bro = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await bro.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1150, height: 900 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => r.fulfill({ status: 404, body: '{}' }));
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
await ctx.route(/dem_vfp\/index\.json/, r => r.fulfill({ json: IDX }));
/* Teilstücke erst nach dem Bild «vorher» freigeben */
let open; const gate = new Promise(r => { open = r }); const asked = [];
await ctx.route(/\/api\/dem\//, async r => { const m = /\/api\/dem\/[\w-]+\/([ae])\/(\w+)\/(\d+)$/.exec(r.request().url()); asked.push(r.request().url()); await gate;
  const b = m && PK[m[1] + m[2]]; if (!b) return r.fulfill({ status: 404, body: '{}' }); const h = D.header(b), ci = +m[3]; return r.fulfill({ status: 200, contentType: 'application/octet-stream', body: b.subarray(h.off[ci], h.off[ci + 1]) }) });
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
for (let i = 0; i < 40 && !(await ev(() => !!(window.B && B.DEM && B.DEM.grids.length && window.BWF && BWF.profSvg && window.BWP && window.BWDEM && B.DEM.vfIdx))); i++) await wait(250);
ok(await ev(() => !!(B.DEM.vfIdx && B.DEM.vfIdx.e.size + B.DEM.vfIdx.a.size)), 'Verzeichnis dem_vfp/index.json geladen (' + (IDX.a.tiles.length + IDX.e.tiles.length) + ' Kacheln)');
/* Standardfahrt (Werte wie Davids Standard), Profil und Sicherheit wie in der App; dazu ein Weg auf fester Höhe quer zum Tal (echtes Hindernis) */
const mk = await ev(([LAT0, LON0]) => {
  const d = new Date(Date.now() + 864e5), t0 = Date.parse(d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' }) + 'T08:00:00+01:00');
  const P = { lowMin: 22, lowAgl: 120, top: 1500, holdMin: 8, climb: 4.5, sink: 5.5 }, lat = LAT0, lon = LON0, el = B.elev(lat, lon) || 585;
  const w = 12 / 3.6, a = 200 * Math.PI / 180, wind = () => [-w * Math.sin(a), -w * Math.cos(a)];
  window.__mkStd = () => { const full = B.flight(wind, (x, y) => B.elev(x, y), lat, lon, B.elev(lat, lon) || el, t0, P).map(q => Object.assign({}, q, { t: t0 + q.min * 60000 })); return BWF.asRoute({ t0, path: full }, 'Standardfahrt Lützelflüh', 'hot', { n: 'Lützelflüh', lat, lon }) };
  window.__mkCross = () => { const pts = []; for (let i = 0; i <= 40; i++) { const f = i / 40; pts.push({ lat: lat + 0.004 * f, lon: lon - 0.045 + 0.09 * f, alt: i === 0 || i === 40 ? (B.elev(lat + 0.004 * f, lon - 0.045 + 0.09 * f) || el) : 900, t: t0 + i * 90000 }) } return BWF.asRoute({ t0, path: pts }, 'Quer zum Tal auf 900 m', 'hot', { n: 'Test', lat, lon }) };
  const show = (id, R0) => { let box = document.getElementById(id); if (!box) { box = document.createElement('div'); box.id = id; box.className = 'card'; box.style.cssText = 'position:relative;z-index:99999;margin:10px;background:#fff'; document.body.prepend(box) }
    box.innerHTML = '<h3 style="margin:4px 0">' + R0.title + '</h3><div class="fl-air flprof"><div class="chartx xlwrap">' + BWF.profSvg(R0, null, []) + '</div></div>' + BWF.safetyHtml(R0, []) };
  window.__show = show; show('dv-cross', __mkCross()); show('dv-std', __mkStd()); window.scrollTo(0, 0); return { t0 } }, [LAT0, LON0]);
const hullY = id => ev(id => { const s = document.querySelector('#' + id + ' svg'), h = s && s.querySelector('polygon.phull'); if (!h) return null; const P = h.getAttribute('points').trim().split(/\s+/).slice(1, -1).map(q => +q.split(',')[1]); return P.reduce((a, b) => a + b, 0) / P.length }, id);
const txt = id => ev(id => (document.getElementById(id) || {}).textContent || '', id);
await wait(400);
const y0 = await hullY('dv-std'), l0 = await txt('dv-std');
ok(/Umkreis von etwa 3–4 km/.test(l0) && !/viewfinderpanoramas/.test(l0), 'vorher (Teilstücke noch unterwegs): Hülle wie bisher, Legende «Umkreis von etwa 3–4 km»');
ok(asked.length > 0, 'Profil fordert Teilstücke entlang der Fahrt an (' + asked.length + ' Abrufe)');
if (SHOTS) await p.locator('#dv-std').screenshot({ path: SD + '/vorher-standardfahrt.png' });
if (SHOTS) await p.locator('#dv-cross').screenshot({ path: SD + '/vorher-quer.png' });
open();
for (let i = 0; i < 80 && !/Korridor ±400 m/.test(await txt('dv-std')); i++) await wait(250);
const y1 = await hullY('dv-std'), l1 = await txt('dv-std');
ok(/Korridor ±400 m/.test(l1) && /viewfinderpanoramas\.org \(Jonathan de Ferranti\)/.test(l1), 'nachher: Legende «Korridor ±400 m» und Quellenangabe «Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti)»');
ok(await ev(() => !!document.querySelector('#dv-std .proflg a[href="https://viewfinderpanoramas.org/dem3.html"]')), 'Quellenangabe mit Link');
ok(y1 != null && y0 != null && (DIR ? true : y1 > y0 + 5), 'Gelände-Hülle talgenau: im Mittel ' + (y1 - y0).toFixed(1) + ' px tiefer im Bild als vorher');
if (SHOTS) await p.locator('#dv-std').screenshot({ path: SD + '/nachher-standardfahrt.png' });
const cr = await txt('dv-cross');
if (!DIR) ok(/Gelände an der Bahn/.test(cr) && await ev(() => !!document.querySelector('#dv-cross .box.l1 li[data-lv="1"]')), 'quer zum Tal auf 900 m: Warnung «Gelände an der Bahn» (gelb) nach dem Nachladen');
else console.log('quer zum Tal (echt): ' + cr.replace(/\s+/g, ' ').slice(cr.indexOf('Sicherheit'), cr.indexOf('Sicherheit') + 300));
if (SHOTS) await p.locator('#dv-cross').screenshot({ path: SD + '/nachher-quer.png' });
/* Standardfahrt neu gerechnet mit dem feinen Gelände (folgt dem Talboden) */
await ev(() => __show('dv-std', __mkStd())); await wait(400);
const sf = await txt('dv-std');
if (!DIR) ok(!/Gelände an der Bahn/.test(sf) && !/Tief unter der Gelände-Hülle/.test(sf), 'Standardfahrt im Tal (neu gerechnet): weder Warnung noch Hinweis – der Talboden ist keine Krete mehr');
else console.log('Standardfahrt (echt, neu gerechnet): ' + sf.replace(/\s+/g, ' ').slice(sf.indexOf('Sicherheit'), sf.indexOf('Sicherheit') + 300));
const G = await ev(() => { const s = document.querySelector('#dv-std svg'), num = a => a.trim().split(/\s+/).map(x => x.split(',').map(Number));
  const ln = [...s.querySelectorAll('polyline')].find(x => /Fahrweg/.test(x.textContent)), tg = [...s.querySelectorAll('polygon')].find(x => /^Gelände unter dem Fahrweg/.test(x.textContent.trim()));
  const L = num(ln.getAttribute('points')), Tg = num(tg.getAttribute('points')).slice(1, -1);
  const yAt = x => { for (let i = 1; i < L.length; i++) if (x <= L[i][0] + 1e-6) { const a = L[i - 1], b = L[i], f = b[0] > a[0] ? (x - a[0]) / (b[0] - a[0]) : 1; return a[1] + (b[1] - a[1]) * f } return L[L.length - 1][1] };
  let worst = 0; for (const q of Tg) worst = Math.max(worst, yAt(q[0]) - q[1]); return worst });
ok(G <= 2, 'Fahrlinie nie unter dem feinen Gelände unter dem Fahrweg (grösste Unterschreitung ' + G.toFixed(1) + ' px)');
if (SHOTS) await p.locator('#dv-std').screenshot({ path: SD + '/nachher-standardfahrt-neu.png' });
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await bro.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «Feines Gelände im Profil» fehlgeschlagen' : 'alle ' + n + ' Tests «Feines Gelände im Profil» bestanden'); process.exit(bad ? 1 : 0);
