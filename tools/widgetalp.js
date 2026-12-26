/* Alpenkarte fürs Widget-Kartenbild (lib/widget.js mapPng): Relief, Flüsse, Seen, Strassen, Landesgrenzen, Orte, Gipfel für den ganzen Alpenbogen
   (43,8–48,4° N, 5–16,6° O). Wunsch David 26.12.2026: Karte ab Toblach war leer, weil die bisherige Grundkarte (widgetbase.js) bei 11,2° O endet.
   Quellen: basemap_eu.json / basemap.json (Natural Earth, GeoNames CC BY 4.0) und dem_alpen/ (Copernicus DEM). Aufruf: node tools/widgetalp.js → lib/widgetalp.js */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), J = f => JSON.parse(fs.readFileSync(path.join(R, f), 'utf8'));
const BX = [43.8, 48.4, 5, 16.6], D = 0.02, ny = Math.round((BX[1] - BX[0]) / D), nx = Math.round((BX[3] - BX[2]) / D), z = new Float32Array(ny * nx).fill(NaN);
for (const t of J('dem_alpen/index.json').tiles) { const j = J('dem_alpen/' + t + '.json'), b = Buffer.from(j.z, 'base64'), a = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); const y0 = Math.round((j.lat0 - BX[0]) / D), x0 = Math.round((j.lon0 - BX[2]) / D);
  for (let y = 0; y < j.ny; y++) for (let x = 0; x < j.nx; x++) { const Y = y0 + y, X = x0 + x; if (Y >= 0 && X >= 0 && Y < ny && X < nx && a[y * j.nx + x] > -500) z[Y * nx + X] = a[y * j.nx + x] } }
/* Lücken zwischen den Kacheln (einzelne Zeilen und Spalten) aus den Nachbarn füllen */
for (let k = 0; k < 3; k++) { const c = z.slice(); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { if (c[y * nx + x] === c[y * nx + x]) continue; let s = 0, n = 0; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const Y = y + a, X = x + b; if (Y < 0 || X < 0 || Y >= ny || X >= nx) continue; const v = c[Y * nx + X]; if (v === v) s += v, n++ } if (n) z[y * nx + x] = s / n } }
/* Helligkeit je Zelle: Schummerung (Licht von Nordwest) plus etwas Aufhellung mit der Höhe; 128 = neutral, 0 = kein Gelände */
const out = Buffer.alloc(ny * nx), at = (y, x) => { const v = z[Math.max(0, Math.min(ny - 1, y)) * nx + Math.max(0, Math.min(nx - 1, x))]; return v === v ? v : 0 };
for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { if (z[y * nx + x] !== z[y * nx + x]) continue; const gx = (at(y, x + 1) - at(y, x - 1)) / 3050, gy = (at(y + 1, x) - at(y - 1, x)) / 4450, k = 2.6, n = Math.hypot(gx * k, gy * k, 1); /* Lichtvektor (−0.5, +0.5, 0.707) */
  const L = (gx * k * 0.5 - gy * k * 0.5 + 0.707) / n - 0.707, e = Math.min(1, Math.max(0, z[y * nx + x] / 3500)); out[y * nx + x] = Math.max(1, Math.min(255, Math.round(118 + L * 230 + e * 75))) }
const E = J('basemap_eu.json'), C = J('basemap.json'), inB = (a, o) => a > BX[0] - 0.2 && a < BX[1] + 0.2 && o > BX[2] - 0.2 && o < BX[3] + 0.2, r3 = v => Math.round(v * 1000) / 1000;
/* Linien am Rand abschneiden: nur zusammenhängende Stücke im Ausschnitt */
const cut = L => { const o = []; for (const f of L) { let c = []; for (const p of f.p) { if (inB(p[0], p[1])) c.push(r3(p[0]), r3(p[1])); else { if (c.length > 3) o.push(c); c = [] } } if (c.length > 3) o.push(c) } return o };
const lakes = (E.lakes || []).concat(C.lakes || []).filter(f => f.p.some(p => inB(p[0], p[1]))).map(f => f.p.flatMap(p => [r3(p[0]), r3(p[1])]));
/* Orte: [Name, Breite, Länge, Rang] – kleiner Rang = wichtiger. Dazu bekannte Bergorte unter 8000 Einwohnern. */
const seen = [], pl = []; const add = (n, a, o, r) => { if (!inB(a, o) || seen.some(q => q[2] === n || (Math.abs(q[0] - a) < 0.02 && Math.abs(q[1] - o) < 0.03))) return; seen.push([a, o, n]); pl.push([n, r3(a), r3(o), r]) };
for (const p of E.places) add(p[0], p[1], p[2], p[3] > 0 && p[4] ? 10 * p[4] : 60); for (const p of C.places.slice().sort((a, b) => (b[3] || 0) - (a[3] || 0))) add(p[0], p[1], p[2], (p[3] || 0) >= 1e5 ? 40 : (p[3] || 0) >= 2e4 ? 150 : 300); /* Vororte (näher als 14 km an einer grossen Stadt) weglassen */
const gross = pl.filter(p => p[3] <= 40).map(p => [p[1], p[2]]), vorort = (a, o) => gross.some(g => Math.hypot((g[0] - a) * 110.6, (g[1] - o) * 77) < 14);
for (const p of E.towns.slice().sort((a, b) => a[3] - b[3])) if (!vorort(p[1], p[2])) add(p[0], p[1], p[2], p[3]);
for (const p of [['Cortina', 46.54, 12.136], ['Zermatt', 46.02, 7.749], ['Andermatt', 46.636, 8.594], ['St. Moritz', 46.498, 9.838], ['Livigno', 46.538, 10.135], ['Chamonix', 45.923, 6.869], ['Canazei', 46.477, 11.771]]) add(p[0], p[1], p[2], 300);
const pk = []; const ap = (n, a, o, h) => { if (inB(a, o) && !pk.some(q => Math.abs(q[1] - a) < 0.05 && Math.abs(q[2] - o) < 0.05)) pk.push([n, r3(a), r3(o), h]) }; for (const p of C.peaks.concat(E.peaks)) ap(p[0], p[1], p[2], p[3]);
for (const p of [['Marmolada', 46.434, 11.851, 3343], ['Drei Zinnen', 46.619, 12.303, 2999], ['Ortler', 46.509, 10.545, 3905], ['Wildspitze', 46.885, 10.867, 3768], ['Zugspitze', 47.421, 10.985, 2962], ['Dachstein', 47.475, 13.606, 2995]]) ap(...p);
const o = { box: BX, d: D, ny, nx, rel: out.toString('base64'), border: cut(E.border.concat(C.border)), rivers: cut(E.rivers.concat(C.rivers)), roads: cut(E.roads.filter(r => r.k === 1)), lakes, places: pl, peaks: pk };
fs.writeFileSync(path.join(R, 'lib/widgetalp.js'), '/* erzeugt von tools/widgetalp.js (Natural Earth; GeoNames CC BY 4.0; Copernicus DEM) – nicht von Hand ändern */\nexport const ALP = ' + JSON.stringify(o) + ';\n');
console.log('lib/widgetalp.js', fs.statSync(path.join(R, 'lib/widgetalp.js')).size, 'Byte', pl.length, 'Orte', pk.length, 'Gipfel', lakes.length, 'Seen', o.roads.length, 'Strassen');
