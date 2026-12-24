/* Städte fürs Admin-Dashboard (dashboard.html): macht aus einem Gebiet (0,5°) einen Namen – die nächste Stadt.
   Quelle: Natural Earth 1:10m populated places (gemeinfrei), GeoJSON aus github.com/nvkelso/natural-earth-vector.
   Aufruf: node tools/dashorte.js <ne_10m_populated_places_simple.geojson> → dashorte.js (eingecheckt; die GeoJSON-Datei nicht).
   Je Stadt: Name|Land (ISO-2)|Breite*100|Länge*100|Grösse (0–9, aus der Einwohnerzahl). */
const fs = require('fs'), path = require('path'), f = process.argv[2]; if (!f) { console.error('Pfad zu ne_10m_populated_places_simple.geojson angeben'); process.exit(1) }
const G = JSON.parse(fs.readFileSync(f, 'utf8')), out = [];
for (const ft of G.features) { const p = ft.properties, n = String(p.name || p.nameascii || '').replace(/[|;]/g, ' ').trim(); if (!n) continue;
  const iso = /^[A-Z]{2}$/.test(p.iso_a2 || '') ? p.iso_a2 : '', pop = +p.pop_max || 0, s = Math.max(0, Math.min(9, Math.round(Math.log10(Math.max(pop, 1000)) * 2 - 6)));
  out.push([n, iso, Math.round(p.latitude * 100), Math.round(p.longitude * 100), s].join('|')) }
fs.writeFileSync(path.join(__dirname, '..', 'dashorte.js'), '/* erzeugt von tools/dashorte.js – Natural Earth 1:10m populated places, gemeinfrei */\nwindow.DASH_ORTE=' + JSON.stringify(out.join(';')) + ';\n');
console.log('dashorte.js: ' + out.length + ' Städte');
