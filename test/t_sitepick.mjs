/* Schritt «Startplatz»: «auf der Karte wählen» öffnet eine Karte direkt im Schritt (Bug David 15.12.2026 14:35: Knopf schaltete auf «jetzt auf die Karte tippen …», aber keine Karte).
   Je Fahrreiter (Region, Alpen, Weit, Eco, Gas) bei 1180 und 390 px: Knopf → Karte sichtbar (Grösse, eigene Startplätze als Punkte) → Klick auf eine Stelle →
   Startplatz gesetzt (±0.01°), Karte zu → «Weiter →» führt zu «Eckdaten». Dazu: Klick auf einen eigenen Startplatz übernimmt ihn, Esc bricht ab.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_sitepick.mjs [--shots]   Bilder: /tmp/sitepick-<reiter>-<breite>.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1920, height: 1000 }, deviceScaleFactor: 1 });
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
const SHOTS = process.argv.includes('--shots');
const KEY = { region: 'reg', alpen: 'alp', weit: 'far', eco: 'eco', gas: 'gas' };
/* Region braucht geladene Startplätze */
await tab('region'); for (let i = 0; i < 60 && !(await ev(() => !!(BW.ST.surf && BW.ST.surf.length))); i++) await wait(500);
const near = k => ev(k => { const m = BWSITE.PM[k], h = m && m.host, r = h && h.getBoundingClientRect(); if (!r) return null; const S = []; (BW.SET.sites || []).forEach(f => S.push(f));
  /* Ziel: freie Stelle rechts unterhalb der Mitte, mindestens 30 px von jedem Punkt */
  for (let dx = 60; dx < r.width / 2 - 20; dx += 23) for (let dy = 30; dy < r.height / 2 - 20; dy += 19) { const x = r.width / 2 + dx, y = r.height / 2 + dy, q = m.inv(x, y);
    if ((m.ov.marks || []).every(mk => Math.hypot(m.X(mk.lon) - x, m.Y(mk.lat) - y) > 30)) return { x: r.left + x, y: r.top + y, lat: q.lat, lon: q.lon, w: r.width, h: r.height, marks: (m.ov.marks || []).length } } return null }, k);
for (const [w, h] of [[1180, 820], [390, 844]]) {
  await p.setViewportSize({ width: w, height: h }); await wait(300);
  for (const t of ['region', 'alpen', 'weit', 'eco', 'gas']) { const k = KEY[t], nm = t + ' ' + w;
    await tab(t); await ev(t => BWFL.go9(t, 2), t); await wait(700);
    const st0 = await ev(t => document.querySelector('#t-' + t).dataset.wzi, t);
    const btn = await ev(t => { const b = [...document.querySelectorAll('#t-' + t + ' [data-sbpick]')].find(x => x.getClientRects().length); if (b) b.click(); return !!b }, t);
    await wait(900);
    const mp = await ev(t => { const m = [...document.querySelectorAll('#t-' + t + ' .sbmap')].find(x => x.getClientRects().length); if (!m) return null; const r = m.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), cv: !!m.querySelector('canvas'), inView: r.top < innerHeight && r.bottom > 0 } }, t);
    ok(btn && st0 === '1' && mp && mp.cv && mp.w >= Math.min(300, w - 60) && mp.h >= 250, nm + ': Schritt Startplatz – Knopf öffnet Karte im Schritt (' + (mp ? mp.w + '×' + mp.h + ' px' : 'keine Karte') + ')');
    if (!mp) continue;
    const g = await near(k); ok(g && g.marks >= 1, nm + ': eigene Startplätze als Punkte auf der Karte (' + (g && g.marks) + ')');
    if (SHOTS) { await ev(t => { const m = [...document.querySelectorAll('#t-' + t + ' .sbmap')].find(x => x.getClientRects().length); m.scrollIntoView({ block: 'center' }) }, t); await wait(300); await p.screenshot({ path: '/tmp/sitepick-' + t + '-' + w + '.png' }) }
    const g2 = await near(k); await p.mouse.click(g2.x, g2.y); await wait(1800);
    const c = await ev(k => { const C = BW.PK[k].cur(); return C ? { lat: +C.lat, lon: +C.lon, n: C.n } : null }, k);
    ok(c && Math.abs(c.lat - g2.lat) <= 0.01 && Math.abs(c.lon - g2.lon) <= 0.01, nm + ': Klick setzt den Startplatz (' + (c ? c.lat.toFixed(4) + ', ' + c.lon.toFixed(4) + ' «' + c.n + '»' : '–') + ' statt ' + g2.lat.toFixed(4) + ', ' + g2.lon.toFixed(4) + ')');
    ok(await ev(t => ![...document.querySelectorAll('#t-' + t + ' .sbmap')].some(x => x.getClientRects().length), t), nm + ': Karte danach zu');
    if (t === 'gas') ok(await ev(() => BW.SET.gas.sites.includes('cust') && !!document.querySelector('#t-gas input[data-gsite="cust"]:checked')), nm + ': Gas: eigener Startplatz in der Liste angehakt');
    /* Esc bricht ab */
    await ev(t => [...document.querySelectorAll('#t-' + t + ' [data-sbpick]')].find(x => x.getClientRects().length).click(), t); await wait(500); await p.keyboard.press('Escape'); await wait(400);
    ok(await ev(t => ![...document.querySelectorAll('#t-' + t + ' .sbmap')].some(x => x.getClientRects().length), t), nm + ': Esc schliesst die Karte');
    /* Weiter */
    await ev(t => { const b = [...document.querySelectorAll('#t-' + t + ' [data-wz] [data-wzi]:not([hidden]) .wznav [data-wzgo]')].filter(x => x.getClientRects().length).pop(); if (b) b.click() }, t); await wait(600);
    ok(await ev(t => document.querySelector('#t-' + t).dataset.wzi, t) === '2', nm + ': «Weiter →» führt zu Eckdaten');
  } }
/* Antippen eines eigenen Startplatzes übernimmt ihn (Weit, 1180) */
await p.setViewportSize({ width: 1180, height: 820 }); await tab('weit'); await ev(() => BWFL.go9('weit', 2)); await wait(600);
await ev(() => [...document.querySelectorAll('#t-weit [data-sbpick]')].find(x => x.getClientRects().length).click()); await wait(900);
const sp = await ev(() => { const m = BWSITE.PM.far, r = m.host.getBoundingClientRect(), mk = (m.ov.marks || []).find(x => x.color === '#18864b' && m.X(x.lon) > 20 && m.X(x.lon) < r.width - 60 && m.Y(x.lat) > 20 && m.Y(x.lat) < r.height - 20); return mk ? { x: r.left + m.X(mk.lon) + 5, y: r.top + m.Y(mk.lat) + 4, lat: mk.lat, lon: mk.lon, n: mk.label } : null });
if (sp) { await p.mouse.click(sp.x, sp.y); await wait(1200) }
const cs = await ev(() => { const C = BW.PK.far.cur(); return C ? { lat: +C.lat, lon: +C.lon, n: C.n } : null });
ok(sp && cs && Math.abs(cs.lat - sp.lat) < 1e-4 && Math.abs(cs.lon - sp.lon) < 1e-4 && cs.n === sp.n, 'Antippen eines eigenen Startplatzes übernimmt ihn (' + (cs && cs.n) + ')');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Kartenwahl-Tests fehlgeschlagen' : 'alle ' + n + ' Kartenwahl-Tests bestanden'); process.exit(bad ? 1 : 0);
