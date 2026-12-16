/* MapTiler-Kartenkacheln (map.js, functions/api/maptiler.js): Schlüssel nur für Angemeldete, Standardkarte mit Schlüssel, alles wie bisher ohne,
   ausdrücklich gewählte Grundkarte bleibt, Dunkelmodus, Satellit, Rückfall bei Ladefehlern, Schlüssel in keinem Protokoll und keinem Speicher.
   Ohne Netz: MapTiler-Kacheln sind Attrappen (SVG mit «z/x/y»), andere Kachelquellen gesperrt. Der Test-Schlüssel entsteht zur Laufzeit
   (oder kommt aus MT_TEST_KEY) – kein Schlüssel im Code.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_maptiler.mjs [--shots]   Bilder: /tmp/maptiler-hell.png, /tmp/maptiler-dunkel.png, /tmp/maptiler-sat.png */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), SHOTS = process.argv.includes('--shots');
const mw = await import(R + 'functions/_middleware.js'), A = await import(R + 'lib/auth.js'), MTF = await import(R + 'functions/api/maptiler.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const KEY = process.env.MT_TEST_KEY || 'T' + 'K' + crypto.randomBytes(9).toString('hex');
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const ENV = { CACHE, AUTH: 'on', SESSION_SECRET: crypto.randomBytes(16).toString('hex'), MAPTILER_KEY: KEY };
await CACHE.put('u:pilot@example.org', JSON.stringify({ email: 'pilot@example.org', vorname: 'P', name: 'Q', pv: 0, ver: true }));
await CACHE.put('u:neu@example.org', JSON.stringify({ email: 'neu@example.org', vorname: 'N', name: 'U', pv: 0, ver: false }));
const CK = (await A.makeCookie(ENV, { email: 'pilot@example.org', pv: 0 })).split(';')[0], CKV = (await A.makeCookie(ENV, { email: 'neu@example.org', pv: 0 })).split(';')[0];
const H0 = 'https://dev.balloonmanager.com';
const viaMw = (p, o = {}, env = ENV) => mw.onRequest({ request: new Request(H0 + p, { headers: Object.assign({ 'accept-language': 'de-CH', 'cf-connecting-ip': '10.9.' + (n % 250) + '.1' }, o.cookie ? { cookie: o.cookie } : {}) }), env, data: {}, next: async q => MTF.onRequestGet({ request: q || new Request(H0 + p), env, data: {} }) });

/* 1 Server: Schlüssel nur für Angemeldete, nie zwischenspeichern */
{ const r = await viaMw('/api/maptiler', { cookie: CK }), j = await r.json();
  ok(r.status === 200 && j.key === KEY && /private/.test(r.headers.get('cache-control')) && /no-store/.test(r.headers.get('cache-control')), 'angemeldet: Schlüssel aus dem Secret MAPTILER_KEY, Cache-Control private, no-store') }
{ const r = await viaMw('/api/maptiler', {}), t = await r.text(); ok(r.status === 401 && !t.includes(KEY), 'ohne Anmeldung: 401, kein Schlüssel in der Antwort') }
{ const r = await viaMw('/api/maptiler', { cookie: CKV }), t = await r.text(); ok(r.status === 403 && !t.includes(KEY), 'Konto ohne bestätigte E-Mail: 403, kein Schlüssel') }
{ const r = await viaMw('/api/maptiler', { cookie: 'bm_s=gefaelscht.1.0.abc' }), t = await r.text(); ok(r.status === 401 && !t.includes(KEY), 'gefälschtes Sitzungs-Cookie: 401, kein Schlüssel') }
{ const r = await MTF.onRequestGet({ request: new Request('https://www.balloonmanager.com/api/maptiler', { headers: { 'cf-access-authenticated-user-email': 'pilot@example.org' } }), env: { CACHE, AUTH: 'off', MAPTILER_KEY: KEY }, data: {} }), t = await r.text();
  ok(r.status === 401 && !t.includes(KEY), 'Hauptseite (Cloudflare Access): ein selbst gesetzter E-Mail-Kopf ohne geprüften Access-Nachweis reicht nicht') }
{ const e2 = Object.assign({}, ENV); delete e2.MAPTILER_KEY; const r = await viaMw('/api/maptiler', { cookie: CK }, e2), j = await r.json(); ok(r.status === 200 && j.key === null, 'ohne Secret: { key: null } – kein Fehler') }
{ const e2 = Object.assign({}, ENV, { MAPTILER_KEY: 'x y<script>' }); const j = await (await viaMw('/api/maptiler', { cookie: CK }, e2)).json(); ok(j.key === null, 'ungültiger Schlüssel im Secret wird nicht ausgeliefert') }
/* 2 Quellen: kein Schlüssel im Repository, nicht im Gerätespeicher, nicht im Protokoll */
{ const sw = fs.readFileSync(R + 'sw.js', 'utf8'), net = fs.readFileSync(R + 'net.js', 'utf8'), ul = fs.readFileSync(R + 'ulog.js', 'utf8'), m = fs.readFileSync(R + 'map.js', 'utf8');
  /* Verhalten statt Wortlaut: sw.js in einer Attrappe ausführen – /api/maptiler darf der Service Worker nicht beantworten (sonst landet der Schlüssel im Speicher) */
  { const P = require('./swprobe.cjs'); ok(P.how('/api/maptiler') === 'net' && P.how('/api/maptiler?x=1') === 'net' && P.how('/api/wx') === 'sw', 'sw.js legt /api/maptiler nie im Gerätespeicher ab (Gegenprobe: übrige /api/ schon)') }
  ok(/\(\[\?&\]\)key=\[\^&#\]\*&\?\/g/.test(net) && /path==='\/api\/maptiler'/.test(net) && /log\|me\|use\|maptiler/.test(ul), 'net.js kürzt key= aus Adressen und zeigt den Schlüsselabruf nicht an; ulog.js protokolliert ihn nicht');
  ok(!/api\.maptiler\.com\/[^'"]*key=[A-Za-z0-9]{8,}/.test(m) && /\?key=\{k\}/.test(m) && /\/256\/\{z\}\/\{x\}\/\{y\}\./.test(m) && !/@2x\./.test(m), 'map.js: Kachel-Adressen mit Platzhalter {k}, 256 px ohne @2x (eine Kachel = ein Abruf)') }

/* 3 Browser: Testseite mit core.js + net.js + map.js und einer Karte über dem Schwarzwald (ausserhalb der Schweiz: seit der Automatik wäre über der Schweiz die Landeskarte aktiv – dafür t_kartenwahl.mjs) */
const { chromium } = require('playwright');
const css = fs.readFileSync(R + 'index.html', 'utf8').split('\n').filter(l => /^\.vm|^\.vmap|^:root|^@media \(prefers-color-scheme: dark\)\{:root/.test(l)).join('\n');
const PAGE = '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font-family:system-ui;background:#fff}' + css + '#m{height:420px}</style></head><body><div id="m"></div><script src="core.js"></script><script src="net.js"></script><script src="map.js"></script><script>window.M=new VMap(document.getElementById("m"));M.fit({minLat:47.8,maxLat:48.1,minLon:8.0,maxLon:8.6})</script></body></html>';
let env = ENV; const MIME = { '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.html': 'text/html; charset=utf-8' };
const srv = http.createServer(async (q, s) => { try { const u = new URL(q.url, 'http://localhost'); const p = u.pathname;
  if (p === '/__mt.html') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return s.end(PAGE) }
  if (p.startsWith('/api/')) { const req = new Request('http://localhost' + q.url, { headers: Object.assign({ 'accept-language': 'de-CH' }, q.headers.cookie ? { cookie: q.headers.cookie } : {}) });
    const r = p === '/api/maptiler' ? await mw.onRequest({ request: req, env, data: {}, next: async x => MTF.onRequestGet({ request: x || req, env, data: {} }) }) : new Response('{"error":true}', { status: 503 });
    s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer())) }
  const f = path.join(R, p); if (!f.startsWith(R) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end() }
  s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s) } catch (e) { s.writeHead(500); s.end(String(e)) } });
await new Promise(r => srv.listen(0, r)); const PORT = srv.address().port, H = 'http://localhost:' + PORT;
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
/* Attrappe einer MapTiler-Kachel: SVG mit Gitter und «z/x/y» */
const tile = (u, dk) => { const m = /\/maps\/([^/]+)\/256\/(\d+)\/(\d+)\/(\d+)\./.exec(u) || [], sat = /satellite/.test(m[1] || ''), bg = sat ? '#4d6b3c' : dk ? '#1f2a33' : '#e8efd8', fg = dk || sat ? '#e6eef5' : '#35502a';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="' + bg + '"/><path d="M0 .5H256M.5 0V256" stroke="' + fg + '" stroke-opacity=".5"/><text x="128" y="122" font-family="sans-serif" font-size="15" text-anchor="middle" fill="' + fg + '">MapTiler-Attrappe</text><text x="128" y="144" font-family="sans-serif" font-size="13" text-anchor="middle" fill="' + fg + '">' + (m[1] || '?') + ' ' + m[2] + '/' + m[3] + '/' + m[4] + '</text></svg>' };
async function open(o = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: o.dark ? 'dark' : 'light', viewport: { width: o.w || 800, height: 560 }, deviceScaleFactor: o.dpr || 1 });
  if (o.login !== false) await ctx.addCookies([{ name: 'bm_s', value: CK.slice(5), url: H }]);
  if (o.base) await ctx.addInitScript(b => { try { localStorage.setItem('bwBase', b) } catch (e) {} }, o.base);
  const mt = [], other = [];
  await ctx.route(/api\.maptiler\.com/, r => { const u = r.request().url(); mt.push(u); if (o.fail) return r.fulfill({ status: 403, body: 'Invalid key' }); return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: tile(u, o.dark) }) });
  /* andere Kachelquellen: einfarbige Attrappe (sonst fiele die App wegen Ladefehlern auf die Vektorkarte zurück); übrige Abrufe gesperrt */
  await ctx.route(/opentopomap|tile\.openstreetmap|eox\.at|geo\.admin\.ch/, r => { other.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#d9d2c0"/></svg>' }) });
  await ctx.route(/open-meteo|overpass/, r => r.abort());
  const p = await ctx.newPage(), cons = [], errs = []; p.on('console', m => cons.push(m.text())); p.on('pageerror', e => errs.push(e.message));
  await p.goto(H + '/__mt.html'); await p.waitForTimeout(o.wait || 1800);
  const st = () => p.evaluate(() => ({ base: MapData.base, key: MapData.MT.key, wait: MapData.MT.wait, opts: [...document.querySelectorAll('.vm-base option')].map(x => x.value), sel: document.querySelector('.vm-base').value, att: document.querySelector('.vm-att').innerText, osm: document.querySelector('.vm-osm').hidden, err: document.querySelector('.vm-terr').hidden ? '' : document.querySelector('.vm-terr').textContent, ls: JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)), net: window.BWNET ? JSON.stringify(BWNET.log()) : '' }));
  return { ctx, p, mt, other, cons, errs, st };
}
/* 3a mit Schlüssel, angemeldet, hell */
{ const T = await open(), s = await T.st(), u0 = T.mt[0] || '';
  ok(s.base === 'mt' && s.sel === 'auto' && s.opts[0] === 'auto' && s.opts.includes('mt') && s.opts.includes('mtsat') && ['topo', 'osm', 'sat', 'swiss', 'vec', 'swissimg'].every(k => s.opts.includes(k)), 'mit Schlüssel: Standard ist «Automatisch», ausserhalb der Schweiz MapTiler-Topo; alle bisherigen Grundkarten bleiben wählbar (' + s.opts.join(', ') + ')');
  ok(T.mt.length > 0 && T.mt.every(u => /^https:\/\/api\.maptiler\.com\/maps\/outdoor-v4\/256\/\d+\/\d+\/\d+\.png\?key=/.test(u) && new URL(u).searchParams.get('key') === KEY), 'Kachel-Adresse: https://api.maptiler.com/maps/outdoor-v4/256/{z}/{x}/{y}.png?key=… (' + T.mt.length + ' Kacheln für 800×560 px)');
  ok(!T.other.some(u => /opentopomap/.test(u)), 'keine OpenTopoMap-Kacheln umsonst geladen, während der Schlüssel unterwegs war');
  ok(/© MapTiler/.test(s.att) && /© OpenStreetMap-Mitwirkende/.test(s.att) && s.osm === true, 'Attribution «© MapTiler © OpenStreetMap-Mitwirkende» sichtbar (Links auf maptiler.com/copyright und openstreetmap.org/copyright), kein doppeltes «© OSM»: «' + s.att.split('·')[0].trim() + '»');
  const links = await T.p.evaluate(() => [...document.querySelectorAll('.vm-tatt a')].map(a => a.href)); ok(links.includes('https://www.maptiler.com/copyright/') && links.includes('https://www.openstreetmap.org/copyright'), 'Attributions-Links richtig');
  ok(!s.ls.includes(KEY) && !s.net.includes(KEY) && !T.cons.some(c => c.includes(KEY)), 'Schlüssel nicht in localStorage/sessionStorage, nicht im Abruf-Protokoll (BWNET), nicht in der Konsole');
  const cut = await T.p.evaluate(k => MapData.mtCut('https://api.maptiler.com/maps/outdoor-v4/256/8/133/90.png?key=' + k + '&x=1'), KEY); ok(!cut.includes(KEY) && /key=…&x=1/.test(cut), 'mtCut kürzt den Schlüssel aus einer Adresse: ' + cut);
  /* Verschieben lädt nur, was neu sichtbar wird; kein Vorladen ausserhalb */
  const n0 = T.mt.length; await T.p.evaluate(() => { M.draw(); M.draw() }); await T.p.waitForTimeout(400); ok(T.mt.length === n0, 'nochmals zeichnen: keine neuen Abrufe (Zwischenspeicher im Speicher)');
  const vis = await T.p.evaluate(() => { const v = M.bounds(); return v }), zs = T.mt.map(u => +/\/256\/(\d+)\//.exec(u)[1]), z = zs[0];
  const xs = T.mt.map(u => +/\/256\/\d+\/(\d+)\//.exec(u)[1]), nT = 2 ** z, x0 = Math.floor((vis.minLon + 180) / 360 * nT), x1 = Math.floor((vis.maxLon + 180) / 360 * nT);
  ok(zs.every(q => q === z) && xs.every(x => x >= x0 && x <= x1), 'nur sichtbare Kacheln (Zoom ' + z + ', x ' + x0 + '–' + x1 + '), nichts ausserhalb vorgeladen');
  await T.p.evaluate(() => MapData.setTiles('mtsat')); await T.p.waitForTimeout(1200);
  const sat = T.mt.filter(u => /satellite/.test(u)); ok(sat.length > 0 && sat.every(u => /^https:\/\/api\.maptiler\.com\/maps\/satellite-v4\/256\/\d+\/\d+\/\d+\.jpg\?key=/.test(u)), 'Satellit (MapTiler): satellite-v4/256/{z}/{x}/{y}.jpg');
  if (SHOTS) await T.p.screenshot({ path: '/tmp/maptiler-sat.png' });
  await T.p.evaluate(() => MapData.setTiles('mt')); await T.p.waitForTimeout(800);
  if (SHOTS) await T.p.screenshot({ path: '/tmp/maptiler-hell.png' });
  ok(!T.errs.length, 'keine Skriptfehler' + (T.errs.length ? ': ' + T.errs.join(' | ') : '')); await T.ctx.close() }
/* 3b Dunkelmodus */
{ const T = await open({ dark: true }); ok(T.mt.length > 0 && T.mt.every(u => /\/maps\/outdoor-v4-dark\/256\//.test(u)), 'Dunkelmodus: outdoor-v4-dark'); if (SHOTS) await T.p.screenshot({ path: '/tmp/maptiler-dunkel.png' }); await T.ctx.close() }
/* 3c Retina: gleiche Zoomstufe wie ohne Retina (sparsam: 256 px ohne @2x und ohne Zoom-Zuschlag) */
{ const a = await open({ dpr: 1 }), b = await open({ dpr: 2 }); const z = T => T.mt.map(u => +/\/256\/(\d+)\//.exec(u)[1])[0];
  ok(z(a) === z(b) && b.mt.length <= a.mt.length + 2, 'Retina-Bildschirm: gleiche Zoomstufe und gleich viele Abrufe (' + a.mt.length + ' / ' + b.mt.length + ')'); await a.ctx.close(); await b.ctx.close() }
/* 3d ausdrücklich gewählte andere Grundkarte bleibt */
{ const T = await open({ base: 'swiss' }), s = await T.st(); ok(s.base === 'swiss' && s.opts.includes('mt') && !T.mt.length, 'gewählte Grundkarte (Landeskarte swisstopo) bleibt, MapTiler trotzdem wählbar, keine MapTiler-Abrufe'); await T.ctx.close() }
{ const T = await open({ base: 'vec' }), s = await T.st(); ok(s.base === 'vec' && !T.mt.length, 'gewählte Vektorkarte bleibt'); await T.ctx.close() }
/* 3e ohne Schlüssel (Secret fehlt): alles wie bisher */
{ env = Object.assign({}, ENV); delete env.MAPTILER_KEY; const T = await open(), s = await T.st();
  ok(s.base === 'topo' && !s.opts.some(k => /^mt/.test(k)) && !T.mt.length && T.other.some(u => /opentopomap/.test(u)) && /OpenTopoMap/.test(s.att), 'ohne Secret: OpenTopoMap wie bisher, keine MapTiler-Einträge, keine MapTiler-Abrufe'); await T.ctx.close();
  const T2 = await open({ base: 'mt' }), s2 = await T2.st(); ok(s2.base === 'topo' && !T2.mt.length, 'früher MapTiler gewählt, jetzt kein Schlüssel: OpenTopoMap (Wahl im Browser bleibt für später)'); ok(JSON.parse(s2.ls.split('}{')[0] + '}').bwBase === 'mt', 'gespeicherte Wahl bleibt «mt»'); await T2.ctx.close(); env = ENV }
/* 3f ohne Anmeldung: kein Schlüssel */
{ const T = await open({ login: false }), s = await T.st(); ok(s.base === 'topo' && !s.key && !T.mt.length, 'ohne Anmeldung: kein Schlüssel, OpenTopoMap'); await T.ctx.close() }
/* 3g Ladefehler (Schlüssel abgelehnt): Rückfall auf OpenTopoMap mit Hinweis */
{ const T = await open({ fail: true, wait: 2500 }), s = await T.st(); ok(s.base === 'topo' && /MapTiler-Karte nicht erreichbar/.test(s.err) && !s.err.includes(KEY), 'MapTiler lehnt ab: Rückfall auf OpenTopoMap, Hinweis «' + s.err + '» (ohne Adresse)'); await T.ctx.close() }
await br.close(); srv.close();
console.log((bad ? 'FEHLER: ' + bad + ' von ' : 'alle ') + n + ' MapTiler-Tests ' + (bad ? '' : 'bestanden')); process.exit(bad ? 1 : 0);
