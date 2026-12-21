/* Europa-Grundkarte fürs Widget-Kartenbild (lib/widget.js mapPng), für weite Fahrten (Gas, Weit): Länderflächen (Land/Meer), Landesgrenzen,
   grosse Seen, grosse Städte. Quelle: Natural Earth 1:50m (gemeinfrei), GeoJSON aus github.com/nvkelso/natural-earth-vector.
   Aufruf: node tools/widgeteu.js <ordner mit ne_50m_admin_0_countries.geojson, ne_50m_lakes.geojson, ne_50m_populated_places_simple.geojson>
   → lib/widgeteu.js (wird mit eingecheckt; die GeoJSON-Dateien nicht). Ausschnitt 25° W – 50° O, 30° – 72° N, vereinfacht auf ~3 km. */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), D = process.argv[2];
if (!D) { console.error('Ordner mit den Natural-Earth-Dateien angeben'); process.exit(1) }
const J = f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')), BOX = [-25, 30, 50, 72], TOL = 0.03, r2 = v => Math.round(v * 100) / 100;
/* Ring auf das Rechteck zuschneiden (Sutherland–Hodgman); Punkte als [lon, lat] */
function clip(ring) { let out = ring;
  const edges = [[p => p[0] >= BOX[0], (a, b) => it(a, b, 0, BOX[0])], [p => p[0] <= BOX[2], (a, b) => it(a, b, 0, BOX[2])], [p => p[1] >= BOX[1], (a, b) => it(a, b, 1, BOX[1])], [p => p[1] <= BOX[3], (a, b) => it(a, b, 1, BOX[3])]];
  function it(a, b, k, v) { const t = (v - a[k]) / (b[k] - a[k]); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] }
  for (const [ins, cut] of edges) { const inp = out; out = []; if (!inp.length) break;
    for (let i = 0; i < inp.length; i++) { const c = inp[i], p = inp[(i + inp.length - 1) % inp.length];
      if (ins(c)) { if (!ins(p)) out.push(cut(p, c)); out.push(c) } else if (ins(p)) out.push(cut(p, c)) } }
  return out }
/* Douglas–Peucker */
function simp(pts) { if (pts.length < 4) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(pts[i][0] - x1, pts[i][1] - y1) : Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L; /* geschlossener Ring: Anfang = Ende */ if (d > md) md = d, mi = i }
    if (md > TOL && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]) } }
  return pts.filter((_, i) => keep[i]) }
const rings = g => g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : [];
const toFlat = r => r.flatMap(p => [r2(p[1]), r2(p[0])]); /* wie widgetbase: [lat, lon, lat, lon, …] */
const land = [];
for (const f of J('ne_50m_admin_0_countries.geojson').features) for (const r of rings(f.geometry)) { const c = simp(clip(r)); if (c.length >= 4) land.push(toFlat(c)) }
const lakes = [];
for (const f of J('ne_50m_lakes.geojson').features) for (const r of rings(f.geometry)) { const c = simp(clip(r)); if (c.length >= 4) lakes.push(toFlat(c)) }
const places = J('ne_50m_populated_places_simple.geojson').features.map(f => f.properties).filter(p => p.longitude >= BOX[0] && p.longitude <= BOX[2] && p.latitude >= BOX[1] && p.latitude <= BOX[3] && (p.pop_max >= 400000 || /capital/i.test(p.featurecla || '')))
  .map(p => [p.name, r2(p.latitude), r2(p.longitude), p.pop_max || 0]).sort((a, b) => b[3] - a[3]);
fs.writeFileSync(path.join(R, 'lib/widgeteu.js'), '/* erzeugt von tools/widgeteu.js aus Natural Earth 1:50m (gemeinfrei) – nicht von Hand ändern */\nexport const EU = ' + JSON.stringify({ box: BOX, land, lakes, places }) + ';\n');
console.log('lib/widgeteu.js', fs.statSync(path.join(R, 'lib/widgeteu.js')).size, 'Byte,', land.length, 'Flächen,', lakes.length, 'Seen,', places.length, 'Orte');
