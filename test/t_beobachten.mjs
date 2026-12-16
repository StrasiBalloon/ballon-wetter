/* «Fahrt beobachten» auch für Region (Auftrag David 16.12.2026, 07:07): Schritt 9 Entscheidung → Go → «Fahrt beobachten» → Meldung «wird beobachtet»
   im Schritt, Eintrag «Standardfahrt ab <Startplatz>, <Tag> <Fenster>» in «Meine Fahrten». Wetter erfunden (test/mock.js), Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_beobachten.mjs   Bild: /tmp/beobachten-region.png */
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

await tab('region');
for (let i = 0; i < 60 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' && !!document.querySelector('#r-sites') })); i++) await wait(500);
/* Windfeld geladen, Standardfahrt rechenbar */
let rn = null; for (let i = 0; i < 120; i++) { rn = await ev(() => { const r = BW.regionNow && BW.regionNow(); return r ? { ok: r.ok, why: r.why, title: r.title, n: (r.path || []).length } : null }); if (rn && rn.ok) break; await wait(500) }
ok(rn && rn.ok && /^Standardfahrt ab .+, \S+\. \d\d\.\d\d\. (Morgen|Abend)$/.test(rn.title), 'Region: Standardfahrt des gewählten Fensters gerechnet («' + (rn && (rn.title || rn.why)) + '»)');
ok(await ev(() => !!document.querySelector('#r-foot [data-tripsave="#r-foot"]') && !!document.getElementById('crew-r-foot')), 'Region: Knopf «Fahrt beobachten» bei der gewählten Fahrt (Schritt Trajektorie)');
await ev(() => BWFL.go('region', 'dec')); await wait(800);
ok(await ev(() => document.querySelector('#t-region').dataset.stage === 'dec' && !!document.querySelector('#t-region [data-fldec="go"]')), 'Region: Schritt 9 Entscheidung mit Go/No-Go');
ok(await ev(() => ![...document.querySelectorAll('#t-region [data-flpx]')].some(b => /beobachten/.test(b.textContent))), 'Region: vor «Go» kein «Fahrt beobachten»');
await p.locator('#t-region [data-fldec="go"]').click(); await wait(600);
const bx = p.locator('#t-region [data-flpx]', { hasText: 'Fahrt beobachten' });
ok(await bx.count() === 1 && /pri/.test(await bx.getAttribute('class') || ''), 'Region: nach «Go» erscheint «Fahrt beobachten» als weiterer Knopf');
await bx.click();
let msg = ''; for (let i = 0; i < 40; i++) { msg = await ev(() => { const m = document.querySelector('#t-region .fldecmsg'); return m ? m.textContent : '' }); if (/beobachtet|nicht|Keine/.test(msg)) break; await wait(300) }
ok(/wird beobachtet/.test(msg) && await ev(() => document.querySelector('#t-region').dataset.stage === 'dec'), 'Region: Meldung direkt im Schritt Entscheidung («' + msg.slice(0, 80) + '…»)');
await ev(() => { const e = document.querySelector('#t-region .fldec'); if (e) e.scrollIntoView({ block: 'start' }) }); await wait(300);
await p.screenshot({ path: '/tmp/beobachten-region.png' });
/* gespeichert: Art region, Fenster und Standardfahrt-Werte */
const tr = await ev(async () => (await (await fetch('/api/trips', { cache: 'no-store' })).json()).trips.filter(t => t.kind === 'region'));
ok(tr.length === 1 && tr[0].watch && tr[0].set.reg && ['am', 'pm'].includes(tr[0].set.reg.win) && tr[0].set.reg.dur > 0 && tr[0].set.std && tr[0].set.std.top > 0 && tr[0].site.g && tr[0].sum.ok && tr[0].path, 'Region: gespeichert mit Startplatz, Fenster, Dauer, Modell, Standardfahrt-Werten und Stand (' + (tr[0] ? tr[0].site.n + ' · ' + tr[0].set.reg.win + ' · ' + tr[0].set.reg.dur + ' min · ' + tr[0].set.reg.model : '–') + ')');
/* nach dem Beobachten: Link «In Meine Fahrten ansehen» (Auftrag David 16.12.2026) → Reiter «Meine Fahrten», Eintrag unter «Heute» oder «Beobachtet» */
ok(/In Meine Fahrten ansehen/.test(msg) && await ev(() => !!document.querySelector('#t-region .fldecmsg a[href="#fahrten"]')), 'Meldung mit Link «In Meine Fahrten ansehen»');
await p.locator('#t-region .fldecmsg a[href="#fahrten"]').click(); await wait(2500);
const li = await ev(() => ({ tab: !document.querySelector('#t-fahrten').hidden, h: (document.querySelector('#mf-heute') || {}).textContent || '', b: (document.querySelector('#mf-beob') || {}).textContent || '' }));
ok(rn && li.tab && (li.h.includes(rn.title) || li.b.includes(rn.title)), 'Meine Fahrten: Reiter offen, Eintrag «' + (rn && rn.title) + '» unter ' + (li.h.includes(rn && rn.title) ? '«Heute»' : '«Beobachtet»'));
await p.goto(H + '/fahrten.html'); await wait(3500);
ok(await ev(() => !document.querySelector('#t-fahrten').hidden && /#fahrten/.test(location.hash)), 'alte Seite fahrten.html leitet in den Reiter «Meine Fahrten» weiter');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Beobachten-Tests fehlgeschlagen' : 'alle ' + n + ' Beobachten-Tests bestanden'); process.exit(bad ? 1 : 0);
