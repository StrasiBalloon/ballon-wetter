/* Dunkles Design lesbar: je Reiter und Seite (Handy 390 px, colorScheme 'dark') jedes sichtbare Textelement – Kontrast zwischen berechneter
   Schriftfarbe und dem tatsächlich dahinterliegenden Hintergrund (über die Vorfahren aufgelöst, transparente übersprungen, halbtransparente
   gemischt) mindestens 4.5:1, grosse Schrift (≥ 24 px oder fett ≥ 18.7 px) 3:1. Text über Bildern/Verläufen/Karten wird übersprungen (nicht berechenbar).
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_dark.mjs [--list] [--shots]
   Ursache der früheren Fehler (Mina, Verwaltung): fester heller Hintergrund, Schrift vom Design geerbt – genau das findet dieser Test. */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : 30, dir: 280 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const PORT = 8819, H = 'http://localhost:' + PORT, LIST = process.argv.includes('--list'), SHOTS = process.argv.includes('--shots'); let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: 'dark', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss());
/* im Browser: Kontrast je sichtbarem Textknoten */
const scan = root => p.evaluate(root => {
  const rgba = s => { const c = String(s).match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); if (c) return [c[1] * 255, c[2] * 255, c[3] * 255, c[4] == null ? 1 : +c[4]]; const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [a[0], a[1], a[2], a.length > 3 ? a[3] : 1] };
  const mix = (f, b) => [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
  /* Hintergrund: Schichten von innen nach aussen sammeln bis deckend; Bild/Verlauf/Karte → nicht berechenbar (null) */
  const bgOf = el => { const L = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; if (e.matches('canvas,video,img,.leaflet-container,.map,[class*="map"]') && e !== el) { if (e.tagName === 'CANVAS' || /leaflet|map/.test(e.className)) return null }
      const c = rgba(cs.backgroundColor); if (c && c[3] > 0) { L.push(c); if (c[3] >= 0.999) break } }
    let b = [255, 255, 255, 1]; const root = rgba(getComputedStyle(document.documentElement).backgroundColor); if (root && root[3] > 0.99 && !L.some(x => x[3] >= .999)) b = root; for (let i = L.length - 1; i >= 0; i--) b = mix(L[i], b); return b };
  const vis = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 };
  const out = [], seen = new Set(), base = document.querySelector(root) || document.body, w = document.createTreeWalker(base, 4); let x;
  while ((x = w.nextNode())) { const el = x.parentElement; if (!el || seen.has(el) || !x.nodeValue.trim() || !/[A-Za-z0-9ÄÖÜäöü]/.test(x.nodeValue)) continue; seen.add(el);
    if (el.closest('script,style,svg,noscript,option,.leaflet-control-attribution,[aria-hidden="true"]') || !vis(el)) continue;
    const cs = getComputedStyle(el), bg = bgOf(el); if (!bg) continue; let fg = rgba(cs.color); if (!fg) continue; fg = mix(fg, bg);
    const fs = parseFloat(cs.fontSize), big = fs >= 24 || (+cs.fontWeight >= 700 && fs >= 18.66), need = big ? 3 : 4.5, r = ratio(fg, bg);
    if (r < need - 0.01) { const path = []; for (let e = el; e && e !== document.body && path.length < 4; e = e.parentElement) path.unshift(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
      out.push({ t: x.nodeValue.trim().slice(0, 50), r: Math.round(r * 100) / 100, fg: cs.color, bg: 'rgb(' + bg.slice(0, 3).map(Math.round).join(',') + ')', path: path.join(' > ') }) } }
  return out }, root);
const report = (name, L) => { ok(!L.length, name + ': ' + (L.length ? L.length + ' Textstellen unter 4.5:1 – ' + L.slice(0, 4).map(x => '«' + x.t + '» ' + x.r + ' (' + x.path + ')').join(' | ') : 'alle Texte lesbar'));
  if (LIST && L.length) L.forEach(x => console.log('   ', x.r, x.fg, 'auf', x.bg, '«' + x.t + '»', x.path)) };
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(9000);
await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplatz (öffentlicher Ort) per Import, damit Region mit Fenster, Trajektorien und Schichten-Baustein geprüft wird */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); for (let i = 0; i < 240 && !(await p.evaluate(() => { const c = window.BW && window.BW.trajCtx && window.BW.trajCtx(); return !!(c && c.avail.length && document.querySelector('#r-lay svg')) })); i++) await p.waitForTimeout(500);
ok(!!(await p.$('#r-lay svg')), 'Region mit Schichten-Baustein geladen');
ok(await p.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), 'dunkles Design aktiv');
const TABS = ['region', 'ziel', 'wetter', 'alpen', 'weit', 'eco', 'gas', 'nach', 'lift', 'live', 'setup'];
for (const t of TABS) {
  await p.evaluate(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(t === 'region' ? 2500 : 1500);
  /* alle Assistenten-Schritte und Aufklapper zeigen, damit auch verborgene Teile geprüft werden */
  await p.evaluate(() => { document.querySelectorAll('section:not([hidden]) details').forEach(d => d.open = true) });
  report('Reiter ' + t, await scan('body'));
  if (SHOTS && ['region', 'lift', 'wetter', 'live'].includes(t)) await p.screenshot({ path: '/tmp/dunkel-' + t + '.png', fullPage: false });
  /* Assistenten: jeden Schritt einmal */
  const steps = await p.$$eval('section:not([hidden]) [data-wz] .wzst', b => b.length);
  for (let i = 1; i < steps; i++) { await p.evaluate(i => { const b = [...document.querySelectorAll('section:not([hidden]) [data-wz] .wzst')][i]; if (b) b.click() }, i); await p.waitForTimeout(200); const L = await scan('body'); if (L.length) report('Reiter ' + t + ' Schritt ' + (i + 1), L) }
}
/* Geführter Ablauf: Ergebnis-Stufe der Region (Fenster, Karte, Fortschrittsleiste, «Weiter → Wetter») und der eingefärbte Reiter Wetter mit Kopf und Registern */
await p.evaluate(() => { const b = document.querySelector('#tabs button[data-tab="region"]'); if (b) b.click() }); await p.waitForTimeout(1500);
await p.evaluate(() => { if (window.BWFL) window.BWFL.go('region', 'res') }); await p.waitForTimeout(600);
ok(await p.evaluate(() => document.querySelector('#t-region').dataset.stage === 'res'), 'Region: Ergebnis-Stufe');
report('Region Ergebnis', await scan('#t-region'));
await p.evaluate(() => { const w = document.querySelector('#r-wins .win:not(.sel)'); if (w) w.click() }); await p.waitForTimeout(600);
await p.evaluate(() => document.querySelector('#t-region [data-flnav] [data-flgo="wx"]').click()); await p.waitForTimeout(2000);
const wxc = await p.evaluate(() => document.querySelector('#tabs button[data-tab="wetter"]').className);
ok(/wxl[012]/.test(wxc), 'Reiter Wetter eingefärbt (' + wxc + ')');
report('Reiter Wetter eingefärbt (Knopf)', await scan('#tabs'));
for (const r of await p.$$eval('#wx-reg [data-wxr]', b => b.map(x => x.dataset.wxr))) { await p.evaluate(r => document.querySelector('#wx-reg [data-wxr="' + r + '"]').click(), r); await p.waitForTimeout(700); await p.evaluate(() => document.querySelectorAll('#t-wetter details').forEach(d => d.open = true)); report('Wetter Register ' + r, await scan('#t-wetter')) }
if (SHOTS) await p.screenshot({ path: '/tmp/dunkel-wetter-fahrt.png' });
/* Rückmeldung */
await p.evaluate(() => window.BWFB && window.BWFB.open()); await p.waitForTimeout(400); report('Rückmeldung', await scan('#fbbox')); await p.evaluate(() => window.BWFB && window.BWFB.close());
/* Konto-Menü */
await p.evaluate(() => { const b = document.querySelector('#acct-ic'); if (b) b.click() }); await p.waitForTimeout(300); report('Konto-Menü', await scan('#acct')); await p.keyboard.press('Escape');
/* weitere Seiten */
for (const pg of ['profil.html', 'abo.html', 'fahrten.html', 'track.html', 'team.html', 'hilfe.html', 'de/', 'en/', 'fr/', 'datenschutz.html', 'agb.html', 'impressum.html']) {
  await p.goto(H + '/' + pg); await p.waitForTimeout(2000); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
  report('Seite ' + pg, await scan('body')); if (SHOTS && pg === 'profil.html') await p.screenshot({ path: '/tmp/dunkel-profil.png' }) }
const c2 = await br.newContext({ colorScheme: 'dark', viewport: { width: 390, height: 844 } }), p2 = await c2.newPage(); await p2.goto(H + '/login.html'); await p2.waitForTimeout(1200);
{ const L = await p2.evaluate(() => 0); void L } await c2.close();
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Dunkel-Tests fehlgeschlagen' : 'alle ' + n + ' Dunkel-Tests bestanden'); process.exit(bad ? 1 : 0);
