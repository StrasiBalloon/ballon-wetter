/* Alpen-Gelände (Entscheid David 13.12.): feines Gelände für den ganzen Alpenbogen 43–49° N, 4–17° O als Kacheln dem_alpen/N46E007.json (1°×1°).
   Quelle: Copernicus DEM GLO-30 (30 m; mit RES=90 GLO-90), öffentliche Kacheln auf AWS Open Data (Buckets copernicus-dem-30m / -90m, ohne Schlüssel, registry.opendata.aws/copernicus-dem).
   GLO-30, weil GLO-90 spitze Gipfel um bis zu ~130 m zu tief zeigt (Dachstein 2868 statt 2995 m, Grossglockner 3668 statt 3798 m).
   Je Zelle 0,02° (wie dem.json, 50×50 je Kachel): z = Mittelwert, zx = höchster Wert aller 30-m-Punkte der Zelle (Int16, base64, little endian).
   Die App bildet daraus die Hülle wie bisher (±2 Zellen, höchster zx plus halbe Spanne). Reine Meerkacheln (keine Copernicus-Kachel) entfallen.
   Dazu Gipfelhöhen aus OpenStreetMap (Overpass, ODbL). Lizenzen: Copernicus DEM (Quellenangabe) und ODbL (docs/lizenzen.md). Läuft im Workflow «Alpen-Gelände» (braucht npm-Paket geotiff, Netz).
   Aufruf: node tools/alpen-gelaende.js [--nur N46E007,…] */
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'dem_alpen');
const LA = [43, 48], LO = [4, 16], D = 0.02, N = 50, p3 = n => String(n).padStart(3, '0');
const RES = process.env.RES === '90' ? 90 : 30, SRC = 'Copernicus DEM GLO-' + RES + ', AWS Open Data – produced using Copernicus WorldDEM-' + RES + ' © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-' + RES + '; Gipfelhöhen © OpenStreetMap-Mitwirkende (ODbL)';
const nur = (process.argv.find(a => a.startsWith('--nur=')) || '').slice(6).split(',').filter(Boolean);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) { for (let k = 0; k < 4; k++) { try { const r = await fetch(url); if (r.status === 404 || r.status === 403) return null; if (r.ok) return Buffer.from(await r.arrayBuffer()) } catch (e) {} await sleep(2000 * (k + 1)) } throw new Error('nicht erreichbar: ' + url) }
/* alle Gipfel des Gebiets in einer Abfrage (Overpass begrenzt viele Einzelabfragen); zwei öffentliche Server, Wartezeit bei Überlast */
let PK = null;
async function peaksAll() { const q = '[out:json][timeout:600][maxsize:536870912];node[natural=peak][ele](' + LA[0] + ',' + LO[0] + ',' + (LA[1] + 1) + ',' + (LO[1] + 1) + ');out;';
  for (let k = 0; k < 6; k++) for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) { try {
    const r = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } });
    if (r.ok) { const j = await r.json(); const L = j.elements.map(e => [e.lat, e.lon, parseFloat(String(e.tags.ele).replace(',', '.'))]).filter(p => isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]) && p[2] > 0 && p[2] < 4810); if (L.length < 1000) throw new Error('zu wenige Gipfel mit Koordinaten'); console.log(L.length + ' Gipfel aus OSM (' + host.split('/')[2] + ')'); return L } } catch (e) {} await sleep(30000) }
  throw new Error('Overpass nicht erreichbar – Gipfel fehlen, nichts geschrieben') }
async function peaks(la, lo) { if (!PK) PK = await peaksAll(); return PK.filter(p => p[0] >= la && p[0] < la + 1 && p[1] >= lo && p[1] < lo + 1) }
const b64 = a => Buffer.from(new Int16Array(a).buffer).toString('base64');
(async () => {
  const { fromArrayBuffer } = await import('geotiff'); PK = await peaksAll(); fs.mkdirSync(OUT, { recursive: true }); const tiles = []; let bytes = 0;
  for (let la = LA[0]; la <= LA[1]; la++) for (let lo = LO[0]; lo <= LO[1]; lo++) {
    const id = 'N' + la + 'E' + p3(lo); if (nur.length && !nur.includes(id)) continue;
    const nm = 'Copernicus_DSM_COG_' + (RES === 30 ? 10 : 30) + '_N' + la + '_00_E' + p3(lo) + '_00_DEM', buf = await get('https://copernicus-dem-' + RES + 'm.s3.amazonaws.com/' + nm + '/' + nm + '.tif');
    if (!buf) { console.log(id + ': keine Kachel (Meer)'); continue }
    bytes += buf.length; const tif = await fromArrayBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), img = await tif.getImage(), w = img.getWidth(), h = img.getHeight(), bb = img.getBoundingBox(), r = (await img.readRasters())[0];
    const la0 = Math.round(bb[1]), lo0 = Math.round(bb[0]), sum = new Float64Array(N * N), cnt = new Uint32Array(N * N), mx = new Float64Array(N * N).fill(-1e9);
    for (let py = 0; py < h; py++) { const lat = bb[3] - (py + 0.5) * (bb[3] - bb[1]) / h, y = Math.floor((lat - la0) / D); if (y < 0 || y >= N) continue;
      for (let px = 0; px < w; px++) { const v = r[py * w + px]; if (!isFinite(v) || v < -500 || v > 9000) continue; const lon = bb[0] + (px + 0.5) * (bb[2] - bb[0]) / w, x = Math.floor((lon - lo0) / D); if (x < 0 || x >= N) continue;
        const k = y * N + x; sum[k] += v; cnt[k]++; if (v > mx[k]) mx[k] = v } }
    /* Gipfel aus OpenStreetMap (natural=peak mit ele, ODbL): Copernicus zeigt spitze Gipfel bis ~120 m zu tief (Grossglockner 3675 statt 3798 m) – zx mindestens Gipfelhöhe */
    let np = 0; for (const p of await peaks(la0, lo0)) { const y = Math.floor((p[0] - la0) / D), x = Math.floor((p[1] - lo0) / D); if (y < 0 || x < 0 || y >= N || x >= N) continue; const k = y * N + x; if (cnt[k] && p[2] > mx[k] && p[2] < mx[k] + 800) { mx[k] = p[2]; np++ } }
    const z = [], zx = []; for (let k = 0; k < N * N; k++) { z.push(cnt[k] ? Math.round(sum[k] / cnt[k]) : 0); zx.push(cnt[k] ? Math.ceil(mx[k]) : 0) }
    const tid = 'N' + la0 + 'E' + p3(lo0); fs.writeFileSync(path.join(OUT, tid + '.json'), JSON.stringify({ lat0: +(la0 + D / 2).toFixed(3), lon0: +(lo0 + D / 2).toFixed(3), dlat: D, dlon: D, ny: N, nx: N, z: b64(z), zx: b64(zx) }));
    tiles.push(tid); console.log(tid + ': ' + w + '×' + h + ' Punkte, ' + np + ' Gipfel aus OSM, höchster Wert ' + Math.max(...zx) + ' m') }
  const old = nur.length && fs.existsSync(path.join(OUT, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')).tiles : [];
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ stand: new Date().toISOString().slice(0, 10), src: SRC, d: D, tiles: [...new Set(old.concat(tiles))].sort() }, null, 0));
  console.log(tiles.length + ' Kacheln geschrieben, ' + Math.round(bytes / 1048576) + ' MB Copernicus geladen');
})().catch(e => { console.error(String(e && e.message || e)); process.exit(1) });
