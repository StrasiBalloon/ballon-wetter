/* Alter der Wetterdaten im Browser: net.js wertet x-bw-t / x-bw-stale des Zwischenservers aus (eine Stelle), app.js zeigt
   – bei Notfall-Daten den Hinweis «Wetterdaten von HH:MM (x h alt) – Quelle nicht erreichbar», bei normalen Daten keinen;
   – beim Lauf «abgerufen vor x min» und «älter als …», wenn die Daten vor dem gemeldeten Lauf abgerufen wurden.
   Seite nachgestellt (kein Browser, kein Netz). Aufruf: node test/t_wxage.mjs */
import fs from 'node:fs'; import vm from 'node:vm';
const R = new URL('..', import.meta.url).pathname; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const els = {}, mk = id => ({ id, hidden: false, innerHTML: '', parentNode: { insertBefore: (e) => { els[e.id] = e } } });
els.stat = mk('stat');
const H = h => ({ get: k => h[k.toLowerCase()] ?? null });
let next = {}; const win = { fetch: async u => ({ ok: true, headers: H(next) }) };
const ctx = { window: win, document: { createElement: () => mk(''), querySelector: () => null }, setTimeout, clearTimeout, URL, Date, Math, console };
ctx.window.window = ctx.window; vm.createContext(ctx); vm.runInContext(fs.readFileSync(R + 'net.js', 'utf8'), ctx);
const NET = ctx.window.BWNET, f = ctx.window.fetch, now = Date.now();
NET.mark(); next = { 'x-bw-t': String(now - 20 * 60000) }; await f('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47'));
ok(Math.abs(NET.wx().t - (now - 20 * 60000)) < 5 && !NET.wx().stale, 'net.js: Abrufzeit aus x-bw-t, normale Daten ohne Notfall-Kennzeichen');
next = { 'x-bw-t': String(now - 3 * 3600e3), 'x-bw-stale': 'down' }; await f('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=48'));
ok(NET.wx().stale && NET.wx().stale.why === 'down' && NET.wx().t === now - 3 * 3600e3, 'net.js: Notfall-Eintrag (down) gemerkt, ältester Abruf zählt');
next = { 'x-bw-t': String(now - 50 * 60000), 'x-bw-stale': 'swr' }; NET.mark(); await f('/api/get?url=x'); ok(!NET.wx().stale, 'swr (wird gerade erneuert) gilt nicht als Notfall');
/* app.js: Hinweis und Laufanzeige */
const src = fs.readFileSync(R + 'app.js', 'utf8'), grab = re => re.exec(src)[0];
const code = grab(/const wxAgo=[^\n]*\n/) + grab(/function wxBox\(\)\{[\s\S]*?\n  const T=window\.BWT[^\n]*\n/) + grab(/function runTxt\(id\)\{[\s\S]*?wxAgo\(t\):''\)\}/);
const app = { BWNET: NET, window: { BWNET: NET, BWT: x => x }, $: s => els[s.slice(1)] || null, document: ctx.document, fHM: t => new Date(t).toISOString().slice(11, 16), Date, Math, String,
  RUNID: { icon_d2: 'dwd_icon_d2' }, RUNS: {}, dsGet: async () => null, renderTraj: () => {} };
vm.createContext(app); vm.runInContext(code + ';this.wxBox=wxBox;this.runTxt=runTxt;', app);
NET.mark(); next = { 'x-bw-t': String(now - 3 * 3600e3), 'x-bw-stale': 'down' }; await f('/api/get?url=x'); app.wxBox();
ok(els.wxstale && !els.wxstale.hidden && /Wetterdaten von \d\d:\d\d \(3\.0 h alt\) – Quelle nicht erreichbar/.test(els.wxstale.innerHTML), 'Hinweis «Wetterdaten von HH:MM (3.0 h alt) – Quelle nicht erreichbar» erscheint');
NET.mark(); next = { 'x-bw-t': String(now - 2 * 60000) }; await f('/api/get?url=x'); app.wxBox(); ok(els.wxstale.hidden, 'neue Rechnung mit frischen Daten: Hinweis verschwindet');
app.RUNS.dwd_icon_d2 = { s: '13.12. 06Z', av: now - 60 * 60000 }; ok(/^13\.12\. 06Z · abgerufen vor 2 min$/.test(app.runTxt('icon_d2')), 'Lauf mit Alter: «' + app.runTxt('icon_d2') + '»');
app.RUNS.dwd_icon_d2 = { s: '13.12. 09Z', av: now - 1 * 60000 }; ok(/^älter als 13\.12\. 09Z/.test(app.runTxt('icon_d2')), 'Daten vor dem gemeldeten Lauf abgerufen: «' + app.runTxt('icon_d2') + '»');
const d = JSON.parse(fs.readFileSync(R + 'i18n.json', 'utf8')); ok(['Wetterdaten von', 'Quelle nicht erreichbar', 'Abrufgrenze erreicht', 'abgerufen vor', 'älter als', 'Die Rechnung nutzt ältere Daten – bitte später neu rechnen.'].every(k => d[k] && d[k][0] && d[k][1]), 'Texte de/en/fr vorhanden');
console.log(bad ? bad + ' von ' + n + ' Datenalter-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Datenalter-Tests bestanden'); process.exit(bad ? 1 : 0);
