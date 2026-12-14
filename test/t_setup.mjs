/* Einrichtung beim ersten Login (Mein Profil, geführt): neues Konto bekommt das Angebot (kein Zwang, «Später» einmal am Tag),
   Schritte Land → Einheiten (Vorschlag nach Land) → Startplatz → Ballon → Grenzen → fertig; Fortschritt gespeichert, wiederholbar;
   Grenzen in kt/NM eingegeben bleiben intern km/h und verschieben sich nicht durch Rundung; bestehendes Konto nur Hinweis.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_setup.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8813, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch();
async function dev(user, init) { const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
  await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|open-meteo/, r => r.abort());
  await ctx.route(/\/api\/get\?/, r => /elevation/.test(r.request().url()) ? r.fulfill({ json: { elevation: [512] } }) : r.fulfill({ status: 404, json: {} }));
  await ctx.addInitScript(o => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); for (const k in o) localStorage.setItem(k, o[k]) } }, init || {});
  const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await p.goto(H + '/__login?u=' + user); return { ctx, p } }
const S = p => p.evaluate(() => JSON.parse(localStorage.getItem('bw2set') || '{}'));
/* 1 neues Konto: Angebot, «Später» */
const A = await dev('thomas'); await A.p.waitForTimeout(6000);
ok(!!(await A.p.$('#ein-ask a[href="profil.html#einrichtung"]')), 'neues Konto: Angebot «Einrichten» mit Link');
await A.p.click('[data-einx="later"]'); await A.p.reload(); await A.p.waitForTimeout(6000); ok(!(await A.p.$('#ein-ask')), '«Später»: am selben Tag nicht nochmals');
/* 2 Ablauf */
await A.p.goto(H + '/profil.html#einrichtung'); await A.p.waitForTimeout(1500);
const vis = () => A.p.evaluate(() => [...document.querySelectorAll('main .card')].filter(c => !c.hidden).map(c => c.id).join(','));
ok((await vis()) === 'pf-main,p-reg' && /1\/7 · Land und Sprache/.test(await A.p.textContent('#ein-bar')), 'Schritt 1: Land und Sprache (nur diese Abschnitte sichtbar)');
await A.p.selectOption('#pf [name=land]', 'US'); await A.p.click('[data-ein="next"]'); await A.p.waitForTimeout(800);
let s = await S(A.p); ok((await vis()) === 'p-reg' && s.units && s.units.alt === 'ft' && s.units.wind === 'kt' && s.setup.step === 'units', 'Schritt 2: Einheiten mit Vorschlag für USA (ft/kt), Fortschritt gespeichert');
await A.p.click('[data-ein="next"]'); ok((await vis()) === 'startplaetze', 'Schritt 3: Startplatz');
await A.p.click('#ps-add'); await A.p.fill('#ps-q', '46.9, 7.4'); await A.p.waitForTimeout(500); await A.p.fill('#ps-n', 'Wiese'); await A.p.click('#ps-ok'); await A.p.click('[data-ein="next"]');
ok((await vis()) === 'ballone' && (await S(A.p)).sites.length === 1, 'Schritt 4: Ballon (Startplatz gespeichert)');
await A.p.reload(); await A.p.waitForTimeout(1500); ok((await vis()) === 'ballone', 'Neu laden: Einrichtung geht beim gespeicherten Schritt weiter');
await A.p.click('[data-ein="next"]'); ok((await vis()) === 'grenzen', 'Schritt 5: Grenzen');
const th0 = (await S(A.p)).th; const vals = await A.p.evaluate(() => [...document.querySelectorAll('[data-th]')].map(i => i.closest('label').textContent + '=' + i.value).join(' | '));
await A.p.fill('[data-th="wNo"]', '10'); await A.p.click('[data-ein="next"]'); await A.p.waitForTimeout(300); s = await S(A.p);
ok(/Wind grün bis \(kt\)=7\.6/.test(vals) && Math.abs(s.th.wNo - 18.5) < 0.05 && Object.keys(th0 || {}).every(k => k === 'wNo' || s.th[k] === th0[k]), 'Grenzen in kt angezeigt (14 km/h = 7.6 kt); nur das geänderte Feld gespeichert (10 kt = 18.5 km/h), Rest unverändert');
ok((await vis()) === 'stdfahrt' && /6\/7 · Deine Standardfahrt/.test(await A.p.textContent('#ein-bar')), 'Schritt 6: Deine Standardfahrt (überspringbar)');
await A.p.click('[data-ein="skip"]'); await A.p.waitForTimeout(300); s = await S(A.p);
ok((await vis()) === 'ein-done' && s.setup.done > 0, 'Schritt 7: fertig, als erledigt gespeichert');
await A.p.goto(H + '/'); await A.p.waitForTimeout(6000); ok(!(await A.p.$('#ein-ask')) && !(await A.p.$('#ein-hint')), 'nach der Einrichtung kein Angebot mehr');
/* 3 wiederholbar */
await A.p.goto(H + '/profil.html'); await A.p.waitForTimeout(1200); await A.p.click('[data-ein="start"]'); ok((await vis()) === 'pf-main,p-reg', 'unter «Mein Profil» jederzeit wiederholbar');
/* 4 bestehendes Konto: nur Hinweis */
const D = await dev('david', { bw2set: JSON.stringify({ wald: [47.16, 7.76] }) }); await D.p.waitForTimeout(6000);
ok(!(await D.p.$('#ein-ask')) && !!(await D.p.$('#ein-hint')), 'bestehendes Konto: kein Dialog, nur ein Hinweis');
await D.p.click('#ein-hint button'); await D.p.reload(); await D.p.waitForTimeout(6000); ok(!(await D.p.$('#ein-hint')), 'Hinweis einmal weggeklickt bleibt weg');
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Einrichtungs-Tests fehlgeschlagen' : 'alle ' + n + ' Einrichtungs-Tests bestanden'); process.exit(bad ? 1 : 0);
