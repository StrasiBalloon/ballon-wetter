/* Register «Karte & Lage» (Wunsch David 15.12.2026): Karte und Grosswetterlage verschmolzen – oben die Lage-Zeile, darunter EINE Wetterkarte mit
   Isobaren/H-T (Ebene «Druck»), eine Zeitwahl (Lage folgt der Karte). Ausschnitt = Fahrtgebiet zwei Zoomstufen hinaus, Fahrt eingeblendet – Region und Gas.
   Tag/Zeit ändern den Ausschnitt nicht, eigenes Zoomen bleibt. Abrufe: Lage nur einmal (3 Druck + 1 Höhenströmung).
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_kartelage.mjs [--shots]   Bilder: /tmp/kartelage-*.png, /tmp/grosswetter-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: 'dark', viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); localStorage.setItem('bwLay', JSON.stringify({ wx: false })) } catch (e) {} });
const CALLS = [];
const press = u => { /* Druckfeld: Hoch im Südwesten, Tief im Norden – damit Isobaren und H/T entstehen */ const j = om(u); (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly && o.hourly.pressure_msl) { const la = o.latitude, lo = o.longitude; o.hourly.pressure_msl = o.hourly.pressure_msl.map(() => 1013 + 18 * Math.exp(-((la - 46) ** 2 + (lo + 8) ** 2 * 0.5) / 60) - 22 * Math.exp(-((la - 58) ** 2 + (lo - 14) ** 2 * 0.5) / 50)) } }); return j };
const reply = (r, u) => { CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(/pressure_msl/.test(u) ? press(u) : om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } };
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => reply(r, r.request().url()));
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return reply(r, u); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
await p.goto(H + '/__login?u=thomas'); await wait(4000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\nTestwiese;46.9585;7.4650;560;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() }); await p.reload();
for (let i = 0; i < 40 && !(await ev((() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' }))); i++) await wait(500); await wait(2500);
await ev(() => { const w = document.querySelector('#t-region .win'); if (w) w.click() }); await wait(600);
const openKL = async (t) => { await ev(t => document.querySelector('#t-' + t + ' [data-flnav] [data-flgo="wx"]').click(), t); await wait(1200);
  await ev(() => document.querySelector('#wx-reg [data-wxr="karte"]').click()); for (let i = 0; i < 40 && !(await ev(() => !!(BWX.F() && BWSYN.S.F))); i++) await wait(500); await wait(1500) };
const c0 = CALLS.length; await openKL('region');
const regs = await ev(() => [...document.querySelectorAll('#wx-reg [data-wxr]')].map(b => b.dataset.wxr + ':' + b.textContent));
ok(regs.some(x => x === 'karte:Karte, Lage & Modelle') && !regs.some(x => /^(lage|modelle):/.test(x)), 'ein Register «Karte, Lage & Modelle» statt «Karte», «Grosswetterlage» und «Modelle» (' + regs.join(', ') + ')');
const geo = () => ev(() => { const m = BWX.M.map, b = m.bounds(), r = (BWX.routes().find(x => x.s === BWX.M.route) || {}).r, P = r ? r.path : [], s = P[0], e = P[P.length - 1], bb = r ? BWX.rideBB(r, BWX.gridOf(), false, (BWX.mvOv(BWX.tNow(BWX.F())) || {}).pts) : null;
  return { route: BWX.M.route, sel: (document.querySelector('#x-route') || {}).value, b, s, e, bb, inS: !!s && s.lat > b.minLat && s.lat < b.maxLat && s.lon > b.minLon && s.lon < b.maxLon, inE: !!e && e.lat > b.minLat && e.lat < b.maxLat && e.lon > b.minLon && e.lon < b.maxLon,
    w: b.maxLon - b.minLon, h: b.maxLat - b.minLat, bw: bb ? bb.maxLon - bb.minLon : 0, bh: bb ? bb.maxLat - bb.minLat : 0, iso: BWX.overlay(BWX.M.ti).lines.filter(l => l.iso).length, hl: BWX.overlay(BWX.M.ti).marks.filter(k => k.kind === 'hl').length } });
let g = await geo();
ok(g.route === 'region' && g.sel === 'region', 'Region: Fahrt eingeblendet («Fahrt einblenden» = ' + g.sel + ')');
ok(g.inS && g.inE, 'Region: Ausschnitt enthält Start und Landung');
ok(Math.min(g.w / g.bw, g.h / g.bh) <= 1.3 && g.w >= g.bw * 0.95 && g.h >= g.bh * 0.95 && g.h < 0.5, 'Region: Ausschnitt = Fahrtgebiet mit Rand (Korrektur 07:43), an das Kartenformat angepasst (' + g.w.toFixed(2) + '° × ' + g.h.toFixed(2) + '°, Ziel ' + g.bw.toFixed(2) + '° × ' + g.bh.toFixed(2) + '°)');
const rv = await ev(() => { const m = BWX.M.map, b = m.bounds(), L = (m.ov.lines || []).find(l => !l.iso && l.width === 3.2); return !!L && L.pts.filter(q => q.lat > b.minLat && q.lat < b.maxLat && q.lon > b.minLon && q.lon < b.maxLon).length >= L.pts.length * 0.9 });
ok(rv, 'Region: gewählte Fahrt als Linie eingeblendet und im Ausschnitt sichtbar');
/* Verschmolzen mit «Modelle» (Wunsch David 14:49): Bedienleiste in zwei Gruppen, Modellbahnen auf derselben Karte, Marker je Bahn zur gewählten Zeit */
for (let i = 0; i < 40 && !(await ev(() => !!BWX.mvKey())); i++) await wait(500);
const grp = await ev(() => { const g = [...document.querySelectorAll('#x-main details.wxgrp')]; return { n: g.length, t: g.map(d => d.querySelector('summary').textContent.trim()), lay: !!document.querySelector('#x-gwx .wxlay2 [data-xlay="iso"]') && !document.querySelector('#x-gmv .wxlay2'), mv: !!document.querySelector('#x-gmv #x-mv [data-mvt]') && !document.querySelector('#x-gwx [data-mvt]'), open: g.every(d => d.open) } });
ok(grp.n === 2 && /^Wetter-Ebenen/.test(grp.t[0]) && /^Modelle/.test(grp.t[1]) && grp.lay && grp.mv && grp.open, 'Bedienleiste: zwei getrennte Gruppen «Wetter-Ebenen» und «Modelle» (' + grp.t.join(' | ') + '), breit offen');
const mk = () => ev(() => { const ov = BWX.M.map.ov, D = BWMV.trOf(BWX.mvKey()); return { dots: ov.marks.filter(k => k.mvt).map(k => [k.lat, k.lon]), on: D.tr.length + (D.E ? 1 : 0), mvl: ov.lines.filter(l => l.mv && !l.ens).length, iso: ov.lines.filter(l => l.iso).length, t: BWX.tNow(BWX.F()) } });
{ const r0 = await ev(() => { const r = (BWX.routes().find(x => x.s === BWX.M.route) || {}).r; return { a: r.path[0].t, b: r.path[r.path.length - 1].t, t0: BWX.F().t[0] } });
  await ev(h => BWX.setPos(h), (r0.a + (r0.b - r0.a) * 0.3 - r0.t0) / 36e5); await wait(400); const m1 = await mk();
  await ev(h => BWX.setPos(h), (r0.a + (r0.b - r0.a) * 0.7 - r0.t0) / 36e5); await wait(400); const m2 = await mk();
  ok(m1.mvl >= 2 && m1.iso > 0, 'eine Karte: ' + m1.mvl + ' Modellbahnen und ' + m1.iso + ' Isobaren zusammen');
  ok(m1.dots.length === m1.on && m1.on >= 2, 'Zeitschieber: je eingeschaltete Modellbahn ein Marker (' + m1.dots.length + ')');
  ok(m2.dots.length === m1.dots.length && m2.dots.some((d, i) => Math.abs(d[0] - m1.dots[i][0]) + Math.abs(d[1] - m1.dots[i][1]) > 1e-4), 'Marker wandern mit dem Zeitschieber') }
await ev(() => { BWX.M.fitKey = ''; BWX.render() }); await wait(500);
const hint = await ev(() => { const e = document.querySelector('#x-isow'); return e && !e.hidden ? e.textContent : '' });
ok(/grösseren Ausschnitt/.test(hint), 'kleiner Ausschnitt: Hinweis «Isobaren: grösseren Ausschnitt zeigen»');
const b0 = await ev(() => BWX.M.map.bounds()); await ev(() => document.querySelector('[data-xwide="1"]').click()); await wait(500); const b1 = await ev(() => BWX.M.map.bounds());
ok((b1.maxLat - b1.minLat) > (b0.maxLat - b0.minLat) * 2.5, 'Antippen zoomt hinaus (×' + ((b1.maxLat - b1.minLat) / (b0.maxLat - b0.minLat)).toFixed(1) + ')');
g = await geo();
ok(g.iso > 0, 'Isobaren gezeichnet (' + g.iso + ' Linien), auch mit ausgeschalteter Karten-Ebene «Wetter-Ebenen»');
const sy = await ev(() => ({ html: (document.querySelector('[data-wxp="karte"] #a-syn') || {}).textContent || '', maps: document.querySelectorAll('#t-wetter .synmap').length, above: (() => { const a = document.querySelector('#a-syn'), x = document.querySelector('#x-main'); return !!(a && x && a.getBoundingClientRect().bottom <= x.getBoundingClientRect().top + 1) })() }));
ok(/Grosswetterlage/.test(sy.html) && sy.maps === 0 && sy.above, 'Lage-Zeile über der Wetterkarte, keine zweite Karte');
const synC = CALLS.slice(c0).filter(u => /pressure_msl/.test(u) && /latitude=34/.test(u) || /wind_speed_500hPa/.test(u)).length;
ok(synC <= 4, 'Grosswetterlage beim Öffnen geladen: ' + synC + ' Abrufe (wie bisher höchstens 4)');
/* Zeitwahl: Tag-Knopf der Karte → Lage folgt; Ausschnitt bleibt */
const z0 = await ev(() => BWX.M.map.bounds());
await ev(() => { const b = [...document.querySelectorAll('#x-days [data-xt]')][1]; if (b) b.click() }); await wait(800);
const tt = await ev(() => { const Fd = BWX.F(); return { map: Fd.t[BWX.M.ti], syn: BWSYN.S.F.t[BWSYN.S.ti], b: BWX.M.map.bounds(), txt: document.querySelector('#a-synsum').textContent } });
ok(Math.abs(tt.map - tt.syn) <= 3600e3 && tt.txt.includes(await ev(t => BW.fDH ? BW.fDH(t) : '', tt.syn) || ''), 'Lage-Zeile folgt dem Zeitpunkt der Karte');
ok(Math.abs(tt.b.minLat - z0.minLat) < 1e-9 && Math.abs(tt.b.maxLon - z0.maxLon) < 1e-9, 'Tag-Knopf ändert den Ausschnitt nicht');
/* eigenes Zoomen bleibt beim Zeitwechsel */
await ev(() => { const m = BWX.M.map; m.zoomAt(m.W / 2, m.H / 2, 2); m.draw() }); await wait(300); const z1 = await ev(() => BWX.M.map.bounds());
await ev(() => document.querySelector('[data-xstep="1"]').click()); await wait(600); const z2 = await ev(() => BWX.M.map.bounds());
ok(Math.abs(z1.minLat - z2.minLat) < 1e-9 && Math.abs(z1.maxLat - z2.maxLat) < 1e-9, 'eigener Zoom bleibt beim Zeitwechsel');
if (SHOTS) { await ev(() => { BWX.M.fitKey = ''; BWX.render() }); await wait(800); await ev(() => { const e = document.querySelector('#a-syn'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(500); await p.screenshot({ path: '/tmp/kartemodelle-region-1180-dunkel.png' }); await ev(() => { const e = document.querySelector('#x-map'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260) }); await wait(400); await p.screenshot({ path: '/tmp/kartemodelle-region-karte-1180-dunkel.png' }); await p.emulateMedia({ colorScheme: 'light' }); await ev(() => { const e = document.querySelector('#wx-reg'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 66) }); await wait(600); await p.screenshot({ path: '/tmp/kartemodelle-region-1180-hell.png' }); await p.emulateMedia({ colorScheme: 'dark' }); await wait(300); await p.screenshot({ path: '/tmp/grosswetter-region-tablet-dunkel.png' }) }
/* Zeitschritt 15/30/60 min, Tempo, Interpolation (Wunsch David 07:42) */
ok(await ev(() => BWX.M.stepMin === 30 && document.querySelector('#x-stepw').value === '30'), 'Zeitschritt Standard 30 min');
const cS = CALLS.length;
await ev(() => { const s = document.querySelector('#x-stepw'); s.value = '15'; s.dispatchEvent(new Event('change', { bubbles: true })) }); await wait(300);
const t0 = await ev(() => BWX.tNow(BWX.F())); await ev(() => document.querySelector('#x-next').click()); await wait(300); const t1 = await ev(() => BWX.tNow(BWX.F()));
ok(t1 - t0 === 15 * 60000, 'Schritt 15 min: Pfeil springt um ' + (t1 - t0) / 60000 + ' min');
const sl = await ev(() => { const s = document.querySelector('#x-sl'); return { step: +s.step, n: Math.round((+s.max - +s.min) / +s.step) + 1 } });
ok(sl.step === 0.25 && sl.n === 72 * 4 - 3, 'Schieber rastet auf 15 min ein (' + sl.n + ' Stufen)');
const ip = await ev(() => { const Fd = BWX.F(), k = BWX.M.ti, fr = 0.5, I = BWX.frame(Fd, k, fr), n = Fd.nx * Fd.ny, P = Fd.v.pressure_msl, S = Fd.v.wind_speed_10m; let okP = true, okS = true;
  for (let i = 0; i < n; i += 37) { const a = P[k * n + i], b = P[(k + 1) * n + i], v = I.v.pressure_msl[i]; if (!(v >= Math.min(a, b) - 1e-3 && v <= Math.max(a, b) + 1e-3)) okP = false; const sa = S[k * n + i], sb = S[(k + 1) * n + i], sv = I.v.wind_speed_10m[i]; if (!(sv <= Math.max(sa, sb) + 1e-3)) okS = false }
  return { okP, okS, note: /geglättet/.test(document.querySelector('#x-time').textContent) } });
ok(ip.okP && ip.okS, 'zwischen den Stunden: Druck zwischen den Stundenwerten, Wind über u/v (nie stärker als die Stundenwerte)');
ok(ip.note, 'Zwischenzeitpunkt dezent gekennzeichnet («zwischen den Modellstunden geglättet»)');
await ev(() => { const s = document.querySelector('#x-speed'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })) }); await wait(200);
ok(await ev(() => BW.SET.wxStep && BW.SET.wxStep.min === 15 && BW.SET.wxStep.speed === 2 && JSON.parse(localStorage.getItem('bw2wx')).stepMin === 15), 'Schrittweite und Tempo in den Einstellungen gemerkt');
ok(CALLS.length === cS, 'Zeitschritte ohne Zusatzabruf (' + (CALLS.length - cS) + ')');
/* zweites Öffnen: keine neuen Lage-Abrufe */
const c1 = CALLS.length; await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(400); await ev(() => document.querySelector('#wx-reg [data-wxr="karte"]').click()); await wait(1500);
ok(CALLS.slice(c1).filter(u => /pressure_msl/.test(u) && /latitude=34/.test(u)).length === 0, 'erneutes Öffnen: Lage nicht doppelt geladen');
/* Handy hell */
await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: 'light' }); await wait(600); await ev(() => BWX.render()); await wait(600);
ok(await ev(() => document.documentElement.scrollWidth <= innerWidth), 'Handy 390: nichts läuft seitlich über');
{ const hg = await ev(async () => { const m = document.querySelector('#x-main'); m.innerHTML = ''; BWX.render(); await new Promise(r => setTimeout(r, 300)); const g = [...document.querySelectorAll('#x-main details.wxgrp')], c0 = g.map(d => d.open);
    g[1].querySelector('summary').click(); await new Promise(r => setTimeout(r, 200)); return { c0, o1: g[1].open, btn: !!g[1].querySelector('[data-mvt]') && g[1].querySelector('[data-mvt]').getClientRects().length > 0 } });
  ok(hg.c0.every(x => !x) && hg.o1 && hg.btn, 'Handy 390: beide Gruppen eingeklappt, Antippen klappt «Modelle» auf') }
if (SHOTS) { await ev(() => { const e = document.querySelector('#a-syn'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }); await wait(500); await p.screenshot({ path: '/tmp/kartemodelle-region-390-hell.png' }); await ev(() => { const e = document.querySelector('#x-map'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 200) }); await wait(400); await p.screenshot({ path: '/tmp/kartemodelle-region-karte-390-hell.png' }) }
await p.setViewportSize({ width: 1180, height: 820 }); await p.emulateMedia({ colorScheme: 'dark' });
/* Gasballon */
await ev(() => { const b = document.querySelector('#tabs button[data-tab="gas"]'); b.click() }); await wait(800);
await ev(() => { const b = document.querySelector('#t-gas [data-flbar] [data-fl9="4"]'); if (b) b.click(); Object.assign(BW.SET.gas, { when: 'day', dayOff: 1, days: 2 }) }); await wait(300);
await ev(() => document.querySelector('#g-run').click()); for (let i = 0; i < 600 && await stage('gas') !== 'res'; i++) await wait(500); await wait(2500);
await openKL('gas'); await wait(1000);
g = await geo(); console.log('   Gas:', JSON.stringify({ route: g.route, sel: g.sel, cur: await ev(() => BWFL.cur() && BWFL.cur().tab), key: await ev(() => BWX.M.key), F: await ev(() => !!BWX.F()), err: await ev(() => BWX.M.err) }));
ok(g.route === '#g-detail' && g.inS && g.inE, 'Gas: Fahrt eingeblendet, Ausschnitt enthält Start und Landung');
ok(Math.min(g.w / g.bw, g.h / g.bh) <= 1.3 && g.w >= g.bw * 0.95 && g.h >= g.bh * 0.95, 'Gas: Fahrtgebiet mit Rand – Ausschnitt nicht grösser als Fahrtgebiet nach zwei Zoomstufen (' + g.w.toFixed(1) + '° × ' + g.h.toFixed(1) + '°)');
ok(g.iso > 0, 'Gas: Isobaren gezeichnet (' + g.iso + ')');
if (SHOTS) { await ev(() => { const e = document.querySelector('#a-syn'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(600); await p.screenshot({ path: '/tmp/grosswetter-gas-tablet-dunkel.png' }); await p.screenshot({ path: '/tmp/kartemodelle-gas-1180-dunkel.png' }) }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Karte-&-Lage-Tests fehlgeschlagen' : 'alle ' + n + ' Karte-&-Lage-Tests bestanden'); process.exit(bad ? 1 : 0);
