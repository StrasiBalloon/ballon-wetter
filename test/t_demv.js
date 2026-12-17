/* Feines Gelände (viewfinderpanoramas.org, demv.js + core.js): Paket lesen, Laden über /api/dem, Rückfall, Korridor-Hülle Tal gegen Krete, Sicherheitsprüfung.
   Gelände erfunden (Tal N–S bei 7,5° O: Boden 600 m ±500 m, Hänge bis 1100 m in 2 km; Kuppe 1400 m bei 46,95/7,30), im echten Paketformat (tools/dem-vfp.js).
   Aufruf: node test/t_demv.js */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), R = path.join(__dirname, '..');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + '/core.js'); const B = globalThis.B;
const CS = Math.cos(46.95 * Math.PI / 180), xm = lon => (lon - 7.5) * 111320 * CS;
function T(lat, lon) { const x = Math.abs(xm(lon)); let h = x <= 500 ? 600 : x >= 2000 ? 1100 : 600 + (x - 500) / 1500 * 500;
  const dy = (lat - 46.95) * 111320, dx = (lon - 7.30) * 111320 * CS, r = Math.hypot(dx, dy); if (r < 800) h = Math.max(h, 1400 - r / 800 * 600); return Math.round(h) }
/* HGT 3" für N46E007 */
const S = 1201, z = new Int16Array(S * S); for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) z[r * S + c] = T(47 - r / 1200, 7 + c / 1200);
z[5 * S + 5] = -32768;/* eine Lücke */
const tool = require(R + '/tools/dem-vfp.js'), D = require(R + '/demv.js'), pk = tool.pack({ S, z }), H = D.header(pk.buf);
ok(pk.n === 121 && H.n === 121 && H.off.length === 101 && H.off[100] === pk.buf.length, 'Paket: Kopf BMV1, 121×121 Punkte je Teilstück, 100 Teilstücke (' + (pk.buf.length / 1024).toFixed(0) + ' KB)');
const chunk = ci => { const a = H.off[ci], b = H.off[ci + 1]; return b > a ? D.decode(new Uint8Array(zlib.gunzipSync(pk.buf.subarray(a, b))), H.n) : null };
{ let same = true; for (const ci of [0, 9, 45, 90, 99]) { const c = chunk(ci), g = D.chunkGeo(46, 7, ci, H.n); for (let r = 0; r < H.n; r += 7) for (let q = 0; q < H.n; q += 7) { const v = c[r * H.n + q], la = g.la1 - r * g.d, lo = g.lo0 + q * g.d; const w = z[Math.round((47 - la) * 1200) * S + Math.round((lo - 7) * 1200)]; if (v !== w) same = false } }
  ok(same, 'Teilstücke verlustfrei: Werte und Lage stimmen mit der HGT-Kachel überein (Nordrand Zeile 0, Rand gemeinsam)') }
ok(chunk(90)[5 * 121 + 5] === -32768, 'Lücke (−32768) bleibt erhalten');
/* Modellgelände wie dem.json: 0,02°-Zellen mit Mittelwert (glättet das Tal weg) */
const g = { id: 'syn', lat0: 46.6, lon0: 7.0, dlat: 0.02, dlon: 0.02, ny: 21, nx: 51, z: [] };
for (let y = 0; y < g.ny; y++) for (let x = 0; x < g.nx; x++) { let s = 0, k = 0; for (let a = -0.01; a <= 0.01; a += 0.0025) for (let b = -0.01; b <= 0.01; b += 0.0025) { s += T(g.lat0 + y * 0.02 + a, g.lon0 + x * 0.02 + b); k++ } g.z.push(Math.round(s / k)) }
B.DEM.grids = [g]; B.DEM.ver++;
const VAL = [46.95, 7.5];
/* Rückfall: Verzeichnis da, Teilstücke nicht geladen */
B.DEM.vfIdx = { a: new Set(), e: new Set(['N46E007']) };
ok(B.vfVal(...VAL) == null && Math.abs(B.elevV(...VAL) - B.elev(VAL[0], VAL[1], false)) < 1e-9 && B.hullC(...VAL, 400) == null, 'Rückfall ohne geladene Teilstücke: Gelände und Hülle wie bisher (eingebautes Raster), kein Fehler');
ok(B.terrSafe([{ t: 0, lat: 46.9, lon: 7.5, alt: 600 }, { t: 6e5, lat: 47.0, lon: 7.5, alt: 900 }]).miss > 0, 'Sicherheitsprüfung ohne feines Gelände: «nicht vollständig» (miss > 0) – der Aufrufer bleibt beim bisherigen Hinweis');
/* Laden wie im Browser: Verzeichnis und Teilstücke über /api/dem/<Version>/<Stufe>/<Kachel>/<Teilstück> (fetch nachgebildet) */
(async () => {
  const urls = []; globalThis.fetch = async u => { urls.push(String(u)); if (/dem_vfp\/index\.json/.test(u)) return new Response(JSON.stringify({ ver: 'gelaende-v1', a: { n: 361, tiles: [] }, e: { n: 121, tiles: ['N46E007'] } }));
    const m = /^\/api\/dem\/gelaende-v1\/e\/N46E007\/(\d+)$/.exec(u); if (!m) return new Response('', { status: 404 }); const ci = +m[1]; return new Response(pk.buf.subarray(H.off[ci], H.off[ci + 1])) };
  delete require.cache[require.resolve(R + '/demv.js')]; const W = require(R + '/demv.js'); const got = await W.box(46.85, 47.05, 7.15, 7.65);
  ok(got > 0 && urls.some(u => u === '/api/dem/gelaende-v1/e/N46E007/95') && B.DEM.vf.size === got, 'Laden: ' + got + ' Teilstücke über /api/dem/gelaende-v1/e/N46E007/… (z. B. Teilstück 95 bei 46,95/7,5)');
  ok(Math.abs(B.vfVal(...VAL) - 600) < 1 && Math.abs(B.elev(...VAL) - 600) < 1, 'feines Gelände im Talboden: ' + B.vfVal(...VAL).toFixed(0) + ' m (Modellgelände dort ' + B.elev(VAL[0], VAL[1], false).toFixed(0) + ' m)');
  ok(Math.abs(B.elev(VAL[0], VAL[1], false) - B.gridVal(g, ...VAL)) < 1e-9, 'Fahrtsuche unverändert: elev(…, false) bleibt beim eingebauten Raster');
  B.DEM.noAlp = 1; ok(B.vfVal(...VAL) == null, 'Gasballon unverändert: ohne feines Gelände (DEM.noAlp)'); B.DEM.noAlp = 0;
  /* Korridor-Hülle: Talboden bleibt Talboden, Krete bleibt Krete */
  const hv = B.hullC(...VAL, 400), tm = B.terrMax(...VAL), hr = B.hullC(46.95, 7.5 + 2500 / 111320 / CS, 400), hp = B.hullC(46.95, 7.30, 400);
  ok(hv != null && hv <= 605, 'Korridor-Hülle ±400 m im Talboden: ' + Math.round(hv) + ' m (bisherige Hülle terrMax: ' + Math.round(tm) + ' m)');
  ok(tm - hv >= 300, 'Talboden zählt nicht mehr als Krete: Hülle ' + Math.round(tm - hv) + ' m tiefer als die bisherige');
  ok(hr >= 1095 && hp >= 1395, 'Krete und Kuppe bleiben erkannt: Hülle auf der Krete ' + Math.round(hr) + ' m, an der Kuppe ' + Math.round(hp) + ' m');
  const ha = B.hullC(46.95, 7.5 + 300 / 111320 / CS, 400); ok(ha > 600 && ha < 700, 'Hang in Bahnnähe erkannt: 300 m neben der Talachse Hülle ' + Math.round(ha) + ' m (Hang beginnt 500 m neben der Achse)');
  /* Sicherheitsprüfung: Weg durchs Tal gegen echten Hang an der Bahn */
  const way = (lo0, lo1, alt, la0 = 46.86, la1 = 46.99) => { const P = [{ t: 0, lat: la0, lon: lo0, alt: B.vfVal(la0, lo0) }]; for (let i = 1; i < 30; i++) { const f = i / 30; P.push({ t: i * 60000, lat: la0 + (la1 - la0) * f, lon: lo0 + (lo1 - lo0) * f, alt }) } P.push({ t: 30 * 60000, lat: la1, lon: lo1, alt: B.vfVal(la1, lo1) }); return P };
  const s1 = B.terrSafe(way(7.5, 7.5, 720));
  ok(!s1.miss && !s1.hit.length && !s1.low.length, 'Tal entlang auf 720 m (120 m über Grund): keine Warnung, kein Hinweis (' + s1.n + ' Prüfpunkte)');
  const s2 = B.terrSafe(way(7.47, 7.56, 900, 46.95, 46.95));
  ok(!s2.miss && s2.hit.length > 0 && Math.max(...s2.hit.map(h => h.T)) >= 1000, 'quer über die Krete auf 900 m: Warnung «Gelände an der Bahn» (bis ' + Math.round(Math.max(...s2.hit.map(h => h.T))) + ' m, ' + s2.hit.length + ' Punkte)');
  const x6 = 7.5 + 600 / 111320 / CS, s3 = B.terrSafe(way(x6, x6, 700));
  ok(!s3.miss && !s3.hit.length && s3.low.length > 0, 'am Hangfuss auf 700 m: nur Hinweis «unter der Korridor-Hülle» (Hang ±400 m), keine Warnung');
  const s4 = B.terrSafe(way(7.30, 7.30, 1250, 46.93, 46.97));
  ok(s4.hit.length > 0, 'über die Kuppe (1400 m) auf 1250 m: Warnung (echtes Hindernis im Fahrweg)');
  console.log(bad ? bad + ' von ' + n + ' Tests «Feines Gelände» fehlgeschlagen' : 'alle ' + n + ' Tests «Feines Gelände» bestanden'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
