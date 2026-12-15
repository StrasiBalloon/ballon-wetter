/* Ergebnis-Ranglisten mit frei anpassbaren Spalten (Wunsch David 15.12.2026, 14:52; spalten.js, far.js rankCols).
   Standard # · Strecke · Dauer · Go/No-Go · Start · Landegebiet · Luftraum · Gas/Ballast (· km/kg); Zahnrad «Spalten»: ein/aus (# und Go/No-Go fest),
   Reihenfolge per Ziehen (Maus) und ↑/↓, Breite per Ziehen am Spaltenrand (Maus und Finger), gemerkt in SET.cols je Reiter (bleibt nach Neuladen),
   «Standard wiederherstellen»; keine Überläufe bei 390/1180/1920, hell und dunkel; ab 1180 px ohne waagrechtes Scrollen.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_spalten.mjs [--shots] [--tabs=eco,gas]
   Bilder (--shots): /tmp/spalten-<reiter>-<breite>-<hell|dunkel>.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TABS = (opt('tabs') || 'alpen,weit,eco,gas').split(',');
const HGT = { 390: 844, 820: 1180, 1180: 820, 1440: 900, 1920: 1000 };
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1920, height: 1000 }, deviceScaleFactor: 1, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/overpass/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(ovp(u)) }); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/.test(u.href), r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await wait(900) };
const step = (t, k) => ev(([t, k]) => { const b = document.querySelector('#t-' + t + ' [data-flbar] [data-fl9="' + k + '"]'); if (b) b.click(); else window.BWFL.go9(t, k); return true }, [t, k]);

/* ---------- Einrichtung: Startplätze, Region, dann die Fahrreiter rechnen ---------- */
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); await wait(1500);
const RUN = { alpen: '#a-run', weit: '#w-run', eco: '#e-run', gas: '#g-run' };
const READY = {};
for (const t of TABS) {
  if (t === 'region') {
    await tab('region');
    for (let i = 0; i < 60 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' && !!document.querySelector('#r-sites') })); i++) await wait(500);
  } else {
    await tab(t); await step(t, 4); await wait(400);
    await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle', 'thun']; S.A.step = 60 } if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'eco') { d(S.eco); S.eco.step = 60 } if (t === 'gas') d(S.gas) }, t);
    await ev(b => { const x = document.querySelector(b); if (x) x.click() }, RUN[t]);
    for (let i = 0; i < 600 && await stage(t) !== 'res'; i++) await wait(500);
  }
  await wait(2500);
  READY[t] = await stage(t) === 'res';
  ok(READY[t], t + ': gerechnet, Schritt 6 Trajektorie');
}


const STD = ['#', 'Strecke', 'Dauer', 'Go/No-Go', 'Start', 'Landegebiet', 'Luftraum'];
const hdr = t => ev(t => [...document.querySelectorAll('#t-' + t + ' table.top10 tr:first-child th')].filter(x => !x.hidden).map(x => x.textContent.trim()), t);
const cells = (t, k) => ev(([t, k]) => [...document.querySelectorAll('#t-' + t + ' table.top10 tr.clk:not([hidden])')].map(r => [...r.children].filter(x => !x.hidden).map(x => x.dataset.col || 'rk').indexOf(k)), [t, k]);
for (const t of TABS) { if (!READY[t]) continue; await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(800);
  const h = await hdr(t), gas = t === 'gas' ? 'Ballast reicht' : 'Gas reicht', exp = STD.concat([gas], t === 'eco' ? ['km/kg'] : []);
  ok(JSON.stringify(h) === JSON.stringify(exp), t + ': Standardreihenfolge ' + h.join(' · '));
  const c = await cells(t, 'dist'), d = await cells(t, 'dur');
  ok(c.length > 0 && c.every(i => i === 1) && d.every(i => i === 2), t + ': Strecke und Dauer in jeder Zeile an zweiter und dritter Stelle (' + c.length + ' Zeilen)');
  const ws = await ev(t => { const tb = document.querySelector('#t-' + t + ' table.top10'), r = tb.querySelector('tr.clk'); return [...r.children].map(x => (x.dataset.col || 'rk') + ':' + getComputedStyle(x).whiteSpace) }, t);
  ok(ws.every(x => /^(go|land):normal$/.test(x) || /:nowrap$/.test(x)) && ws.filter(x => /normal$/.test(x)).length === 2, t + ': nur Kurzgrund und Landegebiet brechen um (' + ws.join(' ') + ')');
}
/* Bedienung am Beispiel Eco (und Gas für Reiter-Trennung) */
const T0 = TABS.includes('eco') && READY.eco ? 'eco' : TABS.find(t => READY[t]);
await tab(T0); await ev(t => BWFL.go(t, 'res'), T0); await wait(800);
await ev(t => document.querySelector('#t-' + t + ' [data-colgear]').click(), T0); await wait(300);
const pan = await ev(t => { const p = document.querySelector('#t-' + t + ' .colpan'); if (!p) return null; return { li: [...p.querySelectorAll('li')].map(l => l.dataset.colk), dis: [...p.querySelectorAll('input[data-colvis]')].filter(i => i.disabled).map(i => i.dataset.colvis), up: p.querySelectorAll('[data-colmv][data-d="-1"]').length, grip: p.querySelectorAll('[data-colgrip]').length, reset: !!p.querySelector('[data-colreset]') } }, T0);
ok(pan && pan.li[0] === 'dist' && pan.up === pan.li.length && pan.grip === pan.li.length && pan.reset, T0 + ': Zahnrad «Spalten» öffnet die Liste mit Griff, ↑/↓ und «Standard wiederherstellen» (' + (pan ? pan.li.join(',') : '–') + ')');
ok(pan && JSON.stringify(pan.dis) === '["go"]' && !pan.li.includes('rk'), T0 + ': «Go/No-Go» nicht ausblendbar, «#» steht fest vorne');
/* Go/No-Go erzwungen abwählen: bleibt sichtbar */
await ev(t => { const i = document.querySelector('#t-' + t + ' input[data-colvis="go"]'); i.disabled = false; i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })) }, T0); await wait(200);
ok((await hdr(T0)).includes('Go/No-Go') && await ev(t => !((BW.SET.cols || {})[t] || {}).h || !BW.SET.cols[t].h.go, T0), T0 + ': Go/No-Go bleibt sichtbar, auch wenn das Häkchen erzwungen entfernt wird');
/* Ausblenden: Luftraum */
await ev(t => { const i = document.querySelector('#t-' + t + ' input[data-colvis="air"]'); i.click() }, T0); await wait(200);
ok(!(await hdr(T0)).includes('Luftraum'), T0 + ': «Luftraum» ausgeblendet');
/* Reihenfolge per ↑ (Touch-Weg): «Start» zwei nach vorne → vor Dauer… */
await ev(t => document.querySelector('#t-' + t + ' [data-colmv="start"][data-d="-1"]').click(), T0); await wait(150);
await ev(t => document.querySelector('#t-' + t + ' [data-colmv="start"][data-d="-1"]').click(), T0); await wait(150);
let h1 = await hdr(T0); ok(h1.indexOf('Start') === 2 && h1.indexOf('Dauer') === 3, T0 + ': ↑ verschiebt «Start» nach vorne (' + h1.join(' · ') + ')');
/* Reihenfolge per Ziehen am Griff (Maus): «Landegebiet» ganz nach oben */
await p.locator('#t-' + T0 + ' .collist').scrollIntoViewIfNeeded(); await wait(100);
{ const g = await p.locator('#t-' + T0 + ' [data-colgrip="land"]').boundingBox(), f = await p.locator('#t-' + T0 + ' .collist li').first().boundingBox();
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down(); await p.mouse.move(g.x + g.width / 2, f.y + 4, { steps: 8 }); await p.mouse.up(); await wait(250) }
h1 = await hdr(T0); ok(h1[1] === 'Landegebiet', T0 + ': Ziehen am Griff ordnet um (' + h1.join(' · ') + ')');
/* Breite per Ziehen am Spaltenrand (Maus): Strecke +60 px */
const wOf = k => ev(([t, k]) => { const x = document.querySelector('#t-' + t + ' table.top10 th[data-col="' + k + '"] .cc'); return x ? Math.round(x.getBoundingClientRect().width) : -1 }, [T0, k]);
const w0 = await wOf('dist');
{ await p.locator('#t-' + T0 + ' table.top10').scrollIntoViewIfNeeded(); await ev(() => window.scrollBy(0, -150)); await wait(150); const b = await p.locator('#t-' + T0 + ' th[data-col="dist"] .colrz').boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2, { steps: 6 }); await p.mouse.up(); await wait(250) }
const w1 = await wOf('dist'), wtd = await ev(t => { const x = document.querySelector('#t-' + t + ' table.top10 tr.clk td[data-col="dist"] .cc'); return Math.round(x.getBoundingClientRect().width) }, T0);
ok(Math.abs(w1 - w0 - 60) <= 3 && Math.abs(wtd - w1) <= 1, T0 + ': Breite «Strecke» mit der Maus gezogen: ' + w0 + ' → ' + w1 + ' px (Zellen ' + wtd + ' px)');
/* Breite per Finger (Touch-Ereignisse über CDP): Dauer +40 px */
const wd0 = await wOf('dur');
{ await p.locator('#t-' + T0 + ' table.top10').scrollIntoViewIfNeeded(); await ev(() => window.scrollBy(0, -150)); await wait(150); const b = await p.locator('#t-' + T0 + ' th[data-col="dur"] .colrz').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + k * 40 / 6, y }] }); await wait(30) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(250) }
const wd1 = await wOf('dur'); ok(Math.abs(wd1 - wd0 - 40) <= 4, T0 + ': Breite «Dauer» mit dem Finger gezogen: ' + wd0 + ' → ' + wd1 + ' px');
const S1 = await ev(t => JSON.stringify(BW.SET.cols[t]), T0); console.log('   SET.cols.' + T0 + ' =', S1);
/* anderer Reiter unberührt */
const other = TABS.find(t => t !== T0 && READY[t]);
if (other) ok(await ev(t => !(BW.SET.cols || {})[t], other), other + ': eigene Einstellung, von ' + T0 + ' unberührt');
/* Neuladen: Einstellungen bleiben (SET, gespeichert mit dem Konto) */
await p.reload(); await wait(2500); await tab(T0); await ev(t => BWFL.go(t, 'res'), T0); await wait(600);
const ensure = async t => { await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(600); if (await ev(t => !!document.querySelector('#t-' + t + ' table.top10'), t)) return;
  await step(t, 4); await wait(300); await ev(b => { const x = document.querySelector(b); if (x) x.click() }, RUN[t]); for (let i = 0; i < 600 && await stage(t) !== 'res'; i++) await wait(500); await wait(1500) };
for (const t of TABS) if (READY[t] && t !== T0) await ensure(t);
await ensure(T0);
const h2 = await hdr(T0), w2 = await wOf('dist'), wd2 = await wOf('dur');
ok(JSON.stringify(h2) === JSON.stringify(h1) && Math.abs(w2 - w1) <= 1 && Math.abs(wd2 - wd1) <= 1, T0 + ': nach dem Neuladen gleiche Spalten, Reihenfolge und Breiten (' + h2.join(' · ') + '; ' + w2 + '/' + wd2 + ' px)');
ok(await ev(t => JSON.stringify(BW.SET.cols[t]), T0) === S1, T0 + ': in den Einstellungen gespeichert (SET.cols)');
/* Standard wiederherstellen */
await ev(t => document.querySelector('#t-' + t + ' [data-colgear]').click(), T0); await wait(200);
await ev(t => document.querySelector('#t-' + t + ' [data-colreset]').click(), T0); await wait(250);
const h3 = await hdr(T0), w3 = await wOf('dist');
ok(JSON.stringify(h3) === JSON.stringify(STD.concat([T0 === 'gas' ? 'Ballast reicht' : 'Gas reicht'], T0 === 'eco' ? ['km/kg'] : [])) && Math.abs(w3 - w0) <= 2 && await ev(t => !(BW.SET.cols || {})[t], T0), T0 + ': «Standard wiederherstellen» – Reihenfolge, Sichtbarkeit und Breite wie zu Beginn (' + h3.join(' · ') + ')');
await ev(t => { const b = document.querySelector('#t-' + t + ' .colgear[aria-expanded="true"]'); if (b) b.click() }, T0); await wait(200);
/* Überläufe und Ansichten: 390 / 1180 / 1920, hell und dunkel */
for (const w of [1920, 1440, 1180, 390]) for (const dark of [false, true]) { await p.setViewportSize({ width: w, height: { 390: 844, 1180: 820, 1440: 900, 1920: 1000 }[w] }); await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); await wait(300);
  for (const t of TABS) { if (!READY[t]) continue; await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(700);
    const r = await ev(t => { const s = document.querySelector('#t-' + t), tw = s.querySelector('.fl-list .top10c .tw'), card = s.querySelector('.fl-list .top10c'); if (!tw || !card || !s.querySelector('table.top10 tr.clk:not([hidden])') || !s.querySelector('.colgear')) return null; const C = card.getBoundingClientRect(), g = s.querySelector('.colgear').getBoundingClientRect(), row = s.querySelector('table.top10 tr.clk:not([hidden])'), row2 = s.querySelector('table.top10 tr.clk:not([hidden]):not(.sel)') || row, go = row.querySelector('td.c-go'), rk = row.querySelector('td.c-rk');
      const out = [...card.querySelectorAll('*')].filter(e => e.getClientRects().length && !e.closest('.tw')).filter(e => { const r = e.getBoundingClientRect(); return r.right > C.right + 1 || r.left < C.left - 1 }).map(e => e.className || e.tagName).slice(0, 3);
      return { sw: tw.scrollWidth, cw: tw.clientWidth, doc: document.documentElement.scrollWidth <= innerWidth, out, gear: g.right <= C.right + 1, card: getComputedStyle(row).display === 'grid', goTop: go.getBoundingClientRect().top <= Math.min(...[...row.children].filter(x => x !== rk && x.getClientRects().length).map(x => x.getBoundingClientRect().top)) + 1, fg: getComputedStyle(row2.querySelector('td.c-dist')).color, bg: getComputedStyle(card).backgroundColor } }, t);
    const sc = t + ' · ' + w + ' ' + (dark ? 'dunkel' : 'hell');
    if (!r) { ok(false, sc + ': Rangliste mit Zahnrad sichtbar'); continue }
    if (w >= 1180) ok(r.sw <= r.cw + 2 && r.doc && !r.out.length && r.gear, sc + ': Tabelle passt in ihre Spalte, kein waagrechtes Scrollen (' + r.sw + '/' + r.cw + ' px)' + (r.out.length ? ' – ragt: ' + r.out.join(',') : ''));
    else ok(r.card && r.goTop && r.doc && !r.out.length && r.gear, sc + ': Kartenansicht, Go/No-Go oben, nichts ragt über');
    ok(r.fg !== r.bg, sc + ': Text sichtbar (Farbe ' + r.fg + ' auf ' + r.bg + ')');
    if (SHOTS && ['eco', 'gas'].includes(t) && [1920, 390].includes(w)) { if (w === 1920 && !dark) { await ev(t => document.querySelector('#t-' + t + ' [data-colgear]').click(), t); await wait(200) }
      await ev(t => { const e = document.querySelector('#t-' + t + ' .fl-list'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }, t); await wait(300); await p.screenshot({ path: '/tmp/spalten-' + t + '-' + w + '-' + (dark ? 'dunkel' : 'hell') + '.png' });
      await ev(t => { const b = document.querySelector('#t-' + t + ' .colgear[aria-expanded="true"]'); if (b) b.click() }, t); await wait(150) } } }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Spalten-Tests fehlgeschlagen' : 'alle ' + n + ' Spalten-Tests bestanden'); process.exit(bad ? 1 : 0);
