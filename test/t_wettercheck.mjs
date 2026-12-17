/* Reiter Wetter geführt: «Zu prüfen» (Wunsch David 15.12.2026 14:21). Je kritischem Punkt der gewählten Fahrt: «ansehen» öffnet das Register und hebt es hervor,
   erst danach abhaken; gelbe Fahrt: alle abgehakt → Reiter grün «Wetter geprüft»; rote Fahrt: abhaken → bleibt rot mit «No-Go-Grund bleibt»; Ampel in Trajektorie
   und Entscheidung unverändert (Entscheidung zeigt «geprüft: n/n»); neue Rechnung → Haken zurückgesetzt und gesagt; 390 und 1920 px, hell und dunkel.
   Wetter erfunden (test/mock.js). Fehlt im erfundenen Wetter eine gelbe Fahrt, setzt der Test einen gelben Sicherheitspunkt als Attrappe ins Fahrtdetail.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_wettercheck.mjs [--shots]   Bilder: /tmp/wetter-check-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TABS = (opt('tabs') || 'alpen,weit,eco,gas').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1920, height: 1000 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/overpass/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(ovp(u)) }); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/.test(u.href), r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await wait(900) };
const step = (t, k) => ev(([t, k]) => { const b = document.querySelector('#t-' + t + ' [data-flbar] [data-fl9="' + k + '"]'); if (b) b.click(); else window.BWFL.go9(t, k); return true }, [t, k]);

/* ---------- Einrichtung: Startplätze, Region, dann die Fahrreiter rechnen ---------- */
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); await wait(1500);
const RUN = { alpen: '#a-run', weit: '#w-run', eco: '#e-run', gas: '#g-run' };
const READY = {};
for (const t of TABS) {
  if (t === 'region') {
    await tab('region');
    for (let i = 0; i < 60 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' && !!document.querySelector('#r-sites') })); i++) await wait(500);
  } else {
    await tab(t); await step(t, 4); await wait(400);
    await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle', 'thun']; S.A.step = 60 } if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'eco') { d(S.eco); S.eco.step = 60 } if (t === 'gas') d(S.gas) }, t);
    await ev(b => { const x = document.querySelector(b); if (x) x.click() }, RUN[t]);
    for (let i = 0; i < 600 && await stage(t) !== 'res'; i++) await wait(500);
  }
  await wait(2500);
  READY[t] = await stage(t) === 'res';
  ok(READY[t], t + ': gerechnet, Schritt 6 Trajektorie');
}

const info = () => ev(() => { const c = BWFL.cur(), b = document.querySelector('#tabs button[data-tab="wetter"]'); return { tab: c && c.tab, lv: c && c.lv, cls: b.className, lab: b.textContent.trim(), chk: BWFL.chk(), txt: (document.querySelector('#wx-chk') || {}).textContent || '' } });
const sys = t => ev(t => JSON.stringify({ lv: BWFL.FL[t].info.lv, why: BWFL.FL[t].info.why }), t);
const SEL = { alpen: '#a-detail', weit: '#w-detail', eco: '#e-detail2', gas: '#g-detail' };
/* gelbe und rote Fahrt aus dem erfundenen Wetter wählen */
const LV = {}; for (const t of TABS) if (READY[t]) LV[t] = await ev(t => BWFL.FL[t].info && BWFL.FL[t].info.lv, t);
let Y = Object.keys(LV).find(t => LV[t] === 1), Rd = Object.keys(LV).find(t => LV[t] === 2), fakeY = false;
console.log('    Ampeln:', JSON.stringify(LV));
const toWx = async t => { await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(900); await step(t, 6); await wait(1200) };
const seeAll = async (checkFirst) => { const I = await info(); for (const x of I.chk.items) {
    if (checkFirst) { await ev(id => { const c = document.querySelector('[data-wxok="' + id + '"]'); if (c) c.click() }, x.id); await wait(200) }
    await ev(id => document.querySelector('[data-wxsee="' + id + '"]').click(), x.id);
    /* Das Register rechnet beim ersten Öffnen nach (Modellvergleich) und zeichnet sich neu – die Hervorhebung muss danach auf dem gesuchten Teil liegen.
       Früher fest nach 200 ms abgelesen: je nach Last fiel das genau in das Neuzeichnen (zeitabhängig rot). Jetzt bis 3 s auf den richtigen Teil warten. */
    const look = () => ev(r => { const f = document.querySelector('#wx-body .wxflash, #wx-body.wxflash'); return { reg: BWFL.reg(), fl: !!f, btn: !!document.querySelector('#wx-reg [data-wxr="' + r + '"]'), wxp: f && f.dataset ? f.dataset.wxp || '' : '' } }, x.reg);
    let r = null; for (let i = 0; i < 30; i++) { await wait(100); r = await look(); if (r.fl && (!x.el || r.wxp === x.el)) break }
    ok(r.reg === x.reg && r.fl && r.btn && x.reg !== 'modelle' && (!x.el || r.wxp === x.el), '«ansehen» öffnet das Register «' + x.reg + '»' + (x.el ? ' (Teil «' + x.el + '»)' : '') + ' und hebt es hervor (' + x.txt.slice(0, 40) + ')' + (r.fl && (!x.el || r.wxp === x.el) ? '' : ' – ' + JSON.stringify(r)));
    await wait(300); await ev(id => document.querySelector('[data-wxok="' + id + '"]').click(), x.id); await wait(250) } };
for (const [w, h, dark] of (opt('nur1920') ? [[1920, 1000, false]] : [[1920, 1000, false], [390, 844, true]])) {
  await p.setViewportSize({ width: w, height: h }); await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); await wait(300); const sc = w + ' ' + (dark ? 'dunkel' : 'hell');
  /* gelbe Fahrt */
  await toWx(Y);
  if (fakeY || !(await info()).chk.items.some(x => x.lv === 1)) { fakeY = true; await ev(sel => { const b = [...document.querySelectorAll(sel + ' .box')].find(x => /^\s*Sicherheit/.test(x.textContent)); if (b) { const ul = b.querySelector('ul') || b.appendChild(document.createElement('ul')); ul.insertAdjacentHTML('beforeend', '<li data-lv="1">Nebelgefahr am Start (Attrappe)</li>') } BWFL.renderWx() }, SEL[Y]); await wait(300) }
  /* Modell-Punkt (Attrappe): führt seit der Verschmelzung (14:49) ins Register «Karte, Lage & Modelle», hervorgehoben wird der Modellteil unter der Karte */
  await ev(sel => { const b = [...document.querySelectorAll(sel + ' .box')].find(x => /^\s*Sicherheit/.test(x.textContent)); if (b && !/Modelle uneinig/.test(b.textContent)) { const ul = b.querySelector('ul') || b.appendChild(document.createElement('ul')); ul.insertAdjacentHTML('beforeend', '<li data-lv="1">Modelle uneinig: grosse Streuung (Attrappe)</li>') } BWFL.renderWx() }, SEL[Y]); await wait(300);
  { const it = (await info()).chk.items.find(x => /Modelle uneinig/.test(x.txt)); ok(!!it && it.reg === 'karte' && it.el === 'modelle', sc + ': Modell-Punkt zeigt auf «Karte, Lage & Modelle» (' + (it ? it.reg + '/' + it.el : 'fehlt') + ')') }
  const s0 = await sys(Y); let I = await info();
  ok(/wxl1/.test(I.cls) && I.chk.n >= 1 && !I.chk.red && /0 von \d+ geprüft/.test(I.txt), sc + ' · ' + Y + ' (gelb): Reiter gelb, Liste «Zu prüfen» mit ' + I.chk.n + ' Punkten: ' + I.chk.items.map(x => x.txt.slice(0, 30)).join(' | '));
  await ev(() => { const c = document.querySelector('[data-wxok]'); c.disabled = false; c.click() }); await wait(300); I = await info();
  ok(I.chk.ok === 0, sc + ': Abhaken vor dem Ansehen geht nicht (auch wenn das Feld erzwungen wird)');
  /* Meldung David 16.12. 15:20 «Abgehakt geht nicht» (Handy): Das Häkchen ist nie gesperrt. Der Tipp oben (vor dem Ansehen) hat nicht abgehakt,
     sondern das Register geöffnet und den Punkt als gesehen markiert; der nächste Tipp hakt ab. */
  { const id0 = await ev(() => document.querySelector('[data-wxok]').dataset.wxok);
    const a1 = await ev(id => { const c = document.querySelector('[data-wxok="' + id + '"]'); return { dis: c.disabled, need: !!c.dataset.wxneed, seen: /gesehen ✓/.test(c.closest('li').textContent) } }, id0);
    await ev(id => document.querySelector('[data-wxok="' + id + '"]').click(), id0); await wait(300); const ok2 = (await info()).chk.ok;
    ok(!a1.dis && !a1.need && a1.seen && ok2 >= 1, sc + ': Häkchen nie gesperrt – erster Tipp zeigt den Punkt («gesehen ✓»), zweiter Tipp hakt ab (' + JSON.stringify(a1) + ', ok ' + ok2 + ')');
    const a2 = await ev(id => { const li = document.querySelector('[data-wxchk="' + id + '"]'); return { box: !!li.querySelector('input[type=checkbox]'), done: !!li.querySelector('[data-wxundo]'), see: !!li.querySelector('.wxca [data-wxsee]'), txtSee: !!li.querySelector('button.wxct[data-wxsee]') } }, id0);
    ok(!a2.box && a2.done && !a2.see && a2.txtSee, sc + ': abgehakt → kein Kästchen mehr, nur «✓ abgehakt»; kein eigener «ansehen»-Link, der Punkt selbst öffnet die Stelle (' + JSON.stringify(a2) + ')');
    await ev(id => document.querySelector('[data-wxundo="' + id + '"]').click(), id0); await wait(250);
    ok((await info()).chk.ok === ok2 - 1 && await ev(id => !!document.querySelector('[data-wxok="' + id + '"]'), id0), sc + ': «✓ abgehakt» antippen nimmt den Haken zurück, das Kästchen ist wieder da') }
  await toWx(Y); await seeAll(false); I = await info();
  ok(I.chk.done && /wxl0/.test(I.cls) && /wxok/.test(I.cls) && /Wetter geprüft/.test(I.lab) && new RegExp(I.chk.n + ' von ' + I.chk.n + ' geprüft').test(I.txt) && /✓ abgehakt/.test(I.txt) && !/gesehen ✓/.test(I.txt), sc + ': alle angesehen und abgehakt → Reiter grün «' + I.lab + '»');
  if (SHOTS) { await ev(() => window.scrollTo(0, 0)); await wait(300); await p.screenshot({ path: '/tmp/wetter-check-gelb-' + w + (dark ? '-dunkel' : '-hell') + '.png' }) }
  ok(await sys(Y) === s0, sc + ': Systemempfehlung der Trajektorie unverändert (' + s0 + ')');
  await step(Y, 8); await wait(800);
  const d = await ev(t => { const s = document.querySelector('#t-' + t + ' .fldec'); return s ? { hero: s.querySelector('.hero').className, row: [...s.querySelectorAll('tr')].find(r => /Wetter/.test(r.textContent)).textContent } : null }, Y);
  ok(d && /geprüft: \d+\/\d+/.test(d.row) && /l[12]/.test(d.hero), sc + ': Entscheidung: Ampel des Systems bleibt (' + d.hero.replace('hero ', '') + '), Zeile Wetter «' + d.row.slice(0, 80) + '»');
  /* neue Rechnung → Haken zurück */
  if (w === 1920) { await step(Y, 4); await wait(400); await ev(b => document.querySelector(b).click(), RUN[Y]); for (let i = 0; i < 600 && await stage(Y) !== 'res'; i++) await wait(500); await wait(2500);
    await step(Y, 6); await wait(1200);
    if (fakeY) { await ev(sel => { const b = [...document.querySelectorAll(sel + ' .box')].find(x => /^\s*Sicherheit/.test(x.textContent)); if (b) { const ul = b.querySelector('ul') || b.appendChild(document.createElement('ul')); ul.insertAdjacentHTML('beforeend', '<li data-lv="1">Nebelgefahr am Start (Attrappe)</li>') } BWFL.renderWx() }, SEL[Y]); await wait(300) }
    I = await info();     ok(I.chk.ok === 0 && /Haken zurückgesetzt: neue Rechnung/.test(I.txt) && /wxl1/.test(I.cls), sc + ': neue Rechnung → Haken zurückgesetzt und gesagt («' + (I.txt.match(/Haken zurückgesetzt[^.]*\./) || [''])[0] + '»)') }
  /* rote Fahrt */
  if (Rd) { await toWx(Rd); const r0 = await sys(Rd); await seeAll(false); I = await info();
    ok(I.chk.red && /wxl2/.test(I.cls) && !/wxok/.test(I.cls) && /No-Go-Grund bleibt – Entscheidung liegt beim Piloten/.test(I.txt) && I.chk.ok === I.chk.n, sc + ' · ' + Rd + ' (rot): alle abgehakt → Reiter bleibt rot, «No-Go-Grund bleibt»');
    ok(await sys(Rd) === r0, sc + ': rote Fahrt: Systemempfehlung unverändert');
    if (SHOTS) { await ev(() => window.scrollTo(0, 0)); await wait(300); await p.screenshot({ path: '/tmp/wetter-check-rot-' + w + (dark ? '-dunkel' : '-hell') + '.png' }) } }
  else ok(false, 'keine rote Fahrt im erfundenen Wetter');
  /* Überlauf in der Liste */
  const ov = await ev(() => { const c = document.querySelector('#wx-chk .wxchk'); if (!c) return 'fehlt'; const R = c.getBoundingClientRect(); return [...c.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > R.right + 1 || r.left < R.left - 1) }).map(e => e.className || e.tagName).join(',') });
  ok(ov === '', sc + ': Liste «Zu prüfen» ohne Überlauf' + (ov ? ' (' + ov + ')' : '')) }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Wetter-Prüfliste-Tests fehlgeschlagen' : 'alle ' + n + ' Wetter-Prüfliste-Tests bestanden'); process.exit(bad ? 1 : 0);
