/* Auslieferungsordner dist/ für Cloudflare Pages (Build-Befehl «npm i --no-save esbuild@0.24 && node tools/build.js», Ausgabe «dist»):
   - nur Dateien, die der Browser braucht – keine Quellen für den Server (lib/, functions/ bleiben im Projekt, Pages nimmt sie von dort),
     keine Tests, Doku, Werkzeuge, Notizen, Schlüsselvorlagen;
   - Programmteile (*.js) verkleinert und Namen verkürzt (esbuild, falls installiert – sonst unverändert, mit Hinweis);
   - keine Source Maps. Die lesbare Quelle bleibt im Repository.
   Aufruf: node tools/build.js [--check]   (--check: nur prüfen, was ausgeliefert würde) */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), R = path.join(__dirname, '..'), OUT = process.env.BUILD_OUT || path.join(R, 'dist');
const SKIP = /^(docs|test|tools|lib|functions|server-php|node_modules|dist|\.git|\.github)(\/|$)|^(README\.md|CLAUDE\.md|EINRICHTUNG-BALLOONMANAGER\.md|LIESMICH\.txt|package\.json|package-lock\.json|schluessel\.js|dem-build\.html|wrangler\.toml|LICENSE)$|\.map$|(^|\/)\./;
function walk(d, rel, out) { for (const f of fs.readdirSync(d)) { const r = rel ? rel + '/' + f : f; if (SKIP.test(r)) continue; const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p, r, out); else out.push(r) } return out }
const files = walk(R, '', []);
if (process.argv.includes('--check')) { console.log(files.length + ' Dateien würden ausgeliefert'); process.exit(0) }
let esb = null; try { esb = require('esbuild') } catch (e) { console.log('Hinweis: esbuild nicht installiert – Programmteile werden unverändert ausgeliefert (npm i --no-save esbuild)') }
fs.rmSync(OUT, { recursive: true, force: true });
let n = 0, saved = 0;
for (const f of files) {
  const src = path.join(R, f), dst = path.join(OUT, f); fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (esb && /\.js$/.test(f) && !/^(sw|landing\/landing)\.js$/.test(f)) {
    const code = fs.readFileSync(src, 'utf8'), r = esb.transformSync(code, { minify: true, target: 'es2020', legalComments: 'none', charset: 'utf8' });
    fs.writeFileSync(dst, '/* © Balloon Manager – alle Rechte vorbehalten */\n' + r.code); saved += code.length - r.code.length; n++;
  } else fs.copyFileSync(src, dst);
}
/* T-06: Inhaltskennung an Programmteile und Stile hängen (src="app.js?v=1a2b3c4d"), feste Daten über <meta name="datav">. Der Service Worker hält
   Dateien mit ?v= unveränderlich fest (kein Nachfragen je Start); eine geänderte Datei bekommt eine neue Kennung, die stets frisch geladene
   HTML-Seite verweist darauf – niemand bleibt auf alten Dateien hängen. Gerechnet aus dem ausgelieferten Inhalt, also nie vergessen. */
const hashOf = f => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 10) } catch (e) { return null } };
const DATA = ['dem.json', 'dem_eu.json', 'basemap.json', 'basemap_eu.json', 'osm_ch.json'];
let stamped = 0;
for (const f of files.filter(f => /\.html$/.test(f))) {
  const dst = path.join(OUT, f), dir = path.dirname(f); let h = fs.readFileSync(dst, 'utf8');
  h = h.replace(/(<script\b[^>]*\bsrc=|<link\b[^>]*\bhref=)"([^":?#]+\.(?:js|css))"/g, (m, a, u) => { const rel = path.posix.normalize(u.startsWith('/') ? u.slice(1) : path.posix.join(dir === '.' ? '' : dir, u)); if (u === 'sw.js' || rel === 'sw.js') return m; const v = hashOf(rel); if (!v) return m; stamped++; return a + '"' + u + '?v=' + v + '"' });
  if (f === 'index.html') { const dv = DATA.map(d => { const v = hashOf(d); return v ? d + ':' + v : null }).filter(Boolean).join(';'); h = h.replace(/<meta name="datav"[^>]*>/, '').replace(/<head>/, '<head><meta name="datav" content="' + dv + '">') }
  fs.writeFileSync(dst, h) }
console.log('dist/: ' + stamped + ' Verweise mit Inhaltskennung');
console.log('dist/: ' + files.length + ' Dateien' + (esb ? ', ' + n + ' Programmteile verkleinert (−' + Math.round(saved / 1024) + ' KB)' : ''));
