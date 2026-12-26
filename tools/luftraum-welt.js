/* E4: Lufträume je Land weltweit und Ländergrenzen für die Zuordnung Ort → Land. Läuft mit Netz als GitHub-Workflow «Welt-Daten» (von Hand starten).
   - Grenzen: Natural Earth 1:50 Mio. «Admin 0 – Countries» (gemeinfrei), vereinfacht (Douglas-Peucker 0,01°, Koordinaten auf 0,001° gerundet)
     → luftraum/laender.json {quelle, c:[{cc, n, p:[Ring [lon,lat]…]}]}.
   - Lufträume: openAIP-Export je Land (OpenAir v2, CC BY-NC 4.0, Erlaubnis des Eigentümers siehe docs/lizenzen.md) → luftraum/<cc>.json
     (Format wie airspace_eu.json, enc d1000) und luftraum/index.json {stand, quelle, laender:{CC:{n, z}}}.
     Länder ohne openAIP-Export fehlen im Index; die App meldet dann «Keine Luftraumdaten für … – Luftraum selbst prüfen».
   - Quelle austauschbar: SRC unten ersetzen (Funktion, die zu einem Land den OpenAir-Text liefert oder null).
   - Sicherung: bricht ab und lässt die alten Dateien stehen, wenn weniger als 50 Länder kommen oder ein Land deutlich weniger Zonen hat als bisher.
   Aufruf: node tools/luftraum-welt.js [CC …] [--grenzen CC,CC …] | --datei .github/welt-daten.txt
   (ohne Liste: alle Länder; bei einer Liste werden nur diese Länder erneuert, alle übrigen bleiben) */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'luftraum'), OA = require(path.join(ROOT, 'oa.js'));
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const SRC = { name: 'openAIP.net Data Exports', lic: 'CC BY-NC 4.0', url: c => 'https://s3.openaip.net/openaip-system-exports/' + c.toLowerCase() + '_asp_v2.txt' };
const UA = { headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } };
const stand = new Date().toISOString().slice(0, 10);
async function get(u, txt) { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, UA); if (r.status === 404) return null; if (r.ok) return txt ? r.text() : r.json() } catch (e) {} await new Promise(r => setTimeout(r, 4000 * (k + 1))) } throw new Error('nicht erreichbar: ' + u) }
function dp(P, eps) { if (P.length < 4) return P; const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = -1, md = 0; const [x1, y1] = P[a], [x2, y2] = P[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) { const d = Math.hypot(dx, dy) < 1e-9 ? Math.hypot(P[i][0] - x1, P[i][1] - y1) : Math.abs(dy * P[i][0] - dx * P[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { md = d; m = i } }
    if (md > eps && m > 0) { keep[m] = 1; st.push([a, m], [m, b]) } }
  return P.filter((_, i) => keep[i]) }
const r3 = v => Math.round(v * 1000) / 1000;
function enc(zones) { return zones.map(z => { const o = Object.assign({}, z), p = []; let x = 0, y = 0; for (const q of z.pts) { const X = Math.round(q[0] * 1000), Y = Math.round(q[1] * 1000); p.push(X - x, Y - y); x = X; y = Y } delete o.pts; delete o.b; o.p = p; return o }) }
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let argv = process.argv.slice(2), extra = [];
  const di = argv.indexOf('--datei'); if (di >= 0) { const t = fs.readFileSync(argv[di + 1], 'utf8'), L = k => ((t.match(new RegExp('^' + k + ':(.*)$', 'm')) || [])[1] || '').trim().split(/[\s,]+/).filter(Boolean); argv = L('luftraum'); extra = L('grenzen') }
  const gi = argv.indexOf('--grenzen'); if (gi >= 0) { extra = argv[gi + 1].split(','); argv.splice(gi, 2) }
  const want = argv.map(x => x.toUpperCase()), keep = want.length ? new Set(want.concat(extra.map(x => x.toUpperCase()))) : null;
  const ne = await get(NE), C = [];
  for (const f of ne.features) { const pr = {}; for (const k in f.properties || {}) pr[k.toUpperCase()] = f.properties[k]; const cc = [pr.ISO_A2_EH, pr.ISO_A2, pr.WB_A2].map(v => String(v || '').toUpperCase()).find(v => /^[A-Z]{2}$/.test(v)); if (!cc) continue;
    const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    const p = []; for (const poly of polys) for (const ring of poly) { const s = dp(ring, 0.01).map(q => [r3(q[0]), r3(q[1])]); if (s.length >= 4) p.push(s) }
    if (p.length && (!keep || keep.has(cc))) C.push({ cc, n: pr.NAME_DE || pr.NAME || cc, p }) }
  console.log('Natural Earth: ' + ne.features.length + ' Flächen, ' + C.length + ' übernommen' + (ne.features[0] ? ' (Felder z. B. ' + Object.keys(ne.features[0].properties || {}).slice(0, 8).join(',') + ')' : ''));
  if (C.length < (keep ? Math.min(keep.size, 10) : 150)) throw new Error('Natural Earth: nur ' + C.length + ' Länder – abgebrochen');
  /* Lauf mit Länderliste: die übrigen Länder der vorhandenen Datei bleiben. Ein Lauf nur für die USA (25.12.2026) hatte alle anderen gelöscht – die App kannte ausserhalb der USA kein Land mehr. */
  let da = []; try { da = JSON.parse(fs.readFileSync(path.join(OUT, 'laender.json'), 'utf8')).c || [] } catch (e) {}
  if (keep) for (const c of da) if (!C.some(x => x.cc === c.cc)) C.push(c);
  if (C.length < da.length * 0.9) throw new Error('laender.json: nur ' + C.length + ' statt ' + da.length + ' Länder – alte Datei bleibt');
  fs.writeFileSync(path.join(OUT, 'laender.json'), JSON.stringify({ stand, quelle: 'Natural Earth 1:50m Admin 0 (gemeinfrei), vereinfacht 0,01°', c: C }));
  const list = want.length ? want : [...new Set(C.map(c => c.cc))].sort();
  let old = null; try { old = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')) } catch (e) {}
  const idx = { stand, quelle: SRC.name + ', ' + SRC.lic, laender: {} }, files = {};
  for (const cc of list) { const t = await get(SRC.url(cc), true).catch(e => { console.log(cc, String(e.message)); return null });
    if (!t || !/^AC\s/m.test(t)) { console.log(cc, 'kein Export'); continue }
    const zp = OA.parse(t), z = OA.compact(zp.map(x => Object.assign(x, { cc })), [-90, 90, -180, 180], 7000);
    if (zp.warn && zp.warn.length) console.log('  ACHTUNG ' + cc + ': ' + OA.warnTxt(zp.warn));
    const o = old && old.laender && old.laender[cc]; if (o && z.length < o.z * 0.5) throw new Error(cc + ': nur ' + z.length + ' Zonen statt ' + o.z + ' – alte Dateien bleiben');
    files[cc] = { stand, quelle: SRC.name + ' (' + cc.toLowerCase() + '_asp_v2), ' + SRC.lic, enc: 'd1000', zones: enc(z) };
    idx.laender[cc] = { n: (C.find(c => c.cc === cc) || {}).n || cc, z: z.length }; console.log(cc, z.length, 'Zonen') }
  if (!want.length && Object.keys(files).length < 50) throw new Error('nur ' + Object.keys(files).length + ' Länder mit Luftraum – alte Dateien bleiben');
  for (const cc in files) fs.writeFileSync(path.join(OUT, cc.toLowerCase() + '.json'), JSON.stringify(files[cc]));
  if (want.length && old) idx.laender = Object.assign({}, old.laender, idx.laender);
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(idx));
  const kb = f => Math.round(fs.statSync(path.join(OUT, f)).size / 1024);
  console.log('geschrieben: ' + Object.keys(files).length + ' Länder, Stand ' + stand + ' · laender.json ' + kb('laender.json') + ' KB (' + C.length + ' Länder) · ' + Object.keys(files).map(cc => cc + ' ' + kb(cc.toLowerCase() + '.json') + ' KB').join(', '));
  const miss = list.filter(cc => !files[cc]); if (miss.length) console.log('ohne openAIP-Export: ' + miss.join(', '));
})().catch(e => { console.error(e.message || e); process.exit(1) });
