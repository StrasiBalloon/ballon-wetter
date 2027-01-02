/* «Favoriten» und Cockpit-Ablauf im Browser (Auftrag David 16.12.2026): Planung ohne Cockpit/«Fahrt starten»/«Neu planen in der Luft»,
   Reiter Favoriten mit Stufen und Zahl, Leiste «Heute …» auf der Startseite, Cockpit aus «Cockpit starten» mit Startliste und Crew-Link,
   GPS-Attrappe: Stillstand → keine Aufzeichnung; Abheben → «Aufzeichnung läuft»; Landung → «Fahrt beenden?» → «Gefahren»;
   «Neu planen in der Luft» im Cockpit rechnet (Wetter erfunden: test/mock.js); Hinweis nach Hintergrund; Bilder Handy 390 px und Tablet, hell und dunkel.
   Alles mit Attrappen: Server test/track_srv.mjs (echte Functions, KV im Speicher), GPS und Wetter erfunden, Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_meinefahrten.mjs [--hilfe]   Bilder: /tmp/mf-*.png (mit --hilfe auch hilfe/fahrten.jpg, hilfe/cockpit-start.jpg) */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 260 : 290 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const HILFE = process.argv.includes('--hilfe');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
/* GPS-Attrappe: watchPosition merkt sich den Rückruf, der Test schickt Punkte mit eigener Zeit */
const GPS = () => { window.__gps = { cb: null, n: 0 }; const g = { watchPosition(ok) { window.__gps.cb = ok; return ++window.__gps.n }, clearWatch() { window.__gps.cb = null }, getCurrentPosition(ok) { ok({ coords: { latitude: 46.996, longitude: 7.66, altitude: 580, accuracy: 5 }, timestamp: Date.now() }) } };
  try { Object.defineProperty(navigator, 'geolocation', { get: () => g, configurable: true }) } catch (e) {}
  window.__fix = (lat, lon, alt, t, acc) => { if (window.__gps.cb) window.__gps.cb({ coords: { latitude: lat, longitude: lon, altitude: alt, accuracy: acc || 5, altitudeAccuracy: 8 }, timestamp: t }) } };
async function context(o) {
  const ctx = await br.newContext(Object.assign({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true }, o || {}));
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  await ctx.addInitScript(GPS);
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather|maptiler|swisstopo|geo\.admin/.test(u.href), r => r.abort());
  return ctx }
const ctx = await context(), p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.accept());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(4500);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() });
  BW.SET.crew = [{ n: 'Anna Beispiel', tel: '+41 00 000 00 00', mail: 'anna@example.org' }, { n: 'Beni Test', tel: '044 000 00 01', mail: '' }]; BW.saveSet() });

/* ---------- Testfahrten über die echte Schnittstelle: heute (Gas, damit «Neu planen» auch nachts rechnet), in 3 Tagen, abgesagt ---------- */
const ids = await ev(async () => { const now = Date.now(), mid = new Date(new Date().toDateString()).getTime() + 864e5, t0 = Math.min(now + 40 * 60000, mid - 2 * 60000);
  const path = []; for (let i = 0; i <= 24; i++)path.push({ lat: 46.996 + i * 0.01, lon: 7.66 + i * 0.03, t: t0 + i * 15 * 60000, alt: 600 + Math.min(i, 8) * 150 });
  const P = window.BWP, mk = async (o) => (await (await fetch('/api/trips', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'save', watch: true, trip: Object.assign({ set: {}, site: { id: 'hasle', n: 'Hasle', lat: 46.996, lon: 7.66, elev0: 580 }, path: P.enc({ path }) }, o) }) })).json()).id;
  const a = await mk({ kind: 'gas', title: 'Gasfahrt ab Hasle', t0, t1: t0 + 6 * 36e5, sum: { ok: true, lv: 0, dist: 120, dur: 360, maxAlt: 1800, end: { lat: 47.236, lon: 8.38 }, warns: [] } });
  const b = await mk({ kind: 'weit', title: 'Weitfahrt ab Hasle', t0: now + 3 * 864e5, t1: now + 3 * 864e5 + 3 * 36e5, sum: { ok: true, lv: 1, dist: 70, dur: 180, maxAlt: 1500, end: { lat: 47.3, lon: 8.1 }, warns: [] } });
  const c = await mk({ kind: 'alpen', title: 'Alpenüberquerung abgesagt', t0: now + 2 * 864e5, t1: now + 2 * 864e5 + 4 * 36e5, sum: { ok: false, lv: 2, dist: 0, dur: 0, maxAlt: 0, end: null, warns: [] } });
  await fetch('/api/trips', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'cancel', id: c, on: true }) });
  return { a, b, c, t0 } });
ok(ids.a && ids.b && ids.c, 'Testfahrten gespeichert (heute, in 3 Tagen, abgesagt)');

/* ---------- 1 Planung: kein Cockpit, kein «Fahrt starten», kein «Neu planen in der Luft» ---------- */
await p.reload(); await wait(4000);
const plan = await ev(async () => { const F = window.BWF, now = Date.now(), path = []; for (let i = 0; i <= 12; i++)path.push({ lat: 46.996 + i * 0.01, lon: 7.66 + i * 0.02, t: now + 864e5 + i * 15 * 60000, alt: 700 + i * 50 });
  let err = ''; try { const R0 = F.asRoute({ t0: path[0].t, path }, 'Test', 'hot', { n: 'Hasle', lat: 46.996, lon: 7.66 }); await F.routeDetail(R0, '#w-detail') } catch (e) { err = String(e) }
  const d = document.querySelector('#w-detail'); return { err, btn: [...d.querySelectorAll('button')].map(b => b.textContent.trim()), ck: document.querySelectorAll('[data-cockpit]:not(#ck-badge),[data-livestart],#w-replan,#g-replan,#e-replan,[data-rpgo]').length, txt: d.textContent } });
ok(!plan.err && plan.btn.some(b => /PDF/.test(b)) && plan.btn.some(b => /^Teilen$/.test(b)) && !plan.btn.some(b => /Crew/.test(b)) && plan.btn.some(b => /GPX/.test(b)), 'Fahrtdetail: Briefing als PDF, GPX und «Teilen» bleiben, «Link für die Crew» ist entfallen (28.12.2026) (' + plan.btn.filter(b => /PDF|GPX|Crew|beobachten|Teilen/.test(b)).join(', ') + ')' + (plan.err ? ' ' + plan.err : ''));
ok(plan.ck === 0 && !plan.btn.some(b => /Cockpit|Fahrt starten/.test(b)) && !/Neu planen in der Luft/.test(plan.txt), 'Planung ohne «Cockpit», «▶ Fahrt starten» und «Neu planen in der Luft»');

/* ---------- 2 Reiter Favoriten: Stufen und Zahl ---------- */
let mf = null; for (let i = 0; i < 20; i++) { mf = await ev(() => { const b = document.querySelector('#tabs button[data-tab="fahrten"]'), x = b && b.querySelector('.mf-badge'); return { first: document.querySelector('#tabs button').dataset.tab, badge: x && !x.hidden ? x.textContent : '', n: (window.BWMF.MF.trips || []).length } }); if (mf.n >= 3) break; await wait(500) }
ok(mf.first === 'fahrten' && mf.badge === '1', 'Reiter «Favoriten» vorne in der Reiterleiste, Zahl ' + mf.badge + ' (eine Fahrt heute)');
await ev(() => document.querySelector('#tabs button[data-tab="fahrten"]').click()); await wait(800);
const st = await ev(() => { const t = s => (document.querySelector(s) || {}).textContent || ''; return { heute: t('#mf-heute'), beob: t('#mf-beob'), arch: t('#mf-arch'), go: !!document.querySelector('#mf-heute .mf-today [data-mfck]'), order: [...document.querySelectorAll('#mf-main > section, #mf-main > details')].map(x => x.id).join(','),/* nur die Abschnitte des Reiters, nicht die Klappteile der Startplatz-Verwaltung */ archOpen: document.querySelector('#mf-arch').open } });
ok(/Gasfahrt ab Hasle/.test(st.heute) && st.go && /Cockpit starten/.test(st.heute), 'Heute: Fahrt hervorgehoben mit «Cockpit starten»');
ok(/Weitfahrt ab Hasle/.test(st.beob) && /Jetzt neu rechnen/.test(st.beob) && /fahrbar mit Vorbehalt/.test(st.beob), 'Beobachtet: Ampel, Stand und «Jetzt neu rechnen»');
ok(/Alpenüberquerung abgesagt/.test(st.arch) && /Abgesagt/.test(st.arch) && !st.archOpen, 'Abgesagt/Archiv eingeklappt mit der abgesagten Fahrt');
ok(/^mf-heute,mf-fav,mf-beob,mf-gef,mf-arch,shr,mf-nach,mf-konto$/.test(st.order), 'Reihenfolge: Heute (weil heute eine Fahrt ansteht), Startplätze, Beobachtet, Gefahren, Archiv, Geteilte, Nachgerechnete, Konto löschen (' + st.order + ')');
await p.screenshot({ path: '/tmp/mf-fahrten-390.png', fullPage: false });
/* Reiter heisst «Favoriten» (David 31.12.2026); dieser Nutzer hat keine Startplätze – die Übersicht selbst prüft t_regionlayout.mjs */
{ const fv = await ev(() => ({ h1: document.querySelector('#t-fahrten h1').textContent, tab: document.querySelector('#tabs button[data-tab="fahrten"] span').textContent, note: (document.querySelector('#mf-fav') || {}).textContent || '' }));
  ok(fv.h1 === 'Favoriten' && fv.tab === 'Favoriten', 'Reiter und Titel heissen «Favoriten»');
  ok(/Startplätze/.test(fv.note) && /Noch keine Startplätze|Lade Wetter/.test(fv.note), 'ohne Startplätze: Hinweis statt leerer Übersicht') }

/* ---------- 3 Startseite (Schritt «Art»): Leiste «Heute HH:MM Hasle → Cockpit starten» ---------- */
await p.goto(H + '/'); await wait(4500);
const bar = await ev(() => { const b = document.querySelector('#t-region [data-fltoday] .mf-todaybar'); return b ? { txt: b.textContent, btn: !!b.querySelector('[data-mfck]') } : null });
ok(bar && /^Heute \d\d:\d\d Hasle/.test(bar.txt) && bar.btn, 'Startseite: Leiste «' + (bar && bar.txt.slice(0, 60)) + '»');

/* ---------- 4 Cockpit starten: Startliste, Crew-Link ---------- */
await ev(() => { window.__snap = []; if (window.BWSNAP) window.BWSNAP.save = (id, o) => { window.__snap.push([id, o]); return Promise.resolve(true) }; BW.ST.fields.__t = { m: {}, mbRows: { lats: [46.996], lons: [7.66], rows: [[{ run: 'x' }]] } } });
await ev(() => document.querySelector('#t-region [data-fltoday] [data-mfck]').click()); await wait(1200);
ok(await ev(id => window.__snap.length === 1 && window.__snap[0][0] === id && window.__snap[0][1].t0 < window.__snap[0][1].t1, ids.a), 'Cockpit-Start legt die meteoblue-Momentaufnahme ab (BWSNAP.save mit Fahrt und Start/Ende)');
await ev(() => { delete BW.ST.fields.__t });
const pre = await ev(() => { const L = [...document.querySelectorAll('#ck-pre .ck-prel > li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()); const a = [...document.querySelectorAll('#ck-crew a[data-crewsend]')].map(x => ({ k: x.dataset.crewsend, h: x.getAttribute('href') }));
  return { open: !document.querySelector('#cockpit').hidden, L, a, sba: !!document.querySelector('#ck-pre .ck-sba input[disabled]'), rec: document.querySelector('#ck-recst').textContent, arm: BWC.S.arm, trip: BWC.S.trip && BWC.S.trip.id, plan: BWC.S.plan && BWC.S.plan.path.length } });
ok(pre.open && pre.trip === ids.a && pre.plan > 10, 'Cockpit offen mit dem Plan der Fahrt von heute');
ok(pre.L.length === 4 && /Briefing angesehen/.test(pre.L[0]) && /Ballast eingetragen/.test(pre.L[1]) && /Crew-Link senden/.test(pre.L[2]) && /Checklisten \(folgen\)/.test(pre.L[3]) && pre.sba, 'Startliste: Briefing, Ballast (Gas), Crew-Link, «Checklisten (folgen)» als Platzhalter');
ok(pre.arm && /Bereit – Aufzeichnung beginnt beim Abheben/.test(pre.rec), 'vor dem Abheben: «Bereit – Aufzeichnung beginnt beim Abheben» mit Knopf von Hand');
const wa = pre.a.filter(x => x.k === 'wa').map(x => x.h), anna = wa.find(h => h.startsWith('https://wa.me/41000000000?text=')), beni = wa.find(h => h.startsWith('https://wa.me/41440000001?text=')), grp = wa.find(h => h.startsWith('https://wa.me/?text='));
const txt = anna ? decodeURIComponent(anna.split('?text=')[1]) : '';
ok(anna && beni && grp && !/[ «»\n]/.test(anna), 'WhatsApp: je Person wa.me/<Nummer> (+41 … und 0… → 41…), Gruppe wa.me/?text=, Text kodiert');
ok(/^Hallo Anna! Wir starten jetzt: «Gasfahrt ab Hasle» – Start \d\d:\d\d ab Hasle\. Geplante Fahrt: http:\/\/localhost:\d+\/#crew=[A-Za-z0-9_-]+&n=Gasfahrt%20ab%20Hasle$/.test(txt), 'Nachricht mit Anrede, Fahrt, Startzeit, Startplatz und Link (' + txt.slice(0, 90) + '…)');
ok(pre.a.some(x => x.k === 'sms' && /^sms:\+41000000000\?&body=Hallo%20Anna/.test(x.h)) && pre.a.some(x => x.k === 'mail' && /^mailto:anna@example\.org\?subject=/.test(x.h)), 'dazu SMS (sms:+41…?&body=) und Mail (mailto:)');
/* Antippen eines Links hakt «Crew-Link senden» ab (öffnen verhindern) */
await ev(() => { const a = document.querySelector('#ck-crew a[data-crewsend="mail"]'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click() }); await wait(700);
ok(await ev(() => BWC.S.chk.crew === true && document.querySelector('[data-ckchk="crew"]').checked), 'Senden hakt «Crew-Link senden» ab');
await ev(() => { const i = document.querySelector('[data-ckgas]'); i.value = '220'; i.dispatchEvent(new Event('input', { bubbles: true })) }); await wait(300);
ok(await ev(() => BWC.S.chk.gas === true && BW.SET.replan.gas.bal === 220), 'Ballast eingetragen → abgehakt und für «Neu planen» übernommen');
await p.screenshot({ path: '/tmp/mf-cockpit-start-390.png' });
if (HILFE) await p.screenshot({ path: R + 'hilfe/cockpit-start.jpg', type: 'jpeg', quality: 80 });

/* ---------- 5 GPS-Attrappe: Stillstand → keine Aufzeichnung; Abheben → läuft; Landung → «Fahrt beenden?» → Gefahren ---------- */
const T0 = Date.now() - 40 * 60000;
await ev(T0 => { let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }; for (let i = 0; i < 150; i++)window.__fix(46.996 + r() * 0.00004, 7.66 + r() * 0.00004, 580 + r() * 8, T0 + i * 1000, 6) }, T0); await wait(300);
const g1 = await ev(() => ({ rec: !!(BWC.S.rec && BWC.S.rec.on), arm: BWC.S.arm, base: BWC.S.base, txt: document.querySelector('#ck-recst').textContent }));
ok(!g1.rec && g1.arm && g1.base > 570 && g1.base < 590 && /Bereit/.test(g1.txt), 'Stillstand 150 s mit GPS-Rauschen ±4 m: keine Aufzeichnung, Boden ' + Math.round(g1.base) + ' m');
/* Fussgänger mit Korb: 5 km/h, Höhe gleich → bleibt bereit (Gas: Fahrt nur mit 15 m über Boden) */
await ev(T0 => { for (let i = 0; i < 90; i++)window.__fix(46.996 + i * 1.4 / 111320, 7.66, 581, T0 + 150000 + i * 1000, 6) }, T0); await wait(200);
ok(await ev(() => !(BWC.S.rec && BWC.S.rec.on)), 'Gehen am Boden (5 km/h, gleiche Höhe): keine Aufzeichnung');
/* Abheben: 1.5 m/s steigen, Wind 4 m/s */
const tUp = T0 + 240000;
await ev(([T0, tUp]) => { let la = 46.9971, lo = 7.66; for (let i = 0; i < 60; i++) { la += 2 / 111320; lo += 3.4 / 76000; window.__fix(la, lo, 581 + i * 1.5, tUp + i * 1000, 6) } }, [T0, tUp]); await wait(400);
const g2 = await ev(() => ({ rec: !!(BWC.S.rec && BWC.S.rec.on), t0: BWC.S.rec && BWC.S.rec.t0, auto: BWC.S.rec && BWC.S.rec.auto, n: BWC.S.rec && BWC.S.rec.pts.length, txt: document.querySelector('#ck-recst').textContent, cls: document.querySelector('#ck-recst .ck-rec').className }));
ok(g2.rec && /● Aufzeichnung läuft/.test(g2.txt) && /\bon\b/.test(g2.cls) && /\d:\d\d:\d\d/.test(g2.txt), 'Abheben erkannt (' + g2.auto + '): gross «● Aufzeichnung läuft» mit Zeit');
ok(g2.t0 >= tUp - 30000 && g2.t0 <= tUp + 5000 && g2.n >= 5, 'Aufzeichnung ab dem letzten Punkt am Boden (' + Math.round((g2.t0 - tUp) / 1000) + ' s vor dem Steigen), ' + g2.n + ' Punkte aus dem Puffer');
await p.screenshot({ path: '/tmp/mf-cockpit-rec-390.png' });
/* Fahrt 15 min, dann sinken und landen, 6 min still */
const tC = tUp + 60000;
await ev(([tC]) => { let la = 46.9971 + 120 / 111320, lo = 7.66 + 204 / 76000, a = 671; for (let i = 0; i < 900; i += 3) { la += 6 / 111320; lo += 10 / 76000; a += i < 600 ? 0 : -1.2 * 3; a = Math.max(a, 600); window.__fix(la, lo, a, tC + i * 1000, 6) }
  const s0 = tC + 900000; for (let i = 0; i < 360; i += 2)window.__fix(la + (i % 4 ? 0.00001 : 0), lo, 600 + (i % 6) / 3, s0 + i * 1000, 6) }, [tC]); await wait(500);
const g3 = await ev(() => ({ ask: BWC.S.land.ask, vis: !document.querySelector('#ck-land').hidden, txt: document.querySelector('#ck-land').textContent }));
ok(g3.ask && g3.vis && /Fahrt beenden\?/.test(g3.txt), 'Landung erkannt (still über 5 min, Gas): Frage «Fahrt beenden?»');
await p.screenshot({ path: '/tmp/mf-cockpit-land-390.png' });

/* ---------- 6 Neu planen in der Luft im Cockpit (Gas: Ballast) ---------- */
await ev(() => { const d = document.querySelector('#ck-rpd'); d.open = true; d.dispatchEvent(new Event('toggle')) }); await wait(300);
const rp0 = await ev(() => ({ pos: document.querySelector('#ck-rp-pos').value, alt: document.querySelector('#ck-rp-alt').value, bal: document.querySelector('#ck-rp-bal').value }));
ok(/^47\.0\d+, 7\.\d+$/.test(rp0.pos) && Math.abs(+rp0.alt - 601) < 3 && rp0.bal === '220', 'Neu planen: Position und Höhe vom GPS vorbelegt (' + rp0.pos + ', ' + rp0.alt + ' m), Ballast aus der Startliste');
await ev(() => { document.querySelector('#ck-rp-alt').value = '1500'; document.querySelector('#ck-rp-alt').dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#ck-rp-h').value = '24' });
/* Restzeit 24 h statt 12 h: Die Neuplanung braucht eine Landung frühestens 3 h nach dem Start und vor der bürgerlichen Abenddämmerung. Mit 12 h gab es
   nach etwa 13 UTC (Dezember) keine solche Landung mehr – der Test hing von der Uhrzeit des Laufs ab (alte und neue Gas-Rechnung gleich). 24 h enthalten immer einen Tag. */
await ev(() => document.querySelector('[data-ck="replan"]').click());
let rp = null; for (let i = 0; i < 120; i++) { rp = await ev(() => ({ busy: BWC.S.rp.busy, msg: BWC.S.rp.msg, n: BWC.S.rp.res ? BWC.S.rp.res.path.length : 0, alt: document.querySelector('#ck-rp-alt').value })); if (!rp.busy && rp.msg) break; await wait(500) }
ok(rp.n > 5 && /^Neu geplant ab \d\d:\d\d · \d+ km/.test(rp.msg) && rp.alt === '1500', 'Neu planen in der Luft rechnet im Cockpit (' + rp.msg.slice(0, 70) + '), Höhe von Hand geändert bleibt');
await p.screenshot({ path: '/tmp/mf-cockpit-replan-390.png' });

/* ---------- 7 Hintergrund: Hinweis beim Zurückkommen ---------- */
await ev(() => { let v = 'hidden'; Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); BWC.S.hidAt = Date.now() - 4 * 60000; v = 'visible'; document.dispatchEvent(new Event('visibilitychange')) }); await wait(1200);
const gap = await ev(() => ({ vis: !document.querySelector('#ck-gap').hidden, txt: document.querySelector('#ck-gap').textContent, wake: BWC.S.wakeTxt }));
ok(gap.vis && /4 min im Hintergrund/.test(gap.txt) && /Lücke/.test(gap.txt), 'nach 4 min im Hintergrund: sichtbarer Hinweis auf die Lücke');
ok(!!gap.wake, 'Bildschirm wach halten versucht («' + gap.wake + '»)');

/* ---------- 8 Fahrt beenden → «Gefahren» (Server: flown) ---------- */
await ev(() => document.querySelector('[data-ck="endyes"]').click()); await wait(1500);
const fin = await ev(async () => { const j = await (await fetch('/api/trips', { cache: 'no-store' })).json(), t = j.trips.find(x => x.title === 'Gasfahrt ab Hasle'); return { flown: t && t.flown, tr: BWC.tracks()[0], arm: BWC.S.arm, rec: !!(BWC.S.rec && BWC.S.rec.on), msg: BWC.S.msg } });
ok(!fin.rec && !fin.arm && fin.tr && fin.tr.trip === ids.a && fin.tr.dist > 1 && /Gefahren/.test(fin.msg), 'Fahrt beendet: Spur gespeichert (' + (fin.tr && fin.tr.dist) + ' km), Meldung «… unter Gefahren»');
ok(fin.flown && fin.flown.dist > 1 && fin.flown.dev != null && fin.flown.end, 'Server: Kurzwerte der gefahrenen Fahrt (Strecke, Landung, Abstand zum Plan ' + (fin.flown && fin.flown.dev) + ' km), keine Spur');
await ev(() => BWC.close()); await ev(() => document.querySelector('#tabs button[data-tab="fahrten"]').click()); await wait(1500);
const g = await ev(() => ({ gef: (document.querySelector('#mf-gef') || {}).textContent || '', heute: (document.querySelector('#mf-heute') || {}).textContent || '', badge: (document.querySelector('#tabs button[data-tab="fahrten"] .mf-badge') || {}).hidden }));
ok(/Gasfahrt ab Hasle/.test(g.gef) && /Landung [\d.]+ km vom geplanten Landeort/.test(g.gef) && /Nachrechnen/.test(g.gef) && !/Gasfahrt ab Hasle/.test(g.heute) && g.badge, 'Favoriten: Fahrt unter «Gefahren» mit Vergleich und «Nachrechnen», nicht mehr unter Heute, Zahl weg');
await ev(() => document.querySelector('#mf-gef [data-mfmap]').click()); await wait(800);
ok(await ev(() => !document.querySelector('#mf-gef .mf-map').hidden && !!document.querySelector('#mf-gef .mf-map canvas')), 'Gefahren: Spur und Plan auf der Karte');

/* ---------- 9 Cockpit ohne Plan → Spontanfahrt unter Heute ---------- */
await ev(() => document.querySelector('#mf-main [data-mfck=""]').click()); await wait(800);
const sp = await ev(() => ({ trip: BWC.S.trip, plan: BWC.S.plan, arm: BWC.S.arm, L: document.querySelectorAll('#ck-pre .ck-prel > li').length }));
ok(!sp.trip && !sp.plan && sp.arm && sp.L === 4, '«Cockpit ohne Plan»: bereit, ohne Plan, gleiche Startliste');
await ev(() => BWC.close()); await wait(600); await ev(() => window.BWMF.render());
ok(await ev(() => /Spontanfahrt \(ohne Plan\)/.test(document.querySelector('#mf-heute').textContent)), 'Spontanfahrt erscheint direkt unter «Heute»');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));

/* ---------- 10 Bilder: Handy 390 px und Tablet, hell und dunkel ---------- */
for (const [w, h, cs] of [[390, 844, 'light'], [390, 844, 'dark'], [820, 1180, 'light'], [820, 1180, 'dark']]) {
  await p.setViewportSize({ width: w, height: h }); await p.emulateMedia({ colorScheme: cs }); await ev(() => { window.BWMF.render(); window.scrollTo(0, 0) }); await wait(700);
  const ovf = await ev(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(ovf <= 1, 'Favoriten ' + w + ' px ' + cs + ': nichts ragt seitlich hinaus (' + ovf + ' px)');
  await p.screenshot({ path: '/tmp/mf-fahrten-' + w + '-' + cs + '.png' });
  if (HILFE && w === 390 && cs === 'light') await p.screenshot({ path: R + 'hilfe/fahrten.jpg', type: 'jpeg', quality: 80 });
  await ev(() => BWC.start({})); await wait(700);
  const o2 = await ev(() => { const c = document.querySelector('#cockpit'); return c.scrollWidth - c.clientWidth });
  ok(o2 <= 1, 'Cockpit-Startliste ' + w + ' px ' + cs + ': passt in die Breite (' + o2 + ' px)');
  await p.screenshot({ path: '/tmp/mf-cockpit-' + w + '-' + cs + '.png' }); await ev(() => BWC.close()); await wait(300) }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «Favoriten» fehlgeschlagen' : 'alle ' + n + ' Tests «Favoriten» bestanden'); process.exit(bad ? 1 : 0);
