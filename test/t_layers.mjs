/* Schichten-Baustein im Reiter Region (layers.js): echte Rechnung der App mit erfundenem Wetter (test/mock.js: Wind dreht und nimmt mit der Höhe zu,
   Wolken 2000–3000 m). Prüft: Höhenprofil als Regler (Tastatur, Ziehen), Fahrtlinie wechselt mit der Höhe, gleiche Zahlen wie die bisherige
   Höhenauswahl (Fächer: «+500 m → … km»), gesperrte Schichten nur nach den Regeln der App (Wolken, Scherung), Einheiten des Nutzers, Karte.
   Mit --shots: Bilder Handy 390 px, iPad quer, Desktop, je hell und dunkel unter /tmp/schichten-*.png (Kacheln gesperrt → Vektorkarte).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_layers.mjs [--shots] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: 6 + Math.max(0, z - 500) / 60, dir: (200 + Math.max(0, z - 500) / 25) % 360 }), { elev: () => 560 });
const om = u => { const j = M(u); (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly && o.hourly.cloud_cover_800hPa) o.hourly.cloud_cover_800hPa = o.hourly.cloud_cover_800hPa.map(() => 90) }); const d0 = 0, d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const PORT = 8821, H = 'http://localhost:' + PORT, SHOTS = process.argv.includes('--shots'); let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(vp, scheme) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: scheme, viewport: vp, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  const META = () => ({ last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400, last_run_availability_time: Math.floor(Date.now() / 1000) - 3600, update_interval_seconds: 10800 });
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: META() }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { console.log('   (Mock ohne Antwort: ' + u.split('?')[0] + ')'); return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding|meta\.json/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400, last_run_availability_time: Math.floor(Date.now() / 1000) - 3600, update_interval_seconds: 10800 } }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic/, r => r.abort());
  const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 4).join(' ').replace(/https?:\/\/localhost:\d+\//g, '')));
  await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(3000);
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
  await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m\nTestwiese;46.9585;7.4650;560\n') }); await p.waitForTimeout(1200);
  await p.goto(H + '/#region'); await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
  for (let i = 0; i < 40 && !(await p.$('#r-lay svg')); i++) await p.waitForTimeout(500);
  for (let i = 0; i < 240 && !(await p.evaluate(() => { const c = window.BW.trajCtx && window.BW.trajCtx(); return !!(c && c.avail.length && document.querySelector('#r-lay svg')) })); i++) await p.waitForTimeout(500);
  await p.waitForTimeout(1500); return { ctx, p, errs };
}
/* Geführter Ablauf (flow.js): Karte mit Fahrtlinie = Schritt 6 «Trajektorie» im Reiter Region; das Höhenprofil (#r-lay) liegt im Reiter «Wetter», Register «Höhenwind» (Schritt 7) */
const toRes = async p => { await p.evaluate(() => window.BWFL.go('region', 'res')); await p.waitForTimeout(1200) };
const toHoehe = async p => { await p.evaluate(() => window.BWFL.go('region', 'wx')); await p.waitForTimeout(600); await p.evaluate(() => { const b = document.querySelector('#wx-reg [data-wxr="hoehe"]'); if (b) b.click() }); await p.waitForTimeout(1200) };
{ const { ctx, p, errs } = await open({ width: 390, height: 844 }, 'light');
  await toRes(p); const kwA = await p.evaluate(() => { const m = window.BW.mapR; m.draw(); const l = m.ov.lines.find(l => l.width > 4); return { vis: !!document.querySelector('#r-map').offsetParent, flag: l && l.kw, marks: window.BWKW.marks(l).map(k => k.lab), hit: (m._kwHit || []).length, ticks: !!(l && l.ticks) } });
  ok(kwA.vis && kwA.flag === 1 && kwA.marks.length >= 2 && kwA.marks.every(t => /^\d\d:\d\d · /.test(t)) && kwA.hit === kwA.marks.length, 'Karte (Schritt Trajektorie): gewählte Linie trägt kartenwind-Schilder «hh:mm · Höhe · Richtung Stärke», gezeichnet ' + kwA.hit + ' von ' + kwA.marks.length + ' (' + kwA.marks.join(' | ') + ')');
  await toHoehe(p);
  ok(!!(await p.$('#r-lay svg[role="slider"][tabindex="0"]')) && await p.evaluate(() => { const r = document.querySelector('#r-lay svg').getBoundingClientRect(); return r.height > 150 && document.querySelector('#t-wetter').dataset.wxr === 'hoehe' }), 'Region: Schichten-Baustein mit Höhenprofil als Regler im Reiter Wetter, Register Höhenwind (bedienbar per Tastatur, sichtbar)');
  const st = () => p.evaluate(() => { const s = window.BWLAY.state('region'), e = s.path[s.path.length - 1], ov = window.BW.mapR && window.BW.mapR.ov; return { z: s.z, e: [e.lat, e.lon], txt: s.root.innerText, now: +s.svg.getAttribute('aria-valuenow'), sel: ov && ov.lines.find(l => l.width > 4), kw: (() => { const m = window.BW.mapR, l = m && m.ov && m.ov.lines.find(l => l.width > 4); return l && window.BWKW ? { flag: l.kw, marks: window.BWKW.marks(l).map(k => k.lab), hit: (m._kwHit || []).length } : null })(), pale: ov ? ov.lines.filter(l => l.dash).length : 0 } });
  const a = await st();
  ok(a.sel && Math.abs(a.sel.z - a.z) < 1 && a.pale === 8 && a.kw && a.kw.flag === 1 && a.kw.marks.length >= 2 && a.kw.marks.every(t => /^\d\d:\d\d · /.test(t)), 'Karte: gewählte Höhe kräftig, mit Zeitbeschriftungen (' + (a.kw && a.kw.marks.join(' | ')) + '), 8 Höhen als blasser Fächer')
  ok(/ICON-D2|ICON-EU|ECMWF|GFS/.test(a.txt) && /Lauf \d\d\.\d\d\. \d\dZ/.test(a.txt), 'Modellname und Laufzeit klein dabei');
  /* Seit 7137b18 (Wunsch David 15.12.2026 14:18) zeigt der Baustein die GANZE Fahrt mit der gewählten Höhe: ab dem echten Start mit der Steigrate auf die Höhe,
     dann konstant bis zum Ende der Fahrtdauer im zeitabhängigen Windfeld des Reiters. Der Fächer «+500 m → … km» (konstante Höhe ab Start) ist damit bewusst
     eine andere Grösse. Eine Wahrheit heisst jetzt: derselbe Modellwind wie die Trajektorien des Reiters, Text = gezeichnete Linie, Linie = unabhängig nachgerechnet. */
  await p.evaluate(() => { const S = window.BWLAY.state('region'), c = S.c; window.BWLAY.setZ('region', c.elev + 10 + 500) });
  await p.waitForTimeout(400); const b = await st();
  const one = await p.evaluate(() => { const s = window.BWLAY.state('region'), F = s.c.full, X = window.BW.trajCtx(), m = X.avail[0], e = s.path[s.path.length - 1]; let dw = 0;
    for (let i = 0; i < s.path.length; i += 5) { const q = s.path[i], a = F.wind(q.lat, q.lon, q.alt, q.t), w = window.B.windF(m.F, q.lat, q.lon, q.alt, q.t); dw = Math.max(dw, Math.hypot(a[0] - w[0], a[1] - w[1])) }
    const d = window.B.dist(F.lat, F.lon, e.lat, e.lon); return { dw, d: d.toFixed(1), txt: s.root.querySelector('[data-ly="d"]').textContent, start: F.lat === X.S.lat && F.lon === X.S.lon && F.t0 === X.t0 && F.dur === window.BW.Q.dur } });
  console.log('   ', JSON.stringify(one.txt)); ok(one.start && one.dw < 1e-9 && one.txt.replace(/[\u00a0\u202f]/g, ' ').includes('die ganze Fahrt: ' + one.d + ' km'), 'eine Wahrheit: ganze Fahrt ab Start und Dauer des Reiters, mit dessen Modellwind; Text = Linie (' + one.d + ' km, Wind-Abweichung ' + one.dw + ')');
  const tr = await p.evaluate(() => { const X = window.BW.trajCtx(), s = window.BWLAY.state('region'), F = s.c.full, m = X.avail[0], w = (a, b, z, t) => window.B.windF(m.F, a, b, z, t), z = s.z;
    /* unabhängig nachgerechnet: Steigen mit F.climb in 60-s-Schritten, danach B.traj auf konstanter Höhe bis zum Ende der Fahrtdauer */
    const end = X.t0 + window.BW.Q.dur * 60000, cl = Math.max(0.3, +F.climb || 3); let lat = X.S.lat, lon = X.S.lon, alt = F.alt0 != null ? F.alt0 : F.elev, t = X.t0;
    while (t < end && Math.abs(alt - z) > 1) { const v = w(lat, lon, alt, t), n = window.B.advance(lat, lon, v[0], v[1], 60); lat = n[0]; lon = n[1]; alt = alt < z ? Math.min(z, alt + cl * 60) : Math.max(z, alt - cl * 60); t += 60000 }
    const rest = Math.max(0, (end - t) / 60000); if (rest >= 1) { const q = window.B.traj(w, lat, lon, z, t, rest, rest > 600 ? 4 : 2), e = q[q.length - 1]; lat = e.lat; lon = e.lon }
    const f = s.path[s.path.length - 1]; return Math.abs(lat - f.lat) + Math.abs(lon - f.lon) });
  ok(tr < 1e-9, 'Fahrtlinie = Steigen mit der Steigrate, dann B.traj mit Modellwind bis zum Ende der Dauer des Reiters (Abweichung ' + tr + ')');
  /* Tastatur */
  await p.focus('#r-lay svg'); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowUp'); await p.keyboard.press('Shift+ArrowUp'); await p.waitForTimeout(300);
  const c = await st(); ok(c.z === b.z + 450 && c.now === Math.round(c.z) && (c.e[0] !== b.e[0] || c.e[1] !== b.e[1]) && Math.abs(c.sel.z - c.z) < 1, 'Tastatur: 4× ↑ und Umschalt+↑ = +450 m, Linie und Karte wechseln');
  await p.keyboard.press('Home'); await p.waitForTimeout(200); const h = await st(); ok(Math.abs(h.z - (560 + 10)) < 1, 'Pos1: tiefste Höhe');
  /* Ziehen */
  const box = await (await p.$('#r-lay svg')).boundingBox(); await p.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.9); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.3, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
  const d = await st(); ok(d.z > h.z + 1200, 'Ziehen nach oben: ' + Math.round(h.z) + ' → ' + Math.round(d.z) + ' m');
  /* Wind passt zur Höhe: Anzeige = Modellwind auf dieser Höhe */
  const wk = await p.evaluate(() => { const s = window.BWLAY.state('region'), c = s.c, w = c.wind(c.lat, c.lon, s.z, c.t0); return { kmh: Math.round(Math.hypot(w[0], w[1]) * 3.6), txt: s.root.querySelector('[data-ly="w"]').textContent } });
  ok(new RegExp('· ' + wk.kmh + '\\s*km/h').test(wk.txt), 'Wind in der Anzeige = Modellwind auf der Höhe (' + wk.txt + ')');
  /* gesperrte Schichten nach den Regeln der App: Wolken (Mock 2000–3000 m) und Scherung */
  await p.evaluate(() => { const S = window.BW.SET; S.cloud = Object.assign({}, S.cloud, { on: true, cov: 50, thru: 0 }); window.BW.ST.surf && window.BW.renderRegion && window.BW.renderRegion() }); await p.waitForTimeout(800);
  const bl = await p.evaluate(() => { const s = window.BWLAY.state('region'); return s.bands.map(b => Math.round(b.z) + ':' + b.why.join('+')) });
  ok(bl.some(x => /cloud/.test(x)) && bl.filter(x => /cloud/.test(x)).every(x => +x.split(':')[0] >= 1200 && +x.split(':')[0] <= 3000), 'Wolkenregel an: gesperrte Schichten nur um die Wolkenschicht (800 hPa) (' + bl.filter(x => /cloud/.test(x)).length + ' Schichten, ' + bl.find(x => /cloud/.test(x)) + ' …)');
  /* Grenze: knapp unter, in und knapp über der gesperrten Zone – Text, Schraffur und unabhängige Bewertung (B.cloudBlock entlang B.traj) stimmen überein */
  const edge = await p.evaluate(async () => { const s = window.BWLAY.state('region'), c = s.c, cz = s.bands.filter(b => b.why.includes('cloud')).map(b => b.z), lo = Math.min(...cz), hi = Math.max(...cz), out = [];
    for (const z of [lo - 50, lo, (lo + hi) / 2 - ((lo + hi) / 2 - c.zMin) % 50, hi, hi + 50]) { window.BWLAY.setZ('region', z); /* Bahn und Text seit 7137b18 gedrosselt (150 ms) */ await new Promise(r => setTimeout(r, 250)); const t = s.root.querySelector('[data-ly="why"]'), txt = t.hidden ? '' : t.textContent;
      const path = window.B.traj(c.wind, c.lat, c.lon, s.z, c.t0, c.dur), ref = path.some(p => window.B.cloudBlock(c.F, p.lat, p.lon, null, s.z, c.t0 + p.min * 60000, c.cloud));
      const my = +s.mk.getAttribute('transform').match(/translate\(0 ([\d.]+)/)[1], hatch = [...s.svg.querySelectorAll('rect.lyband')].some(r => { const y = +r.getAttribute('y'), h = +r.getAttribute('height'); return my >= y - 0.01 && my <= y + h + 0.01 });
      /* gesperrt: schraffierter Rahmen umschliesst den ganzen Ballon (Hülle und Korb), frei: kein Rahmen */
      const cg = s.mk.querySelector('rect.lycage'), bb = s.mk.querySelector('.lybal').getBBox(), cb = cg && cg.style.display !== 'none' ? cg.getBBox() : null, tf = s.mk.querySelector('.lybal').parentNode.transform.baseVal.consolidate().matrix;
      const cage = !!cb && cb.x <= bb.x + tf.e && cb.x + cb.width >= bb.x + bb.width + tf.e && cb.y <= bb.y + tf.f && cb.y + cb.height >= bb.y + bb.height + tf.f + 5;
      out.push({ z: s.z, txt: /Wolken/.test(txt), ref, hatch, cage }) } return out });
  ok(edge.every(e => e.txt === e.ref && e.hatch === e.ref && e.cage === e.ref) && edge[0].ref === false && edge[1].ref === true && edge[4].ref === false, 'Grenze der Wolkenzone: Text = Schraffur = Rahmen um den Ballon = Bewertung der App (' + edge.map(e => e.z + ' m ' + (e.ref ? 'gesperrt' : 'frei')).join(', ') + ')');
  await p.evaluate(() => window.BWLAY.setZ('region', 1950)); await p.waitForTimeout(300);
  ok(/Gesperrt: Wolken/.test((await st()).txt), 'auf 1950 m (800 hPa): «Gesperrt: Wolken»');
  await p.evaluate(() => { const S = window.BW.SET; S.cloud.on = false; S.std = Object.assign({}, S.std, { shear: 3 }); window.BW.renderRegion && window.BW.renderRegion() }); await p.waitForTimeout(800);
  const sh = await p.evaluate(() => window.BWLAY.state('region').bands.map(b => b.why.join('+')));
  ok(sh.length && sh.every(x => x === 'shear'), 'Wolkenregel aus, Scherungsgrenze 3 km/h: nur Scherung markiert (' + sh.length + ')');
  await p.evaluate(() => { const S = window.BW.SET; S.std.shear = 0; window.BW.renderRegion && window.BW.renderRegion() }); await p.waitForTimeout(800);
  ok((await p.evaluate(() => window.BWLAY.state('region').bands.length)) === 0, 'ohne Regeln: nichts gesperrt (keine eigene Bewertung)');
  /* Einheiten */
  await p.evaluate(() => { window.U.set({ alt: 'ft', wind: 'kt', dist: 'NM' }); window.BW.renderRegion && window.BW.renderRegion() }); await p.waitForTimeout(800);
  const u = await st(); const ro = u.txt.split('\n').filter(l => /→|°|Grund|die ganze Fahrt/.test(l)).join(' | '); ok(/\sft/.test(ro) && /\skt/.test(ro) && /\sNM/.test(ro), 'Einheiten des Nutzers: ft, kt, NM (' + ro + ')');
  await p.evaluate(() => { window.U.set({}); window.BW.renderRegion && window.BW.renderRegion() });
  ok(!errs.length, 'keine Skriptfehler' + (errs.length ? ': ' + errs[0] : ''));
  await ctx.close() }
{ const { ctx, p } = await open({ width: 1440, height: 900 }, 'light'); await toRes(p); const gm = await p.evaluate(() => { const m = document.querySelector('#r-map').getBoundingClientRect(); return [m.width, m.height] }); await toHoehe(p);
  const g = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), l = r('#r-lay'), v = r('#r-lay svg'); return { l: [l.left, l.top, l.height, v.height, v.bottom - l.bottom], vis: !!document.querySelector('#r-lay').offsetParent } });
  console.log('   geom', JSON.stringify(gm), JSON.stringify(g));
  ok(gm[0] > 500 && gm[1] > 250 && g.vis && g.l[3] >= 250 && g.l[4] <= 1, 'breiter Bildschirm: Karte im Schritt Trajektorie (' + Math.round(gm[0]) + '×' + Math.round(gm[1]) + ' px), Höhenprofil im Register Höhenwind sichtbar und gross genug (Spalte ' + Math.round(g.l[2]) + ' px, Profil ' + Math.round(g.l[3]) + ' px, ragt nicht heraus)'); await ctx.close() }
if (SHOTS) for (const [nm, vp] of [['handy', { width: 390, height: 844 }], ['ipad', { width: 1180, height: 820 }], ['desktop', { width: 1440, height: 900 }]]) for (const sc of ['light', 'dark']) {
  const { ctx, p } = await open(vp, sc); await toHoehe(p); await p.evaluate(() => { const c = window.BWLAY.state('region').c; window.BWLAY.setZ('region', c.elev + 10 + 1200); const e = document.querySelector('#r-lay'); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70) }); await p.waitForTimeout(800);
  await p.screenshot({ path: '/tmp/schichten-' + nm + '-' + (sc === 'light' ? 'hell' : 'dunkel') + '.png' }); await ctx.close() }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Schichten-Tests fehlgeschlagen' : 'alle ' + n + ' Schichten-Tests bestanden'); process.exit(bad ? 1 : 0);
