/* Widget: Startplatz anzeigen und «aktueller Ort» (Wunsch David 19.12.2026). Teil 1 ohne Browser: Einstellungen, Rundung des Orts, Speichern nur bei
   Verschiebung, Löschen beim Wechsel, Antwort mit Startplatz; Teil 2: Vorberechnung ohne Netz (erfundenes Wetter) für «ein Startplatz», «aktueller Ort», «alle»;
   Teil 3: Bild (KWGT) und Scriptable-Skript mit Attrappe – Kopfzeile zeigt den Startplatz, das Skript schickt bei «aktueller Ort» den Ort mit.
   Echte iPhones und Android-Geräte prüft dieser Test NICHT. Aufruf: NODE_PATH=$(npm root -g) node test/t_widget_ort.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const A = await import(R + 'lib/auth.js'), api = await import(R + 'functions/api/widget.js'), WL = await import(R + 'lib/widget.js');
/* ---------- 1 ---------- */
ok(WL.okCfg({ site: 'here' }).site === 'here' && WL.okCfg({ site: 'here' }).sel.region.join() === 'here' && WL.okCfg({ site: 'hasle' }).sel.region.join() === 'hasle' && WL.okCfg({ sel: { region: ['hasle', 'waldhaus', 'hasle', '<x>', 'weyer', 'raebloch'], gas: ['augsburg', 'here'] } }).sel.region.join() === 'hasle,waldhaus,weyer' && WL.okCfg({ sel: { gas: ['augsburg', 'here'] } }).sel.gas.join() === 'augsburg' && WL.okCfg({ site: '<script>' }).site === '' && !Object.keys(WL.okCfg({}).sel).length, 'Einstellung Startplätze je Art: höchstens 3, doppelte und Unsinn weg, «aktueller Ort» nur Region, ältere Einzelwahl übernommen');
{ const L = WL.okLoc('47.0193', '7.6563'); ok(L.lat === 47.02 && L.lon === 7.66 && WL.okLoc('x', 1) === null && WL.okLoc(0, 0) === null && WL.okLoc(95, 7) === null, 'Ort auf 0,02° gerundet (rund 2 km); ungültige Werte verworfen') }
ok(!WL.locMoved({ lat: 47.02, lon: 7.66, at: Date.now() }, { lat: 47.02, lon: 7.68 }) && WL.locMoved({ lat: 47.02, lon: 7.66, at: Date.now() }, { lat: 47.1, lon: 7.66 }) && WL.locMoved({ lat: 47.02, lon: 7.66, at: Date.now() - 13 * 3600e3 }, { lat: 47.02, lon: 7.66 }), 'neuer Ort nur bei > 2,5 km Verschiebung oder nach 12 h gespeichert');
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) } };
const env = { CACHE, AUTH: 'on' }, H = 'https://dev.balloonmanager.com', E = 'o@example.org';
await CACHE.put('u:' + E, JSON.stringify({ email: E, vorname: 'O', name: 'X', pv: 0, ver: true, plan: 'full', until: Date.now() + 864e5 }));
const ck = (await A.makeCookie(env, { email: E, pv: 0 })).split(';')[0];
const rq = (p, o = {}) => new Request(H + p, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.7' }, o.cookie ? { cookie: o.cookie } : {}, o.h || {}), body: o.body ? JSON.stringify(o.body) : undefined });
const G = async (p, o) => { const r = await api.onRequestGet({ request: rq(p, o), env }); return { st: r.status, j: /json/.test(r.headers.get('content-type') || '') ? await r.json() : new Uint8Array(await r.arrayBuffer()) } };
const P = async b => (await api.onRequestPost({ request: rq('/api/widget', { body: b, cookie: ck }), env })).json();
const key = (await P({ act: 'key' })).key, cfg = () => JSON.parse(store.get('wgc:' + E));
await P({ act: 'cfg', kinds: ['region'], days: 3, site: 'hasle' });
ok(cfg().sel && cfg().sel.region.join() === 'hasle', 'Startplatz in den Einstellungen gespeichert');
await G('/api/widget?la=47.0193&lo=7.6563', { h: { 'x-bm-widget': key } });
ok(!cfg().here, 'Ort wird nur bei «aktueller Ort» gespeichert');
await P({ act: 'cfg', kinds: ['region'], days: 3, site: 'here' });
let r = await G('/api/widget', { h: { 'x-bm-widget': key } }); ok(r.j.loc === 1 && !cfg().here, 'Antwort sagt dem Widget «Ort mitschicken» (loc), noch kein Ort gespeichert');
r = await G('/api/widget?la=47.0193&lo=7.6563', { h: { 'x-bm-widget': key } }); const h1 = cfg().here;
ok(h1 && h1.lat === 47.02 && h1.lon === 7.66 && h1.at > 0 && !JSON.stringify(cfg()).includes('47.0193'), 'Ort gerundet gespeichert (nie genauer)');
await G('/api/widget?la=47.025&lo=7.67', { h: { 'x-bm-widget': key } }); ok(cfg().here.at === h1.at, 'kleine Bewegung: nichts neu gespeichert');
await G('/api/widget?la=46.95&lo=7.44', { h: { 'x-bm-widget': key } }); ok(cfg().here.lat === 46.94 || cfg().here.lat === 46.96, 'grosse Bewegung: neuer Ort gespeichert');
await P({ act: 'cfg', kinds: ['region'], days: 3, site: '' }); ok(!('here' in cfg()), 'anderer Startplatz gewählt: gespeicherter Ort gelöscht');
{ const now = Date.now(), d0 = WL.zday(now); await CACHE.put('wgd:' + E, JSON.stringify({ at: now, kinds: { region: { at: now, cells: [{ d: d0, w: 'pm', c: 'g', site: 'Waldhaus' }], lab: { m: 'site', n: 'Waldhaus' } } } }));
  r = await G('/api/widget', { h: { 'x-bm-widget': key } }); ok(r.j.rows[0].s && r.j.rows[0].s.n === 'Waldhaus' && !/example\.org/.test(JSON.stringify(r.j)), 'Antwort enthält den Startplatz der Zeile, keine E-Mail') }
{ const r1 = await G('/api/widget?a=G', { h: { 'x-bm-widget': key } }), w1 = cfg().want;
  ok(r1.st === 200 && w1 && +w1.gas > Date.now() - 60000 && !cfg().kinds.includes('gas') && r1.j.rows.length === 1 && r1.j.rows[0].a === 'G', 'Widget mit Parameter G, Gas nicht angehakt: Gas wird vorgemerkt und als eigene Zeile geliefert');
  await G('/api/widget?map=G', { h: { 'x-bm-widget': key } }); ok(cfg().want.gas === w1.gas, 'gleicher Tag: nicht erneut geschrieben');
  { const EU = (await import(R + 'lib/widgeteu.js')).EU; ok(EU.land.length > 150 && EU.places.some(p => p[0] === 'Hamburg') && EU.places.some(p => p[0] === 'Kyiv'), 'Widget-Karte: Europa-Grundkarte (Länder, Städte) für weite Fahrten vorhanden') }
  ok(WL.effKinds({ kinds: ['region'], want: { gas: Date.now(), eco: Date.now() - 15 * 864e5 } }).join() === 'region,gas' && WL.wantOf('', 'g').join() === 'gas' && !WL.wantOf('<x>', '').length, 'vorgemerkte Arten gelten 14 Tage') }
/* Widget auf mehreren Geräten (Wunsch David 20.12.2026): weiteres Gerät bekommt einen eigenen Schlüssel, die anderen laufen weiter */
{ const okK = async k => (await G('/api/widget', { h: { 'x-bm-widget': k } })).st === 200;
  const k1 = (await P({ act: 'key' })).key, r2 = await P({ act: 'add' }), k2 = r2.key;
  ok(k1 !== k2 && await okK(k1) && await okK(k2) && r2.dev === 2, 'zweites Gerät (iPad): eigener Schlüssel, das iPhone läuft weiter (2 Geräte)');
  const ks = [k1, k2]; for (let i = 0; i < 4; i++) ks.push((await P({ act: 'add' })).key);
  ok(!(await okK(k1)) && await okK(ks[5]) && (await P({ act: 'cfg', kinds: ['region'], days: 3 })).cfg && JSON.parse(store.get('wgc:' + E)).khs.length === 5, 'höchstens 5 Geräte: das älteste fällt weg');
  const k7 = (await P({ act: 'key' })).key; ok(await okK(k7) && !(await okK(ks[5])) && !(await okK(k2)), '«Neuer Schlüssel»: alle bisherigen Geräte abgeschaltet');
  await P({ act: 'revoke' }); ok(!(await okK(k7)) && ![...store.keys()].some(x => x.startsWith('wgk:')), 'Widerrufen: kein Schlüssel mehr gültig, keine Reste im Speicher');
  await P({ act: 'key' }); await P({ act: 'add' }); await A.wipeUser(env, E).catch(() => {}); ok(![...store.keys()].some(x => x.startsWith('wgk:')), 'Konto gelöscht: alle Geräte-Schlüssel entfernt') }
ok(WL.okCfg({ asite: 'thun' }).sel.alpen.join() === 'thun' && WL.okCfg({ asites: ['thun', 'hasle'] }).sel.alpen.join() === 'thun,hasle' && !WL.okCfg({ asite: '../x' }).sel.alpen, 'Einstellung Startorte Alpen: ältere Felder übernommen');
const X0 = { here: 'Standort', kn: { region: 'Region', alpen: 'Alpenüberquerung' }, allS: c => 'Bester von ' + c, multiS: c => c + ' Plätze' };
const X = { here: 'Standort', allS: c => 'Bester von ' + c + ' Startplätzen', multiS: c => c + ' Startplätze' };
ok(WL.placeLine({ rows: [{ k: 'region', a: 'R', s: { m: 'here', n: 'bei Waldhaus' } }] }, Object.assign({ kn: { region: 'Region' } }, X)) === 'Region · Standort bei Waldhaus' && WL.placeLine({ rows: [{ a: 'R', s: { m: 'all', c: 5 } }, { a: 'A', s: { m: 'site', n: 'Hasle' } }] }, X) === 'R Bester von 5 Startplätzen · A Hasle' && WL.placeLine({ rows: [{ k: 'alpen', a: 'A' }] }, Object.assign({ kn: { alpen: 'Alpenüberquerung' } }, X)) === 'Alpenüberquerung' && WL.placeLine({ rows: [{ a: 'R' }, { a: 'A' }] }, X) === '', 'Kopfzeile: eine Art → «Art · Startplatz» (Art ausgeschrieben); mehrere Arten → je Kürzel; ohne Angabe leer (dann «Balloon Manager»)');
/* ---------- 2 Vorberechnung ---------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bmwg-')), KV = path.join(dir, 'kv.json'), pre = path.join(dir, 'pre.js');
const WX = '(la,lo,z)=>({sp:z<1200?9:z<3000?28:45,dir:z<1500?300:340})';
fs.writeFileSync(pre, `const mock=require(${JSON.stringify(R + 'test/mock.js')});const wx=${WX};
globalThis.__fetchText=async url=>{if(/overpass|ballonfrieden|ensemble-api|past_days=3/.test(url))throw new Error('im Test nicht verfügbar');
  const M=mock.make(wx,{elev:()=>500}),j=M(url),d=Math.floor((Date.now()-Date.UTC(2026,10,30))/864e5)*864e5;
  (Array.isArray(j)?j:[j]).forEach(o=>{if(o.hourly)o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.sunrise.map(s=>new Date(Date.parse(s+'Z')+d).toISOString().slice(0,16));o.daily.sunset=o.daily.sunset.map(s=>new Date(Date.parse(s+'Z')+d).toISOString().slice(0,16))}});return JSON.stringify(j)};`);
const T = Date.now();
fs.writeFileSync(KV, JSON.stringify({ 'u:a@example.org': JSON.stringify({ team: true }), 'u:b@example.org': JSON.stringify({ team: true }), 'u:c@example.org': JSON.stringify({ team: true }), 'u:d@example.org': JSON.stringify({ team: true }),
  'wgc:a@example.org': JSON.stringify({ kinds: ['region'], days: 2, kh: 'h1', site: 'waldhaus' }),
  'wgc:b@example.org': JSON.stringify({ kinds: ['region'], days: 2, kh: 'h2', site: 'here', here: { lat: 47.02, lon: 7.66, at: T } }),
  'wgc:c@example.org': JSON.stringify({ kinds: ['region'], days: 2, kh: 'h3' }),
  'wgc:d@example.org': JSON.stringify({ kinds: ['region'], days: 2, kh: 'h4', site: 'here' }),
  'u:e@example.org': JSON.stringify({ team: true }), 'wgc:e@example.org': JSON.stringify({ kinds: ['alpen'], days: 2, kh: 'h5', asite: 'thun' }),
  'u:f@example.org': JSON.stringify({ team: true }), 'wgc:f@example.org': JSON.stringify({ kinds: ['region', 'alpen'], days: 2, kh: 'h6', sel: { region: ['waldhaus', 'gruenenmatt'], alpen: ['thun', 'hasle'] } }),
  'u:g@example.org': JSON.stringify({ team: true }), 'wgc:g@example.org': JSON.stringify({ kinds: ['weit', 'eco'], days: 2, kh: 'h7', sel: { weit: ['waldhaus'], eco: ['gruenenmatt'] }, want: { gas: Date.now() } }) }));
let out = ''; try { out = execFileSync('node', ['-r', pre, R + 'tools/widget.js'], { env: Object.assign({}, process.env, { KV_FILE: KV, RETRY_MS: '10' }), encoding: 'utf8', timeout: 300000 }) } catch (e) { out = (e.stdout || '') + (e.stderr || '') }
console.log(out.trim().split('\n').map(l => '    | ' + l).join('\n'));
const K = JSON.parse(fs.readFileSync(KV, 'utf8')), D = e => K['wgd:' + e] && JSON.parse(K['wgd:' + e]).kinds.region;
const a = D('a@example.org'), b = D('b@example.org'), c = D('c@example.org'), d = D('d@example.org');
ok(a && a.lab && a.lab.m === 'site' && a.lab.n === 'Waldhaus' && a.cells.length && a.cells.every(x => x.site === 'Waldhaus'), 'ein Startplatz gewählt: nur dieser gerechnet, Name im Widget');
ok(b && b.lab && b.lab.m === 'here' && b.lab.n === 'bei Ballonwiese Blaser' && b.cells.length > 0 && b.cells.every(x => x.sid === 'here'), 'aktueller Ort: am gemeldeten Ort gerechnet, Name vom nächsten Startplatz (' + (b && b.lab && b.lab.n) + ')');
ok(c && c.lab && (c.lab.m === 'all' ? c.lab.c > 1 : c.lab.m === 'site') && c.cells.length > 0, 'alle Startplätze: bester je Fenster, Widget zeigt «Bester von N» (' + JSON.stringify(c && c.lab) + ')');
ok(d && !d.err && !d.cells.length && d.lab && d.lab.m === 'here', 'aktueller Ort ohne gemeldeten Ort: keine erfundene Ampel, kein Fehler (Leerzustand)');
ok(!/example\.org|47\.02|7\.66|Waldhaus|Blaser/.test(out), 'Protokoll ohne Adressen, Orte und Koordinaten');
{ const e = K['wgd:e@example.org'] && JSON.parse(K['wgd:e@example.org']).kinds.alpen;
  ok(e && e.cells.length > 0 && e.cells.every(x => x.site === 'Thun') && e.lab && e.lab.n === 'Thun', 'Alpen: Startort fürs Widget (Thun) statt der Liste im Reiter (' + (e && e.cells.length) + ' Fenster)');
  const M = e && e.map; ok(M && M.s && M.s[2] === 'Thun' && M.p.length > 0 && M.p.every(p => p.q.length >= 2 && p.q.length <= 33 && /^[gyrn]$/.test(p.c)) && JSON.stringify(M).length < 12000, 'Karte: je Fenster eine vereinfachte Linie (≤ 33 Punkte), Startort, klein (' + (M ? JSON.stringify(M).length : 0) + ' Zeichen)');
  globalThis.__MAP = M }
{ const F = K['wgd:f@example.org'] && JSON.parse(K['wgd:f@example.org']).kinds, r = F && F.region, a = F && F.alpen;
  ok(r && r.sub && r.sub.length === 2 && r.sub[0].lab.n === 'Waldhaus' && r.sub[1].lab.n === 'Grünenmatt' && r.sub.every(x => x.cells.length && x.cells.every(y => y.site === x.lab.n)), 'Region mit zwei festen Startplätzen: je Startplatz eigene Ampeln');
  ok(a && a.sub && a.sub.length === 2 && a.sub.map(x => x.lab && x.lab.n).join() === 'Thun,Hasle' && a.sub.every(x => x.cells.every(y => y.site === x.lab.n)) && a.map && a.map.ss.length === 2, 'Alpen mit zwei Startorten: je Startort eigene Ampeln, Karte mit beiden Starts');
  const j = WL.compact({ kinds: ['region', 'alpen'], days: 2 }, JSON.parse(K['wgd:f@example.org']), Date.now(), H);
  ok(j.rows.length === 4 && j.rows.map(x => x.a + ' ' + WL.rowSite(x, X0)).join(' | ') === 'R Waldhaus | R Grünenmatt | A Thun | A Hasle', 'Widget: vier Zeilen, vorne je Art und Startplatz – ' + j.rows.map(x => x.a + ' ' + WL.rowSite(x, X0)).join(' | '));
  const G2 = K['wgd:g@example.org'] && JSON.parse(K['wgd:g@example.org']).kinds;
  ok(G2 && G2.weit && G2.weit.lab && G2.weit.lab.n === 'Waldhaus' && !G2.weit.err && G2.eco && G2.eco.lab && G2.eco.lab.n === 'Grünenmatt' && !G2.eco.err, 'Weit ab Waldhaus und Eco ab Grünenmatt fest gewählt (' + JSON.stringify(G2 && [G2.weit.lab, G2.eco.lab, G2.weit.err, G2.eco.err]) + ')') 
  ok(G2 && G2.gas && G2.gas.cells.length && !G2.gas.err && G2.gas.map && G2.gas.map.p.length, 'vom Widget verlangtes Gas wird vorberechnet, mit Karte (' + JSON.stringify(G2 && G2.gas && [G2.gas.cells.length, G2.gas.err, G2.gas.map && G2.gas.map.p.length]) + ')') }
/* ---------- 3 Bild und Scriptable ---------- */
{ const M = globalThis.__MAP || { s: [46.76, 7.63, 'Thun'], p: [{ d: WL.zday(Date.now() + 864e5), w: 'am', c: 'g', q: [[46.76, 7.63], [46.2, 8.0], [45.8, 8.4]] }] };
  const kk = (await P({ act: 'key' })).key; await P({ act: 'cfg', kinds: ['alpen', 'region'], days: 3, sel: { alpen: ['thun'] } });
  await CACHE.put('wgd:' + E, JSON.stringify({ at: Date.now(), kinds: { alpen: { at: Date.now(), cells: [], map: M, lab: { m: 'site', n: 'Thun' } } } }));
  const png1 = await G('/api/widget?map=A&g=l&t=dark', { h: { 'x-bm-widget': kk } }), sig = b => b && b[0] === 137 && b[1] === 80;
  ok(png1.st === 200 && sig(png1.j) && png1.j.length > 5000, 'Schnittstelle ?map=A: Kartenbild (PNG, ' + (png1.j.length || 0) + ' Byte)');
  const png2 = await G('/api/widget?map=A&g=m&w=338&h=158&t=light&l=fr', { h: { 'x-bm-widget': kk } }); const dims = b => [new DataView(b.buffer, b.byteOffset).getUint32(16), new DataView(b.buffer, b.byteOffset).getUint32(20)];
  ok(png2.st === 200 && sig(png2.j) && dims(png2.j)[0] === 676 && dims(png2.j)[1] === 316, 'Grösse aus w/h (338×158 pt, 2-fach) ' + dims(png2.j));
  ok((await G('/api/widget?map=A')).st === 401, 'Kartenbild nur mit Widget-Schlüssel');
  await P({ act: 'cfg', kinds: ['region'], days: 3 }); const png3 = await G('/api/widget?map=A&g=m', { h: { 'x-bm-widget': kk } });
  ok(png3.st === 200 && sig(png3.j), 'Art nicht gewählt: Bild mit Hinweis statt Fehler');
  for (const g of ['s', 'm', 'l', 'xl']) { const b = await WL.mapPng({ k: 'alpen', a: 'A', s: { m: 'site', n: 'Thun' } }, M, { size: g, now: Date.now() }); ok(sig(b) && b.length > 2000, 'Kartenbild Grösse ' + g) }
  ok(sig(await WL.mapPng({ k: 'alpen', a: 'A' }, null, { size: 'm' })) && sig(await WL.mapPng(null, { s: null, p: [{ d: '2020-01-01', w: 'am', c: 'r', q: [[46, 7], [46, 7]] }] }, { size: 's' })), 'Kartenbild ohne Daten oder mit Unsinn: kein Absturz') }
const now = Date.now(), d0 = WL.zday(now + 864e5), dat = { at: now, kinds: { region: { at: now, cells: [{ d: d0, w: 'am', c: 'g' }], lab: { m: 'here', n: 'bei Waldhaus' } } } };
const J1 = WL.compact({ kinds: ['region'], days: 5, site: 'here' }, dat, now, H), J0 = WL.compact({ kinds: ['region'], days: 5 }, { at: now, kinds: { region: { at: now, cells: [{ d: d0, w: 'am', c: 'g' }] } } }, now, H);
ok(WL.pngKey(J1, {}, now) !== WL.pngKey(J0, {}, now), 'Bild wird neu gezeichnet, wenn sich der Startplatz ändert (Zwischenspeicher-Schlüssel)');
{ const p1 = await WL.png(J1, { now, size: 'm' }), p0 = await WL.png(J0, { now, size: 'm' }); ok(p1.length > 1000 && Buffer.compare(Buffer.from(p1), Buffer.from(p0)) !== 0, 'Bild (KWGT) zeichnet den Kopf mit Startplatz') }
/* Strecke über offenem Meer steht im Widget dabei (27.12.2026) */
{ const C = require(R + 'tools/widgetcalc.js'), t0 = Date.now() + 864e5, q = { ok: true, lv: 1, t0, seaKm: 214.4, site: { id: 'x', n: 'X', lat: 46.7, lon: 12.2 }, notes: ['a', 'b', 'c', 'Strecke über Meer (214 km)'], path: [{ lat: 46.7, lon: 12.2 }, { lat: 43.6, lon: 13.4 }] }, c = C.resCells({}, [q], 5), m = C.mapOf({}, [q], c);
  ok(m.p[0].sea === 214 && /^Strecke über Meer/.test(c[0].why) && !('sea' in C.mapOf({}, [Object.assign({}, q, { seaKm: 0 })], c).p[0]), 'Vorberechnung gibt die Meerstrecke mit und nennt sie zuerst') }
const { render } = require(R + 'test/scriptable_dom.js'), { chromium } = require('playwright'), SRC = fs.readFileSync(R + 'widget/balloon-manager-widget.js', 'utf8');
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const wp = await (await br.newContext({ deviceScaleFactor: 1, timezoneId: 'Europe/Zurich' })).newPage(), KEY = 'bmw_' + 'c'.repeat(32);
  let s = await render(wp, { src: SRC, data: J1, param: KEY, fam: 'medium', loc: [47.0193, 7.6563] });
  ok(s.allTexts.includes('Region · Standort bei Waldhaus') && !s.allTexts.includes('Balloon Manager') && s.syms.includes('location.fill') && !s.issues.length, 'iPhone mittel: Kopf «Region · Standort bei Waldhaus» mit Ortszeichen statt «Balloon Manager»' + (s.issues.length ? ': ' + s.issues.join('; ') : ''));
  ok(s.req.length === 2 && !/la=/.test(s.req[0].url) && /\?la=47\.02&lo=7\.66$/.test(s.req[1].url), 'iPhone: bei «aktueller Ort» Ort grob (2 Stellen) mitschicken – ' + s.req.map(x => x.url.replace(/^https:\/\/[^/]+/, '')).join(' , '));
  s = await render(wp, { src: SRC, data: J1, param: KEY, fam: 'medium', cache: JSON.stringify(J1), loc: [47.0193, 7.6563] });
  ok(s.req.length === 1 && /\?la=47\.02&lo=7\.66$/.test(s.req[0].url), 'iPhone: weiss es schon (letzte Antwort), Ort gleich beim ersten Abruf');
  s = await render(wp, { src: SRC, data: J1, param: KEY, fam: 'medium' });
  ok(s.req.length === 1 && s.allTexts.includes('Region · Standort bei Waldhaus'), 'iPhone: Standort nicht erlaubt → Widget zeigt trotzdem die letzten Ampeln, kein Absturz');
  s = await render(wp, { src: SRC, data: J0, param: KEY, fam: 'medium', loc: [47, 7] });
  ok(s.req.length === 1 && !s.locAsked && s.allTexts.includes('Region'), 'ohne «aktueller Ort»: kein Standort abgefragt, Kopf nennt die Art');
  const J2 = WL.compact({ kinds: ['region', 'alpen'], days: 5 }, { at: now, kinds: { region: { cells: [{ d: d0, w: 'am', c: 'g' }], lab: { m: 'all', c: 5 } }, alpen: { cells: [{ d: d0, w: 'am', c: 'y' }], lab: { m: 'site', n: 'Ballonwiese Blaser' } } } }, now, H);
  for (const fam of ['small', 'medium', 'large']) { s = await render(wp, { src: SRC, data: J2, param: KEY, fam });
    if (fam === 'small') ok(s.allTexts.some(t => /^(Region · Bester von 5 Startplätzen|Alpen · Ballonwiese Blaser)$/.test(t)) && !s.issues.length, 'iPhone klein: eigene Zeile mit dem Startplatz der Art des grossen Lichts, passt' + (s.issues.length ? ': ' + s.issues.join('; ') : ''));
    else ok(s.allTexts.some(t => /Bester von 5 Startplätzen/.test(t) && /Ballonwiese Blaser/.test(t)) && !s.issues.length, 'iPhone ' + fam + ': zwei Arten → «R Bester von 5 Startplätzen · A Ballonwiese Blaser», passt' + (s.issues.length ? ': ' + s.issues.join('; ') : '')) }
  s = await render(wp, { src: SRC, data: J1, param: KEY, fam: 'small', loc: [47.0193, 7.6563] });
  ok(s.allTexts.includes('Region · Standort bei Waldhaus') && !s.issues.length, 'iPhone klein: «Region · Standort bei Waldhaus» unter dem Kopf' + (s.issues.length ? ': ' + s.issues.join('; ') : ''));
  /* Fehler 20.12.2026 (iPhone, gross, nur Region): Lampen ragten aus den Tagesspalten – auf allen iPhone-Breiten prüfen */
  { const J5 = WL.compact({ kinds: ['region'], days: 5 }, { at: now, kinds: { region: { cells: [0, 1, 2, 3, 4].flatMap(i => ['am', 'pm'].map(w => ({ d: WL.zday(now + i * 864e5), w, c: 'g' }))), lab: { m: 'all', c: 7 } } } }, now, H);
    for (const scr of [430, 393, 375]) for (const fam of ['medium', 'large']) { s = await render(wp, { src: SRC, data: J5, param: KEY, fam, screen: scr });
      ok(!s.err && !s.issues.length && s.lamps >= 10, 'iPhone ' + scr + ' ' + fam + ', eine Art: alle Lampen in ihren Tagesspalten' + (s.issues.length ? ': ' + s.issues.join('; ') : '')) } }
  /* iPad: alle Grössen inkl. «extra gross» */
  for (const scr of [1024, 834]) for (const fam of ['small', 'medium', 'large', 'extraLarge']) { s = await render(wp, { src: SRC, data: J2, param: KEY, fam, screen: scr });
    ok(!s.err && !s.issues.length && s.lamps > 0, 'iPad ' + (scr === 1024 ? '12,9″' : '11″') + ' ' + fam + ': passt, Ampeln sichtbar' + (s.err ? ': ' + s.err.slice(0, 200) : s.issues.length ? ': ' + s.issues.join('; ') : '')) }
  /* Karte im Widget: Parameter «A K» */
  s = await render(wp, { src: SRC, data: J2, param: KEY + ' A K', fam: 'large', screen: 393, mapImg: 'data:image/png;base64,iVBORw0KGgo=' });
  ok(s.fitImg && !s.bgImg && /\/api\/widget\?map=A&g=l&w=338&h=354&t=(dark|light)&l=de&s=3$/.test(s.mapReq || ''), 'Parameter «A K»: Widget zeigt das Kartenbild in seiner Grösse – ' + (s.mapReq || '').replace(/^https:\/\/[^/]+/, ''));
  s = await render(wp, { src: SRC, data: J2, param: KEY + ' AK', fam: 'medium', mapImg: 'x' }); ok(s.fitImg && !s.bgImg && /map=A&g=m/.test(s.mapReq || ''), 'auch «AK» zusammengeschrieben');
  s = await render(wp, { src: SRC, data: J2, param: KEY + ' A K', fam: 'medium' }); ok(!s.fitImg && !s.bgImg && s.lamps > 0 && !s.issues.length, 'Kartenbild nicht ladbar: Widget zeigt die Ampeln');
  /* mehrere Widgets mit einem Schlüssel: Parameter «A» zeigt nur die Alpen */
  s = await render(wp, { src: SRC, data: J2, param: KEY + ' A', fam: 'medium' });
  ok(s.allTexts.includes('Alpenüberquerung · Ballonwiese Blaser') && !s.allTexts.includes('R') && s.allTexts.includes('A') && !s.issues.length, 'Parameter «A»: nur Alpenüberquerung, Kopf «Alpenüberquerung · Ballonwiese Blaser»' + (s.issues.length ? ': ' + s.issues.join('; ') : ''));
  s = await render(wp, { src: SRC, data: J2, param: KEY + ' R fr', fam: 'medium' });
  ok(s.allTexts.includes('Région · Meilleur de 5 sites'), 'Parameter «R» mit Sprache: nur Region (' + s.allTexts[0] + ')');
  s = await render(wp, { src: SRC, data: J2, param: KEY + ' G', fam: 'medium' });
  ok(s.allTexts.some(t => /R Bester von 5/.test(t)), 'Parameter mit nicht gewählter Art: alle Zeilen statt leeres Widget');
  { const k2 = WL.onlyRows(J2, 'a'), k3 = WL.onlyRows(J2, 'x;drop'); ok(k2.rows.length === 1 && k2.rows[0].k === 'alpen' && k3.rows.length === 2, 'Bild-Adresse &a=A: nur Alpen; Unsinn ignoriert') }
} finally { await br.close() }
/* ---------- 4 Mein Profil → Widget im Browser (profil.html lädt app.js nicht) ---------- */
{ const { spawn } = await import('node:child_process'), PORT = 8000 + Math.floor(Math.random() * 800), HS = 'http://localhost:' + PORT;
  const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
  await new Promise(q => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) q() }));
  const b2 = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try { const c = await b2.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 900 } });
    await c.route(/open-meteo|tile\.|opentopomap|overpass|meteoblue|rainviewer|google|gstatic|aviationweather|maptiler/, q => q.abort());
    const p = await c.newPage(); p.on('dialog', d => d.dismiss()); await p.goto(HS + '/__login?u=david'); await p.waitForTimeout(1500);
    /* Neue Konten starten ohne Vorlage (24.12.2026); der Betreiber bekommt einmalig die früheren festen Eco- und Weitfahrt-Plätze in die eigene Liste – darauf warten */
    await p.waitForFunction(() => window.BW && BW.SET && BW.SET.farSitesV1 && BW.SET.ecoSitesV1, null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1500); await p.goto(HS + '/profil.html#widget'); await p.waitForTimeout(3500);
    const st = await p.evaluate(() => { const q = k => [...document.querySelectorAll('#wg-ed [data-wgs^="' + k + '|"]')].map(x => x.dataset.wgs.split('|')[1]); return { r: q('region'), a: q('alpen'), w: q('weit'), e: q('eco'), g: q('gas') } });
    ok(st.r.includes('here') && st.r.includes('toblach') && st.a.includes('hasle') && st.a.includes('thun') && st.w.includes('belp') && st.e.includes('pontarlier') && st.g.includes('augsburg'), 'Profil: je Art Startplätze zum Anhaken  (R ' + st.r.length + ', A ' + st.a.length + ', W ' + st.w.length + ', E ' + st.e.length + ', G ' + st.g.length + ')');
    const sent = []; p.on('request', q => { if (/\/api\/widget$/.test(q.url()) && q.method() === 'POST') try { sent.push(JSON.parse(q.postData())) } catch (e) {} });
    const ck = async s => p.evaluate(s => { const x = document.querySelector('#wg-ed ' + s); x.checked = true; x.dispatchEvent(new Event('change', { bubbles: true })) }, s);
    await ck('[data-wgk="alpen"]'); await ck('[data-wgk="gas"]');
    ok(await p.evaluate(() => !document.querySelector('[data-wgf="gas"]').hidden && document.querySelector('[data-wgf="weit"]').hidden), 'Profil: Startplätze nur für angehakte Arten sichtbar');
    for (const x of ['region|pontarlier', 'region|montbeliard', 'alpen|thun', 'alpen|hasle', 'gas|augsburg']) await ck('[data-wgs="' + x + '"]');
    await ck('[data-wgs="region|toblach"]');
    ok(await p.evaluate(() => document.querySelector('[data-wgs="region|belp"]').disabled), 'Profil: höchstens drei je Art (weitere gesperrt)');
    await p.evaluate(() => document.querySelector('#wg-save').click()); await p.waitForTimeout(1500); const cf = sent.find(x => x.act === 'cfg');
    ok(cf && cf.sel && cf.sel.region.join() === 'pontarlier,montbeliard,toblach' && cf.sel.alpen.slice().sort().join() === 'hasle,thun' && cf.sel.gas.join() === 'augsburg' && cf.site === '', 'Profil: Startplätze je Art gespeichert ' + JSON.stringify(cf && cf.sel));
  } finally { await b2.close(); srv.kill() } }
console.log(bad ? bad + ' von ' + n + ' fehlgeschlagen' : n + '/' + n + ' Startplatz-Tests bestanden'); process.exit(bad ? 1 : 0);
