/* Karte mit zwei Fingern verschieben (David 27.12.2026: «bitte anders rum»): die Karte folgt den Fingern – nach unten ziehen zeigt weiter nördliches, nach rechts ziehen weiter westliches Gebiet.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_zweifinger.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e)));
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(4000);
const r = await p.evaluate(async () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:400px;z-index:99999'; document.body.append(d);
  const m = new VMap(d); m.fit({ minLat: 46.5, maxLat: 47.5, minLon: 7, maxLon: 8.4 }); const cv = m.cv, q = cv.getBoundingClientRect();
  const T = (id, x, y) => new Touch({ identifier: id, target: cv, clientX: q.left + x, clientY: q.top + y }), fire = (t, L) => cv.dispatchEvent(new TouchEvent(t, { touches: L, targetTouches: L, changedTouches: L, bubbles: true, cancelable: true }));
  const go = (dx, dy) => { const a = Object.assign({}, m.c), s = m.s, g = m.inv(150, 200); fire('touchstart', [T(1, 100, 200), T(2, 200, 200)]); for (let i = 1; i <= 5; i++) fire('touchmove', [T(1, 100 + dx * i / 5, 200 + dy * i / 5), T(2, 200 + dx * i / 5, 200 + dy * i / 5)]); const h = m.inv(150 + dx, 200 + dy); fire('touchend', []); return { dLat: m.c.lat - a.lat, dLon: m.c.lon - a.lon, z: m.s / s, off: Math.hypot(h.lat - g.lat, h.lon - g.lon) } };
  return { runter: go(0, 80), rauf: go(0, -80), rechts: go(80, 0), links: go(-80, 0) } });
console.log('   ', JSON.stringify(r));
ok(r.runter.dLat > 0.01 && r.rauf.dLat < -0.01, 'nach unten ziehen → Karte folgt nach unten, nach oben → nach oben'); ok(r.rechts.dLon < -0.01 && r.links.dLon > 0.01, 'nach rechts/links ziehen → Karte folgt');
ok(Object.values(r).every(x => x.off < 1e-3 && Math.abs(x.z - 1) < 1e-6), 'der Ort unter den Fingern bleibt unter den Fingern, kein Zoom beim reinen Verschieben');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR[0] : '')); console.log(n + ' Prüfungen, ' + bad + ' Fehler'); await br.close(); srv.kill(); process.exit(bad ? 1 : 0);
