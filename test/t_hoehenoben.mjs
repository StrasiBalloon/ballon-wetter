/* «Höhe durchgehen» bis ganz oben (Video David 1.1.2027, Weitfahrt ab Toblach): ab rund 14 000–15 500 ft bewegte sich die Bahn nicht mehr, weil das Windfeld der
   Weitfahrt bei 600 hPa (≈ 4200 m) endete und B.windF darüber den obersten Wert festhielt. Jetzt reicht das Feld bis 400 hPa (≈ 7200 m), und der Regler endet dort,
   wo das Feld eigene Daten hat. Geprüft im echten Chrome mit einem Testwind, der sich bis 7 km stetig mit der Höhe ändert (Tempo und Richtung):
   Feld hat 500 und 400 hPa; jede Stufe zwischen 4000 und 6500 m ergibt eine andere Bahn (anderer Endpunkt, andere Strecke, andere Richtung); der Regler reicht bis
   zur Höchsthöhe, aber nicht über die Daten hinaus; die gerechnete Fahrt nutzt oben den Wind von dort. Wetter erfunden (test/mock.js), Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_hoehenoben.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: 10 + z / 120, dir: (300 + z / 100) % 360 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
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

/* ---------- Einrichtung: Startplatz, Weitfahrt mit Höchsthöhe 6500 m rechnen ---------- */
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); await wait(1500);
await tab('weit'); await step('weit', 4); await wait(400);
await ev(() => { const S = BW.SET; Object.assign(S.far, { when: 'day', dayOff: 1, days: 2, mode: 'weit', maxAlt: 6500 }); BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') });
await ev(() => { const x = document.querySelector('#w-run'); if (x) x.click() });
for (let i = 0; i < 600 && await stage('weit') !== 'res'; i++) await wait(500);
await wait(2500);
const ready = await stage('weit') === 'res'; ok(ready, 'Weitfahrt mit Höchsthöhe 6500 m gerechnet');
if (ready) {
  /* 1) das Feld reicht bis 400 hPa */
  const f = await ev(() => { const m = BW.mapW, c = m.kwFan && m.kwFan(), F = c && c.F, G = F && F.blend ? F.blend[0].F : F, main = m.ov.lines.find(l => l.kw), p0 = main && main.pts[0]; if (!F || !p0) return null; const t = p0.t != null ? p0.t : main.t0, pT = G.gpl[G.gpl.length - 1];
    const sp = z => { const w = B.windF(F, p0.lat, p0.lon, z, t); return Math.hypot(w[0], w[1]) * 3.6 }; return { gpl: G.gpl.join(','), zTop: B.presZ(F, p0.lat, p0.lon, t, pT), s42: sp(4200), s55: sp(5500), s65: sp(6500), max: +m._kwUi.h.sl.max, min: +m._kwUi.h.sl.min, zMax: c.zMax } });
  ok(f && /(^|,)500(,|$)/.test(f.gpl) && /(^|,)400(,|$)/.test(f.gpl), 'Windfeld der Weitfahrt hat die Druckflächen 500 und 400 hPa (' + (f && f.gpl) + ')');
  ok(f && f.zTop > 6800 && f.s55 > f.s42 + 6 && f.s65 > f.s55 + 4, 'Wind im Feld ändert sich auch oben: ' + (f ? Math.round(f.s42) + ' km/h auf 4200 m, ' + Math.round(f.s55) + ' auf 5500 m, ' + Math.round(f.s65) + ' auf 6500 m (oberste Druckfläche auf ' + Math.round(f.zTop) + ' m)' : 'Feld fehlt'));
  ok(f && f.max >= 6400 && f.max <= Math.min(7000, f.zTop), 'Regler «Höhe durchgehen» reicht bis zur Höchsthöhe und nicht über die Daten hinaus (bis ' + (f && Math.round(f.max)) + ' m)');
  /* 2) jede Stufe eine andere Bahn – wie im Video Schritt für Schritt nach oben */
  const go = z => ev(z => { const m = BW.mapW, h = m._kwUi.h; h.sl.value = z; h.sl.dispatchEvent(new Event('input')); h.sl.dispatchEvent(new Event('change')); const L = m.ov.lines.find(l => l.kwh); return L ? { z: L.z, lat: L.e.lat, lon: L.e.lon, km: L.km, br: L.br, out: h.out.textContent, kurz: !!L.kurz } : null }, z);
  const Z = [3500, 4000, 4500, 5000, 5500, 6000, 6500], S = []; for (const z of Z) { S.push(await go(z)); await wait(150) }
  ok(S.every(x => x && !x.kurz), 'für jede Höhe von 3500 bis 6500 m erscheint eine vollständige Bahn');
  if (S.every(x => x)) { let same = 0, mono = true; const txt = []; for (let i = 1; i < S.length; i++) { const a = S[i - 1], b = S[i], d = Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 76); if (d < 3) same++; if (!(b.km > a.km + 1)) mono = false; txt.push(Math.round(b.z) + ' m: ' + Math.round(b.km) + ' km') }
    ok(!same, 'jede Stufe ergibt einen anderen Endpunkt, auch über 4200 m (' + txt.join(' · ') + ')');
    ok(mono, 'mit dem Testwind (oben schneller) wird die Strecke mit jeder Stufe länger');
    const d1 = ((S[6].br - S[2].br + 540) % 360) - 180; ok(Math.abs(d1) > 8, 'die Richtung dreht mit der Höhe weiter (4500 m → 6500 m: ' + Math.round(d1) + '°)');
    ok(new Set(S.map(x => x.out)).size === S.length, 'der Text unter dem Regler ändert sich mit jeder Höhe') }
  /* 3) die gerechnete Fahrt selbst nutzt oben den Wind von dort: sie steigt über 4200 m und ist schneller als der Wind auf 4200 m */
  const r = await ev(() => { const r = BWF.DETget('#w-detail'); if (!r) return null; const fl = r.path.filter(q => !q.desc), a = fl[0], b = fl[fl.length - 1], alt = q => q.alt != null ? q.alt : q.ft * 0.3048; let top = fl.filter(q => alt(q) > 5000), v = null; if (top.length > 2) { const x = top[0], y = top[top.length - 1]; v = B.dist(x.lat, x.lon, y.lat, y.lon) / Math.max(1e-6, (y.t - x.t) / 3600000) } return { max: Math.max(...r.path.map(alt)), v, n: top.length } });
  ok(r && r.max > 5000 && r.v > 50, 'die gerechnete Fahrt steigt auf ' + (r && Math.round(r.max)) + ' m und fährt dort mit ' + (r && r.v != null ? Math.round(r.v) : '–') + ' km/h (Wind auf 4200 m: ' + (f && Math.round(f.s42)) + ' km/h – vorher rechnete sie oben mit diesem Wert)');
}
ok(!ERR.length, 'keine Seitenfehler' + (ERR.length ? ': ' + ERR[0].slice(0, 200) : ''));
await br.close(); console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden (Höhe durchgehen bis oben)'); process.exit(bad ? 1 : 0);
