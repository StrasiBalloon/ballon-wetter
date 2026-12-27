/* Gelände der Pyrenäen für die Gebirgsüberquerung: gebirge/pyrenaeen.json. Gleiche Quelle und gleiche Rechnung wie das Alpen-Gelände (tools/alpen-gelaende.js):
   Copernicus DEM GLO-30 (AWS Open Data, ohne Schlüssel), je Zelle 0,02° z = Mittelwert, zx = höchster 30-m-Wert, mindestens die Gipfelhöhe aus OpenStreetMap (ODbL).
   Dazu der Hauptkamm: je 0,05° Länge der höchste Punkt des geglätteten Geländes nahe der Wasserscheide, geglättet – nur für die Frage «welche Seite».
   Läuft im Workflow «Pyrenäen-Gelände» (npm-Paket geotiff, Netz). Aufruf: node tools/pyr-gelaende.js */
const fs = require('fs'), path = require('path'), OUT = path.join(__dirname, '..', 'gebirge');
const BB = [41, 44, -2.5, 3.4], D = 0.02, N = 50, NY = Math.round((BB[1] - BB[0]) / D), NX = Math.round((BB[3] - BB[2]) / D), lat0 = +(BB[0] + D / 2).toFixed(3), lon0 = +(BB[2] + D / 2).toFixed(3);
const SRC = 'Copernicus DEM GLO-30, AWS Open Data – produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved; Gipfelhöhen © OpenStreetMap-Mitwirkende (ODbL)';
const sleep = ms => new Promise(r => setTimeout(r, ms)), p3 = n => String(Math.abs(n)).padStart(3, '0');
async function get(url) { for (let k = 0; k < 4; k++) { try { const r = await fetch(url); if (r.status === 404 || r.status === 403) return null; if (r.ok) return Buffer.from(await r.arrayBuffer()) } catch (e) {} await sleep(2000 * (k + 1)) } throw new Error('nicht erreichbar: ' + url) }
async function peaks() { const q = '[out:json][timeout:300];node[natural=peak][ele](' + BB[0] + ',' + BB[2] + ',' + BB[1] + ',' + BB[3] + ');out;';
  for (let k = 0; k < 6; k++) for (const h of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) { try { const r = await fetch(h, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } });
      if (r.ok) { const L = (await r.json()).elements.map(e => [e.lat, e.lon, parseFloat(String(e.tags.ele).replace(',', '.'))]).filter(p => p.every(isFinite) && p[2] > 0 && p[2] < 3410); if (L.length < 1000) throw 0; return L } } catch (e) {} await sleep(30000) }
  throw new Error('Overpass nicht erreichbar – Gipfel fehlen, nichts geschrieben') }
const b64 = a => Buffer.from(new Int16Array(a).buffer).toString('base64');
(async () => {
  const { fromArrayBuffer } = await import('geotiff'), PK = await peaks(), n = NY * NX, sum = new Float64Array(n), cnt = new Uint32Array(n), mx = new Float64Array(n).fill(-1e9); console.log(PK.length + ' Gipfel aus OSM');
  for (let la = Math.floor(BB[0]); la < BB[1]; la++) for (let lo = Math.floor(BB[2]); lo < BB[3]; lo++) {
    const nm = 'Copernicus_DSM_COG_10_N' + la + '_00_' + (lo < 0 ? 'W' : 'E') + p3(lo) + '_00_DEM', buf = await get('https://copernicus-dem-30m.s3.amazonaws.com/' + nm + '/' + nm + '.tif'); if (!buf) { console.log(nm + ': keine Kachel (Meer)'); continue }
    const img = await (await fromArrayBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length))).getImage(), w = img.getWidth(), h = img.getHeight(), bb = img.getBoundingBox(), r = (await img.readRasters())[0]; let m = 0;
    for (let py = 0; py < h; py++) { const y = Math.floor((bb[3] - (py + .5) * (bb[3] - bb[1]) / h - BB[0]) / D); if (y < 0 || y >= NY) continue;
      for (let px = 0; px < w; px++) { const v = r[py * w + px]; if (!isFinite(v) || v < -500 || v > 9000) continue; const x = Math.floor((bb[0] + (px + .5) * (bb[2] - bb[0]) / w - BB[2]) / D); if (x < 0 || x >= NX) continue; const k = y * NX + x; sum[k] += v; cnt[k]++; if (v > mx[k]) mx[k] = v; if (v > m) m = v } }
    console.log(nm + ': ' + w + '×' + h + ', höchster Wert ' + Math.round(m) + ' m') }
  let np = 0; for (const p of PK) { const y = Math.floor((p[0] - BB[0]) / D), x = Math.floor((p[1] - BB[2]) / D), k = y * NX + x; if (y < 0 || x < 0 || y >= NY || x >= NX) continue; if (cnt[k] && p[2] > mx[k] && p[2] < mx[k] + 800) { mx[k] = p[2]; np++ } }
  const z = [], zx = []; for (let k = 0; k < n; k++) { z.push(cnt[k] ? Math.round(sum[k] / cnt[k]) : 0); zx.push(cnt[k] ? Math.ceil(mx[k]) : 0) }
  const at = (la, lo) => z[Math.round((la - lat0) / D) * NX + Math.round((lo - lon0) / D)], sm = (la, lo) => { let s = 0, c = 0; for (let a = -.1; a <= .1001; a += .04) for (let b = -.1; b <= .1001; b += .04) { const v = at(la + a, lo + b); if (v != null) { s += v; c++ } } return s / c };
  const mid = lo => lo < -1.2 ? 43.05 : lo < 0 ? 42.85 : lo < 1 ? 42.72 : lo < 2 ? 42.6 : 42.45, L = [];
  for (let lo = -1.7; lo <= 3.0501; lo += .05) { let b = null, v = -1; for (let la = mid(lo) - .25; la <= mid(lo) + .25; la += .02) { const e = sm(la, lo); if (e > v) { v = e; b = la } } L.push([+lo.toFixed(3), b]) }
  const crest = L.map((p, i) => { const W = L.slice(Math.max(0, i - 2), i + 3); return [p[0], +(W.reduce((a, q) => a + q[1], 0) / W.length).toFixed(3)] });
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'pyrenaeen.json'), JSON.stringify({ id: 'pyrenaeen', n: { de: 'Pyrenäen', en: 'Pyrenees', fr: 'Pyrénées' }, bb: BB, laender: ['ES', 'FR', 'AD'], stand: new Date().toISOString().slice(0, 10), quelle: SRC, dem: { lat0, lon0, dlat: D, dlon: D, ny: NY, nx: NX, b64: b64(z), zx: b64(zx) }, crest }));
  console.log(NY + '×' + NX + ' Zellen, ' + np + ' Gipfel höher als Copernicus, höchster Wert ' + Math.max(...zx) + ' m, ' + Math.round(fs.statSync(path.join(OUT, 'pyrenaeen.json')).size / 1024) + ' kB')
})().catch(e => { console.error(String(e && e.message || e)); process.exit(1) });
