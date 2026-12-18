/* «Abbrechen» einer laufenden Rechnung (Wunsch David 18.12.2026), im echten Browser mit erfundenem Wetter (test/mock.js):
   Während der Rechnung steht neben dem Rechnen-Knopf «Abbrechen». Ein Klick setzt den Reiter sofort zurück (kein Ergebnis, kein Fehler,
   Rechnen-Knopf wieder frei, Ladebalken weg); die abgebrochene Rechnung schreibt auch später nichts mehr in den Reiter; danach rechnet ein neuer Start normal.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_abbrechen.mjs [--tabs=weit,eco,alpen,gas] */
let SLOW = 0;
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily && o.daily.sunrise) { o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), HILFE = ARG.includes('--hilfe'), SHOTS = ARG.includes('--shots') || HILFE, DARK = ARG.includes('--dark'), TABS = ((ARG.find(a => a.startsWith('--tabs=')) || '').slice(7) || 'weit,eco,alpen,gas').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: HILFE ? 3 : 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, async r => { if (SLOW) await new Promise(q => setTimeout(q, SLOW)); const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, async r => { if (SLOW) await new Promise(q => setTimeout(q, SLOW)); const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
/* Zwischenserver «da» (sonst bremst das eigene Open-Meteo-Minutenbudget die grossen Windfelder minutenlang) */
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const PEND = new Map(); if (ARG.includes('--net')) { p.on('request', q => PEND.set(q, q.url())); p.on('requestfinished', q => PEND.delete(q)); p.on('requestfailed', q => { console.log('   x', q.url().slice(0, 140), q.failure() && q.failure().errorText); PEND.delete(q) }) } const ERR = []; p.on('pageerror', e => ERR.push(String(e)));
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/umbau-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const ev = (f, a) => p.evaluate(f, a);
/* --hilfe: Bilder für die Anleitung (hilfe/*.jpg, 1170 px breit, JPEG ohne Metadaten), Ausschnitt ab dem gegebenen Element */
const hshot = async (nm, sel, h) => { if (!HILFE || DARK) return; const top = await ev(([sel]) => { const e = document.querySelector(sel); if (!e) return null; window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - 58)); return e.getBoundingClientRect().top }, [sel]); if (top == null) return; await p.waitForTimeout(400);
  const t = await ev(([sel]) => document.querySelector(sel).getBoundingClientRect().top, [sel]); await p.screenshot({ path: R + 'hilfe/' + nm + '.jpg', type: 'jpeg', quality: 80, clip: { x: 0, y: Math.max(0, t - 4), width: 390, height: h || 300 } }) };
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplätze (öffentliche Orte) per Import wie t_dark – ohne Startplätze hat die Region keine Daten */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(900) };
const RUN = { alpen: '#a-run', weit: '#w-run', eco: '#e-run', gas: '#g-run' }, STOP = { alpen: '#a-stop', weit: '#w-stop', eco: '#e-stop', gas: '#g-stop' }, STK = { alpen: 'A', weit: 'weit', eco: 'eco', gas: 'gas' };
for (const t of TABS) {
  await tab(t); const S = '#t-' + t;
  await ev(S => { const b = document.querySelector(S + ' [data-wz] .wzst[data-wzgo="3"]'); if (b) b.click() }, S); await p.waitForTimeout(200);
  await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle', 'thun']; S.A.step = 60 } if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'eco') { d(S.eco); S.eco.step = 60 } if (t === 'gas') d(S.gas) }, t);
  ok(await ev(R => !document.querySelector(R), STOP[t]), t + ': vor dem Rechnen kein «Abbrechen»');
  /* 1. langsames Netz, starten, abbrechen */
  SLOW = 2500; await ev(R => document.querySelector(R).click(), RUN[t]);
  let seen = false; for (let i = 0; i < 40 && !seen; i++) { await p.waitForTimeout(150); seen = await ev(R => { const b = document.querySelector(R); return !!(b && b.getClientRects().length) }, STOP[t]) }
  ok(seen, t + ': während der Rechnung steht «Abbrechen» neben dem Rechnen-Knopf');
  ok(await ev(R => document.querySelector(R).disabled, RUN[t]), t + ': Rechnen-Knopf während der Rechnung gesperrt');
  await ev(R => document.querySelector(R).click(), STOP[t]); await p.waitForTimeout(300);
  const a1 = await ev(([S, R, X]) => ({ stop: !!document.querySelector(X), run: !document.querySelector(R).disabled, stage: document.querySelector(S).dataset.stage, err: !!document.querySelector(S + ' .box.l2'), bar: !!document.querySelector('.bflight.busy') }), [S, RUN[t], STOP[t]]);
  ok(!a1.stop && a1.run && a1.stage !== 'res' && !a1.err, t + ': nach «Abbrechen» sofort zurück (kein Ergebnis, kein Fehler, Rechnen-Knopf frei) ' + JSON.stringify(a1));
  /* die alte Rechnung läuft im Hintergrund aus – sie darf nichts mehr anzeigen */
  SLOW = 0; await p.waitForTimeout(t === 'gas' ? 15000 : 9000);
  const a2 = await ev(([S, X]) => ({ stage: document.querySelector(S).dataset.stage, err: (document.querySelector(S + ' .box.l2') || {}).textContent || '', stop: !!document.querySelector(X) }), [S, STOP[t]]);
  ok(a2.stage !== 'res' && !a2.err && !a2.stop, t + ': die abgebrochene Rechnung zeigt auch später nichts an ' + JSON.stringify(a2));
  /* 2. neu starten: rechnet normal bis zum Ergebnis */
  await ev(R => document.querySelector(R).click(), RUN[t]);
  for (let i = 0; i < 600 && !(await ev(S => document.querySelector(S).dataset.stage === 'res', S)); i++) await p.waitForTimeout(500);
  ok(await ev(S => document.querySelector(S).dataset.stage === 'res', S), t + ': nach dem Abbrechen rechnet ein neuer Start normal bis zum Ergebnis');
  ok(await ev(R => !document.querySelector(R), STOP[t]), t + ': nach dem Ergebnis kein «Abbrechen» mehr');
}
await br.close();
console.log(bad ? bad + ' von ' + n + ' fehlgeschlagen' : 'alle ' + n + ' Abbrechen-Tests bestanden'); process.exit(bad ? 1 : 0);
