/* Feines Gelände aus viewfinderpanoramas.org (Jonathan de Ferranti; Nutzung in Balloon Manager mit Erlaubnis laut David Strasmann, 17.12.2026 – docs/lizenzen.md).
   Quelle: HGT-Kacheln 1°×1° (Name nach der Südwestecke, big-endian int16, −32768 = keine Daten), gebündelt als ZIP je Kartenblatt (z. B. L32 = 44–48° N, 6–12° O):
     https://viewfinderpanoramas.org/dem3/<Blatt>.zip (3", 1201×1201) und https://viewfinderpanoramas.org/dem1/<Blatt>.zip (1", 3601×3601).
   Die Links stehen auf den Abdeckungskarten (Coverage map viewfinderpanoramas_org3.htm / _org1.htm); «discover» liest sie dort aus, statt sie zu raten.
   Ergebnis: je 1°-Kachel eine Paketdatei <Stufe>_<Kachel>.bin (Format: demv.js) – Stufe e = Europa 3", a = Alpen 1". Ablage als Anhänge der GitHub-Veröffentlichung
   «gelaende-v1» (Lauf «Gelände viewfinderpanoramas»), dazu dem_vfp/index.json im Repository.
   Aufrufe:  node tools/dem-vfp.js discover <links.json>
             node tools/dem-vfp.js build <hgt-Ordner> <e|a> <Ausgabe-Ordner>
             node tools/dem-vfp.js index <Ausgabe-Ordner> <dem_vfp/index.json> <tag>
             node tools/dem-vfp.js check <Ausgabe-Ordner>          (Prüfpunkte, Werte ins Protokoll)
             node tools/dem-vfp.js mfrom <Ordner mit a_/e_-Paketen> <Ausgabe-Ordner>   (Höchstwert-Kacheln m_ für die Fahrtsuche, ohne neuen Download)
             node tools/dem-vfp.js measure <Bericht.json> [Stichprobe-Ordner]          (Datenmenge Europa 1" gegen 3", Abschnitt «Messung»)
   Stufe m (Höchstwerte für die Fahrtsuche, 17.12.2026): je 1°-Kachel 400×400 Zellen zu 0,0025° (~280 m × 190 m), je Zelle der höchste feine Punkt (Ränder eingeschlossen),
   aus der feinsten vorhandenen Stufe (a vor e). Gleiches Paketformat (Kopf BMV1, K = 10), aber nur Teilstück 0 belegt = ganze Kachel (n = 400) – ein Abruf je Kachel.
   Daraus rechnet core.js die Korridor-Hülle (B.fcHull) für Fahrtsuche und Bewertung, ohne die ganzen 30/90-m-Punkte laden zu müssen. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), ROOT = path.join(__dirname, '..'), D = require(path.join(ROOT, 'demv.js'));
/* Gebiete: Europa-Kernraum 3" (Blätter K–N × 30–33 = 40–56° N, 6° W – 18° O), Alpen 1" (44–48° N, 5–17° O) */
const AREA = { e: { la: [40, 55], lo: [-6, 17], sheets: ['K30', 'K31', 'K32', 'K33', 'L30', 'L31', 'L32', 'L33', 'M30', 'M31', 'M32', 'M33', 'N30', 'N31', 'N32', 'N33'] },
  a: { la: [44, 47], lo: [5, 16], sheets: ['L31', 'L32', 'L33'] } };
/* DEM_GEBIET=europa (Auftrag David 17.12.: «Europa hochaufgelöst bauen»): ganz Europa 35–71° N, 11° W – 39° O, Stufe a = 1" überall wo vorhanden (Messung 17.12.2026:
   58 Blätter, 916 Kacheln, ~2,6 GB), Stufe e = 3" nur noch dort, wo 1" fehlt (vor allem östlich 30° O; 379 Kacheln, ~0,25 GB). Die Blätter kommen aus den Abdeckungskarten. */
const EUROPA = process.env.DEM_GEBIET === 'europa';
if (EUROPA) { AREA.e = { la: [35, 71], lo: [-11, 39], sheets: null }; AREA.a = { la: [35, 71], lo: [-11, 39], sheets: null } }
/* DEM_GEBIET=pyrenaeen (Auftrag David 27.12.2026): 1" für die Pyrenäen mit beiden Zielebenen (41–44° N, 3° W – 4° O); 3" ist dort schon vorhanden und bleibt als Rückfall */
if (process.env.DEM_GEBIET === 'pyrenaeen') AREA.a = { la: [41, 43], lo: [-3, 3], sheets: ['K30', 'K31'] };
const [, , mode, A1, A2, A3] = process.argv;
async function discover(out) {
  const res = {};
  for (const [k, u] of [['dem3', 'https://viewfinderpanoramas.org/Coverage%20map%20viewfinderpanoramas_org3.htm'], ['dem1', 'https://viewfinderpanoramas.org/Coverage%20map%20viewfinderpanoramas_org1.htm']]) {
    const r = await fetch(u, { headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (!r.ok) throw new Error(u + ': HTTP ' + r.status);
    const h = await r.text(), L = [...h.matchAll(/href\s*=\s*"([^"]+\.zip)"/gi)].map(m => m[1]); res[k] = {};
    for (const x of L) { const m = /\/([A-Z0-9-]+)\.zip$/i.exec(x); if (m) res[k][m[1].toUpperCase()] = x }
    console.log(k + ': ' + L.length + ' ZIP-Links, z. B. ' + L.slice(0, 3).join(' ')) }
  if (EUROPA) for (const [k, L] of [['dem3', 'e'], ['dem1', 'a']]) AREA[L].sheets = Object.keys(res[k]).filter(x => inEU(sheetBox(x))).sort();
  const need = { dem3: AREA.e.sheets, dem1: AREA.a.sheets };
  for (const k of Object.keys(need)) { const miss = need[k].filter(s => !res[k][s]); console.log(k + ' benötigt: ' + need[k].map(s => s + (res[k][s] ? '' : ' (fehlt)')).join(', ')); if (miss.length) console.log('  ohne Link: ' + miss.join(', ')) }
  fs.writeFileSync(out, JSON.stringify({ dem3: Object.fromEntries(AREA.e.sheets.filter(s => res.dem3[s]).map(s => [s, res.dem3[s]])), dem1: Object.fromEntries(AREA.a.sheets.filter(s => res.dem1[s]).map(s => [s, res.dem1[s]])) }, null, 1)) }
function readHgt(f) { const b = fs.readFileSync(f), S = Math.round(Math.sqrt(b.length / 2)); if (S * S * 2 !== b.length || (S !== 1201 && S !== 3601)) throw new Error(f + ': unerwartete Grösse ' + b.length);
  const z = new Int16Array(S * S); for (let i = 0; i < S * S; i++) z[i] = b.readInt16BE(2 * i); return { S, z } }
function pack(h) { const S = h.S, c = (S - 1) / D.K, n = c + 1, parts = [], off = []; let pos = D.HDR, voids = 0;
  for (let ci = 0; ci < D.K * D.K; ci++) { const i = Math.floor(ci / D.K), j = ci % D.K, r0 = (D.K - 1 - i) * c, c0 = j * c, z = new Int16Array(n * n); let all = true;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = h.z[(r0 + y) * S + c0 + x]; z[y * n + x] = v; if (v !== D.NODATA) all = false; else voids++ }
    off.push(pos); if (all) continue; const g = zlib.gzipSync(Buffer.from(D.encode(z, n)), { level: 9 }); parts.push(g); pos += g.length }
  off.push(pos); const hd = Buffer.alloc(D.HDR); hd.writeUInt32BE(0x424d5631, 0); hd.writeUInt16LE(n, 4); hd.writeUInt8(D.K, 6); off.forEach((o, k) => hd.writeUInt32LE(o, 8 + 4 * k));
  return { buf: Buffer.concat([hd].concat(parts)), n, voids } }
function build(dir, L, out) { const A = AREA[L]; fs.mkdirSync(out, { recursive: true }); let n = 0, bytes = 0;
  for (const f of fs.readdirSync(dir)) { const m = /^([NS])(\d\d)([EW])(\d\d\d)\.hgt$/i.exec(f); if (!m) continue; const la = (m[1].toUpperCase() === 'S' ? -1 : 1) * +m[2], lo = (m[3].toUpperCase() === 'W' ? -1 : 1) * +m[4];
    if (la < A.la[0] || la > A.la[1] || lo < A.lo[0] || lo > A.lo[1]) continue; const h = readHgt(path.join(dir, f)), want = L === 'a' ? 3601 : 1201;
    if (h.S !== want) { console.log(f + ': ' + h.S + ' Punkte statt ' + want + ' – übersprungen'); continue }
    if (L === 'e' && EUROPA && fs.existsSync(path.join(out, 'a_' + D.tileName(la, lo) + '.bin'))) continue;/* 1" vorhanden: 3" nicht nötig */
    const p = pack(h), t = D.tileName(la, lo); fs.writeFileSync(path.join(out, L + '_' + t + '.bin'), p.buf); n++; bytes += p.buf.length;
    let mn = 1e9, mx = -1e9; for (const v of h.z) if (v !== D.NODATA) { if (v < mn) mn = v; if (v > mx) mx = v }
    console.log(L + '_' + t + ': ' + (p.buf.length / 1048576).toFixed(2) + ' MB, ' + mn + '…' + mx + ' m' + (p.voids ? ', ' + p.voids + ' Lücken' : '')) }
  console.log(dir + ': ' + n + ' Kacheln, ' + (bytes / 1048576).toFixed(1) + ' MB') }
function index(out, file, tag) { const I = { ver: tag, src: 'Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti)', url: 'https://viewfinderpanoramas.org/dem3.html', stand: new Date().toISOString().slice(0, 10),
    k: D.K, e: { res: 3, n: 121, tiles: [], mb: 0 }, a: { res: 1, n: 361, tiles: [], mb: 0 }, m: { res: 9, n: D.MC, tiles: [], mb: 0 } }, H = require('crypto').createHash('sha1').update('2');
  for (const f of fs.readdirSync(out).sort()) { const m = /^([aem])_(\w+)\.bin$/.exec(f); if (!m) continue; I[m[1]].tiles.push(m[2]); if (m[1] === 'm') { const b = fs.readFileSync(path.join(out, f)); H.update(m[2]).update(zlib.gunzipSync(b.subarray(D.HDR))) } I[m[1]].mb += fs.statSync(path.join(out, f)).size / 1048576 }
  if (I.m.tiles.length) I.m.r = H.digest('hex').slice(0, 8);/* Stand der Höchstwerte: ändert die Abruf-Adresse (demv.js) */
  I.e.mb = +I.e.mb.toFixed(1); I.a.mb = +I.a.mb.toFixed(1); I.m.mb = +I.m.mb.toFixed(1); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(I));
  console.log('Verzeichnis: Europa 3" ' + I.e.tiles.length + ' Kacheln (' + I.e.mb + ' MB), Alpen/Pyrenäen 1" ' + I.a.tiles.length + ' Kacheln (' + I.a.mb + ' MB), Höchstwerte m ' + I.m.tiles.length + ' Kacheln (' + I.m.mb + ' MB)') }
/* Prüfpunkte: Gelände wie in der App (core.js mit den Paketen), dazu das bisherige Modellgelände (dem.json) zum Vergleich */
const PTS = [['Lützelflüh, Talboden (Emme)', 47.008, 7.692, 585], ['Langnau i. E., Talboden (Ilfis)', 46.9395, 7.7865, 673], ['Eggiwil, Talboden (Emme)', 46.8755, 7.7960, 740],
  ['Napf, Gipfel', 47.0046, 7.9396, 1408], ['Hohgant, Gipfel', 46.7844, 7.9019, 2197], ['Jungfraujoch, Sattel', 46.5474, 7.9845, 3466], ['Jungfrau, Gipfel', 46.5367, 7.9625, 4158],
  ['Lauterbrunnen, Talboden', 46.5934, 7.9091, 800], ['Bern-Belp, Flugplatz', 46.9141, 7.4997, 510],
  ['Aneto, Gipfel', 42.6311, 0.6572, 3404], ['Posets, Gipfel', 42.6547, 0.4353, 3369], ['Monte Perdido, Gipfel', 42.6756, 0.0342, 3348], ['Vignemale, Gipfel', 42.7739, -0.1472, 3298], ['Pica d’Estats, Gipfel', 42.6669, 1.3978, 3143], ['Canigou, Gipfel', 42.5189, 2.4567, 2784], ['Pau, Stadt', 43.2951, -0.3708, 200], ['Huesca, Stadt', 42.1401, -0.4089, 480]];
function check(out) { globalThis.window = globalThis; require(path.join(ROOT, 'core.js')); const B = globalThis.B; B.DEM.grids = JSON.parse(fs.readFileSync(path.join(ROOT, 'dem.json'), 'utf8')).grids;
  const old = PTS.map(p => [B.elev(p[1], p[2], false), B.terrMax(p[1], p[2])]);
  const tiles = new Set(); B.DEM.vfIdx = { a: new Set(), e: new Set() };
  for (const f of fs.readdirSync(out)) { const m = /^([ae])_(\w+)\.bin$/.exec(f); if (m) B.DEM.vfIdx[m[1]].add(m[2]) }
  for (const p of PTS) { const t = D.tileName(Math.floor(p[1]), Math.floor(p[2])); for (const L of ['a', 'e']) { if (!B.DEM.vfIdx[L].has(t) || tiles.has(L + t)) continue; if (L === 'e' && B.DEM.vfIdx.a.has(t)) continue; tiles.add(L + t);
      const buf = fs.readFileSync(path.join(out, L + '_' + t + '.bin')), h = D.header(buf), la = Math.floor(p[1]), lo = Math.floor(p[2]);
      for (let ci = 0; ci < 100; ci++) { const a = h.off[ci], b = h.off[ci + 1]; if (b <= a) continue; const z = D.decode(new Uint8Array(zlib.gunzipSync(buf.subarray(a, b))), h.n); B.DEM.vf.set(L + t + '/' + ci, Object.assign(D.chunkGeo(la, lo, ci, h.n), { z })) } } }
  console.log('Prüfpunkt | Soll | fein (Punkt) [Stufe] | tiefster ±300 m | höchster ±1200 m | Korridor-Hülle ±400 m | bisher Modellgelände | bisher Hülle terrMax');
  PTS.forEach((p, i) => { const f = B.vfVal(p[1], p[2]), hc = B.hullC(p[1], p[2], 400), pk = B.vfPeak(p[1], p[2], 1200), lw = B.vfPeak(p[1], p[2], 300, true), lv = B.vfLevel(p[1], p[2]), P = q => q ? Math.round(q.h) + ' m bei ' + q.lat.toFixed(4) + ', ' + q.lon.toFixed(4) : '–';
    console.log(p[0] + ' (' + p[1] + ', ' + p[2] + ') | ' + p[3] + ' m | ' + (f == null ? '–' : Math.round(f) + ' m') + ' [' + (lv || '–') + '] | ' + P(lw) + ' | ' + P(pk) + ' | ' +
      (hc == null ? '–' : Math.round(hc) + ' m') + ' | ' + (old[i][0] == null ? '–' : Math.round(old[i][0]) + ' m') + ' | ' + (old[i][1] == null ? '–' : Math.round(old[i][1]) + ' m')) }) }
/* Höchstwert-Kachel (Stufe m) aus einem Punktraster S×S (Zeile 0 = Nordrand) → Paket mit Teilstück 0 = ganze Kachel */
function cellMax(S, get) { const M = D.MC, q = (S - 1) / M, z = new Int16Array(M * M).fill(D.NODATA);
  for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) { let m = D.NODATA; for (let y = r * q; y <= (r + 1) * q; y++) for (let x = c * q; x <= (c + 1) * q; x++) { const v = get(y, x); if (v !== D.NODATA && v > m) m = v } z[r * M + c] = m }
  return z }
function packM(z) { const M = D.MC, g = zlib.gzipSync(Buffer.from(D.encode(z, M)), { level: 9 }), hd = Buffer.alloc(D.HDR); hd.writeUInt32BE(0x424d5631, 0); hd.writeUInt16LE(M, 4); hd.writeUInt8(D.K, 6);
  for (let k = 0; k <= D.K * D.K; k++) hd.writeUInt32LE(k === 0 ? D.HDR : D.HDR + g.length, 8 + 4 * k); return Buffer.concat([hd, g]) }
const packMh = h => packM(cellMax(h.S, (y, x) => h.z[y * h.S + x]));
/* aus einem a_/e_-Paket (Teilstücke mit gemeinsamem Rand) */
function unpack(buf) { const h = D.header(buf), n = h.n, c = n - 1, S = c * D.K + 1, all = new Int16Array(S * S).fill(D.NODATA);
  for (let ci = 0; ci < D.K * D.K; ci++) { const a = h.off[ci], b = h.off[ci + 1]; if (b <= a) continue; const z = D.decode(new Uint8Array(zlib.gunzipSync(buf.subarray(a, b))), n), i = Math.floor(ci / D.K), j = ci % D.K, r0 = (D.K - 1 - i) * c, c0 = j * c;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = z[y * n + x]; if (v !== D.NODATA) all[(r0 + y) * S + c0 + x] = v } }
  return { S, z: all } }
const mFromBin = buf => { const h = unpack(buf); return packM(cellMax(h.S, (y, x) => h.z[y * h.S + x])) };
/* Lücken der 1"-Kacheln aus der 3"-Kachel füllen (Pyrenäen 27.12.2026: N43E002/E003 haben Lücken über Land bis 1265 m, 3" ist dort vollständig) – sonst fehlte dort Gelände.
   Wert linear zwischen den vier 90-m-Punkten; fehlt einer davon, der höchste vorhandene. Rückgabe: Namen der geänderten Dateien. */
function fill(dir) { const ch = [];
  for (const f of fs.readdirSync(dir)) { const m = /^a_(\w+)\.bin$/.exec(f); if (!m) continue; const a = unpack(fs.readFileSync(path.join(dir, f))); let v = 0, w = 0; for (const x of a.z) if (x === D.NODATA) v++;
    if (!v) continue; const ef = path.join(dir, 'e_' + m[1] + '.bin'); if (!fs.existsSync(ef)) { console.log(f + ': ' + v + ' Lücken, keine 3"-Kachel zum Füllen'); continue }
    const e = unpack(fs.readFileSync(ef)), q = (a.S - 1) / (e.S - 1);
    for (let y = 0; y < a.S; y++) for (let x = 0; x < a.S; x++) { if (a.z[y * a.S + x] !== D.NODATA) continue; const y0 = Math.min(e.S - 2, Math.floor(y / q)), x0 = Math.min(e.S - 2, Math.floor(x / q)), fy = y / q - y0, fx = x / q - x0,
      P = [[e.z[y0 * e.S + x0], (1 - fy) * (1 - fx)], [e.z[y0 * e.S + x0 + 1], (1 - fy) * fx], [e.z[(y0 + 1) * e.S + x0], fy * (1 - fx)], [e.z[(y0 + 1) * e.S + x0 + 1], fy * fx]].filter(p => p[1] > 0), g = P.filter(p => p[0] !== D.NODATA);
      if (!g.length) continue; a.z[y * a.S + x] = Math.round(g.length === P.length ? g.reduce((s, p) => s + p[0] * p[1], 0) : Math.max(...g.map(p => p[0]))); w++ }
    if (w) { fs.writeFileSync(path.join(dir, f), pack(a).buf); ch.push(f) } console.log(f + ': ' + w + ' von ' + v + ' Lücken aus 3" gefüllt') }
  console.log('Lücken: ' + ch.length + ' Kacheln ergänzt'); return ch }
function mfrom(dir, out) { fs.mkdirSync(out, { recursive: true }); const T = new Map(); let n = 0, bytes = 0;
  for (const f of fs.readdirSync(dir)) { const m = /^([ae])_(\w+)\.bin$/.exec(f); if (!m) continue; if (m[1] === 'a' || !T.has(m[2])) T.set(m[2], f) }
  for (const [t, f] of [...T.entries()].sort()) { const b = mFromBin(fs.readFileSync(path.join(dir, f))); fs.writeFileSync(path.join(out, 'm_' + t + '.bin'), b); n++; bytes += b.length }
  console.log('Höchstwert-Kacheln m: ' + n + ', ' + (bytes / 1048576).toFixed(1) + ' MB') }
/* ---------- Messung: Datenmenge Europa (35–72° N, 11° W – 40° O) in 1" gegen 3" ----------
   Blätter 4°×6° (Buchstabe = Breitenband ab Äquator, Zahl = 6°-Zone wie UTM: 31 = 0–6° O). Alle Links von den Abdeckungskarten, Grösse je ZIP per HEAD,
   dann eine Stichprobe echt geladen und in unser Paketformat gepackt (a/e und m); Hochrechnung je Stufe über das Verhältnis Paket/ZIP der Stichprobe. */
const EU = { la: [35, 72], lo: [-11, 40] };
const sheetBox = s => { const m = /^([A-Z])(\d\d)$/.exec(s); if (!m) return null; const la = (m[1].charCodeAt(0) - 65) * 4, lo = (+m[2] - 31) * 6; return { la0: la, la1: la + 4, lo0: lo, lo1: lo + 6 } };
const inEU = b => b && b.la1 > EU.la[0] && b.la0 < EU.la[1] && b.lo1 > EU.lo[0] && b.lo0 < EU.lo[1];
async function head(u) { for (let k = 0; k < 4; k++) { try { const r = await fetch(u, { method: 'HEAD', headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (r.ok) return +r.headers.get('content-length') || 0; if (r.status === 404) return null } catch (e) {} await new Promise(z => setTimeout(z, 3000 * (k + 1))) } return null }
async function links() { const res = {};
  for (const [k, u] of [['dem3', 'https://viewfinderpanoramas.org/Coverage%20map%20viewfinderpanoramas_org3.htm'], ['dem1', 'https://viewfinderpanoramas.org/Coverage%20map%20viewfinderpanoramas_org1.htm']]) {
    const r = await fetch(u, { headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (!r.ok) throw new Error(u + ': HTTP ' + r.status); const h = await r.text(); res[k] = {};
    for (const m of h.matchAll(/href\s*=\s*"([^"]+\.zip)"/gi)) { const x = m[1], q = /\/([A-Z0-9-]+)\.zip$/i.exec(x); if (q) res[k][q[1].toUpperCase()] = new URL(x, u).href } }
  return res }
async function measure(out) { const L = await links(), R = { stand: new Date().toISOString().slice(0, 10), eu: EU, dem1: {}, dem3: {}, other1: [] };
  for (const k of ['dem1', 'dem3']) for (const [s, u] of Object.entries(L[k])) { const b = sheetBox(s); if (!b) { if (k === 'dem1') R.other1.push(s); continue } if (!inEU(b)) continue; R[k][s] = { u, zip: await head(u) } }
  console.log('Europa-Blätter mit Link: 1" ' + Object.keys(R.dem1).length + ', 3" ' + Object.keys(R.dem3).length + (R.other1.length ? '; 1"-Links ohne Blattnamen: ' + R.other1.join(' ') : ''));
  console.log('1"-Blätter: ' + Object.keys(R.dem1).sort().join(' '));
  fs.writeFileSync(out, JSON.stringify(R, null, 1)) }
/* Messung eines geladenen Blatts (HGT-Ordner): jede Kachel im Europa-Rahmen packen (a/e und m), nur die Grössen behalten → <sdir>/<art>_<Blatt>.json */
function sample(dir, sheet, kind, sdir) { const r = { sheet, kind, zip: 0, tiles: {} };
  try { r.zip = fs.statSync(path.join(sdir, sheet + '.zip')).size } catch (e) {}
  for (const x of fs.readdirSync(dir)) { const q = /^([NS])(\d\d)([EW])(\d\d\d)\.hgt$/i.exec(x); if (!q) continue; const la = (q[1].toUpperCase() === 'S' ? -1 : 1) * +q[2], lo = (q[3].toUpperCase() === 'W' ? -1 : 1) * +q[4];
    if (la < EU.la[0] || la >= EU.la[1] || lo < EU.lo[0] || lo >= EU.lo[1]) continue; let h; try { h = readHgt(path.join(dir, x)) } catch (e) { continue }
    if ((kind === 'dem1') !== (h.S === 3601)) continue; const p = pack(h), m = packMh(h); r.tiles[D.tileName(la, lo)] = [p.buf.length, m.length, p.voids] }
  fs.writeFileSync(path.join(sdir, kind + '_' + sheet + '.json'), JSON.stringify(r));
  const v = Object.values(r.tiles); console.log(kind + ' ' + sheet + ': ' + v.length + ' Kacheln, ZIP ' + (r.zip / 1048576).toFixed(0) + ' MB → Pakete ' + (v.reduce((a, b) => a + b[0], 0) / 1048576).toFixed(1) + ' MB, m ' + (v.reduce((a, b) => a + b[1], 0) / 1048576).toFixed(2) + ' MB') }
/* Zusammenfassung aller Messungen: je Kachel 1" wo vorhanden, sonst 3" */
function summary(sdir, out) { const T1 = {}, T3 = {}; let z1 = 0, z3 = 0;
  for (const f of fs.readdirSync(sdir)) { const m = /^(dem[13])_(\w+)\.json$/.exec(f); if (!m) continue; const r = JSON.parse(fs.readFileSync(path.join(sdir, f), 'utf8')); Object.assign(m[1] === 'dem1' ? T1 : T3, r.tiles); if (m[1] === 'dem1') z1 += r.zip; else z3 += r.zip }
  const MB = b => +(b / 1048576).toFixed(1), sum = (o, k) => Object.values(o).reduce((a, b) => a + b[k], 0), only3 = Object.keys(T3).filter(t => !T1[t]);
  const R = { stand: new Date().toISOString().slice(0, 10), rahmen: '35–72° N, 11° W – 40° O', zipMB: { dem1: MB(z1), dem3: MB(z3) },
    eins: { kacheln: Object.keys(T1).length, mb: MB(sum(T1, 0)), m_mb: MB(sum(T1, 1)), luecken: sum(T1, 2) },
    drei: { kacheln: Object.keys(T3).length, mb: MB(sum(T3, 0)), m_mb: MB(sum(T3, 1)) },
    gemischt: { kacheln_1: Object.keys(T1).length, kacheln_nur3: only3.length, mb: MB(sum(T1, 0) + only3.reduce((a, t) => a + T3[t][0], 0)), m_mb: MB(sum(T1, 1) + only3.reduce((a, t) => a + T3[t][1], 0)) },
    breiten1: [...new Set(Object.keys(T1).map(t => t.slice(0, 3)))].sort(), t1: Object.keys(T1).sort(), nur3: only3.sort() };
  fs.writeFileSync(out, JSON.stringify(R, null, 1));
  console.log('Europa 35–72° N, 11° W – 40° O:');
  console.log('  1" (30 m): ' + R.eins.kacheln + ' Kacheln, ' + R.eins.mb + ' MB Pakete (+ ' + R.eins.m_mb + ' MB Höchstwerte m), ZIP-Quelle ' + R.zipMB.dem1 + ' MB');
  console.log('  3" (90 m): ' + R.drei.kacheln + ' Kacheln, ' + R.drei.mb + ' MB Pakete (+ ' + R.drei.m_mb + ' MB m), ZIP-Quelle ' + R.zipMB.dem3 + ' MB');
  console.log('  gemischt (1" wo vorhanden, sonst 3"): ' + R.gemischt.kacheln_1 + ' + ' + R.gemischt.kacheln_nur3 + ' Kacheln, ' + R.gemischt.mb + ' MB + m ' + R.gemischt.m_mb + ' MB');
  console.log('  1"-Breitenbänder: ' + R.breiten1.join(' ')) }
module.exports = { pack, readHgt, AREA, cellMax, packM, packMh, mFromBin, unpack, fill, sheetBox };
if (require.main === module) (async () => {
  if (mode === 'discover') await discover(A1); else if (mode === 'build') build(A1, A2, A3); else if (mode === 'index') index(A1, A2, A3); else if (mode === 'check') check(A1);
  else if (mode === 'mfrom') mfrom(A1, A2); else if (mode === 'fill') fs.writeFileSync(A2, fill(A1).join('\n')); else if (mode === 'measure') await measure(A1, A2); else if (mode === 'sample') sample(A1, A2, A3, process.argv[6]); else if (mode === 'summary') summary(A1, A2);
  else { console.error('Aufruf: discover|build|index|check'); process.exit(2) }
})().catch(e => { console.error(String(e && e.stack || e)); process.exit(1) });
