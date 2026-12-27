/* Feines Gelände ohne Browser (Überwachung, Widget, Tests): Höchstwert-Kacheln (Stufe m) und Teilstücke a/e aus einem Ordner oder übers Netz laden.
   Quelle der Pakete, der Reihe nach:
     1. Zwischenspeicher-Ordner DEM_CACHE (Standard ~/.cache/bm-dem/<Version>/, in den GitHub-Läufen mit actions/cache über Läufe hinweg behalten);
     2. Ballonmanager-Server (df.eu): DEM_SRV = Adresse bis vor <Version>/ (z. B. https://b-dev.balloonmanager.com/api/dem/), Schlüssel im Kopf X-BM-Dem-Key = DEM_KEY
        (GitHub-Secret, nie im Protokoll);
     3. Rückfall bis zum Umzug: Anhänge der GitHub-Veröffentlichung <Version> (öffentlich), Kopf + Teilstück per Range.
   Fehlt alles, bleibt DEM.mt leer → Fahrtsuche genau wie bisher (core.js). */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os'), D = require('../demv.js');
const realFetch = globalThis.fetch;/* vor tools/headless.js, das fetch für die App ersetzt */
const ROOT = path.join(__dirname, '..'), GH = 'https://github.com/StrasiBalloon/ballon-wetter/releases/download/';
const idx = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'dem_vfp/index.json'), 'utf8')) } catch (e) { return null } };
const cdir = ver => { const d = path.join(process.env.DEM_CACHE || path.join(os.homedir(), '.cache', 'bm-dem'), ver); fs.mkdirSync(d, { recursive: true }); return d };
async function get(u, hdr) { for (let k = 0; k < 3; k++) { try { const r = await realFetch(u, { headers: hdr, signal: AbortSignal.timeout(60000) }); if (r.status === 404) return null; if (r.ok || r.status === 206) return new Uint8Array(await r.arrayBuffer()) } catch (e) {} await new Promise(z => setTimeout(z, 2000 * (k + 1))) } return undefined }
/* ein Teilstück (gzip, wie /api/dem liefert): Ordner → Server → GitHub-Veröffentlichung */
async function chunk(ver, L, t, ci) {
  const I = L === 'm' ? idx() : null, rv = I && I.ver === ver && I.m && I.m.r || '';/* Stand der Höchstwert-Kacheln */
  const f = path.join(cdir(ver), L + '_' + t + '_' + ci + (rv && '_' + rv) + '.gz'); if (fs.existsSync(f)) return fs.readFileSync(f);
  let b;
  if (process.env.DEM_SRV) b = await get(process.env.DEM_SRV.replace(/\/?$/, '/') + ver + '/' + L + '/' + t + '/' + ci + (rv && '?r=' + rv), process.env.DEM_KEY ? { 'X-BM-Dem-Key': process.env.DEM_KEY } : {});
  if (b == null || b === undefined) { const src = GH + ver + '/' + L + '_' + t + '.bin', hf = path.join(cdir(ver), L + '_' + t + '_h' + (rv && '_' + rv));
    let h = fs.existsSync(hf) ? fs.readFileSync(hf) : await get(src, { Range: 'bytes=0-' + (D.HDR - 1) }); if (!h) return null; if (h.length > D.HDR) h = h.subarray(0, D.HDR); if (!fs.existsSync(hf)) fs.writeFileSync(hf, h);
    const H = D.header(h), a = H.off[ci], e = H.off[ci + 1]; if (e <= a) b = new Uint8Array(0); else { b = await get(src, { Range: 'bytes=' + a + '-' + (e - 1) }); if (!b) return null; if (b.length > e - a) b = b.subarray(a, e) } }
  fs.writeFileSync(f, b); return Buffer.from(b) }
/* Höchstwert-Kacheln im Rechteck in B.DEM.mt laden (lokaler Ordner dir mit m_*.bin geht vor) */
async function mBox(B, a, b, c, d, dir) { const I = idx(); if (!I || !I.m || !I.m.tiles) return 0; const have = new Set(I.m.tiles); let n = 0;
  for (let la = Math.floor(a); la <= Math.floor(b - 1e-9); la++) for (let lo = Math.floor(c); lo <= Math.floor(d - 1e-9); lo++) { const t = D.tileName(la, lo); if (B.DEM.mt.has(t) || !have.has(t)) continue;
    let g = null; if (dir && fs.existsSync(path.join(dir, 'm_' + t + '.bin'))) { const buf = fs.readFileSync(path.join(dir, 'm_' + t + '.bin')), H = D.header(buf); g = buf.subarray(H.off[0], H.off[1]) } else g = await chunk(I.ver, 'm', t, 0);
    if (!g || !g.length) continue; const z = D.decode(new Uint8Array(zlib.gunzipSync(g)), D.MC); B.DEM.mt.set(t, { z, la, lo, lv: {} }); n++ }
  if (n) B.DEM.ver++; return n }
/* direkt aus einem Ordner mit m_*.bin (Tests, Vergleiche) */
function mDir(B, dir) { let n = 0; for (const f of fs.readdirSync(dir)) { const m = /^m_(\w+)\.bin$/.exec(f); if (!m) continue; const buf = fs.readFileSync(path.join(dir, f)), H = D.header(buf);
  const la = (m[1][0] === 'S' ? -1 : 1) * +m[1].slice(1, 3), lo = (m[1][3] === 'W' ? -1 : 1) * +m[1].slice(4, 7); B.DEM.mt.set(m[1], { z: D.decode(new Uint8Array(zlib.gunzipSync(buf.subarray(H.off[0], H.off[1]))), D.MC), la, lo, lv: {} }); n++ }
  if (n) B.DEM.ver++; return n }
module.exports = { chunk, mBox, mDir, idx };
