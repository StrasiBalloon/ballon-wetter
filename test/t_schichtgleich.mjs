/* «Mittelwind (gleichmässige Schicht)» in den Wind-Tabellen schneller suchen (31.12.2026, Rechenzeit): BW.uniLayer prüft je Schicht nur noch die beiden äussersten
   Richtungen statt jede Höhe. Geprüft wird, dass dieselbe Schicht und derselbe Mittelwind herauskommen wie auf dem alten Weg (hier unverändert nachgebaut):
   zufällige Profile, Drehung über Nord hinweg, schwacher Wind dazwischen, entgegengesetzte Richtungen, und gezielt Grenzfälle genau an 20° Abweichung.
   Aufruf: node test/t_schichtgleich.mjs */
import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.__fetchText = async () => { throw new Error('im Test nicht verfügbar') };
const { boot } = require(R + 'tools/headless.js'), H = await boot({ wait: 1200 }), W = H.W, B = H.B, rad = Math.PI / 180;
/* ---- alter Weg (Stand vor dem 31.12.2026), unverändert; meanWind wie app.js ---- */
function meanWind(wind, lo, hi, t) { if (hi < lo) { const x = lo; lo = hi; hi = x } if (hi - lo < 1) return wind(lo, t); const n = Math.max(2, Math.ceil((hi - lo) / 25)); let su = 0, sv = 0, pw = wind(lo, t);
  for (let k = 1; k <= n; k++) { const z = lo + (hi - lo) * k / n, w = wind(z, t); su += (pw[0] + w[0]) / 2; sv += (pw[1] + w[1]) / 2; pw = w } return [su / n, sv / n] }
let cmpN = 0;
function alt(wind, zLo, zHi, t) { const st = 50, Z = [], U = []; for (let z = zLo; z <= zHi + 1; z += st) { Z.push(z); U.push(wind(z, t)) }
  const ang = (a, b) => Math.abs(((a - b + 540) % 360) - 180), HD = U.map(w => B.heading(w[0], w[1])), SP = U.map(w => Math.hypot(w[0], w[1]) * 3.6); let best = null;
  for (let i = 0; i < Z.length; i++) { if (SP[i] < 5) continue; let su = 0, sv = 0;
    for (let j = i; j < Z.length; j++) { if (SP[j] < 5) break; su += U[j][0]; sv += U[j][1]; const mh = B.heading(su, sv); let okk = true; for (let k = i; k <= j; k++) { cmpN++; if (ang(HD[k], mh) > 20) { okk = false; break } } if (!okk) break;
      if (Z[j] - Z[i] >= 500 && (!best || Z[j] - Z[i] > best.hi - best.lo)) best = { lo: Z[i], hi: Z[j] } } }
  if (!best) return null; const w = meanWind(wind, best.lo, best.hi, t); return Object.assign(best, { w }) }
const J = x => JSON.stringify(x, (k, v) => typeof v === 'number' && !Number.isFinite(v) ? String(v) : Object.is(v, -0) ? '-0' : v);
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const to = (hd, ms) => [Math.sin(hd * rad) * ms, Math.cos(hd * rad) * ms];
ok(typeof W.uniLayer === 'function', 'BW.uniLayer vorhanden');
function run(name, mk, N) { let d = 0, got = 0, wide = 0; for (let q = 0; q < N; q++) { const wind = mk(q), zLo = [450, 600, 1000][q % 3], zHi = [3000, 6000, 4500][q % 3], a = alt(wind, zLo, zHi, 0), b = W.uniLayer(wind, zLo, zHi, 0); if (J(a) !== J(b)) { d++; if (d < 3) console.log('   anders:', J(a), J(b)) } if (a) { got++; if (a.hi - a.lo >= 1500) wide++ } }
  ok(!d && got > N * 0.05, name + ': ' + N + ' Profile gleich (' + got + ' mit Schicht, ' + wide + ' davon ≥ 1500 m; Abweichungen ' + d + ')') }
/* 1) zufällige glatte Profile: Richtung dreht mit der Höhe, mit Wellen; Tempo wechselnd */
run('zufällige Profile', () => { const h0 = rnd() * 360, tw = (rnd() - 0.5) * 0.03, a1 = rnd() * 25, f1 = 0.0005 + rnd() * 0.004, s0 = 1 + rnd() * 12, sv = rnd() * 0.004; return z => to(h0 + tw * z + a1 * Math.sin(z * f1), Math.max(0, s0 + sv * z + 2 * Math.sin(z / 700))) }, 1500);
/* 2) Sprünge in der Richtung (Scherschichten), auch Gegenrichtung und über Nord hinweg */
run('Scherschichten und Gegenwind', q => { const h0 = [350, 5, 180, 90, 359.5][q % 5], lv = [900 + rnd() * 2000, 2500 + rnd() * 2500], d1 = [15, 25, 39, 41, 180, 179, -30, 20][q % 8], d2 = (rnd() - 0.5) * 80, sp = 3 + rnd() * 10, jit = rnd() * 0.001; return z => to(h0 + (z > lv[0] ? d1 : 0) + (z > lv[1] ? d2 : 0) + jit * Math.sin(z), sp) }, 1200);
/* 3) schwacher Wind in einzelnen Höhen (unter 5 km/h) unterbricht die Schicht */
run('schwache Höhen dazwischen', q => { const h0 = rnd() * 360, cut = 1200 + rnd() * 3000, wdt = 50 + rnd() * 300; const s1 = 4 + rnd() * 0.2; return z => Math.abs(z - cut) < wdt ? to(h0, 1.2) : to(h0 + (z - 1000) * 0.006, s1 + 0.1 * Math.sin(z / 300)) }, 600);
/* 4) Grenzfälle: zwei Richtungen genau 40° auseinander mit gleichem Tempo (Mittelwind genau 20° von beiden), und knapp daneben */
run('Grenzfälle genau an 20°', q => { const h0 = [10, 340, 100, 200.5, 0][q % 5], gap = 40 + [0, 1e-9, -1e-9, 1e-7, -1e-7, 1e-5, -1e-5, 1e-3, -1e-3][q % 9], sp = [4, 7.5, 3][q % 3], lv = 1500 + (q % 7) * 150; return z => to(h0 + (z > lv ? gap : 0), sp) }, 900);
/* 5) fächerförmig bis genau zur Grenze: Richtung steigt linear, Spanne der Schicht 39,9…40,1° */
run('gleichmässige Drehung an der Grenze', q => { const h0 = rnd() * 360, rate = (39.9 + (q % 21) * 0.01) / (1000 + (q % 9) * 250); return z => to(h0 + rate * z, 5 + (q % 4)) }, 800);
const before = cmpN; console.log('     der alte Weg brauchte dafür ' + before + ' Richtungsvergleiche');
console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden (gleichmässige Schicht schneller gesucht, gleiches Ergebnis)'); process.exit(bad ? 1 : 0);
