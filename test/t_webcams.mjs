/* Webcams (Windy Webcams API v3): Pages Function /api/webcams mit gemocktem fetch (mit Schlüssel, ohne Schlüssel, nicht angemeldet → 401, Fehler der Schnittstelle,
   Schlüssel nie in der Antwort, Adressen nur https auf windy.com, Sortierung nach Distanz, höchstens n) und die Ansicht im Reiter Wetter (webcam.js) mit gemocktem /api/webcams:
   Knopf, Liste, Alter/«veraltet», Höhe über/unter dem Start, Nebel-Hinweis nur aus den Wetterdaten, grosses Bild mit Link, Zeitraffer-Player, Landegebiet, «noch nicht eingerichtet», Hinweis windy.com.
   Die echte Windy-Schnittstelle wird nicht angesprochen (Attrappen). Wetter erfunden (test/mock.js).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_webcams.mjs [--shots]   Bilder: /tmp/webcams-*.png */
import { spawn } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), SHOTS = process.argv.includes('--shots');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const A = await import(R + 'lib/auth.js'), WF = await import(R + 'functions/api/webcams.js'), mw = await import(R + 'functions/_middleware.js');

/* ---------- 1 Function mit gemocktem fetch ---------- */
const KEY = 'WK' + crypto.randomBytes(10).toString('hex'), store = new Map();
const CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const ENV = { CACHE, AUTH: 'on', SESSION_SECRET: crypto.randomBytes(16).toString('hex'), WINDY_KEY: KEY };
await CACHE.put('u:pilot@example.org', JSON.stringify({ email: 'pilot@example.org', vorname: 'P', name: 'Q', pv: 0, ver: true }));
const CK = (await A.makeCookie(ENV, { email: 'pilot@example.org', pv: 0 })).split(';')[0], H0 = 'https://dev.balloonmanager.com';
const wc = (id, title, la, lo, o = {}) => Object.assign({ webcamId: id, title, status: 'active', lastUpdatedOn: new Date(Date.now() - 5 * 60e3).toISOString(),
  location: { city: 'Ort' + id, region: 'Bern', country_code: 'CH', latitude: la, longitude: lo }, images: { current: { icon: 'https://imgproxy.windy.com/i/' + id + '/icon.jpg', thumbnail: 'https://imgproxy.windy.com/i/' + id + '/thumb.jpg', preview: 'https://imgproxy.windy.com/i/' + id + '/preview.jpg' }, sizes: { icon: { width: 48, height: 48 }, thumbnail: { width: 200, height: 112 }, preview: { width: 400, height: 224 } } },
  player: { day: 'https://webcams.windy.com/webcams/public/embed/player/' + id + '/day', live: 'https://webcams.windy.com/webcams/public/embed/player/' + id + '/live' }, urls: { detail: 'https://www.windy.com/webcams/' + id } }, o);
const LAT = 46.9585, LON = 7.465, UP = [];
for (let i = 0; i < 12; i++) UP.push(wc(100 + i, 'Cam ' + i, LAT + 0.01 * (12 - i), LON, i === 3 ? { lastUpdatedOn: new Date(Date.now() - 3 * 3600e3).toISOString() } : {}));
UP.push(wc(900, 'Inaktiv', LAT + 0.0001, LON, { status: 'inactive' })); UP.push(wc(901, 'Böse', LAT + 0.0005, LON, { images: { current: { thumbnail: 'http://evil.example/x.jpg', preview: 'https://evil.example/y.jpg' } }, player: { day: 'https://evil.example/p' }, urls: { detail: 'javascript:alert(1)' } }));
const realFetch = globalThis.fetch; let seen = [], mode = 'ok', IMGC = 0;
globalThis.fetch = async (u, o) => { u = String(u); const im = /imgproxy\.windy\.com\/i\/(\d+)\//.exec(u); if (im) { IMGC++; return new Response(new Uint8Array([+im[1] - 100, 2, 3, 4]), { status: 200, headers: { 'content-type': 'image/jpeg' } }) } if (!/^https:\/\/api\.windy\.com\//.test(u)) return realFetch(u, o); seen.push({ u, h: o && o.headers });
  if (mode === 'ok') return new Response(JSON.stringify({ total: UP.length, webcams: UP }), { status: 200, headers: { 'content-type': 'application/json' } });
  if (mode === '401') return new Response('{}', { status: 401 }); if (mode === '429') return new Response('{}', { status: 429 }); if (mode === '500') return new Response('x', { status: 500 }); if (mode === 'throw') throw new Error('net') };
const viaMw = (p, o = {}, env = ENV) => mw.onRequest({ request: new Request(H0 + p, { headers: Object.assign({ 'accept-language': 'de-CH', 'cf-connecting-ip': '10.8.' + (n % 250) + '.1' }, o.cookie ? { cookie: o.cookie } : {}) }), env, data: {}, next: async q => WF.onRequestGet({ request: q || new Request(H0 + p), env, data: {} }) });
const Q = `/api/webcams?lat=${LAT}&lon=${LON}&r=30&n=8`;
{ const r = await viaMw(Q, { cookie: CK }), t = await r.text(), j = JSON.parse(t);
  ok(r.status === 200 && j.cams.length === 8 && /no-store/.test(r.headers.get('cache-control')), 'angemeldet: 200, höchstens 8 Webcams, Antwort no-store');
  ok(j.cams.every((c, i) => i === 0 || c.km >= j.cams[i - 1].km) && j.cams[1].title === 'Cam 11', 'sortiert nach Distanz (nächste zuerst)');
  ok(!t.includes(KEY) && !JSON.stringify(seen).includes('"u":"' + KEY), 'Schlüssel steht nie in der Antwort und nicht in der Adresse');
  const s = seen[0]; ok(s && /nearby=46\.9585%2C7\.4650%2C30/.test(s.u) && /include=images%2Clocation%2Cplayer%2Curls/.test(s.u) && s.h['x-windy-api-key'] === KEY, 'Windy-Abruf: nearby=lat,lon,Radius, include=images,location,player,urls, Kopf x-windy-api-key');
  ok(!t.includes('inactive') && !t.includes('Inaktiv'), 'inaktive Webcams werden ausgelassen');
  const c = j.cams.find(x => x.title === 'Cam 10'); ok(c && c.upd && c.img && c.img.u.endsWith('preview.jpg') && c.thumb.u.endsWith('thumb.jpg') && c.player.day && c.link === 'https://www.windy.com/webcams/110', 'Felder: Zeitpunkt, grosses Bild, Vorschau, Player, Link auf windy.com');
  ok(Object.keys(c).sort().join() === 'active,city,country,elev,id,img,km,lat,link,lon,player,region,thumb,title,upd', 'nur die nötigen Felder'); }
{ const r = await viaMw(`/api/webcams?lat=${LAT}&lon=${LON}&r=100&n=12`, { cookie: CK }), j = await r.json(), b = j.cams.find(x => x.id === '901');
  ok(b && b.img === null && b.thumb === null && !Object.keys(b.player).length && b.link === null, 'fremde Adressen (nicht https auf windy.com) werden verworfen') }
{ seen = []; const r = await viaMw('/api/webcams', { cookie: CK }); ok(r.status === 400 && !seen.length, 'ohne Koordinaten: 400, kein Windy-Abruf');
  const r2 = await viaMw('/api/webcams?lat=99&lon=7', { cookie: CK }); ok(r2.status === 400 && !seen.length, 'ungültige Koordinaten: 400') }
{ seen = []; const r = await viaMw(Q, {}), t = await r.text(); ok(r.status === 401 && !t.includes(KEY) && !seen.length, 'nicht angemeldet: 401, kein Windy-Abruf') }
{ seen = []; const r = await viaMw(Q, { cookie: 'bm_s=gefaelscht.1.0.abc' }); ok(r.status === 401 && !seen.length, 'gefälschtes Sitzungs-Cookie: 401') }
{ const r = await WF.onRequestGet({ request: new Request('https://www.balloonmanager.com' + Q, { headers: { 'cf-access-authenticated-user-email': 'pilot@example.org' } }), env: { CACHE, AUTH: 'off', WINDY_KEY: KEY }, data: {} }); ok(r.status === 401, 'Hauptseite: selbst gesetzter E-Mail-Kopf ohne Access-Nachweis reicht nicht') }
{ seen = []; const e2 = Object.assign({}, ENV); delete e2.WINDY_KEY; const r = await viaMw(Q, { cookie: CK }, e2), j = await r.json(); ok(r.status === 503 && j.err === 'nokey' && !seen.length, 'ohne Schlüssel: 503 {err:"nokey"}, kein Windy-Abruf');
  const e3 = Object.assign({}, ENV, { WINDY_KEY: 'x y<b>' }); const r3 = await viaMw(Q, { cookie: CK }, e3); ok(r3.status === 503 && (await r3.json()).err === 'nokey', 'ungültiger Schlüssel im Secret: wie ohne Schlüssel') }
for (const [m, st, er] of [['401', 503, 'badkey'], ['429', 503, 'limit'], ['500', 502, 'upstream'], ['throw', 502, 'upstream']]) { mode = m; const r = await viaMw(Q, { cookie: CK }), j = await r.json(), t = JSON.stringify(j); ok(r.status === st && j.err === er && !t.includes(KEY), 'Windy ' + m + ' → ' + st + ' ' + er + ', ohne Schlüssel in der Antwort') }
mode = 'ok';
/* Zwischenspeicher: Cache-API (nur in Cloudflare vorhanden) – hier mit Attrappe: zweiter Abruf ohne Windy, höchstens 10 Minuten */
{ const mem = new Map(); globalThis.caches = { default: { match: async rq => { const x = mem.get(rq.url); return x ? new Response(x.body, x.init) : undefined }, put: async (rq, rs) => { mem.set(rq.url, { body: await rs.text(), init: { headers: Object.fromEntries(rs.headers) } }) } } };
  seen = []; await viaMw(Q, { cookie: CK }); const a = seen.length; await viaMw(Q, { cookie: CK }); const [k, v] = [...mem][0] || [];
  ok(a === 1 && seen.length === 1 && v && /max-age=(\d+)/.exec(v.init.headers['cache-control']) && +/max-age=(\d+)/.exec(v.init.headers['cache-control'])[1] <= 600 && !/webcams\.cache\.invalid\/v3\/[^?]*[A-Za-z0-9]{20}/.test(k), 'Zwischenspeicher: 2. Abruf ohne Windy, höchstens 5 Minuten, Schlüssel nicht im Cache-Schlüssel');
  const r = await viaMw(Q, { cookie: CK }); ok(/private/.test(r.headers.get('cache-control')) && /no-store/.test(r.headers.get('cache-control')), 'Antwort an den Browser bleibt private, no-store'); delete globalThis.caches }

/* ---------- 1b Nebel-Einstufung der Bilder (fog=1, Workers-AI-Bindung AI gemockt) ---------- */
const ZBY = { 111: 'fog', 110: 'clear', 109: 'low_stratus', 108: 'unusable', 107: 'sea_of_fog' }; let AIC = [], AIMODE = 'ok';
const AI = { agreed: false, run: async (m, b) => { AIC.push({ m, b });
  if (AIMODE === 'throw') throw new Error('boom');
  if (AIMODE === 'license' && !AI.agreed) { if (b.prompt === 'agree') { AI.agreed = true; return {} } throw new Error('5016: you must agree to the license') }
  if (AIMODE === 'v2only' && b.messages) throw new Error('unsupported input');
  let id = 0; if (b.messages) { const u = b.messages[0].content[1].image_url.url; id = 100 + Buffer.from(u.split(',')[1], 'base64')[0] } else id = 100 + b.image[0];
  return { response: JSON.stringify({ z: ZBY[id] || 'clear', s: id === 109 ? 'unsure' : 'sure' }) } } };
const E2 = Object.assign({}, ENV, { AI });
{ AIMODE = 'license'; AIC = []; const r = await viaMw(Q + '&fog=1', { cookie: CK }, E2), j = await r.json();
  ok(r.status === 200 && j.ai === true && AIC.some(a => a.b.prompt === 'agree') && AI.agreed && j.cams.some(c => c.fog), 'Lizenz-Zustimmung: erste Abweisung → «agree» gesendet, danach läuft die Einstufung') }
{ AIMODE = 'ok'; AIC = []; IMGC = 0; const r = await viaMw(Q + '&fog=1', { cookie: CK }, E2), t = await r.text(), j = JSON.parse(t), by = id => j.cams.find(c => c.id === String(id));
  ok(j.ai === true && by(111).fog.z === 'nebel' && by(111).fog.s === 'sicher' && by(110).fog.z === 'klar' && by(109).fog.z === 'hochnebel_tief' && by(109).fog.s === 'unsicher' && by(108).fog.z === 'unbrauchbar', 'fog=1: Einstufung je Webcam (Nebel, klar, tiefer Hochnebel unsicher, Nacht/unbrauchbar)');
  ok(j.cams.filter(c => c.fog).length === 5 && j.cams.slice(5).every(c => !c.fog) && AIC.length === 4 && IMGC === 4, 'nur die nächsten 5 Webcams ausgewertet (Bild ohne Adresse zählt ohne KI-Aufruf), 4 KI-Aufrufe');
  ok(AIC[0].m === '@cf/meta/llama-3.2-11b-vision-instruct' && /^data:image\/jpeg;base64,/.test(AIC[0].b.messages[0].content[1].image_url.url) && AIC[0].b.max_tokens <= 60, 'Modell Llama 3.2 Vision, Bild als data-URL, wenig Ausgabe');
  ok(!t.includes('base64') && !t.includes(KEY), 'Antwort enthält keine Bilddaten und keinen Schlüssel') }
{ AIC = []; const r = await viaMw(Q, { cookie: CK }, E2), j = await r.json(); ok(!AIC.length && !j.cams.some(c => c.fog) && j.ai === undefined, 'ohne fog=1: keine KI-Aufrufe, keine Einstufung') }
{ AIC = []; const r = await viaMw(Q + '&fog=1', { cookie: CK }), j = await r.json(); ok(r.status === 200 && j.ai === false && !AIC.length && !j.cams.some(c => c.fog) && j.cams.length === 8, 'ohne AI-Bindung: Liste wie immer, ai:false, keine Einstufung (still aus)') }
{ AIMODE = 'throw'; const r = await viaMw(Q + '&fog=1', { cookie: CK }, E2), j = await r.json(); ok(r.status === 200 && j.cams.length === 8 && !j.cams.some(c => c.fog && c.fog.z !== 'unbrauchbar'), 'KI-Fehler: Liste bleibt, keine Einstufung, kein Absturz') }
{ AIMODE = 'v2only'; AIC = []; const r = await viaMw(Q + '&fog=1', { cookie: CK }, E2), j = await r.json(); ok(j.cams.find(c => c.id === '111').fog.z === 'nebel' && AIC.some(a => a.b.image), 'Rückfall: lehnt das Modell «messages» ab, geht es mit prompt+image') }
{ AIMODE = 'ok'; AIC = []; const r = await viaMw(`/api/webcams?lat=${LAT + 0.09}&lon=${LON}&r=30&n=8&fog=1`, { cookie: CK }, E2), j = await r.json(), c = j.cams[0];
  ok(c.id === '103' && c.fog.z === 'unbrauchbar' && !AIC.some(a => a.b.messages && Buffer.from(a.b.messages[0].content[1].image_url.url.split(',')[1], 'base64')[0] === 3), 'Aufnahme älter als 60 min: unbrauchbar, ohne KI-Aufruf') }
{ const P = WF.parseFog; ok(P({ response: '{"z":"sea_of_fog","s":"sure"}' }).z === 'nebelmeer_unten' && P('The image shows clear conditions').z === 'klar' && P({ response: 'blah' }) === null && P({ response: '{"z":"fog","s":"unsure"}' }).s === 'unsicher' && P({ response: { z: 'haze', s: 'sure' } }).z === 'dunst', 'Antwort der KI wird robust gelesen (JSON, Freitext, Unsinn → keine Einstufung)') }
{ const mem = new Map(); globalThis.caches = { default: { match: async rq => { const x = mem.get(rq.url); return x ? new Response(x.body, x.init) : undefined }, put: async (rq, rs) => { mem.set(rq.url, { body: await rs.text(), init: { headers: Object.fromEntries(rs.headers) } }) } } };
  AIC = []; await viaMw(Q + '&fog=1', { cookie: CK }, E2); const a = AIC.length; await viaMw(Q + '&fog=1', { cookie: CK }, E2);
  const fk = [...mem].filter(([k]) => /\/fog\//.test(k)); ok(a === 4 && AIC.length === 4 && fk.length === 4 && fk.every(([, v]) => /max-age=600/.test(v.init.headers['cache-control'])), 'Einstufung 10 Minuten im Cache: 2. Abruf ohne KI, Cache enthält nur Zustand, kein Bild'); delete globalThis.caches }
globalThis.fetch = realFetch;
/* Quellen: kein Schlüssel im Repository, nicht im Gerätespeicher */
{ const sw = fs.readFileSync(R + 'sw.js', 'utf8'), js = fs.readFileSync(R + 'webcam.js', 'utf8'), fn = fs.readFileSync(R + 'functions/api/webcams.js', 'utf8');
  { const P = require('./swprobe.cjs'); ok(/api\/webcams/.test(sw) && P.how('/api/webcams') === 'net' && P.how('/api/wx') === 'sw', 'sw.js legt /api/webcams nie im Gerätespeicher ab (Verhalten geprüft)') }
  ok(!/x-windy-api-key/i.test(js) && !/console\./.test(fn) && /env\.WINDY_KEY/.test(fn), 'Schlüssel nur serverseitig (webcam.js kennt ihn nicht, die Function schreibt kein Protokoll)');
  ok(/APP = .*webcam/.test(fs.readFileSync(R + 'functions/_middleware.js', 'utf8')) && JSON.parse(fs.readFileSync(R + '_routes.json', 'utf8')).include.includes('/webcam.js'), 'webcam.js in Middleware-Liste APP und _routes.json') }

/* ---------- 2 Ansicht im Reiter Wetter ---------- */
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)) } }); return j };
const { chromium } = require('playwright');
const PORT = 8800 + Math.floor(Math.random() * 150), H = 'http://localhost:' + PORT;
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1200, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = []; let camMode = 'ok', fakeNow = null, FOGZ = ['klar', 'klar', 'klar', 'klar'], NOAI = false; const FOGEL = [480, 500, 520, 540, 900];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/.test(u.href), r => r.abort());
/* Windy-Attrappen: Bilder als SVG, Player als kleine Seite */
await ctx.route(/imgproxy\.windy\.com/, r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="224"><rect width="400" height="224" fill="#6a8caf"/><text x="200" y="118" font-size="22" text-anchor="middle" fill="#fff">Webcam-Attrappe</text></svg>' }));
await ctx.route(/webcams\.windy\.com/, r => r.fulfill({ contentType: 'text/html', body: '<html><body style="margin:0;background:#123;color:#fff">Windy-Player-Attrappe</body></html>' }));
const POSTS = []; await ctx.route(/\/api\/camfog/, r => { if (r.request().method() === 'POST') { try { POSTS.push(JSON.parse(r.request().postData())) } catch (e) {} return r.fulfill({ json: { ok: true, f: [0, 0, 0, 0], n: 0 } }) } return r.fulfill({ json: { f: [0, 0, 0, 0], n: 0 } }) });
await ctx.route(/\/api\/webcams/, r => { const u = new URL(r.request().url()); CALLS.push(u.search); const la = +u.searchParams.get('lat'), lo = +u.searchParams.get('lon');
  if (camMode === 'nokey') return r.fulfill({ status: 503, json: { err: 'nokey' } }); if (camMode === 'empty') return r.fulfill({ json: { cams: [] } });
  /* Bildauswertung (fog=1) ausserhalb von Teil 3: am Fahrtag bei Tageslicht ruft die App sie von selbst ab (autoCheck) und das Register nutzt
     dieselbe Antwort – dann dieselbe Liste wie ohne fog, je Bild «klar» (wie die echte Schnittstelle: gleiche Webcams, zusätzlich Einstufung) */
  if (u.searchParams.get('fog') === '1' && fakeNow == null && !NOAI) return r.fulfill({ json: { ai: true, cams: camList(la, lo).map(c => Object.assign(c, { fog: { z: 'klar', s: 'sure' } })), at: Date.now() } });
  if (u.searchParams.get('fog') === '1') { const now = fakeNow || Date.now(); if (NOAI) return r.fulfill({ json: { cams: [{ id: '70', title: 'X', km: 1, lat: la, lon: lo, elev: 500, upd: new Date(now - 5 * 60e3).toISOString() }], ai: false } });
    return r.fulfill({ json: { ai: true, cams: FOGZ.map((z, i) => ({ id: String(60 + i), title: 'Nebelcam ' + i, city: 'Ort', region: 'Bern', country: 'CH', lat: la + 0.01 * i, lon: lo, elev: FOGEL[i], km: 2 + i, upd: new Date(now - 5 * 60e3).toISOString(), active: true,
      img: { u: 'https://imgproxy.windy.com/i/' + (60 + i) + '/preview.jpg', w: 400, h: 224 }, thumb: { u: 'https://imgproxy.windy.com/i/' + (60 + i) + '/thumb.jpg', w: 200, h: 112 }, player: {}, link: 'https://www.windy.com/webcams/' + (60 + i), fog: { z, s: 'sure' } })) } }) }
  return r.fulfill({ json: { cams: camList(la, lo), at: Date.now() } }) });
function camList(la, lo) {
  const mk = (id, t, km, ageMin, el) => ({ id: String(id), title: t, city: 'Ort', region: 'Bern', country: 'CH', lat: la, lon: lo, elev: el, km, upd: new Date(Date.now() - ageMin * 60e3).toISOString(), active: true,
    img: { u: 'https://imgproxy.windy.com/i/' + id + '/preview.jpg', w: 400, h: 224 }, thumb: { u: 'https://imgproxy.windy.com/i/' + id + '/thumb.jpg', w: 200, h: 112 }, player: { day: 'https://webcams.windy.com/webcams/public/embed/player/' + id + '/day', live: 'https://webcams.windy.com/webcams/public/embed/player/' + id + '/live' }, link: 'https://www.windy.com/webcams/' + id });
  return Math.abs(la - 46.9585) > 0.05 ? [mk(50, 'Landecam Nord', 1.2, 10, 480)] : [mk(1, 'Kamera nah', 0.8, 4, 760), mk(2, 'Kamera alt', 3.1, 200, null), mk(3, 'Kamera tief', 7.5, 30, 400), mk(4, 'Kamera gleich', 9, 59, 520)] }
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); CALLS.length = 0; await wait(1500); /* Abrufe der Seite vor dem Neuladen zählen nicht */
await ev(() => { const b = document.querySelector('#tabs button[data-tab="region"]'); if (b) { b.hidden = false; b.click() } }); await wait(900);
for (let i = 0; i < 60 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' && !!document.querySelector('#r-sites') })); i++) await wait(500);
ok(await ev(() => !!BWFL.cur() || !!BWFL.FL.region.info), 'Region gerechnet, Fahrt gewählt');
await ev(() => { if (!BWFL.cur()) BWFL.setCur(Object.assign({ tab: 'region' }, BWFL.FL.region.info)); BWFL.go('region', 'wx') }); await wait(1500);
const SITE = await ev(() => { const c = BWCAM.where(); return c && c.S });
ok(SITE && Math.abs(SITE.lat - 46.9585) < 0.01 && SITE.elev != null, 'Startplatz der Fahrt gefunden (Koordinaten und Höhe): ' + JSON.stringify(SITE));
const REGB = '#wx-reg [data-wxr="webcams"]', reg = await ev(() => [...document.querySelectorAll('#wx-reg [role="tab"]')].map(b => b.dataset.wxr));
ok(reg.join() === 'fahrt,hoehe,karte,stationen,webcams' && await ev(b => !!document.querySelector(b) && /Webcams/.test(document.querySelector(b).textContent), REGB), 'Reiter Wetter: Register «Webcams» rechts neben «Stationen» (' + reg.join(' · ') + ')');
ok(!(await ev(() => document.querySelector('[data-bwcam-btn]'))), 'kein separater Knopf mehr');
/* Fahrtag bei Tageslicht (gleiche Bedingung wie fogCond in webcam.js): die App holt die Nebel-Einstufung von selbst (genau ein Abruf mit fog=1),
   sonst gar nichts. Die Liste selbst wird nie vor dem Antippen geholt. Ergebnis hängt von der Uhrzeit des Laufs ab, die Prüfung nicht. */
await ev(() => BWCAM.autoCheck()); await wait(800);
{ const fogDay = await ev(() => { try { const S = BW.S1(BW.Q.site), e = B.evalWin(S, BW.Q.day || 0, BW.Q.win || 'am', BW.SET.th), tz = B.zoneAt ? B.zoneAt(S) : null, t = Date.now(), s = B.sunTimes(t, S.lat, S.lon);
    return !!(e && !e.past && B.zday(e.start, tz) === B.zday(t, tz) && t >= s.rise - 30 * 60e3 && t <= s.set) } catch (x) { return false } });
  ok(!CALLS.some(c => !/fog=1/.test(c)) && CALLS.length === (fogDay ? 1 : 0), 'vor dem Antippen des Registers: kein Abruf der Liste' + (fogDay ? ' (Fahrtag, hell: nur die eine Nebel-Einstufung)' : '') + ': ' + JSON.stringify(CALLS)) }
/* ohne Landegebiet */
await ev(() => { const w = BWCAM.where; BWCAM.hook.where = () => { const x = w(); return x && { c: x.c, S: x.S, L: null } } });
await ev(b => document.querySelector(b).click(), REGB); await wait(1200);
const txt = () => ev(() => document.querySelector('#wx-cams') ? document.querySelector('#wx-cams').innerText : '');
let T = await txt();
ok(CALLS.length === 1 && /lat=46\.9585/.test(CALLS[0]) && /lon=7\.4650/.test(CALLS[0]) && /r=30/.test(CALLS[0]) && /n=8/.test(CALLS[0]), 'Abruf mit Startplatz, 30 km, höchstens 8: ' + CALLS[0]);
ok(await ev(() => document.querySelectorAll('.bwcam-c').length) === 4 && /Kamera nah/.test(T) && /0,8 km/.test(T) && /Kamera tief/.test(T), 'Liste: 4 Webcams mit Namen und Distanz');
ok(await ev(() => document.querySelectorAll('.bwcam-th img').length) === 4 && await ev(() => [...document.querySelectorAll('.bwcam-th')].every(a => /^https:\/\/www\.windy\.com\/webcams\//.test(a.href))), 'Vorschaubilder da, jedes Bild ist auf windy.com verlinkt');
ok(/vor 4 min/.test(T) && /vor 3,3 h/.test(T), 'Zeitpunkt der Aufnahme als Alter (vor 4 min, vor 3,3 h)');
{ const cs = await ev(() => [...document.querySelectorAll('.bwcam-c')].map(c => ({ t: c.querySelector('b').textContent, old: !!c.querySelector('.bwcam-b.old'), ok: !!c.querySelector('.bwcam-b.ok'), h: [...c.querySelectorAll('.bwcam-b.hi')].map(x => x.textContent).join() })));
  ok(cs[1].old && !cs[0].old && !cs[2].old && !cs[3].old && cs[0].ok, 'älter als 1 h: «veraltet» gelb markiert (D-12, rot nur Wetter/Luftraum), 59 min noch nicht: ' + JSON.stringify(cs.map(c => c.old)));
  ok(/über dem Start/.test(cs[0].h) && /unter dem Start/.test(cs[2].h) && /Starthöhe/.test(cs[3].h), 'Höhe relativ zum Start: ' + cs.map(c => c.h).join(' | '));
  ok(cs[1].h === '' || /dem Start|Starthöhe/.test(cs[1].h), 'Kamera ohne Windy-Höhe: Höhenmodell oder «unbekannt», nichts erfunden') }
ok(/kein Nebel- oder Hochnebel-Hinweis in den Wetterdaten/.test(T) && !/Landegebiet/.test(T), 'Nebel-Hinweis: ohne Nennung in den Wetterdaten steht das ehrlich da; ohne Landegebiet kein 2. Abschnitt');
ok(/Webcams provided by windy\.com/.test(T) && /add new webcam/.test(T) && await ev(() => [...document.querySelectorAll('.bwcam-ft a')].map(a => a.href).join()) === 'https://www.windy.com/,https://www.windy.com/webcams/add', 'Hinweis «Webcams provided by windy.com – add new webcam» mit beiden Links');
if (SHOTS) await p.screenshot({ path: '/tmp/webcams-liste.png' });
/* Nebel-Hinweis aus den Wetterdaten der Fahrt */
await ev(() => { const c = BWFL.cur(); BWFL.setCur(Object.assign({}, c, { why: 'Hochnebel bis 1200 m möglich' })) }); await ev(() => document.querySelector('[data-camref]').click()); await wait(800);
ok(/Hochnebel bis 1200 m möglich/.test(await txt()) && !/kein Nebel- oder Hochnebel-Hinweis/.test(await txt()), 'Nebel-Hinweis erscheint, wenn die Wetterdaten der Fahrt ihn nennen');
ok(CALLS.length === 2 && /lat=46\.9585/.test(CALLS[1]), '«Aktualisieren» ruft neu ab');
/* grosses Bild und Player */
await ev(() => document.querySelector('.bwcam-c [data-camopen]').click()); await wait(600);
{ const d = await ev(() => { const i = document.querySelector('.bwcam-d img'); return i && { src: i.src, nw: i.naturalWidth, w: i.getBoundingClientRect().width, link: i.closest('a') && i.closest('a').href } });
  ok(d && /preview\.jpg/.test(d.src) && d.link === 'https://www.windy.com/webcams/1' && d.w <= 400.5, 'Antippen: grosses Bild, auf windy.com verlinkt, nicht gestreckt (' + (d && Math.round(d.w)) + ' px)') }
await ev(() => document.querySelector('[data-camplay][data-p="day"]').click()); await wait(800);
{ const f = await ev(() => { const i = document.querySelector('.bwcam-d iframe'); return i && { src: i.src, sb: i.getAttribute('sandbox') } }); ok(f && /embed\/player\/1\/day/.test(f.src) && !/allow-top-navigation/.test(f.sb), 'Zeitraffer-Player von windy.com eingebettet (sandbox ohne Top-Navigation)') }
ok(await ev(() => !!document.querySelector('.bwcam-d a[href="https://www.windy.com/webcams/1"] button, .bwcam-pl a[href="https://www.windy.com/webcams/1"]')), 'Link «Auf windy.com öffnen»');
if (SHOTS) await p.screenshot({ path: '/tmp/webcams-gross.png' });
/* Schliessen */
await ev(() => document.querySelector('#wx-reg [data-wxr="fahrt"]').click()); await wait(300); await ev(b => document.querySelector(b).click(), REGB); await wait(300); ok(await ev(() => document.querySelector('.bwcam-d')) !== null, 'Register wechseln und zurück: geöffnete Webcam bleibt offen');
/* mit Landegebiet */
await ev(() => { const w = BWCAM.where; BWCAM.hook.where = () => { const x = w(); return x && { c: x.c, S: x.S, L: { lat: x.S.lat + 0.15, lon: x.S.lon + 0.1, elev: 450 } } } });
CALLS.length = 0; await ev(() => document.querySelector('[data-camref]').click()); await wait(1200); T = await txt();
ok(CALLS.length >= 1 && CALLS.some(c => !/lat=46\.9585/.test(c)) && /Landegebiet/.test(T) && /Landecam Nord/.test(T) && /über dem Start|unter dem Start|Starthöhe/.test(T), 'mit Landegebiet: zweiter Abschnitt «Landegebiet» mit eigenem Abruf (Startplatz kommt aus dem Merker unter 4 Minuten)');
{ const hs = await ev(() => [...document.querySelectorAll('.bwcam-sec')].map(x => x.textContent)); ok(hs.length === 2 && /^Startplatz/.test(hs[0]) && hs[1] === 'Landegebiet', 'Abschnitte: ' + hs.join(' | ')) }
/* Handy hell/dunkel */
for (const dark of [false, true]) { await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); await wait(300);
  const m = await ev(() => { const s = document.querySelector('#wx-cams'); return { w: s.getBoundingClientRect().width, sw: s.scrollWidth, cw: s.clientWidth } });
  ok(m.w <= 390 && m.sw <= m.cw + 1, '390 px ' + (dark ? 'dunkel' : 'hell') + ': Ansicht ohne waagrechten Überlauf (' + JSON.stringify(m) + ')'); if (SHOTS) await p.screenshot({ path: '/tmp/webcams-390-' + (dark ? 'dunkel' : 'hell') + '.png' }) }

/* ohne Schlüssel */
camMode = 'nokey'; CALLS.length = 0; await ev(() => { BWCAM.hook.where = () => { const x = BWCAM.where(); return x } }); await wait(300); await ev(() => document.querySelector('[data-camref]').click()); await wait(1000);
ok(/Webcams noch nicht eingerichtet/.test(await txt()), 'ohne Schlüssel: Hinweis «Webcams noch nicht eingerichtet»');
camMode = 'empty'; await ev(() => document.querySelector('[data-camref]').click()); await wait(1000);
ok(/Keine Webcam im Umkreis von 30 km/.test(await txt()), 'keine Webcam im Umkreis: ehrliche Meldung');

/* ---------- 3 Nebel auf den Bildern: Einfluss auf die Berechnung (nur Fahrtag, nur verschärfen) ---------- */
camMode = 'ok'; await ev(() => { BWCAM.hook.where = () => { const x = BWCAM.where.call(); return x } });
{ const hk = await ev(() => B.evalHook && B.evalHook.win === BWCAM.adj); ok(hk, 'core.js: evalWin ruft den Haken der Webcams auf');
  /* a) zukünftiger Tag: keine Bildauswertung, keine Wirkung */
  CALLS.length = 0; const fut = await ev(() => { BW.Q.day = 2; BW.Q.win = 'am'; const S = BW.S1(BW.Q.site), b = B.evalWin(S, 2, 'am', BW.SET.th); return b && { lv: b.lv, why: b.why.length } });
  await ev(() => BWCAM.autoCheck(true)); await wait(600);
  ok(!CALLS.some(c => /fog=1/.test(c)) && !(await ev(() => BWCAM.fogInfo())), 'zukünftiger Tag: kein Abruf mit Bildauswertung (fog=1), keine Einstufung');
  const adjF = await ev(() => { const S = BW.S1(BW.Q.site); BWCAM.FOGST[S.lat.toFixed(2) + ',' + S.lon.toFixed(2)] = { at: Date.now(), lv: 2, n: 4, nFog: 4, txt: 'x' }; const m = { lv: 0, why: [], start: Date.now() + 2 * 864e5, past: false }; BWCAM.adj(S, m); delete BWCAM.FOGST[S.lat.toFixed(2) + ',' + S.lon.toFixed(2)]; return m });
  ok(adjF.lv === 0 && !adjF.why.length, 'zukünftiger Tag: selbst eine vorhandene Nebel-Einstufung ändert die Ampel nicht'); 
  /* b) Fahrtag (Uhr im Test auf 09:00 gestellt, hell) */
  const T9 = await ev(() => { const d = new Date(); d.setHours(9, 0, 0, 0); return d.getTime() }); fakeNow = T9;
  await ev(t => { window.__realNow = Date.now; Date.now = () => t }, T9);
  const win = await ev(() => { const S = BW.S1(BW.Q.site); for (const w of ['am', 'pm']) { const e = B.evalWin(S, 0, w, BW.SET.th); if (e && !e.past && BWCAM.where) { BW.Q.day = 0; BW.Q.win = w; return { w, lv: e.lv, why: e.why.slice() } } } return null });
  ok(!!win, 'Fahrtag: heutiges Fenster nicht vorbei (' + JSON.stringify(win) + ')');
  const ev0 = () => ev(() => { const S = BW.S1(BW.Q.site), e = B.evalWin(S, 0, BW.Q.win, BW.SET.th), f = BWCAM.fogInfo(); return { lv: e.lv, why: e.why.slice(), txt: f && f.txt, flv: f && f.lv } });
  const run = async z => { FOGZ = z; CALLS.length = 0; await ev(() => BWCAM.autoCheck(true)); await wait(700); return ev0() };
  const base = win.lv;
  let r = await run(['nebel', 'hochnebel_tief', 'klar', 'klar']);
  ok(CALLS.some(c => /fog=1/.test(c)) && r.flv === 1 && r.lv >= Math.max(base, 1) && r.why.includes('Nebel auf Webcams sichtbar'), '2 von 4 Webcams sehen Nebel: Punkt «Nebel auf Webcams sichtbar», mindestens Gelb (Basis ' + base + ' → ' + r.lv + ')');
  { const it = await ev(() => BWFL.chk().items.find(x => /Webcams/.test(x.txt))); ok(it && it.lv >= 1 && it.reg === 'webcams', '«Zu prüfen» enthält den Punkt, «ansehen» führt ins Register Webcams: ' + JSON.stringify(it)) }
  r = await run(['nebel', 'nebel', 'nebel', 'klar']); ok(r.flv === 2 && r.lv === 2, '3 Webcams sehen Nebel: Rot');
  r = await run(['nebel', 'hochnebel_tief', 'dunst', 'klar', 'nebel']); ok(r.flv === 1 && r.lv >= 1 && /2 von 4/.test(r.txt), 'Kamera 900 m darüber (> 150 m Höhenunterschied) zählt nicht mit: 2 von 4, nur Gelb: ' + r.txt);
  FOGZ = ['nebel', 'nebel', 'dunst', 'klar'].slice(0, 2); r = await run(['nebel', 'nebel']); ok(r.flv === 2 && r.lv === 2, 'alle (2 von 2) auswertbaren Webcams sehen Nebel: Rot');
  r = await run(['klar', 'klar', 'klar', 'klar']);
  ok(r.flv === 0 && r.lv <= base && /kein Nebel sichtbar \(4 von 4 Kameras klar, Stand \d\d:\d\d\)/.test(r.txt) && !r.why.includes('Nebel auf Webcams sichtbar'), 'alle klar: «kein Nebel sichtbar (4 von 4 Kameras klar, Stand hh:mm)», Ampel nie schlechter (' + base + ' → ' + r.lv + ')');
  /* klare Bilder heben die Nebelwarnung des Modells auf (David 29.12.2026) – nur für das laufende oder gleich beginnende Fenster */
  { const m = await ev(() => { const S = BW.S1(BW.Q.site), a = { fogM: true, start: Date.now(), past: false }, b = { fogM: true, start: Date.now() + 3 * 3600e3, past: false }, c = { fogM: false, start: Date.now(), past: false }; BWCAM.pre(S, a); BWCAM.pre(S, b); BWCAM.pre(S, c); return [a.noFog === true, b.noFog === true, c.noFog === true] });
    ok(m[0] && !m[1] && !m[2], 'klare Bilder: Nebelwarnung des laufenden Fensters aufgehoben; Fenster erst in 3 h oder ohne Nebelwarnung: unberührt ' + JSON.stringify(m)) }
  { const fogOn = () => ev(() => { const S = BW.S1(BW.Q.site); window.__sv = { d: S.h.dew_point_2m, w: S.h.wind_speed_10m, c: S.h.cloud_cover_low }; S.h.dew_point_2m = S.h.temperature_2m.map(v => v == null ? v : v - 0.2); S.h.wind_speed_10m = S.h.wind_speed_10m.map(() => 3); S.h.cloud_cover_low = (S.h.cloud_cover_low || S.h.temperature_2m).map(() => 95) });
    const fogOff = () => ev(() => { const S = BW.S1(BW.Q.site); S.h.dew_point_2m = window.__sv.d; S.h.wind_speed_10m = window.__sv.w; S.h.cloud_cover_low = window.__sv.c });
    const st = () => ev(() => { const S = BW.S1(BW.Q.site), e = B.evalWin(S, 0, BW.Q.win, BW.SET.th); return { fogM: e.fogM, noFog: !!e.noFog, fog: e.why.filter(x => /ebel/.test(x)), lifted: BWCAM.lifted() } });
    await fogOn(); let q = await st(); ok(q.fogM && q.noFog && !q.fog.length && q.lifted, 'Modell sagt Nebel, 4 Kameras klar: Nebelwarnung entfällt (' + JSON.stringify(q) + ')');
    ok(/Webcams zeigen keinen Nebel – Nebelwarnung des Modells aufgehoben/.test(await ev(() => { const S = BW.S1(BW.Q.site); return BWFOG.html(S, B.evalWin(S, 0, BW.Q.win, BW.SET.th)) })), 'Nebelkarte in der Region sagt dasselbe');
    FOGZ = ['nebel', 'klar', 'klar', 'klar']; await ev(() => BWCAM.autoCheck(true)); await wait(700); q = await st(); ok(q.fogM && !q.noFog && q.fog.length >= 1, 'eine Kamera sieht Nebel: Nebelwarnung des Modells bleibt (' + q.fog.join(' | ') + ')');
    await ev(() => { const S = BW.S1(BW.Q.site), k = S.lat.toFixed(2) + ',' + S.lon.toFixed(2), c = BWCAM.FOGST[k]; BWCAM.FOGST[k] = Object.assign({}, c, { lv: 0, nFog: 0, clear: true, nSure: 2, at: Date.now() - 31 * 60e3 }) }); q = await st(); ok(!q.noFog && q.fog.length >= 1, 'Einstufung älter als 30 min: hebt nichts mehr auf');
    await fogOff() }
  r = await run(['nebel', 'klar', 'klar', 'klar']); ok(r.flv === 0 && /einzelne Kamera, nicht gewertet/.test(r.txt), 'eine einzelne Kamera mit Nebel: nur Info, nicht gewertet');
  r = await run(['klar', 'klar', 'klar', 'klar', 'nebelmeer_unten']); ok(r.flv === 0 && /Nebelmeer unter Kamera auf 900 m/.test(r.txt), 'Nebelmeer unter einer höheren Kamera: Hinweis «Nebelmeer unter Kamera auf 900 m», nicht als Startplatz-klar gewertet');
  r = await run(['nebel', 'nebel', 'klar', 'klar']);
  await ev(b => document.querySelector(b).click(), '#wx-reg [data-wxr="fahrt"]'); await wait(200); await ev(b => document.querySelector(b).click(), REGB); await wait(300); await ev(() => document.querySelector('[data-camref]').click()); await wait(900); T = await txt();
  ok(/KI-Einschätzung: Nebel \(sicher\)/.test(T) && /KI-Einschätzung: klar/.test(T) && /Nebel auf den Bildern/.test(T) && /das Bild selbst zählt/.test(T), 'Register Webcams: «KI-Einschätzung: Nebel (sicher)» je Bild, mit Hinweis auf automatische Schätzung');
  if (SHOTS) await p.screenshot({ path: '/tmp/webcams-ki.png' });
  NOAI = true; FOGZ = ['nebel', 'nebel', 'nebel', 'nebel']; await ev(() => { const S = BW.S1(BW.Q.site); delete BWCAM.FOGST[S.lat.toFixed(2) + ',' + S.lon.toFixed(2)] }); await ev(() => BWCAM.autoCheck(true)); await wait(600);
  r = await ev0(); ok(r.flv == null && r.lv === base, 'ohne AI-Bindung (ai:false): Funktion still aus, Berechnung unverändert'); NOAI = false;
  ok(POSTS.length >= 1 && POSTS.length <= 2 && POSTS.every(x => [0, 1].includes(x.mf) && [0, 1].includes(x.of) && (x.mf || x.of) && Object.keys(x).sort().join() === 'lat,lon,mf,of' && String(x.lat).length <= 5), 'Lernen: ein Vergleich Modell gegen Webcams je Platz und Stunde gemeldet, nur Feld und zwei Ja/Nein-Werte: ' + JSON.stringify(POSTS));
  await ev(() => { Date.now = window.__realNow }); fakeNow = null }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' FEHLER' : 'alle ' + n + ' Webcam-Tests bestanden'); process.exit(bad ? 1 : 0);
