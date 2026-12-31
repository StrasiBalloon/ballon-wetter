/* Korridor-Hülle aus feinem Gelände für Fahrtsuche und Bewertung (core.js FCR, fcHull, fcSeg, fcBound, ensStep, ensSpread; tools/dem-vfp.js Stufe m).
   Gelände erfunden: Tal N–S bei 7,5° O (Boden 600 m, Kreten 1600 m ab 3 km neben der Achse), dazu eine Kuppe 2000 m bei 46,6/7,2.
   Prüft: Höchstwert-Kacheln verlustfrei gepackt; Stufen-Felder = Maximum im Quadrat ±r (gegen Brute Force); Rand ohne Nachbarkachel → Rückfall;
   Korridorbreite aus der Modellstreuung (Mindestbreite, Ersatz, Obergrenze); Rückfall ohne feines Gelände bzw. mit DEM.noFc genau wie bisher.
   Aufruf: node test/t_korridor.js */
const path = require('path'), zlib = require('zlib'), R = path.join(__dirname, '..');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + '/core.js'); const B = globalThis.B, D = require(R + '/demv.js'), tool = require(R + '/tools/dem-vfp.js');
const CS = Math.cos(46.5 * Math.PI / 180);
function T(la, lo) { const x = Math.abs((lo - 7.5) * 111320 * Math.cos(la * Math.PI / 180)); let h = x <= 500 ? 600 : x >= 3000 ? 1600 : 600 + (x - 500) / 2500 * 1000;
  const r = Math.hypot((la - 46.6) * 111320, (lo - 7.2) * 111320 * CS); if (r < 1000) h = Math.max(h, 2000 - r); return Math.round(h) }
/* Modellgelände wie dem.json (0,02°, Mittelwerte) – für den Rückfall */
const g = { id: 'syn', lat0: 46.0, lon0: 6.5, dlat: 0.02, dlon: 0.02, ny: 51, nx: 101, z: [] };
for (let y = 0; y < g.ny; y++) for (let x = 0; x < g.nx; x++) g.z.push(T(g.lat0 + y * 0.02, g.lon0 + x * 0.02));
B.DEM.grids = [g]; B.DEM.ver++;
const PTS = [[46.5, 7.5], [46.5, 7.45], [46.6, 7.2], [46.3, 7.0], [46.9, 7.9]];
const old = () => PTS.map(p => B.terrMax(p[0], p[1]));
const O0 = old(), SG = JSON.stringify(PTS.map(p => [p, [p[0] + 0.05, p[1] + 0.07]]).map(([a, b]) => { const L = []; B.segEnv(a[0], a[1], b[0], b[1], (T1, M, f0, f1) => { L.push([T1, M, +f0.toFixed(6), +f1.toFixed(6)]) }); return [L, B.envBound(a[0], a[1], b[0], b[1])] }));
/* Höchstwert-Kachel aus einem 3"-Punktraster bauen, packen, lesen */
const mk = (la, lo) => { const S = 1201, z = new Int16Array(S * S); for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) z[r * S + c] = T(la + 1 - r / 1200, lo + c / 1200); return { S, z } };
const h46 = mk(46, 7), buf = tool.packMh(h46), H = D.header(buf);
ok(H.n === 400 && H.off[1] > H.off[0] && H.off[2] === H.off[1] && H.off[100] === buf.length, 'Stufe m: Kopf BMV1, 400×400 Zellen in Teilstück 0, übrige leer (' + (buf.length / 1024).toFixed(0) + ' KB)');
const zm = D.decode(new Uint8Array(zlib.gunzipSync(buf.subarray(H.off[0], H.off[1]))), 400);
{ let same = true; for (const [r, c] of [[0, 0], [123, 200], [399, 399], [200, 0]]) { let m = -32768; for (let y = r * 3; y <= r * 3 + 3; y++) for (let x = c * 3; x <= c * 3 + 3; x++) m = Math.max(m, h46.z[y * 1201 + x]); if (zm[r * 400 + c] !== m) same = false }
  ok(same, 'Zelle = höchster Punkt in der Zelle (Ränder eingeschlossen), Zeile 0 = Nordrand') }
/* ohne Höchstwert-Kacheln: bitgleich */
ok(JSON.stringify(old()) === JSON.stringify(O0), 'ohne feines Gelände: terrMax unverändert');
/* Kacheln N46E006, N46E007 laden (N46E008 fehlt absichtlich) */
const put = (la, lo) => { const hh = la === 46 && lo === 7 ? h46 : mk(la, lo), b = tool.packMh(hh), HH = D.header(b); B.DEM.mt.set(D.tileName(la, lo), { z: D.decode(new Uint8Array(zlib.gunzipSync(b.subarray(HH.off[0], HH.off[1]))), 400), la, lo, lv: {} }) };
put(46, 6); put(46, 7); B.DEM.ver++;
/* Stufen-Feld gegen Brute Force */
{ const Tl = B.DEM.mt.get('N46E007'), r = 1000, L = B.fcLevel(Tl, r), wy = Math.ceil(r / (111320 / 400)), wx = Math.ceil(r / (111320 * Math.cos(47 * Math.PI / 180) / 400)); let same = true, cnt = 0;
  for (const [y, x] of [[200, 200], [10, 10], [395, 150], [200, 399], [57, 3]]) { let m = -32768, nul = false;
    for (let dy = -wy; dy <= wy; dy++) for (let dx = -wx; dx <= wx; dx++) { const yy = y + dy, xx = x + dx; let v; if (yy < 0 || yy >= 400) { nul = true; continue } if (xx < 0) v = B.DEM.mt.get('N46E006').z[yy * 400 + xx + 400]; else if (xx >= 400) { nul = true; continue } else v = Tl.z[yy * 400 + xx]; m = Math.max(m, v) }
    const got = L[y * 400 + x]; if (nul ? got !== -32768 : got !== m) same = false; cnt++ }
  ok(same, 'Korridor-Hülle ±1000 m = Maximum über ±' + wy + '×±' + wx + ' Zellen (Brute Force, ' + cnt + ' Stellen, Nachbarkachel West genutzt, fehlende Nachbarn → leer)') }
/* Talboden: enger Korridor sieht das Tal, Ersatzbreite die Kreten */
B.DEM.fcR = 400; const v400 = B.terrMax(46.5, 7.5); B.DEM.fcR = null; const vFb = B.terrMax(46.5, 7.5); B.DEM.fcR = 10000; const v10 = B.terrMax(46.5, 7.5);
ok(v400 <= 750 && O0[0] > 1000, 'Talboden, Korridor ±400 m (plus höchstens eine Zelle): Hülle ' + v400 + ' m (bisher grob ' + Math.round(O0[0]) + ' m) – das Tal ist befahrbar');
ok(vFb >= 1500 && v10 >= 1600, 'ohne Modellstreuung Ersatzbreite ±' + B.FCR.RFB + ' m: Hülle ' + vFb + ' m (Kreten 3 km neben der Achse eingeschlossen), ±10 km: ' + v10 + ' m');
B.DEM.fcR = 400; ok(B.terrMax(46.6, 7.2) >= 1995, 'Kuppe 2000 m: echte Höhe ' + B.terrMax(46.6, 7.2) + ' m (bisher grob ' + Math.round(O0[2]) + ' m), ohne Zuschlag');
/* Rand ohne Nachbarkachel (N46E008 fehlt) und ausserhalb: bisheriges Verhalten */
B.DEM.fcR = 4000; const e1 = B.terrMax(46.5, 7.99), e0 = (() => { B.DEM.noFc = 1; const v = B.terrMax(46.5, 7.99); B.DEM.noFc = 0; return v })();
ok(e1 === e0, 'Rand ohne Nachbarkachel (Korridor reicht hinaus): Rückfall auf die bisherige Hülle (' + Math.round(e1) + ' m)');
ok(B.fcHull(46.9, 7.9, 400) != null && B.terrMax(46.9, 7.9) === B.fcHull(46.9, 7.9), 'innerhalb mit Daten: terrMax = feine Korridor-Hülle');
ok(B.fcHull(47.5, 7.5, 400) === null && B.terrMax(47.5, 7.5) === (B.DEM.noFc = 1, B.terrMax(47.5, 7.5)), 'ausserhalb der Kacheln: null bzw. bisherige Hülle'); B.DEM.noFc = 0;
/* Stufen: Radius wird auf die nächstgrössere Stufe gerundet, Mindestbreite, Obergrenze */
ok(B.fcHull(46.5, 7.5, 50) === B.fcHull(46.5, 7.5, 400) && B.fcHull(46.5, 7.5, 1e6) === B.fcHull(46.5, 7.5, 10000) && B.fcHull(46.5, 7.5, 1600) === B.fcHull(46.5, 7.5, 2000), 'Breite: mind. ' + B.FCR.R0 + ' m, höchstens ' + B.FCR.RCAP + ' m, Zwischenwerte aufgerundet (1600 → 2000 m)');
ok([400, 1000, 2000, 4000].every((r, i, A) => !i || B.fcHull(46.5, 7.47, r) >= B.fcHull(46.5, 7.47, A[i - 1])), 'breiterer Korridor → nie tiefere Hülle');
/* Abschnitt: alle Zellen, Abbruch, Schranke */
B.DEM.fcR = 400; let cells = 0, mxT = 0; const rs = B.segEnv(46.45, 7.5, 46.55, 7.5, (T1, M, f0, f1) => { cells++; mxT = Math.max(mxT, T1); return true });
ok(rs === true && cells >= 40 && mxT <= 750, 'Abschnitt 11 km im Tal: ' + cells + ' Zellen geprüft, Hülle höchstens ' + mxT + ' m');
ok(B.segEnv(46.5, 7.3, 46.5, 7.6, (T1) => T1 < 1500) === false, 'Abschnitt quer über die Krete: Abbruch an der Krete');
const eb = B.envBound(46.45, 7.49, 46.55, 7.51); ok(eb != null && eb >= mxT, 'Vorprüfung: Schranke ' + eb + ' m ≥ jede Zelle (' + mxT + ' m)');
{ const L1 = [], L0 = []; B.segEnv(46.5, 7.9, 46.5, 8.1, (a, b, c, d) => { L1.push([a, b, c, d]) }); B.DEM.noFc = 1; B.segEnv(46.5, 7.9, 46.5, 8.1, (a, b, c, d) => { L0.push([a, b, c, d]) }); B.DEM.noFc = 0;
  ok(L1.length > 0 && JSON.stringify(L1) === JSON.stringify(L0), 'Abschnitt über den Kachelrand ohne Nachbarkachel: ganzer Abschnitt wie bisher (' + L0.length + ' Zellen)') }
/* Modellstreuung */
{ const o = { ens: [] }; ok(B.ensStep(o, { lat: 46.5, lon: 7.5, t: 0 }, 1000, 600, 46.55, 7.5) === null && B.ensStep({}, { lat: 46.5, lon: 7.5, t: 0 }, 1000, 600, 46.55, 7.5) === null, 'ohne Modellfelder: keine Streuung (Ersatzbreite)') }
/* Felder nachgebildet: core.windF liest F.u/F.v nicht – darum Streuung direkt über ensSpread aus fertigen Bahnen prüfen */
{ const P = [0, 1, 2, 3].map(i => ({ t: i * 36e5, lat: 46.5 + i * 0.1, lon: 7.5 })), M1 = { pts: P.map(p => ({ t: p.t, lat: p.lat, lon: p.lon + 0.02 * p.t / 36e5 })) }, M2 = { pts: P.map(p => ({ t: p.t, lat: p.lat - 0.01 * p.t / 36e5, lon: p.lon })) };
  const r = B.ensSpread(P, [M1, M2]); ok(r[0] === 400 && r[1] > 1400 && r[1] < 1600 && r[3] > 4400 && r[3] < 4700 && r.every((x, i) => !i || x >= r[i - 1]), 'Streuung je Zeitpunkt = grösster Abstand der Modellbahnen zur Bahn, mind. 400 m: ' + r.map(x => Math.round(x)).join(' / ') + ' m');
  const far = { pts: P.map(p => ({ t: p.t, lat: p.lat + 0.5 * p.t / 36e5, lon: p.lon })) }; ok(B.ensSpread(P, [far])[3] === B.FCR.RCAP, 'Obergrenze ' + B.FCR.RCAP + ' m') }
/* ensStep mit echtem Feld-Format (Windfeld aus dem Test-Hilfsmittel wäre schwer): Felder mit F.blend nachbilden über windF-Ersatz */
{ const E1 = { blend: [] }; let got = null; const save = B.windF;
  try { const st = B.ensStep({ ens: [E1] }, { lat: 46.5, lon: 7.5, t: 0 }, 1000, 600, 46.5, 7.5); got = st } catch (e) { got = 'err' }
  ok(got && got !== 'err' && got.r >= 400 && got.en.length === 1, 'ensStep: Feld ohne Wind (Fehler/NaN) bleibt stehen, Breite mind. 400 m, kein Abbruch') }
/* Sicherheitsprüfung mit wachsendem Korridor */
{ const P = []; for (let i = 0; i <= 30; i++) P.push({ t: i * 60000, lat: 46.45 + i * 0.1 / 30, lon: 7.5, alt: 900 });
  const a = B.terrSafe(P, { rHit: 100, rHull: 400 }), b = B.terrSafe(P, { rHit: 100, rHull: 400, rOf: () => 4000 });
  ok(a.miss > 0 && b.miss > 0, 'Sicherheitsprüfung ohne 30/90-m-Teilstücke: nicht beurteilbar (miss) – wie bisher, auch mit Korridorbreite');
}
/* noFc: alles wie vorher */
B.DEM.noFc = 1; B.DEM.fcR = null;
const SG2 = JSON.stringify(PTS.map(p => [p, [p[0] + 0.05, p[1] + 0.07]]).map(([a, b]) => { const L = []; B.segEnv(a[0], a[1], b[0], b[1], (T1, M, f0, f1) => { L.push([T1, M, +f0.toFixed(6), +f1.toFixed(6)]) }); return [L, B.envBound(a[0], a[1], b[0], b[1])] }));
ok(JSON.stringify(old()) === JSON.stringify(O0) && SG2 === SG, 'DEM.noFc = 1 (interner Rückfall): terrMax, segEnv und envBound bitgleich zum Stand ohne feines Gelände');
B.DEM.noFc = 0; B.DEM.mt.clear(); ok(JSON.stringify(old()) === JSON.stringify(O0), 'Kacheln entfernt: wieder bitgleich');
/* Startphase: Korridor höchstens 2 km (Entscheid David 31.12.2026). Tal N–S, Start auf der Achse (600 m), Kreten 1600 m ab 3 km; im Umkreis von 2 km höchstens rund 1200 m. */
{ const had = B.DEM.mt.size; if (!had) { put(46, 6); put(46, 7); B.DEM.ver++ } const f0 = B.DEM.fcR, run = (alt, r) => { B.DEM.fcR = r; const S = B.startCfg({ lat: 46.5, lon: 7.5, elev: 600, clr: 150, t0: 0, climb: 3 }, 600, 3); S.relax = false;
    const okk = B.startPhase(S, { lat: 46.52, lon: 7.5, alt, t: 600000 }, alt, 46.56, 7.5, 600, 'max'); return { ok: okk, f: S.fail, r: B.DEM.fcR } };
  const hi = run(1700, 8000), mid = run(1550, 8000), lo = run(1000, 8000), nul = run(1550, null), rs = B.FCR.RS; B.FCR.RS = 1e9; const vor = run(1550, 8000); B.FCR.RS = rs;
  ok(hi.ok, 'Startphase: über den Kreten (1700 m) zulässig');
  ok(mid.ok && mid.r === 8000, 'Startphase: 1550 m im Tal zulässig, obwohl die Modelle ±8 km streuen (Kreten 1600 m liegen ausserhalb von 2 km) – Korridor danach unverändert ' + mid.r);
  ok(!vor.ok && vor.f.cls === 'b' && Math.round(vor.f.T) >= 1600, 'Gegenprobe ohne Begrenzung: dieselbe Bahn wäre «unter dem höchsten Punkt im Korridor» (' + Math.round(vor.f.T) + ' m)');
  ok(nul.ok && nul.r === null, 'Startphase: auch ohne Modellstreuung (Ersatz 4 km) gilt 2 km');
  ok(!lo.ok && lo.f && lo.f.cls !== 'a', 'Startphase: 1000 m bleibt unzulässig – unter dem höchsten Punkt im 2-km-Korridor (' + (lo.f ? lo.f.cls + ', ' + Math.round(lo.f.T) + ' m' : '') + ')');
  B.DEM.noFc = 1; const off = run(1550, 8000); B.DEM.noFc = 0; ok(off.r === 8000, 'ohne feines Gelände greift die Begrenzung nicht ein'); B.DEM.fcR = f0; if (!had) { B.DEM.mt.clear(); B.DEM.ver++ } }
console.log(bad ? bad + ' von ' + n + ' Tests «Korridor-Hülle» fehlgeschlagen' : 'alle ' + n + ' Tests «Korridor-Hülle» bestanden'); process.exit(bad ? 1 : 0);
