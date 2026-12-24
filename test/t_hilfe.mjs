/* Erster Besuch und Hilfe (David 24.12.2026): Willkommens-Fenster mit Wahl, Rundgang bis zum Ende, danach Angebot «erste Fahrt»;
   Knopf «Hilfe» in der Kopfzeile: Suche, häufige Fragen, Touren, Rückmeldung. Aufruf: NODE_PATH=$(npm root -g) node test/t_hilfe.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8793 + 37, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make(() => ({ sp: 8, dir: 250 }), { elev: () => 560 });
const br = await chromium.launch(), SHOTS = process.argv.includes('--shots');
async function dev(user, vp, init) { const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: vp || { width: 1280, height: 800 } });
  await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|ensemble|maptiler|swisstopo/, r => r.abort()); await ctx.route(/api\.open-meteo\.com/, r => r.fulfill({ json: M(r.request().url()) }));
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo\.com\/v1\/forecast/.test(u)) return r.fulfill({ json: M(u) }); return r.fulfill({ status: 404, json: {} }) });
  await ctx.addInitScript(o => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); for (const k in o) localStorage.setItem(k, o[k]) } }, Object.assign({ bwWelcome: '1', bw2set: JSON.stringify({ setup: { skipped: 1 } }) }, init || {}));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); await p.goto(H + '/__login?u=' + user); return { ctx, p, errs } }
/* 1 erster Besuch: Willkommen */
const A = await dev('fremd'); const p = A.p; await p.waitForSelector('.tour-wel', { timeout: 20000 });
ok(/Willkommen bei Balloon Manager/.test(await p.locator('.tour-welc h2').textContent()) && await p.locator('.tour-welc [data-w]').count() === 3, 'erster Besuch: Willkommen mit «Rundgang starten», «Gleich eine erste Fahrt rechnen», «Später»');
if (SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: '/tmp/hilfe-willkommen.png' }) }
await p.locator('.tour-welc [data-w=app]').click(); await p.waitForSelector('.tour-box h3');
ok(/Rundgang · 1 \/ \d+/.test(await p.locator('.tour-k').textContent()) && await p.locator('.tour-wel').count() === 0, 'Rundgang startet');
/* 2 Rundgang bis zum Ende: jeder Schritt zeigt auf etwas Sichtbares oder steht in der Mitte */
{ const seen = []; for (let i = 0; i < 14; i++) { await p.waitForFunction(() => { const b = document.querySelector('.tour-box h3'); return b && b.textContent }, null, { timeout: 8000 }).catch(() => {}); const t = await p.locator('.tour-box h3').textContent().catch(() => ''); if (!t) break; seen.push(t);
    if (SHOTS && /Hilfe|Schritt für Schritt/.test(t)) await p.screenshot({ path: '/tmp/hilfe-tour-' + seen.length + '.png' });
    const last = /Fertig/.test(await p.locator('.tour-box .pri').textContent()); await p.locator('.tour-box .pri').click(); await p.waitForTimeout(450); if (last) break }
  ok(seen.length >= 8 && seen[0] === 'Rundgang in 2 Minuten' && seen.includes('Die Reiter') && seen.includes('Schritt für Schritt') && seen.includes('Hilfe') && seen[seen.length - 1] === 'Los geht’s', 'Rundgang: ' + seen.join(' → '));
  await p.waitForSelector('.tour-offer', { timeout: 5000 }).catch(() => {});
  ok(await p.locator('.tour-box').count() === 0 && /erste Fahrt/.test(await p.locator('.tour-offer').textContent().catch(() => '')), 'nach dem Rundgang: Angebot «erste Fahrt rechnen»');
  await p.evaluate(() => document.querySelectorAll('.tour-offer').forEach(e => e.remove())) }
/* 3 zweiter Besuch: kein Willkommen mehr */
await p.reload(); await p.waitForTimeout(5000); ok(await p.locator('.tour-wel').count() === 0, 'zweiter Besuch: Willkommen kommt nicht wieder');
await p.evaluate(() => document.querySelectorAll('.tour-offer').forEach(e => e.remove()));
/* 4 Hilfe-Knopf in der Kopfzeile */
await p.waitForSelector('#help-fab'); await p.locator('#help-fab').click(); await p.waitForSelector('#help-pan');
ok(await p.locator('#help-pan .helpf').count() >= 10 && await p.locator('#help-pan [data-helptour=app]').count() === 1 && await p.locator('#help-pan .helpch .chip').count() >= 5 && await p.locator('#help-pan [data-fb]').count() === 1, 'Hilfe: häufige Fragen, «Rundgang», Touren je Reiter, Rückmeldung');
if (SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: '/tmp/hilfe-fenster.png' }) }
await p.locator('#help-q').fill('startplatz'); await p.waitForTimeout(200);
ok(/Wie lege ich einen Startplatz an/.test(await p.locator('#help-res').textContent()) && await p.locator('#help-res .helph').count() >= 1 && await p.locator('#help-top').isHidden(), 'Suche «startplatz»: Frage und passende Tour-Schritte');
await p.locator('#help-q').fill('qqqxyz'); await p.waitForTimeout(200); ok(/Nichts gefunden/.test(await p.locator('#help-res').textContent()), 'Suche ohne Treffer: Hinweis auf Rückmeldung');
await p.locator('#help-q').fill('ampel'); await p.waitForTimeout(200); await p.locator('#help-res .helpf summary').first().click();
ok(/Grün: innerhalb deiner Grenzwerte/.test(await p.locator('#help-res').textContent()), 'Frage aufklappen zeigt die Antwort');
await p.locator('#help-q').fill(''); await p.locator('#help-pan .helpch [data-helptour=lift]').click(); await p.waitForSelector('.tour-box h3', { timeout: 8000 });
ok(await p.locator('#help-pan').count() === 0 && /Tragkraft/.test(await p.locator('.tour-k').textContent()) && await p.evaluate(() => window.BWTOUR.cur()) === 'lift', 'Tour aus der Hilfe: wechselt zum Reiter Tragkraft und startet dort');
await p.keyboard.press('Escape');
/* 5 Konto-Menü, Esc, Rückmeldung */
await p.locator('#acct-ic').click(); await p.locator('#acct-menu [data-help]').click(); await p.waitForSelector('#help-pan'); await p.keyboard.press('Escape');
ok(await p.locator('#help-pan').count() === 0, 'Konto-Menü «Hilfe öffnen» öffnet die Hilfe, Esc schliesst');
await p.locator('#help-fab').click(); await p.locator('#help-pan [data-fb]').click(); await p.waitForTimeout(500);
ok(await p.locator('#help-pan').count() === 0 && await p.locator('#fb-txt').count() === 1, '«Rückmeldung» aus der Hilfe öffnet das Rückmelde-Fenster');
/* 6 Handy */
{ const B = await dev('thomas', { width: 390, height: 844 }, { bwTour: '{"off":1}' }); await B.p.waitForSelector('#help-fab', { timeout: 20000 }); await B.p.waitForTimeout(1500);
  const g = await B.p.evaluate(() => { const b = document.querySelector('#help-fab').getBoundingClientRect(); return { r: b.right, w: innerWidth, sw: document.documentElement.scrollWidth, t: getComputedStyle(document.querySelector('.helpt')).display } });
  ok(g.r <= g.w && g.sw <= g.w + 1 && g.t === 'none', 'Handy: Hilfe-Knopf (nur «?») passt in die Kopfzeile, nichts läuft über'); ok(await B.p.locator('.tour-wel').count() === 0, 'Tour abgeschaltet: kein Willkommen');
  await B.p.locator('#help-fab').click(); await B.p.waitForSelector('#help-pan'); const w = await B.p.evaluate(() => document.querySelector('.helpin').getBoundingClientRect().width); ok(w >= 380, 'Handy: Hilfe über die ganze Breite'); if (SHOTS) { await B.p.waitForTimeout(600); await B.p.screenshot({ path: '/tmp/hilfe-handy.png' }) } }
ok(!A.errs.length, 'keine Skriptfehler ' + A.errs.join(' | '));
await br.close(); srv.kill(); console.log(bad ? bad + ' von ' + n + ' Hilfe-Tests fehlgeschlagen' : 'alle ' + n + ' Hilfe-Tests bestanden'); process.exit(bad ? 1 : 0);
