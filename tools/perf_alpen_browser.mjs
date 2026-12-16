/* Alpenüberquerung im echten Chrome messen (Rechenzeit 16.12.2026): Konfiguration wie bei David (9 Startplätze, 7 Tage, Landung in Norditalien,
   max. 5 h, max. 6000 m, Modell Standard), Wetter erfunden (test/mock.js, Lage wechselt täglich), Kartenkacheln gesperrt.
   Gemessen: Dauer der Rechnung und längste Blockade der Seite (setInterval-Verzögerung), mit Rechen-Helfern (alpw.js) und ohne (W.noWorker).
   Beide Ergebnislisten werden verglichen (müssen gleich sein).
   Aufruf: NODE_PATH=$(npm root -g) node tools/perf_alpen_browser.mjs [--days 7] [--helfer n] [--nur-helfer] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }, DAYS = +arg('--days') || 7, HN = +arg('--helfer') || 0;
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js');
const M = mock.make((la, lo, z, k) => { const d = Math.floor((k || 0) / 24) % 4, base = [270, 220, 350, 180][d]; return { sp: z < 1200 ? 8 : z < 3000 ? 25 + 5 * d : 45 + 8 * d, dir: (base + 15 * Math.sin((k || 0) / 7) + (la - 46) * 10 + 360) % 360 } }, { elev: (la, lo) => Math.round(globalThis.B.elev(la, lo, false) || 500) });
globalThis.B.DEM.grids = JSON.parse(require('fs').readFileSync(R + 'dem.json', 'utf8')).grids;
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.time.map(s => s + 'T07:52'); o.daily.sunset = o.daily.time.map(s => s + 'T16:43') } }); return j };
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT;
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const ev = (f, a) => p.evaluate(f, a);
await p.goto(H + '/__login?u=david'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await ev(() => { const b = document.querySelector('#tabs button[data-tab="alpen"]'); if (b) { b.hidden = false; b.click() } }); await p.waitForTimeout(3000);
const go = async noW => ev(async ([noW, DAYS, HN]) => {
  const W = window.BW, A = window.BWA, P = W.SET.A; W.noWorker = noW; if (HN) W.awN = HN;
  Object.assign(P, { sites: ['lausanne', 'fribourg', 'thun', 'hasle', 'buochs', 'ebnat', 'gossau', 'toblach', 'filzmoos'], days: DAYS, north: true, maxH: 5, ceil: 6000, model: 'best_match', when: 'all' });
  A.A.busy = false; A.A.res = null; let lag = 0, last = performance.now(), ticks = 0; const iv = setInterval(() => { const n = performance.now(); lag = Math.max(lag, n - last - 10); last = n; ticks++ }, 10);
  const t0 = performance.now(); await A.run(); const dt = performance.now() - t0; clearInterval(iv);
  const R = A.A.res || [], r6 = x => typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x;
  const sum = R.map(r => [r.i, r.site.id, r.t0, !!r.ok, r.lv, !!r.nb, r.why || '', r.notes, r.warns, r.end && [r6(r.end.lat), r6(r.end.lon), r.end.t], r6(r.dflown), r.alt && r.alt.ceil, (r.path || []).map(q => [r6(q.lat), r6(q.lon), r6(q.alt), q.t])]);
  return { err: A.A.err, n: R.length, ok: R.filter(r => r.ok).length, red: R.filter(r => !(r.ok && r.lv < 2)).length, dt: Math.round(dt), lag: Math.round(lag), ticks, helfer: noW ? 0 : (A.AW && A.AW.ws && !A.AW.off ? A.AW.ws.length : 'aus'), hc: navigator.hardwareConcurrency, js: JSON.stringify(sum), rank: A.ranked().map(r => r.i).join() } }, [noW, DAYS, HN]);
/* einmal vorweg: Wetter laden (wie bei David aus dem Speicher), Gelände, Karten */
await go(true);
const a = await go(false), b = process.argv.includes('--nur-helfer') ? null : await go(true);
const fmt = (x, t) => t + ': ' + (x.err ? 'FEHLER ' + x.err + ' · ' : '') + x.n + ' Starts, ' + x.ok + ' über die Alpen, ' + x.red + ' rot · ' + (x.dt / 1000).toFixed(1) + ' s · längste Blockade ' + x.lag + ' ms';
console.log('Chrome, ' + a.hc + ' Kerne, ' + DAYS + ' Tage');
console.log(fmt(a, 'mit Rechen-Helfern (' + a.helfer + ')'));
if (b) { console.log(fmt(b, 'Seite allein')); console.log(a.js === b.js && a.rank === b.rank ? 'Ergebnisse gleich' : 'ERGEBNISSE VERSCHIEDEN') }
await br.close(); process.exit(b && (a.js !== b.js || a.rank !== b.rank) ? 1 : 0);
