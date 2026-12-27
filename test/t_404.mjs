/* 404-Seite: ohne eigenes Icon fragt der Browser /favicon.ico ab, das es nicht gibt (zweiter 404-Abruf, Fehlerlauf 27.12.2026).
   Die Seite wird auch für tiefe Adressen (/a/b/c) ausgeliefert – darum müssen alle Verweise mit «/» beginnen. */
import fs from 'node:fs';
const R = new URL('..', import.meta.url), s = fs.readFileSync(new URL('404.html', R), 'utf8');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FEHLER: ' + m) } };
const icons = [...s.matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)].map(m => m[1]);
ok(icons.length >= 1, '404.html nennt ein Icon (sonst Abruf von /favicon.ico → 404)');
const refs = [...s.matchAll(/(?:href|src)="([^"#]+)"/g)].map(m => m[1]);
for (const r of refs) {
  ok(r.charAt(0) === '/', 'Verweis «' + r + '» beginnt mit / (gilt auch für tiefe Adressen)');
  if (r !== '/') ok(fs.existsSync(new URL('.' + r, R)), 'Datei zu «' + r + '» ist vorhanden');
}
console.log(bad ? bad + ' FEHLER' : 'alle ' + n + ' Tests der 404-Seite bestanden'); process.exit(bad ? 1 : 0);
