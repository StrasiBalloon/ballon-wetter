/* Upgrade-Frage im Browser (Playwright gegen test/track_srv.mjs, /api/me für die Fälle umgebogen): Ende der Testphase → ruhiger Dialog höchstens einmal am Tag;
   letzte Tage der Testphase → kleiner Hinweis. Aufruf: NODE_PATH=$(npm root -g) node test/t_upgrade.mjs */
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url); const { chromium } = require('playwright');
const srv = spawn('node', [R + 'test/track_srv.mjs', '8799'], { stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch(); let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
for (const [nm, mode] of [['ask', 'std'], ['hint', 'trial']]) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'de-CH' }); const p = await ctx.newPage();
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}') } catch (e) {} });
  await ctx.route(/\/api\/me(\?.*)?$/, async r => { const res = await r.fetch(), j = await res.json();
    Object.assign(j, { admin: false, team: false, paid: false, intro: { pct: 20, pro: 63.2, full: 135.2 }, prices: { pro: { m: 9, y: 79 }, full: { m: 19, y: 169 } } });
    if (mode === 'std') Object.assign(j, { plan: 'std', trial: false, trialUntil: Date.now() - 864e5, tabs: ['region', 'lift', 'setup', 'nach'] }); else Object.assign(j, { plan: 'full', trial: true, until: Date.now() + 3.2 * 864e5, trialUntil: Date.now() + 3.2 * 864e5 });
    r.fulfill({ response: res, json: j }) });
  await p.goto('http://localhost:8799/__login?u=thomas'); await p.waitForTimeout(6000);
  const st = await p.evaluate(() => ({ ask: !!document.querySelector('#upask'), bar: (document.querySelector('#trialbar') || {}).textContent || '', txt: (document.querySelector('#upask') || {}).textContent || '' }));
  if (nm === 'ask') { ok(st.ask && /Deine Testphase ist vorbei/.test(st.txt) && /Daten und Fahrten bleiben/.test(st.txt) && /Nicht mehr dabei: (.*, )?Wetter(,|\.)/.test(st.txt) && /79 63\.20 im ersten Jahr/.test(st.txt) && /169 135\.20/.test(st.txt) && /Bei Startwiese bleiben/.test(st.txt) && /Aufwind \/ Höhenflug wählen/.test(st.txt), 'Startwiese ohne Zahlung: Dialog mit Rabatt, wegfallenden Reitern (Reiter «Wetter», bis 0f1d843 «Wetterkarte»), beiden Wegen');
    await p.click('#upask-stay'); const gone = await p.evaluate(() => !document.querySelector('#upask')); await p.reload(); await p.waitForTimeout(5000); ok(gone && !(await p.evaluate(() => !!document.querySelector('#upask'))), 'wegklickbar und höchstens einmal am Tag');
    ok(await p.evaluate(() => [...document.querySelectorAll('#acct-menu a')].some(a => /Upgrade: Aufwind \/ Höhenflug/.test(a.textContent))), 'dauerhaft ein kleiner Link im Konto-Menü') }
  else ok(!st.ask && /^Noch 4 Tage alles frei/.test(st.bar) && /20 % Willkommensrabatt/.test(st.bar), 'letzte Tage der Testphase: kleiner Hinweis, kein Dialog');
  await ctx.close() }
/* Aufwind: Gebirgsquerung nicht freigegeben (Weit ohne Toblach, Linie übers Hochgebirge erkannt), Alpen/Gas/Eco gesperrt */
{ const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'de-CH' }); const p = await ctx.newPage();
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}') } catch (e) {} });
  await ctx.route(/\/api\/me(\?.*)?$/, async r => { const res = await r.fetch(), j = await res.json(); Object.assign(j, { admin: false, team: false, plan: 'pro', trial: false, until: Date.now() + 20 * 864e5, tabs: ['region', 'lift', 'setup', 'nach', 'wetter', 'weit'] }); r.fulfill({ response: res, json: j }) });
  await p.goto('http://localhost:8799/__login?u=thomas'); await p.waitForTimeout(6000);
  const A = await p.evaluate(() => { const F = window.BWF, K = window.BWK, alps = [[46.95, 7.45], [46.6, 7.9], [46.45, 8.1], [46.3, 8.3], [46.0, 8.6], [45.6, 8.9]], flat = [[47.0, 7.6], [47.3, 7.9], [47.6, 8.2], [47.9, 8.5]];
    const html = (document.querySelector('[data-fprog]') || { innerHTML: '' }).innerHTML;
    return { al: K.allowed('alpen'), gas: K.allowed('gas'), weit: K.allowed('weit'), lock: F.alpLock(), x: F.mtnCross(alps.map(([lat, lon]) => ({ lat, lon }))), f: F.mtnCross(flat.map(([lat, lon]) => ({ lat, lon }))), tob: /toblach/.test(html) } });
  ok(!A.al && !A.gas && A.weit && A.lock, 'Aufwind: Alpen und Gas nicht frei, Weitfahrt frei');
  ok(A.x && !A.f, 'Linie Bern → Lago Maggiore als Gebirgsquerung erkannt, Linie im Mittelland nicht');
  ok(!A.tob, 'Weitfahrt-Programme ohne «Toblach»');
  await ctx.close() }
await br.close(); srv.kill(); console.log(bad ? bad + ' von ' + n + ' Upgrade-Tests fehlgeschlagen' : 'alle ' + n + ' Upgrade-Tests bestanden'); process.exit(bad ? 1 : 0);
