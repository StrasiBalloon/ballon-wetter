/* E5: Datensätze der Gebirge für die Gebirgsüberquerung (gebirge/<id>.json). Läuft mit Netz als Workflow «Welt-Daten» (Zeile «gebirge:» in .github/welt-daten.txt).
   Inhalt je Gebirge – nur Gelände, Geometrie und Länder, KEINE Fachregeln (Föhn, Mindesthöhen, Saison, Start-/Landegebiete: docs/gebirge-fragen.md):
   - dem: Copernicus DEM 90 m über Open-Meteo Elevation (mit OM_KEY über den Kundenzugang), Punktwerte im Raster d° (Int16, base64).
   - crest: Hauptkamm, aus dem Gelände abgeleitet: je Längengrad (Achse «ew») bzw. Breitengrad («ns») der höchste Punkt des über ±0,1° geglätteten
     Geländes, als Linie in der angegebenen Reihenfolge. Abgrenzung der Abschnitte (Kästen unten) durch Claude – vom Eigentümer zu prüfen.
   - peaks/passes: OpenStreetMap (Overpass, ODbL) natural=peak / mountain_pass mit Höhe, je höchstens 60; fehlt Overpass, leer.
   Aufruf: OM_KEY=… node tools/gebirge.js [id …] | --datei .github/welt-daten.txt   (Schlüssel nie ins Protokoll) */
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'gebirge');
const G = {
  pyrenaeen: { n: { de: 'Pyrenäen', en: 'Pyrenees', fr: 'Pyrénées' }, bb: [41.6, 43.8, -2.4, 3.4], d: 0.02, laender: ['ES', 'FR', 'AD'], seg: [{ ax: 'ew', a: [-1.8, 3.2], b: [42.2, 43.2] }] },
  tatra: { n: { de: 'Tatra', en: 'Tatra Mountains', fr: 'Tatras' }, bb: [48.8, 49.7, 19.0, 20.9], d: 0.01, laender: ['SK', 'PL'], seg: [{ ax: 'ew', a: [19.5, 20.4], b: [49.1, 49.3] }] },
  karpaten: { n: { de: 'Karpaten', en: 'Carpathians', fr: 'Carpates' }, bb: [44.4, 50.2, 17.5, 27.5], d: 0.03, laender: ['SK', 'PL', 'CZ', 'HU', 'UA', 'RO', 'RS'],
    seg: [{ ax: 'ew', a: [18.6, 22.6], b: [48.6, 49.6] }, { ax: 'ns', a: [48.4, 45.7], b: [23.0, 26.6] }, { ax: 'ew', a: [25.6, 22.4], b: [45.2, 45.8] }] },
  skandinavien: { n: { de: 'Skandinavisches Gebirge', en: 'Scandinavian Mountains', fr: 'Alpes scandinaves' }, bb: [58.0, 71.2, 4.5, 31.5], d: 0.05, laender: ['NO', 'SE', 'FI'],
    seg: [{ ax: 'ns', a: [59.0, 63.5], b: [6.5, 12.5] }, { ax: 'ns', a: [63.5, 69.5], b: [12.0, 20.0] }] }
};
const KEY = process.env.OM_KEY || '', HOST = KEY ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function elev(la, lo) { const q = new URLSearchParams({ latitude: la.join(','), longitude: lo.join(',') }); if (KEY) q.set('apikey', KEY);
  for (let k = 0; k < 5; k++) { try { const r = await fetch(HOST + '/v1/elevation?' + q, { headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (r.ok) { const j = await r.json(); if (j.elevation && j.elevation.length === la.length && j.elevation.every(v => v != null && isFinite(v))) return j.elevation }
      if (r.status === 429) { await sleep(65000); continue } } catch (e) {} await sleep(3000 * (k + 1)) }
  throw new Error('Open-Meteo Elevation nicht erreichbar (Status ohne Adresse, Schlüssel bleibt geheim)') }
async function overpass(bb, tag) { const q = '[out:json][timeout:60];node[' + tag + '][ele](' + bb[0] + ',' + bb[2] + ',' + bb[1] + ',' + bb[3] + ');out;';
  try { const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'Balloon-Manager-Daten/1.0' } }); if (!r.ok) return [];
    const j = await r.json(); return j.elements.map(e => [e.tags['name:de'] || e.tags.name || '', +e.lat.toFixed(4), +e.lon.toFixed(4), Math.round(parseFloat(String(e.tags.ele).replace(',', '.')))]).filter(x => x[0] && isFinite(x[3])).sort((a, b) => b[3] - a[3]).slice(0, 60) } catch (e) { return [] } }
function crest(D, seg) { const at = (la, lo) => { const y = Math.round((la - D.lat0) / D.dlat), x = Math.round((lo - D.lon0) / D.dlon); return y < 0 || x < 0 || y >= D.ny || x >= D.nx ? null : D.z[y * D.nx + x] };
  const sm = (la, lo) => { let s = 0, n = 0; for (let a = -0.1; a <= 0.1001; a += 0.05) for (let b = -0.1; b <= 0.1001; b += 0.05) { const v = at(la + a, lo + b); if (v != null) { s += v; n++ } } return n ? s / n : null };
  const L = []; for (const s of seg) { const st = s.ax === 'ew' ? D.dlon : D.dlat, dir = s.a[1] >= s.a[0] ? 1 : -1;
    for (let u = s.a[0]; dir > 0 ? u <= s.a[1] + 1e-9 : u >= s.a[1] - 1e-9; u += dir * Math.max(st, 0.05)) { let best = null, bv = -1e9;
      for (let w = s.b[0]; w <= s.b[1] + 1e-9; w += st) { const v = s.ax === 'ew' ? sm(w, u) : sm(u, w); if (v != null && v > bv) { bv = v; best = w } }
      if (best != null) L.push(s.ax === 'ew' ? [+u.toFixed(3), +best.toFixed(3)] : [+best.toFixed(3), +u.toFixed(3)]) } }
  /* glätten (gleitendes Mittel über 5 Punkte) gegen Sprünge zwischen Nebenkämmen */
  return L.map((p, i) => { const W = L.slice(Math.max(0, i - 2), i + 3); return [+(W.reduce((a, q) => a + q[0], 0) / W.length).toFixed(3), +(W.reduce((a, q) => a + q[1], 0) / W.length).toFixed(3)] }) }
(async () => {
  /* Kommerzielle Nutzung: nur über den Kundenzugang. Ohne Schlüssel nicht auf den freien Zugang ausweichen. */
  if (!KEY) throw new Error('OM_KEY fehlt – das Geheimnis OM_KEY muss in den Repository-Einstellungen (Actions secrets) gesetzt sein. Gebirgs-Datensätze nicht erzeugt.');
  let ids = process.argv.slice(2); const di = ids.indexOf('--datei'); if (di >= 0) { const t = fs.readFileSync(ids[di + 1], 'utf8'); ids = ((t.match(/^gebirge:(.*)$/m) || [])[1] || '').trim().split(/[\s,]+/).filter(Boolean) }
  if (!ids.length) ids = Object.keys(G); fs.mkdirSync(OUT, { recursive: true });
  for (const id of ids) { const c = G[id]; if (!c) { console.log(id, 'unbekannt'); continue }
    const D = { lat0: c.bb[0], lon0: c.bb[2], dlat: c.d, dlon: +(c.d * 1.5).toFixed(4) }; D.ny = Math.round((c.bb[1] - c.bb[0]) / D.dlat) + 1; D.nx = Math.round((c.bb[3] - c.bb[2]) / D.dlon) + 1;
    const N = D.ny * D.nx; D.z = new Int16Array(N); const t0 = Date.now();
    for (let q = 0; q < N; q += 100) { const la = [], lo = []; for (let p = q; p < Math.min(N, q + 100); p++) { la.push((D.lat0 + Math.floor(p / D.nx) * D.dlat).toFixed(4)); lo.push((D.lon0 + (p % D.nx) * D.dlon).toFixed(4)) }
      const e = await elev(la, lo); e.forEach((v, k) => D.z[q + k] = Math.round(v)); if ((q / 100) % 200 === 0) console.log(id, Math.round(100 * q / N) + ' %'); if (!KEY) await sleep(700) }
    const cr = crest(D, c.seg), peaks = await overpass(c.bb, 'natural=peak'), passes = await overpass(c.bb, 'mountain_pass=yes');
    const o = { id, n: c.n, bb: c.bb, laender: c.laender, stand: new Date().toISOString().slice(0, 10),
      quelle: 'Gelände: Copernicus DEM GLO-90 über Open-Meteo Elevation (Punktwerte alle ' + c.d + '°); Gipfel/Pässe: © OpenStreetMap-Mitwirkende (ODbL); Hauptkamm aus dem Gelände abgeleitet (höchster Punkt je Achsenschritt, geglättet) – ungeprüft',
      dem: { lat0: D.lat0, lon0: D.lon0, dlat: D.dlat, dlon: D.dlon, ny: D.ny, nx: D.nx, b64: Buffer.from(D.z.buffer).toString('base64') }, crest: cr, peaks, passes, regeln: null };
    fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(o));
    console.log(id + ': ' + N + ' Punkte, ' + cr.length + ' Kammpunkte, ' + peaks.length + ' Gipfel, ' + passes.length + ' Pässe, ' + Math.round(fs.statSync(path.join(OUT, id + '.json')).size / 1024) + ' KB, ' + Math.round((Date.now() - t0) / 1000) + ' s') }
})().catch(e => { console.error(String(e.message || e)); process.exit(1) });
