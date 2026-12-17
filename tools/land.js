/* Land/Meer-Maske (land.json) aus Natural Earth 1:50m «land» abzüglich «lakes» (gemeinfrei) neu erzeugen.
   Raster 0,05°, Zeilen von Süden nach Norden, je Zeile Lauflängen (Wasser, Land, Wasser, …) ab dem westlichen Rand –
   genau das Format, das farcore.js (setLand/isLand/Inselregel) und dem Gelände-Werkzeug (dem-build.html) bekannt ist.
   Mitte jeder Zelle entscheidet (Punkt in Fläche, gerade-ungerade Regel). Ausdehnung: 34–72° N, 12° W–34° O (bis 72° N: Nordnorwegen, Lofoten, Vesterålen, Kola-Küste).
   Läuft mit Netz als GitHub-Workflow «Land-Maske» (Push auf dev bei Änderung von tools/land.js, oder von Hand); nutzt keine Nutzerdaten.
   Aufruf: node tools/land.js [--lat1 72] [--out land.json] [--land datei.geojson --lakes datei.geojson] */
const fs = require('fs'), path = require('path');
const ARG = process.argv.slice(2), opt = (k, d) => { const i = ARG.indexOf('--' + k); return i >= 0 ? ARG[i + 1] : d };
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const LAT0 = 34, LON0 = -12, LON1 = 34, D = 0.05, LAT1 = +opt('lat1', 72), OUT = opt('out', path.join(__dirname, '..', 'land.json'));
const NX = Math.round((LON1 - LON0) / D), NY = Math.round((LAT1 - LAT0) / D);
async function get(name, file) { if (file) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let k = 0; k < 3; k++) { try { const r = await fetch(BASE + name, { headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (r.ok) return await r.json() } catch (e) {} await new Promise(r => setTimeout(r, 2000 * (k + 1))) }
  throw new Error('Natural Earth ' + name + ' nicht erreichbar') }
/* Kanten aller Ringe (lon,lat), nur im Kartenausschnitt */
function edges(gj) { const E = []; for (const f of gj.features) { const g = f.geometry; if (!g) continue; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys) for (const ring of poly) for (let i = 0; i + 1 < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[i + 1]; if (y1 === y2) continue; if (Math.max(y1, y2) < LAT0 || Math.min(y1, y2) > LAT1) continue; E.push(y1 < y2 ? [x1, y1, x2, y2] : [x2, y2, x1, y1]) } } return E }
/* je Zeile: Schnittpunkte der Kante mit der Zellmitte, nach x sortiert; Zellen zwischen Paaren sind innen */
function rows(E) { const R = Array.from({ length: NY }, () => []); for (const [x1, y1, x2, y2] of E) { const r0 = Math.max(0, Math.ceil((y1 - LAT0) / D - 0.5)), r1 = Math.min(NY - 1, Math.ceil((y2 - LAT0) / D - 0.5) - 1);
    for (let r = r0; r <= r1; r++) { const y = LAT0 + (r + 0.5) * D; R[r].push(x1 + (y - y1) / (y2 - y1) * (x2 - x1)) } }
  return R.map(a => a.sort((p, q) => p - q)) }
function fill(X, nx) { const a = new Uint8Array(nx); for (let i = 0; i + 1 < X.length; i += 2) { const c0 = Math.max(0, Math.ceil((X[i] - LON0) / D - 0.5)), c1 = Math.min(nx - 1, Math.ceil((X[i + 1] - LON0) / D - 0.5) - 1); for (let c = c0; c <= c1; c++) a[c] = 1 } return a }
(async () => {
  const land = await get('ne_50m_land.geojson', opt('land')), lakes = await get('ne_50m_lakes.geojson', opt('lakes'));
  if (!opt('land') && (!land.features || land.features.length < 50)) throw new Error('Natural Earth land: zu wenige Flächen – abgebrochen');
  const RL = rows(edges(land)), RK = rows(edges(lakes)), out = []; let cells = 0;
  for (let r = 0; r < NY; r++) { const a = fill(RL[r], NX), k = fill(RK[r], NX); const s = []; let v = 0, n = 0;
    for (let c = 0; c < NX; c++) { const x = a[c] && !k[c] ? 1 : 0; cells += x; if (x !== v) { s.push(n); n = 0; v = x } n++ } s.push(n); out.push(s.join(',')) }
  if (!opt('land') && cells < 100000) throw new Error('Maske zu klein (' + cells + ' Landzellen) – abgebrochen');
  fs.writeFileSync(OUT, JSON.stringify({ src: 'Natural Earth 1:50m land und lakes (gemeinfrei)', lat0: LAT0, lon0: LON0, d: D, nx: NX, ny: NY, rle: out }));
  console.log('land.json: ' + NX + ' × ' + NY + ' Zellen, ' + cells + ' Landzellen, ' + (fs.statSync(OUT).size / 1024).toFixed(1) + ' kB, bis ' + LAT1 + '° N') })().catch(e => { console.error(e.message); process.exit(1) });
