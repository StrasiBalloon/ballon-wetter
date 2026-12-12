/* Ballone je Konto (Mein Profil → Tragkraft und alle Rechnungen): neues Konto ohne Vorlage, Anlegen in den gewählten Einheiten (gespeichert SI),
   Standardballon, Gasballon, Vorlage Blaser nur für Team/Admin, Migration bestehender eigener Ballone. Aufruf: NODE_PATH=$(npm root -g) node test/t_balloons.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8812, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch();
async function dev(user, init) { const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
  await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|open-meteo|\/api\/get/, r => r.abort());
  await ctx.addInitScript(o => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); for (const k in o) localStorage.setItem(k, o[k]) } }, init || {});
  const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await p.goto(H + '/__login?u=' + user); return { ctx, p } }
const S = p => p.evaluate(() => JSON.parse(localStorage.getItem('bw2set') || '{}'));
/* 1 neues Konto, Einheiten ft³/lb: im Profil Ballon anlegen */
const A = await dev('thomas'); await A.p.waitForTimeout(5000);
let s = await S(A.p); ok(s.fleetTpl === 'none', 'neues Konto (kein Team): keine Vorlage Blaser');
await A.p.goto(H + '/profil.html#ballone'); await A.p.waitForTimeout(1200);
await A.p.evaluate(() => { const S = JSON.parse(localStorage.getItem('bw2set') || '{}'); S.units = { vol: 'ft³', mass: 'lb' }; localStorage.setItem('bw2set', JSON.stringify(S)); window.U.set(S.units) });
await A.p.click('[data-pbadd="hot"]'); await A.p.fill('#pb-n', 'HB-TST'); await A.p.fill('#pb-vol', "105000"); await A.p.fill('#pb-mtow', '3009'); await A.p.fill('#pb-env', '209'); await A.p.fill('#pb-bask', '88'); await A.p.fill('#pb-burn', '53');
await A.p.fill('[data-pbcyl="VA70"]', '4'); await A.p.click('#pb-ok'); await A.p.waitForTimeout(300); s = await S(A.p); const b = (s.hot.custom || [])[0];
ok(b && b.id === 'HB-TST' && Math.abs(b.vol - 2973.3) < 0.2 && Math.abs(b.mtow - 1364.9) < 0.2 && Math.abs(b.env - 94.8) < 0.2 && b.cyl.VA70 === 4 && s.lift.ball === 'HB-TST', 'Ballon in ft³/lb eingegeben, in SI gespeichert (2973 m³, 1365 kg), erster Ballon wird Standard');
const txt = await A.p.textContent('#pb-list'); ok(/105'00[01]\s?ft³/.test(txt) && /3'009\s?lb/.test(txt), 'Profil zeigt die Werte in den gewählten Einheiten');
await A.p.click('[data-pbadd="gas"]'); await A.p.fill('#pb-n', 'D-GAS'); await A.p.fill('#pb-vol', '35315'); await A.p.fill('#pb-tot', '309'); await A.p.fill('#pb-mtow', '2513'); await A.p.click('#pb-ok'); await A.p.waitForTimeout(300); s = await S(A.p);
ok(s.gas.balloons.some(x => x.id === 'D-GAS' && Math.abs(x.volume - 1000) < 1) && s.gas.ball === 'D-GAS', 'Gasballon angelegt (1000 m³) und Standard');
/* 2 Tragkraft-Reiter: Auswahl aus dem Profil, keine Bearbeitung, Link ins Profil */
await A.p.waitForTimeout(3500); await A.p.goto(H + '/#lift'); await A.p.waitForTimeout(5000); await A.p.evaluate(() => { const b = document.querySelector('#tabs button[data-tab="lift"]'); if (b) b.click() }); await A.p.waitForTimeout(800);
const L = await A.p.evaluate(() => ({ rows: [...document.querySelectorAll('[data-hball]')].map(x => x.dataset.hball), edit: !!document.querySelector('[data-fadd],[data-fname],[data-fv]'), link: !!document.querySelector('[data-liftprof]') }));
ok(L.rows.join() === 'HB-TST' && !L.edit && L.link, 'Tragkraft: nur die eigenen Ballone zur Auswahl, keine zweite Verwaltung, Link ins Profil');
/* 3 Team: Vorlage Blaser */
const T = await dev('fremd'); await T.p.waitForTimeout(5000); s = await S(T.p); ok(s.fleetTpl === 'blaser', 'Team-Konto: Vorlage Blaser eingeblendet');
/* 4 Migration: bestehendes Gerät mit eigenem Ballon und Änderung an der Vorlage */
const D = await dev('david', { bw2set: JSON.stringify({ hot: { custom: [{ id: 'Eigener 1', vol: 3000, mtow: 1200, bask: 40, burn: 24, env: 90, misc: 10, cyl: { WK: 2 } }], fleet: { 'M-120': { env: 97 } }, ball: 'Eigener 1' }, lift: { ball: 'Eigener 1' } }) }); await D.p.waitForTimeout(5000);
s = await S(D.p); const fl = await D.p.evaluate(() => window.BW.fleet().map(b => b.id)); const m120 = await D.p.evaluate(() => window.BW.ballOf('M-120').env);
ok(s.fleetTpl === 'blaser' && fl.includes('Eigener 1') && fl.includes('M-120') && m120 === 97 && s.lift.ball === 'Eigener 1', 'Migration: eigener Ballon, Vorlage und eigene Änderung an der Vorlage bleiben, Standard bleibt');
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Ballon-Tests fehlgeschlagen' : 'alle ' + n + ' Ballon-Tests bestanden'); process.exit(bad ? 1 : 0);
