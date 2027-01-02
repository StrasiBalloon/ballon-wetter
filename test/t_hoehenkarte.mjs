/* Register «Höhenwind»: Karte neben den Schichten (Wunsch David 15.12.2026, 07:40) – Region und Gasballon.
   Karte sichtbar mit Mass; Höhe im Profil wechseln → kräftige Bahn auf der Karte wechselt; Linie in der Karte antippen → Profil springt auf diese Höhe;
   1180 px nebeneinander, 390 px untereinander (Karte oben, ein/aus); 0 Zusatzabrufe. Wetter erfunden. Aufruf: NODE_PATH=$(npm root -g) node test/t_hoehenkarte.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: 'dark', viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) { try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) {} } return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
await p.goto(H + '/__login?u=thomas'); await wait(4000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(5000);
for (let i = 0; i < 40 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' })); i++) await wait(500);
await ev(() => { BW.Q.view = 'fan'; BW.renderRegion(); const w = document.querySelector('#t-region .win'); if (w) w.click() }); await wait(800);
await ev(() => document.querySelector('#t-region [data-flgo="wx"]').click()); await wait(1200);
await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(2500);
const st = (id, sel) => ev(([id, sel]) => { const m = BWLAY.LM[id], h = m && m.host, card = h && h.closest('.lycard'), box = card && card.querySelector(sel), H = h ? h.getBoundingClientRect() : null, Bx = box ? box.getBoundingClientRect() : null, L = m && m.ov ? m.ov.lines : [], S = L.find(l => l.sel);
  return { vis: !!(H && H.width > 200 && H.height > 200), side: !!(H && Bx && H.left >= Bx.right - 1), below: !!(H && Bx && H.bottom <= Bx.top + 1), selZ: S ? S.z : null, fan: L.filter(l => !l.sel && l.z != null).map(l => l.z), lz: (BWLAY.state(id) || {}).z } }, [id, sel]);
let a = await st('region', '.lybox');
ok(a.vis, 'Region: Karte neben den Schichten sichtbar und mit Mass');
ok(a.side, 'Region 1180 px: Profil links, Karte rechts');
ok(a.selZ != null && a.selZ === a.lz && a.fan.length >= 3, 'Region: kräftige Bahn = Höhe im Profil (' + Math.round(a.selZ) + ' m), übrige Höhen blass (' + a.fan.length + ')');
const c0 = CALLS.length;
await ev(() => BWLAY.setZ('region', BWLAY.state('region').z + 1000)); await wait(600); let b = await st('region', '.lybox');
ok(b.selZ === b.lz && b.selZ !== a.selZ, 'Höhe im Profil gewechselt → kräftige Bahn auf der Karte folgt (' + Math.round(b.selZ) + ' m)');
const pick = a.fan.find(z => Math.abs(z - b.lz) > 300);
await ev(z => { const m = BWLAY.LM.region, l = m.ov.lines.find(x => x.z === z && !x.sel); m.onLinePick(l) }, pick); await wait(600); b = await st('region', '.lybox');
/* auf dem langsamen Testrechner kommt das Neuzeichnen manchmal später als 600 ms (GitHub 2.1.2027, main 52e086c: hier rot, derselbe Stand auf dev grün) – auf den Sprung warten, höchstens 5 s; geprüft wird dasselbe */
for (let i = 0; i < 22 && !(Math.abs(b.lz - pick) < 60 && Math.abs(b.selZ - b.lz) < 1); i++) { await wait(200); b = await st('region', '.lybox') }
ok(Math.abs(b.lz - pick) < 60 && Math.abs(b.selZ - b.lz) < 1, 'Linie in der Karte angetippt → Profil springt auf ' + Math.round(pick) + ' m');
ok(CALLS.length === c0, '0 Zusatzabrufe beim Verschieben (' + (CALLS.length - c0) + ')');
if (SHOTS) { await ev(() => { const e = document.querySelector('#r-lay'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(500); await p.screenshot({ path: '/tmp/hoehenwind-karte-region-tablet-dunkel.png' }) }
await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: 'light' }); await wait(600); await ev(() => BW.renderRegion()); await wait(800);
a = await st('region', '.lybox'); ok(a.vis && a.below, 'Handy 390: Karte über dem Profil');
ok(await ev(() => !!document.querySelector('#r-lay [data-lymaptg]') && getComputedStyle(document.querySelector('#r-lay [data-lymaptg]')).display !== 'none'), 'Handy: «Karte ein/aus»');
if (SHOTS) { await ev(() => { const e = document.querySelector('#r-lay'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }); await wait(500); await p.screenshot({ path: '/tmp/hoehenwind-karte-region-handy-hell.png' }) }
await p.setViewportSize({ width: 1180, height: 820 }); await p.emulateMedia({ colorScheme: 'dark' });
/* Gasballon mit Zeitschieber */
await ev(() => document.querySelector('#tabs button[data-tab="gas"]').click()); await wait(800);
await ev(() => { const b = document.querySelector('#t-gas [data-flbar] [data-fl9="4"]'); if (b) b.click(); Object.assign(BW.SET.gas, { when: 'day', dayOff: 1, days: 2 }) }); await wait(300);
await ev(() => document.querySelector('#g-run').click()); for (let i = 0; i < 600 && await stage('gas') !== 'res'; i++) await wait(500); await wait(2500);
await ev(() => document.querySelector('#t-gas [data-flnav] [data-flgo="wx"]').click()); await wait(1500);
await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(3000);
const gid = await ev(() => Object.keys(BWLAY.LM).find(k => /g.?detail/.test(k)));
a = gid ? await st(gid, '.lyhost') : {}; ok(gid && a.vis && a.side && a.selZ != null, 'Gas: Karte neben den Schichten (' + gid + ')');
/* Zusatz David 14:18: der Zeitschieber wählt das Windbild (Profil), die Bahn bleibt die ganze Fahrt ab dem echten Start */
const g1 = await ev(id => ({ mk: BWLAY.LM[id].ov.marks[0].label, prof: (document.querySelector('#t-wetter .lycard .lymodel') || {}).textContent || '' }), gid);
await ev(() => { const i = document.querySelector('[data-gaslay]'); if (i) { i.value = String(Math.min(+i.max, 3)); i.dispatchEvent(new Event('input', { bubbles: true })) } }); await wait(800);
const g2 = await ev(id => ({ mk: BWLAY.LM[id].ov.marks[0].label, prof: (document.querySelector('#t-wetter .lycard .lymodel') || {}).textContent || '' }), gid);
ok(g1.prof !== g2.prof && g1.mk === g2.mk && /^Start /.test(g2.mk), 'Gas: Zeitschieber wählt das Windbild (' + g1.prof.slice(-12) + ' → ' + g2.prof.slice(-12) + '), die Bahn bleibt ab dem Start (' + g2.mk + ')');
/* Wunsch David 16.12. 07:41: beim Gasballon die Red PZ auch in dieser Karte */
await wait(1500); const nf = await ev(id => { const m = BWLAY.LM[id], r = BWLAY.LM.region; return { gas: !!(m.nofly && m.nofly.rows && m.nofly.rows.length), reg: !!(r && r.nofly) } }, gid);
ok(nf.gas && !nf.reg, 'Gas: Red PZ in der Karte neben den Schichten (Region ohne)');
if (SHOTS) { await ev(id => { const e = BWLAY.LM[id].host; window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 160) }, gid); await wait(500); await p.screenshot({ path: '/tmp/hoehenwind-karte-gas-tablet-dunkel.png' }) }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Höhenwind-Karten-Tests fehlgeschlagen' : 'alle ' + n + ' Höhenwind-Karten-Tests bestanden'); process.exit(bad ? 1 : 0);
