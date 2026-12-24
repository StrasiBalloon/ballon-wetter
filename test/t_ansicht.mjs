/* Ansicht und Bedienung (Nachtprüfung Bereich A): Fehler, die nur im Browser sichtbar sind.
   A-01 Weitfahrt-Ballonauswahl gefüllt · A-05 lb-Anzeige auch für Zahlen in <b> · A-15 «?»-Knopf frei · A-14 Tippflächen · A-23 Bewegung reduzieren.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt (NUR NACHGESTELLT). Aufruf: NODE_PATH=$(npm root -g) node test/t_ansicht.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : 30, dir: 280 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const PORT = 8961, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function page(o = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: o.vp || { width: 390, height: 844 }, isMobile: !!o.mobile, hasTouch: !!o.mobile, reducedMotion: o.reduced ? 'reduce' : 'no-preference', deviceScaleFactor: 1 });
  await ctx.addInitScript(ls => { if (sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); for (const k in ls) localStorage.setItem(k, ls[k]) }, o.ls || {});
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic/, r => r.abort());
  const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.errs = errs;
  await p.goto(H + '/__login?u=david'); await p.waitForURL(u => !/__login/.test(String(u))); await p.waitForSelector('#tabs button[data-tab=region]'); await p.waitForTimeout(2500); return { ctx, p } }
const tab = (p, t) => p.evaluate(t => { const b = document.querySelector('#tabs button[data-tab=' + t + ']'); if (b) b.click(); else location.hash = t }, t);

/* A-01 Weitfahrt: Ballonauswahl beim ersten Öffnen gefüllt */
{ const { ctx, p } = await page(); await tab(p, 'weit'); await p.waitForTimeout(1500);
  const nW = await p.evaluate(() => document.querySelectorAll('#t-weit [data-ls=ball] option').length), nA = await (async () => { await tab(p, 'alpen'); await p.waitForTimeout(800); return p.evaluate(() => document.querySelectorAll('#t-alpen [data-ls=ball] option').length) })();
  ok(nW > 0 && nW === nA, 'A-01 Weitfahrt: Auswahl «Ballon» hat beim ersten Öffnen Optionen (' + nW + ', Alpen ' + nA + ')'); await ctx.close() }

/* A-05 Einheiten lb: Startgewicht im Assistenten (Zahl in <b>) und Tragkraft-Kopf ebenfalls in lb */
{ const { ctx, p } = await page({ ls: { bw2set: JSON.stringify({ units: { mass: 'lb', press: 'inHg' } }) } }); await tab(p, 'alpen'); await p.waitForTimeout(2000);
  const s = await p.evaluate(() => { const e = document.querySelector('#t-alpen .stepsum'); return e ? e.textContent : '' });
  const m = s.match(/Startgewicht ([\d']+) \/ ([\d']+) (\w+)/), num = x => +String(x).replace(/'/g, '');
  ok(!!m && m[3] === 'lb' && !/kg/.test(s) && num(m[1]) / num(m[2]) < 0.9 && num(m[1]) > 700, 'A-05 Assistent: «' + (m ? m[0] : s.slice(0, 80)) + '» – Startgewicht in lb, nicht kg neben lb');
  await tab(p, 'lift'); await p.waitForTimeout(1500); const L = await p.evaluate(() => (document.querySelector('#t-lift') || document.body).innerText);
  const m2 = L.match(/Startgewicht ([\d']+) \/ ([\d']+) (\w+)/); ok(!!m2 && m2[3] === 'lb' && num(m2[1]) > 700, 'A-05 Tragkraft-Kopf: «' + (m2 ? m2[0] : '–') + '»');
  ok(!/\d+\/[\d.]+ inHg/.test(L) || /[\d.]+\/[\d.]+ inHg/.test(L) && !/\b8[05]0\/[\d.]+ inHg/.test(L), 'A-19 «850/700 hPa» nicht halb umgerechnet');
  await ctx.close() }

/* A-15 «?»-Knopf liegt auf dem Desktop nicht über einem Schrittchip */
{ const { ctx, p } = await page({ vp: { width: 1366, height: 800 } }); const bad = [];
  for (const t of ['region', 'alpen', 'weit', 'eco', 'gas']) { await tab(p, t); await p.waitForTimeout(700);
    const o = await p.evaluate(t => { const s = document.querySelector('#t-' + t), q = s && s.querySelector('.tour-q'); if (!q) return 'kein ?'; const a = q.getBoundingClientRect();
      return [...s.querySelectorAll('.phead .psteps li')].some(li => { const b = li.getBoundingClientRect(); return b.width && !(b.right <= a.left || b.left >= a.right || b.bottom <= a.top || b.top >= a.bottom) }) ? 'überdeckt' : '' }, t); if (o) bad.push(t + ': ' + o) }
  ok(!bad.length, 'A-15 «?» überdeckt keinen Schrittchip (1366 px)' + (bad.length ? ' – ' + bad.join(', ') : '')); await ctx.close() }

/* A-14 Tippflächen der Schrittchips auf dem Handy ≥ 40 px; A-23 «Bewegung reduzieren»: Ladebalken-Szene ohne laufende Animation */
{ const { ctx, p } = await page({ mobile: true, reduced: true }); await tab(p, 'alpen'); await p.waitForTimeout(800);
  const h = await p.evaluate(() => [...document.querySelectorAll('#t-alpen [data-flbar] .wzst, #t-alpen .pstep')].filter(b => b.getClientRects().length).map(b => Math.round(b.getBoundingClientRect().height)));
  ok(h.length && Math.min(...h) >= 40, 'A-14 Schrittchips (geführter Ablauf) auf dem Handy mindestens 40 px hoch (' + h.join(', ') + ')');
  await tab(p, 'region'); await p.evaluate(() => { const b = document.querySelector('#t-region [data-reload],#reload,#r-reload'); if (b) b.click() }); await p.waitForTimeout(300);
  const an = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.bflight')).length);
  ok(an === 0, 'A-23 «Bewegung reduzieren»: keine laufende Animation in der Ladebalken-Szene (' + an + ')'); await ctx.close() }

/* A-21 Tutorial: in Alpen, Weit und Eco keine Schritte still weglassen (Gas unverändert, nur gemeldet) */
{ const { ctx, p } = await page(); const res = [];
  for (const t of ['alpen', 'weit', 'eco']) { await tab(p, t); await p.waitForTimeout(600);
    const r = await p.evaluate(async t => { const all = window.BWTOUR.T[t].length; window.BWTOUR.start(t); const seen = [];
      for (let i = 0; i < all + 2; i++) { await new Promise(r => setTimeout(r, 3600)); const k = document.querySelector('.tour-box .tour-k'), h = document.querySelector('.tour-box h3'); if (!k || !h) break; seen.push(h.textContent);
        const nx = document.querySelector('.tour-box [data-tg="1"]'); if (!nx) break; nx.click() } window.BWTOUR.close(); return { all, n: new Set(seen).size } }, t);
    res.push(t + ' ' + r.n + '/' + r.all); if (r.n !== r.all) res.bad = 1 }
  ok(!res.bad, 'A-21 Tutorial zeigt alle Schritte (' + res.join(', ') + ')'); await ctx.close() }

/* A-17 Sprachen: track, abo, fahrten und Bergwarnungen in Englisch */
{ const { ctx, p } = await page({ ls: { bwLang: 'en' } }); const txt = async (u, sel) => { await p.goto(H + u); await p.waitForTimeout(2500); return p.evaluate(s => (document.querySelector(s) || document.body).innerText, sel || 'body') };
  const f = await txt('/fahrten.html'), a = await txt('/abo.html'), t = await txt('/track.html'); await p.goto(H + '/#region'); await p.waitForTimeout(2500);
  /* Startplätze sind seit 3.0 je Konto und anfangs leer – für die Bergwarnungen die frühere Liste (mit Bergplätzen) einsetzen und neu rechnen */
  await p.evaluate(() => { const W = window.BW; W.SET.sites = (window.SITES_TPL_BLASER || []).map(x => ({ id: x.id, n: x.n, lat: x.lat, lon: x.lon, elev: x.elev0 != null ? x.elev0 : null, berg: x.g === 'Berg', fav: x.id === 'hasle' })); W.saveSet(); try { W.ST.surf = null; W.loadRegion() } catch (e) {} }); await p.waitForTimeout(6000); const r = await p.evaluate(() => document.querySelector('#t-region').textContent + document.querySelector('#t-wetter').textContent);
  const de = [[f, /Konto endgültig löschen|Überwachung ausschalten|Beobachtete Fahrten/], [a, /Paket wählen|Ein Monat gilt|undefined/], [t, /Archiv aller Fahrten|Pilot filtern/], [r, /ins Gebirge|Gleichmässiger Wind/]].map(([x, re]) => (x.match(re) || [''])[0]).filter(Boolean);
  ok(!de.length && /into the mountains|Steady wind/.test(r), 'A-17 en: Fahrten, Abo, Fahrt verfolgen, Bergwarnungen übersetzt' + (de.length ? ' – noch deutsch: ' + de.join(', ') : '')); await ctx.close() }

/* A-22 Fehlerzustände: verständlich, ohne Technik; ohne Netz sofort «kein Netz» statt Warten aufs Minutenbudget (NUR NACHGESTELLT: setOffline) */
{ const { ctx, p } = await page(); const r = await p.evaluate(() => ({ parse: BW.errText({ code: 'parse', message: 'Antwort enthielt keine Wetterdaten. Antwortform: {rawHtml:str(2)}' }), off: BW.errText({ code: 'offline', message: 'kein Netz' }), load: (document.querySelector('#stat') || {}).textContent || '' }));
  ok(!/Antwortform|rawHtml|\[parse\]/.test(r.parse) && /neu laden/.test(r.parse), 'A-22 leere Antwort: «' + r.parse.slice(0, 70) + ' …» ohne technische Antwortform');
  ok(!/Connector/.test(r.load), 'A-22 eigene Seite: keine Connector-Texte in der Statuszeile («' + r.load.slice(0, 60) + '»)');
  await ctx.setOffline(true); const t0 = Date.now(); const e = await p.evaluate(() => BW.om('https://api.open-meteo.com/v1/forecast?latitude=46.1&longitude=7.1&hourly=temperature_2m&t=' + Date.now()).then(() => null, e => ({ c: e && e.code, t: BW.errText(e) })));
  const st = await p.evaluate(() => (document.querySelector('#stat') || {}).textContent || '');
  ok(e && e.c === 'offline' && Date.now() - t0 < 3000 && /Kein Netz/.test(e.t) && !/Minutenbudget|Minutenlimit/.test(st), 'A-22 ohne Netz: sofort «' + (e ? e.t.slice(0, 40) : '–') + ' …», kein Minutenbudget (' + (Date.now() - t0) + ' ms)');
  await ctx.close() }

console.log(bad ? bad + ' von ' + n + ' Ansichts-Tests fehlgeschlagen' : 'alle ' + n + ' Ansichts-Tests bestanden'); await br.close(); process.exit(bad ? 1 : 0);
