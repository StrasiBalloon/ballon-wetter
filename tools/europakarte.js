/* Europakarte für die Grosswetterlage im Fahrt-PDF (tools/fahrtpdf.js): Küsten und Landesgrenzen aus Natural Earth 1:50m (gemeinfrei),
   GeoJSON aus github.com/nvkelso/natural-earth-vector. Aufruf:
     node tools/europakarte.js <ne_50m_land.geojson> <ne_50m_admin_0_boundary_lines_land.geojson>  →  tools/europakarte.json
   (wird mit eingecheckt; die GeoJSON-Dateien nicht). Ausschnitt 26–74° N, 32° W – 48° E; Koordinaten als [lon*100, lat*100, …] (0,01° genau),
   Punkte näher als 0,03° zusammengefasst. Hauptstädte und Länderkürzel stehen in tools/fahrtpdf.js. */
const fs = require('fs'), path = require('path'), [fl, fb] = process.argv.slice(2); if (!fl || !fb) { console.error('Pfade zu ne_50m_land.geojson und ne_50m_admin_0_boundary_lines_land.geojson angeben'); process.exit(1) }
const BOX = [26, 74, -32, 48], inb = c => c[1] >= BOX[0] && c[1] <= BOX[1] && c[0] >= BOX[2] && c[0] <= BOX[3];
const pack = (r, closed) => { if (!r.some(inb)) return null; const a = []; let lx = 1e9, ly = 1e9; for (const c of r) { if (Math.abs(c[0] - lx) < 0.03 && Math.abs(c[1] - ly) < 0.03) continue; lx = c[0]; ly = c[1]; a.push(Math.round(c[0] * 100), Math.round(c[1] * 100)) } return a.length >= (closed ? 8 : 4) ? a : null };
const land = [], bord = [];
for (const ft of JSON.parse(fs.readFileSync(fl, 'utf8')).features) { const g = ft.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; for (const p of polys) { const a = pack(p[0], true); if (a) land.push(a) } }
for (const ft of JSON.parse(fs.readFileSync(fb, 'utf8')).features) { const g = ft.geometry, lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates; for (const l of lines) { const a = pack(l, false); if (a) bord.push(a) } }
const out = path.join(__dirname, 'europakarte.json'); fs.writeFileSync(out, JSON.stringify({ src: 'Natural Earth 1:50m, gemeinfrei', land, bord }));
console.log('europakarte.json: ' + land.length + ' Küstenringe, ' + bord.length + ' Grenzlinien, ' + Math.round(fs.statSync(out).size / 1024) + ' kB');
