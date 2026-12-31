/* Register Höhenwind: Höhe ändern = ganze Fahrt mit dieser Höhe (Wunsch David 15.12.2026 14:18), für Region, Alpen, Weit, Eco, Gas.
   Die Bahn beginnt am echten Start der gewählten Fahrt (Ort und Zeit), steigt mit der Steigrate der Einstellungen und endet zur Fahrtdauer; die Distanz ändert
   sich plausibel mit der Höhe (Testwind: oben schneller); Text «Mit … die ganze Fahrt: …, Landung …»; Karte: gewählte Bahn kräftig ab dem Start, Landepunkt mit Schild;
   kein Abruf; Ampel und Empfehlung der gewählten Fahrt bleiben gleich. Wetter erfunden (test/mock.js), Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_hoehenganz.mjs [--tabs=weit,gas] [--shots]   Bilder: /tmp/hoehenganz-<reiter>.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : z < 4500 ? 45 : 58, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TABS = (opt('tabs') || 'region,alpen,weit,eco,gas').split(',');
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
const look = id => ev(id => { const s = BWLAY.state(id), c = s && s.c; if (!c || !c.full || !s.path) return null; const F = c.full, p = s.path, e = p[p.length - 1], q = k => (s.root.querySelector('[data-ly="' + k + '"]') || {}).textContent || '';
  const m = BWLAY.LM[id], sl = m && m.ov && (m.ov.lines || []).find(l => l.sel), mk = m && m.ov && (m.ov.marks || []).find(k => /^Landung/.test(k.label || ''));
  return { z: s.z, zMin: c.zMin, zMax: c.zMax, pz: c.plan ? c.plan.z : null, t0: F.t0, dur: F.dur, lat: F.lat, lon: F.lon, p0: p[0], pmin: e.min, d: B.dist(F.lat, F.lon, e.lat, e.lon), n: p.length, top: Math.max(...p.map(x => x.alt || 0)),
    txt: q('d'), pl: q('p'), air: q('a'), sel: sl ? { n: sl.pts.length, a: sl.pts[0], kw: !!sl.kw } : null, land: mk ? mk.label : null, fan: m && m.ov ? (m.ov.lines || []).filter(l => !l.sel && l.z != null).length : 0,
    fit: m && sl && m.host.getClientRects().length ? (() => { const v = m.bounds(), la = sl.pts.map(x => x.lat), lo = sl.pts.map(x => x.lon), a = Math.min(...la), b = Math.max(...la), c = Math.min(...lo), d = Math.max(...lo); return { in: a >= v.minLat && b <= v.maxLat && c >= v.minLon && d <= v.maxLon, frac: Math.max((b - a) / (v.maxLat - v.minLat), (d - c) / (v.maxLon - v.minLon)) } })() : null } }, id);
const amp = t => ev(t => { const c = BWFL.FL[t].info; return JSON.stringify({ lv: c && c.lv, key: c && c.key, why: c && c.why, rec: (document.querySelector('#t-' + t + ' [data-flrec]') || {}).textContent || '' }) }, t);
for (const t of TABS) { if (!READY[t]) continue; const id = ID[t];
  await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(900); const a0 = await amp(t);
  await step(t, 6); await wait(1000); await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]') && document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(700);
  await ev(() => { const d = [...document.querySelectorAll('#t-wetter details.lydet')].find(x => x.getClientRects().length); if (d && !d.open) d.querySelector('summary').click() }); await wait(1500);
  const prof = await ev(id => { const s = BWLAY.state(id); const T0 = performance.now(); for (let i = 0; i < 3; i++) s.c.onPick(s.z, s.path); const T1 = performance.now(); return Math.round((T1 - T0) / 3) }, id); console.log('   Karte zeichnen je Bahn: ' + prof + ' ms', JSON.stringify(await ev(id => { const s = BWLAY.state(id), c = s.c, F = c.full; let T = performance.now(); const p = BWLAY.pathFull(F, s.z); const a = performance.now() - T; T = performance.now(); for (let i = 0; i < 50; i++) F.wind(F.lat, F.lon, s.z, F.t0); const b = (performance.now() - T) / 50; T = performance.now(); BWLAY.setZ(id, s.z + 50); const d = performance.now() - T; return { path: Math.round(a), n: p.length, wind: b.toFixed(2), setZ: Math.round(d) } }, id)));
  const L0 = await look(id); if (!L0) { ok(false, t + ': Schichten mit ganzer Fahrt fehlen (' + id + ')'); continue }
  const key = await ev(t => (BWFL.FL[t].info || {}).key || '', t), kt = +String(key).split('|').pop();
  ok(Math.abs(L0.p0.lat - L0.lat) < 1e-9 && Math.abs(L0.p0.lon - L0.lon) < 1e-9 && L0.p0.t === L0.t0 && (!(kt > 1e12) || Math.abs(kt - L0.t0) <= 60000), t + ': Bahn beginnt am Start der gewählten Fahrt (' + new Date(L0.t0).toISOString().slice(11, 16) + ' UTC)');
  ok(Math.abs(L0.pmin - L0.dur) <= 4, t + ': Bahn endet zur Fahrtdauer (' + Math.round(L0.pmin) + ' von ' + L0.dur + ' min)');
  /* nach oben durchgehen (David 29.12.2026, Weitfahrt auf FL 195): der Bereich reicht mindestens 2500 m über die Fahrthöhe oder bis zur obersten Stufe (300 hPa, rund 9 km) – vorher war bei 500 hPa Schluss */
  /* Steuerbereich am Start bis zur eingestellten max. Fahrthöhe (David 30.12.2026) */
  if (t !== 'region') { const sb = await ev(() => { const e = [...document.querySelectorAll('.steer')].find(x => x.getClientRects().length && !x.closest('#r-traj')); return e ? { txt: e.textContent, n: document.querySelectorAll('.lyhost').length ? [...document.querySelectorAll('.steer')].filter(x => x.getClientRects().length && !x.closest('#r-traj')).length : 0, max: { far: BW.SET.far.maxAlt, eco: BW.SET.eco && BW.SET.eco.maxAlt, gas: BW.SET.gas.maxFt * 0.3048 } } : null });
    const mx = sb && (t === 'gas' ? sb.max.gas : t === 'eco' ? sb.max.eco : sb.max.far), m = sb && /Steuerbereich\s*250\sft\s–\s*(.+?)\s*m:\s*\d+°/.exec(sb.txt), got = m ? +m[1].replace(/\D/g, '') : null;
    ok(sb && sb.n === 1 && got != null && got <= mx + 1 && got > 500, t + ': Steuerbereich bis höchstens zur max. Fahrthöhe (' + (sb ? sb.n + '× ' + sb.txt.slice(0, 60) : 'fehlt') + ', max. ' + Math.round(mx || 0) + ' m)') }
  if (t !== 'region') ok(L0.pz != null && (L0.zMax >= L0.pz + 2500 || L0.zMax >= 8500), t + ': Höhen nach oben durchgehbar (Fahrthöhe ' + Math.round(L0.pz) + ' m, Bereich bis ' + Math.round(L0.zMax) + ' m)');
  const c0 = CALLS.length, zl = L0.zMin + 250, zh = L0.zMax - 50;
  await ev(([id, z]) => BWLAY.setZ(id, z), [id, zl]); await wait(500); const Ll = await look(id);
  await ev(([id, z]) => BWLAY.setZ(id, z), [id, zh]); await wait(500); const Lh = await look(id);
  ok(Ll.z === zl && Lh.z === zh && Math.abs(Lh.top - zh) < 1 && Lh.d > Ll.d + 1, t + ': Distanz ändert sich mit der Höhe (' + Math.round(zl) + ' m: ' + Ll.d.toFixed(1) + ' km, ' + Math.round(zh) + ' m: ' + Lh.d.toFixed(1) + ' km)');
  ok(/die ganze Fahrt/.test(Lh.txt) && /Landung/.test(Lh.txt) && (t === 'region' || /Unterschied/.test(Lh.pl)), t + ': Text «' + Lh.txt.slice(0, 90) + '»' + (Lh.pl ? ' / «' + Lh.pl.slice(0, 70) + '»' : ''));
  ok(Lh.sel && Lh.sel.n === Lh.n && Math.abs(Lh.sel.a.lat - L0.lat) < 1e-9 && Lh.sel.kw && Lh.land && Lh.fan >= 4, t + ': Karte: gewählte Bahn ab Start mit Windpfeilen, Landepunkt «' + Lh.land + '», Fächer ' + Lh.fan + ' Höhen');
  /* David 31.12.2026: der Kartenausschnitt folgt der Bahn – kurze Bahn (tief) wird herangezoomt, lange (hoch) ganz gezeigt */
  if (Ll.fit && Lh.fit) ok(Ll.fit.in && Lh.fit.in && Lh.fit.frac >= 0.3 && Ll.fit.frac >= 0.25, t + ': Karte folgt der Bahn (tief: ' + (Ll.fit.in ? 'ganz im Bild' : 'ABGESCHNITTEN') + ', füllt ' + Math.round(Ll.fit.frac * 100) + ' %; hoch: ' + (Lh.fit.in ? 'ganz im Bild' : 'ABGESCHNITTEN') + ', füllt ' + Math.round(Lh.fit.frac * 100) + ' %)'); else console.log('   ' + t + ': Karte nicht sichtbar – Ausschnitt nicht geprüft');
  ok(CALLS.length === c0, t + ': kein Abruf beim Ändern der Höhe (' + (CALLS.length - c0) + ')');
  /* Drosselung: 10 schnelle Schritte rechnen höchstens wenige Bahnen */
  const nCalc = await ev(async id => { const s = BWLAY.state(id); let k = 0; const o = s.c.onPick; s.c.onPick = (z, p) => { k++; o(z, p) }; const T0 = performance.now(); for (let i = 0; i < 10; i++) { BWLAY.setZ(id, s.c.zMin + 300 + i * 50); await new Promise(r => setTimeout(r, 15)) } const T1 = performance.now(); await new Promise(r => setTimeout(r, 400)); s.c.onPick = o; return { k, ms: Math.round(T1 - T0) } }, id);
  ok(nCalc.k >= 1 && nCalc.k <= Math.floor(nCalc.ms / 150) + 2, t + ': Ziehen gedrosselt (' + nCalc.k + ' Bahnen für 10 Schritte in ' + nCalc.ms + ' ms, höchstens eine je 150 ms)');
  if (SHOTS) { await ev(() => { const e = [...document.querySelectorAll('#t-wetter .lycard')].find(x => x.getClientRects().length); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }); await wait(400); await p.screenshot({ path: '/tmp/hoehenganz-' + t + '.png' }) }
  await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(900);
  { const a1 = await amp(t); ok(a1 === a0, t + ': Ampel, Empfehlung und Reiterfarbe unverändert' + (a1 === a0 ? '' : '\n      vorher ' + a0 + '\n      nachher ' + a1)) }
}
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «ganze Fahrt» fehlgeschlagen' : 'alle ' + n + ' Tests «ganze Fahrt» bestanden'); process.exit(bad ? 1 : 0);
