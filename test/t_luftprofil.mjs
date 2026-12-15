/* Vertikalprofil mit Lufträumen in Schritt 8 «Luftraum» (Wunsch David 15.12.2026, Bild Gasballon iPad quer):
   In Schritt 6 Trajektorie kein Profil mehr (Karte, Rangliste, Empfehlung bleiben); in Schritt 8 volle Breite unter der Karte, Luftraum-Liste direkt darunter,
   nichts ragt aus dem Profilblock (Chips, Text, Knopf) – bei 390, 820 und 1180 px, hell und dunkel, für Alpen und Gas. «Fahrt anpassen» (Schritt 9) führt zu Schritt 8.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_luftprofil.mjs [--shots]   Bilder: /tmp/luftraum-profil-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
const step = (t, k) => ev(([t, k]) => { const b = document.querySelector('#t-' + t + ' [data-flbar] [data-fl9="' + k + '"]'); if (b) b.click(); return !!b }, [t, k]);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await wait(900) };
const run = async (t, btn) => { await ev(b => document.querySelector(b).click(), btn); for (let i = 0; i < 600 && await stage(t) !== 'res'; i++) await wait(500); await wait(2500) };
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await tab('alpen'); await step('alpen', 4); await ev(() => { const S = BW.SET; Object.assign(S.A, { when: 'day', dayOff: 1, days: 2 }); S.A.sites = ['hasle', 'thun']; S.A.step = 60 });
await run('alpen', '#a-run'); ok(await stage('alpen') === 'res', 'Alpen gerechnet');
await tab('gas'); await step('gas', 4); await ev(() => Object.assign(BW.SET.gas, { when: 'day', dayOff: 1, days: 2 }));
await run('gas', '#g-run'); ok(await stage('gas') === 'res', 'Gas gerechnet');
const SEL = { alpen: '#a-detail', gas: '#g-detail' };
const look = t => ev(([t, sel]) => { const s = document.querySelector('#t-' + t), f = s.querySelector(sel + ' .flprof'), vis = e => !!(e && e.getClientRects().length);
  if (!vis(f)) return { vis: false, has: !!f };
  const F = f.getBoundingClientRect(), S = s.getBoundingClientRect(), out = [];
  for (const e of f.querySelectorAll('*')) { if (!vis(e) || e.closest('.chartx') && e !== e.closest('.chartx') || e.closest('svg') || e.closest('[hidden]') || e.tagName === 'STYLE') continue; const r = e.getBoundingClientRect(); if (r.width < 1) continue; if (r.right > F.right + 1 || r.left < F.left - 1) out.push((e.className && String(e.className).slice(0, 20)) || e.tagName) }
  const svgOut = [...f.querySelectorAll('.chartx svg text')].filter(x => { const s = x.ownerSVGElement.getBoundingClientRect(), r = x.getBoundingClientRect(); return vis(x) && r.width > 0 && (r.right > s.right + 1 || r.left < s.left - 1) }).map(x => 'svg:' + x.textContent.slice(0, 15)); out.push(...svgOut);
  const over = [...f.querySelectorAll('.note,.row,.xlbar,h3')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1).map(e => String(e.className || e.tagName).slice(0, 20));
  const map = s.querySelector('.flmap').getBoundingClientRect(), list = s.querySelector(sel + ' .fl-air details[data-open="rdZone"]'), L = list && vis(list) ? list.getBoundingClientRect() : null, svg = f.querySelector('.chartx svg'), G = svg && svg.getBoundingClientRect();
  return { vis: true, out, over, inSec: F.right <= S.right + 1 && F.left >= S.left - 1, below: F.top >= map.bottom - 1, full: F.width >= S.width * 0.85, listBelow: L ? L.top >= F.bottom - 1 : null, svgH: G ? Math.round(G.height) : 0, edit: !!f.querySelector('[data-edmode]') } }, [t, SEL[t]]);
for (const [w, h] of [[1180, 820], [820, 1180], [390, 844]]) for (const dark of [true, false]) {
  await p.setViewportSize({ width: w, height: h }); await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); await wait(300);
  for (const t of ['alpen', 'gas']) { const nm = t + ' ' + w + ' ' + (dark ? 'dunkel' : 'hell');
    await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(500);
    const r6 = await look(t); ok(!r6.vis && r6.has, nm + ': Schritt 6 Trajektorie ohne Vertikalprofil');
    await step(t, 7); await wait(900);
    const r8 = await look(t);
    ok(r8.vis && r8.edit, nm + ': Schritt 8 Luftraum mit Vertikalprofil und «Fahrt bearbeiten»');
    ok(r8.vis && !r8.out.length && !r8.over.length && r8.inSec, nm + ': nichts ragt aus dem Profilblock' + (r8.out && r8.out.length ? ' (' + r8.out.slice(0, 4).join(', ') + ')' : '') + (r8.over && r8.over.length ? ' (überläuft: ' + r8.over.join(', ') + ')' : ''));
    ok(r8.vis && r8.below && r8.full, nm + ': Profil volle Breite unter der Karte');
    ok(r8.vis && r8.listBelow !== false && r8.svgH >= 280, nm + ': Luftraum-Liste darunter, Profil ' + r8.svgH + ' px hoch');
    if (SHOTS && (w !== 820)) { await ev(([t, sel]) => { const e = document.querySelector('#t-' + t + ' ' + sel + ' .flprof'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }, [t, SEL[t]]); await wait(300); await p.screenshot({ path: '/tmp/luftraum-profil-' + t + '-' + w + '-' + (dark ? 'dunkel' : 'hell') + '.png' }) } } }
/* «Fahrt anpassen» in Schritt 9 öffnet die Bearbeitung in Schritt 8 */
await p.setViewportSize({ width: 1180, height: 820 }); await tab('gas'); await step('gas', 8); await wait(400);
await ev(() => document.querySelector('#t-gas [data-fldec="go"]').click()); await wait(400);
const fe = await ev(() => { const b = document.querySelector('#t-gas [data-fledit]'); if (b) b.click(); return !!b }); await wait(600);
ok(fe && await stage('gas') === 'air' && (await look('gas')).vis, 'Gas: «Fahrt anpassen» in Schritt 9 → Schritt 8 mit Vertikalprofil');
await ev(() => { BW.SET.flDec = null; BW.saveSet() });
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Luftraum-Profil-Tests fehlgeschlagen' : 'alle ' + n + ' Luftraum-Profil-Tests bestanden'); process.exit(bad ? 1 : 0);
