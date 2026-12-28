/* Geplante Fahrt teilen: Anlegen nur mit passendem Paket, Abruf ohne Konto liefert genau die Momentaufnahme (Positivliste der Felder),
   zurückgezogen/abgelaufen → 404, Fremde können nicht zurückziehen, Grenzen, Kontolöschung, Bremse; im Browser: XSS, keine Wetterabrufe,
   ruhige 404-Seite, hell und dunkel lesbar, Bilder /tmp/teilen-*.png.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_share.mjs [--nobrowser] */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
const A = await import(R + 'lib/auth.js'), S = await import(R + 'functions/api/share.js'), V = await import(R + 'functions/api/shared.js'), L = await import(R + 'lib/share.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), ttl = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v, o) => { store.set(k, v); if (o && o.expirationTtl) ttl.set(k, o.expirationTtl) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const env = { CACHE }, H = 'https://dev.balloonmanager.com', yr = Date.now() + 300 * 864e5, ck = {};
for (const [k, plan] of [['std', 'std'], ['pro', 'pro'], ['full', 'full'], ['fremd', 'full']]) { const email = k + '@example.org'; store.set('u:' + email, JSON.stringify({ email, vorname: 'Vor' + k, name: 'Nach', uname: 'pilot_' + k, show: 'user', pv: 0, ver: true, plan, until: yr, pays: [{ id: 'P' + k, amt: 1 }] })); ck[k] = (await A.makeCookie(env, { email, pv: 0 })).split(';')[0] }
const post = (who, b, ip) => S.onRequestPost({ request: new Request(H + '/api/share', { method: 'POST', headers: { cookie: ck[who] || '', 'content-type': 'application/json', 'cf-connecting-ip': ip || '10.0.0.9' }, body: JSON.stringify(b) }), env });
const list = who => S.onRequestGet({ request: new Request(H + '/api/share', { headers: { cookie: ck[who] } }), env }).then(r => r.json());
const view = (id, ip) => V.onRequestGet({ request: new Request(H + '/api/shared', { headers: { 'x-bm-share': id, 'cf-connecting-ip': ip || '10.1.0.1' } }), env });
const now = Date.now(), T0 = now + 20 * 36e5, EVIL = '<img src=x onerror="window.__x=1"><script>window.__x=2</script>';
const pts = []; for (let i = 0; i <= 60; i++) pts.push([46.99 + i * 0.006, 7.66 + i * 0.012, 600 + Math.round(2400 * Math.sin(Math.PI * i / 60)), T0 + i * 3 * 60000, 580 + i * 8]);
const snap = (o = {}) => Object.assign({ kind: 'alpen', title: 'Alpen ' + EVIL, site: 'Hasle ' + EVIL, tz: 'Europe/Zurich', t0: T0, t1: T0 + 180 * 60000, pts, lv: 1, nd: false,
  msgs: [{ l: 2, x: 'Luftraum LS-R99 in Fahrhöhe ' + EVIL }, { l: 1, x: 'Startphase: Gelände steigt an' }, { l: 1, x: 'Daten fehlen: Wolken (ICON-D2)' }, { l: 0, x: 'Datenalter: Lauf 06 UTC' }],
  kz: { dist: 142, dur: 180, maxAlt: 3000, land: 'bei Domodossola' }, model: 'ICON-D2', run: '13.12. 06 UTC', calc: now - 60000, note: 'Wer kommt mit? ' + EVIL,
  email: 'geheim@example.org', set: { A: { ceil: 6000 } }, limits: { wind: 20 }, balloon: { id: 'HB-XXX', mtow: 900 }, lift: 210, sites: [{ n: 'Anderer Platz' }], owner: 'x' }, o);
/* 1 Paket */
{ const r1 = await post('std', { action: 'make', snap: snap() }), r2 = await post('pro', { action: 'make', snap: snap() }), r3 = await post('pro', { action: 'make', snap: snap({ kind: 'weit' }) }), r4 = await post('std', { action: 'make', snap: snap({ kind: 'std' }) }), r5 = await post('fremd', { action: 'make', snap: snap({ kind: 'gas' }) }), r6 = await post('std', { action: 'make', snap: snap({ kind: 'gas' }) });
  ok(r1.status === 403 && r2.status === 403 && r3.status === 200 && r4.status === 200 && r5.status === 200 && r6.status === 403, 'Anlegen nur mit passendem Paket: Alpen ohne Höhenflug 403, Weit mit Aufwind und Standardfahrt mit Startwiese erlaubt, Gasballon mit Gas-Paket (seit 28.12.2026), ohne 403 (' + r5.status + '/' + r6.status + ')'); try { await post('fremd', { action: 'del', id: (await r5.clone().json()).id }) } catch (e) {};
  const r0 = await S.onRequestPost({ request: new Request(H + '/api/share', { method: 'POST', body: '{}' }), env }); ok(r0.status === 401, 'ohne Anmeldung kein Anlegen (401)') }
/* 2 Abruf ohne Konto, Positivliste */
const mk = await (await post('full', { action: 'make', snap: snap() })).json(), ID = mk.id;
ok(/^[a-f0-9]{36}$/.test(ID), 'Kennung: 144 Bit zufällig (36 Hex-Zeichen)');
{ const r = await view(ID), j = await r.json(), s = j.snap;
  ok(r.status === 200 && r.headers.get('x-robots-tag') === 'noindex, nofollow' && r.headers.get('referrer-policy') === 'no-referrer' && r.headers.get('cache-control') === 'no-store', 'Abruf ohne Konto: 200, noindex, kein Referrer, nicht zwischenspeichern');
  const keys = Object.keys(s).sort(), WANT = ['calc', 'exp', 'kind', 'kz', 'lv', 'made', 'model', 'msgs', 'nd', 'note', 'pilot', 'pts', 'run', 'site', 't0', 't1', 'title', 'tz'];
  ok(JSON.stringify(keys) === JSON.stringify(WANT) && JSON.stringify(Object.keys(j)) === '["snap"]', 'Antwort enthält genau die Felder der Positivliste: ' + keys.join(', '));
  ok(JSON.stringify(Object.keys(s.kz).sort()) === '["dist","dur","land","maxAlt"]' && s.pts.every(p => p.length <= 5 && p.every(x => typeof x === 'number')) && s.msgs.every(m => JSON.stringify(Object.keys(m)) === '["l","x"]'), 'Kennzahlen, Punkte und Hinweise nur mit erlaubten Unterfeldern');
  const txt = JSON.stringify(j); ok(!/@/.test(txt) && !/HB-XXX|mtow|ceil|Anderer Platz|"lift"|"set"|"owner"|Nach\b/.test(txt), 'keine E-Mail, Einstellungen, Grenzwerte, Ballondaten, Kennung, Tragkraft, andere Startplätze, kein Konto');
  ok(s.pilot === 'pilot_full' && s.note.includes(EVIL) && s.msgs.length === 4 && s.msgs[2].x.startsWith('Daten fehlen') && s.pts.length === 61 && s.t1 === T0 + 180 * 60000, 'genau die Momentaufnahme: Anzeigename, Notiz, alle Hinweise im Wortlaut, Route, Zeiten');
  const st = JSON.parse(store.get('shr:' + ID)); ok(Math.abs(ttl.get('shr:' + ID) - (st.t1 + 3 * 864e5 - now) / 1000) < 5 && ttl.get('shrx:full@example.org:' + ID) === ttl.get('shr:' + ID), 'KV-Ablauf 3 Tage nach der geplanten Landung (Momentaufnahme und Index)') }
{ const j = await (await post('full', { action: 'make', snap: snap({ t0: now + 15 * 864e5, t1: now + 15 * 864e5 + 3 * 36e5, pts: pts.map(p => [p[0], p[1], p[2], p[3] - T0 + now + 15 * 864e5]) }), name: false })).json(), s = JSON.parse(store.get('shr:' + j.id));
  ok(ttl.get('shr:' + j.id) <= 30 * 86400 && s.pilot === '', 'höchstens 30 Tage; Anzeigename abschaltbar'); await post('full', { action: 'del', id: j.id }) }
/* 3 zurückziehen */
{ const l = await list('full'); ok(l.list.some(x => x.id === ID) && !JSON.stringify(l).includes('@'), 'der Teilende sieht seine geteilten Fahrten');
  const f = await post('fremd', { action: 'del', id: ID }); ok(f.status === 404 && (await view(ID, '10.1.0.2')).status === 200, 'Fremder kann nicht zurückziehen');
  const d = await (await post('full', { action: 'del', id: ID })).json(), v = await view(ID, '10.1.0.3'); ok(d.ok && v.status === 404 && !(await list('full')).list.some(x => x.id === ID), 'zurückgezogen → sofort 404') }
/* 4 abgelaufen (Sicherung zusätzlich zum KV-Ablauf) */
{ const j = await (await post('full', { action: 'make', snap: snap() })).json(), s = JSON.parse(store.get('shr:' + j.id)); s.exp = now - 1000; store.set('shr:' + j.id, JSON.stringify(s));
  ok((await view(j.id, '10.1.0.4')).status === 404, 'abgelaufen → 404'); await post('full', { action: 'del', id: j.id }) }
/* 5 Grenzen */
{ const many = []; for (let i = 0; i < 1600; i++) many.push([46 + i * 1e-4, 7, 800, T0 + i * 1000]);
  const a = await post('full', { action: 'make', snap: snap({ pts: many }) }), b = await post('full', { action: 'make', snap: snap({ pts: [[999, 7, 800, T0], [46, 7, 800, T0 + 1]] }) }), c = await post('full', { action: 'make', snap: snap({ t0: now - 9 * 864e5, t1: now - 8 * 864e5 }) });
  ok(a.status === 400 && b.status === 400 && c.status === 400, 'zu viele Punkte, ungültige Koordinaten, zu alte Fahrt → 400');
  const j = await (await post('full', { action: 'make', snap: snap({ note: 'x'.repeat(5000), title: 'y'.repeat(900), msgs: Array.from({ length: 200 }, (_, i) => ({ l: 9, x: 'Hinweis ' + i + ' ' + 'z'.repeat(900) })) }) })).json(), s = JSON.parse(store.get('shr:' + j.id));
  ok(s.note.length === 280 && s.title.length === 140 && s.msgs.length === 60 && s.msgs.every(m => m.x.length <= 500 && m.l === 1) && store.get('shr:' + j.id).length <= 200000, 'Notiz ≤ 280, Titel ≤ 140, höchstens 60 Hinweise à 500 Zeichen, Grösse ≤ 200 KB'); await post('full', { action: 'del', id: j.id });
  for (const k of [...store.keys()]) if (k.startsWith('try:')) store.delete(k);
  const ids = []; for (let i = 0; i < 20; i++) ids.push((await (await post('full', { action: 'make', snap: snap() })).json()).id);
  const x = await post('full', { action: 'make', snap: snap() }); ok(ids.every(Boolean) && x.status === 409, 'höchstens 20 aktive Links je Konto (21. → 409)');
  for (const id of ids) await post('full', { action: 'del', id });
  const y = await post('full', { action: 'make', snap: snap() }); ok(y.status === 429, 'Drosselung beim Anlegen: höchstens 20 in 15 Minuten (danach 429)');
  for (const k of [...store.keys()]) if (k.startsWith('try:')) store.delete(k);
  let st = 0; for (let i = 0; i < 25; i++) st = (await view('0'.repeat(36), '10.2.0.1')).status; ok(st === 429, 'Drosselung beim Abrufen: falsche Kennungen je Adresse gebremst (429)');
  let s2 = 0; const j2 = await (await post('full', { action: 'make', snap: snap() })).json(); for (let i = 0; i < 61; i++) s2 = (await view(j2.id, '10.2.0.2')).status; ok(s2 === 429, 'Drosselung beim Abrufen: höchstens 60 Abrufe je Adresse in 10 Minuten') }
/* 6 Kontolöschung */
{ const j = await (await post('pro', { action: 'make', snap: snap({ kind: 'weit' }) })).json(); await A.wipeUser(env, 'pro@example.org');
  ok(![...store.keys()].some(k => k.startsWith('shrx:pro@')) && !store.get('shr:' + j.id), 'Kontolöschung löscht auch die geteilten Fahrten') }

/* 7 Momentaufnahme aus der App (fahrten.js snapOf) mit einer gerechneten Alpenfahrt: Tragkraft-Zeile fällt weg, Server nimmt sie an */
{ const box = (cls, t) => ({ className: 'box ' + cls, textContent: t, classList: { contains: c => cls.split(' ').includes(c) }, closest: () => null });
  const BX = [box('l2', 'Luftraum LS-R99 in Fahrhöhe'), box('l1 liftline', 'Tragkraft für diese Fahrt (HB-XXX, 3 Pers.): Überschuss 120 kg'), box('l1', 'Daten fehlen: Wolken'), box('l0', 'Startphase ok')];
  const det = { querySelectorAll: () => BX }, W0 = { location: { protocol: 'https:', origin: H, hash: '' }, fetch: async () => ({ json: async () => ({}) }), addEventListener() {}, setTimeout: () => 0 };
  const P = pts.map(p => ({ lat: p[0], lon: p[1], alt: p[2], t: p[3] })), rr = { kind: 'hot', ok: true, lv: 1, t0: T0, title: 'Alpenüberquerung ab Hasle', site: { id: 'hasle', n: 'Hasle', lat: 46.99, lon: 7.66, tz: 'Europe/Zurich' }, path: P, land: { t: P[P.length - 1].t }, dist: 140, warns: ['Föhn möglich'], notes: [], F: { model: 'ICON-D2' }, set: { secret: 1 }, lift: { b: { id: 'HB-XXX' } } };
  const G = globalThis; Object.assign(G, { addEventListener() {}, window: G, document: { querySelector: q => q === '#a-detail' ? det : null, addEventListener() {} }, location: W0.location, BW: { SET: {} }, B: { TZ: 'Europe/Zurich', elev: () => 600 }, BWF: { DETget: () => rr, placeTxt: () => 'bei Domodossola' }, BWK: { me: () => ({ feat: 1 }) }, BWP: {} });
  const F0 = G.fetch, st = G.setTimeout; G.setTimeout = () => 0; G.fetch = async () => ({ ok: false, json: async () => ({}) });
  new Function(fs.readFileSync(R + 'fahrten.js', 'utf8'))(); G.setTimeout = st;
  const sn = G.BWTRIP.snapOf('#a-detail'), c = L.clean(sn), txt = JSON.stringify(sn);
  ok(sn && !c.err && c.snap.msgs.length === 4 && !/HB-XXX|Tragkraft|secret/.test(txt) && c.snap.nd && c.snap.kz.land === 'bei Domodossola' && c.snap.pts[0].length === 5 && c.snap.model === 'ICON-D2', 'App-Momentaufnahme: Hinweise im Wortlaut, Tragkraft/Ballon/Einstellungen ausgelassen, vom Server angenommen' + (c.err ? ' – ' + c.err : ''));
  for (const k of ['addEventListener', 'window', 'document', 'location', 'BW', 'B', 'BWF', 'BWK', 'BWP', 'BWTRIP', 'BWSYM', 'setTimeout0']) delete G[k]; G.fetch = F0 }

/* ---------- im Browser: öffentliche Seite ---------- */
if (!process.argv.includes('--nobrowser')) {
  const { chromium } = require('playwright'); const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
  for (const k of [...store.keys()]) if (k.startsWith('try:')) store.delete(k);
  const j = await (await post('full', { action: 'make', snap: snap() })).json(), seen = [];
  const srv = http.createServer(async (q, s) => { const u = new URL(q.url, 'http://x'); seen.push(u.pathname);
    if (u.pathname === '/api/shared') { const r = await V.onRequestGet({ request: new Request(H + '/api/shared', { headers: { 'x-bm-share': q.headers['x-bm-share'] || '', 'cf-connecting-ip': 'b' + Math.random() } }), env }); s.writeHead(r.status, { 'content-type': 'application/json' }); s.end(await r.text()); return }
    if (u.pathname.startsWith('/api/')) { s.writeHead(401); s.end('{}'); return }
    const f = path.join(R, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname); if (!f.startsWith(R) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return }
    s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f)) });
  await new Promise(r => srv.listen(8831, r)); const B0 = 'http://localhost:8831';
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), ext = [];
  const page = async (o, url) => { const c = await br.newContext(o), p = await c.newPage(); await c.route(/^https?:\/\/(?!localhost)/, r => { ext.push(r.request().url()); r.abort() }); await p.goto(url); return p };
  /* Kontrast: sichtbare Textelemente gegen den aufgelösten Hintergrund (wie t_dark) */
  const scan = p => p.evaluate(() => { const rgb = s => { const m = s.match(/[\d.]+/g) || [0, 0, 0, 0]; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] == null ? 1 : +m[3] } }, lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) };
    const bgOf = e => { const st = []; for (let x = e; x; x = x.parentElement) { if (x.closest('.sv-map')) return null; if (getComputedStyle(x).backgroundImage !== 'none') return null; const c = rgb(getComputedStyle(x).backgroundColor); if (c.a > 0) { st.push(c); if (c.a >= 1) break } } let o = rgb(getComputedStyle(document.body).backgroundColor); if (o.a < 1) o = { r: 255, g: 255, b: 255, a: 1 }; for (const c of st.reverse()) o = { r: c.r * c.a + o.r * (1 - c.a), g: c.g * c.a + o.g * (1 - c.a), b: c.b * c.a + o.b * (1 - c.a), a: 1 }; return o };
    const bad = []; for (const e of document.querySelectorAll('main *, header *')) { if (![...e.childNodes].some(t => t.nodeType === 3 && t.textContent.trim())) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; const b = bgOf(e); if (!b) continue; const cs = getComputedStyle(e), f = rgb(cs.color), L1 = lum(f), L2 = lum(b), k = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.7 && +cs.fontWeight >= 700); if (k < (big ? 3 : 4.5)) bad.push(e.tagName + ' «' + e.textContent.trim().slice(0, 30) + '» ' + k.toFixed(2)) } return bad });
  for (const [nm, o] of [['handy-hell', { viewport: { width: 390, height: 844 }, colorScheme: 'light', locale: 'de-CH' }], ['handy-dunkel', { viewport: { width: 390, height: 844 }, colorScheme: 'dark', locale: 'de-CH' }], ['desktop', { viewport: { width: 1280, height: 900 }, colorScheme: 'light', locale: 'de-CH' }]]) {
    const p = await page(o, B0 + '/share.html#' + j.id); await p.waitForSelector('.sv-h1'); await p.waitForTimeout(400);
    if (nm === 'handy-hell') { const x = await p.evaluate(() => ({ x: window.__x, img: !!document.querySelector('main img[src="x"], main script'), t: document.body.innerText }));
      ok(x.x === undefined && !x.img && x.t.includes('<img src=x onerror') && x.t.includes('<script>window.__x=2</script>'), 'XSS: Schadtext in Titel, Platzname, Notiz und Warnung erscheint als Text, nichts wird ausgeführt');
      ok(/Momentaufnahme vom .+ – keine aktuelle Prognose\. Entscheid und Verantwortung beim Piloten\./.test(x.t) && x.t.includes('Daten fehlen: Wolken (ICON-D2)') && x.t.includes('Wer kommt mit?') && x.t.includes('142 km') && x.t.includes('3:00 h') && x.t.includes('ICON-D2') && x.t.includes('Geplant von pilot_full') && x.t.includes('30 Tage testen'), 'Seite zeigt Hinweis «Momentaufnahme», Ampel mit Hinweisen, Kennzahlen, Stand der Daten, Notiz, Piloten, Werbezeile');
      ok(await p.evaluate(() => document.querySelector('meta[name=robots]').content === 'noindex, nofollow' && document.querySelector('meta[name=referrer]').content === 'no-referrer' && document.querySelector('.sv-ad a').getAttribute('href') === '/de/'), 'noindex, kein Referrer, Einstiegsseite in der Sprache des Besuchers') }
    await p.evaluate(() => document.querySelector('.sv-map').scrollIntoView()); await p.waitForTimeout(500);
    if (nm !== 'desktop') { const b = await scan(p); ok(!b.length, 'lesbar (' + nm + '): Kontrast aller Texte ausreichend' + (b.length ? ' – ' + b.slice(0, 5).join(' | ') : '')) }
    await (await p.$('.sv-map')).screenshot({ path: '/tmp/teilen-' + nm + '-karte.png' });
    await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: '/tmp/teilen-' + nm + '.png', fullPage: true }); await p.context().close() }
  { const p = await page({ locale: 'en-US' }, B0 + '/share.html#' + j.id); await p.waitForSelector('.sv-h1'); const t = await p.evaluate(() => document.body.innerText + '|' + document.querySelector('.sv-ad a').getAttribute('href'));
    ok(/Snapshot from .+ not a current forecast/.test(t) && t.endsWith('|/en/'), 'Sprache nach Browser (en)'); await p.context().close() }
  { const p = await page({ locale: 'fr-CH', colorScheme: 'dark' }, B0 + '/share.html#' + 'a'.repeat(36)); await p.waitForTimeout(800); const t = await p.evaluate(() => document.body.innerText);
    ok(t.includes('Ce vol partagé a expiré ou a été retiré.') && !/Error|undefined/.test(t), 'unbekannt/zurückgezogen: ruhige 404-Seite (fr)'); await p.context().close() }
  const api = seen.filter(x => x.startsWith('/api/')), wx = ext.filter(u => /open-meteo|meteoblue|rainviewer|ballonfrieden/.test(u));
  ok(api.length && api.every(x => x === '/api/shared') && !wx.length && !seen.some(x => /^\/(i18n\.json|app\.js|far\.js|alps\.js|meteo\.js)$/.test(x)), 'öffentliche Seite: nur /api/shared, kein /api/get, keine Wetterabrufe, keine App-Programmteile (' + [...new Set(seen)].length + ' Pfade)');
  await br.close(); srv.close();
}
console.log(bad ? bad + ' von ' + n + ' Teilen-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Teilen-Tests bestanden'); process.exit(bad ? 1 : 0);
