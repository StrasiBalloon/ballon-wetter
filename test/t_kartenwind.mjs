/* Karte mit Höhe und Richtung (kartenwind.js) im echten Browser, Handy 390 px: je Fahrreiter Pfeile und Schilder auf der gewählten Fahrt,
   Wechsel der Auswahl aktualisiert sie, «Höhen vergleichen» an/aus bzw. «Daten fehlen», kein Zusatzabruf. Wetter erfunden (test/mock.js), Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_kartenwind.mjs [--shots] [--dark] [--tabs=alpen,gas]   Bilder: /tmp/kartenwind-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : z < 7200 ? 45 : 45 + (z - 7200) / 15/* über der 400-hPa-Fläche stärker: so zeigt sich, ob «Höhe durchgehen» bis FL250 den Wind von dort hat */, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily && o.daily.sunrise) { o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), HILFE = ARG.includes('--hilfe'), SHOTS = ARG.includes('--shots') || HILFE, DARK = ARG.includes('--dark'), TABS = ((ARG.find(a => a.startsWith('--tabs=')) || '').slice(7) || 'alpen,weit,eco,gas,region').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: HILFE ? 3 : 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
/* Zwischenserver «da» (sonst bremst das eigene Open-Meteo-Minutenbudget die grossen Windfelder minutenlang) */
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const PEND = new Map(); if (ARG.includes('--net')) { p.on('request', q => PEND.set(q, q.url())); p.on('requestfinished', q => PEND.delete(q)); p.on('requestfailed', q => { console.log('   x', q.url().slice(0, 140), q.failure() && q.failure().errorText); PEND.delete(q) }) } const ERR = []; p.on('pageerror', e => ERR.push(String(e)));
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/kartenwind-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const ev = (f, a) => p.evaluate(f, a);
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplätze (öffentliche Orte) per Import wie t_dark – ohne Startplätze hat die Region keine Daten */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(900) };

const RUN = { alpen: '#a-run', weit: '#w-run', eco: '#e-run', gas: '#g-run' }, ROW = { alpen: 'data-i', weit: 'data-wi', eco: 'data-ei', gas: 'data-gi', region: 'data-d' };
const MAP = t => 'BW.' + ({ alpen: 'mapA', weit: 'mapW', eco: 'mapE', gas: 'mapG', region: 'mapR' })[t];
/* Zustand der Karte: Hauptlinie, Pfeile/Schilder, Fächer, Schalter */
const state = t => ev(mp => { const m = eval(mp), ov = m && m.ov || {}, main = (ov.lines || []).find(l => l.kw), M = main ? window.BWKW.marks(main) : [], ui = m && m._kwUi, vis = e => !!(e && e.getClientRects().length);
  return { main: !!main, n: M.length, labs: M.map(k => k.lab), lv: M.map(k => k.lv), first: M[0] ? [M[0].lat, M[0].lon, M[0].lab, M[0].t] : null, hit: (m._kwHit || []).length,
    fan: (ov.lines || []).filter(l => l.kwf).map(l => ({ n: l.pts.length, lab: l.label, grey: l.color === '#8a94a3' })), box: vis(ui && ui.box), tog: vis(ui && ui.lab), dis: !!(ui && ui.cb.disabled), miss: vis(ui && ui.miss), leg: ui && ui.leg.textContent || '' } }, MAP(t));
for (const t of TABS) {
  await tab(t); const S = '#t-' + t;
  if (t !== 'region') {
    await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle', 'thun']; S.A.step = 60 } if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'eco') { d(S.eco); S.eco.step = 60 } if (t === 'gas') d(S.gas) }, t);
    await ev(R => { const b = document.querySelector(R); if (b) b.click() }, RUN[t]);
    for (let i = 0; i < 600 && !(await ev(S => document.querySelector(S).dataset.stage === 'res', S)); i++) await p.waitForTimeout(500);
  } else { for (let i = 0; i < 120 && !(await ev(() => document.querySelector('#t-region').dataset.stage === 'res')); i++) await p.waitForTimeout(500) }
  if (!(await ev(S => document.querySelector(S).dataset.stage === 'res', S))) { ok(false, t + ': Ergebnis erreicht'); continue }
  await p.waitForTimeout(2500);
  await ev(mp => { const m = eval(mp); m.host.scrollIntoView({ block: 'center' }); m.resize(); m.draw() }, MAP(t)); await p.waitForTimeout(800);
  const a = await state(t);
  ok(a.main && a.n >= 2 && a.hit >= 1, t + ': Pfeile auf der gewählten Fahrt (' + a.n + ' Marken, ' + a.hit + ' sichtbar)');
  ok(a.labs.every(s => /^(\S+\s)?\d\d:\d\d · [\d']+\s(m|ft) · (\S+\s\d+|still)$/.test(s)), t + ': Schilder «Zeit · Höhe · Richtung Stärke» (' + JSON.stringify(a.labs.slice(0, 1)) + ')');
  ok(a.box && /Pfeil = Wind auf Fahrthöhe/.test(a.leg), t + ': Legende unter der Karte');
  if (t === 'gas') ok(a.labs.every(s => /^\S+\s\d\d:\d\d/.test(s)) || a.labs.length < 2, t + ': mehrtägig – Schilder mit Tag (' + a.labs[0] + ')');
  /* Antippen eines Pfeils: kleines Feld mit Höhe, über Grund, Wind, Gelände */
  const tip = await ev(mp => { const m = eval(mp), h = (m._kwHit || [])[0]; if (!h) return ''; m._click([h.x, h.y]); return m.tip.hidden ? '' : m.tip.textContent }, MAP(t));
  ok(/Höhe/.test(tip) && /über Grund/.test(tip) && /Wind/.test(tip) && /Gelände/.test(tip), t + ': Antippen zeigt Höhe, über Grund, Wind, Gelände (' + tip.slice(0, 70) + ')');
  await ev(mp => { const m = eval(mp); m.pin = null; m.tip.hidden = true }, MAP(t));
  /* Fächer */
  for (let k = CALLS.length, i = 0; i < 20; i++) { await p.waitForTimeout(1500); if (CALLS.length === k) break; k = CALLS.length }
  const n0 = CALLS.length;
  if (t === 'region') ok(!a.tog, 'region: kein Schalter (Höhenfächer ist in Region schon da)');
  else if (a.dis) ok(a.miss, t + ': «Höhenvergleich: Daten fehlen»');
  else {
    ok(a.tog && !a.fan.length, t + ': Schalter «Höhen vergleichen» da, standardmässig aus');
    await ev(mp => { const m = eval(mp), cb = m._kwUi.cb; cb.checked = true; cb.dispatchEvent(new Event('change')) }, MAP(t)); await p.waitForTimeout(800);
    const b = await state(t);
    ok(b.fan.length >= 4 && b.fan.every(f => f.n >= 2 && /m/.test(f.lab)), t + ': Höhenfächer an (' + b.fan.length + ' Höhen: ' + b.fan.map(f => f.lab).join(', ') + ')');
    await shot(t);
  }
  ok(CALLS.length === n0, t + ': kein Zusatzabruf für Pfeile und Fächer' + (CALLS.length > n0 ? ' – ' + CALLS.slice(n0).map(u => u.slice(0, 90)).join(' | ') : ''));
  if (t === 'region') await shot(t);
  /* andere Fahrt wählen: Pfeile, Schilder, Fächer passen sich an */
  const picked = await ev(([S, rowA]) => { const rows = [...document.querySelectorAll(S + ' tr[' + rowA + '],' + S + ' button.win[' + rowA + ']')].filter(e => e.getClientRects().length && !e.classList.contains('sel')); if (!rows.length) return false; const r = rows.find(e => e.dataset.d && e.dataset.d !== String(BW.Q.day)) || rows[0]; r.click(); return true }, [S, ROW[t]]);
  await p.waitForTimeout(3000);
  if (picked) { const c = await state(t); ok(c.main && c.n >= 1 && JSON.stringify(c.first) !== JSON.stringify(a.first), t + ': andere Fahrt – Pfeile/Schilder neu (' + (c.labs[0] || '') + ')');
    if (t !== 'region' && !a.dis) ok(c.fan.length >= 4, t + ': Fächer folgt der neuen Fahrt'); }
  if (t !== 'region' && !a.dis) { await ev(mp => { const m = eval(mp), cb = m._kwUi.cb; cb.checked = false; cb.dispatchEvent(new Event('change')) }, MAP(t)); await p.waitForTimeout(300); ok(!(await state(t)).fan.length, t + ': Fächer aus') }
  /* Höhe durchgehen (David 26.12.2026): Regler zeigt die Bahn auf dieser Höhe; andere Höhe, andere Bahn; Aus räumt auf */
  if (t !== 'region' && !a.dis) { const step = (mp, f) => ev(([mp, f]) => { const m = eval(mp), h = m._kwUi.h, lo = +h.sl.min, hi = +h.sl.max; h.sl.value = lo + (hi - lo) * f; h.sl.dispatchEvent(new Event('input')); h.sl.dispatchEvent(new Event('change')); const L = m.ov.lines.filter(l => l.kwh); return { vis: !!h.d.getClientRects().length, n: L.length, z: L[0] && L[0].z, e: L[0] && [L[0].e.lat, L[0].e.lon], out: h.out.textContent, mk: m.ov.marks.filter(k => k.kwf).length } }, [mp, f]);
    const u = await step(MAP(t), .1); let o = await step(MAP(t), .8);
    /* seit 2.1.2027 reicht der Regler bis FL250: liegt die Stufe über dem Feld des Reiters (Gas: über 500 hPa), lädt die Karte das obere Windfeld einmal nach */
    for (let i = 0; i < 40 && /Lade Höhenwind/.test(o.out); i++) { await p.waitForTimeout(300); o = await step(MAP(t), .8) }
    ok(u.vis && u.n === 1 && o.n === 1 && o.z > u.z && Math.hypot(u.e[0] - o.e[0], u.e[1] - o.e[1]) > .02 && /km nach .+h · Ø/.test(o.out) && o.mk === 1, t + ': Höhe durchgehen – ' + Math.round(u.z) + ' m: ' + u.out.slice(0, 60) + ' | ' + Math.round(o.z) + ' m: ' + o.out.slice(0, 60)); await p.waitForTimeout(400); await shot(t + '-hoehe');
    /* bis FL250 in jedem Fahrreiter, auch in der Bergüberquerung (David 2.1.2027: «… soll immer bis FL250 gehen», «Auch Berge»): ganz oben lädt die Karte das obere
       Windfeld (500/400/300 hPa) einmal nach, dann steht die Bahn auf 7600 m – mit eigenem Wind, also anderem Ziel als eine Stufe tiefer */
    { const hi = () => CALLS.filter(x => /wind_speed_300hPa/.test(x) && !/wind_speed_10m|cloud_cover|temperature|wind_speed_850hPa/.test(decodeURIComponent(x))).length, n0 = hi();
      let top = await step(MAP(t), 1); const lade = /Lade Höhenwind/.test(top.out); for (let i = 0; i < 50 && /Lade Höhenwind/.test(top.out); i++) { await p.waitForTimeout(300); top = await step(MAP(t), 1) }
      const n1 = hi(), mx = await ev(mp => +eval(mp)._kwUi.h.sl.max, MAP(t)), below = await step(MAP(t), (7300 - (await ev(mp => +eval(mp)._kwUi.h.sl.min, MAP(t)))) / (mx - (await ev(mp => +eval(mp)._kwUi.h.sl.min, MAP(t))))), n2 = hi();
      ok(mx === 7600 && top.n === 1 && Math.abs(top.z - 7600) < 1 && /km nach .+h · Ø/.test(top.out) && (lade ? n1 > n0 : n0 > 0)/* Gas: das obere Feld ist seit der Stufe davor (über 500 hPa) schon da */ && n2 === n1 && below.n === 1 && Math.hypot(top.e[0] - below.e[0], top.e[1] - below.e[1]) > .005,
        t + ': Höhe durchgehen bis FL250 – ' + (lade ? 'zuerst «Lade Höhenwind …», dann' : 'oberes Feld schon geladen,') + ' 7600 m: ' + top.out.slice(0, 50) + ' (oberes Feld in ' + (n1 - n0) + ' Abrufen, danach keiner mehr; 7300 m endet ' + (Math.hypot(top.e[0] - below.e[0], top.e[1] - below.e[1]) * 111).toFixed(0) + ' km daneben)') } }
  /* Karte gross: füllt das Fenster, der Regler zieht mit, Esc bringt alles zurück */
  { const g = await ev(mp => { const m = eval(mp), r0 = m.host.getBoundingClientRect(); m.host.querySelector('.vm-big').click(); const r = m.host.getBoundingClientRect(), h = m._kwUi && m._kwUi.h; return { w0: r0.width, h0: r0.height, w: r.width, h: r.height, W: innerWidth, H: innerHeight, top: document.elementFromPoint(innerWidth / 2, innerHeight / 3) === m.cv, cw: m.W, reg: !h || h.d.parentNode === m.host } }, MAP(t)); await p.waitForTimeout(500); await shot(t + '-gross');
    ok(Math.abs(g.w - g.W) < 2 && Math.abs(g.h - g.H) < 2 && g.top && Math.abs(g.cw - g.W) < 2 && g.reg, t + ': Karte füllt das Fenster (' + Math.round(g.w0) + '×' + Math.round(g.h0) + ' → ' + Math.round(g.w) + '×' + Math.round(g.h) + ')'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const z = await ev(mp => { const m = eval(mp), r = m.host.getBoundingClientRect(), h = m._kwUi && m._kwUi.h; return { w: r.width, h: r.height, pop: m.host.hasAttribute('popover'), ph: document.querySelectorAll('.vm-ph').length, reg: !h || h.d.nextSibling === m.bar } }, MAP(t)); ok(Math.abs(z.w - g.w0) < 2 && Math.abs(z.h - g.h0) < 2 && !z.pop && !z.ph && z.reg, t + ': Esc – Karte wieder in normaler Grösse') }
  if (t !== 'region' && !a.dis) { await ev(mp => eval(mp)._kwUi.h.off.click(), MAP(t)); ok(!(await ev(mp => eval(mp).ov.lines.some(l => l.kwh) || eval(mp).ov.marks.some(k => k.kwf), MAP(t))), t + ': Regler aus räumt Bahn und Marke weg') }
}
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Karten-Tests fehlgeschlagen' : 'alle ' + n + ' Karten-Tests bestanden'); process.exit(bad ? 1 : 0);
