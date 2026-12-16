/* Aufträge David 16.12.2026 (15:14): Go gegen die Systemempfehlung (Warnung, mitgespeichert), Schangnau = Räbloch (Vorlage, Migration, Fahrten),
   Region-Überwachung mit Berg-Sektor und Gelände (headless wie in der App), Landegebiet nach grösserem Ort.
   Attrappen: test/track_srv.mjs (echte Functions, KV im Speicher), Wetter erfunden (test/mock.js), Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_auftrag1612.mjs */
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; eval(fs.readFileSync(R + 'core.js', 'utf8')); eval(fs.readFileSync(R + 'sites-tpl.js', 'utf8'));
const B = globalThis.B;

/* ---------- Schangnau = Räbloch ---------- */
ok(!SITES_TPL_BLASER.some(s => s.id === 'schangnau') && SITES_TPL_BLASER.some(s => s.id === 'raebloch'), 'Vorlage: Schangnau entfernt, Räbloch bleibt');
ok(B.MTN0.raebloch && B.MTN0.raebloch.sec && B.MTN0.raebloch.hz && B.MTN0.raebloch.hz.length === 24 && !B.MTN0.schangnau, 'Berg-Sektor und Gelände gelten jetzt für Räbloch');
{ const tpl = { id: 'schangnau', n: 'Schangnau', lat: 46.83, lon: 7.85, tpl: 'blaser', berg: true, fav: true }, rb = { id: 'raebloch', n: 'Räbloch', lat: 46.82093, lon: 7.84607, tpl: 'blaser', berg: true };
  const S = { sites: [{ id: 'hasle', n: 'Hasle' }, Object.assign({}, tpl), Object.assign({}, rb)], A: { sites: ['hasle', 'schangnau'] }, gas: { sites: ['schangnau', 'raebloch'] }, lastSite: 'schangnau', mtn: { schangnau: { sec: [300, 20] } } };
  ok(migRaebloch(S) && !S.sites.some(s => s.id === 'schangnau') && S.sites.find(s => s.id === 'raebloch').fav === true, 'Migration: unveränderter Vorlage-Eintrag Schangnau entfernt, Favorit geht auf Räbloch über');
  ok(S.A.sites.join() === 'hasle,raebloch' && S.gas.sites.join() === 'raebloch' && S.lastSite === 'raebloch' && S.mtn.raebloch.sec[0] === 300 && !S.mtn.schangnau, 'Verweise umgebogen (gewählter Startplatz, Listen ohne Doppel, Sektor-Einstellung)');
  ok(!migRaebloch(S), 'nur einmal (migRaeb)');
  const M = { sites: [Object.assign({}, tpl, { lat: 46.835 }), Object.assign({}, rb)], lastSite: 'schangnau' }; migRaebloch(M);
  ok(M.sites.some(s => s.id === 'schangnau') && M.lastSite === 'schangnau', 'von Hand geänderter Eintrag bleibt samt Verweisen');
  const O = { sites: [Object.assign({}, tpl)], lastSite: 'schangnau' }; migRaebloch(O); ok(O.sites.length === 1 && O.lastSite === 'schangnau', 'ohne Räbloch bleibt Schangnau');
  const N = {}; ok(!migRaebloch(N) && !N.migRaeb, 'ohne Startplätze (neues Gerät): später nochmals') }
{ const T = await import(R + 'functions/api/trips.js'), t = { site: { id: 'schangnau', n: 'Schangnau', lat: 46.83, lon: 7.85, g: 'Berg' }, title: 'Standardfahrt ab Schangnau, Do. 17.12. Morgen' };
  ok(T.siteFix(t) && t.site.id === 'raebloch' && t.site.lat === 46.82093 && t.title === 'Standardfahrt ab Räbloch, Do. 17.12. Morgen' && !T.siteFix(t), 'beobachtete Fahrt ab Schangnau → Räbloch (Server beim Lesen, Überwachung genauso)');
  ok(/t\.site\.id === 'schangnau'/.test(fs.readFileSync(R + 'tools/watch.js', 'utf8')), 'Überwachung biegt Schangnau ebenfalls um') }

/* ---------- Landegebiet: grösserer Ort statt Dorf ---------- */
{ const src = fs.readFileSync(R + 'far.js', 'utf8'), code = src.slice(src.indexOf('const placeW='), src.indexOf('window.BWF.placeTxt=')), MD = {};
  const F = new Function('B', 'MD', code + ';return{placeOf,placeTxt}')(B, MD);
  MD.labels = [{ t: 'Plauen', lat: 50.497, lon: 12.138, need: 140, r: 2, k: 'pl' }, { t: 'Auerbach', lat: 50.512, lon: 12.401, need: 280, r: 3, k: 'pl' }, { t: 'Treuen', lat: 50.542, lon: 12.302, r: 3, k: 'pl' }, { t: 'Zwickau', lat: 50.718, lon: 12.496, need: 90, r: 1, k: 'pl' }];
  const p = { lat: 50.596, lon: 12.17 }, tx = F.placeTxt(p.lat, p.lon);
  ok(/^1[01] km N\S* von Plauen$/.test(tx), 'Landeort zwischen Dörfern: «' + tx + '» (bekannter Ort statt Treuen/Auerbach)');
  ok(F.placeTxt(50.513, 12.4) === 'bei Auerbach', 'direkt beim Ort (unter 3 km): «bei Auerbach»');
  ok(F.placeTxt(55, 3) === '55.00°N 3.00°E', 'weit weg von allen Orten (über 50 km): Koordinaten');
  ok(!/fetch|om\(|\/api\//.test(code), 'keine Zusatzabrufe (nur Kartendaten im Speicher)') }

/* ---------- Browser: Go-Warnung, Region-Überwachung mit Berg-Sektor, Migration im Gerät, Server behält «dec» ---------- */
const mock = require(R + 'test/mock.js'), MK = mock.make((la, lo, z) => ({ sp: z < 1200 ? 12 : 28, dir: 200 }), { elev: () => 900 });
const om = u => { const j = MK(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT;
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(u => !/^localhost/.test(u.host) && u.host !== 'api.open-meteo.com', r => r.abort());
const p = await ctx.newPage(), ERR = [], DLG = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => { DLG.push(d.message()); d.dismiss() });
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
/* Gerät mit altem Bestand: Vorlage mit Schangnau (unverändert) und Räbloch, Schangnau als Favorit und mit eigener Sektor-Einstellung */
await ctx.addInitScript(() => { if (sessionStorage.getItem('seed')) return; sessionStorage.setItem('seed', '1'); localStorage.setItem('bw2set', JSON.stringify({ fleetTpl: 'blaser', sitesV15: 1, setup: { done: Date.now() }, sites: [{ id: 'hasle', n: 'Ballonwiese Blaser (Hasle)', lat: 47.019, lon: 7.656, tpl: 'blaser' }, { id: 'schangnau', n: 'Schangnau', lat: 46.83, lon: 7.85, berg: true, fav: true, tpl: 'blaser' }, { id: 'raebloch', n: 'Räbloch', lat: 46.82093, lon: 7.84607, berg: true, tpl: 'blaser' }], mtn: { schangnau: { sec: [300, 20] } } })) });
await p.goto(H + '/__login?u=thomas'); await wait(4500);
const mg = await ev(() => ({ ids: BW.SET.sites.map(s => s.id), fav: (BW.SET.sites.find(s => s.id === 'raebloch') || {}).fav, mtn: BW.SET.mtn && Object.keys(BW.SET.mtn).join(), f: BW.SET.migRaeb }));
ok(mg.ids.join() === 'hasle,raebloch' && mg.fav && mg.mtn === 'raebloch' && mg.f === 1, 'im Gerät: Schangnau weg, Räbloch Favorit, Sektor-Einstellung übernommen (' + mg.ids.join() + ')');
/* Server: beobachtete Fahrt ab Schangnau wird beim Lesen zu Räbloch, «dec» (Go gegen die Empfehlung) bleibt gespeichert */
const sv = await ev(async () => { const now = Date.now(), post = b => fetch('/api/trips', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const a = await post({ action: 'save', trip: { kind: 'region', title: 'Standardfahrt ab Schangnau', t0: now + 864e5, t1: now + 864e5 + 36e5, site: { id: 'schangnau', n: 'Schangnau', lat: 46.83, lon: 7.85, g: 'Berg' }, set: { reg: { win: 'am', dur: 90, mtn: { sec: [300, 20] }, hz: [[1, 2]] } }, sum: { ok: true, lv: 2 }, path: '', dec: { v: 'go', lv: 2, why: ['Wetter: Böen 40 km/h'], at: now } } });
  const t = (await (await fetch('/api/trips', { cache: 'no-store' })).json()).trips.find(x => x.id === a.id); return t });
ok(sv && sv.site.id === 'raebloch' && sv.title === 'Standardfahrt ab Räbloch' && sv.dec && sv.dec.lv === 2 && sv.dec.why[0] === 'Wetter: Böen 40 km/h' && sv.set.reg.mtn.sec[0] === 300, 'Server: Fahrt ab Schangnau → Räbloch; Go-Warnung und Berg-Sektor mitgespeichert');
/* Region-Überwachung: regionTrip setzt beim Bergstartplatz den gespeicherten Sektor und das Gelände (BW.regMtn) – die Bewertung (B.mtnCheck) prüft ihn dann wie in der App */
const rm = await ev(() => { const S = { id: 'raebloch', g: 'Berg', lat: 46.82093, lon: 7.84607 }, a = BW.regMtn(Object.assign({}, S), { mtn: { sec: [270, 330] }, hz: [[1, 2, 3, 4, 5, 6]] }), b = BW.regMtn(Object.assign({}, S), {}), c = BW.regMtn({ id: 'hasle', g: 'Tal' }, { mtn: { sec: [1, 2] } });
  return { a: a.mtn && a.mtn.sec.join(), ah: a.hz && a.hz.length, aok: a.mtn && a.mtn.ok, b: b.mtn && b.mtn.sec.join(), bh: b.hz && b.hz.length, c: !!c.mtn } });
ok(rm.a === '270,330' && rm.ah === 1 && /Emme/.test(rm.aok || '') && rm.b === '300,20' && rm.bh === 24 && !rm.c, 'Überwachung: gespeicherter Sektor und Gelände gelten (sonst die eigene Einstellung 300–20° und das eingebaute Gelände), Talplatz ohne Sektor');
{ const mk = (dir) => ({ elev: 930, mtn: { sec: [270, 330], ok: 'NW' }, t: [0, 1, 2], h: { wind_speed_120m: [15, 15, 15], wind_direction_120m: [dir, dir, dir], wind_speed_850hPa: [20, 20, 20], wind_direction_850hPa: [dir, dir, dir], wind_speed_700hPa: [20, 20, 20], wind_direction_700hPa: [dir, dir, dir] } });
  const r1 = B.mtnCheck(mk(200), [0, 1, 2], B.TH0 || {}), r2 = B.mtnCheck(mk(120), [0, 1, 2], B.TH0 || {});
  ok(r1 && r1.lv === 2 && /ins Gebirge/.test(r1.why.join()) && (!r2 || !/ins Gebirge/.test(r2.why.join())), 'Bewertung mit gespeichertem Sektor: Fahrt nach NNO ausserhalb → «ins Gebirge», Fahrt nach NW → nicht') }
{ const src = fs.readFileSync(R + 'app.js', 'utf8'), rt = src.slice(src.indexOf('async function regionTrip(o){'), src.indexOf('async function regionTrip(o){') + 900); ok(/regMtn\(S,o\)/.test(rt) && /strasiOne\(S\)/.test(rt), 'regionTrip nutzt regMtn und – falls für den Platz geladen – die Strasi-Bodenkorrektur') }
ok(/data-tripsave|reg\.mtn|set\.reg\.hz/.test(fs.readFileSync(R + 'fahrten.js', 'utf8')) && /set\.reg\.mtn=/.test(fs.readFileSync(R + 'fahrten.js', 'utf8')), 'Beobachten speichert Sektor und Gelände der Standardfahrt (set.reg.mtn, set.reg.hz)');
/* Go gegen die Empfehlung: Warnung mit Gründen, rot bei No-Go, leichter bei Vorbehalt, kein Dialog */
const w = await ev(() => ({ r: BWFL.decWarnHtml({ lv: 2, why: ['Wetter: Böen 40 km/h', 'Luftraum: CTR Bern aktiv'] }), y: BWFL.decWarnHtml({ lv: 1, why: ['Trajektorie: Landung im Wald'] }), z: BWFL.decWarnHtml(null) }));
ok(/class="box l2 fldecw" role="alert"/.test(w.r) && /Go gegen die Systemempfehlung «No-Go»/.test(w.r) && /Böen 40 km\/h/.test(w.r) && /CTR Bern/.test(w.r) && /Entscheidung liegt beim verantwortlichen Piloten/.test(w.r), 'No-Go: rote Warnung mit allen Gründen, Entscheidung bleibt beim Piloten');
ok(/class="box l1 fldecw"/.test(w.y) && /trotz Vorbehalt/.test(w.y) && w.z === '', 'Vorbehalt: leichtere Warnung; Go bei grün: keine');
ok(/S\.flDec=v\?\{k:decKey\(t\),v,at:Date\.now\(\),warn:v==='go'\?decWarn\(t\):null\}/.test(fs.readFileSync(R + 'flow.js', 'utf8')) && /trip\.dec=\{v:'go'/.test(fs.readFileSync(R + 'fahrten.js', 'utf8')), 'Warnung wird mit dem Go abgelegt und beim Beobachten mitgespeichert');
ok(!DLG.length && !ERR.length, 'kein Browser-Dialog, keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 2).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «Aufträge 16.12.» fehlgeschlagen' : 'alle ' + n + ' Tests «Aufträge 16.12.» bestanden'); process.exit(bad ? 1 : 0);
