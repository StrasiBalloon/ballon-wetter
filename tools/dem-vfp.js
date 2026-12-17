/* Feines Gelände aus viewfinderpanoramas.org (Jonathan de Ferranti; Nutzung in Balloon Manager mit Erlaubnis laut David Strasmann, 17.12.2026 – docs/lizenzen.md).
   Quelle: HGT-Kacheln 1°×1° (Name nach der Südwestecke, big-endian int16, −32768 = keine Daten), gebündelt als ZIP je Kartenblatt (z. B. L32 = 44–48° N, 6–12° O):
     https://viewfinderpanoramas.org/dem3/<Blatt>.zip (3", 1201×1201) und https://viewfinderpanoramas.org/dem1/<Blatt>.zip (1", 3601×3601).
   Die Links stehen auf den Abdeckungskarten (Coverage map viewfinderpanoramas_org3.htm / _org1.htm); «discover» liest sie dort aus, statt sie zu raten.
   Ergebnis: je 1°-Kachel eine Paketdatei <Stufe>_<Kachel>.bin (Format: demv.js) – Stufe e = Europa 3", a = Alpen 1". Ablage als Anhänge der GitHub-Veröffentlichung
   «gelaende-v1» (Lauf «Gelände viewfinderpanoramas»), dazu dem_vfp/index.json im Repository.
   Aufrufe:  node tools/dem-vfp.js discover <links.json>
             node tools/dem-vfp.js build <hgt-Ordner> <e|a> <Ausgabe-Ordner>
             node tools/dem-vfp.js index <Ausgabe-Ordner> <dem_vfp/index.json> <tag>
             node tools/dem-vfp.js check <Ausgabe-Ordner>          (Prüfpunkte, Werte ins Protokoll) */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), ROOT = path.join(__dirname, '..'), D = require(path.join(ROOT, 'demv.js'));
/* Gebiete: Europa-Kernraum 3" (Blätter K–N × 30–33 = 40–56° N, 6° W – 18° O), Alpen 1" (44–48° N, 5–17° O) */
const AREA = { e: { la: [40, 55], lo: [-6, 17], sheets: ['K30', 'K31', 'K32', 'K33', 'L30', 'L31', 'L32', 'L33', 'M30', 'M31', 'M32', 'M33', 'N30', 'N31', 'N32', 'N33'] },
  a: { la: [44, 47], lo: [5, 16], sheets: ['L31', 'L32', 'L33'] } };
const [, , mode, A1, A2, A3] = process.argv;
async function discover(out) {
  const res = {};
  for (const [k, u] of [['dem3', 'https://viewfinderpanoramas.org/Coverage%20map%20viewfinderpanoramas_org3.htm'], ['dem1', 'https://viewfinderpanoramas.org/Coverage%20map%20viewfinderpanoramas_org1.htm']]) {
    const r = await fetch(u, { headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (!r.ok) throw new Error(u + ': HTTP ' + r.status);
    const h = await r.text(), L = [...h.matchAll(/href\s*=\s*"([^"]+\.zip)"/gi)].map(m => m[1]); res[k] = {};
    for (const x of L) { const m = /\/([A-Z0-9-]+)\.zip$/i.exec(x); if (m) res[k][m[1].toUpperCase()] = x }
    console.log(k + ': ' + L.length + ' ZIP-Links, z. B. ' + L.slice(0, 3).join(' ')) }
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
    const p = pack(h), t = D.tileName(la, lo); fs.writeFileSync(path.join(out, L + '_' + t + '.bin'), p.buf); n++; bytes += p.buf.length;
    let mn = 1e9, mx = -1e9; for (const v of h.z) if (v !== D.NODATA) { if (v < mn) mn = v; if (v > mx) mx = v }
    console.log(L + '_' + t + ': ' + (p.buf.length / 1048576).toFixed(2) + ' MB, ' + mn + '…' + mx + ' m' + (p.voids ? ', ' + p.voids + ' Lücken' : '')) }
  console.log(dir + ': ' + n + ' Kacheln, ' + (bytes / 1048576).toFixed(1) + ' MB') }
function index(out, file, tag) { const I = { ver: tag, src: 'Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti)', url: 'https://viewfinderpanoramas.org/dem3.html', stand: new Date().toISOString().slice(0, 10),
    k: D.K, e: { res: 3, n: 121, tiles: [], mb: 0 }, a: { res: 1, n: 361, tiles: [], mb: 0 } };
  for (const f of fs.readdirSync(out).sort()) { const m = /^([ae])_(\w+)\.bin$/.exec(f); if (!m) continue; I[m[1]].tiles.push(m[2]); I[m[1]].mb += fs.statSync(path.join(out, f)).size / 1048576 }
  I.e.mb = +I.e.mb.toFixed(1); I.a.mb = +I.a.mb.toFixed(1); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(I));
  console.log('Verzeichnis: Europa 3" ' + I.e.tiles.length + ' Kacheln (' + I.e.mb + ' MB), Alpen 1" ' + I.a.tiles.length + ' Kacheln (' + I.a.mb + ' MB)') }
/* Prüfpunkte: Gelände wie in der App (core.js mit den Paketen), dazu das bisherige Modellgelände (dem.json) zum Vergleich */
const PTS = [['Lützelflüh, Talboden (Emme)', 47.008, 7.692, 585], ['Langnau i. E., Talboden (Ilfis)', 46.9395, 7.7865, 673], ['Eggiwil, Talboden (Emme)', 46.8755, 7.7960, 740],
  ['Napf, Gipfel', 47.0046, 7.9396, 1408], ['Hohgant, Gipfel', 46.7844, 7.9019, 2197], ['Jungfraujoch, Sattel', 46.5474, 7.9845, 3466], ['Jungfrau, Gipfel', 46.5367, 7.9625, 4158],
  ['Lauterbrunnen, Talboden', 46.5934, 7.9091, 800], ['Bern-Belp, Flugplatz', 46.9141, 7.4997, 510]];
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
module.exports = { pack, readHgt, AREA };
if (require.main === module) (async () => {
  if (mode === 'discover') await discover(A1); else if (mode === 'build') build(A1, A2, A3); else if (mode === 'index') index(A1, A2, A3); else if (mode === 'check') check(A1);
  else { console.error('Aufruf: discover|build|index|check'); process.exit(2) }
})().catch(e => { console.error(String(e && e.stack || e)); process.exit(1) });
