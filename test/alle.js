/* Sammellauf aller Tests: startet jeden test/t_* einzeln (Arbeitsordner test/), misst Dauer, sammelt Ergebnis und letzte Zeile.
   Startfehler (Port belegt, Browser startet nicht, Server nicht bereit) → einmal wiederholen. Am Ende Tabelle; Exit ≠ 0, wenn etwas fehlschlägt.
   Ausgabe: testlauf.json (Ordner des Repos) und – auf GitHub – Job-Zusammenfassung ($GITHUB_STEP_SUMMARY).
   Aufruf: NODE_PATH=$(npm root -g) node test/alle.js [Name …]   (ohne Namen: alle) */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const T = __dirname, R = path.join(T, '..');
/* nicht als Test: Hilfsdateien und veraltete Läufe */
const SKIP = new Set([]);
/* ohne Netz: jeder t_*-Test läuft mit test/offline.cjs (fremde Hosts gesperrt, S-26) – ausser im Echtlauf (ECHT=1) */
/* längere Zeit (Sekunden), Standard 300 */
const LONG = { 't_page.js': 600, 't_ueberlauf.mjs': 900, 't_i18n_mix.mjs': 450, 't_dark.mjs': 450, 't_track.mjs': 450 };
/* bekannt wacklig (Zeit/Tageszeit): Fehler zählt, wird aber zweimal versucht und in der Tabelle markiert */
const FLAKY = new Set(['t_edit.js', 't_watch.js', 't_livesend.mjs']);
const START = /EADDRINUSE|browserType\.launch|Failed to launch|ECONNREFUSED|Target page, context or browser has been closed|net::ERR_CONNECTION_REFUSED/;
const want = process.argv.slice(2);
const files = fs.readdirSync(T).filter(f => /^t_.*\.(m?js)$/.test(f) && !SKIP.has(f) && (!want.length || want.some(w => f.startsWith(w)))).sort();
function run(f) {
  const t0 = Date.now(), r = cp.spawnSync(process.execPath, (process.env.ECHT ? [] : ['--require', path.join(T, 'offline.cjs')]).concat([f]), { cwd: T, encoding: 'utf8', timeout: (LONG[f] || 300) * 1000, maxBuffer: 64 * 1024 * 1024, env: process.env });
  /* öffentliche Protokolle: Abfrageteil von Adressen (Koordinaten, Schlüssel) und E-Mail-Adressen ausblenden */
  const out = ((r.stdout || '') + (r.stderr || '')).replace(/(https?:\/\/[^\s?'"]+)\?[^\s'"]*/g, '$1?…').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '…@…'), lines = out.split('\n').filter(l => l.trim() && !/^\[agent-proxy\]|^- .*connect_rejected|^If a host|^Allowed domains|^Use the Read tool/.test(l));
  const fails = lines.filter(l => /^FAIL\b/.test(l));
  return { ok: r.status === 0 && !fails.length, code: r.status, timeout: !!(r.error && r.error.code === 'ETIMEDOUT') || r.signal === 'SIGTERM', secs: Math.round((Date.now() - t0) / 100) / 10,
    last: (lines.filter(l => /bestanden|fehlgeschlagen/.test(l)).pop() || lines[lines.length - 1] || '').slice(0, 160), fails: fails.slice(0, 10).map(l => l.slice(0, 200)), startErr: START.test(out), tail: lines.slice(-25) };
}
const res = [];
for (const f of files) {
  process.stdout.write('== ' + f + ' … ');
  let r = run(f), tries = 1;
  if (!r.ok && (r.startErr || FLAKY.has(f))) { process.stdout.write('(' + (r.startErr ? 'Startfehler' : 'wacklig') + ', zweiter Versuch) '); r = run(f); tries = 2 }
  console.log((r.ok ? 'ok' : 'FEHLER') + ' ' + r.secs + ' s – ' + r.last);
  if (!r.ok) console.log(r.tail.map(l => '   | ' + l).join('\n'));
  res.push({ test: f, ok: r.ok, secs: r.secs, tries, flaky: FLAKY.has(f), timeout: r.timeout, code: r.code, last: r.last, fails: r.fails });
}
const bad = res.filter(x => !x.ok), sum = Math.round(res.reduce((a, x) => a + x.secs, 0));
const J = { when: new Date().toISOString(), commit: process.env.GITHUB_SHA || (() => { try { return cp.execSync('git rev-parse --short HEAD', { cwd: R }).toString().trim() } catch (e) { return null } })(), node: process.version, total: res.length, failed: bad.length, secs: sum, tests: res };
fs.writeFileSync(path.join(R, 'testlauf.json'), JSON.stringify(J, null, 1));
const pad = (s, n) => String(s).padEnd(n);
console.log('\n' + pad('Test', 22) + pad('Ergebnis', 10) + pad('Dauer', 9) + 'Letzte Zeile');
for (const x of res) console.log(pad(x.test, 22) + pad(x.ok ? 'ok' : 'FEHLER', 10) + pad(x.secs + ' s', 9) + (x.tries > 1 ? '[2. Versuch] ' : '') + x.last);
console.log('\n' + (bad.length ? bad.length + ' von ' + res.length + ' Tests fehlgeschlagen: ' + bad.map(x => x.test).join(', ') : 'alle ' + res.length + ' Tests bestanden') + ' · ' + sum + ' s');
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = ['## Testlauf ' + (bad.length ? '– ' + bad.length + ' von ' + res.length + ' fehlgeschlagen' : '– alle ' + res.length + ' bestanden') + ' (' + sum + ' s)', '', '| Test | Ergebnis | Dauer | Letzte Zeile |', '|---|---|---|---|']
    .concat(res.map(x => '| ' + x.test + ' | ' + (x.ok ? '✅' : '❌') + (x.tries > 1 ? ' (2. Versuch)' : '') + ' | ' + x.secs + ' s | ' + x.last.replace(/\|/g, '/') + ' |'));
  for (const x of bad) md.push('', '### ' + x.test, '```', ...(x.fails.length ? x.fails : [x.last]), '```');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n');
}
process.exit(bad.length ? 1 : 0);
