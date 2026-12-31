/* Fahrthöhe im Schritt Wetter › Höhenwind neu festlegen (David 31.12.2026): die im Regler gewählte Höhe wird mit einem Knopf die Höhe der ganzen Fahrt.
   Danach ist die gezeigte Fahrt diese: Bahn auf der neuen Höhe, Start und Fahrzeit gleich, Distanz plausibel anders, und der Schritt Luftraum rechnet mit ihr
   (Lufträume entlang der neuen Bahn, Fahrthöhe im Text). Ohne Änderung der Höhe ist der Knopf gesperrt. Kein Wetterabruf. Wetter erfunden (test/mock.js).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_hoeheneu.mjs [--tabs=weit,alpen,eco,gas] [--shots]   Bilder: /tmp/hoeheneu-<reiter>.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : z < 4500 ? 45 : 58, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TABS = (opt('tabs') || 'weit,alpen').split(',');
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

const ID = { region: 'region', alpen: 'layadetail', weit: 'laywdetail', eco: 'layedetail2', gas: 'laygdetail' };
const SEL = { alpen: '#a-detail', weit: '#w-detail', eco: '#e-detail2', gas: '#g-detail' };
const st = (t, id) => ev(([sel, id]) => { const r = BWF.DETget(sel), s = BWLAY.state(id), c = s && s.c, b = [...document.querySelectorAll('.layset [data-layset]')].find(x => x.getClientRects().length), FT = 0.3048, alt = q => q.alt != null ? q.alt : q.ft * FT;
  if (!r || !c) return null; const fl = r.path.filter(q => !q.desc), e = r.path[r.path.length - 1], air = (() => { try { return BWF.airAlong(r).map(a => a.z.n + (a.inside ? '*' : '')) } catch (x) { return ['Fehler ' + x] } })();
  return { title: r.title || '', t0: r.path[0].t, lat0: r.path[0].lat, lon0: r.path[0].lon, tEnd: (fl[fl.length - 1] || e).t, max: Math.max(...r.path.map(alt)), dist: r.dist != null ? r.dist : B.dist(r.path[0].lat, r.path[0].lon, e.lat, e.lon), n: r.path.length, air,
    pz: c.plan && c.plan.z, z: s.z, zMin: c.zMin, zMax: c.zMax, btn: b ? { txt: b.textContent, dis: b.disabled, h: Math.round(b.getBoundingClientRect().height), note: b.parentNode.querySelector('.note').textContent } : null, over: document.documentElement.scrollWidth > innerWidth + 1 } }, [SEL[t], id]);
for (const t of TABS) { if (!READY[t]) continue; const id = ID[t];
  await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(900);
  await step(t, 6); await wait(1000); await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]') && document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(700);
  await ev(() => { const d = [...document.querySelectorAll('#t-wetter details.lydet')].find(x => x.getClientRects().length); if (d && !d.open) d.querySelector('summary').click() }); await wait(1500);
  const a = await st(t, id); if (!a || !a.btn) { ok(false, t + ': Knopf «Fahrthöhe» fehlt im Register Höhenwind'); continue }
  ok(a.btn.dis && /^Fahrthöhe /.test(a.btn.txt) && a.btn.h >= 44 && !a.over, t + ': ohne Änderung gesperrt und nennt die geplante Höhe («' + a.btn.txt + '»)');
  const c0 = CALLS.length, zNew = Math.min(a.zMax, Math.round((a.pz + 900) / 50) * 50);
  if (!(zNew > a.pz + 300)) { console.log('   ' + t + ': kein Platz nach oben (geplant ' + Math.round(a.pz) + ', Regler bis ' + a.zMax + ') – nach unten'); }
  let zT = zNew > a.pz + 300 ? zNew : Math.max(a.zMin, Math.round((a.pz - 900) / 50) * 50);
  await ev(([id, z]) => BWLAY.setZ(id, z), [id, zT]); await wait(900);
  const b = await st(t, id);
  ok(b.btn && !b.btn.dis && /^Fahrt auf .+ legen$/.test(b.btn.txt) && /geplant/.test(b.btn.note) && b.max === a.max && b.title === a.title, t + ': andere Höhe gewählt → Knopf frei («' + (b.btn && b.btn.txt) + '»), die Fahrt selbst noch unverändert');
  if (SHOTS) { await ev(() => { const e = [...document.querySelectorAll('.layset')].find(x => x.getClientRects().length); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120) }); await wait(300); await p.screenshot({ path: '/tmp/hoeheneu-' + t + '-1.png' }) }
  await ev(() => { const x = [...document.querySelectorAll('.layset [data-layset]')].find(x => x.getClientRects().length); x.click() }); await wait(3000);
  let c = await st(t, id);
  if (c && c.btn && !c.btn.dis && /Windfeld/.test(c.btn.note)) { ok(c.max === a.max && c.title === a.title, t + ': Höhe ' + zT + ' m führt aus dem Windfeld – klar gemeldet, Fahrt unverändert («' + c.btn.note.slice(0, 70) + '»)');
    zT = Math.max(a.zMin, Math.round((a.pz - 2000) / 50) * 50); await ev(([id, z]) => BWLAY.setZ(id, z), [id, zT]); await wait(900); await ev(() => { const x = [...document.querySelectorAll('.layset [data-layset]')].find(x => x.getClientRects().length); x.click() }); await wait(3000); c = await st(t, id) }
  ok(c && /angepasst$/.test(c.title) && (!/ km · angepasst$/.test(c.title) || new RegExp(' · ' + Math.round(c.dist) + ' km · angepasst$').test(c.title)), t + ': Fahrt übernommen und als «angepasst» gekennzeichnet, Distanz im Titel stimmt (' + (c && c.title) + ')');
  ok(c && Math.abs(c.max - zT) <= 60, t + ': ganze Fahrt auf der neuen Höhe (höchster Punkt ' + Math.round(c ? c.max : 0) + ' m, gewählt ' + zT + ' m, vorher ' + Math.round(a.max) + ' m)');
  ok(c && c.t0 === a.t0 && Math.abs(c.lat0 - a.lat0) < 1e-9 && Math.abs(c.lon0 - a.lon0) < 1e-9 && Math.abs((c.tEnd - c.t0) - (a.tEnd - a.t0)) <= 3 * 60000, t + ': Start gleich, Fahrzeit gleich (' + Math.round((c.tEnd - c.t0) / 60000) + ' statt ' + Math.round((a.tEnd - a.t0) / 60000) + ' min)');
  ok(c && Math.abs(c.dist - a.dist) > 2, t + ': Distanz ändert sich mit der Höhe (' + Math.round(a.dist) + ' → ' + Math.round(c ? c.dist : 0) + ' km; Testwind oben schneller)');
  ok(c && c.btn && c.btn.dis && Math.abs(c.pz - zT) <= 60, t + ': Regler und Knopf zeigen danach die neue Fahrthöhe («' + (c && c.btn && c.btn.txt) + '»)');
  { const N = CALLS.slice(c0), big = N.filter(u => (u.match(/latitude=([^&]*)/) || ['', ''])[1].split(',').length > 12); console.log('   Abrufe nach dem Übernehmen: ' + N.length + ' (' + N.map(u => (u.match(/latitude=([^&]*)/) || ['', ''])[1].split(',').length + ' Punkte').join(', ') + ')');
    ok(N.length <= 6 && !big.length, t + ': kein neues Windfeld geladen – nur das Wetter entlang der neuen Bahn (' + N.length + ' Abrufe)') }
  /* Schritt Luftraum rechnet mit der neuen Fahrt */
  await step(t, 7); await wait(1500);
  const air = await ev(([t, sel]) => { const r = BWF.DETget(sel), box = document.querySelector('#t-' + t), txt = [...document.querySelectorAll('#t-' + t + ' *')].filter(e => e.children.length === 0 && e.getClientRects().length).map(e => e.textContent).join(' | '); return { stage: box.dataset.stage, title: r && r.title, max: r ? Math.max(...r.path.map(q => q.alt != null ? q.alt : q.ft * 0.3048)) : 0, txt: txt.slice(0, 4000) } }, [t, SEL[t]]);
  ok(/angepasst$/.test(air.title || '') && Math.abs(air.max - zT) <= 60, t + ': im Schritt Luftraum gilt die neue Fahrt (' + air.title + ', ' + Math.round(air.max) + ' m)');
  if (SHOTS) await p.screenshot({ path: '/tmp/hoeheneu-' + t + '-2.png' });
  /* Kartentitel und Empfehlung gehören zur neuen Fahrt: Distanz stimmt, Trajektorie mindestens «Vorbehalt» (Landung und Gas sind für die neue Bahn nicht neu bewertet) */
  const MT = { weit: '#w-maptitle', alpen: '#a-maptitle', eco: '#e-maptitle', gas: '#g-maptitle' }[t];
  await ev(t => BWFL.go(t, 'res'), t); await wait(900);
  const fin = await ev(([t, MT, sel]) => { const r = BWF.DETget(sel), m = document.querySelector(MT), rec = [...document.querySelectorAll('#t-' + t + ' [data-flrec]')].map(e => e.textContent).join(' '); return { mt: m ? m.textContent : '', rec, dist: Math.round(r.dist), still: /angepasst$/.test(r.title || '') } }, [t, MT, SEL[t]]);
  ok(fin.still && /^Angepasst/.test(fin.mt) && fin.mt.includes(' ' + fin.dist + ' km'), t + ': Kartentitel zeigt die angepasste Fahrt mit neuer Distanz («' + fin.mt.slice(0, 90) + '»)');
  ok(/Angepasste Fahrt/.test(fin.rec) && !/Empfehlung:\s*Go\s*$/.test(fin.rec.split('Trajektorie')[0]), t + ': Empfehlung nennt die angepasste Fahrt und ist höchstens «Go mit Vorbehalt» («' + fin.rec.replace(/\s+/g, ' ').slice(0, 130) + '»)');
}
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «Fahrthöhe neu festlegen» fehlgeschlagen' : 'alle ' + n + ' Tests «Fahrthöhe neu festlegen» bestanden'); process.exit(bad ? 1 : 0);
