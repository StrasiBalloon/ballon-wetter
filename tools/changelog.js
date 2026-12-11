/* Änderungsliste (changelog.json, Reiter «Log») um alle neuen Commits ergänzen. Aufruf: node tools/changelog.js */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const F = path.join(__dirname, '..', 'changelog.json'), L = JSON.parse(fs.readFileSync(F, 'utf8'));
const zt = d => new Date(d).toLocaleString('sv', { timeZone: 'Europe/Zurich' }).slice(0, 16).replace(' ', 'T');
const have = new Set(L.map(e => e.t + '|' + e.m)), last = L.length ? L[0].t : '2000-01-01T00:00';
const raw = execFileSync('git', ['log', '-300', '--format=%cI%x1f%s%x1f%b%x1e'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
const add = [];
for (const rec of raw.split('\x1e')) { const [d, s, b] = rec.trim().split('\x1f'); if (!d || !s || /^Changelog$/i.test(s)) continue;
  const e = { t: zt(d), v: '', m: s.trim(), b: String(b || '').split('\n').filter(l => !/^(Co-Authored-By|Claude-Session):/i.test(l)).join('\n').trim() };
  if (e.t <= last || have.has(e.t + '|' + e.m)) continue; add.push(e) }
if (add.length) fs.writeFileSync(F, JSON.stringify(add.concat(L)));
console.log(add.length + ' neue Einträge, ' + (add.length + L.length) + ' gesamt');
