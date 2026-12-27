/* Tippen im Widget öffnet genau diese Fahrt (Wunsch David 27.12.2026): #widget=A|W|E|G rechnet den Tag und wählt danach die Fahrt des gezeigten Fensters –
   auch wenn die Rangliste eine andere Fahrt vorne hat; findet die neue Rechnung sie nicht mehr, kommt die Auswahl mit Hinweis statt nichts.
   Wetter erfunden (test/mock.js). Aufruf: cd test && node --require ./offline.cjs t_widget_ziel.mjs [--shots] */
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
const K = { alpen: ['A', '#a-run'], weit: ['W', '#w-run'], eco: ['E', '#e-run'], gas: ['G', '#g-run'] };
let LIST = []; await ctx.route(/\/api\/widget$/, r => r.fulfill({ json: { on: true, at: Date.now(), list: LIST } }));
await ev(() => { const S = BW.SET; S.A.sites = ['hasle', 'thun']; S.A.step = 60; S.eco.step = 60; S.far.mode = 'weit'; S.far.target = 30; S.far.minH = 1; S.far.step = 60; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese'); BW.saveSet() });
const state = k => ev(k => { const F = window.BWF.FG, s = { alpen: BWA.A, weit: F.weit, eco: BWE.ST, gas: F.gas }[k], lv = r => r.lv != null ? r.lv : r.spWarn ? 1 : 0; return { busy: !!s.busy, sel: s.sel, err: s.err || '',
  res: (s.res || []).filter(r => r && r.ok && lv(r) < 2 && r.path && r.path.length > 1).map(r => ({ i: r.i, t0: r.t0, lv: lv(r), sid: r.site && r.site.id, h: +new Date(r.t0).toLocaleTimeString('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', hourCycle: 'h23' }).slice(0, 2), d: new Date(r.t0).toLocaleDateString('sv', { timeZone: 'Europe/Zurich' }) })) } }, k);
const tap = async l => { await ev(() => { window.BWWSEL.last = null; location.hash = '#region' }); await p.waitForTimeout(500); await ev(l => { location.hash = '#widget=' + l }, l) };
const done = async () => { for (let i = 0; i < 600; i++) { await p.waitForTimeout(500); if (await ev(() => !!window.BWWSEL.last || !!document.querySelector('#wsel [data-wshint]'))) return true } return false };
const day = new Date(Date.now() + 864e5).toLocaleDateString('sv', { timeZone: 'Europe/Zurich' });
for (const k of TABS.filter(x => K[x])) {
  /* 1. Widget-Fenster: irgendeine fahrbare Fahrt von morgen, zuerst nur als Vorlage gerechnet */
  LIST = ['am', 'pm'].map(w => ({ k, gid: '', gn: '', d: day, w, c: 'y', site: '', sid: null, t0: Date.parse(day + 'T' + (w === 'am' ? '09' : '14') + ':00:00Z'), why: '' }));
  await tap(K[k][0]); ok(await done(), k + ': Tippen rechnet und endet mit Fahrt oder Hinweis');
  const S = await state(k); if (!S.res.length) { ok(false, k + ': keine fahrbare Fahrt in der Attrappe ' + S.err); continue }
  /* 2. Fahrt wählen, die NICHT vorne steht */
  const x = S.res.filter(r => r.d === day && r.i !== S.sel).pop() || S.res[S.res.length - 1], w = x.h < 12 ? 'am' : 'pm';
  LIST = [{ k, gid: '', gn: '', d: day, w, c: 'y', site: 'Testwiese', sid: x.sid || null, t0: x.t0, why: 'Strecke über Meer (210 km)' }];
  await tap(K[k][0]); await done(); await p.waitForTimeout(2500); const A = await state(k), r = A.res.find(q => q.i === A.sel);
  ok(r && r.t0 === x.t0 && (!x.sid || r.sid === x.sid), k + ': genau die Fahrt des Widgets gewählt (' + new Date(x.t0).toISOString().slice(0, 16) + ' ' + x.sid + '; vorne stand ' + S.sel + ', gewählt ' + A.sel + ')');
  const v = await ev(k => { const t = document.querySelector('#t-' + k), m = document.querySelector({ alpen: '#a-mapcard', weit: '#w-maptitle', eco: '#e-maptitle', gas: '#g-maptitle' }[k]).getBoundingClientRect(); return { on: !t.hidden, st: t.dataset.stage, dlg: !!document.querySelector('#wsel'), top: Math.round(m.top) } }, k);
  ok(v.on && v.st === 'res' && !v.dlg && v.top > -60 && v.top < 700, k + ': Reiter offen, Ergebnis und Karte im Blick, keine Auswahl davor ' + JSON.stringify(v)); await shot('ziel-' + k);
}
{ /* 3. Fahrt gibt es nicht mehr → Hinweis und Auswahl; 4. nichts Fahrbares → Hinweis; 5. einfaches #widget → beste Chancen oben */
  const k = 'alpen'; LIST = [{ k, gid: '', gn: '', d: day, w: 'am', c: 'g', site: 'Nirgends', sid: 'gibtsnicht', t0: Date.parse(day + 'T09:00:00Z'), why: '' }]; await tap(K[k][0]); await done();
  ok(/nicht mehr als fahrbar/.test(await ev(() => (document.querySelector('#wsel [data-wshint]') || {}).textContent || '')), 'Fahrt nicht mehr da: Hinweis mit allen Fenstern');
  LIST[0].c = 'r'; await tap(K[k][0]); await p.waitForTimeout(1500); ok(/keine fahrbare Fahrt/.test(await ev(() => (document.querySelector('#wsel [data-wshint]') || {}).textContent || '')), 'nur rote Fenster: Hinweis statt Rechnung');
  LIST = [Object.assign({}, LIST[0], { c: 'r' }), Object.assign({}, LIST[0], { c: 'y', w: 'pm', t0: LIST[0].t0 + 5 * 36e5 })]; await ev(() => { location.hash = '#region' }); await p.waitForTimeout(300); await ev(() => { location.hash = '#widget' }); await p.waitForTimeout(1500);
  ok(await ev(() => document.querySelectorAll('#wsel [data-wsbest] .wsi').length) === 1 && await ev(() => document.querySelectorAll('#wsel .wsi').length) === 3, 'Auswahl: «Beste Chance» zuoberst, darunter alle Fenster') }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
console.log(n + ' Prüfungen, ' + bad + ' Fehler'); await br.close(); srv.kill(); process.exit(bad ? 1 : 0);
