/* Auslieferungsordner dist/ für Cloudflare Pages (Build-Befehl «npm i --no-save esbuild@0.24 && node tools/build.js», Ausgabe «dist»):
   - nur Dateien, die der Browser braucht – keine Quellen für den Server (lib/, functions/ bleiben im Projekt, Pages nimmt sie von dort),
     keine Tests, Doku, Werkzeuge, Notizen, Schlüsselvorlagen;
   - Programmteile (*.js) verkleinert und Namen verkürzt (esbuild, falls installiert – sonst unverändert, mit Hinweis);
   - keine Source Maps. Die lesbare Quelle bleibt im Repository.
   Aufruf: node tools/build.js [--check]   (--check: nur prüfen, was ausgeliefert würde) */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), OUT = path.join(R, 'dist');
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
console.log('dist/: ' + files.length + ' Dateien' + (esb ? ', ' + n + ' Programmteile verkleinert (−' + Math.round(saved / 1024) + ' KB)' : ''));
