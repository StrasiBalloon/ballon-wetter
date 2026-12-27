/* Vertikalprofil einer gespeicherten Standardfahrt (Meldung David 17.12.2026, iPad, «Was ist hier los mit dem Gelände», Lützelflüh → Zell LU, Höhe in ft, dunkel):
   a) Gelände-Hülle (B.terrMax) sieht nicht wie ein zweites Gelände aus: schraffiert, gestrichelt, in der Legende erklärt; das Gelände unter dem Fahrweg bleibt voll grün.
   b) Gespeicherter Fahrweg (BWP.enc, Meine Fahrten/Crew-Link) behält die Phasenwechsel (Ende tief, Ende Steigen, Ende oben) – nicht nur alle 10 min einen Punkt.
   c) Die Fahrlinie liegt im Bild nie unter dem Gelände unter dem Fahrweg.
   d) Höhe in ft: y-Achse glatt (2k, 4k … ft), keine zweite, umgerechnete Beschriftung («12'008 ft»).
   e) km-Beschriftung unter dem Streifen (und Zeit- und Höhenachse) im Dunkelmodus lesbar (Kontrast ≥ 4.5:1).
   f) «☀ SA hh:mm» steht über dem Profil (nicht über den Windfahnen).
   g) Sicherheit: tiefe Fahrt unter der Gelände-Hülle steht als Hinweis da (nicht «keine Hinweise»).
   Wind erfunden (konstant), Gelände echt (dem.json). Aufruf: NODE_PATH=$(npm root -g) node test/t_profilgelaende.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: 12, dir: 200 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: 'dark', viewport: { width: 1150, height: 820 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => r.fulfill({ status: 404, body: '{}' }));
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
for (let i = 0; i < 40 && !(await ev(() => !!(window.B && B.DEM && B.DEM.grids.length && window.BWF && BWF.profSvg && window.BWP))); i++) await wait(250);
/* Standardfahrt ab Lützelflüh, morgen 08:00 Ortszeit, Wind konstant aus 200° (Richtung Zell LU), Werte wie Davids Standard */
const S0 = await ev(() => {
  BW.SET.units = Object.assign({}, BW.SET.units, { alt: 'ft' }); U.set(BW.SET.units); U.watch(document.body);
  const d = new Date(Date.now() + 864e5), t0 = Date.parse(d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' }) + 'T08:00:00+01:00');
  const P = { lowMin: 22, lowAgl: 120, top: 2750, holdMin: 8, climb: 4.5, sink: 5.5 }, lat = 47.008, lon = 7.692, el = B.elev(lat, lon) || 585;
  const w = 12 / 3.6, a = 200 * Math.PI / 180, wind = () => [-w * Math.sin(a), -w * Math.cos(a)];
  const full = B.flight(wind, (x, y) => B.elev(x, y), lat, lon, el, t0, P).map(q => Object.assign({}, q, { t: t0 + q.min * 60000 }));
  const ph = []; for (let i = 1; i < full.length; i++) if (full[i].ph !== full[i - 1].ph) ph.push(full[i - 1].t);
  const pts = BWP.dec(BWP.enc({ path: full })), R0 = BWF.asRoute({ t0: pts[0].t, path: pts }, 'Standardfahrt Test', 'hot', { n: 'Lützelflüh', lat, lon });
  const box = document.createElement('div'); box.id = 'pg-test'; box.className = 'card'; box.style.cssText = 'position:relative;z-index:99999;margin:10px';
  box.innerHTML = '<div class="fl-air flprof"><div class="chartx xlwrap">' + BWF.profSvg(R0, null, []) + '</div></div>';
  document.body.prepend(box); window.scrollTo(0, 0);
  window.__R0 = R0; return { t0, ph, n: pts.length, nFull: full.length, safety: BWF.safety(R0, []).map(x => x[0] + ' ' + x[1]) } });
await wait(600);
/* b) Phasenwechsel im gespeicherten Fahrweg */
const T = await ev(() => window.__R0.path.map(q => q.t));
const near = t => T.some(x => Math.abs(x - t) <= 60000);
ok(S0.ph.length >= 3 && S0.ph.every(near), 'gespeicherter Fahrweg behält die Phasenwechsel (' + S0.n + ' von ' + S0.nFull + ' Punkten; ' + S0.ph.map(t => new Date(t).toISOString().slice(11, 16)).join(', ') + ' UTC)');
const G = await ev(() => {
  const s = document.querySelector('#pg-test svg'), num = a => a.trim().split(/\s+/).map(x => x.split(',').map(Number));
  const ln = [...s.querySelectorAll('polyline')].find(x => /Fahrweg/.test(x.textContent)), tg = [...s.querySelectorAll('polygon')].find(x => /^Gelände unter dem Fahrweg/.test(x.textContent.trim()));
  const L = ln ? num(ln.getAttribute('points')) : [], Tg = tg ? num(tg.getAttribute('points')).slice(1, -1) : [];
  const yAt = x => { for (let i = 1; i < L.length; i++) if (x <= L[i][0] + 1e-6) { const a = L[i - 1], b = L[i], f = b[0] > a[0] ? (x - a[0]) / (b[0] - a[0]) : 1; return a[1] + (b[1] - a[1]) * f } return L.length ? L[L.length - 1][1] : NaN };
  let worst = 0, wx = null; for (const q of Tg) { const d = yAt(q[0]) - q[1]; if (d > worst) { worst = d; wx = q[0] } }
  const hull = s.querySelector('polygon.phull'), pat = hull && /url\(#bmHull/.test(hull.getAttribute('fill')) && s.querySelector('pattern[id^="bmHull"]');
  const lg = (s.parentNode.querySelector('.proflg') || {}).textContent || '';
  const yl = [...s.querySelectorAll('text')].filter(t => +t.getAttribute('x') < 60).map(t => t.textContent.trim()).filter(Boolean);
  const kms = [...s.querySelectorAll('text')].filter(t => /^\d+ km$|^\d+k ft$|^\d\d:\d\d$/.test(t.textContent.trim()));
  const rgb = c => (String(c).match(/[\d.]+/g) || []).slice(0, 3).map(Number), lum = c => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] };
  let bg = null; for (let e = s.parentElement; e && !bg; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) bg = rgb(c) }
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
  const kr = kms.length ? Math.min(...kms.map(t => ratio(rgb(getComputedStyle(t).fill), bg))) : 0;
  const sky = s.querySelector('rect[fill^="url(#bmSky"]').getBoundingClientRect(), sa = [...s.querySelectorAll('text')].filter(t => /SA \d/.test(t.textContent)).map(t => t.getBoundingClientRect());
  return { worst, wx, hull: !!hull, pat: !!pat, dash: !!(hull && hull.getAttribute('stroke-dasharray')), lg, yl, km: kms.length, kr, bg, sa: sa.map(r => r.bottom <= sky.top + 1) } });
ok(G.hull && G.pat && G.dash, 'Gelände-Hülle schraffiert und gestrichelt (nicht wie ein zweites Gelände)');
ok(/schraffiert = Gelände-Hülle/.test(G.lg) && /Gelände unter dem Fahrweg/.test(G.lg), 'Legende erklärt Gelände und Gelände-Hülle');
ok(G.worst <= 1.5, 'Fahrlinie nie unter dem Gelände unter dem Fahrweg (grösste Unterschreitung ' + G.worst.toFixed(1) + ' px bei x=' + G.wx + ')');
const yft = G.yl.filter(t => /ft/.test(t));
ok(yft.length >= 4 && yft.every(t => /^\d+k ft$/.test(t)) && !G.yl.some(t => /\d'\d{3} ft|\d m$/.test(t)), 'y-Achse in ft glatt, ohne zweite Beschriftung (' + G.yl.join(' | ') + ')');
ok(G.km >= 2 && G.kr >= 4.5, 'km-, Zeit- und Höhenbeschriftung dunkel lesbar (' + G.km + ' Marken, Kontrast ' + G.kr.toFixed(2) + ':1 auf rgb(' + G.bg + '))');
ok(G.sa.length >= 1 && G.sa.every(Boolean), '«☀ SA» über dem Profil, nicht über den Windfahnen (' + G.sa.length + ')');
ok(S0.safety.some(x => /^0 Tief unter der Gelände-Hülle/.test(x)), 'Sicherheit nennt die tiefe Fahrt unter der Gelände-Hülle (' + S0.safety.join(' | ').slice(0, 160) + ')');
if (SHOTS) await p.screenshot({ path: '/tmp/profilgelaende.png' });
/* Farben nach Höhe und Füllung nach dem Nachladen des feinen Geländes (Meldung David 27.12.2026: nur noch Linien) – Weg Thun → Novara quer über die Alpen */
await ev(() => { const t0 = window.__R0.path[0].t, A = [46.75, 7.62], Z = [45.45, 8.62], path = Array.from({ length: 31 }, (_, i) => ({ t: t0 + i * 6e5, lat: A[0] + (Z[0] - A[0]) * i / 30, lon: A[1] + (Z[1] - A[1]) * i / 30, alt: i === 0 ? 600 : i === 30 ? 160 : 5200 }));
  const R1 = BWF.asRoute({ t0, path }, 'Alpen Test', 'hot', { n: 'Thun', lat: A[0], lon: A[1] }), b = document.createElement('div'); b.id = 'pg-alp'; b.className = 'card'; b.style.cssText = 'position:relative;z-index:99999;margin:10px;background:#fff'; b.innerHTML = '<div class="fl-air flprof"><div class="chartx xlwrap">' + BWF.profSvg(R1, null, []) + '</div></div>'; document.body.prepend(b); window.scrollTo(0, 0) });
const fill = () => ev(() => { const s = document.querySelector('#pg-alp svg'), bad = [...s.querySelectorAll('[fill^="url(#"]')].filter(e => !s.querySelector('[id="' + e.getAttribute('fill').slice(5, -1) + '"]')).length, g = s.querySelector('linearGradient[id^="bmTerr"]'); return { bad, C: [...g.querySelectorAll('stop')].map(x => x.getAttribute('stop-color') + ' ' + x.getAttribute('offset')) } });
const f1 = await fill(); await ev(() => window.dispatchEvent(new Event('bm-dem'))); await wait(300); const f2 = await fill();
ok(f1.bad === 0 && f2.bad === 0, 'Gelände bleibt gefüllt, auch nach dem Nachladen des feinen Geländes (fehlende Farben ' + f1.bad + '/' + f2.bad + ')');
{ const c = f2.C.map(x => x.split(' ')), o = +c[1][1]; ok(c.length === 4 && c[1][0] === c[0][0] && c[2][0] === c[3][0] && c[0][0] !== c[3][0] && c[1][1] === c[2][1] && o > 0.4 && o < 0.95, 'unter der Baumgrenze grün, darüber grau, klare Kante ' + JSON.stringify(f2.C)) }
ok(await ev(() => { const g = document.querySelector('#pg-alp .prock'); return !!g && g.querySelectorAll('path').length === 3 && g.querySelector('path').getAttribute('d').length > 200 }) && await ev(() => !document.querySelector('#pg-test .prock')), 'Felsen über der Baumgrenze angedeutet, im Mittelland keine');
if (SHOTS) await p.locator('#pg-alp').screenshot({ path: '/tmp/umbau-profil-alpen.png' });
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Profil-Gelände-Tests fehlgeschlagen' : 'alle ' + n + ' Profil-Gelände-Tests bestanden'); process.exit(bad ? 1 : 0);
