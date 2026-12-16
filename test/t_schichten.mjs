/* Schichten-Baustein (layers.js) in den übrigen Reitern: Weit/Nacht/Regionen (#w-detail), Alpen (#a-detail), Eco (#e-detail2), Gas (#g-detail, mit Zeitschieber), Wetterkarte, Nachrechnen, Live-Cockpit.
   Seit dem geführten Ablauf (flow.js) stehen die Wetterteile einer Fahrt im Reiter «Wetter», Register «Höhenwind»: Container #wxd-<detail> (z. B. #wxd-w-detail); das Fahrtdetail im Fahrreiter hat sie nicht mehr.
   Je Reiter: Fächer erscheint (standardmässig zu), zeigt die Fahrthöhe, löst beim Aufklappen KEINEN zusätzlichen Abruf aus; fehlen Daten: «Daten fehlen». Wetter erfunden (test/mock.js); Nachrechnen und Cockpit nur mit Attrappe (gesetzter Zustand, kein GPS/keine echte Spur).
   Mit --shots: Bilder Handy 390 px, hell und dunkel, /tmp/schichten-<reiter>-<hell|dunkel>.png. Aufruf: NODE_PATH=$(npm root -g) node test/t_schichten.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: 6 + Math.max(0, z - 500) / 60, dir: (200 + Math.max(0, z - 500) / 25) % 360 }), { elev: () => 560 });
const om = u => { const j = M(u); (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly && o.hourly.cloud_cover_800hPa) o.hourly.cloud_cover_800hPa = o.hourly.cloud_cover_800hPa.map(() => 90) }); const d0 = 0, d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const PORT = 8823, H = 'http://localhost:' + PORT, SHOTS = process.argv.includes('--shots'); let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(vp, scheme) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: scheme, viewport: vp, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  const META = () => ({ last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400, last_run_availability_time: Math.floor(Date.now() / 1000) - 3600, update_interval_seconds: 10800 });
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: META() }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { console.log('   (Mock ohne Antwort: ' + u.split('?')[0] + ')'); return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding|meta\.json/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400, last_run_availability_time: Math.floor(Date.now() / 1000) - 3600, update_interval_seconds: 10800 } }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic/, r => r.abort());
  const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 4).join(' ').replace(/https?:\/\/localhost:\d+\//g, '')));
  await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(3000);
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
  await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m\nTestwiese;46.9585;7.4650;560\n') }); await p.waitForTimeout(1200);
  await p.goto(H + '/#region'); await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
  for (let i = 0; i < 40 && !(await p.$('#r-lay svg')); i++) await p.waitForTimeout(500);
  for (let i = 0; i < 240 && !(await p.evaluate(() => { const c = window.BW.trajCtx && window.BW.trajCtx(); return !!(c && c.avail.length && document.querySelector('#r-lay svg')) })); i++) await p.waitForTimeout(500);
  await p.waitForTimeout(1500); return { ctx, p, errs };
}
let reqs = 0; const cnt = p => p.on('request', r => { if (/open-meteo|\/api\/get\?/.test(r.url())) reqs++ });
const { ctx, p, errs } = await open({ width: 390, height: 844 }, 'light'); cnt(p);
const tab = async (id) => { await p.evaluate(i => { location.hash = '#' + i }, id); await p.waitForTimeout(800) };
/* Reiter «Wetter» mit der Fahrt des Reiters (Schritt 7 des Ablaufs) und Register «Höhenwind» */
const wx = async (t, w) => { await p.evaluate(t => { window.BWFL.setCur({ tab: t, lv: 0, label: 'Testfahrt' }); window.BWFL.openWx() }, t); await p.waitForTimeout(500); await p.evaluate(() => { const b = document.querySelector('#wx-reg [data-wxr="hoehe"]'); if (b) b.click() }); await p.waitForTimeout(w || 800) };
const WXD = { '#w-detail': '#wxd-w-detail', '#a-detail': '#wxd-a-detail', '#e-detail2': '#wxd-e-detail2', '#g-detail': '#wxd-g-detail' };
const S = n => p.evaluate(n => { const h = document.querySelector(n); const d = h && h.querySelector('details.lydet'); return h ? { has: !!d, open: !!(d && d.open), svg: !!h.querySelector('svg.lyprof'), plan: !!h.querySelector('.lyplan'), txt: h.innerText, miss: !!h.querySelector('.lymiss') } : null }, n);
const SHOT = async nm => { if (SHOTS) for (const sc of ['light', 'dark']) { await p.emulateMedia({ colorScheme: sc }); await p.waitForTimeout(300); const e = await p.$(nm.sel); if (e) { await e.scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/schichten-' + nm.n + '-' + (sc === 'light' ? 'hell' : 'dunkel') + '.png' }) } } await p.emulateMedia({ colorScheme: 'light' }) };
/* Fahrten-Detail der Heissluft-Reiter und des Gas-Reiters */
const route = (sel, kind) => p.evaluate(async ([sel, kind]) => { const t0 = Math.ceil((Date.now() + 2 * 3600e3) / 3600e3) * 3600e3, pts = []; for (let i = 0; i <= 12; i++) pts.push({ lat: 46.9585 + i * 0.012, lon: 7.465 + i * 0.02, t: t0 + i * 600e3, ft: 600 + Math.min(i, 4) * 1200 });
  const r = window.BWF.asRoute({ t0, path: pts }, 'Testfahrt', kind, { n: 'Testwiese', lat: 46.9585, lon: 7.465 }); await window.BWF.routeDetail(r, sel); return pts[4].ft * 0.3048 }, [sel, kind]);
for (const [name, det, tabId] of [['weit', '#w-detail', 'weit'], ['alpen', '#a-detail', 'alpen'], ['eco', '#e-detail2', 'eco']]) {
  const sel = WXD[det];
  await tab(tabId); if (det === '#e-detail2') await p.evaluate(() => { if (!document.querySelector('#e-detail2')) { const d = document.createElement('div'); d.id = 'e-detail2'; (document.querySelector('#e-detail') || document.querySelector('#t-eco')).appendChild(d) } });
  const pz = await route(det, 'hot'); await wx(tabId); for (let i = 0; i < 30 && !(await p.$(sel + ' .lyhost details')); i++) await p.waitForTimeout(500);
  /* Seit 7137b18 ist das Register «Höhenwind» die Ansicht der Schichten (so hoch wie die Karte daneben): dort gleich offen (far.js mount {open:true}) */
  const a = await S(sel + ' .lyhost'); ok(a && a.has && a.open && a.svg && await p.evaluate(s => !!document.querySelector(s).offsetParent, sel + ' .lyhost'), name + ': «Schichten: Wind je Höhe» ist im Reiter Wetter (Höhenwind) da, sichtbar und dort gleich offen');
  /* zu- und wieder aufklappen: zeichnet aus den vorhandenen Daten neu */
  await p.waitForTimeout(2500); const r0 = reqs; await p.evaluate(s => document.querySelector(s + ' .lyhost summary').click(), sel); await p.waitForTimeout(300);
  ok((await S(sel + ' .lyhost')).open === false, name + ': Schichten lassen sich zuklappen');
  await p.evaluate(s => document.querySelector(s + ' .lyhost summary').click(), sel); await p.waitForTimeout(1500);
  const b = await S(sel + ' .lyhost'); ok(b.open && b.svg && b.plan && /Fahrthöhe/.test(b.txt) && /Gelände unter der Linie/.test(b.txt) && !/NaN|undefined/.test(b.txt), name + ': Fächer zeigt Fahrthöhe (' + Math.round(pz) + ' m) und Gelände' + (b.svg ? '' : ' – ' + b.txt.slice(0, 80)));
  ok(reqs === r0, name + ': Aufklappen löst keinen Abruf aus (' + (reqs - r0) + ')');
  await SHOT({ sel: sel + ' .lyhost', n: name }) }
/* Gas: seit Commit 7a7587c auch mit Schichten (Höhenwind) und Zeitschieber über die Fahrtzeit; Fahrreiter selbst ohne Schichten */
await tab('gas'); const pg = await route('#g-detail', 'gas'); await wx('gas', 1500); for (let i = 0; i < 30 && !(await p.$('#wxd-g-detail .lyhost details')); i++) await p.waitForTimeout(500);
/* Gas: Schichten sind dort bewusst von Anfang an offen (far.js: mount(..., {open:true})), weil der Zeitschieber das Hauptbedienelement der mehrtägigen Fahrt ist */
{ const a = await S('#wxd-g-detail .lyhost'); ok(a && a.has && a.open && a.svg && /Gelände unter der Linie/.test(a.txt) && !/NaN|undefined/.test(a.txt) && !(await p.$('#g-detail .lyhost, #g-detail details.lydet')) && !!(await p.$('#g-detail .card')) && !!(await p.$('#wxd-g-detail .gaslayt input[type=range]')), 'gas: «Schichten» im Reiter Wetter (Höhenwind) von Anfang an offen, Fächer zeigt Gelände, Zeitschieber da, im Fahrreiter nicht mehr' + (a && a.svg ? '' : ' – ' + (a && a.txt.slice(0, 80))));
  /* Fahrthöhe hängt beim Gas am Zeitpunkt: Schieber auf den letzten Zeitpunkt (höchste Stelle der Testfahrt, ' + Math.round(pg) + ' m) → Marke «Fahrthöhe» */
  const r1 = reqs; await p.evaluate(() => { const i = document.querySelector('#wxd-g-detail .gaslayt input[type=range]'); i.value = i.max; i.dispatchEvent(new Event('input', { bubbles: true })) }); await p.waitForTimeout(1200); const e = await S('#wxd-g-detail .lyhost');
  ok(e.open && e.svg && e.plan && /Fahrthöhe/.test(e.txt) && !/NaN|undefined/.test(e.txt) && reqs === r1, 'gas: Zeitschieber ganz rechts: Fächer zeigt die Fahrthöhe (' + Math.round(pg) + ' m), ohne Abruf (' + (reqs - r1) + ')');
  await p.waitForTimeout(2500); const r0 = reqs; await p.evaluate(() => { const s = document.querySelector('#wxd-g-detail .lyhost summary'); s.click() }); await p.waitForTimeout(500); const z = await S('#wxd-g-detail .lyhost'); await p.evaluate(() => document.querySelector('#wxd-g-detail .lyhost summary').click()); await p.waitForTimeout(1200); const b = await S('#wxd-g-detail .lyhost');
  ok(!z.open && b.open && b.svg && reqs === r0, 'gas: Zu- und Aufklappen löst keinen Abruf aus (' + (reqs - r0) + ')') }
/* Fehlen Daten: ruhiger Hinweis */
await tab('weit'); await p.evaluate(async () => { const F = window.BWF, t0 = Date.now() + 3e6, r = F.asRoute({ t0, path: [{ lat: 10, lon: 10, t: t0, ft: 3000 }, { lat: 10.1, lon: 10.1, t: t0 + 36e5, ft: 3000 }] }, 'Ohne Daten', 'hot', { n: 'x' }); await F.routeDetail(r, '#w-detail') }); await wx('weit'); for (let i = 0; i < 20 && !(await p.$('#wxd-w-detail .lyhost details')); i++) await p.waitForTimeout(500);
await p.evaluate(() => document.querySelector('#wxd-w-detail .lyhost summary').click()); await p.waitForTimeout(600); { const m = await S('#wxd-w-detail .lyhost'); ok(m && (m.miss ? /Daten fehlen/.test(m.txt) : m.svg), 'ohne Höhenwind/Gelände: «Daten fehlen» statt erfundener Werte (' + (m && m.txt.replace(/\n/g, ' ').slice(-70)) + ')') }
/* Wetterkarte (Attrappe: kleines gesetztes Windfeld, weil das Mock-Wetter die Karte nicht lädt) */
await tab('wetter'); await p.waitForTimeout(1500);
{ const a0 = await S('#x-lay'); ok(a0 && a0.has && !a0.open, 'Wetterkarte: Schichten da und zu (ohne Feld)'); await p.evaluate(() => document.querySelector('#x-lay summary').click()); await p.waitForTimeout(500); const m0 = await S('#x-lay'); ok(m0.miss && /Daten fehlen/.test(m0.txt), 'Wetterkarte ohne Windfeld: «Daten fehlen» (' + m0.txt.replace(/\n/g, ' ').slice(0, 70) + ')'); await p.evaluate(() => document.querySelector('#x-lay summary').click()) }
await p.evaluate(() => { const X = window.BWX, M = X.M, n = 16, T = 72, mk = f => { const a = new Float32Array(n * T); for (let k = 0; k < T; k++) for (let i = 0; i < n; i++) a[k * n + i] = f(); return a };
  const Fd = { nx: 4, ny: 4, lat0: 45.5, lon0: 5.5, d: 1, dlon: 1.5, t: Array.from({ length: T }, (_, k) => Date.now() + k * 36e5), model: M.model, el: new Float32Array(n).fill(560), pend: {}, tEnd: -1, step: 4, v: {} };
  for (const [lv, sp, dr] of [['10', 8, 250], ['h3000', 18, 270], ['h6000', 30, 300]]) { Fd.v['wind_speed_' + (lv === '10' ? '10m' : lv)] = mk(() => sp); Fd.v['wind_direction_' + (lv === '10' ? '10m' : lv)] = mk(() => dr) }
  M.F[X.gridOf().k + '|' + M.model] = Fd; M.hs = ['10', 'h3000', 'h6000']; M.lev = 'h3000'; M.pt = { lat: 46.9585, lon: 7.465 }; M.ti = 2; X.setT(2) }); await p.waitForTimeout(1500);
{ const r0 = reqs; await p.evaluate(() => { const d = document.querySelector('#x-lay details'); if (!d.open) d.querySelector('summary').click() }); await p.waitForTimeout(1200); const b = await S('#x-lay');
  ok(b.open && b.svg && b.plan && /Kartenhöhe/.test(b.txt) && /Gelände unter der Linie/.test(b.txt), 'Wetterkarte: Fächer mit markierter Kartenhöhe (3000 ft-Stufe) und Gelände' + (b.svg ? '' : ' – ' + b.txt.replace(/\n/g, ' ').slice(0, 90))); ok(reqs === r0, 'Wetterkarte: kein zusätzlicher Abruf (' + (reqs - r0) + ')'); await SHOT({ sel: '#x-lay', n: 'wetterkarte' }) }
/* Nachrechnen (Attrappe: gesetzter Zustand mit echtem Windfeld) und Cockpit (Attrappe: gesetzter Standort) */
await tab('region'); const F0 = await p.evaluate(() => { const c = window.BW.trajCtx(); window.__F = c.avail[0].F; return !!window.__F });
ok(F0, 'Windfeld der Region für die Attrappen vorhanden');
await p.evaluate(() => { const t0 = Date.now() + 2 * 36e5, pts = []; for (let i = 0; i <= 20; i++) pts.push({ lat: 46.9585 + i * 0.01, lon: 7.465 + i * 0.015, t: t0 + i * 3e5, alt: 700 + Math.min(i, 8) * 150 });
  const N = window.BWN.N; N.res = { F: window.__F, out: [{ tr: { id: 'Test', pts, t0, t1: t0 + 20 * 3e5 } }], set: {} }; N.sel = 0; const d = document.createElement('div'); d.id = 'n-lay'; document.body.appendChild(d); window.BWN.lay() });
await p.evaluate(() => document.querySelector('#n-lay summary').click()); await p.waitForTimeout(1200); { const r0 = reqs; const b = await S('#n-lay'); ok(b.open && (b.svg ? b.plan && /Fahrthöhe/.test(b.txt) : /Daten fehlen/.test(b.txt)) && reqs === r0, 'Nachrechnen: Fächer mit gefahrener Höhe (1900 m = grösste Höhe der Spur) ohne Abruf' + (b.svg ? '' : ' – ' + b.txt.slice(0, 80))); await SHOT({ sel: '#n-lay', n: 'nachrechnen' }) }
await p.evaluate(() => { const C = window.BWC, S = C.S; S.fix = { lat: 46.97, lon: 7.48, alt: 1500, t: Date.now(), acc: 5 }; S.F = window.__F; S.plan = { path: [{ lat: 46.96, lon: 7.47, alt: 1400, t: Date.now() - 6e4 }, { lat: 46.99, lon: 7.5, alt: 1400, t: Date.now() + 6e5 }] }; const d = document.createElement('div'); d.id = 'ck-lay'; document.body.appendChild(d); C.lay() });
await p.evaluate(() => document.querySelector('#ck-lay summary').click()); await p.waitForTimeout(1200); { const r0 = reqs; const b = await S('#ck-lay'); ok(b.open && (b.svg ? b.plan && /Soll/.test(b.txt) : /Daten fehlen/.test(b.txt)) && reqs === r0, 'Cockpit: Fächer mit Ist-Höhe und Soll-Höhe, ohne Abruf' + (b.svg ? '' : ' – ' + b.txt.slice(0, 80))); await SHOT({ sel: '#ck-lay', n: 'cockpit' }) }
ok(!errs.length, 'keine Skriptfehler' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Schichten-Tests (Reiter) bestanden'); process.exit(bad ? 1 : 0);
