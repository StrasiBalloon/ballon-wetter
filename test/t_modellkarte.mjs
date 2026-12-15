/* Register «Modelle» im Reiter Wetter als KARTE (Wunsch David 15.12.2026): je Modell die Bahn in den Modellfarben, Start, Landeschild «GFS 12 km»,
   Legende, gewählte Fahrt kräftig; Tabelle darunter eingeklappt. Region und Gasballon. Dazu: «abgerufen vor 275.4 h» (Gelände/Status zählten als Wetter),
   Ampel der Strasi-Zeile nicht über dem Text, zugeklappte Karten mit Pfeil, Lernmodell-Zeile als Kasten.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_modellkarte.mjs [--shots]   Bilder: /tmp/modelle-karte-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: 'dark', viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const OLD = Date.now() - 275.4 * 3600e3;
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
/* Zwischenserver: Gelände (elevation) und Statusdateien liegen dort lange – x-bw-t alt; Wetter frisch */
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; const old = /elevation|meta\.json|daily=temperature_2m_max/.test(u), h = { 'x-bw-t': String(old ? OLD : Date.now() - 5 * 60000) };
  if (/elevation/.test(u)) return r.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ elevation: [500] }) });
  if (/daily=temperature_2m_max/.test(u) && !/hourly=/.test(u)) return r.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ latitude: 47, longitude: 7.7, elevation: 500, daily: { time: ['2026-12-15'], temperature_2m_max: [3] } }) });
  if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) { try { return r.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) {} } return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
await p.goto(H + '/__login?u=thomas'); await wait(4000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* 0. Alter der Wetterdaten: Gelände/Status mit altem x-bw-t zählen nicht */
const age = await ev(async () => { BWNET.mark(); await fetch('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/elevation?latitude=47&longitude=7.7')); await fetch('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7.7&daily=temperature_2m_max&forecast_days=1')); const a = BWNET.wx().t; await fetch('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7.7&hourly=wind_speed_10m&forecast_days=2')); return { a, b: BWNET.wx().t, now: Date.now() } });
ok(age.a === 0 && age.b > 0 && (age.now - age.b) < 3600e3, 'Alter der Daten: Gelände und Geländeabfrage über die Prognose-API (x-bw-t vor 275 h) zählen nicht, Wetter ' + Math.round((age.now - age.b) / 60000) + ' min alt');
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\nTestwiese;46.9585;7.4650;560;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() }); await p.goto(H + '/#region'); await p.reload();
for (let i = 0; i < 40 && !(await ev((() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' }))); i++) await wait(500); await wait(3000);
await ev(() => { const w = document.querySelector('#t-region .win'); if (w) w.click() }); await wait(600);
await ev(() => document.querySelector('#t-region [data-flgo="wx"]').click()); await wait(1200);
await ev(() => document.querySelector('#wx-reg [data-wxr="modelle"]').click()); await wait(2500);
const chk = key => ev(key => { const h = document.querySelector('.mvmap[data-mvmap="' + key + '"]'), c = BWMV.DATA[key], card = h && h.closest('.card,[id^="rob-"]'), m = h && [...MapData.maps].find(x => x.host === h);
  const L = m && m.ov ? m.ov.lines.filter(l => !l.ens) : [], K = m && m.ov ? m.ov.marks : [], det = card && card.querySelector('details.mvtab');
  return { host: !!h, vis: !!(h && h.getClientRects().length && h.getBoundingClientRect().height > 250), canvas: !!(h && h.querySelector('canvas')), n: L.length, tr: c ? c.tracks.filter(x => x.pts && x.pts.length > 1).length : -1,
    sel: L.filter(l => l.width > 4).length, thin: L.filter(l => l.width < 3).length, cols: L.map(l => l.color), labels: K.map(k => k.label), leg: card ? card.querySelectorAll('.mvlg:not(.mvens)').length : 0, det: !!det, open: det ? det.open : null, tab: !!(det && det.querySelector('.mvgl table')), info: L.every(l => /Landeort/.test(l.info || '') && /Distanz/.test(l.info || '')) } }, key);
const rg = await chk('region');
ok(rg.host && rg.vis && rg.canvas, 'Region: Register «Modelle» zeigt eine Karte');
ok(rg.n === rg.tr && rg.n >= 3 && rg.sel === 1 && rg.thin === rg.n - 1, 'Region: je Modell eine Bahn (' + rg.n + '), Modell der Fahrt kräftig, andere dünner');
ok(rg.cols.includes('#18864b') && rg.cols.includes('#cf2e22') && rg.cols.includes('#b97a00'), 'Region: Modellfarben wie auf der Region-Karte (' + rg.cols.join(', ') + ')');
console.log('   Schilder:', rg.labels.join(' / ')); ok(rg.labels.some(l => /^Start/.test(l)) && rg.labels.some(l => /^GFS\s[\d.,'\s]+km$/.test(l)), 'Region: Start und Landeschilder («' + rg.labels.filter(l => /GFS/.test(l))[0] + '»)');
ok(rg.leg === rg.n && rg.info, 'Region: Legende je Modell; Antippen zeigt Landeort, Distanz, Wind');
ok(rg.det && rg.open === false && rg.tab, 'Region: Tabelle als einklappbare Zusammenfassung, standardmässig zu');
/* Auswahl (Wunsch David 07:41): Modelle ein/aus, Alle, Nur gewähltes, Mittel aus allen mit Streuung – nur Ansicht */
const lv0 = await ev(() => JSON.stringify([BWFL.FL.region.info && BWFL.FL.region.info.lv, (document.querySelector('#t-region [data-flrec]') || {}).textContent]));
const mv = () => ev(() => { const m = BWMV.MAPS.region, L = m.ov.lines, card = document.querySelector('#r-mvgl .mvcard'); return { cols: L.filter(l => !l.ens).map(l => l.color), ens: L.filter(l => l.ens === 1).length, circ: L.some(l => l.ens === 2), E: m._mvEns ? { d: m._mvEns.d, sp: m._mvEns.spread, k: m._mvEns.k, e: m._mvEns.pts[m._mvEns.pts.length - 1] } : null,
  ends: L.filter(l => !l.ens).map(l => l.pts[l.pts.length - 1]), gfsRow: [...card.querySelectorAll('.mvgl tr')].filter(r => /^GFS/.test((r.querySelector('th') || {}).textContent || '')).map(r => r.hidden)[0], spTxt: card.querySelector('.mvspread').textContent, pressed: [...card.querySelectorAll('[data-mvt]')].map(b => b.dataset.mvt + ':' + b.getAttribute('aria-pressed')) } });
let A = await mv();
ok(A.ens === 2 && A.E && A.E.k === A.ends.length, '«Mittel aus allen» eingeblendet (aus ' + (A.E && A.E.k) + ' Modellen)');
const inside = A.E && A.E.e.lat >= Math.min(...A.ends.map(e => e.lat)) - 1e-9 && A.E.e.lat <= Math.max(...A.ends.map(e => e.lat)) + 1e-9 && A.E.e.lon >= Math.min(...A.ends.map(e => e.lon)) - 1e-9 && A.E.e.lon <= Math.max(...A.ends.map(e => e.lon)) + 1e-9;
ok(inside, 'mittlerer Landepunkt liegt zwischen den Landepunkten');
const spMax = await ev(E => { let m = 0; const L = BWMV.MAPS.region.ov.lines.filter(l => !l.ens); for (const a of L) { const e = a.pts[a.pts.length - 1]; m = Math.max(m, B.dist(E.lat, E.lon, e.lat, e.lon)) } return m }, A.E.e);
ok(A.E && Math.abs(A.E.sp - spMax) < 1e-6 && /Streuung/.test(A.spTxt), 'Streuung = grösster Abstand eines Landepunkts vom Mittel (' + A.E.sp.toFixed(2) + ' km), Satz «' + A.spTxt + '»');
await ev(() => document.querySelector('#r-mvgl [data-mvt="GFS"]').click()); await wait(400); let B1 = await mv();
ok(!B1.cols.includes('#b97a00') && B1.gfsRow === true && B1.pressed.includes('GFS:false'), 'GFS ausgeschaltet: weg aus Karte und Tabelle');
ok(B1.E && B1.E.k === A.E.k - 1, 'Mittel aus den eingeschalteten Modellen (' + B1.E.k + ')');
await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(400); await ev(() => document.querySelector('#wx-reg [data-wxr="modelle"]').click()); await wait(2000);
B1 = await mv(); ok(!B1.cols.includes('#b97a00') && await ev(() => BW.SET.mvOff && BW.SET.mvOff.GFS === 1), 'Auswahl bleibt nach Registerwechsel und ist in den Einstellungen gemerkt');
await ev(() => document.querySelector('[data-mvonly]').click()); await wait(400); B1 = await mv();
ok(B1.cols.length === 1 && B1.ens === 0, '«Nur gewähltes»: nur das Modell der Fahrt');
await ev(() => document.querySelector('#r-mvgl [data-mvall]').click()); await wait(400); B1 = await mv();
ok(B1.cols.length === A.cols.length && B1.ens === 2, '«Alle»: wieder alle Modelle und das Mittel');
ok(await ev(() => JSON.stringify([BWFL.FL.region.info && BWFL.FL.region.info.lv, (document.querySelector('#t-region [data-flrec]') || {}).textContent])) === lv0, 'Rechnung und Ampel unverändert');
/* Tabelle aufklappen: Ampel der Strasi-Zeile überlappt den Text nicht */
await ev(() => { const d = document.querySelector('#r-mvgl details.mvtab'); d.open = true }); await wait(300);
const ov = await ev(() => { const tr = document.querySelector('#r-mvgl tr.mvstr'); if (!tr) return null; const th = tr.querySelector('th').getBoundingClientRect(), l = tr.querySelector('.lamp'); if (!l) return { none: 1 }; const L = l.getBoundingClientRect(); return { thR: th.right, lL: L.left } });
ok(ov && (ov.none || ov.lL >= ov.thR - 0.5), 'Strasi-Zeile: Ampel rechts neben dem Modellnamen, nicht darüber');
const runs = await ev(() => [...document.querySelectorAll('#r-mvgl .mvgl td.note')].map(x => x.textContent).filter(x => /abgerufen vor/.test(x)));
ok(runs.every(x => !/vor \d{3,}(\.\d)? h|vor [3-9]\d(\.\d)? h/.test(x)), 'Spalte «Lauf» ohne unsinniges Alter (' + (runs[0] || 'kein Eintrag') + ')');
await ev(() => { const d = document.querySelector('#r-mvgl details.mvtab'); d.open = false }); await wait(200);
const sc = await ev(() => { const s = document.querySelector('#r-strasi details.card>summary'); return s ? getComputedStyle(s, '::after').content : null });
console.log('   Pfeil:', sc); ok(sc === null || /▸|▾/.test(sc), 'zugeklappte Karte «Strasi-Modell» mit Pfeil (nicht leer)');
if (SHOTS) { await ev(() => { const e = document.querySelector('#r-mvgl'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(800); await p.screenshot({ path: '/tmp/modelle-karte-region-tablet-dunkel.png' }) }
/* Handy hell */
await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: 'light' }); await wait(800); await ev(() => BWMV.mountAll()); await wait(500);
const rh = await chk('region'); ok(rh.vis && rh.n >= 3 && await ev(() => document.documentElement.scrollWidth <= innerWidth), 'Handy 390: Karte sichtbar, nichts läuft seitlich über');
if (SHOTS) { await ev(() => { const e = document.querySelector('#r-mvgl'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }); await wait(800); await p.screenshot({ path: '/tmp/modelle-karte-region-handy-hell.png' }) }
await p.setViewportSize({ width: 1180, height: 820 }); await p.emulateMedia({ colorScheme: 'dark' });
/* Gasballon: dieselbe Karte mit der Gas-Fahrt */
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await wait(900) };
await tab('gas'); await ev(() => { const b = document.querySelector('#t-gas [data-flbar] [data-fl9="4"]'); if (b) b.click(); Object.assign(BW.SET.gas, { when: 'day', dayOff: 1, days: 2 }) }); await wait(300);
await ev(() => document.querySelector('#g-run').click()); for (let i = 0; i < 600 && await stage('gas') !== 'res'; i++) await wait(500); await wait(2500);
await ev(() => document.querySelector('#t-gas [data-flnav] [data-flgo="wx"]').click()); await wait(1500);
await ev(() => document.querySelector('#wx-reg [data-wxr="modelle"]').click());
for (let i = 0; i < 240 && !(await ev(() => !!BWMV.DATA['#g-detail'])); i++) await wait(500); await wait(1500);
const gs = await chk('#g-detail');
ok(gs.host && gs.vis && gs.canvas && gs.n >= 2 && gs.sel === 1, 'Gas: Karte mit Gas-Fahrt kräftig und ' + (gs.n - 1) + ' Modellbahnen');
ok(gs.det && gs.open === false && gs.tab, 'Gas: Tabelle eingeklappt darunter');
if (SHOTS) { await ev(() => { const e = document.querySelector('.mvmap[data-mvmap="#g-detail"]'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(800); await p.screenshot({ path: '/tmp/modelle-karte-gas-tablet-dunkel.png' }) }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Modellkarten-Tests fehlgeschlagen' : 'alle ' + n + ' Modellkarten-Tests bestanden'); process.exit(bad ? 1 : 0);
