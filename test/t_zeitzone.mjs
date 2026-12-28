/* Zeiten in der Ortszeit des Startorts, im Profil wahlweise UTC (Wunsch David 14.12.2026).
   Teil 1 (Node, core.js): Zone aus Koordinaten (Portugal, Finnland, USA), Gasfahrt über eine Zonengrenze bleibt in der Zone des Startorts,
   Wechsel Sommer-/Winterzeit während der Fahrt, UTC mit «Z», Eingabe der Startzeit → gleiche ms (Ortszeit und UTC).
   Teil 2 (Browser, Gerät Europe/Zurich): Region mit Startplatz in Portugal zeigt Lissaboner Zeit und «Zeiten: Ortszeit …, WEZ»,
   Startzeit-Eingabe (startFix) in Ortszeit und in UTC ergibt dieselbe Startzeit, Profil «Zeiten anzeigen in: UTC» wirkt sofort in der offenen App.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_zeitzone.mjs [--shots] [--dark] [--nobrowser]   Bilder: /tmp/zeit-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B;
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), DARK = ARG.includes('--dark');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };

/* ---------- Teil 1: core.js ---------- */
const LIS = { lat: 38.72, lon: -9.14 }, HEL = { lat: 60.17, lon: 24.94 }, DEN = { lat: 39.74, lon: -104.99 }, ZRH = { lat: 46.96, lon: 7.47 };
ok(B.zoneAt(LIS) === 'Europe/Lisbon' && B.zoneAt(HEL) === 'Europe/Helsinki' && B.zoneAt(DEN) === 'America/Denver', 'Zone aus Koordinaten (ohne Abruf): Lissabon, Helsinki, Denver');
B.zoneLearn(38.7, -9.1, 'Europe/Lisbon'); ok(B.zoneAt({ lat: 38.9, lon: -9.0 }) === 'Europe/Lisbon', 'Zone von Open-Meteo gelernt (nächster Ort)');
const t = Date.UTC(2026, 11, 15, 8, 0);
ok(B.zhm(t, 'Europe/Lisbon') === '08:00' && B.zhm(t, 'Europe/Helsinki') === '10:00' && B.zhm(t, 'America/Denver') === '01:00' && B.zhm(t, 'Europe/Zurich') === '09:00', 'Ortszeit je Startort: Lissabon 08:00, Helsinki 10:00, Denver 01:00, Zürich 09:00');
/* Gasfahrt Augsburg → Finnland: alle Zeiten in der Zone des Startorts */
{ const r = { site: { n: 'Augsburg', lat: 48.37, lon: 10.9 }, t0: t, path: [{ lat: 48.37, lon: 10.9, t }, { lat: 60.2, lon: 24.9, t: t + 30 * 36e5 }] };
  const z = B.zoneOf(r); ok(z === 'Europe/Zurich' || z === 'Europe/Berlin', 'Gasfahrt über die Zonengrenze: Zone des Startorts (' + z + ')');
  ok(B.zrun(z, () => B.zhm(r.path[1].t)) === '15:00', 'Landung in Finnland in Startort-Zeit (15:00, nicht 16:00)') }
/* Sommerzeit-Beginn 28.03.2027 während einer Nachtfahrt ab Zürich (01:00 UTC = 02:00 MEZ → 03:00 MESZ) */
{ const a = Date.UTC(2027, 2, 28, 0, 30), b = Date.UTC(2027, 2, 28, 1, 30);
  ok(B.zhm(a, 'Europe/Zurich') === '01:30' && B.zhm(b, 'Europe/Zurich') === '03:30', 'Sommerzeit-Beginn während der Fahrt: 01:30 → 03:30 (eine Stunde Fahrt)');
  ok(B.zabbr(a, 'Europe/Zurich') !== B.zabbr(b, 'Europe/Zurich'), 'Zonenname wechselt (' + B.zabbr(a, 'Europe/Zurich') + ' → ' + B.zabbr(b, 'Europe/Zurich') + ')');
  const c = Date.UTC(2027, 9, 31, 0, 30), d = Date.UTC(2027, 9, 31, 1, 30);
  ok(B.zhm(c, 'Europe/Zurich') === '02:30' && B.zhm(d, 'Europe/Zurich') === '02:30', 'Winterzeit-Beginn während der Fahrt: 02:30 zweimal') }
/* Eingabe: Wandzeit am Startort → ms; Sommerzeit-Lücke → Zeit danach */
ok(B.zinput('2026-12-15', '10:00', 'Europe/Helsinki') === t && B.zinput('2026-12-15', '08:00', 'Europe/Lisbon') === t && B.zinput('2026-12-15', '01:00', 'America/Denver') === t, 'Eingabe der Startzeit in Ortszeit → gleiche ms (Helsinki 10:00 = Lissabon 08:00 = Denver 01:00)');
ok(B.zinput('2027-03-28', '02:30', 'Europe/Zurich') === Date.UTC(2027, 2, 28, 1, 30), 'Eingabe in der Sommerzeit-Lücke (02:30) → 03:30 MESZ');
ok(B.zwall('2026-12-15T10:00', 'Europe/Helsinki') === t, 'Wetterdaten-Ortszeit (Sonnenaufgang) → ms');
/* UTC */
B.Z.utc = true;
ok(B.zhm(t, 'Europe/Helsinki') === '08:00 Z' && B.zhm(t, 'America/Denver') === '08:00 Z', 'UTC: alle Zeiten in UTC mit «Z»');
ok(B.zinput('2026-12-15', '08:00', 'Europe/Helsinki') === t, 'UTC: Eingabe 08:00 gilt als UTC → gleiche Startzeit wie 10:00 Ortszeit Helsinki');
ok(B.zoneTxt('Helsinki', 'Europe/Helsinki', t) === 'Zeiten: UTC', 'UTC: Hinweis «Zeiten: UTC»');
ok(B.zcalc('Europe/Helsinki') === 'Europe/Helsinki' && B.zwall('2026-12-15T10:00', 'Europe/Helsinki') === t, 'UTC ändert keine Rechnung (Gruppierung/Wetterdaten bleiben in Ortszeit)');
B.Z.utc = false;
ok(/^Zeiten: Ortszeit Lissabon, (WEZ|GMT|UTC)/.test(B.zoneTxt('Lissabon', 'Europe/Lisbon', t)) || B.zoneTxt('Lissabon', 'Europe/Lisbon', t) === '', 'Hinweis «Zeiten: Ortszeit Lissabon, WEZ» (' + B.zoneTxt('Lissabon', 'Europe/Lisbon', t) + ')');

/* ---------- Teil 2: Browser, Gerät in Zürich ---------- */
if (!ARG.includes('--nobrowser')) {
  const { chromium } = require('playwright'), mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : 28, dir: 300 }), { elev: () => 300 });
  const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
  const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT;
  const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
  await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e.message || e))); p.on('dialog', d => d.dismiss());
  const ev = (f, a) => p.evaluate(f, a), shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/zeit-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
  await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(6000);
  await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
  await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nCampo Lisboa;38.80;-9.20;120;;1;0\n') }); await p.waitForTimeout(1200);
  await p.goto(H + '/#region'); await p.waitForTimeout(7000);
  const reg = await ev(() => { const S = BW.S1(BW.Q.site), e = B.evalWin(S, BW.Q.day || 0, BW.Q.win, BW.SET.th), lis = String(B.zparts(e.start, 'Europe/Lisbon').h).padStart(2, '0');
    const head = document.querySelector('#r-head').innerText, note = [...document.querySelectorAll('#t-region .tzn')].map(x => x.textContent).join(' | ');
    return { site: S.n, tz: B.zoneAt(S), lis, head, note, win: (document.querySelector('#r-wins button.win.sel b') || {}).textContent || '' } });
  ok(reg.tz === 'Europe/Lisbon', 'Region: Startplatz in Portugal → Europe/Lisbon (' + reg.site + ')');
  ok(reg.win.includes(reg.lis + '–'), 'Region: Fenster in Lissaboner Zeit (' + reg.win + ', Beginn ' + reg.lis + ' h)');
  ok(/Zeiten: Ortszeit Campo Lisboa, (WEZ|GMT|UTC)/.test(reg.note), 'Region: einmal «Zeiten: Ortszeit Campo Lisboa, WEZ» (' + reg.note + ')');
  await shot('region-portugal');
  /* Startzeit-Eingabe: Helsinki 10:00 Ortszeit = 08:00 UTC → gleiche Startzeit für die Rechnung */
  const fx = await ev(() => { const P = { when: 'day', dayOff: 1, tStart: '10:00' }, now = new Date().setUTCHours(12, 0, 0, 0) /* fester Mittag: kurz vor Mitternacht UTC liegt «morgen» in Helsinki schon einen Tag weiter als in UTC – der Vergleich war dann uhrzeitabhängig rot (28.12.2026, 23:45) */, a = BW.startFix(P, 1, now, 'Europe/Helsinki');
    B.Z.utc = true; const b = BW.startFix({ when: 'day', dayOff: 1, tStart: new Intl.DateTimeFormat('de-CH', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(a) }, 1, now, 'Europe/Helsinki'); B.Z.utc = false;
    return { a, b, h: new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(a) } });
  ok(fx.a === fx.b && fx.h === '10:00', 'Startzeit 10:00 Ortszeit Helsinki und dieselbe Zeit in UTC eingegeben → gleiche Startzeit für die Rechnung (Gerät in Zürich)');
  /* Profil «Zeiten anzeigen in: UTC» in einem zweiten Fenster → offene App stellt sofort um */
  const p2 = await ctx.newPage(); await p2.goto(H + '/profil.html'); await p2.waitForTimeout(1500);
  await p2.selectOption('#p-zeit', 'utc'); await p2.waitForTimeout(800);
  ok(await p2.evaluate(() => JSON.parse(localStorage.getItem('bw2set')).zeit === 'utc'), 'Profil: «Zeiten anzeigen in: UTC» in den Kontoeinstellungen gespeichert');
  await p.waitForTimeout(800);
  const u = await ev(() => ({ utc: B.Z.utc, note: [...document.querySelectorAll('#t-region .tzn')].map(x => x.textContent).join(' | '), win: (document.querySelector('#r-wins button.win.sel b') || {}).textContent || '', hm: BW.fHM(Date.UTC(2026, 11, 15, 8, 0)) }));
  ok(u.utc && u.hm === '08:00 Z' && /Zeiten: UTC/.test(u.note), 'UTC wirkt sofort in der offenen App (' + u.hm + ', ' + u.note + ')');
  await shot('region-utc');
  await p2.selectOption('#p-zeit', 'ort'); await p.waitForTimeout(800);
  ok(await ev(() => !B.Z.utc && !/ Z$/.test(BW.fHM(Date.now()))), 'zurück auf Ortszeit des Startorts');
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await br.close(); srv.kill();
}
console.log(bad ? bad + ' von ' + n + ' Zeitzonen-Tests fehlgeschlagen' : 'alle ' + n + ' Zeitzonen-Tests bestanden'); process.exit(bad ? 1 : 0);
