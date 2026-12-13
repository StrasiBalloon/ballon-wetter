/* S-23 Zeitplaner und Überwachung: Adresse der Seite über die Variable SITE_URL (Vorgabe heute dev), keine fest eingetragene Adresse mehr.
   Aufruf: node test/t_sitehost.mjs */
import fs from 'node:fs'; const R = new URL('..', import.meta.url).pathname;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
for (const f of ['erinnerung.yml', 'ueberwachung.yml']) { const s = fs.readFileSync(R + '.github/workflows/' + f, 'utf8'), fixed = s.split('\n').filter(l => /balloonmanager\.com/.test(l) && !/vars\.SITE_URL \|\| 'https:\/\/dev\.balloonmanager\.com'/.test(l));
  ok(/vars\.SITE_URL/.test(s) && !fixed.length, f + ': Adresse aus vars.SITE_URL, Vorgabe dev' + (fixed.length ? ' – fest: ' + fixed.join(' | ') : '')) }
for (const f of ['tools/watch.js', 'tools/trackpost.js']) ok(/process\.env\.SITE_URL|env\.SITE_URL/.test(fs.readFileSync(R + f, 'utf8')), f + ': Adresse aus SITE_URL');
ok(/env\.SITE_HOST/.test(fs.readFileSync(R + 'lib/auth.js', 'utf8')), 'lib/auth.js: Links in Betreiber-Mails aus SITE_HOST');
ok(/SITE_URL/.test(fs.readFileSync(R + 'docs/livegang.md', 'utf8')) && /SITE_HOST/.test(fs.readFileSync(R + 'docs/livegang.md', 'utf8')), 'docs/livegang.md beschreibt SITE_URL und SITE_HOST');
console.log(bad ? bad + ' von ' + n + ' Adress-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Adress-Tests bestanden'); process.exit(bad ? 1 : 0);
