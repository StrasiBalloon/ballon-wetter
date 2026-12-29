/* Hinweis bei langer Rechenzeit (Wunsch David 27.12.2026): vorher erwartete Dauer unter dem Knopf, während der Rechnung Restzeit und Stand, danach aus der echten Dauer gelernt;
   kurze Rechnungen ohne Hinweis. Wetter nicht beteiligt, die Rechnung ist nachgestellt. Aufruf: NODE_PATH=$(npm root -g) node test/t_dauer.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT, SH = process.argv.includes('--shots'); let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}') } catch (e) {} });
await ctx.route(/open-meteo|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|\/api\/get/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(6000); await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); const t = document.querySelector('#tabs button[data-tab="alpen"]'); t.hidden = false; t.click() }); await wait(800);
const set = o => ev(o => { Object.assign(BW.SET.A, { when: 'days', step: 60, maxH: 5, geb: 'alpen' }, o); BWA.render(); const b = document.querySelector('#t-alpen .wzst[data-wzgo="3"]'); if (b) b.click() }, o);
const box = () => ev(() => { const e = document.querySelector('#a-head [data-dauer]'); return e ? { h: e.hidden, t: e.textContent, vis: !!e.getClientRects().length } : null });
const ALL = ['lausanne', 'fribourg', 'thun', 'hasle', 'buochs', 'ebnat', 'gossau', 'toblach'];
await set({ sites: ['hasle'], days: 3, daysN: 3 }); let b = await box(); ok(b && b.h, 'ein Startplatz, 3 Tage: kein Hinweis');
await set({ sites: ALL, days: 7, daysN: 7 }); b = await box(); ok(b && b.vis && /^Kann etwa \d+ (s|min) dauern\./.test(b.t), 'viele Startplätze, 7 Tage: Hinweis vor dem Start (' + (b && b.t) + ')'); if (SH) await p.locator('#a-head').screenshot({ path: '/tmp/umbau-dauer-vor.png' });
/* laufende Rechnung nachgestellt: 10 Starts je Sekunde von 200 */
await ev(() => { localStorage.setItem('bwDauer', JSON.stringify({ 'alps|alpen': 0.05 })); BWA.A.busy = true; BWA.A.res = null; BWA.A.msg = 'Lade Windfeld …'; BWA.render() }); await wait(500); b = await box(); ok(b.vis && /^Noch etwa \d+ min/.test(b.t) && /offen lassen/.test(b.t), 'beim Laden: Restzeit aus früheren Rechnungen (' + b.t + ')');
await ev(() => { let k = 0; window.__iv = setInterval(() => { k += 2; BWA.A.msg = 'Berechne Start ' + k + ' von 200 …'; BWNET.flight(BWA.A.msg, 'alps') }, 200) }); await wait(5000); b = await box(); ok(b.vis && /Start \d+ von 200/.test(b.t), 'während der Rechnung: Stand und Restzeit (' + b.t + ')'); if (SH) await p.locator('#a-head').screenshot({ path: '/tmp/umbau-dauer-lauf.png' });
/* Die Aufrüst-Animation ist wieder draussen (David 29.12.2026: «Nimm die Animation ganz raus») – während der Rechnung bleibt nur der Texthinweis */
ok(await ev(() => !document.querySelector('#rigov') && typeof BWNET.rig === 'undefined'), 'keine Aufrüst-Animation während der Rechnung');
await ev(() => { clearInterval(window.__iv); BWA.A.busy = false; BWA.A.res = [{}]; BWNET.flight('', 'alps'); BWA.A.res = null }); await wait(700);
await ev(() => { localStorage.setItem('bwDauer', JSON.stringify({ 'alps|alpen': 0.05 })); BWA.A.busy = true; BWA.A.res = null; let k = 0; window.__iv = setInterval(() => { k += 2; BWA.A.msg = 'Berechne Start ' + k + ' von 200 …'; BWNET.flight(BWA.A.msg, 'alps') }, 200) }); await wait(3000);
ok(await ev(() => !document.querySelector('#rigov')), 'auch bei der nächsten Rechnung keine Animation');
/* Ende: aus der echten Dauer gelernt; Abbruch und Fehler zählen nicht */
await ev(() => { clearInterval(window.__iv); BWA.A.msg = ''; BWA.A.busy = false; BWA.A.err = 'Netz'; BWNET.flight('', 'alps') }); ok(await ev(() => JSON.parse(localStorage.getItem('bwDauer'))['alps|alpen'] === 0.05), 'Fehler: nichts gelernt');
await ev(() => { BWA.A.err = ''; BWA.A.busy = true; BWNET.flight('Berechne Start 1 von 9 …', 'alps') }); await wait(3500); const g = await ev(() => { BWA.A.busy = false; const o = BWA.A.res; BWA.A.res = [{}]; BWNET.flight('', 'alps'); BWA.A.res = null; return JSON.parse(localStorage.getItem('bwDauer'))['alps|alpen'] }); ok(g > 0 && g < 0.03, 'fertig: Erfahrungswert dieses Geräts angepasst (' + g + ')');
await set({}); b = await box(); ok(b.vis && /^Dauert auf diesem Gerät etwa/.test(b.t), 'danach: Angabe für dieses Gerät (' + b.t + ')');
await ev(() => { const s = [...document.querySelectorAll('#a-head [data-wh="A|days"]')][0]; }); await set({ sites: ['hasle'], days: 3, daysN: 3 }); b = await box(); ok(b.h, 'Auswahl verkleinert: Hinweis verschwindet');
for (const [t, id] of [['weit', '#w-head'], ['gas', '#g-head'], ['eco', '#e-head']]) { await ev(t => { const x = document.querySelector('#tabs button[data-tab="' + t + '"]'); x.hidden = false; x.click() }, t); await wait(500); ok(await ev(t => !!document.querySelector('#t-' + t + ' [data-dauer]'), t), t + ': Platz für den Hinweis vorhanden') }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR[0] : '')); console.log(n + ' Prüfungen, ' + bad + ' Fehler'); await br.close(); srv.kill(); process.exit(bad ? 1 : 0);
