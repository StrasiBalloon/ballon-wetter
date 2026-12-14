/* Standardfahrt lernen (stdfahrt.js) mit erfundenen Spuren: 45-min-Spur (20 min tief auf 40 m über Grund) → plausible Kennwerte; tiefe Phase endet fest bei 50 m über Grund; 20 min, 150 min und Spur mit Lücke werden ignoriert;
   Vorschlag erst ab 3 Fahrten; nie stilles Überschreiben; «behalten» lässt die Werte gleich; «übernehmen» setzt nur die abweichenden Werte; höchstens 20 Fahrten.
   Aufruf: node test/t_stdfahrt.js */
global.window = global; const store = {}; global.localStorage = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v) } };
require('../stdfahrt.js'); const S = window.BWSTD; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const G = 500;/* Gelände flach 500 m */
function track(o) { o = Object.assign({ low: 20, lowAgl: 40, top: 2700, climb: 4, hold: 8, sink: 5, dt: 5, gapAt: null, extra: 0 }, o); const P = []; let t = Date.UTC(2026, 11, 10, 8), z = G; const add = (zz) => { P.push({ t, lat: 46.9, lon: 7.5, alt: zz + Math.sin(P.length) * 3 }); t += o.dt * 1000 };
  while (z < G + o.lowAgl) { z = Math.min(G + o.lowAgl, z + 1.5 * o.dt); add(z) }
  for (let s = 0; s < o.low * 60; s += o.dt) add(G + o.lowAgl);
  while (z < o.top) { z = Math.min(o.top, z + o.climb * o.dt); add(z) }
  for (let s = 0; s < o.hold * 60; s += o.dt) add(o.top);
  for (let s = 0; s < o.extra * 60; s += o.dt) add(o.top - 600);
  while (z > G) { z = Math.max(G, z - o.sink * o.dt); add(z) }
  for (let s = 0; s < 30; s += o.dt) add(G);
  if (o.gapAt != null) { const i = Math.floor(P.length * o.gapAt); for (let k = i; k < P.length; k++)P[k].t += 300000 }
  return P }
const gnd = () => G;
const a = S.estimate(track({}), gnd), D = a.d;
console.log('   45-min-Spur:', JSON.stringify(a));
ok(a.ok && D >= 40 && D <= 50, '45-min-Spur gültig (' + D + ' min)');
ok(Math.abs(a.lowMin - 20) <= 2, 'tief fahren ≈ 20 min (' + a.lowMin + ')');
ok(Math.abs(a.lowAgl - 40) <= 10, 'Höhe tief ≈ 40 m über Grund (' + a.lowAgl + ')');
/* feste Grenze 50 m über Grund (Auftrag David 14.12.2026): wer «tief» auf 120 m fährt, hat keine tiefe Phase mehr – sie endet beim Durchsteigen von 50 m */
{ const b = S.estimate(track({ lowAgl: 120 }), gnd); ok(b.ok && b.lowMin <= 1 && b.lowAgl >= 30 && b.lowAgl <= 50, 'tief auf 120 m: tiefe Phase endet bei 50 m über Grund (' + b.lowMin + ' min, ' + b.lowAgl + ' m)') }
{ const b = S.estimate(track({ lowAgl: 50 }), gnd); ok(b.ok && Math.abs(b.lowMin - 20) <= 2, 'tief genau auf 50 m: zählt noch zur tiefen Phase (' + b.lowMin + ' min)') }
ok(Math.abs(a.top - 2700) <= 100, 'Reisehöhe ≈ 2700 m (' + a.top + ')');
ok(Math.abs(a.holdMin - 8) <= 3, 'oben bleiben ≈ 8 min (' + a.holdMin + ')');
ok(Math.abs(a.climb - 4) <= 0.6 && Math.abs(a.sink - 5) <= 0.6, 'Steigen ≈ 4, Sinken ≈ 5 m/s (' + a.climb + ' / ' + a.sink + ')');
const s20 = S.estimate(track({ low: 5, hold: 2, top: 1500 }), gnd); ok(!s20.ok && /30–120/.test(s20.why), '20-min-Spur ignoriert (' + s20.why + ')');
const s150 = S.estimate(track({ low: 60, hold: 30, extra: 45 }), gnd); ok(!s150.ok && /30–120/.test(s150.why), '150-min-Spur ignoriert (' + s150.why + ')');
const sg = S.estimate(track({ gapAt: 0.5 }), gnd); ok(!sg.ok && /Lücke/.test(sg.why), 'Spur mit Lücke ignoriert (' + sg.why + ')');
const sj = track({}); sj[200].alt += 900; const sjr = S.estimate(sj, gnd); ok(!sjr.ok, 'unplausibler Höhensprung ignoriert (' + sjr.why + ')');
/* Lernen: Vorschlag ab 3, nie still überschreiben */
store.bw2set = JSON.stringify({ std: { lowMin: 22, lowAgl: 40, top: 2750, holdMin: 8, climb: 4.5, sink: 5.5 }, stdMode: 'learn' });
const before = JSON.parse(store.bw2set).std;
const mk = top => ({ pts: track({ top }) });
let r = S.learn([mk(2400), { pts: track({ low: 5, hold: 2, top: 1500 }) }], gnd); ok(r.added === 1, 'learn: nur die gültige Spur gezählt (' + r.added + ')');
S.learn([mk(2400)], gnd); ok(S.suggest() === null, 'kein Vorschlag mit 2 Fahrten');
S.learn([mk(2400)], gnd); const g = S.suggest(); ok(!!g && g.n === 3 && g.diff.includes('top') && g.v.top === 2400, 'Vorschlag ab 3 Fahrten: Reisehöhe 2400 statt 2750 (' + JSON.stringify(g && g.v) + ')');
ok(JSON.stringify(JSON.parse(store.bw2set).std) === JSON.stringify(before), 'Standardfahrt nicht still überschrieben');
const sv = JSON.parse(store.bw2set); ok(!sv.stdRuns.some(x => 'lat' in x || 'lon' in x || 'pts' in x), 'gespeichert nur Kennwerte (keine Spur, kein Ort)');
ok(/Aus deinen/.test(S.suggestHtml()) && /2'?400 m/.test(S.suggestHtml()), 'Vorschlagstext «Aus deinen 3 Fahrten: Reisehöhe 2400 m statt 2750 m»');
S.keep(); ok(!S.sugOpen() && JSON.stringify(JSON.parse(store.bw2set).std) === JSON.stringify(before), '«behalten»: Werte gleich, Vorschlag weg');
S.learn([mk(2400)], gnd); ok(S.sugOpen(), 'neue Fahrt: Vorschlag wieder da');
S.take(); const af = JSON.parse(store.bw2set).std; ok(af.top === 2400 && af.lowAgl === before.lowAgl, '«übernehmen» setzt nur abweichende Werte (Reisehöhe ' + af.top + ')');
for (let i = 0; i < 25; i++)S.learn([mk(2400)], gnd); ok(JSON.parse(store.bw2set).stdRuns.length === 20, 'höchstens 20 Fahrten gespeichert');
S.del(0); ok(JSON.parse(store.bw2set).stdRuns.length === 19, 'einzelne Fahrt entfernen');
S.setLearn(false); r = S.learn([mk(2400)], gnd); ok(r.added === 0 && JSON.parse(store.bw2set).stdRuns.length === 19, 'Lernen aus: nichts gespeichert');
console.log(bad ? bad + ' von ' + n + ' Standardfahrt-Tests fehlgeschlagen' : 'alle ' + n + ' Standardfahrt-Tests bestanden'); process.exit(bad ? 1 : 0);
