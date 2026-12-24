/* Weltkarte fürs Admin-Dashboard (dashboard.html): Landflächen aus Natural Earth 1:110m (gemeinfrei), GeoJSON aus github.com/nvkelso/natural-earth-vector.
   Aufruf: node tools/dashwelt.js <ne_110m_land.geojson> → dashwelt.js (wird mit eingecheckt; die GeoJSON-Datei nicht).
   Je Ring eine flache Liste [lon*10, lat*10, …] (0,1° genau), ohne Antarktis. */
const fs = require('fs'), path = require('path'), f = process.argv[2]; if (!f) { console.error('Pfad zu ne_110m_land.geojson angeben'); process.exit(1) }
const G = JSON.parse(fs.readFileSync(f, 'utf8')), out = [];
for (const ft of G.features) { const g = ft.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of polys) { const r = p[0]; if (r.every(c => c[1] < -60)) continue; const a = []; let lx, ly;
    for (const c of r) { const x = Math.round(c[0] * 10), y = Math.round(c[1] * 10); if (x === lx && y === ly) continue; a.push(x, y); lx = x; ly = y } if (a.length >= 8) out.push(a) } }
fs.writeFileSync(path.join(__dirname, '..', 'dashwelt.js'), '/* erzeugt von tools/dashwelt.js – Natural Earth 1:110m, gemeinfrei */\nwindow.DASH_LAND=' + JSON.stringify(out) + ';\n');
console.log('dashwelt.js: ' + out.length + ' Ringe');
