/* «Fahrt verfolgen» als EINE Ansicht (Auftrag David 16.12.2026: «kein Fenster im Fenster – eine Seite mit Karte, ich klicke einen an, sehe wo er ist und seine Werte»).
   Prüft in Chrome gegen den Testserver test/track_srv.mjs (echte Functions, KV im Speicher, zwei Live-Fahrten mit TWO=1), Netz nach aussen gesperrt:
   - kein Modal/Dialog, kein iframe; Liste und Karte auf einer Seite (track.html und Reiter «Live-Cockpit» der App)
   - Antippen in der Liste und auf einen Ballon in der Karte wählt: Karte zentriert auf ihn, Kernzahlen erscheinen
   - Auswahl in der Adresse (track.html#ride=…, App #live&f=… – auch nach Neuladen, Zurück/Vor über Reitergrenzen), «Zurück» hebt sie auf
   - Leermeldung ohne Live-Fahrten (Liste und Karte)
   - Handy 390 px, Tablet 820/1180 px, Desktop 1440 px, hell und dunkel: Reihenfolge Karte → Werte → Liste bzw. Liste links, Karte rechts; kein waagrechter Überlauf
   - Abrufrhythmus: mit falscher Uhr 60 s – Liste und gewählte Fahrt je alle 15 s, keine Abrufe je Ballon; gleich wie die bisherige Fassung (aus git HEAD~ gemessen)
   Bilder: /tmp/verfolgen-<breite>-<hell|dunkel>.png (--shots), hilfe/track.jpg mit --hilfe.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_verfolgen.mjs [--shots] [--hilfe] */
import { spawn, execSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), HILFE = ARG.includes('--hilfe');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const PORT = 8833, H = 'http://localhost:' + PORT;
/* fester Port: ist er belegt, 60 s warten und nochmals */
async function serve() { for (let k = 0; k < 4; k++) { const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { TWO: '1' }) }); let err = '';
    const r = await new Promise(res => { srv.stdout.on('data', d => { if (/bereit/.test(String(d))) res(true) }); srv.stderr.on('data', d => { err += d; if (/EADDRINUSE/.test(err)) res(false) }); srv.on('exit', () => res(false)) });
    if (r) return srv; try { srv.kill() } catch (e) {} console.log('Port ' + PORT + ' belegt – warte 60 s'); await new Promise(r => setTimeout(r, 60000)) } throw new Error('kein Port') }
const srv = await serve(); process.on('exit', () => { try { srv.kill() } catch (e) {} });
const txt = async u => (await fetch(H + u)).text();
const LIVE = await txt('/__live'), VKEY = await txt('/__view');
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-background-networking', '--disable-component-update'] });
/* Kontext: Netz nur zum Testserver; zählt alle /api/-Abrufe */
async function context(o) { const ctx = await br.newContext(Object.assign({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, o || {}));
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {}
    /* Einrichtungs-Frage der App (gehört nicht zu dieser Ansicht) ausblenden */ addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#ein-ask{display:none!important}'; document.head.appendChild(s) }) });
  ctx.CALLS = []; ctx.OUT = [];
  await ctx.route(u => !u.href.startsWith(H), r => { ctx.OUT.push(r.request().url()); r.abort() });
  ctx.on('request', q => { const u = q.url(); if (u.startsWith(H + '/api/')) ctx.CALLS.push(q.method() + ' ' + u.slice(H.length)) });
  return ctx }
const vis = (p, s) => p.evaluate(s => { const e = document.querySelector(s); return !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') }, s);
const box = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top + scrollY, w: b.width, h: b.height } }, s);
const noModal = p => p.evaluate(() => ({ dlg: document.querySelectorAll('.tk-v [role=dialog],.tk-v [aria-modal],.tk-v dialog,.tk-dlg,.tk-shw,.tk-sheet').length + (document.querySelector('#tk-app') ? document.querySelectorAll('[role=dialog],[aria-modal],dialog').length : 0), ifr: document.querySelectorAll('#t-live iframe,#tk-app iframe').length, fixed: [...document.querySelectorAll('.tk-v *')].filter(e => getComputedStyle(e).position === 'fixed').length }));
const st = p => p.evaluate(() => window.BWTKV.state());
const near = (c, lat, lon, tol) => c && Math.abs(c.lat - lat) < tol && Math.abs(c.lon - lon) < tol;
const ERR = [];

/* ---------- 1 track.html, Desktop ---------- */
const ctx = await context(), p = await ctx.newPage(); p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
await p.goto(H + '/__login?u=thomas&to=track.html'); await p.waitForSelector('.tk-row'); await p.waitForTimeout(800);
{ const m = await noModal(p); ok(m.dlg === 0 && m.ifr === 0 && m.fixed === 0, 'track.html: kein Fenster, kein Dialog, kein iframe, nichts schwebt (' + JSON.stringify(m) + ')') }
ok(await vis(p, '.tk-side .tk-row') && await vis(p, '#tk-map canvas'), 'Liste und Karte auf derselben Seite');
{ const a = await box(p, '.tk-side'), b = await box(p, '#tk-map'); ok(a && b && a.x + a.w <= b.x + 1 && Math.abs(a.y - b.y) < 80 && b.w > 600, 'Desktop: Liste links (' + Math.round(a.w) + ' px), Karte rechts (' + Math.round(b.w) + ' px)') }
{ const s = await st(p); ok(s.sel === null && s.marks.length === 2, 'ohne Auswahl: alle Live-Ballone auf der Karte (' + s.marks.length + ')') }
{ const o = await p.evaluate(() => [...document.querySelectorAll('.tk-sec')].map(s => s.className.replace(/.*s-/, ''))); ok(o.join() === 'live,plan,done', 'Reihenfolge der Liste: Live, Geplant, Beendet (' + o.join() + ')') }
ok(await p.evaluate(() => /Tippe auf einen Ballon/.test(document.querySelector('#tk-det').textContent)), 'ohne Auswahl: Hinweis, wie man wählt');
/* Antippen in der Liste */
const pos = await p.evaluate(id => { const r = window.BWTKV.px(id); return r && { lat: r.lat, lon: r.lon } }, LIVE);
await p.click('.tk-row[data-rid="' + LIVE + '"] .tk-ra'); await p.waitForSelector('#tk-live'); await p.waitForTimeout(700);
ok(new URL(p.url()).hash === '#ride=' + LIVE, 'Auswahl in der Adresse: ' + new URL(p.url()).hash);
{ const s = await st(p); ok(s.sel === LIVE && near(s.c, pos.lat, pos.lon, 0.03) && s.s > 1000, 'Liste wählt: Karte zentriert auf den Ballon und zoomt (Mitte ' + s.c.lat.toFixed(3) + '/' + s.c.lon.toFixed(3) + ', Ballon ' + pos.lat.toFixed(3) + '/' + pos.lon.toFixed(3) + ', Massstab ' + Math.round(s.s) + ')') }
{ const k = await p.evaluate(() => [...document.querySelectorAll('#tk-nums small')].map(x => x.textContent)); ok(['Höhe', 'Fahrt', 'Richtung', 'Vario', 'Fahrzeit', 'Strecke', 'Letzte Meldung'].every(x => k.includes(x)), 'Kernzahlen: ' + k.join(', ')) }
{ const t0 = await p.evaluate(() => document.querySelector('#tk-nums [data-ago]').textContent); await p.waitForTimeout(2100); const t1 = await p.evaluate(() => document.querySelector('#tk-nums [data-ago]').textContent); ok(t0 !== t1, '«Letzte Meldung» tickt (' + t0 + ' → ' + t1 + ')') }
ok(await p.evaluate(() => ['plan', 'prof', 'bord'].every(k => document.querySelector('details.tk-fold[data-fold="' + k + '"]')) && /Modellvergleich/.test(document.querySelector('[data-fold=plan]').textContent)), 'Plan/Modellvergleich, Profile, Bordwerte einklappbar unter der Karte');
ok(await p.evaluate(() => !!document.querySelector('#tk-det [data-x=gpx]') && !!document.querySelector('#tk-det [data-x=kml]') && document.querySelectorAll('.tk-star').length > 0 && !!document.querySelector('.tk-row.sel')), 'GPX/KML, Sterne (Meine Piloten), markierte Zeile');
ok(await p.evaluate(() => !document.querySelector('#tk-leg').hidden), 'Legende der Linien unter der Karte');
{ const sel = await p.evaluate(() => document.querySelector('.tk-fold[data-fold=prof]').open); await p.click('.tk-fold[data-fold=prof] summary');
  await p.click('#tk-map .vm-ctl [data-z=i]'); await p.waitForTimeout(400); const z0 = (await st(p)).s, n0 = ctx.CALLS.filter(u => /ride=/.test(u)).length; await p.waitForTimeout(16000);
  ok(await p.evaluate(s => document.querySelector('.tk-fold[data-fold=prof]').open !== s, sel), 'Klappzustand bleibt nach der Live-Aktualisierung');
  ok(ctx.CALLS.filter(u => /ride=/.test(u)).length > n0 && Math.abs((await st(p)).s - z0) < 1, 'eigener Zoom bleibt nach der Live-Aktualisierung (Massstab ' + Math.round(z0) + ')') }
/* Zurück */
await p.goBack(); await p.waitForTimeout(600);
{ const s = await st(p); ok(s.sel === null && !(await vis(p, '#tk-live')) && s.marks.length === 2, '«Zurück» hebt die Auswahl auf, Karte zeigt wieder alle') }
/* Antippen auf der Karte */
const other = (await st(p)).marks.find(x => x !== LIVE);
{ const q = await p.evaluate(id => window.BWTKV.px(id), other); await p.mouse.click(q.x, q.y - 12); await p.waitForTimeout(1200);
  const s = await st(p); ok(s.sel === other && await vis(p, '#tk-live') && near(s.c, q.lat, q.lon, 0.03) && new URL(p.url()).hash === '#ride=' + other, 'Antippen eines Ballons in der Karte wählt ihn, Karte folgt (' + other + ')') }
ok(await p.evaluate(() => /Restballast/.test(document.querySelector('#tk-nums').textContent)), 'Gasballon: Restballast in den Kernzahlen');
{ const q = await p.evaluate(id => window.BWTKV.px(id), LIVE); ok(q, 'gewählt: andere Live-Ballone bleiben auf der Karte (zum Umschalten)') }
/* Verschieben der Karte wählt nicht */
{ await p.evaluate(() => window.BWTKV.select(null)); await p.waitForTimeout(500); const q = await p.evaluate(id => window.BWTKV.px(id), LIVE);
  await p.mouse.move(q.x, q.y - 12); await p.mouse.down(); await p.mouse.move(q.x + 60, q.y + 30, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(500);
  ok((await st(p)).sel === null, 'Karte verschieben ist kein Antippen') }
/* direkter Link */
await p.goto(H + '/track.html#ride=' + LIVE); await p.waitForSelector('#tk-live'); ok((await st(p)).sel === LIVE, 'Link track.html#ride=… öffnet die Fahrt gewählt');
/* Esc */
await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok((await st(p)).sel === null, 'Esc hebt die Auswahl auf');
/* Filter Meine Piloten */
await p.click('[data-filt=mine]'); await p.waitForTimeout(400);
{ const s = await st(p), rows = await p.evaluate(() => [...document.querySelectorAll('.tk-row')].map(r => r.dataset.rid)); ok(s.filt === 'mine' && s.marks.length >= 1 && rows.length >= 1, 'Filter «Meine Piloten»: Liste und Karte nur mit eigenen und gefolgten (' + rows.length + ' Zeilen, ' + s.marks.length + ' Ballone)') }
await p.click('[data-filt=all]'); await p.waitForTimeout(300);
/* Pilotenkarte (statt Blatt): eingebettet, kein Fenster */
if (await p.$('[data-pchip]')) { const live = await p.evaluate(() => { const c = document.querySelector('[data-pchip]'); const r = c.dataset.ride; c.click(); return r }); await p.waitForTimeout(800);
  if (live) ok((await st(p)).sel === live, 'Chip eines Live-Piloten wählt seine Fahrt'); else ok(await vis(p, '#tk-pp') && (await noModal(p)).dlg === 0, 'Chip: Pilotenkarte in der Liste, kein Fenster') }

/* ---------- 2 Ansichts-Link ---------- */
{ const c2 = await context(), q = await c2.newPage(); q.on('pageerror', e => ERR.push(String(e))); await q.goto(H + '/track.html#v=' + VKEY); await q.waitForSelector('#tk-live'); await q.waitForTimeout(600);
  ok(!(await vis(q, '.tk-side')) && await vis(q, '#tk-map canvas') && !(await q.$('.tk-star')) && !(await q.$('[data-desel]')) && (await noModal(q)).dlg === 0, 'Ansichts-Link: nur diese Fahrt, Karte und Werte, keine Liste, keine Sterne');
  ok(!c2.CALLS.some(u => /\/api\/track(\?|$)|\/api\/track\/push/.test(u.split(' ')[1])), 'Ansichts-Link ruft weder Liste noch Favoriten ab (' + [...new Set(c2.CALLS.map(u => u.split('?')[0]))].join(', ') + ')'); await c2.close() }

/* ---------- 3 App: Reiter Live-Cockpit ---------- */
const appTab = async (q, url) => { await q.goto(url); for (let i = 0; i < 40 && !(await vis(q, '#t-live .tk-v')); i++) await q.waitForTimeout(250); await q.waitForTimeout(800) };
{ const c3 = await context(), q = await c3.newPage(); q.on('pageerror', e => ERR.push(String(e))); q.on('dialog', d => d.dismiss());
  await q.goto(H + '/__login?u=thomas'); await q.waitForTimeout(2500); await q.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() }); await q.waitForTimeout(300);
  await appTab(q, H + '/#live&f=' + LIVE);
  { const m = await noModal(q); ok(await vis(q, '#t-live') && await vis(q, '#lv-frame .tk-v') && m.ifr === 0 && m.dlg === 0, 'App: «Fahrt verfolgen» direkt im Reiter, ohne iframe und ohne Fenster') }
  ok((await st(q)).sel === LIVE && await vis(q, '#tk-live'), 'App: Link /#live&f=… öffnet den Reiter mit der Fahrt gewählt (' + q.url().slice(H.length) + ')');
  await q.evaluate(() => document.querySelector('[data-desel]').click()); await q.waitForTimeout(500);
  ok((await st(q)).sel === null && /\/#live$/.test(q.url()), 'App: «Alle Ballone» hebt die Auswahl auf (' + q.url().slice(H.length) + ')');
  await q.click('#t-live .tk-row[data-rid="' + LIVE + '"] .tk-ra'); await q.waitForTimeout(800);
  ok((await st(q)).sel === LIVE && new URL(q.url()).hash === '#live&f=' + LIVE && await vis(q, '#t-live'), 'App: Tipp in der Liste → #live&f=…, Reiter bleibt');
  if (SHOTS) { await q.evaluate(() => document.querySelector('#lv-frame').scrollIntoView()); await q.waitForTimeout(400); await q.screenshot({ path: '/tmp/verfolgen-app.png' }) }
  await q.goBack(); await q.waitForTimeout(600); ok((await st(q)).sel === null && await vis(q, '#t-live'), 'App: «Zurück» hebt die Auswahl auf, Reiter bleibt');
  await q.click('#t-live .tk-row[data-rid="' + LIVE + '"] .tk-ra'); await q.waitForTimeout(600); await q.reload(); for (let i = 0; i < 40 && !(await vis(q, '#t-live .tk-v')); i++) await q.waitForTimeout(250); await q.waitForTimeout(800);
  ok(await vis(q, '#t-live') && (await st(q)).sel === LIVE && new URL(q.url()).hash === '#live&f=' + LIVE, 'App: Neuladen mit Auswahl: Reiter und Fahrt bleiben (' + q.url().slice(H.length) + ')');
  await q.evaluate(() => document.querySelector('#tabs button[data-tab="region"]').click()); await q.waitForTimeout(800); await q.goBack(); await q.waitForTimeout(1200);
  ok(await vis(q, '#t-live') && (await st(q)).sel === LIVE && new URL(q.url()).hash === '#live&f=' + LIVE, 'App: Zurück aus einem anderen Reiter: Live-Cockpit mit derselben Auswahl (' + q.url().slice(H.length) + ')');
  ok(await q.evaluate(() => !!document.querySelector('.pstep[data-go="#lv-frame"]') && !!document.querySelector('#lv-frame')), 'Schritte im Kopf des Reiters zeigen weiter auf #lv-frame');
  { const s = await q.evaluate(() => [...document.styleSheets].some(x => x.ownerNode && x.ownerNode.id === 'tk-css')); const leak = await q.evaluate(() => { const t = document.getElementById('tk-css').textContent; return t.split('\n').filter(l => !/^\s*(\.tk-v|@media|@keyframes|\/\*| \.tk-)/.test(l) && !/^\s*\}?\s*$/.test(l)) });
    ok(s && !leak.length, 'App: Stile nur unter .tk-v eingebettet (keine Änderung an index.html)' + (leak.length ? ' ' + leak[0].slice(0, 60) : '')) }
  await c3.close() }

/* ---------- 4 Leermeldung ---------- */
{ const c4 = await context(), q = await c4.newPage(); q.on('pageerror', e => ERR.push(String(e)));
  await c4.route(u => u.href.startsWith(H + '/api/track') && !/\/api\/track\//.test(u.pathname) && !/ride=/.test(u.search), r => r.fulfill({ json: { rides: [], me: 'x@example.org' } }));
  await q.goto(H + '/__login?u=thomas&to=track.html'); await q.waitForTimeout(1500);
  ok(await vis(q, '.s-live .tk-empty') && /Gerade ist niemand in der Luft/.test(await q.textContent('.s-live')), 'leer: Liste sagt «Gerade ist niemand in der Luft»');
  ok(await vis(q, '#tk-mn') && /Gerade ist niemand in der Luft/.test(await q.textContent('#tk-mn')) && (await st(q)).marks.length === 0 && await vis(q, '#tk-map canvas'), 'leer: klare Meldung unter der Karte, Karte bleibt sichtbar');
  await c4.close() }

/* ---------- 5 Abrufrhythmus: neu gegen bisher (falsche Uhr, 60 s) ---------- */
async function rhythm(old) { const c = await context(), q = await c.newPage();
  if (old) { const T = execSync('git -C ' + R + ' show HEAD:track.js').toString(), Hh = execSync('git -C ' + R + ' show HEAD:track.html').toString();
    await c.route(u => u.pathname === '/track.js', r => r.fulfill({ contentType: 'text/javascript', body: T })); await c.route(u => u.pathname === '/track.html', r => r.fulfill({ contentType: 'text/html', body: Hh })) }
  await q.clock.install(); await q.goto(H + '/__login?u=thomas&to=track.html%23ride=' + LIVE); await q.waitForSelector('#tk-live', { timeout: 15000 }); await q.waitForTimeout(500);
  c.CALLS.length = 0; await q.clock.runFor(60000); await q.waitForTimeout(800);
  const L = c.CALLS.filter(u => /^GET \/api\/track$/.test(u)).length, F = c.CALLS.filter(u => /^GET \/api\/track\?ride=/.test(u)).length, O = c.CALLS.filter(u => !/^GET \/api\/track(\?ride=|$)/.test(u));
  await c.close(); return { L, F, O } }
{ const a = await rhythm(true), b = await rhythm(false);
  console.log('     Abrufe in 60 s – bisher: Liste ' + a.L + ', Fahrt ' + a.F + ', andere ' + a.O.length + ' · neu: Liste ' + b.L + ', Fahrt ' + b.F + ', andere ' + b.O.length);
  ok(b.L <= a.L && b.F <= a.F && b.L >= 3 && b.F >= 3 && b.L <= 5 && b.F <= 5, 'Rhythmus unverändert: Liste und gewählte Fahrt je alle 15 s (neu ' + b.L + '/' + b.F + ', bisher ' + a.L + '/' + a.F + ')');
  ok(b.O.length === 0, 'keine Zusatzabrufe (je Ballon oder sonst) während der Live-Aktualisierung' + (b.O.length ? ': ' + b.O.join(', ') : '')) }

/* ---------- 6 Breiten, hell und dunkel ---------- */
for (const dark of [false, true]) for (const [w, h] of [[390, 844], [820, 1180], [1180, 820], [1440, 900]]) {
  const c = await context({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', isMobile: w < 500, hasTouch: w < 1200 }), q = await c.newPage(); q.on('pageerror', e => ERR.push(String(e)));
  await q.goto(H + '/__login?u=thomas&to=track.html%23ride=' + LIVE); await q.waitForSelector('#tk-live'); await q.waitForTimeout(900);
  const m = await box(q, '#tk-map'), d = await box(q, '#tk-det'), s = await box(q, '.tk-side'), ov = await q.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
  const tag = w + ' px ' + (dark ? 'dunkel' : 'hell');
  if (w < 900) ok(m.y < d.y && d.y < s.y && Math.abs(m.h - h / 2) < h * 0.12, tag + ': Karte oben (' + Math.round(m.h) + ' px ≈ halbe Höhe), darunter die Fahrt, darunter die Liste');
  else ok(s.x + s.w <= m.x + 1 && d.y > m.y && d.x >= m.x - 1, tag + ': Liste links, Karte rechts, Werte unter der Karte');
  ok(ov <= 1, tag + ': kein waagrechter Überlauf (' + ov + ')');
  if (w < 500) { await q.evaluate(() => { const r = document.querySelector('.tk-row:not(.sel) .tk-ra'); r.scrollIntoView() }); const id = await q.evaluate(() => document.querySelector('.tk-row:not(.sel)').dataset.rid); await q.tap('.tk-row[data-rid="' + id + '"] .tk-ra'); await q.waitForTimeout(1200);
    ok((await st(q)).sel === id && await q.evaluate(() => document.querySelector('.tk-main').getBoundingClientRect().top < 60), tag + ': Tipp in der Liste wählt und scrollt zur Karte'); await q.evaluate(id => window.BWTKV.select(id), LIVE); await q.waitForTimeout(900); await q.evaluate(() => scrollTo(0, 0)) }
  if (SHOTS) await q.screenshot({ path: '/tmp/verfolgen-' + w + '-' + (dark ? 'dunkel' : 'hell') + '.png', fullPage: w < 900 });
  if (HILFE && !dark && w === 1440) { await q.evaluate(() => document.querySelectorAll('.tk-fold').forEach(x => x.open = false)); await q.waitForTimeout(300); await q.screenshot({ path: R + 'hilfe/track.jpg', type: 'jpeg', quality: 72, clip: { x: 0, y: 0, width: 1440, height: 900 } }) }
  await c.close() }

ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
console.log('     Netz gesperrt: ' + ctx.OUT.length + ' Anfragen nach aussen abgefangen');
await ctx.close(); await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Verfolgen-Tests fehlgeschlagen' : 'alle ' + n + ' Verfolgen-Tests bestanden'); process.exit(bad ? 1 : 0);
