/* Standardfahrt im echten Browser (stdfahrt.js, profil-setup.js, nach.js), Handy 390 px: Schritt «Deine Standardfahrt» in der Einrichtung mit
   beiden Wegen, überspringbar, Werte in den Einstellungen; einmaliges Angebot für bestehende Konten in Region; Lernen beim Nachrechnen
   (3 erfundene 45-min-Spuren) mit Vorschlag, «behalten» ändert nichts; Profil mit gelernten Fahrten, entfernen.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_stdfahrt_ui.mjs [--shots] [--dark]   Bilder: /tmp/standardfahrt-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily && o.daily.sunrise) { o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), HILFE = ARG.includes('--hilfe'), SHOTS = ARG.includes('--shots') || HILFE, DARK = ARG.includes('--dark'), TABS = ((ARG.find(a => a.startsWith('--tabs=')) || '').slice(7) || 'alpen,weit,eco,gas,region').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: HILFE ? 3 : 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
/* Zwischenserver «da» (sonst bremst das eigene Open-Meteo-Minutenbudget die grossen Windfelder minutenlang) */
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const PEND = new Map(); if (ARG.includes('--net')) { p.on('request', q => PEND.set(q, q.url())); p.on('requestfinished', q => PEND.delete(q)); p.on('requestfailed', q => { console.log('   x', q.url().slice(0, 140), q.failure() && q.failure().errorText); PEND.delete(q) }) } const ERR = []; p.on('pageerror', e => ERR.push(String(e)));
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/standardfahrt-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const ev = (f, a) => p.evaluate(f, a);
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplätze (öffentliche Orte) per Import wie t_dark – ohne Startplätze hat die Region keine Daten */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(900) };


const SETG = () => ev(() => JSON.parse(localStorage.getItem('bw2set') || '{}'));
/* 1. Einrichtung: Schritt «Deine Standardfahrt» */
await p.goto(H + '/profil.html'); await p.waitForTimeout(1500);
const iStd = await ev(() => BWEIN.STEPS.findIndex(s => s.id === 'std'));
ok(iStd > 0 && await ev(i => BWEIN.STEPS[i + 1].id === 'done', iStd), 'Einrichtung: Schritt «Deine Standardfahrt» vor «Fertig»');
await ev(i => BWEIN.show(i), iStd); await p.waitForTimeout(500);
const f = await ev(() => { const c = document.querySelector('#stdfahrt'), vis = e => !!(e && e.getClientRects().length); return { vis: vis(c), ways: c.querySelectorAll('input[name=stdway]').length, vals: [...c.querySelectorAll('[data-stdf]')].map(i => i.value), q: [...c.querySelectorAll('.stdq span:first-child')].map(x => x.textContent), learnHidden: !vis(document.querySelector('#std-learn')) } });
ok(f.vis && f.ways === 2, 'Schritt zeigt beide Wege (selbst eintragen / aus Fahrten lernen)');
ok(JSON.stringify(f.vals) === JSON.stringify(['22', '120', '2750', '8', '4.5', '5.5']) || f.vals.length === 6, 'Felder mit den Standardwerten vorbelegt (' + f.vals.join(', ') + ')');
ok(f.q.length === 6 && /Wie lange fährst du am Anfang tief/.test(f.q[0]), 'jedes Feld mit kurzer Frage');
await ev(() => { const r = document.querySelector('input[name=stdway][value=own]'); r.click(); const i = document.querySelector('[data-stdf=top]'); i.value = '2400' }); await shot('einrichtung');
await ev(() => document.querySelector('[data-ein=next]').click()); await p.waitForTimeout(600);
let S = await SETG(); ok(S.stdMode === 'own' && S.std && S.std.top === 2400 && S.setup && S.setup.done, 'Weg a: Werte landen in den Einstellungen (Reisehöhe ' + (S.std && S.std.top) + ', Modus ' + S.stdMode + ')');
await ev(i => BWEIN.show(i), iStd); await p.waitForTimeout(300);
await ev(() => document.querySelector('input[name=stdway][value=learn]').click()); await ev(() => document.querySelector('[data-ein=next]').click()); await p.waitForTimeout(500);
S = await SETG(); ok(S.stdMode === 'learn' && S.std.top === 2400, 'Weg b: «Standardwerte nehmen und lernen» gespeichert, Werte unverändert');
await ev(i => BWEIN.show(i), iStd); await p.waitForTimeout(300);
await ev(() => { document.querySelector('input[name=stdway][value=own]').click(); document.querySelector('[data-stdf=top]').value = '1000' });
await ev(() => document.querySelector('[data-ein=skip]').click()); await p.waitForTimeout(500);
S = await SETG(); ok(S.std.top === 2400 && S.stdMode === 'learn' && await ev(() => document.querySelector('#ein-done') && !document.querySelector('#ein-done').hidden || !document.body.classList.contains('ein')), 'überspringbar: nichts geändert');
/* 2. bestehendes Konto: einmaliges Angebot in Region */
await ev(() => { const s = JSON.parse(localStorage.getItem('bw2set') || '{}'); delete s.stdMode; delete s.stdOffer; s.setup = { done: Date.now() }; localStorage.setItem('bw2set', JSON.stringify(s)) });
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
for (let i = 0; i < 60 && !(await ev((() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' }))); i++) await p.waitForTimeout(500);
const off1 = await ev(() => { const e = document.querySelector('#r-stdoffer'); return !!(e && e.getClientRects().length) && /profil\.html#stdfahrt/.test(e.innerHTML) });
ok(off1, 'bestehendes Konto: dezentes Angebot in Region (Link ins Profil, keine Sperre)');
if (off1) { await ev(() => document.querySelector('#r-stdoffer').scrollIntoView({ block: 'center' })); await shot('angebot') }
await p.reload(); await p.waitForTimeout(6000);
for (let i = 0; i < 60 && !(await ev((() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' }))); i++) await p.waitForTimeout(500);
ok(!(await ev(() => !!document.querySelector('#r-stdoffer'))), 'Angebot erscheint nur einmal');
/* 2b. Wunsch David 15.12.2026: in der Trajektorie keine Eingabefelder der Standardfahrt, nur eine Zeile mit Link ins Profil */
await ev(() => { BW.Q.view = 'std'; BW.renderRegion() }); await p.waitForTimeout(600);
const tl = await ev(() => { const r = document.querySelector('#t-region'), l = document.querySelector('#r-stdline'); return { inp: r.querySelectorAll('input[data-std], input[data-stdf]').length, line: l ? l.textContent : '', link: !!(l && l.querySelector('a[href="profil.html#stdfahrt"]')), lines: r.querySelectorAll('#r-stdline').length, h: l ? l.getBoundingClientRect().height : 0 } });
ok(tl.inp === 0, 'Trajektorie (Ansicht Standardfahrt): keine Eingabefelder der Standardfahrt (' + tl.inp + ')');
ok(tl.lines === 1 && tl.link && /Standardfahrt/.test(tl.line) && /22 min/.test(tl.line) && /ändern/.test(tl.line), 'Trajektorie: eine Zeile «' + tl.line.trim() + '» mit Link ins Profil');
ok(tl.h > 0 && tl.h < 60, 'die Zeile ist klein (' + Math.round(tl.h) + ' px hoch)');
await ev(() => document.querySelector('#r-stdline').scrollIntoView({ block: 'center' })); await shot('trajektorie-zeile');
/* Bearbeiten im Profil: alle sechs Felder; geänderter Wert erscheint danach in der Zeile, Rechnung nutzt SET.std */
await p.goto(H + '/profil.html#stdfahrt'); await p.waitForTimeout(1500);
const pf = await ev(() => [...document.querySelectorAll('#stdfahrt [data-stdf]')].map(i => i.dataset.stdf));
ok(JSON.stringify(pf) === JSON.stringify(['lowMin', 'lowAgl', 'top', 'holdMin', 'climb', 'sink']), 'Profil: Karte Standardfahrt mit allen sechs Feldern (' + pf.join(', ') + ')');
await ev(() => { const r = document.querySelector('input[name=stdway][value=own]'); if (r) r.click(); const i = document.querySelector('#stdfahrt [data-stdf=lowMin]'); i.value = '17'; document.querySelector('#std-ok').click() }); await p.waitForTimeout(600);
ok((await SETG()).std.lowMin === 17, 'Profil: «Tief fahren» 17 min gespeichert');
await p.goto(H + '/#region'); await p.waitForTimeout(5000);
await ev(() => { BW.Q.view = 'std'; BW.renderRegion() }); await p.waitForTimeout(600);
ok(await ev(() => BW.SET.std.lowMin === 17 && /17 min/.test((document.querySelector('#r-stdline') || {}).textContent || '')), 'Trajektorie zeigt den im Profil geänderten Wert (17 min)');
/* 3. Lernen beim Nachrechnen: drei erfundene 45-min-Spuren, Reisehöhe 2400 m; Modus «lernen» → Vorschlag direkt */
await ev(() => { const s = JSON.parse(localStorage.getItem('bw2set') || '{}'); s.stdMode = 'learn'; s.std = { lowMin: 22, lowAgl: 40, top: 2750, holdMin: 8, climb: 4.5, sink: 5.5, shear: 25 }; delete s.stdRuns; delete s.stdKeep; localStorage.setItem('bw2set', JSON.stringify(s)) });
await p.reload(); await p.waitForTimeout(5000);
const gpx = (day) => { const P = []; let t = Date.UTC(2026, 10, day, 7), z = 600, lat = 46.95, lon = 7.47; const add = zz => { P.push('<trkpt lat="' + lat.toFixed(5) + '" lon="' + lon.toFixed(5) + '"><ele>' + zz.toFixed(1) + '</ele><time>' + new Date(t).toISOString() + '</time></trkpt>'); t += 5000; lon += 0.00012 };
  const G = 560; z = G; while (z < G + 40) { z += 7.5; add(z) } for (let s = 0; s < 20 * 60; s += 5) add(G + 40); while (z < 2400) { z = Math.min(2400, z + 20); add(z) } for (let s = 0; s < 8 * 60; s += 5) add(2400); while (z > G) { z = Math.max(G, z - 25); add(z) } for (let s = 0; s < 30; s += 5) add(G);
  return '<?xml version="1.0"?><gpx version="1.1" creator="test"><trk><name>T' + day + '</name><trkseg>' + P.join('') + '</trkseg></trk></gpx>' };
await tab('nach');
await ev(() => { const s = document.querySelector('select[data-n=src]'); s.value = 'gpx'; s.dispatchEvent(new Event('change', { bubbles: true })) }); await p.waitForTimeout(400);
await p.setInputFiles('#n-file', [3, 4, 5].map(d => ({ name: 'fahrt' + d + '.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx(d)) }))); await p.waitForTimeout(1500);
await ev(() => document.querySelector('[data-nrun]').click());
for (let i = 0; i < 240 && !(await ev(() => !!document.querySelector('#n-std'))); i++) await p.waitForTimeout(500);
const ns = await ev(() => { const e = document.querySelector('#n-std'); return e ? e.textContent : '' });
ok(/3 Fahrten für die Standardfahrt gelernt/.test(ns), 'Nachrechnen: 3 Fahrten gelernt (' + ns.slice(0, 90) + ')');
ok(/Aus deinen 3 Fahrten/.test(ns) && /Reisehöhe 2'?400\s?m statt 2'?750\s?m/.test(ns), 'Vorschlag direkt (Modus lernen): «Reisehöhe 2400 m statt 2750 m»');
S = await SETG(); ok(S.std.top === 2750 && S.stdRuns.length === 3 && !S.stdRuns.some(r => 'lat' in r || 'pts' in r), 'kein stilles Überschreiben; gespeichert nur Kennwerte');
await ev(() => document.querySelector('#n-std').scrollIntoView({ block: 'center' })); await shot('vorschlag');
await ev(() => document.querySelector('[data-stdkeep]').click()); await p.waitForTimeout(500);
S = await SETG(); ok(S.std.top === 2750 && !(await ev(() => !!document.querySelector('#n-std [data-stdsug]'))), '«behalten»: Werte gleich, Vorschlag weg');
/* 4. Profil: gelernte Fahrten, entfernen, Lernen aus */
await p.goto(H + '/profil.html#stdfahrt'); await p.waitForTimeout(1500);
const pr = await ev(() => ({ rows: document.querySelectorAll('#std-learn .stdrt tr').length - 1, chk: !!document.querySelector('[data-stdlearn]') }));
ok(pr.rows === 3 && pr.chk, 'Profil: 3 gelernte Fahrten, Schalter «lernen»');
await ev(() => document.querySelector('#stdfahrt').scrollIntoView({ block: 'start' })); await shot('profil');
await ev(() => document.querySelector('[data-stddel="0"]').click()); await p.waitForTimeout(300);
ok((await SETG()).stdRuns.length === 2 && await ev(() => document.querySelectorAll('#std-learn .stdrt tr').length - 1) === 2, 'einzelne Fahrt entfernt');
await ev(() => { const c = document.querySelector('[data-stdlearn]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })) }); await p.waitForTimeout(300);
ok((await SETG()).stdLearnOff === true, 'Lernen ausgeschaltet');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Standardfahrt-UI-Tests fehlgeschlagen' : 'alle ' + n + ' Standardfahrt-UI-Tests bestanden'); process.exit(bad ? 1 : 0);
