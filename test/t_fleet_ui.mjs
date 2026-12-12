/* Teamvorlage im Browser: Ampel rot über der Grenze der Korb-Kombination (mit Grund und Quelle), Migration alter Kopien
   (Hinweis beim Öffnen, «übernehmen», bis dahin rechnet die Ampel mit dem tieferen Wert). Aufruf: NODE_PATH=$(npm root -g) node test/t_fleet_ui.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8816, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch();
const OLD = { hot: { custom: [{ id: 'M-120 Kopie', vol: 3400, mtow: 1365, bask: 40, burn: 24, env: 95, misc: 10, cyl: { VA70: 4 } }], fleet: { 'B-70': { mtow: 686 } }, ball: 'M-120 Kopie' }, lift: { ball: 'M-120 Kopie', pax: '80,80' } };
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|open-meteo|\/api\/get/, r => r.abort());
await ctx.addInitScript(o => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bw2set', JSON.stringify(o)) } }, OLD);
const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await p.goto(H + '/__login?u=fremd'); await p.waitForTimeout(6500);
/* Teamvorlage: Grenzen */
const T = await p.evaluate(() => { const B = window.BW, b = id => B.ballOf(id); return ['B-55', 'B-70', 'M-120', 'M-130'].map(id => [id, b(id).mtow, b(id).korb, b(id).bask, b(id).tpl && b(id).tpl.lim]) });
ok(JSON.stringify(T) === JSON.stringify([['B-55', 500, 'CT-03', 38, 500], ['B-70', 686, 'CT-03', 38, 550], ['M-120', 794, 'CT-02', 49, 794], ['M-130', 807, 'CT-02', 49, 807]]), 'Teamvorlage im Browser: Lmax/Korb wie Handbuch (B-70 mit alter eigener Änderung 686 kg, Grenze 550)');
/* Migration: Hinweis beim Öffnen */
const hint = await p.evaluate(() => { const d = document.getElementById('leg-hint'); return d ? d.textContent : '' });
ok(/M-120 Kopie 794 kg \(gespeichert 1365\)/.test(hint) && /B-70 550 kg \(gespeichert 686\)/.test(hint), 'beim Öffnen: Hinweis «Höchstmasse laut Handbuch … übernehmen» für die Kopie und die geänderte Vorlage');
const W1 = await p.evaluate(() => { const B = window.BW, r = B.liftCalc(Object.assign({}, B.SET.lift, { ball: 'M-120 Kopie', pax: '100,100,100,100', mix: { VA70: 4 } })); return { tot: Math.round(r.total), w: r.tplW.map(x => x.k), mtowOk: r.mtowOk, leg: r.b.legacy && r.b.legacy.neu } });
ok(W1.leg === 794 && W1.mtowOk && W1.w.includes('over') === (W1.tot > 794) && W1.w.includes('korb'), 'bis zur Bestätigung rechnet die Ampel mit der tieferen Grenze (' + W1.tot + ' kg: ' + W1.w.join(', ') + '), gespeicherte 1365 kg unverändert');
/* Tragkraft-Reiter */
await p.evaluate(() => { const B = window.BW; B.SET.lift.pax = '100,100,100,100'; const t = document.querySelector('#tabs button[data-tab="lift"]'); if (t) t.click() }); await p.waitForTimeout(1200);
const view = await p.evaluate(() => ({ hero: (document.querySelector('#t-lift .hero') || {}).className || '', leg: (document.getElementById('leg-box') || {}).textContent || '', w: [...document.querySelectorAll('#t-lift .tplw div')].map(d => d.textContent), y: [...document.querySelectorAll('#t-lift .tplh div')].map(d => d.textContent) }));
ok(/l2/.test(view.hero) && /794 kg übernehmen/.test(view.leg) && /Supplement 39/.test(view.leg), 'Reiter Tragkraft: rote Ampel, Hinweis mit Quelle und Knopf «794 kg übernehmen»');
ok(view.w.some(t => /^Über der Höchstmasse laut Handbuch \(794 kg\)/.test(t)) && view.y.some(t => /^Zuladung Korb CT-02 laut Handbuch 581 kg – aktuell \d+ kg/.test(t)) && !view.w.some(t => /Zuladung|Personen/.test(t)) && [...view.w, ...view.y].every(t => /Supplement|Handbuch|FM04/.test(t)), 'rot nur die Höchstmasse; Korb-Zuladung und Insassen als gelbe Hinweise, je mit Quelle');
const yOnly = await p.evaluate(() => { const B = window.BW, r = B.liftCalc(Object.assign({}, B.SET.lift, { ball: 'M-120', pax: '90,90', mix: { VA70: 4, WK: 3 } })); return { tot: Math.round(r.total), w: r.tplW.map(x => x.k + (x.hint ? '*' : '')) } });
ok(yOnly.tot > 749 && yOnly.tot <= 794 && yOnly.w.includes('korb*') && yOnly.w.every(x => x.endsWith('*')), 'Teamvorlage M-120: ' + yOnly.tot + ' kg – nur Hinweis Korb-Zuladung, keine rote Grenze (Entscheid David)');
await p.click('[data-legok="M-120 Kopie"]'); await p.waitForTimeout(400);
const after = await p.evaluate(() => { const S = JSON.parse(localStorage.getItem('bw2set')), c = S.hot.custom[0]; return { mtow: c.mtow, tpl: !!c.tpl, korb: c.korb, box: !!document.getElementById('leg-box'), hint: (document.getElementById('leg-hint') || {}).textContent || '' } });
ok(after.mtow === 794 && after.tpl && after.korb === 'CT-02' && !after.box && /B-70/.test(after.hint) && !/Kopie/.test(after.hint), '«übernehmen»: Kopie auf 794 kg mit Korb CT-02, Hinweis nur noch für B-70');
await p.evaluate(() => { const B = window.BW; B.SET.lift.ball = B.SET.hot.ball = 'B-70'; B.SET.lift.mix = null; B.saveSet(); const t = document.querySelector('#tabs button[data-tab="lift"]'); if (t) t.click() }); await p.waitForTimeout(800);
await p.click('[data-legok="B-70"]'); await p.waitForTimeout(400);
const b70 = await p.evaluate(() => ({ m: window.BW.ballOf('B-70').mtow, leg: !!window.BW.ballOf('B-70').legacy, hint: !!document.getElementById('leg-hint') }));
ok(b70.m === 550 && !b70.leg && !b70.hint, 'B-70: eigene Änderung der Höchstmasse entfernt → 550 kg, kein Hinweis mehr');
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Teamvorlagen-Browsertests fehlgeschlagen' : 'alle ' + n + ' Teamvorlagen-Browsertests bestanden'); process.exit(bad ? 1 : 0);
