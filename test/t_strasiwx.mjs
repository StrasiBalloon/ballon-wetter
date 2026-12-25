/* Strasi-Ampel (David 25.12.2026): zweite Ampel aus dem Abgleich der Modelle mit den Wetterstationen, mit Begründung; nur Europa.
   A Rechenkern (je Modell lernen, eigene Prognose mischen, anwenden) · B Lauf tools/strasiwx.js mehrmals mit nachgestellten Meldungen und Prognosen · C Schnittstelle · D Anzeige im Browser.
   Wetterdienste und Speicher sind nachgestellt. Aufruf: NODE_PATH=$(npm root -g) node test/t_strasiwx.mjs [--shot] */
import { spawn, spawnSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), C = require(R + 'strasiwx-calc.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B;
const th = { wGo: 12, wNo: 18, gGo: 18, gNo: 28, pGo: 0.2, pNo: 1, visGo: 5, visNo: 2, capeGo: 300, capeNo: 800, spread: 2, clGo: 80 };
const judge = (m, t) => { const c = C.crit(m, t); let lv = 0; for (const k in c) lv = Math.max(lv, c[k]); if (m.cape > t.capeNo) lv = 2; return { lv, why: [] } };
/* ---------- A Rechenkern ---------- */
{ const now = Date.UTC(2026, 11, 25, 11), H = 3600000, ob = { w: 9, g: null, vis: 10000, rain: 0, fog: 0, low: 0, sp: 2.5 };
  /* ein Modell liegt regelmässig daneben (zu viel Wind, Regen und Nebel, die nicht kommen), drei treffen */
  let Sbad = C.S0(), Sgood = C.S0(); for (let i = 0; i < 40; i++) { Sbad = C.learn(Sbad, { w: 14, g: 24, p: 0.6, vis: 3000, sp: 0.8, cl: 95 }, ob); Sgood = C.learn(Sgood, { w: 9.5, g: 15, p: 0, vis: 12000, sp: 2.6, cl: 20 }, ob) }
  ok(Sbad.r[1] > 20 && Sbad.r[0] === 0 && Sbad.nw > 20 && Sbad.lw < 0 && Sbad.aw > 5 && Sbad.n < 40 && Sgood.aw < 2, 'Lernen: Fehlalarm Niederschlag gezählt, Windfehler je Modell, ältere Vergleiche klingen ab');
  const stations = (o, m) => [['LSZB', 'Bern-Belp', 21], ['LSZG', 'Grenchen', 38]].map(([id, name, km]) => ({ id, name, km, obs: o === null ? null : Object.assign({ t: now, w: 8, vis: 10000, rain: 0, fog: 0, low: 0, sp: 3 }, o), now: m || null }));
  const K = C.combine(stations(null), now), kOf = S => C.combine(stations(null).map(x => Object.assign(x, { S })), now);
  ok(kOf(Sbad).mae > 0.3 && kOf(Sgood).mae < 0.1 && kOf(Sbad).rAcc < 0.1 && kOf(Sgood).rAcc > 0.99 && kOf(Sbad).fAcc < 0.1, 'Güte je Modell: Windfehler und Trefferquote');
  const bad = { wind: 15, gust: 24, precip: 1.4, vis: 3500, spread: 1.2, cl: 90 }, good = { wind: 9, gust: 13, precip: 0, vis: 15000, spread: 3.4, cl: 20 };
  const mods = [{ id: 'icon_seamless', name: 'ICON', win: bad, K: kOf(Sbad) }, { id: 'ecmwf_ifs025', name: 'ECMWF', win: good, K: kOf(Sgood) }, { id: 'gfs_seamless', name: 'GFS', win: good, K: kOf(Sgood) }, { id: 'meteofrance_seamless', name: 'AROME/ARPEGE', win: good, K: kOf(Sgood) }];
  const m = { start: now + 30 * H, wind: 15, gust: 24, precip: 1.4, vis: 3500, spread: 1.2, cl: 90, cape: 0 }, r = C.apply(m, th, K, judge, 'de', mods, 2);
  ok(r && r.base === 2 && r.lv === 0 && !r.learn && /^Strasi sieht grün statt rot: /.test(r.txt), 'ein Modell deutlich zu schlecht, drei treffen: Strasi grün statt rot (' + (r && r.txt.slice(0, 60)) + ')');
  ok(/Niederschlag: ECMWF traf hier zuletzt in 100 % der Fälle, ICON nur in 0 % – Strasi gewichtet ECMWF stärker und rechnet mit 0\.\d statt 1\.4 mm/.test(r.txt) && /Bodenwind: ECMWF lag hier zuletzt im Mittel \d+ % daneben, ICON \d+ %/.test(r.txt), 'Begründung nennt das bessere und das schlechtere Modell');
  ok(/Bern-Belp 21 km/.test(r.src) && /eigene Prognose aus 4 Modellen für Tag 2/.test(r.src) && r.v.wind < 11 && r.v.wind > 8.5, 'Quelle: Stationen, Zahl der Modelle, Vorlauf-Tag; Strasi-Wind zwischen den Modellen (' + r.v.wind.toFixed(1) + ')');
  ok(m.precip === 1.4 && m.wind === 15, 'die Werte der Modell-Ampel bleiben unverändert');
  const e = C.apply(m, th, K, judge, 'en', mods, 2), f = C.apply(m, th, K, judge, 'fr', mods, 2); ok(/^Strasi sees green instead of red: /.test(e.txt) && /^Strasi voit vert au lieu de rouge : /.test(f.txt) && !/Niederschlag|statt|gewichtet/.test(e.txt + f.txt + e.src + f.src), 'Begründung englisch und französisch');
  ok(C.apply(Object.assign({}, m, { cape: 900 }), th, K, judge, 'de', mods, 2).lv === 2, 'Gewitter (CAPE) korrigiert Strasi nie – bleibt rot');
  /* umgekehrt: die App-Prognose ist grün, aber die Modelle mit guter Trefferquote sehen Regen → Strasi strenger */
  const mods2 = mods.map((x, i) => Object.assign({}, x, { win: i ? bad : good, K: i ? kOf(Sgood) : kOf(Sbad) })), g0 = { start: now + 30 * H, wind: 9, gust: 13, precip: 0, vis: 15000, spread: 3.4, cl: 20, cape: 0 }, rs = C.apply(g0, th, K, judge, 'de', mods2, 2);
  ok(rs.base === 0 && rs.lv === 2 && /Strasi sieht rot statt grün/.test(rs.txt), 'Strasi kann auch strenger sein: rot statt grün');
  /* zu wenig Vergleiche: Strasi lernt noch und bleibt bei den Modellen */
  let S1 = C.S0(); for (let i = 0; i < 3; i++) S1 = C.learn(S1, { w: 14, g: 24, p: 0.6, vis: 3000, sp: 0.8, cl: 95 }, ob);
  const rl = C.apply(m, th, K, judge, 'de', mods.map(x => Object.assign({}, x, { K: kOf(S1) })), 2);
  ok(rl && rl.same && rl.learn && rl.lv === 2 && /Strasi lernt noch/.test(rl.txt) && !/eigene Prognose/.test(rl.src), 'drei Vergleiche reichen nicht: «Strasi lernt noch», Stufe wie die Modelle');
  ok(C.apply(m, th, K, judge, 'de', [], 1).learn && C.apply(m, th, C.combine([], now), judge, 'de', mods, 1) === null, 'ohne Modelldaten: lernt noch; ohne Station im Umkreis: keine Strasi-Ampel');
  /* was die Stationen jetzt melden (nächste 6 Stunden) */
  const g = { start: now + H, wind: 5, gust: 8, precip: 0, vis: 20000, spread: 6, cl: 10, cape: 0 }, dry = { p: 0, vis: 20000, sp: 5, cl: 0 };
  const rw = C.apply(g, th, C.combine(stations({ rain: 1 }, dry), now), judge, 'de', [], 1);
  ok(rw && rw.base === 0 && rw.lv === 1 && /Strasi sieht gelb statt grün: Niederschlag: aktuell melden 2 von 2 Stationen Niederschlag/.test(rw.txt), 'Stationen melden Regen, Modelle nicht → gelb statt grün');
  const Kf = C.combine([Object.assign(stations({ fog: 1, vis: 400 }, dry)[0]), stations({ low: 1 }, dry)[1]], now), rf = C.apply(g, th, Kf, judge, 'de', [], 1);
  ok(rf.lv === 1 && /Nebel oder tiefe Wolken/.test(rf.txt), 'Stationen melden Nebel, Modelle nicht → Strasi gelb');
  ok(C.apply(Object.assign({}, g, { start: now + 30 * H }), th, C.combine(stations({ rain: 1 }, dry), now), judge, 'de', [], 2).lv === 0, 'aktuelle Messungen gelten nur für die nächsten 6 Stunden');
  ok(C.bucketOf(3) === 0 && C.bucketOf(30) === 1 && C.bucketOf(60) === 2 && C.bucketOf(73) === -1 && C.MODELS.length === 4, 'Vorlauf: Tag 1, 2, 3 – danach kein Strasi');
  const F = { t: [0, 1, 2, 3].map(i => now + i * H), w: [5, 9, 7, 6], g: [8, 14, 12, 9], p: [0, 0.2, 0.3, 0], vis: [9000, 4000, 8000, 9000], sp: [2, 1, 3, 4], cl: [10, 60, 30, 0] }, w = C.winOf(F, [now + H, now + 2 * H]);
  ok(w.wind === 9 && w.gust === 14 && Math.abs(w.precip - 0.5) < 1e-9 && w.vis === 4000 && w.spread === 1 && w.cl === 60 && C.winOf(F, [now + 9 * H]) === null, 'Fensterwerte eines Modells wie in der App (Maximum Wind, Summe Niederschlag, Minimum Sicht)');
  ok(C.inEU(47, 7.6) && C.inEU(40.4, -3.7) && C.inEU(60, 25) && !C.inEU(40.7, -74) && !C.inEU(-33, 151) && !C.inEU(35.7, 139.7), 'Europa ja (Bern, Madrid, Helsinki) – New York, Sydney, Tokio nein');
  const o = C.obsOf({ obsTime: 1798000000, wspd: 10, wgst: 20, visib: '6+', wxString: '-RA BR', clouds: [{ cover: 'BKN', base: 800 }], temp: 4, dewp: 3 });
  ok(Math.round(o.w) === 19 && Math.round(o.g) === 37 && o.vis === 9656 && o.rain === 1 && o.low === 1 && o.fog === 0 && o.sp === 1, 'METAR-Meldung richtig gelesen (Wind in km/h, Sicht in m, Regen, tiefe Wolken, Taupunktabstand)') }
/* ---------- B Lauf mehrmals: Prognose je Modell ablegen, 12 h / 36 h / 60 h später mit der Messung vergleichen ---------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swx-')), KV = path.join(tmp, 'kv.json'), H = 3600000, T1 = Date.UTC(2026, 11, 22, 23), T2 = T1 + 12 * H;
{ const ST = []; for (let i = 0; i < 30; i++) ST.push({ icaoId: 'T' + String(i).padStart(3, '0'), lat: 45 + (i % 6), lon: 5 + Math.floor(i / 6) * 1.3 + (i % 6) * 0.01, name: 'Platz ' + i + ' Airport' }); ST.push({ icaoId: 'KJFK', lat: 40.6, lon: -73.8, name: 'New York' });
  const metar = t => ST.map(s => Object.assign({ obsTime: t / 1000 - 600, wspd: 4, wgst: null, visib: '6+', wxString: '', clouds: [], temp: 6, dewp: 2 }, s));
  /* ICON sagt Wind, Regen und Nebel, die nicht kommen; die anderen drei treffen */
  const fc = t0 => { const o = {}; for (const s of ST) { const t = []; for (let h = -3; h <= 66; h++) t.push(t0 + h * H); const col = v => t.map(() => v), mk = b => b ? { w: col(15), g: col(25), p: col(0.8), vis: col(2500), sp: col(0.7), cl: col(95) } : { w: col(7.5), g: col(11), p: col(0), vis: col(15000), sp: col(4), cl: col(10) };
    o[s.icaoId] = { t, M: { icon_seamless: mk(1), ecmwf_ifs025: mk(0), gfs_seamless: mk(0), meteofrance_seamless: mk(0) } } } return o };
  const run = now => { fs.writeFileSync(path.join(tmp, 'm.json'), JSON.stringify(metar(now))); fs.writeFileSync(path.join(tmp, 'f.json'), JSON.stringify(fc(now)));
    return spawnSync('node', [R + 'tools/strasiwx.js'], { env: Object.assign({}, process.env, { KV_FILE: KV, SWX_METAR: path.join(tmp, 'm.json'), SWX_FC: path.join(tmp, 'f.json'), SWX_NOW: String(now), FORCE: '1', OM_KEY: '' }), encoding: 'utf8' }) };
  const rd = () => JSON.parse(fs.readFileSync(KV, 'utf8')), meta = () => JSON.parse(rd()['cfg:strasiwx']), one = () => { const k = rd(), tk = Object.keys(k).find(x => x.startsWith('sw:t:')); return Object.values(JSON.parse(k[tk]).st)[0] };
  const a = run(T1), kv1 = rd();
  ok(a.status === 0 && meta().st === 30 && meta().pairs.join() === '0,0,0' && Object.keys(kv1).filter(k => k.startsWith('sw:t:')).length >= 2 && Object.keys(kv1).some(k => k.startsWith('sw:f:')) && !JSON.stringify(kv1).includes('KJFK'), 'erster Lauf: 30 Stationen in Europa abgelegt (New York nicht), Prognosen getrennt gespeichert, noch nichts zu vergleichen');
  ok(/Strasi-Wetter: 30 Stationen/.test(a.stdout) && /4 Modelle/.test(a.stdout) && !/Platz \d|T0\d\d/.test(a.stdout), 'Protokoll des Laufs enthält nur Zahlen');
  const b = run(T2), s2 = one(), I = s2.M.icon_seamless[0], E = s2.M.ecmwf_ifs025[0];
  ok(b.status === 0 && meta().pairs.join() === '30,0,0' && I.n === 1 && I.r[1] === 1 && I.f[1] === 1 && I.lw < 0 && I.aw > 0.5 && E.n === 1 && E.r[3] === 1 && E.f[3] === 1 && E.aw < 0.1 && !s2.M.icon_seamless[1], '12 h später: je Station und Modell ein Vergleich für Tag 1 (ICON: Fehlalarm Regen und Nebel, Wind zu stark; ECMWF trifft)');
  ok(s2.o && s2.now && s2.now.p === 0 && s2.nm.icon_seamless.p === 0.8 && !('fc' in s2), 'Messung, «Modelle jetzt» als Median und je Modell abgelegt; die Prognosen liegen nicht in der Kachel für die App');
  run(T2); ok(meta().pairs.join() === '0,0,0', 'derselbe Lauf nochmals: dieselbe Stunde wird nicht doppelt gelernt');
  run(T1 + 36 * H); const p36 = meta().pairs.join(); run(T1 + 60 * H); const s3 = one();
  ok(p36 === '0,30,0' && meta().pairs.join() === '0,0,30' && s3.M.icon_seamless[1].n === 1 && s3.M.icon_seamless[2].n === 1 && s3.M.gfs_seamless[2].r[3] === 1, '36 h und 60 h nach dem ersten Lauf: Vergleiche für Tag 2 und Tag 3 (' + p36 + ' / ' + meta().pairs.join() + ')');
  const TL = require(R + 'tools/strasiwx.js'); const save = process.env.FORCE; delete process.env.FORCE;
  ok(TL.due(Date.UTC(2026, 11, 25, 2)) && TL.due(Date.UTC(2026, 11, 25, 11)) && !TL.due(Date.UTC(2026, 11, 25, 3)) && TL.due(Date.UTC(2026, 6, 1, 1)) && !TL.due(Date.UTC(2026, 6, 1, 2)), 'fällig nur zu 03, 06, … 24 Uhr Schweizer Zeit (Winter 02 UTC, Sommer 01 UTC)'); if (save) process.env.FORCE = save;
  const last = meta().at; fs.writeFileSync(path.join(tmp, 'm.json'), '[]'); const d = spawnSync('node', [R + 'tools/strasiwx.js'], { env: Object.assign({}, process.env, { KV_FILE: KV, SWX_METAR: path.join(tmp, 'm.json'), SWX_FC: path.join(tmp, 'f.json'), SWX_NOW: String(last + 3 * H), FORCE: '1' }), encoding: 'utf8' });
  ok(d.status === 1 && meta().at === last, 'fallen die Messungen aus, bricht der Lauf ab und der bisherige Stand bleibt') }
/* ---------- B2 MeteoSchweiz ---------- */
{ const TL = require(R + 'tools/strasiwx.js'), meta = 'station_abbr;station_name;station_wgs84_lat;station_wgs84_lon\nBER;Bern / Zollikofen;46.9907;7.464\nLAG;Langnau i.E.;46.9396;7.8064\nXXX;Ohne Wind;46;8\n';
  const data = 'Station/Location;Date;tre200s0;rre150z0;sre000z0;gre000z0;ure200s0;tde200s0;dkl010z0;fu3010z0;fu3010z1\nBER;202612251450;3.1;0.0;0;10;80;0.1;220;6.5;11.2\nLAG;202612251450;2.0;0.2;0;5;95;1.6;200;3.6;-\nXXX;202612251450;1;0;0;0;90;0;-;-;-\nZZZ;202612251450;1;0;0;0;90;0;1;5;6\n', Ls = TL.smnParse(meta, data);
  ok(Ls.length === 2 && Ls[0].icaoId === 'CH-BER' && Ls[0]._o.w === 6.5 && Ls[0]._o.g === 11.2 && Ls[0]._o.rain === 0 && Ls[0]._o.sp === 3 && Ls[0]._o.t === Date.UTC(2026, 11, 25, 14, 50) && Ls[1]._o.rain === 1 && Ls[1]._o.g === null && Ls[0]._o.fog === null && Ls[0]._o.vis === null, 'MeteoSchweiz gelesen: Wind, Böen, Niederschlag, Taupunktabstand; keine Sicht, kein Nebel');
  let S = C.S0(); S = C.learn(S, { w: 10, g: 15, p: 0.5, vis: 2000, sp: 0.5, cl: 95 }, Ls[0]._o);
  ok(S.nw === 1 && S.r[1] === 1 && S.f.join() === '0,0,0,0' && S.v.join() === '0,0,0,0' && S.ns === 1, 'Station ohne Sichtmessung: Wind, Niederschlag und Taupunkt gelernt, Nebel und Sicht nicht gezählt');
  const at = Date.UTC(2026, 11, 25, 15), K = C.combine([{ id: 'a', name: 'A', km: 5, obs: Object.assign({}, Ls[0]._o, { t: at }), now: { p: 0, sp: 0.5, cl: 95, vis: 2000 } }, { id: 'b', name: 'B', km: 9, obs: Object.assign({}, Ls[1]._o, { t: at }), now: { p: 0, sp: 0.5, cl: 95, vis: 2000 } }], at);
  ok(K.now.n === 2 && K.now.nR === 2 && K.now.nF === 0 && K.now.clear === 0, 'Stationen ohne Sichtmessung zählen nicht als «kein Nebel gemeldet»');
  const g = { start: at + 3600000, wind: 5, gust: 8, precip: 0, vis: 2000, spread: 0.5, cl: 95, cape: 0 }, r = C.apply(g, th, K, judge, 'de', [], 1); ok(r.lv === r.base && !/Nebel/.test(r.txt), 'und heben eine Nebelwarnung der Modelle nicht auf') }
/* ---------- C Schnittstelle ---------- */
{ const A = await import(R + 'lib/auth.js'), api = await import(R + 'functions/api/strasiwx.js'), raw = JSON.parse(fs.readFileSync(KV, 'utf8')), store = new Map(Object.entries(raw));
  const CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) }, env = { CACHE, AUTH: 'on' }, Hh = 'https://www.balloonmanager.com';
  const reg = await import(R + 'functions/api/auth/register.js'), lg = await import(R + 'functions/api/auth/login.js'), rq = (p, o = {}) => new Request(Hh + p, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}), body: o.body ? JSON.stringify(o.body) : undefined });
  await reg.onRequestPost({ request: rq('/api/auth/register', { body: { vorname: 'P', name: 'P', email: 'p@example.org', passwort: 'strasi-pw-12345', ort: 'X', land: 'CH', agb: true, mails: true } }), env }); const u = await A.getUser(env, 'p@example.org'); u.ver = true; await A.putUser(env, u);
  const ck = ((await lg.onRequestPost({ request: rq('/api/auth/login', { body: { email: 'p@example.org', passwort: 'strasi-pw-12345' } }), env })).headers.get('set-cookie') || '').split(';')[0];
  ok((await api.onRequestGet({ request: rq('/api/strasiwx?lat=47&lon=7'), env })).status === 401, 'Schnittstelle nur mit Anmeldung');
  const j = await (await api.onRequestGet({ request: rq('/api/strasiwx?lat=47.02&lon=6.35', { cookie: ck }), env })).json();
  ok(j.eu === true && j.st.length >= 1 && j.st.length <= 8 && j.st[0].km <= j.st[j.st.length - 1].km && j.st.every(s => s.km <= 90 && s.M && s.M.icon_seamless && s.M.icon_seamless.length === 3 && !('fc' in s) && !('lt' in s)) && j.at === T1 + 60 * H, 'Europa: nächste Stationen bis 90 km, nach Entfernung, mit Lernstand je Modell und Vorlauf');
  ok((await (await api.onRequestGet({ request: rq('/api/strasiwx?lat=40.7&lon=-74', { cookie: ck }), env })).json()).eu === false, 'ausserhalb Europas: kein Strasi');
  ok((await api.onRequestGet({ request: rq('/api/strasiwx?lat=x&lon=7', { cookie: ck }), env })).status === 400, 'ungültige Koordinaten abgelehnt') }
/* ---------- D Anzeige ---------- */
{ const { chromium } = require('playwright'), mock = require(R + 'test/mock.js'), M = mock.make(() => ({ sp: 6, dir: 250 }), { elev: () => 560, td: 4.4 });
  const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
  const PORT = 8793 + 43, HH = 'http://localhost:' + PORT, srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
  await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
  /* ICON warnt hier regelmässig vor Nebel, der nicht kommt; die anderen drei treffen */
  const obs0 = { w: 6, vis: 10000, rain: 0, fog: 0, low: 0, sp: 3.2 }; let SI = C.S0(), SG = C.S0(); for (let i = 0; i < 40; i++) { SI = C.learn(SI, { w: 6, g: 9, p: 0, vis: 20000, sp: 0.6, cl: 90 }, obs0); SG = C.learn(SG, { w: 6, g: 9, p: 0, vis: 20000, sp: 3.3, cl: 20 }, obs0) }
  const MS = { icon_seamless: [SI, SI, SI], ecmwf_ifs025: [SG, SG, SG], gfs_seamless: [SG, SG, SG], meteofrance_seamless: [SG, SG, SG] };
  const multi = u => { const q = new URL(u).searchParams, n = q.get('latitude').split(',').length, t0 = Math.floor(Date.now() / 864e5) * 86400, time = []; for (let i = 0; i < 96; i++) time.push(t0 + i * 3600);
    const h = { time }, put = (id, v) => { for (const k in v) h[k + '_' + id] = time.map(() => v[k]) }, base = { wind_speed_10m: 6, wind_gusts_10m: 9, precipitation: 0, visibility: 20000, temperature_2m: 5, cloud_cover_low: 10 };
    put('icon_seamless', Object.assign({}, base, { dew_point_2m: 4.4, cloud_cover_low: 60 })); for (const id of ['ecmwf_ifs025', 'gfs_seamless', 'meteofrance_seamless']) put(id, Object.assign({}, base, { dew_point_2m: 1.4 }));
    const one = { hourly: h }; return n === 1 ? one : Array.from({ length: n }, () => one) };
  const br = await chromium.launch(); let calls = 0, mcalls = 0, eu = true;
  const open = async (lang, user) => { const ctx = await br.newContext({ serviceWorkers: 'block', locale: lang === 'en' ? 'en-GB' : 'de-CH', viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(l => { if (sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); localStorage.setItem('bwLang', l) }, lang);
    await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/[?&]models=icon_seamless(%2C|,)ecmwf/.test(u)) { mcalls++; return r.fulfill({ json: multi(u) }) } if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
    await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/[?&]models=icon_seamless(%2C|,)ecmwf/.test(u)) { mcalls++; return r.fulfill({ json: multi(u) }) } if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
    await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic/, r => r.abort());
    await ctx.route(/\/api\/strasiwx/, r => { calls++; return r.fulfill({ json: eu ? { eu: true, at: Date.now() - 3600000, st: [{ id: 'LSZB', name: 'Bern-Belp', km: 21, M: MS, obs: null, now: null }, { id: 'LSZG', name: 'Grenchen', km: 38, M: MS, obs: null, now: null }] } : { eu: false } }) });
    const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.errs = errs;
    await p.goto(HH + '/__login?u=' + (user || 'david')); await p.waitForURL(u => !/__login/.test(String(u))); await p.waitForSelector('#tabs button[data-tab=region]'); await p.waitForTimeout(2000); return { ctx, p } };
  const sites = (p, list) => p.evaluate(L => { const W = window.BW; W.SET.sites = L; W.saveSet(); try { W.ST.surf = null; W.loadRegion() } catch (e) {} }, list);
  { const { ctx, p } = await open('de'); await p.goto(HH + '/#region'); await p.waitForTimeout(1500); await sites(p, [{ id: 'hasle', n: 'Hasle', lat: 47.02, lon: 7.65, elev: 560, fav: true }, { id: 'burg', n: 'Burgdorf', lat: 47.06, lon: 7.62, elev: 540 }]);
    await p.waitForSelector('.strasi-why', { timeout: 30000 }).catch(() => {});
    const d = await p.evaluate(() => { const W = window.BW, S = W.ST.surf && W.ST.surf[0], th = W.SET.th; let e = null; for (let d = 0; d < 3 && !(e && !e.past); d++) for (const w of ['am', 'pm']) { const x = window.B.evalWin(S, d, w, th); if (x && !x.past) { e = x; break } }
      const n = document.querySelector('.strasi-why'); return { lv: e && e.lv, why: e && e.why.join('|'), s: e && e.strasi ? { lv: e.strasi.lv, base: e.strasi.base, txt: e.strasi.txt } : null, note: n ? n.textContent : '', badges: document.querySelectorAll('.slamp').length, cards: document.querySelectorAll('.sitec .slamp').length, main: [...document.querySelectorAll('.hero .lamp')].map(x => x.className).join(',') } });
    ok(d.lv === 1 && /Nebel/.test(d.why) && d.s && d.s.lv === 0 && d.s.base === 1, 'Fenster: Modell-Ampel gelb (Nebelgefahr), Strasi grün – Modell-Ampel bleibt gelb (' + d.lv + ', ' + (d.s && d.s.lv) + ')');
    ok(/Strasi-Ampel: Strasi sieht grün statt gelb: Nebel: ECMWF traf hier zuletzt in 100 % der Fälle, ICON nur in 0 % – Strasi gewichtet ECMWF stärker und rechnet mit Taupunktabstand \d\.\d statt 0\.6 °C/.test(d.note) && /Bern-Belp 21 km/.test(d.note) && /eigene Prognose aus 4 Modellen für Tag \d/.test(d.note) && /Stand \d\d:\d\d/.test(d.note) && /Die Modell-Ampel bleibt unverändert/.test(d.note), 'Begründung unter dem Fenster: ' + d.note.slice(0, 120));
    { const far = await p.evaluate(() => { const W = window.BW, S = W.ST.surf[0], n = S.daily.time.length, a = window.B.evalWin(S, 1, 'pm', W.SET.th), z = window.B.evalWin(S, n - 1, 'pm', W.SET.th); return { d1: !!(a && a.strasi), dn: !!(z && z.strasi), n } }); ok(far.d1 && !far.dn && far.n >= 5, 'Strasi schaut bis 3 Tage voraus: morgen ja, am letzten Tag der Vorschau (Tag ' + far.n + ') nicht') }
    ok(mcalls >= 1 && mcalls <= 2, 'Prognose der einzelnen Modelle für alle Startplätze in einem Abruf (' + mcalls + ')');
    ok(d.badges >= 3 && d.cards === 2 && /l1/.test(d.main), 'kleine Strasi-Ampel «S» am Fenster, an den Startplätzen und in der Fensterliste; Hauptampel weiter gelb');
    if (process.argv.includes('--shot')) { for (const b of await p.locator('#t-region [data-flbar] button, #t-region [data-flstep], #t-region [data-flgo]').all()) { if (await p.locator('.strasi-why').first().isVisible().catch(() => false)) break; await b.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(400) } console.log('sichtbar', await p.locator('.strasi-why').first().isVisible().catch(() => false)); await p.evaluate(() => { const e = document.querySelector('.strasi-why'); if (e) e.scrollIntoView({ block: 'center' }) }); await p.screenshot({ path: '/tmp/strasi-ampel.png' }) }
    ok(!p.errs.length, 'keine Skriptfehler ' + p.errs.join(' | ')); await ctx.close() }
  { const { ctx, p } = await open('en', 'thomas'); await p.goto(HH + '/#region'); await p.waitForTimeout(1500); await sites(p, [{ id: 'hasle', n: 'Hasle', lat: 47.02, lon: 7.65, elev: 560, fav: true }]); await p.waitForSelector('.strasi-why', { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(800);
    const t = await p.locator('.strasi-why').first().textContent().catch(() => ''); ok(/Strasi light: Strasi sees green instead of yellow: Fog: ECMWF was recently right here/.test(t) && /own forecast from 4 models/.test(t) && /The model light stays unchanged/.test(t) && !/statt|Nebel|bleibt|gewichtet/.test(t), 'englische Oberfläche: Begründung englisch'); await ctx.close() }
  { eu = false; calls = 0; const { ctx, p } = await open('de'); await p.goto(HH + '/#region'); await p.waitForTimeout(1500); await p.waitForTimeout(2500); calls = 0; await sites(p, [{ id: 'nyc', n: 'New York', lat: 40.71, lon: -74.0, elev: 10, fav: true }]); await p.waitForTimeout(6000);
    ok(calls === 0 && await p.locator('.slamp').count() === 0 && await p.locator('.strasi-why').count() === 0, 'New York: keine Strasi-Ampel und kein Abruf');
    await p.evaluate(() => { const d = document.querySelector('details[data-open=strasi]'); if (d) d.open = true }); const t = await p.locator('#r-strasi').textContent().catch(() => '');
    ok(/Das Strasi-Modell gibt es vorerst nur in Europa/.test(t) && await p.locator('#strasirun').count() === 0, 'New York: Strasi-Modell wird nicht angeboten'); await ctx.close() }
  await br.close(); srv.kill() }
console.log(bad ? bad + ' von ' + n + ' Strasi-Wetter-Tests fehlgeschlagen' : 'alle ' + n + ' Strasi-Wetter-Tests bestanden'); process.exit(bad ? 1 : 0);
