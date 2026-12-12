/* Herstellervorlage im Ballon-Editor (Mein Profil) und Warnung in der Tragkraft.
   Vorlage wählen → Volumen und Höchstmasse gefüllt, Quelle sichtbar, Leermasse nur als Richtwert, alles überschreibbar;
   Tragkraft warnt über der Höchstmasse (bzw. Lmax der Korb-Kombination) und unter der Mindestlandemasse – nur wo belegt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_maker_ui.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8814, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch(); const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|open-meteo|\/api\/get/, r => r.abort());
await ctx.addInitScript(() => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}') } });
const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(4000);
const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('bw2set') || '{}'));
await p.goto(H + '/profil.html#ballone'); await p.waitForTimeout(1200); await p.click('[data-pbadd="hot"]');
const opts = await p.$$eval('#pb-tplsel option', o => o.map(x => x.textContent));
ok(opts.includes('Ultramagic') && opts.includes('Cameron') && opts.includes('Kubicek') && opts.includes('Schroeder') && opts.includes('Lindstrand USA (FAA)') && !opts.some(x => /Blaser/.test(x)), 'Vorlagen: fünf Hersteller, Blaser nur für das Team');
await p.selectOption('#pb-tplsel', 'mk:Ultramagic'); await p.selectOption('#pb-typ', 'um-M-120');
let v = await p.evaluate(() => { const $v = q => document.querySelector(q).value; return { vol: $v('#pb-vol'), mt: $v('#pb-mtow'), n: $v('#pb-n'), src: document.querySelector('#pb-src').textContent, korb: !document.querySelector('#pb-korbl').hidden } });
ok(v.vol === '3400' && v.mt === '1173' && v.n === 'M-120' && v.korb && /Ultramagic S\.A\..*Rev\. 29, 2025-02-28, S\. 5\.8/.test(v.src) && /Flughandbuch und Wägebericht/.test(v.src) && /Mindest-Abflugmasse: 544/.test(v.src), 'Ultramagic M-120: 3400 m³ und 1173 kg gefüllt, Quelle (Rev. 29, S. 5.8), Mindest-Abflugmasse, Hinweis sichtbar');
await p.selectOption('#pb-korb', 'C-7'); v = await p.evaluate(() => document.querySelector('#pb-src').textContent);
ok(/Leermasse laut Handbuch \(Richtwert, ohne Flaschen\): 287\skg \(Korb C-7\)/.test(v) && /Wägebericht/.test(v) && (await p.inputValue('#pb-env')) === '', 'Korb C-7: Leermasse 287 kg nur als Richtwert angezeigt, nicht in die Felder geschrieben');
await p.fill('#pb-mtow', '1300'); ok(/Höher als die Höchstmasse laut Hersteller \(1.?173\skg\)/.test(await p.textContent('#pb-limw')), 'eigene Höchstmasse über der Herstellerangabe: Warnung am Feld');
await p.fill('#pb-mtow', '1173'); ok((await p.textContent('#pb-limw')) === '', 'zurück auf 1173 kg: keine Warnung');
/* Korb mit tieferer Lmax: S-130 mit C-1 → 1280 kg */
await p.selectOption('#pb-typ', 'um-S-130'); await p.selectOption('#pb-korb', 'C-1'); ok((await p.inputValue('#pb-mtow')) === '1280' && /Korb C-1: .*5\.2/.test(await p.textContent('#pb-src')), 'S-130 mit Korb C-1: tiefere Lmax 1280 kg aus Tab. 5.2 übernommen');
await p.selectOption('#pb-typ', 'um-M-120'); await p.selectOption('#pb-korb', 'C-7');
await p.fill('#pb-n', 'HB-UM'); await p.fill('#pb-env', '95'); await p.fill('#pb-bask', '120'); await p.fill('#pb-burn', '24'); await p.click('#pb-ok'); await p.waitForTimeout(300);
let s = await S(); const b = (s.hot.custom || []).find(x => x.id === 'HB-UM');
ok(b && b.vol === 3400 && b.mtow === 1173 && b.env === 95 && b.tpl && b.tpl.id === 'um-M-120' && b.tpl.mtom === 1173 && b.tpl.mintom === 544 && /S\. 5\.8/.test(b.tpl.src), 'gespeichert: eigene Werte plus Vorlage (MTOM, MinTOM, Quelle)');
/* Schroeder: Volumen als Bereich, nicht gefüllt */
await p.click('[data-pbadd="hot"]'); await p.selectOption('#pb-tplsel', 'mk:Schroeder'); await p.selectOption('#pb-typ', 'sch-2400-2599');
ok((await p.inputValue('#pb-vol')) === '' && (await p.inputValue('#pb-mtow')) === '755' && /Datenmatrix 2.?400\sm³ – 2.?599\sm³/.test(await p.textContent('#pb-src')) && /Mindestlandemasse: 340/.test(await p.textContent('#pb-src')), 'Schroeder 2400–2599 m³: Höchstmasse 755 kg, Volumen bleibt leer (Bereich), Mindestlandemasse 340 kg');
await p.selectOption('#pb-tplsel', ''); ok(await p.evaluate(() => document.querySelector('#pb-src').hidden), '«eigene Werte»: Quelle ausgeblendet'); await p.click('#pb-x');
/* Tragkraft: Warnungen */
await p.waitForTimeout(3500); await p.goto(H + '/'); await p.waitForTimeout(5000);
const W = await p.evaluate(() => { const B = window.BW, base = Object.assign({}, B.SET.lift, { ball: 'HB-UM', mix: { VA70: 4 }, prof: null, hLow: 500, tLow: 10, hHigh: 2000, tHigh: 0, qnh: 1013, tenv: 100, hmax: 2000, dur: 1 });
  const r = (pilot, pax) => B.liftCalc(Object.assign({}, base, { pilot, pax })); const a = r(80, '90 90 90 90 90 90 90'), c = r(80, ''), d = r(80, '90');
  return { over: a.tplW, tot: Math.round(a.total), under: c.tplW, totU: Math.round(c.total), mid: d.tplW } });
ok(W.over.length === 1 && W.over[0].k === 'over' && W.over[0].kg === 1173 && W.tot > 1173, 'Tragkraft: Startgewicht ' + W.tot + ' kg über 1173 kg → Warnung «über der Höchstmasse laut Hersteller»');
ok(W.under.length === 1 && W.under[0].k === 'mintom' && W.under[0].kg === 544 && W.totU < 544, 'Tragkraft: Startgewicht ' + W.totU + ' kg unter 544 kg → Warnung «Mindest-Abflugmasse»');
ok(W.mid.length === 0, 'dazwischen: keine Warnung');
/* sichtbar im Reiter */
await p.evaluate(() => { const B = window.BW; B.SET.lift.ball = 'HB-UM'; B.SET.lift.pax = '100 100 100 100 100 100 100 100 100'; const b = document.querySelector('#tabs button[data-tab="lift"]'); if (b) b.click() }); await p.waitForTimeout(1200);
const hero = await p.evaluate(() => { const h = document.querySelector('#t-lift .hero'), w = document.querySelector('#t-lift .tplw'); return (h ? h.className : '') + ' | ' + (w ? w.textContent : '') });
ok(/l2/.test(hero) && /Über der Höchstmasse laut Handbuch \(1173 kg\)/.test(hero) && /Rev\. 29/.test(hero), 'Reiter Tragkraft: rote Ampel mit Hersteller-Warnung und Quelle');
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Vorlagen-Editor-Tests fehlgeschlagen' : 'alle ' + n + ' Vorlagen-Editor-Tests bestanden'); process.exit(bad ? 1 : 0);
