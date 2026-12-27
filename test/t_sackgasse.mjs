/* Keine Sackgasse am Startplatz (Meldung eines Piloten 26.12.2026: «Konnte die App nicht starten. Wenn es einen Fehler hat, kann man nicht weiterfahren.»).
   Nachgestellt im Browser (Android-Kennung, eigener Server test/track_srv.mjs hinter einem Zwischenserver, der auf Wunsch hängt):
   1 Rechnung schlägt fehl → Fehlerkasten mit «Nochmals rechnen» und «Cockpit ohne Plan», spätere Schritte führen dorthin; 2 Cockpit läuft ohne Rechnung;
   3 ein Fehler in einem Teil hält Aufzeichnung und übrige Anzeige nicht an; 4 Protokoll übersteht ein Funkloch; 5 hängendes Netz: App startet aus dem Speicher.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_sackgasse.mjs */
import http from 'node:http'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) }, wait = ms => new Promise(r => setTimeout(r, ms));
const P0 = 8978, P1 = 8979, H = 'http://localhost:' + P1, srv = spawn('node', [R + 'test/track_srv.mjs', String(P0)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
let hang = false; const LOG = []; const px = http.createServer((q, s) => { if (hang) return; const B = []; q.on('data', d => B.push(d)); q.on('end', () => { const b = Buffer.concat(B);
  if (q.url === '/api/log') { try { LOG.push(...JSON.parse(b).ev) } catch (e) {} s.writeHead(200, { 'content-type': 'application/json' }); return s.end('{"ok":true}') }
  if (/^\/api\/get\?/.test(q.url)) { const om = /open-meteo/.test(q.url); s.writeHead(om ? 400 : 404, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ error: true, reason: 'Testfehler der Wetterquelle' })) }
  const r = http.request({ port: P0, path: q.url, method: q.method, headers: q.headers }, x => { s.writeHead(x.statusCode, x.headers); x.pipe(s) }); r.on('error', () => { s.statusCode = 502; s.end() }); r.end(b) }) }).listen(P1);
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 EdgA/140.0.0.0';
async function open(sw) { const ctx = await br.newContext({ serviceWorkers: sw ? 'allow' : 'block', locale: 'de-CH', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA, geolocation: { latitude: 47.0, longitude: 7.65, accuracy: 8 }, permissions: ['geolocation'] });
  await ctx.addInitScript(() => { if (localStorage.getItem('__i')) return; localStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); localStorage.setItem('bw2set', '{"sites":[]}') });
  if (!sw) { await ctx.route(/^https:\/\//, r => /open-meteo/.test(r.request().url()) ? r.fulfill({ status: 400, json: { error: true, reason: 'Testfehler der Wetterquelle' } }) : r.abort()) }
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); p.on('dialog', d => d.dismiss());
  await p.goto(H + '/__login?u=fremd'); await p.waitForSelector('#tabs button[data-tab=region]', { timeout: 30000 }); await p.waitForTimeout(2500); return { ctx, p } }
const inView = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return false; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }, s);

{ const { ctx, p } = await open(false);
  await p.evaluate(() => document.querySelector('#tabs button[data-tab=weit]').click()); await p.waitForTimeout(1000);
  const step = async k => { await p.evaluate(k => document.querySelector('#t-weit [data-fl9="' + k + '"]').click(), k); await p.waitForTimeout(400) };
  await step(7); ok(await inView(p, '#t-weit .flneed'), 'Schritt «Luftraum» ohne Rechnung: Hinweis statt stummem Zurückspringen');
  await p.evaluate(() => { BW.SET.far.cust = { n: 'Testplatz', lat: 46.9585, lon: 7.465 }; return BWF.runWeit() }); await p.waitForTimeout(2500);
  const bx = await p.evaluate(() => { const b = document.querySelector('#t-weit .errbx'); return b ? { t: b.textContent, k: !!b.querySelector('[data-mfck=""]'), re: !!b.querySelector('[data-errre="#w-run"]') } : null });
  ok(bx && /Testfehler/.test(bx.t) && bx.k && bx.re, 'Rechnung fehlgeschlagen: Meldung mit «Nochmals rechnen» und «Cockpit ohne Plan»');
  for (const k of [5, 7, 8]) { await p.evaluate(() => scrollTo(0, 0)); await step(k); ok(await inView(p, '#t-weit .errbx'), 'Schritt ' + (k + 1) + ' nach dem Fehler: führt zum Fehlerkasten mit den Auswegen') }
  await p.click('#t-weit .errbx [data-mfck=""]'); await p.waitForTimeout(1500);
  for (let i = 1; i < 8; i++) { await ctx.setGeolocation({ latitude: 47 + i * 1e-4, longitude: 7.65 + i * 3e-4, accuracy: 8 }); await p.waitForTimeout(350) }
  const ck = () => p.evaluate(() => { const c = document.querySelector('#cockpit'); return { open: !!c && !c.hidden, gps: (document.querySelector('#ck-gps') || {}).textContent || '', rec: (document.querySelector('#ck-recst') || {}).textContent || '', n: BWC.S.rec ? BWC.S.rec.pts.length : 0, tiles: (document.querySelector('#ck-tiles') || {}).textContent || '' } });
  let c = await ck(); ok(c.open && /GPS ±/.test(c.gps) && /Bereit/.test(c.rec), 'Cockpit öffnet ohne Rechnung und ohne Wetterdaten: GPS da, bereit zur Aufzeichnung');
  /* Karte und Windtabelle absichtlich kaputt */
  await p.evaluate(() => { BWC.S.map = { setOverlay() { throw new Error('Test Karte') }, draw() { throw new Error('Test Karte') } }; document.querySelector('#ck-wind').remove(); Object.defineProperty(BWC.S, 'bands', { get() { throw new Error('Test Wind') }, set() {}, configurable: true }) });
  await p.evaluate(() => document.querySelector('#ck-recst [data-ck="rec"]').click()); await p.waitForTimeout(500);
  await p.evaluate(() => Object.defineProperty(BWC.S, 'bands', { value: {}, writable: true, configurable: true }));
  await p.evaluate(() => { window.BWLAY = { mount() { throw new Error('Test Schichten') } } });
  for (let i = 8; i < 16; i++) { await ctx.setGeolocation({ latitude: 47 + i * 1e-4, longitude: 7.65 + i * 6e-4, accuracy: 8 }); await p.waitForTimeout(900) }
  c = await ck(); ok(c.open && /Aufzeichnung läuft/.test(c.rec) && c.n >= 2, 'Fehler in Karte und Schichten: Aufzeichnung läuft weiter (' + c.n + ' Punkte)');
  /* Funkloch: Protokoll bleibt auf dem Gerät und kommt beim nächsten Öffnen mit */
  LOG.length = 0; await ctx.setOffline(true); await p.evaluate(() => { BWU.add('Fehler', 'Test Funkloch'); window.dispatchEvent(new Event('pagehide')) }); await p.waitForTimeout(500);
  const q = await p.evaluate(() => JSON.parse(localStorage.getItem('bwUlogQ') || 'null')); ok(q && q.ev.some(e => e.d === 'Test Funkloch') && !/@/.test(JSON.stringify(q.a)), 'ohne Netz: Protokoll bleibt auf dem Gerät (Konto nur als Fingerabdruck)');
  await ctx.setOffline(false); LOG.length = 0; await p.evaluate(() => { BWC.S.rec = null; BWC.S.arm = false; BWC.close() }); await p.reload(); await p.waitForTimeout(12000);
  ok(LOG.filter(e => e.d === 'Test Funkloch').length === 1 && !(await p.evaluate(() => localStorage.getItem('bwUlogQ'))), 'beim nächsten Öffnen einmal nachgereicht'); await ctx.close() }

{ const { ctx, p } = await open(true); /* die App meldet den Service-Worker nur über https an – im Test von Hand */ await p.evaluate(() => navigator.serviceWorker.register('/sw.js')); await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {});
  await p.reload(); await p.waitForTimeout(5000); hang = true; const t0 = Date.now(); p.reload({ waitUntil: 'commit', timeout: 60000 }).catch(() => {});
  let up = false; for (let i = 0; i < 50 && !up; i++) { await wait(500); up = await Promise.race([wait(3000).then(() => false), p.evaluate(t => performance.timeOrigin > t && !!(window.BWC && window.BWK && window.BWK.me && window.BWK.me()) && !!document.querySelector('#tabs button[data-tab=fahrten]'), t0 - 50).catch(() => false)]) }
  ok(up, 'hängendes Netz: App startet aus dem Gerätespeicher (nach ' + Math.round((Date.now() - t0) / 1000) + ' s)');
  if (up) { await p.evaluate(() => BWC.start({})); await p.waitForTimeout(1500); ok(await p.evaluate(() => !document.querySelector('#cockpit').hidden && /GPS ±/.test(document.querySelector('#ck-gps').textContent)), 'hängendes Netz: Cockpit ohne Plan läuft') } else ok(false, 'hängendes Netz: Cockpit ohne Plan läuft');
  hang = false; await ctx.close() }
await br.close(); px.closeAllConnections && px.closeAllConnections(); px.close();
console.log(bad ? bad + ' von ' + n + ' Sackgassen-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Sackgassen-Tests bestanden'); process.exit(bad ? 1 : 0);
