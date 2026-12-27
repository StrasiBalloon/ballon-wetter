/* Gasballon im Reiter Wetter (gaswx.js, far.js layRoute), Handy 390 px: «Unterwegs» mit Wetterband und Zeitleiste über die ganze Fahrt, kritische
   Abschnitte markiert, fehlende Werte als «Daten fehlen»; «Höhenwind» mit Schichten und Zeitschieber; kein Zusatzabruf; Lernmodell-Zeile unter «Modelle».
   Aufruf: NODE_PATH=$(npm root -g) node test/t_gaswx.mjs [--shots] [--dark]   Bilder: /tmp/gaswetter-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily && o.daily.sunrise) { o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), HILFE = ARG.includes('--hilfe'), SHOTS = ARG.includes('--shots') || HILFE, DARK = ARG.includes('--dark'), TABS = ((ARG.find(a => a.startsWith('--tabs=')) || '').slice(7) || 'alpen,weit,eco,gas,region').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: HILFE ? 3 : 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
/* Zwischenserver «da» (sonst bremst das eigene Open-Meteo-Minutenbudget die grossen Windfelder minutenlang) */
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const PEND = new Map(); if (ARG.includes('--net')) { p.on('request', q => PEND.set(q, q.url())); p.on('requestfinished', q => PEND.delete(q)); p.on('requestfailed', q => { console.log('   x', q.url().slice(0, 140), q.failure() && q.failure().errorText); PEND.delete(q) }) } const ERR = []; p.on('pageerror', e => ERR.push(String(e)));
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/gaswetter-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const ev = (f, a) => p.evaluate(f, a);
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplätze (öffentliche Orte) per Import wie t_dark – ohne Startplätze hat die Region keine Daten */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(900) };



await tab('gas');
await ev(() => { Object.assign(BW.SET.gas, { when: 'day', dayOff: 1, days: 2 }) });
await ev(() => document.querySelector('#g-run').click());
for (let i = 0; i < 600 && !(await ev(() => document.querySelector('#t-gas').dataset.stage === 'res')); i++) await p.waitForTimeout(500);
ok(await ev(() => document.querySelector('#t-gas').dataset.stage === 'res'), 'gas: Ergebnis');
await p.waitForTimeout(4000);
const n0 = CALLS.length;
await ev(() => document.querySelector('#t-gas [data-flnav] [data-flgo="wx"]').click()); await p.waitForTimeout(2500);
await ev(() => document.querySelector('#wx-reg [data-wxr="fahrt"]').click()); await p.waitForTimeout(800);
const u = await ev(() => { const g = document.querySelector('#wx-body [data-wxsrc="gas"] .gwx'), vis = e => !!(e && e.getClientRects().length); if (!g) return null;
  const sec = [...g.querySelectorAll('.gwsec')], r = window.BWFL && document.querySelector('#wxd-g-detail');
  return { vis: vis(g), n: sec.length, band: g.querySelectorAll('.gwb').length, ax: [...g.querySelectorAll('.gwax span')].map(x => x.textContent), crit: g.querySelectorAll('.gwcrit li').length, critTxt: [...g.querySelectorAll('.gwcrit li')].map(x => x.textContent).slice(0, 3), red: g.querySelectorAll('.gwsec.l1,.gwsec.l2').length,
    kv: sec[0] ? sec[0].querySelector('.gwkv').textContent : '', miss: g.querySelectorAll('.gwmiss').length } });
ok(u && u.vis && u.n >= 3 && u.band === u.n, 'Unterwegs: Wetterband und Zeitleiste (' + (u ? u.n + ' Abschnitte, ' + u.ax.join(' → ') : 'fehlt') + ')');
const whole = await ev(() => { const L = BW.mapG.ov.lines.find(l => l.kw).pts, f = t => new Intl.DateTimeFormat('de-CH', { timeZone: (BW.ST && BW.ST.ltz) || B.TZ || 'Europe/Zurich', weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(t)); return [f(L[0].t), f(L[L.length - 1].t)] });
ok(u && u.ax[0] === whole[0] && u.ax[1] === whole[1], 'Zeitleiste über die ganze Fahrt (Start ' + whole[0] + ', Landung ' + whole[1] + ')');
ok(u && /Fahrthöhe/.test(u.kv) && /Wind/.test(u.kv) && /Temperatur/.test(u.kv) && /Nullgrad/.test(u.kv) && /Wolken/.test(u.kv) && /CAPE/.test(u.kv) && /Sicht/.test(u.kv) && /Sonne/.test(u.kv), 'Abschnitt mit Höhe, Wind, Temperatur, Nullgrad, Wolken, CAPE, Sicht, Tag/Nacht (' + (u ? u.kv.slice(0, 120) : '') + ')');
ok(u && (u.crit > 0 ? u.red > 0 : true), 'kritische Abschnitte markiert (' + (u ? u.crit + ' Hinweise: ' + u.critTxt.join(' | ') : '') + ')');
/* ganze Fahrt abgedeckt: erster Abschnitt = Start, letzter endet bei der Landung */
/* fehlende Werte: Attrappe ohne CAPE und Sicht → «Daten fehlen», nichts erfunden */
const fake = await ev(() => { const x = { p: { lat: 50, lon: 12, t: Date.now(), alt: 1500 }, lb: { T: 2, cc: 10, ws: 30, wd: 270 }, cl: 10, cm: 0, chh: 0, fz: 1800, pr: 0, cape: null, vis: null }, h = window.BWGW.html({ land: { t: Date.now() + 3 * 36e5 } }, [x, Object.assign({}, x, { p: Object.assign({}, x.p, { t: Date.now() + 36e5 * 3 }) })], { th: BW.SET.th }); return { miss: (h.match(/Daten fehlen/g) || []).length, cape: /CAPE <span class="note gwmiss">/.test(h) } });
ok(fake.miss >= 4 && fake.cape, 'fehlende Werte (CAPE, Sicht) als «Daten fehlen» (' + fake.miss + '×)');
/* kritisch: Attrappe mit CAPE über capeNo und Vereisung */
const crit = await ev(() => { const th = BW.SET.th, x = { p: { lat: 51, lon: 17, t: Date.now(), alt: 2500 }, lb: { T: -5, cc: 95, ws: 40, wd: 250 }, cl: 80, cm: 90, chh: 20, fz: 1200, pr: 1, cape: (+th.capeNo || 800) + 200, vis: 20000 }; const J = window.BWGW.judge(x, { th, cov: 60 }); return J.map(j => j[0] + ':' + j[1]) });
ok(crit.includes('2:Vereisungsgefahr') && crit.includes('2:Gewitterrisiko'), 'Regeln: Vereisung und Gewitterrisiko rot (' + crit.join(', ') + ')');
await ev(() => { const g = document.querySelector('#wx-body [data-wxsrc="gas"] .gwx'); if (g) g.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70) }); await p.waitForTimeout(400); await shot('unterwegs');
/* Start unter geschlossener Decke, danach Steigen hindurch (Meldung David 27.12.2026: grün und «nicht in Wolken») */
const steig = await ev(() => { const h = 36e5, T0 = Date.now(), lev = [[600, 10, 2], [1100, 95, 0], [1600, 95, -4], [2100, 20, -7], [3000, 5, -12]].map(a => ({ z: a[0], cc: a[1], T: a[2], ws: 30, wd: 270 })), P = zs => zs.map(q => ({ lat: 48, lon: 12 + q[0] / 10, t: T0 + q[0] * h, alt: q[1] })), x = (k, z) => ({ p: { lat: 48, lon: 12, t: T0 + k * h, alt: z }, lev, lb: { cc: k ? 15 : 10, T: k ? -8 : 3, ws: 36, wd: 270 }, cl: 100, cm: 92, chh: 98, fz: 1010, pr: .2, cape: 0, vis: 15800 });
  const auf = { land: { t: T0 + 3 * h }, path: P([[0, 550], [.5, 550], [1, 2286], [3, 2286]]) }, tief = { land: { t: T0 + 3 * h }, path: P([[0, 550], [3, 600]]) }, o = { th: BW.SET.th, cov: 60 };
  return { auf: BWGW.html(auf, [x(0, 550), x(3, 2286)], o), tief: BWGW.html(tief, [x(0, 550), x(3, 600)], o), n: BWGW.legs(auf, [x(0, 550), x(3, 2286)], 60).length, sicht: U.text('Sicht unter 800 m länger als 1 h') } });
ok(steig.n === 1 && /gwsec l2/.test(steig.auf) && /durch Wolken/.test(steig.auf) && /Vereisungsgefahr/.test(steig.auf), 'Steigen durch die Wolkenschicht: rot, Vereisungsgefahr, Höhen und Zeit der Durchfahrt'); ok(!/gwsec l[12]/.test(steig.tief) && /nicht in Wolken/.test(steig.tief) && /dichte Schicht/.test(steig.tief), 'unter der Schicht bleiben: grün, Schicht mit Höhen genannt');
/* Höhenwind */
await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await p.waitForTimeout(1500);
const hw = await ev(() => { const b = document.querySelector('#wx-body [data-wxsrc="gas"]'), vis = e => !!(e && e.getClientRects().length), sv = b.querySelector('.lyhost .lybox svg'), rg = b.querySelector('[data-gaslay]');
  return { svg: vis(sv), rg: !!rg && vis(rg), max: rg ? +rg.max : 0, lab: (b.querySelector('.gaslayl') || {}).textContent || '', tab: /Wind (&|und) Wolken nach Höhe/.test(b.textContent), learn: vis(document.querySelector('#learn-note')) } });
ok(hw.svg, 'Höhenwind: Schichten-Ansicht sichtbar');
ok(hw.rg && hw.max >= 2, 'Höhenwind: Zeitschieber über die Fahrt (' + (hw.max + 1) + ' Zeitpunkte, ' + hw.lab + ')');
ok(hw.tab, 'Höhenwind: «Wind & Wolken nach Höhe» dabei');
ok(!hw.learn, 'Lernmodell-Zeile nicht unter «Höhenwind»');
const s1 = await ev(() => { const b = document.querySelector('#wx-body [data-wxsrc="gas"]'); return b.querySelector('.lybox').innerHTML.length + '|' + b.querySelector('.gaslayl').textContent });
await ev(() => { const r = document.querySelector('[data-gaslay]'); r.value = String(Math.min(+r.max, 3)); r.dispatchEvent(new Event('input')) }); await p.waitForTimeout(800);
const s2 = await ev(() => { const b = document.querySelector('#wx-body [data-wxsrc="gas"]'); return b.querySelector('.lybox').innerHTML.length + '|' + b.querySelector('.gaslayl').textContent });
ok(s1.split('|')[1] !== s2.split('|')[1], 'Zeitschieber wechselt den Zeitpunkt (' + s2.split('|')[1] + ')');
await ev(() => { const g = document.querySelector('#wx-body [data-wxsrc="gas"] .gaslayt'); if (g) g.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70) }); await p.waitForTimeout(400); await shot('hoehenwind');
const newCalls = CALLS.slice(n0).filter(u => /api\.open-meteo\.com\/v1\/forecast/.test(u) && /freezing_level_height/.test(u));
/* gewollt (David 25.12.2026): das Vertikalprofil am Startplatz (vprofil.js, alle Druckflächen bis 250 hPa) – genau ein Abruf; alles andere bleibt verboten */
const VPC = newCalls.filter(u => /temperature_250hPa/.test(u) && /surface_pressure/.test(u) && !/latitude=[^&]*(,|%2C)/.test(u)); ok(VPC.length <= 1, 'Vertikalprofil höchstens einmal geladen (' + VPC.length + ')'); for (const u of VPC) newCalls.splice(newCalls.indexOf(u), 1);
ok(!newCalls.length, 'kein Zusatzabruf für Unterwegs/Höhenwind (' + newCalls.length + ')' + newCalls.map(u => u.slice(0, 200)).join(' | '));
await ev(() => document.querySelector('#wx-reg [data-wxr="karte"]').click()); await p.waitForTimeout(800);
ok(await ev(() => { const e = document.querySelector('#learn-note'); return !e || e.hidden || !!e.getClientRects().length }), 'Lernmodell-Zeile unter «Karte, Lage & Modelle»');
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Gas-Wetter-Tests fehlgeschlagen' : 'alle ' + n + ' Gas-Wetter-Tests bestanden'); process.exit(bad ? 1 : 0);
