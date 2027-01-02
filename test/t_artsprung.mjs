/* Fehler vom 15.12.2026 (David, iPad quer): «Nachdem ich auf Art geklickt habe, ist er sofort auf Trajektorie gesprungen».
   Nachstellung wie auf dem iPad: Tablet quer 1180×820 mit Touch, Einrichtung erledigt, gespeicherte Wetterdaten vom Vortag (Speicher leer),
   langsames Netz – die Region lädt beim Öffnen von selbst. Wer währenddessen «Art» antippt, muss bei Schritt 1 bleiben.
   Weitere Fälle: Art in der Trajektorie, Art aus dem Reiter Wetter, Auto-Aktualisierung (wake) – nie ein Sprung von selbst.
   Einzig: Zeitraum → Rechnen (vom Nutzer ausgelöst) führt in die Trajektorie.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_artsprung.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: 'dark', viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
let SLOW = 0;
const reply = async (r, u) => { if (SLOW) await new Promise(z => setTimeout(z, SLOW)); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } };
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); return reply(r, u) });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return reply(r, u); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
const stage = () => ev(() => document.querySelector('#t-region').dataset.stage);
/* Antippen wie auf dem iPad (Touch, nicht Maus) */
const tap = async sel => { const l = p.locator(sel + ' >> visible=true').first(); await l.scrollIntoViewIfNeeded(); await l.tap() };
/* gespeicherte Wetterdaten leeren (wie am Morgen: die vom Vortag gelten nicht mehr) */
const clearWx = () => ev(async () => { for (const k of Object.keys(localStorage)) if (/^bw2c\|/.test(k)) localStorage.removeItem(k); await new Promise(z => { try { const q = indexedDB.deleteDatabase('bwom'); q.onsuccess = q.onerror = q.onblocked = () => z() } catch (e) { z() } }) });
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(4000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); await wait(6000);
ok(await stage() === 'art', 'Ausgangslage: Einrichtung erledigt, App startet bei «Art» (Wunsch David 07:47)');
await tap('#t-region [data-flart="region"]'); await wait(800); await ev(() => BWFL.go('region', 'res')); await wait(300);

/* A. Hauptfall (iPad am Morgen): Speicher leer, Netz langsam, «Art» antippen, solange die Region lädt */
await clearWx(); SLOW = 5000; await p.reload(); await wait(1500);
const loading = await ev(() => !(window.BW && BW.ST && BW.ST.surf));
await tap('#t-region [data-flbar] [data-fl9="0"]'); await wait(300);
const a0 = await stage(); await wait(9000);
ok(loading, 'A: Region lädt noch, als «Art» angetippt wird');
ok(a0 === 'art' && await stage() === 'art', 'A: «Art» während des Ladens angetippt – nach dem Laden noch Schritt 1 (war: ' + a0 + ' → ' + await stage() + ')');
ok(await ev(() => document.querySelectorAll('#t-region [data-flart]').length === 6), 'A: die sechs Art-Karten sind sichtbar (seit 2.1.2027 mit «Ziel»)');
SLOW = 0;
/* B. Art in der Trajektorie: bleibt bei Schritt 1, auch nach Auto-Aktualisierung (wake nach > 2 h) */
await tap('#t-region [data-flart="region"]'); await wait(800);
ok(await stage() === 'res', 'B: Art-Karte «Standardfahrt Region» gewählt – Trajektorie (Daten vorhanden)');
await tap('#t-region [data-flbar] [data-fl9="0"]'); await wait(500);
await ev(() => { BW.ST.surfAt = Date.now() - 3 * 3600000; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) }); await wait(5000);
ok(await stage() === 'art', 'B: «Art» angetippt, danach Auto-Aktualisierung der Region – bleibt bei Schritt 1');
/* C. aus dem Reiter Wetter auf «Art» */
await tap('#t-region [data-flart="region"]'); await wait(600);
await ev(() => { const w = document.querySelector('#t-region .win'); if (w) w.click() }); await wait(500);
await tap('#t-region [data-flgo="wx"]'); await wait(1200);
const wxOn = await ev(() => !document.querySelector('#t-wetter').hidden);
await tap('#wx-flbar [data-fl9="0"]'); await wait(4000);
ok(wxOn && await ev(() => !document.querySelector('#t-region').hidden) && await stage() === 'art', 'C: im Reiter Wetter «Art» angetippt – Region bei Schritt 1');
/* D. Schritt «Zeitraum» gewählt, dann Auto-Aktualisierung: kein Sprung */
await tap('#t-region [data-flbar] [data-fl9="4"]'); await wait(500);
const d0 = await stage();
await ev(() => { BW.ST.surfAt = Date.now() - 3 * 3600000; document.dispatchEvent(new Event('visibilitychange')) }); await wait(4000);
ok(d0 === 'in' && await stage() === 'in', 'D: Schritt «Zeitraum» gewählt, Auto-Aktualisierung – bleibt bei den Eingaben');
/* E. Karte «Ziel» (David 2.1.2027: «Es fehlt noch Ziel hier»): steht bei «Welche Fahrt planst du?» an zweiter Stelle und öffnet den Reiter «Ziel» */
await ev(() => BWFL.go('region', 'art')); await wait(500);
const zc = await ev(() => { const c = [...document.querySelectorAll('#t-region [data-flart]')], z = c.find(x => x.dataset.flart === 'ziel'), r = z && z.getBoundingClientRect(); return { order: c.map(x => x.dataset.flart).join(','), name: z && z.querySelector('b').textContent, txt: z && z.querySelector('span').textContent, ico: !!(z && z.querySelector('svg path')), h: r ? r.height : 0 } });
ok(zc.order === 'region,ziel,alpen,weit,eco,gas' && zc.name === 'Ziel' && /Landeort/.test(zc.txt) && zc.ico && zc.h >= 60, 'E: Karte «Ziel» steht in der Auswahl (' + zc.order + '): ' + zc.txt);
await tap('#t-region [data-flart="ziel"]'); await wait(900);
const ze = await ev(() => ({ hash: location.hash, ziel: !document.querySelector('#t-ziel').hidden, region: !document.querySelector('#t-region').hidden, on: (document.querySelector('#tabs button.on') || {}).dataset.tab, head: !!document.querySelector('#z-head') }));
ok(ze.hash === '#ziel' && ze.ziel && !ze.region && ze.on === 'ziel' && ze.head, 'E: ein Tipp auf die Karte öffnet den Reiter «Ziel»');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Art-Sprung-Tests fehlgeschlagen' : 'alle ' + n + ' Art-Sprung-Tests bestanden'); process.exit(bad ? 1 : 0);
