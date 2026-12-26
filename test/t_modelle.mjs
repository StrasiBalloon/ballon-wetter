/* Modelle im Register «Karte, Lage & Modelle» (früher eigenes Register «Modelle») im Reiter Wetter (modelle.js), Handy 390 px: in jedem Fahrreiter dieselbe Vergleichstabelle (gleiche Spalten), Strasi-Zeile,
   Zeile der gewählten Fahrt markiert, ohne Öffnen des Registers kein Abruf der Vergleichsmodelle, nach dem Öffnen einmal (Zwischenspeicher).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_modelle.mjs [--shots] [--dark] [--tabs=alpen,gas]   Bilder: /tmp/modelle-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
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
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/modelle-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const ev = (f, a) => p.evaluate(f, a);
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplätze (öffentliche Orte) per Import wie t_dark – ohne Startplätze hat die Region keine Daten */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(900) };


const RUN = { alpen: '#a-run', weit: '#w-run', eco: '#e-run', gas: '#g-run' };
const CMP = u => /models=(icon_seamless|ecmwf_ifs025|gfs_seamless)/.test(u) || /meta\.json/.test(u);
let HEAD = null;
for (const t of TABS) {
  await tab(t); const S = '#t-' + t;
  if (t !== 'region') {
    await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle', 'thun']; S.A.step = 60 } if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'eco') { d(S.eco); S.eco.step = 60 } if (t === 'gas') d(S.gas) }, t);
    await ev(R => { const b = document.querySelector(R); if (b) b.click() }, RUN[t]);
    for (let i = 0; i < 600 && !(await ev(S => document.querySelector(S).dataset.stage === 'res', S)); i++) await p.waitForTimeout(500);
  } else { for (let i = 0; i < 120 && !(await ev(() => document.querySelector('#t-region').dataset.stage === 'res')); i++) await p.waitForTimeout(500) }
  if (!(await ev(S => document.querySelector(S).dataset.stage === 'res', S))) { ok(false, t + ': Ergebnis erreicht'); continue }
  await p.waitForTimeout(2500);
  const n0 = CALLS.length;
  await ev(S => document.querySelector(S + ' [data-flnav] [data-flgo="wx"]').click(), S); await p.waitForTimeout(2500);
  for (const r of ['fahrt', 'hoehe']) { await ev(r => { const b = document.querySelector('#wx-reg [data-wxr="' + r + '"]'); if (b) b.click() }, r); await p.waitForTimeout(500) }
  /* gewollt (David 26.12.2026): der Vertikalschnitt Strasi gegen die Modelle unter «Höhenwind» (strasihoehe.js) holt die vier Modelle am Startplatz – genau ein Abruf; der Vergleich der Fahrt bleibt ohne Öffnen gesperrt */
  const all0 = CALLS.slice(n0).filter(CMP), VS = u => /models=icon_seamless(,|%2C)ecmwf_ifs025(,|%2C)gfs_seamless(,|%2C)meteofrance_seamless/.test(u) && /forecast_days=4/.test(u) && !/latitude=[^&]*(,|%2C)/.test(u);
  ok(all0.filter(VS).length <= 1, t + ': Vertikalschnitt höchstens einmal geladen (' + all0.filter(VS).length + ')'); const before = all0.filter(u => !VS(u));
  ok(!before.length, t + ': ohne Öffnen von «Karte, Lage & Modelle» kein Abruf der Vergleichsmodelle' + (before.length ? ' – ' + before.map(u => u.slice(0, 90)).join(' | ') : ''));
  const n1 = CALLS.length;
  ok(await ev(() => { const b = document.querySelector('#wx-reg [data-wxr="karte"]'), o = document.querySelector('#wx-reg [data-wxr="modelle"]'); if (b) b.click(); return !!b && !o && /Modelle/.test(b.textContent) }), t + ': Register «Karte, Lage & Modelle» vorhanden, kein eigenes «Modelle»');
  for (let i = 0; i < 120 && !(await ev(t => !!document.querySelector('#wx-body [data-wxsrc="' + t + '"] .mvgl table'), t)); i++) await p.waitForTimeout(500);
  const m = await ev(t => { const tb = document.querySelector('#wx-body [data-wxsrc="' + t + '"] .mvgl table'); if (!tb) return null; const vis = e => !!(e && e.getClientRects().length);
    return { vis: vis(tb), head: [...tb.querySelectorAll('tr:first-child th')].map(x => x.textContent), rows: tb.querySelectorAll('tr').length - 1, sel: tb.querySelectorAll('tr.mvsel').length, str: [...tb.querySelectorAll('tr.mvstr th')].map(x => x.textContent).join(''),
      names: [...tb.querySelectorAll('tr th:first-child')].slice(1).map(x => x.textContent.slice(0, 30)), sticky: getComputedStyle(tb.querySelector('tr:nth-child(2) > :first-child')).position, strasiBox: !!document.querySelector('#wx-body [data-wxsrc="' + t + '"] ' + (t === 'region' ? '#r-strasi' : '[id^="rob-"]')) } }, t);
  ok(m && m.vis && m.rows >= 3, t + ': Vergleichstabelle sichtbar (' + (m ? m.rows + ' Zeilen: ' + m.names.join(', ') : 'fehlt') + ')');
  if (!m) continue;
  if (!HEAD) HEAD = m.head.map(h => h.replace(/ \(Fahrthöhe\)|Boden|Landeort|Richtung/g, '').toLowerCase()); ok(JSON.stringify(m.head.map(h => h.replace(/ \(Fahrthöhe\)|Boden|Landeort|Richtung/g, '').toLowerCase())) === JSON.stringify(HEAD) && m.head.length === 7, t + ': gleiche Spalten (' + m.head.join(' | ') + ')');
  ok(/Strasi \(Bodenwind-Korrektur\)/.test(m.str), t + ': Strasi-Zeile vorhanden');
  ok(m.sel === 1, t + ': Modell der gewählten Fahrt markiert');
  ok(m.sticky === 'sticky', t + ': erste Spalte bleibt beim waagrechten Scrollen stehen');
  ok(m.strasiBox, t + ': Strasi-Einstellung bzw. Strasi-Block bleibt darunter');
  const after = CALLS.slice(n1).filter(CMP).filter(u => !/meta\.json/.test(u)), dup = after.filter((u, i) => after.indexOf(u) !== i);
  ok(!dup.length, t + ': Vergleichsmodelle nicht doppelt geladen (' + after.length + ' Abrufe beim Öffnen)');
  await ev(t => { const e = document.querySelector('#wx-body [data-wxsrc="' + t + '"] .mvgl'); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70) }, t); await p.waitForTimeout(400); await shot(t);
  /* zweites Öffnen: kein neuer Abruf */
  const n2 = CALLS.length; await ev(() => document.querySelector('#wx-reg [data-wxr="fahrt"]').click()); await p.waitForTimeout(300); await ev(() => document.querySelector('#wx-reg [data-wxr="karte"]').click()); await p.waitForTimeout(1500);
  ok(!CALLS.slice(n2).filter(CMP).filter(u => !/meta\.json/.test(u)).length, t + ': erneutes Öffnen ohne Abruf (Zwischenspeicher)');
  await ev(() => document.querySelector('[data-flback]').click()); await p.waitForTimeout(800);
}
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Modelle-Tests fehlgeschlagen' : 'alle ' + n + ' Modelle-Tests bestanden'); process.exit(bad ? 1 : 0);
