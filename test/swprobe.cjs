/* Hilfsdatei (kein Test): führt sw.js in einer Attrappe aus und meldet, wie der Service Worker einen GET-Abruf behandelt.
   «net»   = der Service Worker greift nicht ein (Browser holt direkt übers Netz, nichts im Gerätespeicher),
   «sw»    = der Service Worker beantwortet den Abruf (und legt ihn je nach Zweig im Gerätespeicher ab).
   Prüft das Verhalten statt den Wortlaut einer Zeile. Aufruf: require('./swprobe.cjs').how('/api/maptiler') */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ORIGIN = 'https://www.balloonmanager.com';
function load() {
  const L = {}, self = { addEventListener: (k, f) => { L[k] = f }, skipWaiting() {}, clients: { claim() {} }, registration: {} };
  const ctx = { self, location: new URL(ORIGIN + '/'), URL, Headers: class {}, Response: class {}, Request: class {}, fetch: () => new Promise(() => {}), caches: { open: () => new Promise(() => {}), match: () => new Promise(() => {}) }, console };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), ctx);
  return L.fetch;
}
const F = load();
exports.how = (p, method) => {
  let answered = false;
  F({ request: { url: ORIGIN + p, method: method || 'GET', mode: 'cors' }, waitUntil(){},respondWith(x) { answered = true; if (x && x.catch) x.catch(() => {}) } });
  return answered ? 'sw' : 'net';
};
