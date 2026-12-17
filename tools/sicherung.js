/* Sicherung prüfen und für das Zurückspielen vorbereiten (zur nächtlichen Sicherung, .github/workflows/sicherung.yml).
   Vorher entschlüsseln:  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in sicherung-JJJJ-MM-TT.ndjson.gz.enc -pass env:BACKUP_KEY | gunzip > sicherung.ndjson
   node tools/sicherung.js pruefen sicherung.ndjson          → Zahl der Einträge je Gruppe, Konten, Fahrten (keine Inhalte)
   node tools/sicherung.js wrangler sicherung.ndjson out.json → Datei für «npx wrangler kv bulk put out.json --namespace-id <ID>»
   Zurückspielen überschreibt gleichnamige Einträge im Speicher. Erst prüfen, dann bewusst entscheiden. */
const fs = require('fs');
function lies(f) {
  const z = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean), out = [];
  z.forEach((l, i) => { let e; try { e = JSON.parse(l) } catch (x) { throw new Error('Zeile ' + (i + 1) + ' ist kein JSON') }
    if (typeof e.k !== 'string' || typeof e.v !== 'string') throw new Error('Zeile ' + (i + 1) + ': Schlüssel oder Wert fehlt'); out.push(e) });
  return out;
}
function gruppe(k) { return k.startsWith('cfg:') ? k : k.slice(0, k.indexOf(':') + 1) }
function pruefen(E) {
  const g = {}; for (const e of E) g[gruppe(e.k)] = (g[gruppe(e.k)] || 0) + 1;
  const doppelt = E.length - new Set(E.map(e => e.k)).size;
  return { eintraege: E.length, konten: g['u:'] || 0, fahrten: g['trip:'] || 0, doppelt, gruppen: g };
}
function wrangler(E) {
  return E.map(e => { const o = { key: e.k, value: e.v }; if (e.m != null) o.metadata = e.m; if (e.x) o.expiration = e.x; return o });
}
module.exports = { lies, pruefen, wrangler, gruppe };
if (require.main === module) {
  const [, , cmd, f, out] = process.argv;
  if (!cmd || !f) { console.log('Aufruf: node tools/sicherung.js pruefen|wrangler <sicherung.ndjson> [out.json]'); process.exit(1) }
  const E = lies(f);
  if (cmd === 'pruefen') { const r = pruefen(E); console.log(JSON.stringify(r, null, 1)); process.exit(r.doppelt ? 1 : 0) }
  if (cmd === 'wrangler') { if (!out) { console.log('Ausgabedatei fehlt'); process.exit(1) } fs.writeFileSync(out, JSON.stringify(wrangler(E)), { mode: 0o600 }); console.log(E.length + ' Einträge nach ' + out) }
}
