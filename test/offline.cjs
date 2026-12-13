/* Tests ohne Netz (S-26): als Vorlademodul (node --require ./test/offline.cjs …, test/alle.js setzt das für alle t_*-Tests).
   - Node: fetch an fremde Hosts schlägt fehl (localhost/127.0.0.1 gehen weiter). Tests, die fetch selbst nachstellen, überschreiben das wie bisher.
   - Playwright: Chrome läuft über einen toten Proxy (127.0.0.1:9, localhost ausgenommen) – fremde Hosts scheitern sofort, ohne dass Anfragen abgefangen werden;
     Chrome startet ohne Hintergrunddienste (Updates, Konten, Sicherheitsdienste).
   Jeder abgefangene Versuch wird am Ende als «offline: <Host> ×n» auf stderr gemeldet (nur Hostnamen, keine Adressen mit Abfrage). */
'use strict';
const LOCAL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)|^(data|blob|about|chrome|chrome-extension|devtools):/;
const seen = new Map(), note = u => { let h = String(u); try { h = new URL(h).hostname } catch (e) {} seen.set(h, (seen.get(h) || 0) + 1) };
process.on('exit', () => { if (seen.size) process.stderr.write('offline: ' + [...seen].map(([h, n]) => h + ' ×' + n).join(', ') + '\n') });
const F = globalThis.fetch;
if (F) globalThis.fetch = function (u, o) { const s = String(u && u.url || u); if (/^[a-z]+:/i.test(s) && !LOCAL.test(s)) { note(s); return Promise.reject(new TypeError('offline (Test): ' + s.split('?')[0])) } return F.call(this, u, o) };
let pw = null; try { pw = require('playwright') } catch (e) {}
if (pw && pw.chromium && !pw.chromium.__offline) {
  const C = pw.chromium, L = C.launch.bind(C);
  /* kein Abfangen (page.route stört z. B. das Live-Senden), sondern ein toter Proxy: fremde Hosts scheitern sofort, localhost ist ausgenommen */
  const guard = async x => { x.on('requestfailed', r => { const u = r.url(); if (!LOCAL.test(u)) note(u) }) };
  C.launch = async o => {
    o = Object.assign({}, o); if (!o.proxy) o.proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1,[::1]' }; o.args = (o.args || []).concat(['--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-pings', '--disable-domain-reliability', '--disable-client-side-phishing-detection', '--metrics-recording-only', '--no-default-browser-check']);
    const b = await L(o), nc = b.newContext.bind(b), np = b.newPage.bind(b);
    b.newContext = async (...a) => { const c = await nc(...a); await guard(c); return c };
    b.newPage = async (...a) => { const p = await np(...a); await guard(p.context()); return p };
    return b };
  C.__offline = true;
}
