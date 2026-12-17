/* Ballon im Höhenprofil ziehen (Register Höhenwind, layers.js) – flüssig statt «hackelig» (Wunsch David 17.12.2026, Video vom iPad):
   - höchstens eine Rechnung je Bildschirmbild, egal wie viele Bewegungen der Finger meldet (requestAnimationFrame);
   - beim Ziehen zeichnet die Karte nur die Zieh-Ebene (gewählte Bahn + Landepunkt): keine Kacheln, Lufträume oder Beschriftungen neu, kein Neusetzen
     der Leinwand (das leerte die Karte – die grünen Leerbilder im Video), kein Einpassen;
   - nach dem Loslassen ist alles bitgleich wie mit der bisherigen Höhenwahl (setZ): Bahn, Texte, Karte (Linien, Punkte); die Bahn ist dieselbe Rechnung (pathFull);
   - Ruhe beim Ziehen (Finger steht) zeigt die Texte zur ganzen Fahrt nach;
   - Karte verschieben (lange Bahn): höchstens ein Kartenbild je Bildschirmbild.
   Misst dazu Bilder/s und Rechenzeit je Bewegung, normal und mit 4-facher CPU-Drosselung (nur Anzeige, keine Schwelle – headless ohne Grafikkarte).
   Wetter erfunden (test/mock.js), Kartenkacheln: einfarbige Test-Kachel (Topografie).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_ziehen.mjs [--tabs=region,weit,gas] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import zlib from 'node:zlib';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TABS = (opt('tabs') || 'region,weit').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 1336, height: 900 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'topo') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
/* Kartenkacheln (Topografie) aus einer einfarbigen Test-Kachel, damit «keine Kacheln neu» etwas prüft */
const crc = b => { let c, k = -1; for (const x of b) { c = (k ^ x) & 255; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; k = (k >>> 8) ^ c } return (k ^ -1) >>> 0 };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) };
const TILE = (() => { const w = 256, row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, Buffer.from([150, 170, 200]))]), ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(w, 4); ih.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(w).fill(row)))), chunk('IEND', Buffer.alloc(0))]) })();
await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather|maptiler|geo\.admin/.test(u.href), r => r.abort());
await ctx.route(u => /opentopomap/.test(u.href), r => r.fulfill({ contentType: 'image/png', body: TILE, headers: { 'access-control-allow-origin': '*' } }));
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await wait(900) };
const step = (t, k) => ev(([t, k]) => { const b = document.querySelector('#t-' + t + ' [data-flbar] [data-fl9="' + k + '"]'); if (b) b.click(); else window.BWFL.go9(t, k); return true }, [t, k]);
const cdp = await ctx.newCDPSession(p);

await p.goto(H + '/__login?u=thomas'); await wait(5000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(3000);
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
await p.reload(); await wait(1500);
const RUN = { weit: '#w-run', gas: '#g-run', alpen: '#a-run', eco: '#e-run' }, ID = { region: 'region', alpen: 'layadetail', weit: 'laywdetail', eco: 'layedetail2', gas: 'laygdetail' };

/* Zähler in der Seite: Bahnrechnungen (B.traj), Kartenbilder (_draw), Kacheln, Neusetzen der Leinwand, Zieh-Ebene, Einpassen */
const instr = () => ev(() => { if (window.__C) return; const P = VMap.prototype, C = window.__C = {};
  const wr = (o, k, name) => { const g = o[k]; o[k] = function () { C[name] = (C[name] || 0) + 1; (C.log = C.log || []).push(name + '@' + window.__fr); return g.apply(this, arguments) } };
  wr(B, 'traj', 'traj'); wr(P, '_draw', 'draw'); wr(P, '_tiles', 'tiles'); wr(P, 'resize', 'resize'); wr(P, '_drawLive', 'live'); wr(P, 'fit', 'fit'); wr(P, 'setOverlay', 'setOv');
  window.__fr = 0; const lp = () => { window.__fr++; requestAnimationFrame(lp) }; requestAnimationFrame(lp) });
const reset = () => ev(() => { const C = window.__C; for (const k in C) delete C[k] });
/* Zustand nach dem Loslassen: Bahn, Texte, Karte (gewählte Bahn, Punkte) */
const snap = id => ev(id => { const s = BWLAY.state(id), m = BWLAY.LM[id], q = k => (s.root.querySelector('[data-ly="' + k + '"]') || {}).textContent || '';
  const ln = m.ov.lines.map(l => ({ sel: !!l.sel, z: l.z, label: l.label, color: l.color, n: l.pts.length, pts: l.sel ? JSON.stringify(l.pts) : '' }));
  return JSON.stringify({ z: s.z, path: JSON.stringify(s.path), z_: q('z'), w: q('w'), d: q('d'), p: q('p'), a: q('a'), g: q('g'), why: q('why'), aria: s.svg.getAttribute('aria-valuetext'), lines: ln, marks: m.ov.marks.map(k => k.label + '|' + k.lat + '|' + k.lon), live: !!m._live, lvShown: !!(m._lv && m._lv.style.display !== 'none') }) }, id);
/* Ziehen mit vielen Bewegungen je Bild (wie Finger/Trackpad mit 120 Hz und mehr): k Bewegungen je 4 ms, dazu Zählung je Bild */
const drag = (id, o) => ev(async ([id, o]) => { const s = BWLAY.state(id), sv = s.svg, b = sv.getBoundingClientRect(), x = b.left + b.width * 0.8, C = window.__C;
  const yOfZ = z => { const c = s.c, VH = +sv.getAttribute('viewBox').split(' ')[3], y1 = VH - 18; return b.top + (y1 - (z - c.zMin) / Math.max(1, c.zMax - c.zMin) * (y1 - 18)) / VH * b.height };
  const pe = (t, y) => sv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 9, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true }));
  const LMx = BWLAY.LM[id], dg = LMx._draw; let nD = 0; LMx._draw = function () { nD++; return dg.apply(this, arguments) };
  const o0 = s.c.onPick; const perFrame = new Map(); s.c.onPick = (z, p) => { perFrame.set(window.__fr, (perFrame.get(window.__fr) || 0) + 1); return o0(z, p) };
  const yA = yOfZ(o.zA), yB = yOfZ(o.zB); let moves = 0; const fr0 = window.__fr, T0 = performance.now(); pe('pointerdown', yA);
  const frames = []; let last = performance.now(), on = true; const lp = T => { if (!on) return; frames.push(T - last); last = T; requestAnimationFrame(lp) }; requestAnimationFrame(lp);
  await new Promise(res => { const iv = setInterval(() => { const f = (performance.now() - T0) / o.ms; if (f >= 1) { clearInterval(iv); res(); return } for (let i = 0; i < 4; i++) { moves++; pe('pointermove', yA + (yB - yA) * (0.5 - 0.5 * Math.cos(f * 2 * Math.PI * o.turns))) } }, 4) });
  if (o.rest) { pe('pointermove', yOfZ(o.zEnd)); await new Promise(r => setTimeout(r, o.rest)) }
  const midLive = { live: !!(BWLAY.LM[id] && BWLAY.LM[id]._live), d: (s.root.querySelector('[data-ly="d"]') || {}).textContent || '', mapDraws: nD, tiles: C.tiles || 0, resize: C.resize || 0, fit: C.fit || 0 }; delete LMx._draw;
  pe('pointermove', yOfZ(o.zEnd)); pe('pointerup', yOfZ(o.zEnd)); const T1 = performance.now(); on = false; s.c.onPick = o0;
  await new Promise(r => setTimeout(r, 600));
  frames.shift(); const fs = frames.slice().sort((a, b) => a - b);
  return { moves, picks: [...perFrame.values()].reduce((a, b) => a + b, 0), maxPerFrame: Math.max(0, ...perFrame.values()), frames: frames.length, fps: +(1000 * frames.length / (T1 - T0)).toFixed(1), p95: +(fs[Math.floor(fs.length * 0.95)] || 0).toFixed(1), C: JSON.parse(JSON.stringify(C)), midLive, z: s.z } }, [id, o]);

for (const t of TABS) {
  const id = ID[t];
  if (t === 'region') {
    await tab('region');
    for (let i = 0; i < 60 && !(await ev(() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' && !!document.querySelector('#r-sites') })); i++) await wait(500);
  } else {
    await tab(t); await step(t, 4); await wait(400);
    await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'gas') d(S.gas); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle']; S.A.step = 60 } if (t === 'eco') { d(S.eco); S.eco.step = 60 } }, t);
    await ev(b => { const x = document.querySelector(b); if (x) x.click() }, RUN[t]);
    for (let i = 0; i < 600 && await stage(t) !== 'res'; i++) await wait(500);
  }
  await wait(2000);
  await step(t, 6); await wait(1000); await ev(() => document.querySelector('#wx-reg [data-wxr="hoehe"]') && document.querySelector('#wx-reg [data-wxr="hoehe"]').click()); await wait(700);
  await ev(() => { const d = [...document.querySelectorAll('#t-wetter details.lydet')].find(x => x.getClientRects().length); if (d && !d.open) d.querySelector('summary').click() }); await wait(1500);
  const has = await ev(id => { const s = BWLAY.state(id); return !!(s && s.c && s.c.full && BWLAY.LM[id] && BWLAY.LM[id].host.getClientRects().length) }, id);
  ok(has, t + ': Höhenprofil mit Karte daneben offen (' + id + ')'); if (!has) continue;
  await ev(id => BWLAY.state(id).svg.scrollIntoView({ block: 'center' }), id); await wait(800); await instr();
  const zr = await ev(id => { const c = BWLAY.state(id).c; return { zMin: c.zMin, zMax: c.zMax } }, id), zA = zr.zMin + 250, zB = zr.zMax - 100, zEnd = zr.zMin + Math.round((zr.zMax - zr.zMin) * 0.6 / 50) * 50;

  /* 1) Ziehen: Rechnungen je Bild, Karte nur Zieh-Ebene */
  await reset();
  const D = await drag(id, { zA, zB, zEnd, ms: 2500, turns: 2, rest: 400 });
  const nDraw = D.midLive.mapDraws;
  console.log('   ' + t + ': ' + D.moves + ' Bewegungen, ' + D.picks + ' Bahnen in ' + D.frames + ' Bildern, ' + D.fps + ' Bilder/s (p95 ' + D.p95 + ' ms), Kartenbilder beim Ziehen ' + nDraw + ', Zieh-Ebene ' + (D.C.live || 0) + ', Kacheln ' + (D.C.tiles || 0));
  ok(D.picks >= 5 && D.maxPerFrame <= 1, t + ': höchstens eine Rechnung je Bild (' + D.picks + ' Bahnen für ' + D.moves + ' Bewegungen, max. ' + D.maxPerFrame + ' je Bild)');
  ok((D.C.live || 0) >= D.picks - 1 && nDraw <= 1 && !D.midLive.resize && !D.midLive.fit, t + ': Karte zeichnet beim Ziehen nur die Zieh-Ebene (' + (D.C.live || 0) + '×), Karte selbst ' + nDraw + '× (einmal beim Anfassen), Leinwand neu ' + D.midLive.resize + '×, Einpassen ' + D.midLive.fit + '×');
  ok(D.midLive.tiles <= nDraw, t + ': keine Kacheln neu beim Ziehen (' + D.midLive.tiles + ' Kachelgänge, nur im Bild beim Anfassen)');
  ok(D.midLive.live && /die ganze Fahrt/.test(D.midLive.d), t + ': Finger ruht → Text zur ganzen Fahrt nachgeführt («' + D.midLive.d.slice(0, 60) + '»)');
  ok(D.z === zEnd, t + ': Ballon steht nach dem Loslassen auf der Zielhöhe (' + D.z + ' m)');
  const A = await snap(id);
  /* 2) bitgleich: dieselbe Höhe über die bisherige Höhenwahl (setZ, ohne Ziehen, ohne Zwischenspeicher) */
  await ev(([id, z]) => { BWLAY.setZ(id, z) }, [id, zA]); await wait(500);
  await ev(([id, z]) => { const s = BWLAY.state(id); s.pc = null; BWLAY.setZ(id, z) }, [id, zEnd]); await wait(600);
  const Bs = await snap(id); await ev(id => { BWLAY.state(id).pc = new Map() }, id);
  const fresh = await ev(([id, z]) => JSON.stringify(BWLAY.pathFull(BWLAY.state(id).c.full, z)), [id, zEnd]);
  const a = JSON.parse(A), b = JSON.parse(Bs);
  ok(a.path === fresh && b.path === fresh, t + ': Bahn nach dem Loslassen bitgleich mit frischer Rechnung (' + JSON.parse(fresh).length + ' Punkte)');
  const diff = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  ok(A === Bs, t + ': Ergebnis nach Loslassen gleich wie bisherige Höhenwahl (Texte, Karte, Punkte)' + (diff.length ? ' – anders: ' + diff.join(', ') : ''));
  ok(!a.live && !a.lvShown && a.lines.some(l => l.sel), t + ': nach dem Loslassen Zieh-Ebene weg, gewählte Bahn in der Karte');

  /* 3) Karte verschieben (lange Bahn): höchstens ein Kartenbild je Bildschirmbild */
  await reset();
  const pan = await ev(async id => { const m = BWLAY.LM[id], cv = m.cv, r = cv.getBoundingClientRect(), C = window.__C; const per = new Map(); const g = m._draw; m._draw = function () { per.set(window.__fr, (per.get(window.__fr) || 0) + 1); return g.apply(this, arguments) };
    const pe = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 11, bubbles: true, cancelable: true, pointerType: 'mouse', button: 0, buttons: t === 'pointerup' ? 0 : 1, isPrimary: true }));
    const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2; pe('pointerdown', x0, y0); let k = 0; const T0 = performance.now();
    await new Promise(res => { const iv = setInterval(() => { const f = (performance.now() - T0) / 1500; if (f >= 1) { clearInterval(iv); res(); return } for (let i = 0; i < 4; i++) { k++; pe('pointermove', x0 + Math.sin(f * 6.28) * 120, y0 + f * 60) } }, 4) });
    pe('pointerup', x0, y0 + 60); await new Promise(r => setTimeout(r, 400)); m._draw = g; delete m._draw;
    return { k, frames: per.size, max: Math.max(0, ...per.values()), tot: [...per.values()].reduce((a, b) => a + b, 0) } }, id);
  ok(pan.max <= 1 && pan.tot >= 3, t + ': Karte verschieben: höchstens ein Kartenbild je Bild (' + pan.tot + ' Bilder für ' + pan.k + ' Bewegungen)');

  /* 4) Messung (Anzeige): normal und mit 4-facher CPU-Drosselung */
  for (const thr of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr }); await cdp.send('Performance.enable');
    const g0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const X = await drag(id, { zA, zB, zEnd: zA, ms: 3000, turns: 2 });
    const g1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const sc = (g1.ScriptDuration - g0.ScriptDuration) * 1000;
    console.log('   Messung ' + t + ' ' + thr + '×: ' + X.fps + ' Bilder/s (p95 ' + X.p95 + ' ms), ' + X.picks + ' Bahnen, Skript ' + (sc / Math.max(1, X.picks)).toFixed(1) + ' ms je Bahn, max. ' + X.maxPerFrame + ' je Bild');
    ok(X.maxPerFrame <= 1, t + ' ' + thr + '×: höchstens eine Rechnung je Bild');
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «Ziehen» fehlgeschlagen' : 'alle ' + n + ' Tests «Ziehen» bestanden'); process.exit(bad ? 1 : 0);
