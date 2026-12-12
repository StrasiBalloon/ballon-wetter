/* Kennung und Zusatzflaschen: Feld «Kennung» im Profil, Auswahllisten «Kennung · Typ», Region mit Standard-Bestückung,
   «+ Flasche» in Alpen/Weit und Eco (Grenzprüfung über dieselbe Rechnung), Lindstrand UK: Korb-/Brennergewicht als Vorschlag.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_kennung.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8817, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|open-meteo|\/api\/get/, r => r.abort());
await ctx.addInitScript(() => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}') } });
const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(4000);
const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('bw2set') || '{}'));
await p.goto(H + '/profil.html#ballone'); await p.waitForTimeout(1200); await p.click('[data-pbadd="hot"]');
const opts = await p.$$eval('#pb-tplsel option', o => o.map(x => x.textContent));
ok(opts.includes('Lindstrand UK (EASA)') && opts.includes('Lindstrand USA (FAA)'), 'Vorlage Lindstrand UK (EASA) wählbar, getrennt von USA');
await p.selectOption('#pb-tplsel', 'mk:Lindstrand UK'); await p.selectOption('#pb-typ', 'lduk-A90');
const ko = await p.$$eval('#pb-lk option', o => o.map(x => x.value)), bo = await p.$$eval('#pb-lb option', o => o.map(x => x.value));
ok(!(await p.$eval('#pb-lkl', e => e.hidden)) && ko.includes('lduk-korb-01') && !ko.includes('lduk-korb-04') && bo.includes('lduk-br-1') && !bo.includes('lduk-br-6'), 'A-Type 90: nur Körbe/Brenner für 90\'000 ft³ (' + (ko.length - 1) + ' Körbe, ' + (bo.length - 1) + ' Brenner)');
await p.selectOption('#pb-lk', 'lduk-korb-01'); await p.selectOption('#pb-lb', 'lduk-br-2');
const f = await p.evaluate(() => ({ k: document.querySelector('#pb-bask').value, b: document.querySelector('#pb-burn').value, s: document.querySelector('#pb-lsrc').textContent }));
ok(f.k === '69' && f.b === '22' && /indikativ/.test(f.s) && /Table 3/.test(f.s), 'Vorschlag in den Feldern: Korb 69 kg, Brenner 22 kg, mit Quelle (' + f.s.slice(0, 60) + '…)');
await p.fill('#pb-reg', 'hb-xxx'); await p.fill('#pb-n', 'A-90 Test'); await p.fill('#pb-env', '120'); await p.click('#pb-ok'); await p.waitForTimeout(300);
let s = await S(); const c = (s.hot.custom || []).find(b => b.id === 'A-90 Test');
ok(c && c.reg === 'HB-XXX' && c.bask === 69 && c.burn === 22, 'gespeichert mit Kennung HB-XXX, Korb 69 kg, Brenner 22 kg');
ok(/HB-XXX · A-90 Test/.test(await p.$eval('#pb-list', e => e.textContent)), 'Profil-Liste zeigt «HB-XXX · A-90 Test»');
/* App */
await p.goto(H + '/#alpen'); await p.waitForTimeout(3000);
const lab = await p.evaluate(() => [...document.querySelectorAll('[data-ls="ball"] option')].map(o => o.textContent));
ok(lab.some(x => /^HB-XXX · A-90 Test · /.test(x)), 'Ballon-Auswahl: «Kennung · Typ» (' + lab.find(x => /HB-XXX/.test(x)) + ')');
const rg = await p.evaluate(() => { const W = window.BW, L = W.SET.lift; L.ball = 'A-90 Test'; L.mix = { WK: 7 }; const a = W.liftFor('region', 1).R, b = W.liftFor('region').R; L.mix = null; return { a: a.mix, b: b.mix, std: W.ballOf('A-90 Test').cyl } });
ok(JSON.stringify(rg.a) === JSON.stringify(rg.std) && rg.b.WK === 7, 'Region rechnet mit der Standard-Bestückung (' + JSON.stringify(rg.a) + '), Tragkraft weiter mit der eigenen (WK 7)');
const reg = await p.evaluate(() => window.BWSTEP.hot('reg')), std = await p.evaluate(() => window.BWSTEP.hot('std'));
ok(!/data-ls="wk"|data-ls="add"/.test(reg) && /stepstd/.test(reg) && /data-ls="add"/.test(std), 'Region: keine Flaschenwahl, Bestückung als Zeile; Alpen/Weit: «+ Flasche»');
const add = await p.evaluate(() => { const W = window.BW, d = document.createElement('div'); d.innerHTML = window.BWSTEP.load('std'); document.body.appendChild(d);
  const s0 = d.querySelector('[data-ls="add"]'); s0.value = 'KK'; s0.dispatchEvent(new Event('change', { bubbles: true })); const m = Object.assign({}, W.SET.lift.mix), t1 = W.liftFor('weit').R; d.remove(); return { m, nC: t1.nCyl, tot: t1.total } });
ok(add.m.KK === 1, '+ Flasche (Kubicek King) im Standard: Bestückung ' + JSON.stringify(add.m));
const eco = await p.evaluate(() => { const W = window.BW, E = W.SET.eco, d = document.createElement('div'); d.innerHTML = window.BWSTEP.load('eco'); document.body.appendChild(d); const f0 = window.BWE.setup().fuelL, m0 = window.BWE.setup().m0;
  const s0 = d.querySelector('[data-ls="add"]'); s0.value = 'C90'; s0.dispatchEvent(new Event('change', { bubbles: true })); const f1 = window.BWE.setup().fuelL, m1 = window.BWE.setup().m0, lf = W.liftFor('eco').R.mix; d.remove(); return { xc: E.xc, df: f1 - f0, dm: m1 - m0, lf } });
ok(eco.xc && eco.xc.C90 === 1 && eco.df === 72 && eco.dm === 62 && eco.lf.C90 === 1, 'Eco: + Flasche Cameron 90 L → +72 l Gas, +62 kg Startmasse, auch in der Tragkraft');
const lim = await p.evaluate(() => { const W = window.BW, L = W.SET.lift; L.ball = 'A-90 Test'; L.mix = { WK: 2, KK: 12 }; const r = W.liftFor('weit').R; L.mix = null; return { tot: r.total, ok: r.mtowOk, mt: r.b.mtow } });
ok(lim.tot > lim.mt && lim.ok === false, 'Grenzprüfung bleibt: zu viele Flaschen → über der Höchstmasse (' + Math.round(lim.tot) + ' > ' + lim.mt + ' kg)');
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Kennung-Tests fehlgeschlagen' : 'alle ' + n + ' Kennung-Tests bestanden'); process.exit(bad ? 1 : 0);
