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
const realFetch = globalThis.fetch; let seen = [], mode = 'ok';
globalThis.fetch = async (u, o) => { u = String(u); if (!/^https:\/\/api\.windy\.com\//.test(u)) return realFetch(u, o); seen.push({ u, h: o && o.headers });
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
globalThis.fetch = realFetch;
/* Quellen: kein Schlüssel im Repository, nicht im Gerätespeicher */
{ const sw = fs.readFileSync(R + 'sw.js', 'utf8'), js = fs.readFileSync(R + 'webcam.js', 'utf8'), fn = fs.readFileSync(R + 'functions/api/webcams.js', 'utf8');
  ok(/api\/webcams/.test(sw), 'sw.js legt /api/webcams nie im Gerätespeicher ab');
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
const CALLS = []; let camMode = 'ok', camUpd = null;
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/.test(u.href), r => r.abort());
/* Windy-Attrappen: Bilder als SVG, Player als kleine Seite */
await ctx.route(/imgproxy\.windy\.com/, r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="224"><rect width="400" height="224" fill="#6a8caf"/><text x="200" y="118" font-size="22" text-anchor="middle" fill="#fff">Webcam-Attrappe</text></svg>' }));
await ctx.route(/webcams\.windy\.com/, r => r.fulfill({ contentType: 'text/html', body: '<html><body style="margin:0;background:#123;color:#fff">Windy-Player-Attrappe</body></html>' }));
await ctx.route(/\/api\/webcams/, r => { const u = new URL(r.request().url()); CALLS.push(u.search); const la = +u.searchParams.get('lat'), lo = +u.searchParams.get('lon');
  if (camMode === 'nokey') return r.fulfill({ status: 503, json: { err: 'nokey' } }); if (camMode === 'empty') return r.fulfill({ json: { cams: [] } });
  const mk = (id, t, km, ageMin, el) => ({ id: String(id), title: t, city: 'Ort', region: 'Bern', country: 'CH', lat: la, lon: lo, elev: el, km, upd: new Date(Date.now() - ageMin * 60e3).toISOString(), active: true,
    img: { u: 'https://imgproxy.windy.com/i/' + id + '/preview.jpg', w: 400, h: 224 }, thumb: { u: 'https://imgproxy.windy.com/i/' + id + '/thumb.jpg', w: 200, h: 112 }, player: { day: 'https://webcams.windy.com/webcams/public/embed/player/' + id + '/day', live: 'https://webcams.windy.com/webcams/public/embed/player/' + id + '/live' }, link: 'https://www.windy.com/webcams/' + id });
  const L = Math.abs(la - 46.9585) > 0.05 ? [mk(50, 'Landecam Nord', 1.2, 10, 480)] : [mk(1, 'Kamera nah', 0.8, 4, 760), mk(2, 'Kamera alt', 3.1, 200, null), mk(3, 'Kamera tief', 7.5, 30, 400), mk(4, 'Kamera gleich', 9, 59, 520)];
  return r.fulfill({ json: { cams: L, at: Date.now() } }) });
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); await wait(1500);
await ev(() => { const b = document.querySelector('#tabs button[data-tab="region"]'); if (b) { b.hidden = false; b.click() } }); await wait(900);
for (let i = 0; i < 60 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' && !!document.querySelector('#r-sites') })); i++) await wait(500);
ok(await ev(() => !!BWFL.cur() || !!BWFL.FL.region.info), 'Region gerechnet, Fahrt gewählt');
await ev(() => { if (!BWFL.cur()) BWFL.setCur(Object.assign({ tab: 'region' }, BWFL.FL.region.info)); BWFL.go('region', 'wx') }); await wait(1500);
const SITE = await ev(() => { const c = BWCAM.where(); return c && c.S });
ok(SITE && Math.abs(SITE.lat - 46.9585) < 0.01 && SITE.elev != null, 'Startplatz der Fahrt gefunden (Koordinaten und Höhe): ' + JSON.stringify(SITE));
ok(await ev(() => !!document.querySelector('#t-wetter [data-bwcam-btn]')) && /Webcams/.test(await ev(() => document.querySelector('[data-bwcam-btn]').textContent)), 'Reiter Wetter: Knopf «📷 Webcams»');
ok(!(await ev(() => !!document.querySelector('.bwcam-ov'))) && !CALLS.length, 'vor dem Antippen: keine Ansicht, kein Abruf');
/* ohne Landegebiet */
await ev(() => { const w = BWCAM.where; BWCAM.hook.where = () => { const x = w(); return x && { c: x.c, S: x.S, L: null } } });
await ev(() => document.querySelector('[data-bwcam-btn]').click()); await wait(1200);
const txt = () => ev(() => document.querySelector('.bwcam-sh') ? document.querySelector('.bwcam-sh').innerText : '');
let T = await txt();
ok(CALLS.length === 1 && /lat=46\.9585/.test(CALLS[0]) && /lon=7\.4650/.test(CALLS[0]) && /r=30/.test(CALLS[0]) && /n=8/.test(CALLS[0]), 'Abruf mit Startplatz, 30 km, höchstens 8: ' + CALLS[0]);
ok(await ev(() => document.querySelectorAll('.bwcam-c').length) === 4 && /Kamera nah/.test(T) && /0,8 km/.test(T) && /Kamera tief/.test(T), 'Liste: 4 Webcams mit Namen und Distanz');
ok(await ev(() => document.querySelectorAll('.bwcam-th img').length) === 4 && await ev(() => [...document.querySelectorAll('.bwcam-th')].every(a => /^https:\/\/www\.windy\.com\/webcams\//.test(a.href))), 'Vorschaubilder da, jedes Bild ist auf windy.com verlinkt');
ok(/vor 4 min/.test(T) && /vor 3,3 h/.test(T), 'Zeitpunkt der Aufnahme als Alter (vor 4 min, vor 3,3 h)');
{ const cs = await ev(() => [...document.querySelectorAll('.bwcam-c')].map(c => ({ t: c.querySelector('b').textContent, old: !!c.querySelector('.bwcam-b.old'), ok: !!c.querySelector('.bwcam-b.ok'), h: [...c.querySelectorAll('.bwcam-b.hi')].map(x => x.textContent).join() })));
  ok(cs[1].old && !cs[0].old && !cs[2].old && !cs[3].old && cs[0].ok, 'älter als 1 h: «veraltet» rot markiert, 59 min noch nicht: ' + JSON.stringify(cs.map(c => c.old)));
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
await p.keyboard.press('Escape'); await wait(200); ok(!(await ev(() => !!document.querySelector('.bwcam-ov'))), 'Escape schliesst die Ansicht');
/* mit Landegebiet */
await ev(() => { const w = BWCAM.where; BWCAM.hook.where = () => { const x = w(); return x && { c: x.c, S: x.S, L: { lat: x.S.lat + 0.15, lon: x.S.lon + 0.1, elev: 450 } } } });
CALLS.length = 0; await ev(() => document.querySelector('[data-bwcam-btn]').click()); await wait(1200); T = await txt();
ok(CALLS.length >= 1 && CALLS.some(c => !/lat=46\.9585/.test(c)) && /Landegebiet/.test(T) && /Landecam Nord/.test(T) && /über dem Start|unter dem Start|Starthöhe/.test(T), 'mit Landegebiet: zweiter Abschnitt «Landegebiet» mit eigenem Abruf (Startplatz kommt aus dem Merker unter 4 Minuten)');
{ const hs = await ev(() => [...document.querySelectorAll('.bwcam-sec')].map(x => x.textContent)); ok(hs.length === 2 && /^Startplatz/.test(hs[0]) && hs[1] === 'Landegebiet', 'Abschnitte: ' + hs.join(' | ')) }
/* Handy hell/dunkel */
for (const dark of [false, true]) { await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); await wait(300);
  const m = await ev(() => { const s = document.querySelector('.bwcam-sh'); return { w: s.getBoundingClientRect().width, sw: s.scrollWidth, cw: s.clientWidth } });
  ok(m.w <= 390 && m.sw <= m.cw + 1, '390 px ' + (dark ? 'dunkel' : 'hell') + ': Ansicht ohne waagrechten Überlauf (' + JSON.stringify(m) + ')'); if (SHOTS) await p.screenshot({ path: '/tmp/webcams-390-' + (dark ? 'dunkel' : 'hell') + '.png' }) }
await p.keyboard.press('Escape');
/* ohne Schlüssel */
camMode = 'nokey'; CALLS.length = 0; await ev(() => { BWCAM.hook.where = () => { const x = BWCAM.where(); return x } }); await ev(() => { BWCAM.close(); document.querySelector('[data-bwcam-btn]').click() }); await wait(500); await ev(() => document.querySelector('[data-camref]').click()); await wait(1000);
ok(/Webcams noch nicht eingerichtet/.test(await txt()), 'ohne Schlüssel: Hinweis «Webcams noch nicht eingerichtet»');
camMode = 'empty'; await ev(() => { BWCAM.close(); BWCAM.open() }); await wait(500); await ev(() => document.querySelector('[data-camref]').click()); await wait(1000);
ok(/Keine Webcam im Umkreis von 30 km/.test(await txt()), 'keine Webcam im Umkreis: ehrliche Meldung');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' FEHLER' : 'alle ' + n + ' Webcam-Tests bestanden'); process.exit(bad ? 1 : 0);
