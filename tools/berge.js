/* Berge für die Karte (Wunsch David 27.12.2026: «Mir fehlen die Berge, die Konturen»): Höhen für Schummerung und Höhenlinien über den Kartenkacheln (map.js), NUR Anzeige –
   die Rechnungen (B.DEM) lesen diese Dateien nicht. Quelle: Copernicus DEM GLO-90 (AWS Open Data, ohne Schlüssel), Mittelwert je Zelle 1/80° (~1,4 km), auf 10 m gerundet.
   Ablage berge/<Breite>_<Länge>.bin: Block 5°×5° (Südwestecke), 400×400 Zellen, Zeile 0 = Süden, Int16 little endian in 10 m, Rest = Wert − (links + unten − links-unten), gzip.
   berge/index.json {stand, src, d:80, b:5, n:400, t:[Blöcke]}. Läuft im Workflow «Berge Karte» (npm-Paket geotiff, Netz).
   Aufruf: node tools/berge.js [--nur=45_10,…]   Prüfung der Packung ohne Netz: require('./berge.js').{enc,dec} */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), OUT = path.join(__dirname, '..', 'berge');
const LA = [35, 60], LO = [-10, 30], S = 5, D = 80, N = S * D;
function enc(z) { const r = new Int16Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, l = x ? z[i - 1] : 0, u = y ? z[i - N] : 0, d = x && y ? z[i - N - 1] : 0; r[i] = z[i] - (l + u - d) } return zlib.gzipSync(Buffer.from(r.buffer), { level: 9 }) }
function dec(b) { const q = zlib.gunzipSync(b), r = new Int16Array(q.buffer.slice(q.byteOffset, q.byteOffset + q.length)), z = new Int16Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; z[i] = r[i] + (x ? z[i - 1] : 0) + (y ? z[i - N] : 0) - (x && y ? z[i - N - 1] : 0) } return z }
module.exports = { enc, dec, N, S, D };
if (require.main === module) (async () => {
  const { fromArrayBuffer } = await import('geotiff'), sleep = ms => new Promise(r => setTimeout(r, ms)), p2 = n => String(Math.abs(n)).padStart(2, '0'), p3 = n => String(Math.abs(n)).padStart(3, '0');
  const get = async u => { for (let k = 0; k < 5; k++) { try { const r = await fetch(u); if (r.status === 404 || r.status === 403) return null; if (r.ok) return await r.arrayBuffer() } catch (e) {} await sleep(2000 * (k + 1)) } throw new Error('nicht erreichbar: ' + u) };
  const nur = (process.argv.find(a => a.startsWith('--nur=')) || '').slice(6).split(',').filter(Boolean); fs.mkdirSync(OUT, { recursive: true }); let done = [], bytes = 0;
  for (let a = LA[0]; a < LA[1]; a += S) for (let o = LO[0]; o < LO[1]; o += S) { const id = a + '_' + o; if (nur.length && !nur.includes(id)) continue; const z = new Int16Array(N * N); let nt = 0;
    const one = async (la, lo) => { const nm = 'Copernicus_DSM_COG_30_' + (la < 0 ? 'S' : 'N') + p2(la) + '_00_' + (lo < 0 ? 'W' : 'E') + p3(lo) + '_00_DEM', buf = await get('https://copernicus-dem-90m.s3.amazonaws.com/' + nm + '/' + nm + '.tif'); if (!buf) return;
      const img = await (await fromArrayBuffer(buf)).getImage(), w = img.getWidth(), h = img.getHeight(), bb = img.getBoundingBox(), r = (await img.readRasters())[0], s = new Float64Array(D * D), c = new Uint32Array(D * D);
      for (let y = 0; y < h; y++) { const j = Math.floor((bb[3] - (y + .5) * (bb[3] - bb[1]) / h - la) * D); if (j < 0 || j >= D) continue; for (let x = 0; x < w; x++) { const i = Math.floor((bb[0] + (x + .5) * (bb[2] - bb[0]) / w - lo) * D), v = r[y * w + x]; if (i < 0 || i >= D || !(v > -500 && v < 9000)) continue; s[j * D + i] += v; c[j * D + i]++ } }
      for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) if (c[j * D + i]) z[((la - a) * D + j) * N + (lo - o) * D + i] = Math.max(0, Math.round(s[j * D + i] / c[j * D + i] / 10)); nt++ };
    const L = []; for (let la = a; la < a + S; la++) for (let lo = o; lo < o + S; lo++) L.push([la, lo]); await Promise.all([0, 1, 2, 3, 4].map(async () => { while (L.length) { const q = L.pop(); await one(q[0], q[1]) } }));
    if (!nt) { console.log(id + ': Meer'); continue } const b = enc(z); fs.writeFileSync(path.join(OUT, id + '.bin'), b); bytes += b.length; done.push(id); console.log(id + ': ' + nt + ' Kacheln, höchster Mittelwert ' + z.reduce((m, v) => v > m ? v : m, 0) * 10 + ' m, ' + Math.round(b.length / 1024) + ' kB') }
  const old = nur.length && fs.existsSync(path.join(OUT, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')).t : [];
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ stand: new Date().toISOString().slice(0, 10), src: 'Copernicus DEM GLO-90 © DLR e.V. 2010-2014 und © Airbus Defence and Space GmbH 2014-2018, bereitgestellt unter COPERNICUS durch die Europäische Union und die ESA', d: D, b: S, n: N, t: [...new Set(old.concat(done))].sort() }));
  console.log(done.length + ' Blöcke, ' + Math.round(bytes / 1024) + ' kB') })().catch(e => { console.error(String(e && e.message || e)); process.exit(1) });
