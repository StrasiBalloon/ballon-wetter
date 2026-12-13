/* Live senden («▶ Live starten» im Reiter Live-Cockpit) im echten Browser gegen den lokalen Testserver (test/track_srv.mjs):
   GPS verweigert, kein genauer Fix, Erfolg mit Bestätigung des Servers, Seite im Hintergrund (pausiert → aufholen), Netz weg (Warteschlange → nachreichen),
   Nutzerprotokoll ohne Positionen. GPS ist eine Attrappe des Browsers (erfundene Orte). Aufruf: NODE_PATH=$(npm root -g) node test/t_livesend.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8796, H = 'http://localhost:' + PORT;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch();
const geo = { latitude: 46.9961, longitude: 7.6612, accuracy: 8 };
async function page(o) {
  const ctx = await br.newContext(Object.assign({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 420, height: 900 } }, o || {}));
  const p = await ctx.newPage(); await p.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); /* einmaliges Neuladen nach dem Übernehmen der Kontoeinstellungen hier unterdrücken (Rennen mit dem Test, nicht Gegenstand) */ sessionStorage.setItem('bwSyncRl', '1') } catch (e) {} });
  await p.goto(H + '/__login?u=thomas&to=%23live'); await p.waitForFunction(() => window.BWC && window.BWC.liveStart && window.BWK && window.BWK.me && window.BWK.me(), null, { timeout: 30000 });
  await p.evaluate(() => { const b = document.querySelector('#tabs button[data-tab="live"]'); if (b) b.click() }); await p.waitForSelector('#lv-go', { timeout: 15000 });
  return { ctx, p } }
const ulog = p => p.evaluate(() => (window.BWU ? window.BWU.BUF : []).filter(e => e.k === 'Live').map(e => e.d));
const smsg = p => p.evaluate(() => (document.querySelector('.lv-start') || {}).textContent || '');

/* 1 GPS verweigert */
{ const { ctx, p } = await page(); await ctx.clearPermissions(); await p.evaluate(() => { navigator.geolocation.watchPosition = (ok, err) => { setTimeout(() => err({ code: 1, message: 'denied' }), 50); return 7 }; navigator.geolocation.clearWatch = () => {} });
  await p.click('#lv-go'); await p.waitForFunction(() => /nicht gestartet/.test((document.querySelector('.lv-start') || {}).textContent || ''), null, { timeout: 40000 });
  const t = await smsg(p), L = await ulog(p);
  ok(/GPS nicht erlaubt – in den Einstellungen erlauben/.test(t) && L.some(x => /Start fehlgeschlagen · gps-erlaubnis/.test(x)), 'GPS verweigert: Klartext im Reiter, Protokoll «Start fehlgeschlagen · gps-erlaubnis»'); await ctx.close() }
/* 2 kein genauer Fix (Gerät ohne GPS, nur WLAN-Ortung ± 2 km) – wie ein Laptop */
{ const { ctx, p } = await page({ permissions: ['geolocation'], geolocation: Object.assign({}, geo, { accuracy: 2000 }) });
  await p.evaluate(() => { const o = window.BWC.liveStart; window.BWC.liveStart = a => o(Object.assign({}, a, { wait: 3000 })) });
  await p.click('#lv-go'); await p.waitForFunction(() => /nicht gestartet/.test((document.querySelector('.lv-start') || {}).textContent || ''), null, { timeout: 20000 });
  const t = await smsg(p), L = await ulog(p), list = await p.evaluate(async () => (await (await fetch('/api/track')).json()).rides.filter(r => /Thomas/.test(r.pilot || '') && r.status === 'live').length);
  ok(/Kein genauer GPS-Fix \(± 2000 m\)/.test(t) && L.some(x => /gps-ungenau/.test(x)) && list === 0, 'Kein genauer Fix: «Kein genauer GPS-Fix (± 2000 m)», keine Fahrt angelegt, Protokoll gps-ungenau'); await ctx.close() }
/* 3 Erfolg, Hintergrund, Netz weg */
{ const { ctx, p } = await page({ permissions: ['geolocation'], geolocation: geo });
  await p.click('#lv-go'); await p.waitForFunction(() => { const L = window.BWC.LV; return L.on && L.nAck > 0 }, null, { timeout: 40000 });
  const id = await p.evaluate(() => window.BWC.LV.ride), t = await smsg(p);
  const srvPts = await p.evaluate(async id => (await (await fetch('/api/track?ride=' + id)).json()).pts.length, id);
  const st = await p.evaluate(() => window.BWC.lvState());
  ok(id && srvPts >= 1 && st[0] === 'ok' && /^Sendet · letzter Punkt vor \d+ s · \d+ Punkte?/.test(st[1]) && /Bildschirm an lassen \(iPhone: kein Hintergrund-GPS im Browser\)/.test(t), 'Erfolg: Fahrt angelegt, Server bestätigt (' + srvPts + ' Punkt), Status «' + st[1] + '», einmaliger Hinweis beim Start');
  const inList = await p.evaluate(async id => (await (await fetch('/api/track')).json()).rides.some(r => r.id === id && r.status === 'live'), id);
  ok(inList, 'Die Fahrt erscheint in «Fahrt verfolgen» als live');
  /* Hintergrund */
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) });
  const sh = await p.evaluate(() => window.BWC.lvState());
  await ctx.setGeolocation({ latitude: 46.9962, longitude: 7.6614, accuracy: 8 }); await p.waitForTimeout(2600); await ctx.setGeolocation({ latitude: 46.9963, longitude: 7.6616, accuracy: 8 }); await p.waitForTimeout(600);
  const before = await p.evaluate(() => window.BWC.LV.nAck);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) });
  await p.waitForFunction(b => window.BWC.LV.nAck > b && !window.BWC.LV.q.length, before, { timeout: 14000 });
  ok(sh[0] === 'warn' && /^Pausiert: Seite im Hintergrund/.test(sh[1]), 'Hintergrund: Status «' + sh[1] + '»');
  ok((await ulog(p)).some(x => /Senden pausiert · Seite im Hintergrund/.test(x)) && (await ulog(p)).some(x => /Senden fortgesetzt · nach \d+ min · Warteschlange/.test(x)), 'Zurück: sofort aufgeholt (ohne den 15-s-Takt abzuwarten; bei «zu schnell» nach der Wartezeit des Servers), Pause und Fortsetzung im Protokoll');
  /* Netz weg */
  await ctx.setOffline(true); for (const d of [1, 2, 3]) { await ctx.setGeolocation({ latitude: 46.9963 + d * 0.0001, longitude: 7.6616 + d * 0.0002, accuracy: 8 }); await p.waitForTimeout(2300) }
  await p.evaluate(() => window.BWC.lvFlush()); const so = await p.evaluate(() => window.BWC.lvState()), q = await p.evaluate(() => window.BWC.LV.q.length);
  ok(so[0] === 'warn' && /^Offline – \d+ Punkte? in der Warteschlange$/.test(so[1]) && q >= 2, 'Netz weg: «' + so[1] + '»');
  await ctx.setOffline(false); await p.evaluate(() => window.BWC.lvFlush()); const q2 = await p.evaluate(() => window.BWC.LV.q.length), s2 = await p.evaluate(() => window.BWC.lvState());
  ok(q2 === 0 && s2[0] === 'ok' && (await ulog(p)).some(x => /^Offline · Warteschlange \d+/.test(x)) && (await ulog(p)).some(x => /^Wieder online/.test(x)), 'Netz zurück: Warteschlange nachgereicht, Status wieder «Sendet»');
  const L = await ulog(p);
  ok(L.some(x => /^Live gestartet · \w{6}$/.test(x)) && L.some(x => /^Erster Punkt angekommen/.test(x)) && !L.some(x => /\d+\.\d{3,}/.test(x)), 'Protokoll: «Live gestartet», «Erster Punkt angekommen» – ohne Positionen');
  const box = await p.evaluate(() => (document.querySelector('#ck-live') || {}).innerHTML || '');
  ok(/class="ck-lst ok"/.test(box) && /In Fahrt verfolgen öffnen/.test(box) && !/Bildschirm an ist/.test(box), 'Cockpit: kompakte Statuszeile mit Link «In Fahrt verfolgen öffnen», ohne Dauertext');
  p.on('dialog', d => d.accept()); await p.evaluate(() => window.BWC.liveEnd()); ok((await ulog(p)).some(x => /^Live beendet · \w{6} · \d+ Punkte/.test(x)), 'Protokoll: «Live beendet» mit Punktzahl');
  await ctx.close() }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Live-Sende-Tests fehlgeschlagen' : 'alle ' + n + ' Live-Sende-Tests bestanden'); process.exit(bad ? 1 : 0);
