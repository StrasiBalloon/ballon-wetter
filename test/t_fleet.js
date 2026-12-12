/* Teamvorlage Blaser (fleet-tpl.js) = Handbuchwerte (maker-tpl.js): Lmax der Korb-Kombination, Korbmasse, Korb-Zuladung, Insassen.
   Und die Grenzprüfung (tplChecks/occMax aus app.js, hier nachgebildet geladen). Aufruf: node test/t_fleet.js */
'use strict';
const R = require('path').join(__dirname, '..') + '/', fs = require('fs');
require(R + 'maker-tpl.js'); require(R + 'fleet-tpl.js');
const M = globalThis.MAKER_TPL, F = globalThis.FLEET_TPL_BLASER, ALT = globalThis.FLEET_TPL_BLASER_ALT;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const B = id => F.find(b => b.id === id), H = id => M.hull.find(h => h.id === id), KB = k => M.korb.find(x => x.id === 'um39-' + k);
const expect = { 'B-55': ['CT-03', 500, 15], 'B-70': ['CT-03', 550, 15], 'M-120': ['CT-02', 794, 24], 'M-130': ['CT-02', 807, 24] };
for (const id in expect) { const b = B(id), [k, lim, burn] = expect[id], h = H(b.tpl.id), kh = h.korb.find(x => x.k === k), kb = KB(k);
  ok(b.korb === k && b.mtow === lim && b.tpl.lim === lim && kh && kh.lmax === lim, id + ': Korb ' + k + ', Grenze ' + lim + ' kg = Lmax laut Handbuch (' + kh.q.d + ' ' + kh.q.tab.split(' ')[0] + ')');
  ok(b.bask === kb.leer && b.tpl.korb.leer === kb.leer && b.tpl.korb.maxLoad === kb.maxLoad && JSON.stringify(b.tpl.korb.occ) === JSON.stringify(kb.occ), id + ': Korbmasse ' + b.bask + ' kg, Zuladung ' + kb.maxLoad + ' kg, Insassentabelle = Supplement 39');
  ok(b.burn === burn && /Angabe Blaser/.test(b.hinw.burn) && /Supplement (39|46)/.test(b.tpl.src), id + ': Brenner ' + burn + ' kg als «Angabe Blaser», Quelle sichtbar');
  if (h.vol) ok(b.vol === h.vol, id + ': Volumen ' + b.vol + ' m³ = Handbuch') }
ok(B('M-120').lbl === 'M-120+' && B('M-120').chk === 1 && B('M-120').vol === 3400 && /noch zu bestätigen/.test(B('M-120').hinw.typ), 'M-120 als «M-120+» gekennzeichnet, Volumen vorsichtig 3400 m³, bitte prüfen');
ok(B('M-130').burnOk.join() === '24' && H('um-M-130').brennerOk.indexOf('BMK-008 Single') < 0 && B('M-120').burnOk.includes(15) && H('um-M-120').brennerOk.includes('BMK-008 Single'), 'BMK-008 einfach: an M-120 zulässig, an M-130 nicht (FM04 5.4)');
ok(/Handbuch: typisch 43 kg/.test(B('B-55').hinw.env) && B('B-55').env === 45 && /typisch 50 kg/.test(B('B-70').hinw.env) && B('B-70').env === 60, 'Hüllengewichte Angabe Blaser, Handbuchwert nur als Hinweis');
ok(B('M-145').mtow === 1436 && B('M-145').chk === 1 && !B('M-145').tpl, 'M-145 unverändert, bitte prüfen');
ok(ALT['M-120'].mtow === 1365 && ALT['B-70'].mtow === 686, 'alte Werte für die Migration hinterlegt');
/* Grenzprüfung: Funktionen aus app.js herauslösen */
const src = fs.readFileSync(R + 'app.js', 'utf8'), cut = name => { const i = src.indexOf('function ' + name + '('); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && !--d) break } return src.slice(i, j + 1) };
const { occMax, tplChecks } = new Function(cut('occMax') + cut('tplChecks') + ';return{occMax,tplChecks}')();
const CT2 = B('M-120').tpl.korb.occ, CT3 = B('B-70').tpl.korb.occ;
ok(occMax(CT2, 4).ins === 2 && occMax(CT2, 4).any === 4 && occMax(CT2, 3).ins === 3 && occMax(CT2, 5).ins === 0 && occMax(CT2, 5).any === 4 && occMax(CT2, 6).any === 3, '39.D CT-02: 4 Flaschen innen → 2 Personen (alle 4 aussen → 4), 3 innen → 3, 6 Flaschen höchstens 3');
ok(occMax(CT3, 2).ins === 2 && occMax(CT3, 4).any === 3 && occMax(CT3, 4).ins === 1, '39.D CT-03: 2 Flaschen → 2 Personen, 4 aussen → 3, 4 innen → 1');
const m120 = Object.assign({}, B('M-120')), W = (b, tot, cyl, occ, burn) => tplChecks(b, tot, cyl, occ, burn).map(x => x.k).join();
ok(W(m120, 749, 4, 2) === '' && W(m120, 750, 4, 2) === 'korb', 'M-120/CT-02 (Hülle 95, Korb 49, Brenner 24 kg): ab 750 kg Hinweis Korb-Zuladung 581 kg; Grenze bleibt Lmax 794');
ok(W(Object.assign({}, m120, { env: 250 }), 800, 4, 2) === 'over' && !tplChecks(Object.assign({}, m120, { env: 250 }), 800, 4, 2)[0].hint, 'schwere Hülle: 800 kg über Lmax 794');
ok(W(m120, 700, 6, 4) === 'occ' && W(m120, 700, 4, 3) === 'occAussen' && tplChecks(m120, 700, 6, 4).every(x => x.hint), 'Insassen gegen 39.D als Hinweis: 6 Flaschen + 4 Personen; 4 Flaschen + 3 Personen nur mit Aussenflaschen');
ok(W(Object.assign({}, m120, { env: 95, bask: 49, burn: 24 }), 780, 4, 2) === 'korb' && tplChecks(m120, 780, 4, 2).every(x => x.hint), 'Korb-Zuladung: 780 − 168 = 612 kg über 581 kg (CT-02) – nur Hinweis (Entscheid David 12.12.2026)');
ok(W(B('M-130'), 700, 4, 2, 15) === 'burn' && W(B('M-120'), 700, 4, 2, 15) === '', 'BMK-008 einfach an M-130 → Warnung, an M-120 nicht');
console.log(bad ? bad + ' von ' + n + ' Teamvorlagen-Tests fehlgeschlagen' : 'alle ' + n + ' Teamvorlagen-Tests bestanden'); process.exit(bad ? 1 : 0);
