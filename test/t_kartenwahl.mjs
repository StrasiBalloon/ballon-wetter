/* Automatische Grundkarte (map.js): Schweiz → Landeskarte swisstopo, sonst MapTiler (ohne Schlüssel OpenTopoMap), dunkel immer MapTiler dunkel,
   «Satellit automatisch» (Luftbild swisstopo / MapTiler / Sentinel-2), Hysterese, eigene Wahl geht vor, Attribution, keine Abrufe der alten Karte nach dem Wechsel.
   Ohne Netz: alle Kachelquellen sind Attrappen (SVG mit Quelle und «z/x/y»), der Test-Schlüssel entsteht zur Laufzeit – kein Schlüssel im Code.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_kartenwahl.mjs [--shots]   Bilder: /tmp/kw-*.png */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), SHOTS = process.argv.includes('--shots');
const mw = await import(R + 'functions/_middleware.js'), A = await import(R + 'lib/auth.js'), MTF = await import(R + 'functions/api/maptiler.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const KEY = 'T' + 'K' + crypto.randomBytes(9).toString('hex');
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const ENV = { CACHE, AUTH: 'on', SESSION_SECRET: crypto.randomBytes(16).toString('hex'), MAPTILER_KEY: KEY };
await CACHE.put('u:pilot@example.org', JSON.stringify({ email: 'pilot@example.org', vorname: 'P', name: 'Q', pv: 0, ver: true }));
const CK = (await A.makeCookie(ENV, { email: 'pilot@example.org', pv: 0 })).split(';')[0];
const { chromium } = require('playwright');
const css = fs.readFileSync(R + 'index.html', 'utf8').split('\n').filter(l => /^\.vm|^\.vmap|^:root|^@media \(prefers-color-scheme: dark\)\{:root/.test(l)).join('\n');
const PAGE = '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font-family:system-ui;background:#fff}' + css + '#m{height:420px}</style></head><body><div id="m"></div><script src="core.js"></script><script src="net.js"></script><script src="map.js"></script><script>window.M=new VMap(document.getElementById("m"));window.go=(la,lo,z)=>{M.c={lat:la,lon:lo};M.s=256*Math.pow(2,z)/360;M.draw()};window.gos=(la,lo,z)=>{M.c={lat:la,lon:lo};M.s=256*Math.pow(2,z)/360;M._draw(false)};(function(){var v=location.search.slice(3);if(v){v=v.split(",");go(+v[0],+v[1],+v[2])}})()</script></body></html>';
let env = ENV; const MIME = { '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.html': 'text/html; charset=utf-8' };
const srv = http.createServer(async (q, s) => { try { const u = new URL(q.url, 'http://localhost'); const p = u.pathname;
  if (p === '/__kw.html' || p === '/share.html') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return s.end(PAGE) }
  if (p.startsWith('/api/')) { const req = new Request('http://localhost' + q.url, { headers: Object.assign({ 'accept-language': 'de-CH' }, q.headers.cookie ? { cookie: q.headers.cookie } : {}) });
    const r = p === '/api/maptiler' ? await mw.onRequest({ request: req, env, data: {}, next: async x => MTF.onRequestGet({ request: x || req, env, data: {} }) }) : new Response('{"error":true}', { status: 503 });
    s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer())) }
  const f = path.join(R, p); if (!f.startsWith(R) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end() }
  s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s) } catch (e) { s.writeHead(500); s.end(String(e)) } });
await new Promise(r => srv.listen(0, r)); const PORT = srv.address().port, H = 'http://localhost:' + PORT;
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
/* Attrappen: MapTiler grün/dunkel, swisstopo rötlich mit Kreuz, OpenTopoMap/Sentinel beige */
const svg = (bg, fg, l1, l2) => '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="' + bg + '"/><path d="M0 .5H256M.5 0V256" stroke="' + fg + '" stroke-opacity=".5"/><text x="128" y="122" font-family="sans-serif" font-size="14" text-anchor="middle" fill="' + fg + '">' + l1 + '</text><text x="128" y="144" font-family="sans-serif" font-size="13" text-anchor="middle" fill="' + fg + '">' + l2 + '</text></svg>';
const srcOf = u => /api\.maptiler\.com\/maps\/outdoor-v4-dark\//.test(u) ? 'mt-dark' : /maps\/outdoor-v4\//.test(u) ? 'mt' : /satellite-v4/.test(u) ? 'mtsat' : /pixelkarte-farbe/.test(u) ? 'swiss' : /swissimage/.test(u) ? 'swissimg' : /opentopomap/.test(u) ? 'topo' : /eox\.at/.test(u) ? 'sat' : /openstreetmap/.test(u) ? 'osm' : '?';
const fake = u => { const k = srcOf(u), z = /\/(\d+)\/(\d+)\/(\d+)\.(png|jpe?g)/.exec(u) || /\/(\d+)\/(\d+)\/(\d+)/.exec(u) || [], zz = z.slice(1, 4).join('/');
  return k === 'mt' ? svg('#e8efd8', '#35502a', 'MapTiler hell', zz) : k === 'mt-dark' ? svg('#1f2a33', '#e6eef5', 'MapTiler dunkel', zz) : k === 'mtsat' ? svg('#4d6b3c', '#e6eef5', 'MapTiler Satellit', zz)
    : k === 'swiss' ? svg('#f3dcd2', '#8a1c1c', 'Landeskarte swisstopo', zz) : k === 'swissimg' ? svg('#6b5a46', '#fff3d6', 'Luftbild swisstopo', zz) : svg('#d9d2c0', '#444', k, zz) };
async function open(o = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: o.dark ? 'dark' : 'light', viewport: { width: o.w || 800, height: 560 }, deviceScaleFactor: 1 });
  if (o.login !== false) await ctx.addCookies([{ name: 'bm_s', value: CK.slice(5), url: H }]);
  if (o.base) await ctx.addInitScript(b => { try { localStorage.setItem('bwBase', b) } catch (e) {} }, o.base);
  const reqs = []; /* [Quelle, Adresse] in Reihenfolge */
  const apis = []; ctx.on('request', r => { if (/\/api\//.test(r.url())) apis.push(r.url()) });
  await ctx.route(/api\.maptiler\.com|opentopomap|tile\.openstreetmap|eox\.at|geo\.admin\.ch/, r => { const u = r.request().url(), k = srcOf(u); reqs.push([k, u]);
    if ((o.failSwiss && /geo\.admin/.test(u))) return r.fulfill({ status: 503, body: 'x' });
    return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: fake(u) }) });
  await ctx.route(/open-meteo|overpass/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(H + (o.share ? '/share.html' : '/__kw.html') + (o.v ? '?v=' + o.v.join(',') : '')); await p.waitForTimeout(o.wait || 1500);
  const st = () => p.evaluate(() => ({ base: MapData.base, pick: MapData.pick, auto: MapData.auto, bk: M._bk, key: MapData.MT.key, sel: document.querySelector('.vm-base').value, opts: [...document.querySelectorAll('.vm-base option')].map(x => x.value), selText: document.querySelector('.vm-base').selectedOptions[0].textContent, att: document.querySelector('.vm-att').innerText.trim(), osmHidden: document.querySelector('.vm-osm').hidden, err: document.querySelector('.vm-terr').hidden ? '' : document.querySelector('.vm-terr').textContent, ls: localStorage.getItem('bwBase'), share: M._chShare() }));
  /* an Ansicht gehen, warten, die Abrufe seither zurückgeben */
  const go = async (la, lo, z, w = 700) => { const i0 = reqs.length; await p.evaluate(a => go(...a), [la, lo, z]); await p.waitForTimeout(w); const r = reqs.slice(i0); const set = [...new Set(r.map(x => x[0]))]; return { r, set, eff: await p.evaluate(() => M._bk) } };
  return { ctx, p, reqs, apis, errs, st, go };
}
const EMM = [46.95, 7.80, 11], EUR = [47, 10, 4];
/* 0 Schweizer Umriss: aus luftraum/laender.json (Natural Earth), nicht erfunden */
{ const T = await open(), res = await T.p.evaluate(() => ({ pts: [[8.2, 46.8], [7.6, 47.56], [2.35, 48.85], [9.19, 45.46], [6.15, 46.20], [8.5, 47.37], [11.5, 47.3], [5.0, 46.0], [9.0, 46.0]].map(q => MapData.chIn(q[0], q[1])) }));
  const L = JSON.parse(fs.readFileSync(R + 'luftraum/laender.json', 'utf8')).c.find(x => x.cc === 'CH').p[0].flat();
  const src = fs.readFileSync(R + 'map.js', 'utf8'), m = /const CHR=(\[[^\]]+\])/.exec(src); ok(m && JSON.stringify(JSON.parse(m[1])) === JSON.stringify(L), 'Umriss in map.js ist der Ring der Schweiz aus luftraum/laender.json (' + (L.length / 2) + ' Punkte)');
  ok(JSON.stringify(res.pts) === JSON.stringify([true, true, false, false, true, true, false, false, true]), 'Punkt-in-Umriss: Mittelland, Basel, Zürich, Genf, Tessin innen; Paris, Mailand, Tirol, Westalpen (Frankreich) aussen: ' + res.pts.join(','));
  await T.ctx.close() }
/* 1 hell, mit Schlüssel */
{ const T = await open({ wait: 1200, v: EMM }); const e = await T.go(...EMM), s = await T.st();
  ok(s.pick === 'auto' && s.auto === 'map' && s.sel === 'auto' && s.opts[0] === 'auto' && s.opts[1] === 'autosat' && ['mt', 'topo', 'osm', 'sat', 'swiss', 'mtsat', 'vec', 'swissimg'].every(k => s.opts.includes(k)), 'Standard «Automatisch» steht an erster Stelle, alle anderen Karten bleiben wählbar (' + s.opts.join(', ') + ')');
  ok(e.eff === 'swiss' && T.reqs.length > 0 && T.reqs.every(x => x[0] === 'swiss'), 'Emmental (Zoom 11, Anteil CH ' + s.share.toFixed(2) + '): Landeskarte, ' + T.reqs.length + ' Kacheln nur von swisstopo');
  ok(!T.reqs.some(x => x[0].startsWith('mt')), 'in der Schweiz wird gar keine MapTiler-Kachel abgerufen (auch nicht, während der Schlüssel unterwegs war)');
  ok(/© swisstopo/.test(s.att) && !/MapTiler|OpenStreetMap|OpenTopoMap/.test(s.att) && s.osmHidden === true, 'Attribution Landeskarte: nur «' + s.att + '»');
  ok(/Automatisch: Landeskarte swisstopo/.test(s.selText), 'Auswahl zeigt die aktive Karte: «' + s.selText + '»');
  if (SHOTS) await T.p.screenshot({ path: '/tmp/kw-hell-emmental.png' });
  const i0 = T.reqs.length, e2 = await T.go(...EUR), s2 = await T.st();
  ok(e2.eff === 'mt' && e2.set.length === 1 && e2.set[0] === 'mt', 'Europa-Übersicht (Zoom 4): MapTiler hell, ' + e2.r.length + ' Kacheln nur von MapTiler');
  ok(!e2.r.some(x => x[0] === 'swiss'), 'beim Wechsel zu MapTiler werden keine Landeskarten-Kacheln nachgeladen');
  ok(/© MapTiler/.test(s2.att) && /© OpenStreetMap-Mitwirkende/.test(s2.att) && (s2.att.match(/OpenStreetMap/g) || []).length === 1 && s2.osmHidden === true && !/swisstopo/.test(s2.att), 'Attribution MapTiler: «' + s2.att.split('·')[0].trim() + '», OpenStreetMap genau einmal, kein swisstopo');
  ok(/Automatisch: MapTiler/.test(s2.selText), 'Auswahl zeigt: «' + s2.selText + '»');
  const e3 = await T.go(...EMM); ok(e3.eff === 'swiss' && e3.r.every(x => x[0] === 'swiss'), 'zurück ins Emmental: wieder Landeskarte, keine MapTiler-Abrufe (' + e3.r.length + ' neue Kacheln, Rest im Zwischenspeicher)');
  const nn = T.reqs.length; await T.go(...EMM); await T.go(...EUR); ok(T.reqs.length === nn, 'hin und her: Kacheln kommen aus dem Zwischenspeicher, keine erneuten Abrufe');
  ok(!T.errs.length, 'keine Skriptfehler' + T.errs.join('|')); await T.ctx.close() }
/* 2 Zoom-Schwelle */
{ const T = await open(); const a = await T.go(46.8, 8.2, 8.9), b = await T.go(46.8, 8.2, 9.1), c = await T.go(46.8, 8.2, 8.7), d = await T.go(46.8, 8.2, 8.3), s = await T.st();
  ok(a.eff === 'mt' && b.eff === 'swiss' && c.eff === 'swiss' && d.eff === 'mt', 'Zoom-Hysterese bei Anteil CH 100 %: Zoom 8,9 → MapTiler; 9,1 → Landeskarte; 8,7 bleibt Landeskarte; 8,3 → MapTiler (Eintritt ≥ 9, Rückkehr < 8,5)'); await T.ctx.close() }
/* 3 Grenze: Anteil und Hysterese */
{ const T = await open(); await T.go(...EMM);
  /* Ansichten entlang 47,0°N von Westen nach Osten schieben: Anteil CH suchen, der zwischen 40 und 60 % liegt */
  const scan = await T.p.evaluate(() => { const o = []; for (let lo = 4.4; lo <= 7.2; lo += 0.05) { gos(46.2, lo, 10); o.push([+lo.toFixed(2), +M._chShare().toFixed(2), M._bk]) } return o });
  const mid = scan.find(x => x[1] > 0.45 && x[1] < 0.55);
  ok(!!mid, 'Genf, Zoom 10: Ansicht mit etwa 50 % Schweiz gefunden (Länge ' + (mid && mid[0]) + ', Anteil ' + (mid && mid[1]) + ')');
  /* frisch aus Frankreich kommend: unter 60 % → MapTiler; aus der Schweiz kommend: über 40 % → bleibt Landeskarte */
  const T2 = await open(); await T2.go(46.2, 4.5, 10); const fr = await T2.go(46.2, mid[0], 10); ok(fr.eff === 'mt', 'von Frankreich (0 % CH) her auf 50 % CH: MapTiler bleibt (Eintritt erst über 60 %)'); await T2.ctx.close();
  await T.go(46.2, 8.0, 10); const ch = await T.go(46.2, mid[0], 10); ok(ch.eff === 'swiss', 'aus der Schweiz (100 % CH) auf dieselbe Ansicht mit 50 % CH: Landeskarte bleibt (Rückkehr erst unter 40 %)');
  const seq = await T.p.evaluate(() => { const o = []; for (let lo = 7.0; lo >= 4.4; lo -= 0.05) { gos(46.2, lo, 10); o.push([+lo.toFixed(2), +M._chShare().toFixed(2), M._bk]) } return o });
  const sw = seq.findIndex(x => x[2] === 'mt'); ok(sw > 0 && seq[sw][1] <= 0.4 && seq[sw - 1][1] > 0.4, 'beim Verschieben nach Westen wechselt die Karte genau einmal, bei Anteil ' + seq[sw][1] + ' (davor ' + seq[sw - 1][1] + ')');
  const flips = seq.filter((x, i) => i && x[2] !== seq[i - 1][2]).length; ok(flips === 1, 'Hin-Schieben: ' + flips + ' Wechsel, kein Flackern');
  const back = await T.p.evaluate(() => { const o = []; for (let lo = 4.4; lo <= 7.2; lo += 0.05) { gos(46.2, lo, 10); o.push([+lo.toFixed(2), +M._chShare().toFixed(2), M._bk]) } return o });
  const sw2 = back.findIndex(x => x[2] === 'swiss'); ok(sw2 > 0 && back[sw2][1] > 0.6 && back[sw2 - 1][1] <= 0.6 && back.filter((x, i) => i && x[2] !== back[i - 1][2]).length === 1, 'Zurückschieben nach Osten: ein Wechsel, erst bei Anteil ' + back[sw2][1] + ' (>60 %); Lücke zwischen den Wechseln: ' + seq[sw][0] + ' / ' + back[sw2][0] + ' °E');
  if (SHOTS) { await T.p.evaluate(a => go(46.2, a, 10), mid[0]); await T.p.waitForTimeout(500); await T.p.screenshot({ path: '/tmp/kw-grenze-genf.png' }) }
  await T.ctx.close() }
/* 4 Alpenroute Hasle → Mailand */
{ const T = await open(); const all = await T.go(46.25, 8.5, 7.3);
  await T.p.evaluate(() => M.fit({ minLat: 45.40, maxLat: 47.05, minLon: 7.75, maxLon: 9.25 })); await T.p.waitForTimeout(700); const e = await T.p.evaluate(() => ({ b: M._bk, f: M._chShare(), z: Math.log2(M.s * 360 / 256) }));
  ok(e.b === 'mt', 'Alpenroute Hasle–Mailand im Bild (Zoom ' + e.z.toFixed(1) + ', Anteil CH ' + e.f.toFixed(2) + '): MapTiler');
  const g = await T.go(45.83, 9.03, 10), s = await T.st(); ok(g.eff === 'mt' && s.share < 0.6, 'Mitte an der Grenze (Chiasso, Zoom 10, Anteil CH ' + s.share.toFixed(2) + '): MapTiler (Hysterese: Eintritt erst über 60 %)');
  const g2 = await T.go(46.6, 8.3, 10); ok(g2.eff === 'swiss', 'Zentralschweiz Zoom 10: Landeskarte'); await T.ctx.close() }
/* 5 dunkel */
{ const T = await open({ dark: true }); const e = await T.go(...EMM), s = await T.st();
  ok(e.eff === 'mt' && e.set.length === 1 && e.set[0] === 'mt-dark' && !T.reqs.some(x => x[0] === 'swiss'), 'dunkel, Emmental Zoom 11: MapTiler dunkel (outdoor-v4-dark), keine Landeskarte'); ok(/MapTiler/.test(s.att) && !/swisstopo/.test(s.att), 'Attribution dunkel: MapTiler');
  if (SHOTS) await T.p.screenshot({ path: '/tmp/kw-dunkel-emmental.png' });
  await T.p.evaluate(() => MapData.setTiles('autosat')); const e2 = await T.go(...EMM); ok(e2.eff === 'swissimg', 'dunkel + «Satellit automatisch» im Emmental: Luftbild swisstopo (Satellit hat keinen Nachtmodus)'); await T.ctx.close() }
/* 6 Satellit automatisch */
{ const T = await open({ base: 'autosat' }); const e = await T.go(...EMM), s = await T.st();
  ok(s.pick === 'autosat' && s.auto === 'sat' && e.eff === 'swissimg' && e.set.length === 1 && e.set[0] === 'swissimg', 'Satellit automatisch, Emmental: Luftbild swisstopo (Quelle swissimage)'); ok(/© swisstopo/.test(s.att) && /OSM|OpenStreetMap/.test(s.att) && !/MapTiler/.test(s.att), 'Attribution Luftbild: «' + s.att + '» (Beschriftung aus OSM bleibt genannt)');
  ok(/Satellit automatisch: Luftbild swisstopo/.test(s.selText), 'Auswahl: «' + s.selText + '»');
  if (SHOTS) await T.p.screenshot({ path: '/tmp/kw-sat-emmental.png' });
  const e2 = await T.go(...EUR); ok(e2.eff === 'mtsat' && e2.set.length === 1 && e2.set[0] === 'mtsat', 'Satellit automatisch, Europa: MapTiler Satellit'); ok(!e2.r.some(x => x[0] === 'swissimg'), 'beim Wechsel keine Luftbild-Kacheln nachgeladen'); await T.ctx.close() }
/* 7 eigene Wahl bleibt */
for (const [b, want] of [['topo', 'topo'], ['mt', 'mt'], ['sat', 'sat'], ['osm', 'osm'], ['swiss', 'swiss'], ['mtsat', 'mtsat']]) {
  const T = await open({ base: b }); const e = await T.go(...EMM); const e2 = await T.go(...EUR), s = await T.st();
  ok(s.pick === b && s.auto === 0 && e.eff === want && e2.eff === (b === 'swiss' ? 'swiss' : want), 'eigene Wahl «' + b + '» bleibt im Emmental und in Europa (' + e.eff + ' / ' + e2.eff + ')' ); await T.ctx.close() }
{ const T = await open({ base: 'topo' }); const e = await T.go(...EMM); ok(e.set.length === 1 && e.set[0] === 'topo' && !T.reqs.some(x => x[0] === 'swiss' || x[0].startsWith('mt')), 'gewählt OpenTopoMap: im Emmental nur OpenTopoMap-Abrufe, keine swisstopo-, keine MapTiler-Abrufe'); await T.ctx.close() }
{ const T = await open(); await T.go(...EMM); await T.p.selectOption('.vm-base', 'topo'); await T.p.waitForTimeout(500); let s = await T.st(); ok(s.ls === 'topo' && s.auto === 0 && s.bk === 'topo', 'Nutzer wählt OpenTopoMap in der Auswahl: gespeichert «topo», Automatik aus');
  await T.p.selectOption('.vm-base', 'auto'); await T.p.waitForTimeout(500); s = await T.st(); ok(s.ls === 'auto' && s.auto === 'map' && s.bk === 'swiss', 'Nutzer wählt wieder «Automatisch»: gespeichert «auto», Landeskarte im Emmental');
  await T.p.selectOption('.vm-base', 'autosat'); await T.p.waitForTimeout(500); s = await T.st(); ok(s.ls === 'autosat' && s.bk === 'swissimg', 'Nutzer wählt «Satellit automatisch»: gespeichert «autosat», Luftbild'); await T.ctx.close() }
/* 8 bestehende Nutzer: nichts gespeichert, «auto», unbekannter Wert → Automatik */
{ const T = await open(); const s = await T.st(); ok(s.ls === null && s.pick === 'auto', 'ohne gespeicherte Wahl: Automatisch, und es wird nichts gespeichert (Wahl bleibt später änderbar)'); await T.ctx.close() }
{ const T = await open({ base: 'gibtsnicht' }); const s = await T.st(); ok(s.pick === 'auto' && s.auto === 'map', 'unbekannter gespeicherter Wert → Automatisch'); await T.ctx.close() }
/* 9 ohne Schlüssel */
{ env = Object.assign({}, ENV); delete env.MAPTILER_KEY; const T = await open(); const e = await T.go(...EMM), e2 = await T.go(...EUR), s = await T.st();
  ok(e.eff === 'swiss' && e2.eff === 'topo' && !T.reqs.some(x => x[0].startsWith('mt')) && !s.opts.some(k => /^mt/.test(k)), 'ohne Schlüssel: Emmental Landeskarte, Europa OpenTopoMap, keine MapTiler-Abrufe, keine MapTiler-Einträge'); ok(/OpenTopoMap/.test(s.att), 'Attribution ohne Schlüssel in Europa: «' + s.att + '»');
  await T.ctx.close();
  const T2 = await open({ dark: true }); const d = await T2.go(...EMM); ok(d.eff === 'topo', 'ohne Schlüssel, dunkel: wie bisher OpenTopoMap'); await T2.ctx.close();
  const T3 = await open({ base: 'autosat' }); const a = await T3.go(...EMM), b = await T3.go(...EUR); ok(a.eff === 'swissimg' && b.eff === 'sat', 'ohne Schlüssel, Satellit automatisch: Schweiz Luftbild swisstopo, sonst Sentinel-2'); await T3.ctx.close();
  const T4 = await open({ login: false }); const f = await T4.go(...EMM); ok(f.eff === 'swiss', 'nicht angemeldet: Landeskarte ohne Schlüssel'); await T4.ctx.close(); env = ENV }
/* 10 swisstopo nicht erreichbar → weiter mit MapTiler, nicht gleich Vektorkarte */
{ const T = await open({ failSwiss: true }); const e = await T.go(...EMM, 1500), s = await T.st(); ok(s.bk === 'mt' && /Landeskarte swisstopo nicht erreichbar/.test(s.err) && !s.err.includes(KEY) && T.reqs.some(x => x[0] === 'mt'), 'swisstopo antwortet nicht: MapTiler übernimmt, Hinweis «' + s.err + '»'); await T.ctx.close() }
/* 11 mehrere Karten gleichzeitig, jede mit eigener Ansicht */
{ const T = await open(); await T.p.evaluate(() => { const d = document.createElement('div'); d.id = 'm2'; d.style.height = '300px'; document.body.appendChild(d); window.M2 = new VMap(d); M2.c = { lat: 47, lon: 10 }; M2.s = 256 * 16 / 360; M2.draw(); go(46.95, 7.8, 11) }); await T.p.waitForTimeout(900);
  const r = await T.p.evaluate(() => [M._bk, M2._bk, document.querySelectorAll('.vm-tatt')[0].textContent, document.querySelectorAll('.vm-tatt')[1].innerText]); ok(r[0] === 'swiss' && r[1] === 'mt' && /swisstopo/.test(r[2]) && /MapTiler/.test(r[3]), 'zwei Karten auf einer Seite: jede wählt für ihre Ansicht (' + r.slice(0, 2).join(' / ') + '), eigene Attribution'); await T.ctx.close() }
/* 12 Seite ohne Konto (share.html): kein /api/maptiler-Abruf, Karte ohne Schlüssel */
{ const T = await open({ share: true, v: EMM }); const e = await T.go(...EMM), e2 = await T.go(...EUR), s = await T.st();
  ok(!T.reqs.some(x => x[0].startsWith('mt')) && !T.apis.some(u => /api\/maptiler/.test(u)) && s.key === '' && e.eff === 'swiss' && e2.eff === 'topo', 'share.html: kein MapTiler-Schlüsselabruf und keine MapTiler-Kacheln, Schweiz Landeskarte, sonst OpenTopoMap'); await T.ctx.close() }
await br.close(); srv.close();
console.log((bad ? 'FEHLER: ' + bad + ' von ' : 'alle ') + n + ' Kartenwahl-Tests ' + (bad ? '' : 'bestanden')); process.exit(bad ? 1 : 0);
