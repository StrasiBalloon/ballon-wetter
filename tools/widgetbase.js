/* Grundkarte fürs Widget-Kartenbild (lib/widget.js mapPng) aus basemap.json erzeugen: Seen, Gletscher, Landesgrenzen, grössere Orte.
   Aufruf: node tools/widgetbase.js  → lib/widgetbase.js (wird mit eingecheckt). Quelle: Natural Earth (gemeinfrei), wie basemap.json. */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const b = JSON.parse(fs.readFileSync(path.join(R, 'basemap.json'), 'utf8')), r3 = v => Math.round(v * 1000) / 1000;
const flat = list => list.map(f => f.p.flatMap(q => [r3(q[0]), r3(q[1])]));
const places = b.places.filter(p => p[3] >= 20000 || p[5] === 1).map(p => [p[0], r3(p[1]), r3(p[2]), p[3] || 0]);
const out = { lakes: flat(b.lakes), glaciers: flat(b.glaciers), border: flat(b.border), places };
fs.writeFileSync(path.join(R, 'lib/widgetbase.js'), '/* erzeugt von tools/widgetbase.js aus basemap.json (Natural Earth, gemeinfrei) – nicht von Hand ändern */\nexport const BASE = ' + JSON.stringify(out) + ';\n');
console.log('lib/widgetbase.js', fs.statSync(path.join(R, 'lib/widgetbase.js')).size, 'Byte,', places.length, 'Orte');
