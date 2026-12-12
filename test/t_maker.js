/* Herstellervorlagen (maker-tpl.js): jede Zahl mit vollständiger Quelle, Plausibilität gegen das Dokument selbst.
   Keine Prüfung gegen die PDFs (die liegen nicht im Repo) – das ist beim Ablesen geschehen; hier wird verhindert, dass später
   unbelegte, vertauschte oder falsch umgerechnete Werte hineinkommen. Aufruf: node test/t_maker.js */
'use strict';
const R = require('path').join(__dirname, '..') + '/';
require(R + 'maker-tpl.js'); const M = globalThis.MAKER_TPL;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } }, fails = [];
const LB = 0.45359237, FT3 = 0.028316846592, GAL = 3.785411784;
ok(M && M.v === 1 && M.hull.length > 200 && M.cyl.length > 40, 'Datei geladen (' + (M && M.hull.length) + ' Hüllen, ' + (M && M.cyl.length) + ' Flaschen)');
ok(Math.abs(M.umrechnung.lb_kg - LB) < 1e-12 && Math.abs(M.umrechnung.ft3_m3 - FT3) < 1e-12 && Math.abs(M.umrechnung.usgal_l - GAL) < 1e-12, 'Umrechnungsfaktoren exakt (lb, cu ft, US-Gallone)');
/* 1 Quellen */
const qOk = q => q && M.docs[q.d] && ['seite', 'tab', 'rev', 'datum'].every(k => typeof q[k] === 'string' && q[k].trim().length > 0) && (/^\d{4}-\d{2}(-\d{2})?$/.test(q.datum) || q.datum === 'ohne Datum');
for (const d in M.docs) { const D = M.docs[d]; ok(D.hersteller && D.dok && D.ausgabe && (/^\d{4}-\d{2}(-\d{2})?$/.test(D.datum) || D.datum === 'ohne Datum'), 'Dokument ' + d + ' vollständig') }
ok(/USA/.test(M.docs.ldus.hersteller) && /nicht Lindstrand UK/.test(M.docs.ldus.hinweis) && M.docs.ldus.behoerde === 'FAA', 'Lindstrand als «Lindstrand USA (FAA)» gekennzeichnet');
const all = [...M.hull, ...M.cyl, ...M.korb, ...M.brenner]; let qbad = all.filter(e => !qOk(e.q));
for (const h of M.hull) { for (const k of h.korb || []) if (!qOk(k.q)) qbad.push(h.id + '/' + k.k); if (h.qV && !qOk(h.qV)) qbad.push(h.id + ' qV'); if (h.qR && !qOk(h.qR)) qbad.push(h.id + ' qR') }
ok(!qbad.length, 'jeder Eintrag (und jeder Korb-Eintrag) hat Dokument, Seite, Tabelle, Revision und Datum' + (qbad.length ? ': ' + qbad.slice(0, 5).map(x => x.id || x).join(', ') : ''));
ok(new Set(all.map(e => e.id)).size === all.length, 'IDs eindeutig');
/* 2 Hüllen: Plausibilität */
const hb = [];
const LMAXDIFF = { 'um-M-60Z/CT-03': 'Supplement 39: Lmax 599 kg, FM04 5.5: MTOM 588 kg – App nimmt das Minimum' };
for (const h of M.hull) {
  const top = h.mtom || Math.max(...(h.korb || []).map(k => k.lmax || 0));
  if (!(h.mtom > 0) && !(h.mtomFehlt && top > 0)) hb.push(h.id + ' ohne MTOM');
  if (h.vol != null) { const r = top / h.vol; if (!(r > 0.22 && r < 0.46)) hb.push(h.id + ' MTOM/m³ ' + r.toFixed(3)) } else if (!h.fehlt && h.volVon == null) hb.push(h.id + ' ohne Volumen und ohne Vermerk');
  if (h.mlm != null && !(h.mlm < h.mtom && h.mlm > 0.3 * h.mtom)) hb.push(h.id + ' MLM');
  if (h.mintom != null && !(h.mintom < h.mtom)) hb.push(h.id + ' MinTOM');
  if (h.rmtom != null && !(h.rmtom <= top)) hb.push(h.id + ' reduzierte MTOM > MTOM');
  for (const k of h.korb || []) { if (k.lmax != null && h.mtom && !(k.lmax <= h.mtom + 3) && !LMAXDIFF[h.id + '/' + k.k]) hb.push(h.id + '/' + k.k + ' Lmax > MTOM'); if (k.pv != null && !(k.pv > 40 && k.pv < 0.5 * top)) hb.push(h.id + '/' + k.k + ' Pv');
    if (k.pvVon != null && !(k.pvVon < k.pvBis)) hb.push(h.id + '/' + k.k + ' Bereich') } }
ok(!hb.length, 'Hüllen plausibel (MTOM je m³ 0,22–0,46 kg, MLM/MinTOM/reduziert < MTOM, Lmax ≤ MTOM)' + (hb.length ? ': ' + hb.slice(0, 8).join(' | ') : ''));
/* Doppelt angegebene Werte (kg und lb, m³ und cu ft) müssen zueinander passen – Ausnahmen nur, wo das Dokument selbst abweicht */
const DOCDIFF = { 'cam-500 rmtomLb': 'Cameron Table 2: 2699 kg / 5921 lb (alle Nachbarzeilen 5951 lb) – so gedruckt, kg übernommen', 'lduk-A210 mtomLb': 'Lindstrand UK Table 1: 1890 kg / 4180 lb – so gedruckt, kg übernommen', 'lduk-S210 mtomLb': 'wie A-210' };
const CYLDIFF = { 'kb-Cameron-CB2990': 'Kubicek 8.4: 13 kg / 26 lb leer, 34 kg / 71 lb voll – so gedruckt, kg übernommen' };
const ub = [];
for (const h of M.hull) { const o = h.orig || {};
  for (const [k, kl] of [['mtom', 'mtomLb'], ['rmtom', 'rmtomLb'], ['mlm', 'mlmLb']]) if (o[kl] != null && h.mk !== 'Lindstrand USA') { const d = Math.min(Math.abs(o[kl] * LB - h[k]), o.lbFaktor ? Math.abs(o[kl] / o.lbFaktor - h[k]) : Infinity); /* Lindstrand UK rechnet teils mit 2,2 lb/kg, teils exakt */ if (d > Math.max(1.5, 0.0015 * h[k]) && !DOCDIFF[h.id + ' ' + kl]) ub.push(h.id + ' ' + k + ' ' + h[k] + ' kg vs ' + o[kl] + ' lb') }
  if (o.ft3 != null && h.vol != null) { const d = Math.abs(o.ft3 * FT3 - h.vol) / h.vol; if (d > 0.012) ub.push(h.id + ' Volumen ' + h.vol + ' m³ vs ' + o.ft3 + ' cu ft') }
  if (h.mk === 'Lindstrand USA') { if (Math.abs(h.mtom - Math.round(o.mtomLb * LB * 10) / 10) > 0.01) ub.push(h.id + ' lb→kg'); if (h.vol != null && h.vol !== Math.round(o.ft3 * FT3)) ub.push(h.id + ' cu ft→m³') } }
ok(!ub.length, 'kg/lb und m³/cu ft passen zueinander (dokumentierte Ausnahmen: ' + Object.keys(DOCDIFF).length + ')' + (ub.length ? ': ' + ub.slice(0, 8).join(' | ') : ''));
/* Monoton steigende MTOM über das Volumen je Baureihe (gleiche Buchstaben-Familie) */
const fam = h => h.mk === 'Cameron' ? (/^\d+$/.test(h.typ) ? 'cam' : null) : h.mk === 'Ultramagic' ? 'um-' + h.typ[0] : h.mk === 'Kubicek' ? 'kb-' + (h.typ.replace(/^BB\d+|^ORIGO \d+/, '') || '-') : h.mk === 'Schroeder' ? 'sch' : h.mk === 'Lindstrand UK' ? 'lduk-' + h.typ[0] : 'ld-' + h.typ.replace(/^\d+/, '');
const F = {}; for (const h of M.hull) { const f = fam(h), v = h.vol != null ? h.vol : h.volVon; if (f && v != null && h.mtom) (F[f] = F[f] || []).push([v, h.mtom, h.id]) }
const mb = []; for (const f in F) { const L = F[f].sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (let i = 1; i < L.length; i++) if (L[i][1] < L[i - 1][1]) mb.push(L[i - 1][2] + ' ' + L[i - 1][1] + ' > ' + L[i][2] + ' ' + L[i][1]) }
ok(!mb.length, 'MTOM steigt je Baureihe mit dem Volumen (' + Object.keys(F).length + ' Baureihen)' + (mb.length ? ': ' + mb.join(' | ') : ''));
/* Schroeder: lückenlose, überschneidungsfreie Bereiche */
const S = M.hull.filter(h => h.mk === 'Schroeder').sort((a, b) => a.volVon - b.volVon);
ok(S.every((h, i) => !i || h.volVon > S[i - 1].volBis) && S.every(h => h.mlm < h.mtom), 'Schroeder: Volumenbereiche ohne Überschneidung');
/* 3 Flaschen */
const cb = [];
for (const c of M.cyl) { const o = c.orig || {};
  if (c.empty != null && c.full != null && !(c.full > c.empty)) cb.push(c.id + ' voll ≤ leer');
  if (c.fuel != null && Math.abs(c.empty + c.fuel - c.full) > 0.051) cb.push(c.id + ' voll ≠ leer + Füllung');
  if (o.emptyLb != null && !CYLDIFF[c.id] && Math.abs(o.lbFaktor ? o.emptyLb / o.lbFaktor - c.empty : o.emptyLb * LB - c.empty) > 1) cb.push(c.id + ' leer kg/lb');
  if (o.fullLb != null && !CYLDIFF[c.id] && Math.abs(o.lbFaktor ? o.fullLb / o.lbFaktor - c.full : o.fullLb * LB - c.full) > 1.2) cb.push(c.id + ' voll kg/lb');
  if (o.gal80 != null && (c.empty != null || c.full != null || Math.abs(c.lFill80 - Math.round(o.gal80 * GAL * 10) / 10) > 0.01)) cb.push(c.id + ' Gallonen: nur Liter, keine erfundene Masse');
  if (c.lUse != null && !(c.lUse < c.lTotal)) cb.push(c.id + ' Liter') }
ok(!cb.length, 'Flaschen plausibel (voll = leer + Füllung, kg/lb, Gallonen nur als Liter)' + (cb.length ? ': ' + cb.join(' | ') : ''));
ok(M.cyl.filter(c => c.mk === 'Lindstrand USA').every(c => c.empty == null && c.full == null && c.lFill80 > 30), 'Lindstrand USA: nur Füllvolumen in Litern, keine Massen');
/* Tekno-Körbe und Ergänzungen */
const KB = id => M.korb.find(k => k.id === id);
ok(KB('um39-CT-02').leer === 49 && KB('um39-CT-02').maxLoad === 581 && KB('um39-CT-03').leer === 38 && KB('um39-CT-03').maxLoad === 450 && KB('um39-CT-01').maxLoad === 401, 'Tekno: Korbmasse und Max Load (39.6.3, 39.D)');
ok(['um39-CT-01', 'um39-CT-02', 'um39-CT-03'].every(id => KB(id).occ.every(r => r.length === 3 && r[2] >= 1 && r[2] <= 4)) && KB('um39-CT-02').occ[2][2] === 4 && !KB('um39-CT-01').brennerOk.includes('MK-32 Double'), 'Tekno: Insassentabelle und Doppelbrenner nur CT-02/CT-03');
/* 4 Stichproben, die gegen das PDF-Bild geprüft wurden */
const H = id => M.hull.find(h => h.id === id), K = (id, k) => (H(id).korb || []).find(x => x.k === k);
ok(H('um-M-120').mtom === 1173 && H('um-M-120').vol === 3400 && H('um-M-120').mintom === 544 && K('um-M-120', 'C-7').pv === 287, 'Stichprobe Ultramagic M-120 (S. 5.2/5.8)');
ok(K('um-S-130', 'C-1').lmax === 1280 && K('um-N-415', 'C-14').pv === 1002 && H('um-V-56').vol === 1650 && H('um-M-56Z').mintom === 297, 'Stichprobe Ultramagic S-130/N-415/V-56/M-56Z');
ok(H('cam-120').mtom === 1088 && H('cam-120').mlm === 544 && H('cam-450-450S').mtom === 4082 && H('cam-25').mlm === undefined, 'Stichprobe Cameron Table 2');
ok(H('kb-BB60Z').vol === 5950 && H('kb-BB22Z').mtom === 730 && H('kb-BB184P').mlm === 2500, 'Stichprobe Kubicek 2.9/8.1');
ok(H('sch-2400-2599').mtom === 755 && H('sch-2400-2599').mlm === 340 && H('sch-8500-8500').mtom === 2205, 'Stichprobe Schroeder Datenmatrix');
ok(H('ldus-90B').orig.mtomLb === 1989 && H('ldus-330A').vol === undefined && /317,000/.test(H('ldus-330A').fehlt), 'Lindstrand USA 90B wie gedruckt, 330A-Volumen weggelassen');
const H2 = id => M.hull.find(h => h.id === id), K2 = (id, k) => H2(id).korb.find(x => x.k === k);
ok(K2('um-M-120', 'CT-02').lmax === 794 && K2('um-M-120', 'CT-03').lmax === 619 && K2('um-M-130', 'CT-02').lmax === 807 && K2('um-M-130', 'CT-03').lmax === 632 && !K2('um-M-120', 'CT-01'), 'Stichprobe Supplement 39: M-120/M-130 mit CT-02/CT-03, CT-01 nicht zulässig');
ok(K2('um-B-70', 'CT-03').lmax === 550 && K2('um-B-70', 'CT-02').lmax === 600 && K2('um-B-70', 'CT-01').lmax === 498 && K2('um-B-55', 'CT-03').lmax === 500 && K2('um-B-55', 'CT-01').lmax === 491 && H2('um-B-70').rmtom === 575 && H2('um-B-70').huelle === 50, 'Stichprobe Supplement 46: B-70/B-55');
ok(H2('um-S-50').rmtom === 483 && H2('um-S-70').huelle === 60 && H2('um-M-130').brennerOk.indexOf('BMK-008 Single') < 0 && H2('um-M-120').brennerOk.includes('BMK-008 Single'), 'Supplement 38 und Brenner-Kompatibilität 5.4 (BMK-008 Single nur M-120)');
/* Lindstrand UK */
ok(M.hull.filter(h => h.mk === 'Lindstrand UK').length === 34 && /nicht Lindstrand USA/.test(M.docs.lduk.hinweis) && H2('lduk-A90').mtom === 900 && H2('lduk-A90').vol === 2550 && H2('lduk-A90').rmtom === 499 && H2('lduk-A90').mlm === 378 && H2('lduk-C600').mtom === 5100, 'Lindstrand UK getrennt von USA; Stichprobe A-90 (900 kg, 2550 m³, reduziert 499, MLM 378 empfohlen), C-600');
ok(M.korb.filter(k => k.mk === 'Lindstrand UK').length === 42 && M.korb.find(k => k.id === 'lduk-korb-11').leer === 101 && M.brenner.find(b => b.id === 'lduk-br-8').leer === 23 && M.korb.filter(k => k.mk === 'Lindstrand UK').every(k => k.indikativ), 'Lindstrand UK: 42 Körbe, Brenner, als indikativ markiert (Korb 11: 101 kg, Series 2 Double: 23 kg)');
/* Gasballon NL-STU */
const G = M.gas, FC = (() => { const t = require('fs').readFileSync(R + 'farcore.js', 'utf8'), g = n => new Function('return ' + t.match(new RegExp(n + '=(\\{[^}]*\\})'))[1])(); return { MAXM: g('MAXM'), TOT: g('TOT'), MINB: g('MINB') } })();
ok(G.hull.length === 6 && G.hull.every(h => Math.abs(h.mtomH2 / h.volBis - 1.16) < (h.volBis === 640 ? 0.011 : 0.005) /* 640 m³: 749 kg gedruckt (1,170 kg/m³) */ && Math.abs(h.mtomIsa / h.volBis - 1.14) < 0.005 && h.minBallastKg === h.minBallastSack * 15), 'NL-STU: Höchstabflugmasse H2 = 1,16 kg/m³ (Kennblatt), ISA = 1,14 kg/m³, Mindestballast = Sandsäcke × 15 kg');
ok(G.matrix.filter(m => !m.fussnote).every(m => m.gesamt + m.minBallast + m.zuladung === G.hull.find(h => h.volBis === m.vol).mtomIsa), '5.3.3: Gesamtgewicht + Mindestballast + Zuladung = Max. Abflugmasse nach ISA (ohne Fussnoten-Zeilen)');
ok(G.korb.find(k => k.typ === 'Korb I').kombi.join() === '280' && G.korb.find(k => k.typ === 'Korb V').kombi.join() === '510,640,840,1000' && G.korb.find(k => k.typ === 'Race Competition Basket').kombi.length === 6 && G.korb.find(k => k.typ === 'Korb VI').personen === 6, '2.5/2.7.2 (am Bild gelesen): Kombinationen und Insassen');
ok(G.hull.every(h => FC.MAXM[h.volBis] === h.mtomIsa && FC.MINB[h.volBis] === h.minBallastKg), 'farcore.js MAXM = ISA-Spalte 5.3.3, MINB = Mindestballast 2.6');
ok([280, 380, 510, 640, 840].every(v => FC.TOT[v] === G.matrix.find(m => m.vol === v && m.korb !== 'Race Competition Basket').gesamt) && FC.TOT[1000] === 140 && G.matrix.find(m => m.vol === 1000 && m.korb === 'Race Competition Basket').gesamt === 140, 'farcore.js TOT = Gesamtgewicht Standardkorb 5.3.3; bei 1000 m³ = Race Competition Basket (140 kg), nicht Korb VI (208 kg)');
ok(G.grenzen.wind.startKt === 15 && G.grenzen.steigen.maxMs === 10 && G.grenzen.hoehe.ohneO2Ft === 10000 && G.grenzen.fuellgas.zugelassen.length === 3 && ['wind', 'fuellgas', 'besatzung', 'steigen', 'hoehe', 'nacht'].every(k => qOk(G.grenzen[k].q)), 'NL-STU Grenzen (Wind, Füllgas, Steigen, Höhe) mit Quelle');
ok([...G.hull, ...G.korb, ...G.matrix].every(e => qOk(e.q)), 'NL-STU: jeder Wert mit Quelle');
{ globalThis.window = globalThis; try { require(R + 'core.js'); require(R + 'farcore.js') } catch (e) {} const FAR = globalThis.FAR;
  ok(FAR && FAR.minBallast({ volume: 1000 }) === 75 && FAR.minBallast({ volume: 640 }) === 60 && FAR.minBallast({ volume: 280 }) === 30 && FAR.GAS0.reserveKg === 25, 'Mindestballast-Prüfung: 1000 m³ → 75 kg (Standard-Landereserve 25 kg bleibt, Warnung im Gas-Reiter)') }
console.log(bad ? bad + ' von ' + n + ' Herstellervorlagen-Tests fehlgeschlagen' : 'alle ' + n + ' Herstellervorlagen-Tests bestanden'); process.exit(bad ? 1 : 0);
