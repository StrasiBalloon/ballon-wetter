/* T-06: Auslieferung mit Inhaltskennung und Service Worker «unveränderlich zuerst aus dem Speicher».
   1) tools/build.js hängt an jedes eigene Skript/Stil ?v=<Inhaltskennung> und schreibt <meta name="datav"> für die festen Daten.
   2) sw.js: Datei mit ?v= kommt ab dem zweiten Mal ohne Netz aus dem Speicher; neue Kennung (Update) → frisch vom Netz, alte Fassung entfernt;
      Paketsperre (alps.js, eco.js) und Dateien ohne Kennung fragen weiter beim Server nach.  Aufruf: node test/t_build.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), { execFileSync } = require('child_process'), R = path.join(__dirname, '..');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const OUT = path.join(require('os').tmpdir(), 'bm-build-test-' + process.pid);
execFileSync('node', [path.join(R, 'tools/build.js')], { env: Object.assign({}, process.env, { BUILD_OUT: OUT }), stdio: 'ignore' });
const idx = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8'), h10 = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 10);
const srcs = [...idx.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]).filter(u => !/^https?:/.test(u));
ok(srcs.length > 20 && srcs.every(u => /\?v=[0-9a-f]{10}$/.test(u)), 'alle ' + srcs.length + ' eigenen Skripte in index.html mit ?v=Kennung');
ok(srcs.every(u => { const [f, v] = u.split('?v='); return h10(f) === v }), 'Kennung = Inhalt der ausgelieferten Datei (sha256)');
const dv = (idx.match(/<meta name="datav" content="([^"]+)"/) || [])[1] || '';
ok(['dem.json', 'dem_eu.json', 'basemap.json', 'basemap_eu.json', 'osm_ch.json'].every(f => dv.includes(f + ':' + h10(f))), 'meta datav mit Kennung der festen Daten');
ok(/href="konto\.css\?v=[0-9a-f]{10}"/.test(fs.readFileSync(path.join(OUT, 'profil.html'), 'utf8')), 'Stile (konto.css) mit Kennung');
fs.rmSync(OUT, { recursive: true, force: true });

/* Service Worker im Sandkasten: Speicher und Netz nachgebildet */
(async () => {
  const store = new Map(), net = []; let handler = null;
  const resp = (body, o = {}) => ({ ok: (o.status || 200) < 400, status: o.status || 200, redirected: false, type: 'basic', body, clone() { return resp(body, o) }, headers: new Map() });
  const cache = { async match(q) { return store.get(typeof q === 'string' ? q : q.url) || null }, async put(q, r) { store.set(typeof q === 'string' ? q : q.url, r) }, async keys() { return [...store.keys()].map(url => ({ url })) }, async delete(q) { return store.delete(q.url) } };
  const ctx = { self: { addEventListener: (t, f) => { if (t === 'fetch') handler = f }, skipWaiting() {}, clients: { claim() {} }, registration: {} }, caches: { open: async () => cache, match: async q => store.get(q.url || q) || null },
    fetch: async (u, o) => { const url = typeof u === 'string' ? u : u.url; net.push(url); return resp('netz:' + url) }, location: { origin: 'https://bm.test' }, URL, Headers: Map, Response: function (b, o) { return resp(b, o) }, Request: function (r) { return r }, Promise, console };
  ctx.self.location = ctx.location; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(R, 'sw.js'), 'utf8'), ctx);
  const get = async url => { let p = null; handler({ request: { url, method: 'GET', mode: 'no-cors' }, waitUntil: () => {}, respondWith: x => { p = x } }); const r = await p; await new Promise(r => setTimeout(r, 10)); return r };
  const H = 'https://bm.test/';
  let k = net.length; await get(H + 'app.js?v=aaaaaaaaaa'); ok(net.length === k + 1, 'erstes Laden app.js?v=… übers Netz');
  k = net.length; const r2 = await get(H + 'app.js?v=aaaaaaaaaa'); ok(net.length === k && /netz:/.test(r2.body), 'zweites Laden derselben Kennung ohne Nachfrage aus dem Speicher');
  k = net.length; await get(H + 'app.js?v=bbbbbbbbbb'); ok(net.length === k + 1 && !store.has(H + 'app.js?v=aaaaaaaaaa') && store.has(H + 'app.js?v=bbbbbbbbbb'), 'Update (neue Kennung): frisch vom Netz, alte Fassung aus dem Speicher entfernt');
  k = net.length; await get(H + 'alps.js?v=cccccccccc'); await get(H + 'alps.js?v=cccccccccc'); ok(net.length === k + 2, 'Paketsperre: alps.js fragt trotz Kennung jedes Mal beim Server');
  k = net.length; await get(H + 'far.js'); await get(H + 'far.js'); ok(net.length === k + 2, 'ohne Kennung (Entwicklung) wie bisher: jedes Mal beim Server nachfragen');
  console.log(bad ? bad + ' von ' + n + ' Auslieferungs-Tests fehlgeschlagen' : 'alle ' + n + ' Auslieferungs-Tests bestanden'); process.exit(bad ? 1 : 0) })();
