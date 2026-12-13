/* Täglicher Luftraum-Abgleich (GitHub Actions, 03:00 Uhr Schweizer Zeit):
   lädt die openAIP-Exporte (OpenAir v2) und schreibt airspace.json (Schweiz + Italien, Alpen) und airspace_eu.json (Gasballon Europa) neu.
   Sicherung: bricht ab und lässt die alten Dateien stehen, wenn ein Land fehlt oder deutlich weniger Zonen kommen als bisher.
   Aufruf: node tools/luftraum.js [--force]  (ohne --force läuft er nur, wenn es in Zürich gerade 3 Uhr ist – wegen Sommer-/Winterzeit) */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OA = require(path.join(ROOT, 'oa.js'));
const URL0 = c => 'https://s3.openaip.net/openaip-system-exports/' + c + '_asp_v2.txt';
const zh = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
const part = t => (zh.find(p => p.type === t) || {}).value;
const hour = +part('hour'), stand = part('year') + '-' + part('month') + '-' + part('day');
if (!process.argv.includes('--force') && hour !== 3) { console.log('Zürich ' + hour + ' Uhr – nicht 3 Uhr, nichts zu tun.'); process.exit(0) }

async function get(c) {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(URL0(c), { headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0' } }); if (r.ok) { const t = await r.text(); if (/^AC\s/m.test(t)) return t } }
    catch (e) {}
    await new Promise(r => setTimeout(r, 5000 * (k + 1)));
  }
  throw new Error('openAIP-Export ' + c + ' nicht erreichbar');
}
const load = async (cs, bb, maxF) => { let all = []; for (const c of cs) { const zp = OA.parse(await get(c)), z = zp.map(x => Object.assign(x, { cc: c.toUpperCase() })); all = all.concat(OA.compact(z, bb, maxF)); console.log(c, z.length, 'Zonen'); if (zp.warn && zp.warn.length) console.log('  ACHTUNG ' + c + ': ' + OA.warnTxt(zp.warn)) } return all };
const old = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) } catch (e) { return null } };
function enc(zones) { return zones.map(z => { const o = Object.assign({}, z), p = []; let x = 0, y = 0; for (const q of z.pts) { const X = Math.round(q[0] * 1000), Y = Math.round(q[1] * 1000); p.push(X - x, Y - y); x = X; y = Y } delete o.pts; delete o.b; o.p = p; return o }) }

(async () => {
  /* Alpenüberquerung: Zielgebiet Turin bis Udine, Startorte bis Filzmoos – darum mit Österreich und bis 14,2° O */
  const alp = await load(['ch', 'it', 'at'], [43.9, 48.3, 5.4, 14.2], 6300);
  const EU = ['ch', 'it', 'de', 'fr', 'at', 'nl', 'be', 'pl', 'cz', 'dk'];
  const eu = await load(EU, [34, 72, -12, 36], 7000);
  const oa = old('airspace.json'), oe = old('airspace_eu.json');
  if (oa && alp.length < oa.zones.length * 0.5) throw new Error('Alpen: nur ' + alp.length + ' Zonen statt ' + oa.zones.length + ' – alte Datei bleibt');
  if (oe && eu.length < oe.zones.length * 0.5) throw new Error('Europa: nur ' + eu.length + ' Zonen statt ' + oe.zones.length + ' – alte Datei bleibt');
  fs.writeFileSync(path.join(ROOT, 'airspace.json'), JSON.stringify({ stand, quelle: 'openAIP.net Data Exports (ch_asp_v2, it_asp_v2, at_asp_v2), CC BY-NC – täglich 03:00 aktualisiert', zones: alp }));
  fs.writeFileSync(path.join(ROOT, 'airspace_eu.json'), JSON.stringify({ stand, quelle: 'openAIP.net Data Exports (' + EU.join(', ') + '), CC BY-NC – täglich 03:00 aktualisiert', enc: 'd1000', zones: enc(eu) }));
  /* Browser-Zwischenspeicher (IndexedDB) über die Versionsmarke in index.html erneuern */
  const ip = path.join(ROOT, 'index.html'); let h = fs.readFileSync(ip, 'utf8');
  h = h.replace(/<meta name="airv" content="[^"]*">/, '<meta name="airv" content="' + stand + '-oa">'); fs.writeFileSync(ip, h);
  console.log('geschrieben: Alpen ' + alp.length + ', Europa ' + eu.length + ' Zonen, Stand ' + stand);
})().catch(e => { console.error(e.message || e); process.exit(1) });
