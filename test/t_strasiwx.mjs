/* Strasi-Ampel (David 25.12.2026): zweite Ampel aus dem Abgleich der Modelle mit den Wetterstationen, mit Begründung; nur Europa.
   A Rechenkern (lernen, zusammenführen, anwenden) · B Lauf tools/strasiwx.js zweimal mit nachgestellten Meldungen und Prognosen · C Schnittstelle · D Anzeige im Browser.
   Wetterdienste und Speicher sind nachgestellt. Aufruf: NODE_PATH=$(npm root -g) node test/t_strasiwx.mjs [--shot] */
import { spawn, spawnSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), C = require(R + 'strasiwx-calc.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B;
const th = { wGo: 12, wNo: 18, gGo: 18, gNo: 28, pGo: 0.2, pNo: 1, visGo: 5, visNo: 2, capeGo: 300, capeNo: 800, spread: 2, clGo: 80 };
const judge = (m, t) => { const c = C.crit(m, t); let lv = 0; for (const k in c) lv = Math.max(lv, c[k]); if (m.cape > t.capeNo) lv = 2; return { lv, why: [] } };
/* ---------- A Rechenkern ---------- */
{ const now = Date.UTC(2026, 11, 25, 11), H = 3600000; let S = C.S0(); for (let i = 0; i < 40; i++) S = C.learn(S, { w: 14, g: 24, p: 0.6, vis: 3000, sp: 0.8, cl: 95 }, { w: 9, g: null, vis: 10000, rain: 0, fog: 0, low: 0, sp: 2.5 });
  ok(S.r[1] > 20 && S.r[0] === 0 && S.nw > 20 && S.lw < 0 && S.n < 40, 'Lernen: Fehlalarm Niederschlag gezählt, Wind schwächer als Prognose, ältere Vergleiche klingen ab');
  const st = (id, name, km, o, m) => ({ id, name, km, S, obs: Object.assign({ t: now, w: 8, vis: 10000, rain: 0, fog: 0, low: 0, sp: 3 }, o), now: Object.assign({ p: 0.5, vis: 3000, sp: 0.9, cl: 90 }, m) });
  const K = C.combine([st('LSZB', 'Bern-Belp', 21), st('LSZG', 'Grenchen', 38)], now), m = { start: now + 2 * H, wind: 15, gust: 22, precip: 1.4, vis: 3500, spread: 1.2, cl: 90, cape: 0 };
  const r = C.apply(m, th, K, judge, 'de');
  ok(r && r.base === 2 && r.lv === 1 && /^Strasi sieht gelb statt rot: /.test(r.txt) && /Niederschlag: .*Strasi rechnet mit \d\.\d statt 1\.4 mm/.test(r.txt) && /Bern-Belp 21 km/.test(r.src), 'Strasi gelb statt rot, mit Begründung und Stationen: ' + (r && r.txt.slice(0, 90)));
  ok(m.precip === 1.4 && m.wind === 15, 'die Werte der Modell-Ampel bleiben unverändert');
  const e = C.apply(m, th, K, judge, 'en'), f = C.apply(m, th, K, judge, 'fr'); ok(/^Strasi sees yellow instead of red: /.test(e.txt) && /^Strasi voit jaune au lieu de rouge : /.test(f.txt) && !/Niederschlag|statt/.test(e.txt + f.txt), 'Begründung englisch und französisch');
  ok(C.apply(Object.assign({}, m, { cape: 900 }), th, K, judge, 'de').lv === 2, 'Gewitter (CAPE) korrigiert Strasi nie – bleibt rot');
  /* strenger: Stationen melden Regen bzw. Nebel, Modelle nicht */
  const Kw = C.combine([st('A', 'A', 10, { rain: 1 }, { p: 0, vis: 20000, sp: 5, cl: 0 }), st('B', 'B', 20, { rain: 1 }, { p: 0, vis: 20000, sp: 5, cl: 0 })].map(x => Object.assign(x, { S: C.S0() })).map(x => { x.S.n = 5; return x }), now);
  const g = { start: now + H, wind: 5, gust: 8, precip: 0, vis: 20000, spread: 6, cl: 10, cape: 0 }, rw = C.apply(g, th, Kw, judge, 'de');
  ok(rw && rw.base === 0 && rw.lv === 1 && /Strasi sieht gelb statt grün: Niederschlag: aktuell melden 2 von 2 Stationen Niederschlag/.test(rw.txt), 'Strasi strenger: Stationen melden Regen, Modelle nicht → gelb statt grün');
  const Kf = C.combine([st('A', 'A', 10, { fog: 1, vis: 400 }, { p: 0, vis: 20000, sp: 5, cl: 0 }), st('B', 'B', 20, { low: 1 }, { p: 0, vis: 20000, sp: 5, cl: 0 })].map(x => { x.S = C.S0(); x.S.n = 5; return x }), now), rf = C.apply(g, th, Kf, judge, 'de');
  ok(rf.lv === 1 && /Nebel oder tiefe Wolken/.test(rf.txt), 'Stationen melden Nebel, Modelle nicht → Strasi gelb');
  ok(C.apply(Object.assign({}, g, { start: now + 30 * H }), th, Kw, judge, 'de').lv === 0, 'aktuelle Messungen gelten nur für die nächsten 6 Stunden');
  /* zu wenig Daten: keine Korrektur */
  let S1 = C.S0(); for (let i = 0; i < 3; i++) S1 = C.learn(S1, { w: 14, g: 24, p: 0.6, vis: 3000, sp: 0.8, cl: 95 }, { w: 9, vis: 10000, rain: 0, fog: 0, low: 0, sp: 2.5 });
  const Kl = C.combine([{ id: 'X', name: 'X', km: 10, S: S1, obs: null, now: null }], now), rl = C.apply(Object.assign({}, m, { start: now + 30 * H }), th, Kl, judge, 'de');
  ok(rl && rl.same && rl.lv === 2 && /Strasi bestätigt die Modelle \(rot\)/.test(rl.txt), 'drei Vergleiche reichen nicht: Strasi bestätigt die Modelle');
  ok(C.apply(m, th, C.combine([], now), judge, 'de') === null, 'keine Station im Umkreis: keine Strasi-Ampel');
  ok(C.inEU(47, 7.6) && C.inEU(40.4, -3.7) && C.inEU(60, 25) && !C.inEU(40.7, -74) && !C.inEU(-33, 151) && !C.inEU(35.7, 139.7), 'Europa ja (Bern, Madrid, Helsinki) – New York, Sydney, Tokio nein');
  const o = C.obsOf({ obsTime: 1798000000, wspd: 10, wgst: 20, visib: '6+', wxString: '-RA BR', clouds: [{ cover: 'BKN', base: 800 }], temp: 4, dewp: 3 });
  ok(Math.round(o.w) === 19 && Math.round(o.g) === 37 && o.vis === 9656 && o.rain === 1 && o.low === 1 && o.fog === 0 && o.sp === 1, 'METAR-Meldung richtig gelesen (Wind in km/h, Sicht in m, Regen, tiefe Wolken, Taupunktabstand)') }
/* ---------- B Lauf zweimal: erst Prognose ablegen, 12 h später mit der Messung vergleichen ---------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swx-')), KV = path.join(tmp, 'kv.json'), H = 3600000, T1 = Date.UTC(2026, 11, 24, 23), T2 = T1 + 12 * H;
{ const ST = []; for (let i = 0; i < 30; i++) ST.push({ icaoId: 'T' + String(i).padStart(3, '0'), lat: 45 + (i % 6), lon: 5 + Math.floor(i / 6) * 1.3 + (i % 6) * 0.01, name: 'Platz ' + i + ' Airport' }); ST.push({ icaoId: 'KJFK', lat: 40.6, lon: -73.8, name: 'New York' });
  const metar = t => ST.map(s => Object.assign({ obsTime: t / 1000 - 600, wspd: 4, wgst: null, visib: '6+', wxString: '', clouds: [], temp: 6, dewp: 2 }, s));
  const fc = t0 => { const o = {}; for (const s of ST) { const t = []; for (let h = -3; h <= 27; h++) t.push(t0 + h * H); o[s.icaoId] = { t, w: t.map(() => 15), g: t.map(() => 25), p: t.map(() => 0.8), vis: t.map(() => 2500), sp: t.map(() => 0.7), cl: t.map(() => 95) } } return o };
  const run = (now, extra) => { fs.writeFileSync(path.join(tmp, 'm.json'), JSON.stringify(metar(now))); fs.writeFileSync(path.join(tmp, 'f.json'), JSON.stringify(fc(now)));
    return spawnSync('node', [R + 'tools/strasiwx.js'], { env: Object.assign({}, process.env, { KV_FILE: KV, SWX_METAR: path.join(tmp, 'm.json'), SWX_FC: path.join(tmp, 'f.json'), SWX_NOW: String(now), FORCE: '1' }, extra || {}), encoding: 'utf8' }) };
  const a = run(T1), kv1 = JSON.parse(fs.readFileSync(KV, 'utf8')), meta1 = JSON.parse(kv1['cfg:strasiwx']);
  ok(a.status === 0 && meta1.st === 30 && meta1.pairs === 0 && Object.keys(kv1).filter(k => k.startsWith('sw:t:')).length >= 2 && !JSON.stringify(kv1).includes('KJFK'), 'erster Lauf: 30 Stationen in Europa abgelegt (New York nicht), noch nichts zu vergleichen');
  ok(/^[\s\S]*Strasi-Wetter: 30 Stationen/.test(a.stdout) && !/Platz \d|T0\d\d/.test(a.stdout), 'Protokoll des Laufs enthält nur Zahlen');
  const b = run(T2), kv2 = JSON.parse(fs.readFileSync(KV, 'utf8')), meta2 = JSON.parse(kv2['cfg:strasiwx']), tk = Object.keys(kv2).find(k => k.startsWith('sw:t:')), one = Object.values(JSON.parse(kv2[tk]).st)[0];
  ok(b.status === 0 && meta2.pairs === 30 && one.S.n === 1 && one.S.r[1] === 1 && one.S.f[1] === 1 && one.S.lw < 0 && one.fc.length === 2 && one.o && one.now && one.now.p === 0.8, 'zweiter Lauf 12 h später: je Station ein Vergleich gelernt (Regen-Fehlalarm, Nebel-Fehlalarm, Wind schwächer), Messung und Prognose «jetzt» abgelegt');
  const c = run(T2); ok(JSON.parse(JSON.parse(fs.readFileSync(KV, 'utf8'))['cfg:strasiwx']).pairs === 0, 'derselbe Lauf nochmals: dieselbe Stunde wird nicht doppelt gelernt');
  const TL = require(R + 'tools/strasiwx.js'); const save = process.env.FORCE; delete process.env.FORCE;
  ok(TL.due(Date.UTC(2026, 11, 25, 2)) && TL.due(Date.UTC(2026, 11, 25, 11)) && !TL.due(Date.UTC(2026, 11, 25, 3)) && TL.due(Date.UTC(2026, 6, 1, 1)) && !TL.due(Date.UTC(2026, 6, 1, 2)), 'fällig nur zu 03, 06, … 24 Uhr Schweizer Zeit (Winter 02 UTC, Sommer 01 UTC)'); if (save) process.env.FORCE = save;
  fs.writeFileSync(path.join(tmp, 'm.json'), '[]'); const d = spawnSync('node', [R + 'tools/strasiwx.js'], { env: Object.assign({}, process.env, { KV_FILE: KV, SWX_METAR: path.join(tmp, 'm.json'), SWX_FC: path.join(tmp, 'f.json'), SWX_NOW: String(T2 + 3 * H), FORCE: '1' }), encoding: 'utf8' });
  ok(d.status === 1 && JSON.parse(JSON.parse(fs.readFileSync(KV, 'utf8'))['cfg:strasiwx']).at === T2, 'fallen die Messungen aus, bricht der Lauf ab und der bisherige Stand bleibt') }
/* ---------- C Schnittstelle ---------- */
{ const A = await import(R + 'lib/auth.js'), api = await import(R + 'functions/api/strasiwx.js'), raw = JSON.parse(fs.readFileSync(KV, 'utf8')), store = new Map(Object.entries(raw));
  const CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) }, env = { CACHE, AUTH: 'on' }, Hh = 'https://www.balloonmanager.com';
  const reg = await import(R + 'functions/api/auth/register.js'), lg = await import(R + 'functions/api/auth/login.js'), rq = (p, o = {}) => new Request(Hh + p, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}), body: o.body ? JSON.stringify(o.body) : undefined });
  await reg.onRequestPost({ request: rq('/api/auth/register', { body: { vorname: 'P', name: 'P', email: 'p@example.org', passwort: 'strasi-pw-12345', ort: 'X', land: 'CH', agb: true, mails: true } }), env }); const u = await A.getUser(env, 'p@example.org'); u.ver = true; await A.putUser(env, u);
  const ck = ((await lg.onRequestPost({ request: rq('/api/auth/login', { body: { email: 'p@example.org', passwort: 'strasi-pw-12345' } }), env })).headers.get('set-cookie') || '').split(';')[0];
  ok((await api.onRequestGet({ request: rq('/api/strasiwx?lat=47&lon=7'), env })).status === 401, 'Schnittstelle nur mit Anmeldung');
  const j = await (await api.onRequestGet({ request: rq('/api/strasiwx?lat=47.02&lon=6.35', { cookie: ck }), env })).json();
  ok(j.eu === true && j.st.length >= 1 && j.st.length <= 5 && j.st[0].km <= j.st[j.st.length - 1].km && j.st.every(s => s.km <= 90 && s.S && !('fc' in s)) && j.at === T2, 'Europa: nächste Stationen bis 90 km, nach Entfernung, ohne die abgelegten Prognosen');
  ok((await (await api.onRequestGet({ request: rq('/api/strasiwx?lat=40.7&lon=-74', { cookie: ck }), env })).json()).eu === false, 'ausserhalb Europas: kein Strasi');
  ok((await api.onRequestGet({ request: rq('/api/strasiwx?lat=x&lon=7', { cookie: ck }), env })).status === 400, 'ungültige Koordinaten abgelehnt') }
/* ---------- D Anzeige ---------- */
{ const { chromium } = require('playwright'), mock = require(R + 'test/mock.js'), M = mock.make(() => ({ sp: 6, dir: 250 }), { elev: () => 560, td: 4.4 });
  const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
  const PORT = 8793 + 43, HH = 'http://localhost:' + PORT, srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
  await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
  let S = C.S0(); for (let i = 0; i < 40; i++) S = C.learn(S, { w: 6, g: 9, p: 0, vis: 20000, sp: 0.6, cl: 90 }, { w: 6, vis: 10000, rain: 0, fog: 0, low: 0, sp: 3.2 });
  const br = await chromium.launch(); let calls = 0, eu = true;
  const open = async (lang, user) => { const ctx = await br.newContext({ serviceWorkers: 'block', locale: lang === 'en' ? 'en-GB' : 'de-CH', viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(l => { if (sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); localStorage.setItem('bwLang', l) }, lang);
    await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
    await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
    await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic/, r => r.abort());
    await ctx.route(/\/api\/strasiwx/, r => { calls++; return r.fulfill({ json: eu ? { eu: true, at: Date.now() - 3600000, st: [{ id: 'LSZB', name: 'Bern-Belp', km: 21, S, obs: null, now: null }, { id: 'LSZG', name: 'Grenchen', km: 38, S, obs: null, now: null }] } : { eu: false } }) });
    const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.errs = errs;
    await p.goto(HH + '/__login?u=' + (user || 'david')); await p.waitForURL(u => !/__login/.test(String(u))); await p.waitForSelector('#tabs button[data-tab=region]'); await p.waitForTimeout(2000); return { ctx, p } };
  const sites = (p, list) => p.evaluate(L => { const W = window.BW; W.SET.sites = L; W.saveSet(); try { W.ST.surf = null; W.loadRegion() } catch (e) {} }, list);
  { const { ctx, p } = await open('de'); await p.goto(HH + '/#region'); await p.waitForTimeout(1500); await sites(p, [{ id: 'hasle', n: 'Hasle', lat: 47.02, lon: 7.65, elev: 560, fav: true }, { id: 'burg', n: 'Burgdorf', lat: 47.06, lon: 7.62, elev: 540 }]);
    await p.waitForSelector('.strasi-why', { timeout: 30000 }).catch(() => {});
    const d = await p.evaluate(() => { const W = window.BW, S = W.ST.surf && W.ST.surf[0], th = W.SET.th; let e = null; for (let d = 0; d < 3 && !(e && !e.past); d++) for (const w of ['am', 'pm']) { const x = window.B.evalWin(S, d, w, th); if (x && !x.past) { e = x; break } }
      const n = document.querySelector('.strasi-why'); return { lv: e && e.lv, why: e && e.why.join('|'), s: e && e.strasi ? { lv: e.strasi.lv, base: e.strasi.base, txt: e.strasi.txt } : null, note: n ? n.textContent : '', badges: document.querySelectorAll('.slamp').length, cards: document.querySelectorAll('.sitec .slamp').length, main: [...document.querySelectorAll('.hero .lamp')].map(x => x.className).join(',') } });
    ok(d.lv === 1 && /Nebel/.test(d.why) && d.s && d.s.lv === 0 && d.s.base === 1, 'Fenster: Modell-Ampel gelb (Nebelgefahr), Strasi grün – Modell-Ampel bleibt gelb (' + d.lv + ', ' + (d.s && d.s.lv) + ')');
    ok(/Strasi-Ampel: Strasi sieht grün statt gelb: Nebel: /.test(d.note) && /Bern-Belp 21 km/.test(d.note) && /Stand \d\d:\d\d/.test(d.note) && /Die Modell-Ampel bleibt unverändert/.test(d.note), 'Begründung unter dem Fenster: ' + d.note.slice(0, 120));
    ok(d.badges >= 3 && d.cards === 2 && /l1/.test(d.main), 'kleine Strasi-Ampel «S» am Fenster, an den Startplätzen und in der Fensterliste; Hauptampel weiter gelb');
    if (process.argv.includes('--shot')) { for (const b of await p.locator('#t-region [data-flbar] button, #t-region [data-flstep], #t-region [data-flgo]').all()) { if (await p.locator('.strasi-why').first().isVisible().catch(() => false)) break; await b.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(400) } console.log('sichtbar', await p.locator('.strasi-why').first().isVisible().catch(() => false)); await p.evaluate(() => { const e = document.querySelector('.strasi-why'); if (e) e.scrollIntoView({ block: 'center' }) }); await p.screenshot({ path: '/tmp/strasi-ampel.png' }) }
    ok(!p.errs.length, 'keine Skriptfehler ' + p.errs.join(' | ')); await ctx.close() }
  { const { ctx, p } = await open('en', 'thomas'); await p.goto(HH + '/#region'); await p.waitForTimeout(1500); await sites(p, [{ id: 'hasle', n: 'Hasle', lat: 47.02, lon: 7.65, elev: 560, fav: true }]); await p.waitForSelector('.strasi-why', { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(800);
    const t = await p.locator('.strasi-why').first().textContent().catch(() => ''); ok(/Strasi light: Strasi sees green instead of yellow: Fog: /.test(t) && /The model light stays unchanged/.test(t) && !/statt|Nebel|bleibt/.test(t), 'englische Oberfläche: Begründung englisch'); await ctx.close() }
  { eu = false; calls = 0; const { ctx, p } = await open('de'); await p.goto(HH + '/#region'); await p.waitForTimeout(1500); await p.waitForTimeout(2500); calls = 0; await sites(p, [{ id: 'nyc', n: 'New York', lat: 40.71, lon: -74.0, elev: 10, fav: true }]); await p.waitForTimeout(6000);
    ok(calls === 0 && await p.locator('.slamp').count() === 0 && await p.locator('.strasi-why').count() === 0, 'New York: keine Strasi-Ampel und kein Abruf');
    await p.evaluate(() => { const d = document.querySelector('details[data-open=strasi]'); if (d) d.open = true }); const t = await p.locator('#r-strasi').textContent().catch(() => '');
    ok(/Das Strasi-Modell gibt es vorerst nur in Europa/.test(t) && await p.locator('#strasirun').count() === 0, 'New York: Strasi-Modell wird nicht angeboten'); await ctx.close() }
  await br.close(); srv.kill() }
console.log(bad ? bad + ' von ' + n + ' Strasi-Wetter-Tests fehlgeschlagen' : 'alle ' + n + ' Strasi-Wetter-Tests bestanden'); process.exit(bad ? 1 : 0);
