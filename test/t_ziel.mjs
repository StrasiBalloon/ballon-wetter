/* Reiter «Ziel» im echten Browser (1.1.2027): Rückwärtsplanung «Landeort angeben – Startplatz finden», dazu das neu geordnete Benutzer-Menü
   mit «Nachrechnen» (kein Reiter in der Leiste mehr) und das zusammengelegte Fenster «Rückmeldung / Etwas funktioniert nicht».
   Seit 1.1.2027 abends: Ablauf «wann absteigen», Anflug tief im Tal, Seitenansicht, Zwischenpunkte auf der Karte, Talwind-Schicht aus ICON-CH,
   Startpunkt am Berg → nächster Talboden.
   Wetter erfunden (test/mock.js): unten 9 km/h, darüber 28 km/h aus NW/NNW. Der Bodenwind des feinen Modells (ICON-CH) kommt in Teil B aus einer
   anderen Richtung – dann muss die Talwind-Warnung stehen. Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_ziel.mjs [--shots]   Bilder: /tmp/ziel-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js');
const wnd = (la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), M = mock.make(wnd, { elev: () => 500 }), MCH = { same: M, tal: mock.make(() => ({ sp: 14, dir: 120 }), { elev: () => 500 }) };
let CHMODE = 'same';
const om = u => { const j = (/meteoswiss_icon/.test(u) ? MCH[CHMODE] : M)(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(view, nm, lang, dark) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: lang === 'en' ? 'en-GB' : 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: dark ? 'dark' : 'light', viewport: view, deviceScaleFactor: 1, hasTouch: view.width < 700 });
  await ctx.addInitScript(l => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); if (l) localStorage.setItem('bwLang', l) } catch (e) {} }, lang || '');
  const CALLS = [];
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = [], REQ = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss()); p.on('request', q => REQ.push(q.url()));
  await p.goto(H + '/__login?u=' + nm); await p.waitForTimeout(3500);
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
  return { ctx, p, ERR, CALLS, REQ };
}
const calc = async p => { await p.click('#z-run'); for (let i = 0; i < 120 && !(await p.evaluate(() => !BWZ.ST.busy && (!!BWZ.ST.res || !!BWZ.ST.err))); i++) await p.waitForTimeout(500); await p.waitForTimeout(1500) };

/* ===== A: Handy 390 px, Admin ===== */
{ const { p, ERR, CALLS, REQ } = await open({ width: 390, height: 844 }, 'david');
  /* A1 Reiterleiste und Menü */
  let s = await p.evaluate(() => { const T = [...document.querySelectorAll('#tabs button[data-tab]')].filter(b => !b.hidden && b.getClientRects().length).map(b => b.dataset.tab); return { T, nach: document.querySelector('#tabs button[data-tab="nach"]').hidden } });
  ok(s.T.indexOf('ziel') === s.T.indexOf('region') + 1 && !s.T.includes('nach') && s.nach, 'Reiterleiste: «Ziel» gleich nach «Region», «Nachrechnen» steht nicht mehr in der Leiste (' + s.T.join(', ') + ')');
  await p.click('#acct-ic'); await p.waitForTimeout(300);
  s = await p.evaluate(() => { const m = document.querySelector('#acct-menu'), r = m.getBoundingClientRect(); return { g: [...m.querySelectorAll('.acct-g')].map(x => x.textContent), e: [...m.querySelectorAll('a,button,select')].map(x => x.tagName === 'SELECT' ? 'Ansicht' : x.textContent.trim()), in: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, dup: m.querySelectorAll('.acct-help,[data-wa],[data-bug],[data-tour]').length } });
  ok(s.g.join('|') === 'Fahrten|Konto|Hilfe|Admin', 'Menü in vier Gruppen: ' + s.g.join(' · '));
  ok(s.e.join('|') === 'Favoriten|Nachrechnen|Mein Profil|Hilfe & Tutorial|Rückmeldung & Probleme|Ansicht|Admin-Dashboard|Verwaltung|Abmelden' && !s.dup, 'Menü: je Thema ein Eintrag, keine doppelten Wege mehr (' + s.e.join(', ') + ')');
  ok(s.in, 'Menü liegt auf dem Handy ganz im Bild');
  if (SHOTS) await p.screenshot({ path: '/tmp/ziel-menu.png' });
  await p.click('#acct-menu [data-mfnach]'); await p.waitForTimeout(600);
  s = await p.evaluate(() => ({ vis: !document.querySelector('#t-nach').hidden, hash: location.hash, bar: document.querySelector('#tabs button[data-tab="nach"]').hidden, menu: document.querySelector('#acct-menu').hidden }));
  ok(s.vis && s.hash === '#nach' && s.bar && s.menu, 'Menü «Nachrechnen» öffnet die Ansicht, der Reiter bleibt aus der Leiste, das Menü schliesst');
  /* A2 Rückmeldung und Problem in einem Fenster */
  await p.click('#acct-ic'); await p.click('#acct-menu [data-fb]'); await p.waitForTimeout(400);
  s = await p.evaluate(() => ({ seg: !document.querySelector('#fb-seg').hidden, h: document.querySelector('#fb-h').textContent, trip: document.querySelector('#fb-tripl').hidden }));
  ok(s.seg && /Rückmeldung/.test(s.h), 'Rückmelde-Fenster mit Umschalter «Rückmeldung | Etwas funktioniert nicht»');
  await p.click('#fb-seg [data-fbm="bug"]'); await p.waitForTimeout(200);
  s = await p.evaluate(() => ({ h: document.querySelector('#fb-h').textContent, a: document.querySelector('#fb-a').textContent, trip: document.querySelector('#fb-tripl').hidden, on: document.querySelector('#fb-seg .on').dataset.fbm }));
  ok(s.h === 'Problem melden' && /letzten Schritte/.test(s.a) && s.trip && s.on === 'bug', 'Umschalten auf «Etwas funktioniert nicht»: Fehlerbericht mit den letzten Schritten, ohne «Fahrt mitsenden»');
  let BUG = null; await p.route(/\/api\/bug$/, r => { BUG = JSON.parse(r.request().postData() || '{}'); return r.fulfill({ json: { ok: true, id: 'T1' } }) });
  await p.fill('#fb-txt', 'Testbericht: Knopf reagiert nicht.'); await p.click('#fb-send'); await p.waitForTimeout(600);
  ok(BUG && BUG.text === 'Testbericht: Knopf reagiert nicht.' && BUG.info && Array.isArray(BUG.ev) && /angekommen\. Nr\. T1/.test(await p.textContent('#fb-msg')), 'Fehlerbericht geht mit Angaben zum Gerät und den letzten Schritten an /api/bug');
  await p.evaluate(() => BWFB.close());
  /* A3 Ziel: Eingabe */
  await p.evaluate(() => { location.hash = '#ziel' }); await p.waitForTimeout(800);
  s = await p.evaluate(() => ({ vis: !document.querySelector('#t-ziel').hidden, dis: document.querySelector('#z-run').disabled, map: document.querySelector('#z-mapc').hidden, box: !!document.querySelector('#sb-q-ziel') }));
  ok(s.vis && s.dis && s.map && s.box, 'Ziel: ohne Landeort ist «Startgebiet berechnen» gesperrt, die Ortssuche steht bereit');
  await p.fill('#sb-q-ziel', '46.9500, 7.4500'); await p.waitForSelector('#sb-r-ziel .sbhit', { timeout: 8000 }); await p.waitForTimeout(2500); await p.click('#sb-r-ziel .sbhit'); await p.waitForTimeout(800);
  s = await p.evaluate(() => ({ t: BW.SET.ziel.tgt, dis: document.querySelector('#z-run').disabled, map: !document.querySelector('#z-mapc').hidden, mk: (BW.mapZ.ov.marks || []).map(m => m.label) }));
  ok(s.t && Math.abs(s.t.lat - 46.95) < 1e-4 && !s.dis && s.map && s.mk.some(x => /^Ziel/.test(x)) && !/Startplatz/.test(s.t.n), 'Ziel gewählt: Karte zeigt das Ziel, der Name heisst nicht «Startplatz» (' + (s.t && s.t.n) + ')');
  await p.selectOption('[data-zq="day"]', '1'); await p.fill('[data-zq="hm"]', '09:00'); await p.dispatchEvent('[data-zq="hm"]', 'change'); await p.selectOption('[data-zq="dur"]', '60'); await p.selectOption('[data-zq="maxAlt"]', '3000'); await p.waitForTimeout(300);
  /* A4 Rechnung */
  const r0 = REQ.length; await calc(p); const during = REQ.slice(r0);
  s = await p.evaluate(() => { const R = BWZ.ST.res; if (!R) return { err: BWZ.ST.err }; return { err: BWZ.ST.err, tA: R.tA, rows: R.rows.map(r => ({ z: r.z, km: r.km, br: r.br, miss: r.r.miss, dur: r.r.dur, land: r.r.land.t, t0: r.r.t0, n: r.pts.length, sp: r.spread, per: r.per.length })), H: R.H.length, own: R.own.length, mods: R.mods.map(m => m.id), tr: document.querySelectorAll('#z-res tr[data-zrow]').length, sel: document.querySelectorAll('#z-res tr.sel').length, txt: document.querySelector('#z-res').textContent } });
  ok(!s.err && s.rows && s.rows.length >= 4 && s.tr === s.rows.length && s.sel === 1, 'Startgebiet gerechnet: ' + (s.rows ? s.rows.length : 0) + ' Fahrhöhen, eine vorgewählt' + (s.err ? ' – FEHLER: ' + s.err : ''));
  if (s.rows) {
    ok(s.rows.every(r => r.miss < 150 && Math.abs(r.land - s.tA) < 120000 && Math.abs(r.dur - 60) < 4), 'jede Höhe: Vorwärtsfahrt landet am Ziel (höchstens ' + Math.round(Math.max(...s.rows.map(r => r.miss))) + ' m daneben), zur Ankunftszeit, nach 60 min');
    ok(s.rows.every(r => r.br > 285 && r.br < 350), 'Startpunkte liegen im Luv (NW bis NNW des Ziels: ' + s.rows.map(r => Math.round(r.br) + '°').join(', ') + ')');
    const hi = s.rows[s.rows.length - 1], lo = s.rows[0]; ok(hi.km > lo.km + 3 && lo.km > 4 && hi.km < 45, 'höher = weiter weg (unten ' + lo.km.toFixed(1) + ' km, oben ' + hi.km.toFixed(1) + ' km bei 28 km/h Höhenwind)');
    ok(s.rows.every(r => r.n >= 3 && r.per >= 2 && r.sp != null && r.sp < 1) && s.H >= 3 && s.mods.length >= 2, 'je Höhe eine Linie (kürzere/längere Fahrt), Startgebiet als Umriss, Modellvergleich je Höhe (erfundenes Wetter: alle Modelle gleich, ± ' + Math.max(...s.rows.map(r => r.sp)).toFixed(2) + ' km)');
    ok(/Keiner deiner Startplätze liegt im Startgebiet/.test(s.txt) && s.own === 0, 'ohne eigenen Startplatz im Gebiet: klarer Hinweis statt leerer Liste'); }
  s = await p.evaluate(() => ({ L: BW.mapZ.ov.lines.length, mk: BW.mapZ.ov.marks.map(m => m.label), docW: document.documentElement.scrollWidth, vw: innerWidth, ch: BWZ.ST.res && BWZ.ST.res.ch, warn: !!document.querySelector('#z-res .zwarn'), wind: (document.querySelector('#z-res .zwind') || {}).textContent || '' }));
  ok(s.L >= 6 && s.mk.some(x => /^Start \d\d:\d\d/.test(x)) && s.mk.some(x => /^Ziel/.test(x)), 'Karte: Linien je Höhe, Startgebiet, gewählte Fahrt mit Startzeit, Ziel');
  /* A4b Ablauf: wann absteigen – Anflug tief (Vorgabe 30 min auf 300 m über dem Ziel), Seitenansicht, Marke auf der Karte */
  { const i3 = await p.evaluate(() => BWZ.ST.res.rows.findIndex(r => r.z >= 1600)); await p.click('#z-res tr[data-zrow="' + i3 + '"]'); await p.waitForTimeout(300);
    const a = await p.evaluate(i3 => { const ws = x => String(x).replace(/\s+/g, ' ').trim(), R = BWZ.ST.res, r = R.rows[i3].r, E = ZIEL.events(r, R.tgt), ab = E.find(e => e.k === 'ab'), li = [...document.querySelectorAll('#z-res .zsteps li')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), sv = document.querySelector('#z-res svg.zside'), sr = sv && sv.getBoundingClientRect();
      return { app: R.app, zA: R.zA, rest: R.rest, legs: r.legs, kinds: E.map(e => e.k).join(','), abMin: ab ? (R.tA - ab.t) / 60000 : null, abKm: ab ? ab.km : null, li, svg: !!sv, svW: sr ? sr.width : 0, cardW: document.querySelector('#z-res .zsel').getBoundingClientRect().width, et: sv ? [...sv.querySelectorAll('text.et')].map(t => ws(t.textContent)) : [], mk: BW.mapZ.ov.marks.map(m => ws(m.label)), tal: R.tal, z: R.rows[i3].z, shape: R.rows.every(q => q.r.legs.length === (q.z <= R.zA ? 1 : 2)), sel: document.querySelector('[data-zq="app"]').value, dis: document.querySelector('[data-zq="app"]').disabled } }, i3);
    ok(a.app === 30 && a.sel === '30' && !a.dis && a.rest.length === 1 && a.rest[0].z === a.zA && a.zA === 800 && a.legs.length === 2 && a.legs[1].z === 800 && a.shape, 'Anflug im Tal (Vorgabe): die letzten 30 min auf 800 m (300 m über dem Ziel), davor die Reisehöhe (' + a.z + ' m)');
    ok(a.kinds === 'start,ab,ldg,land' && a.abMin > 30 && a.abMin < 36 && a.abKm > 3 && a.abKm < 8, 'Ablauf nennt das Absteigen: ' + Math.round(a.abMin) + ' min vor der Ankunft, ' + (a.abKm || 0).toFixed(1) + ' km vor dem Ziel');
    ok(a.li.length === 4 && /^\d\d:\d\d ?Start · steigen auf [\d'’]+ m/.test(a.li[0]) && /^\d\d:\d\d ?absteigen auf 800 m ↓ 2\.0 m\/s · [\d.]+ km vor dem Ziel/.test(a.li[1]) && /absteigen zur Landung/.test(a.li[2]) && /^09:00 ?Landung/.test(a.li[3]), 'Ablauf lesbar: ' + a.li.join(' | '));
    ok(a.svg && a.svW <= a.cardW && a.svW > 250 && a.et.some(t => /^▼ 800 m · \d\d:\d\d$/.test(t)) && a.et.some(t => /^Start \d\d:\d\d$/.test(t)) && a.et.some(t => /^Landung 09:00$/.test(t)), 'Seitenansicht mit Gelände, Fahrhöhe und Höhenwechsel (' + a.et.join(' | ') + '), passt in die Karte (' + Math.round(a.svW) + ' ≤ ' + Math.round(a.cardW) + ' px)');
    ok(a.mk.some(x => /^▼ 800 m \d\d:\d\d$/.test(x)), 'Karte: Marke am Absteigepunkt mit Höhe und Uhrzeit');
    /* A4c Steig- und Sinkraten in m/s (David 1.1.2027 22:08): im Ablauf an jedem Höhenwechsel, in der Seitenansicht an der Flanke */
    { const v = await p.evaluate(() => { const sv = document.querySelector('#z-res svg.zside'), W = sv.viewBox.baseVal.width; return { li: [...document.querySelectorAll('#z-res .zsteps li')].map(x => (x.querySelector('.zvs') || {}).textContent || ''), vs: [...sv.querySelectorAll('text.vs')].map(t => { const b = t.getBBox(); return { t: t.textContent, in: b.x >= 0 && b.x + b.width <= W + 0.5 } }) } });
      ok(v.li[0] === '↑ 2.0 m/s' && v.li[1] === '↓ 2.0 m/s' && v.li[2] === '↓ 2.0 m/s' && v.li[3] === '', 'Ablauf nennt die Raten in m/s: Start ' + v.li[0] + ', absteigen ' + v.li[1] + ', zur Landung ' + v.li[2]);
      ok(v.vs.length === 3 && v.vs.every(q => q.in) && v.vs[0].t === '↑ 2.0 m/s' && v.vs.filter(q => q.t === '↓ 2.0 m/s').length === 2, 'Seitenansicht: Rate an jeder Flanke, innerhalb des Bildes (' + v.vs.map(q => q.t).join(' | ') + ')') }
    /* A4d Wo starten? (David 1.1.2027 22:03: «nicht ganz ersichtlich, wo man starten soll») – ein grosser grüner Start mit Schild, je andere Höhe ein Punkt mit der Höhe,
       Antwortzeile über der Karte, Punkt auf der Karte antippen wählt die Höhe */
    { const m = await p.evaluate(i3 => { const R = BWZ.ST.res, M = BW.mapZ, mk = M.ov.marks, big = mk.filter(q => q.big && q.pill), st = R.rows[i3].r.site, an = document.querySelector('#z-ans'), ar = an.getBoundingClientRect(), mr = document.querySelector('#z-mapc').getBoundingClientRect();
        const dots = R.rows.map((r, i) => i === i3 ? null : mk.find(q => q.kind === 'dot' && q.zrow === i)), fA = r => mk.find(q => q.zrow === R.rows.indexOf(r));
        return { big: big.map(q => q.label), at: big[0] && Math.abs(big[0].lat - st.lat) < 1e-9 && Math.abs(big[0].lon - st.lon) < 1e-9, dots: dots.filter(Boolean).length, rows: R.rows.length, onSite: R.rows.every((r, i) => i === i3 || (dots[i] && Math.abs(dots[i].lat - r.r.site.lat) < 1e-9 && /\d/.test(dots[i].label) && dots[i].r >= 6)), lineLab: M.ov.lines.filter(l => l.label).length, thin: M.ov.lines.filter(l => l.zrow != null).every(l => l.width <= 1.6),
          ans: an.textContent.replace(/\s+/g, ' ').trim(), ansVis: !an.hidden && ar.height > 20 && ar.height < 90 && !!(an.compareDocumentPosition(document.querySelector('#z-mapc')) & 4), co: st.lat.toFixed(4) + ', ' + st.lon.toFixed(4), leg: document.querySelector('#z-leg').textContent.replace(/\s+/g, ' ').trim() } }, i3);
      ok(m.big.length === 1 && /^Start \d\d:\d\d$/.test(m.big[0]) && m.at, 'Karte: genau ein grosser Start mit Schild «' + m.big[0] + '» am Startpunkt der gewählten Fahrt');
      ok(m.dots === m.rows - 1 && m.onSite && !m.lineLab && m.thin, 'Karte: je andere Höhe ein deutlicher Punkt mit der Höhe am Startpunkt (' + m.dots + '); die Linien sind dünn und tragen kein Schild mehr');
      ok(m.ansVis && /^Start \d\d:\d\d ?→ ?[\d'’]+ m ?→ ?▼ \d\d:\d\d 800 m ?→ ?Landung 09:00/.test(m.ans) && m.ans.includes(m.co), 'Idee der Fahrt über der Karte: ' + m.ans);
      /* bleibt beim Scrollen unter den Reitern stehen (David: «Die Idee der Fahrt sollte immer gut sichtbar sein») */
      { const st = await p.evaluate(async () => { const an = document.querySelector('#z-ans'), nav = document.querySelector('nav'); document.querySelector('#z-res .zside').scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 300)); const a = an.getBoundingClientRect(), n = nav.getBoundingClientRect(), o = { top: a.top, bottom: a.bottom, navB: n.bottom, h: a.height, vh: innerHeight, pos: getComputedStyle(an).position, txt: an.textContent.includes('Landung') }; scrollTo(0, 0); return o });
        ok(st.pos === 'sticky' && st.top >= -1 && st.top <= st.navB + 2 && st.bottom < st.vh * 0.3 && st.h < 90 && st.txt, 'die Idee bleibt beim Scrollen oben stehen (bei der Seitenansicht: ' + Math.round(st.top) + '–' + Math.round(st.bottom) + ' px, ' + Math.round(st.h) + ' px hoch)') }
      ok(/Start bei anderer Höhe/.test(m.leg) && /\d+–\d+ min Fahrt/.test(m.leg) && m.leg.length < 110, 'Legende kurz: ' + m.leg);
      const tgt = await p.evaluate(i3 => { const R = BWZ.ST.res, M = BW.mapZ, c = document.querySelector('#z-map canvas').getBoundingClientRect(); let best = null; R.rows.forEach((r, i) => { if (i === i3) return; const x = M.X(r.r.site.lon), y = M.Y(r.r.site.lat); if (x < 20 || y < 60 || x > c.width - 70 || y > c.height - 30) return; const d = Math.min(...R.rows.filter((q, j) => j !== i).map(q => Math.hypot(M.X(q.r.site.lon) - x, M.Y(q.r.site.lat) - y))); if (!best || d > best.d) best = { i, x: c.left + x, y: c.top + y, d } }); return best }, i3);
      if (tgt) { await p.evaluate(() => document.querySelector('#z-map').scrollIntoView({ block: 'center' })); const q = await p.evaluate(i => { const M = BW.mapZ, c = document.querySelector('#z-map canvas').getBoundingClientRect(), s = BWZ.ST.res.rows[i].r.site; return { x: c.left + M.X(s.lon), y: c.top + M.Y(s.lat) } }, tgt.i);
        await p.mouse.click(q.x, q.y); await p.waitForTimeout(400);
        const t = await p.evaluate(() => ({ sel: BWZ.ST.sel, row: (document.querySelector('#z-res tr.sel') || { dataset: {} }).dataset.zrow, big: BW.mapZ.ov.marks.filter(q => q.big).length, pend: BWZ.ST.pend, ans: document.querySelector('#z-ans').textContent.replace(/\s+/g, ' ').trim() }));
        ok(t.sel && t.sel.k === 'row' && t.sel.i === tgt.i && t.row === String(tgt.i) && t.big === 1, 'Punkt auf der Karte antippen wählt diese Höhe (Zeile ' + tgt.i + '): ' + t.ans);
        await p.click('#z-res tr[data-zrow="' + i3 + '"]'); await p.waitForTimeout(300) } else ok(false, 'kein Punkt zum Antippen im Kartenausschnitt') }
    ok(a.tal && a.tal.half >= 16 && during.filter(u => /meteoswiss_icon_seamless/.test(decodeURIComponent(u))).length >= 5, 'Talwind: feines Feld des Bodenwinds ICON-CH geladen (± ' + (a.tal ? a.tal.half : '?') + ' km um das Ziel)') }
  ok(s.docW <= s.vw + 1, 'Handy 390 px: nichts läuft seitlich über (' + s.docW + ' ≤ ' + s.vw + ')');
  { const out = await p.evaluate(() => { const sec = document.querySelector('#t-ziel'), bad = []; for (const e of sec.querySelectorAll('*')) { if (!e.getClientRects().length || e.closest('.tw,.vmap,canvas,svg,select,.sbfav,.phead')) continue; const c = e.closest('.card') || sec, C = c.getBoundingClientRect(), r = e.getBoundingClientRect(); if (r.width && (r.right > C.right + 1.5 || r.left < C.left - 1.5)) bad.push(e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : '') + ' ' + Math.round(r.left) + '–' + Math.round(r.right)) } return bad.slice(0, 6) });
    ok(!out.length, 'Handy 390 px: kein Element ragt aus seiner Karte' + (out.length ? ' – ' + out.join(' | ') : '')) }
  ok(s.ch && !s.ch.none && !s.warn && /ICON-CH/.test(s.wind), 'Bodenwind ICON-CH an Start und Ziel steht da; stimmt er mit der Rechnung überein, gibt es keine Warnung');
  ok(during.some(u => /meteoswiss_icon_seamless/.test(decodeURIComponent(u))) && !during.some(u => /meteoblue/i.test(decodeURIComponent(u)) && !/server\/search/.test(u)), 'während der Rechnung: ICON-CH wird abgefragt, kein Wetter von meteoblue (' + during.filter(u => /open-meteo/.test(decodeURIComponent(u))).length + ' Wetterabrufe)');
  if (SHOTS) { await p.screenshot({ path: '/tmp/ziel-handy.png', fullPage: true }) }
  /* A5 andere Höhe wählen */
  const before = await p.evaluate(() => BW.mapZ.ov.marks.find(m => /^Start /.test(m.label)).lat);
  const last = await p.evaluate(() => String(BWZ.ST.res.rows.length - 1));
  await p.click('#z-res tr[data-zrow="' + last + '"]'); await p.waitForTimeout(300);
  s = await p.evaluate(() => ({ sel: document.querySelector('#z-res tr.sel').dataset.zrow, lat: BW.mapZ.ov.marks.find(m => /^Start /.test(m.label)).lat, det: document.querySelector('#z-res .zsel').textContent }));
  ok(s.sel === last && s.lat !== before && /Start \d\d:\d\d/.test(s.det) && /Landung 09:00/.test(s.det), 'Höhe antippen: Karte und Angaben wechseln auf diese Fahrt (Start …, Landung 09:00)');
  /* A6 eigener Startplatz im Gebiet */
  await p.evaluate(() => { const r = BWZ.ST.res.rows[2].r.site; BW.SET.sites = (BW.SET.sites || []).concat([{ id: 'tz1', n: 'Luvwiese', lat: +r.lat.toFixed(5), lon: +r.lon.toFixed(5), elev: 500 }, { id: 'tz2', n: 'Leewiese', lat: 46.80, lon: 7.70, elev: 500 }]); BW.saveSet(); BWZ.ST.res = null; BWZ.render() });
  await calc(p);
  s = await p.evaluate(() => { const R = BWZ.ST.res; return { own: R.own.map(o => ({ n: o.site.n, lv: o.lv, miss: o.r.miss, t0: o.r.t0, land: o.r.land.t })), tA: R.tA, cards: [...document.querySelectorAll('#z-res .zcard')].map(c => c.textContent), sel: BWZ.ST.sel } });
  ok(s.own.length === 1 && s.own[0].n === 'Luvwiese' && s.own[0].lv === 0 && s.own[0].miss < 500 && Math.abs(s.own[0].land - s.tA) < 120000, 'eigener Startplatz im Startgebiet: grün, Landung ' + Math.round(s.own[0] ? s.own[0].miss : -1) + ' m neben dem Ziel; der Platz im Lee erscheint nicht');
  ok(s.cards.length === 1 && /Luvwiese/.test(s.cards[0]) && /Start \d\d:\d\d/.test(s.cards[0]) && /neben dem Ziel/.test(s.cards[0]), 'Karte «Deine Startplätze»: Name, Startzeit, Höhe, Abstand zum Ziel');
  ok(s.sel && s.sel.k === 'own' && s.sel.i === 0, 'ein passender eigener Startplatz ist vorgewählt');
  await p.click('#z-res tr[data-zrow="1"]'); await p.waitForTimeout(200); await p.click('#z-res .zcard'); await p.waitForTimeout(300);
  s = await p.evaluate(() => ({ on: document.querySelector('#z-res .zcard').classList.contains('on'), rows: document.querySelectorAll('#z-res tr.sel').length, mk: BW.mapZ.ov.marks.map(m => m.label) }));
  ok(s.on && !s.rows && s.mk.some(x => /^Start \d\d:\d\d · Luvwiese/.test(x)), 'Startplatz antippen: Karte zeigt diese Fahrt, die Höhenzeile ist nicht mehr markiert');
  /* A7 Übergabe an Region */
  await p.click('#z-res [data-zreg]'); await p.waitForTimeout(3500);
  s = await p.evaluate(() => ({ hash: location.hash, site: BW.Q.site, nm: (BW.S1(BW.Q.site) || {}).n }));
  ok(s.hash === '#region' && s.site === 'tz1' && s.nm === 'Luvwiese', '«Diesen Start in Region prüfen»: Region öffnet mit diesem Startplatz (' + JSON.stringify(s) + ')');
  /* A8 Zwischenpunkt: Karte antippen, übernehmen – die Fahrt führt dort durch, es wird gleich neu gerechnet */
  await p.evaluate(() => { location.hash = '#ziel' }); await p.waitForTimeout(800);
  s = await p.evaluate(() => ({ res: !!BWZ.ST.res, hint: document.querySelector('#z-wp').textContent, add: !!document.querySelector('[data-zwadd]') }));
  ok(s.res && /Karte antippen/.test(s.hint) && !s.add, 'unter der Karte: Hinweis «Karte antippen, um einen Zwischenpunkt zu setzen»');
  /* 4 km vom Ziel in Richtung 300° (im bodennahen Wind), etwa 27 min bei 9 km/h */
  await p.evaluate(() => BW.mapZ.onMark({ lat: 46.95 + 2 / 111.32, lon: 7.45 - 3.46 / (111.32 * Math.cos(46.95 * Math.PI / 180)) })); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !!document.querySelector('#z-wp [data-zwadd]')), 'nach dem Antippen: Knopf «Als Zwischenpunkt setzen»');
  await p.click('#z-wp [data-zwadd]'); for (let i = 0; i < 120 && !(await p.evaluate(() => !BWZ.ST.busy && (!!BWZ.ST.res || !!BWZ.ST.err))); i++) await p.waitForTimeout(500); await p.waitForTimeout(1200);
  s = await p.evaluate(() => { const R = BWZ.ST.res; if (!R) return { err: BWZ.ST.err }; const S = BWZ.ST.sel, cur = S.k === 'own' ? R.own[S.i] : R.rows[S.i], r = cur.r, hi = R.rows[R.rows.length - 2].r;
    return { err: BWZ.ST.err, wps: R.wps.map(w => ({ z: w.z, min: w.min, miss: w.miss })), rest: R.rest, app: R.app, dis: document.querySelector('[data-zq="app"]').disabled, chips: [...document.querySelectorAll('#z-wp .zwc')].map(c => c.textContent.replace(/\s+/g, ' ').trim()), mk: BW.mapZ.ov.marks.map(m => m.label),
      pass: ZIEL.passDist(hi, R.wps[0]), miss: hi.miss, land: hi.land.t, tA: R.tA, legs: hi.legs.map(l => l.z), ev: ZIEL.events(hi, R.tgt).map(e => e.k).join(','), rows: R.rows.length, src: document.querySelector('#z-res details.more').textContent } });
  ok(!s.err && s.wps && s.wps.length === 1 && s.wps[0].z < 1200 && s.wps[0].miss < 500 && Math.abs(s.wps[0].min - 27) < 6 && s.app === 0 && s.dis, 'Zwischenpunkt gesetzt und gleich neu gerechnet: Abschnitt zum Ziel auf ' + (s.wps && s.wps[0] ? s.wps[0].z : '?') + ' m im bodennahen Wind, ' + Math.round(s.wps && s.wps[0] ? s.wps[0].min : 0) + ' min; «Anflug im Tal» ist dann gesperrt' + (s.err ? ' – FEHLER: ' + s.err : ''));
  if (s.wps && s.wps.length) {
    ok(s.pass < 900 && s.miss < 150 && Math.abs(s.land - s.tA) < 120000 && s.legs.length === 2 && s.ev === 'start,ab,ldg,land', 'Fahrt aus der Höhe über den Zwischenpunkt: ' + Math.round(s.pass) + ' m am Punkt vorbei, Landung ' + Math.round(s.miss) + ' m neben dem Ziel, abgestiegen wird vor dem Punkt (' + s.legs.join(' → ') + ' m)');
    ok(s.chips.length === 1 && /^1 /.test(s.chips[0]) && s.mk.includes('Punkt 1') && /Zwischenpunkt 1: /.test(s.src), 'Zwischenpunkt als Marke «Punkt 1» auf der Karte, als Knopf darunter und in «Womit gerechnet wurde»') }
  await p.click('#z-wp [data-zwdel]'); for (let i = 0; i < 120 && !(await p.evaluate(() => !BWZ.ST.busy && (!!BWZ.ST.res || !!BWZ.ST.err))); i++) await p.waitForTimeout(500); await p.waitForTimeout(800);
  s = await p.evaluate(() => ({ n: BW.SET.ziel.wps.length, wps: BWZ.ST.res ? BWZ.ST.res.wps.length : -1, app: BWZ.ST.res && BWZ.ST.res.app, dis: document.querySelector('[data-zq="app"]').disabled }));
  ok(s.n === 0 && s.wps === 0 && s.app === 30 && !s.dis, 'Zwischenpunkt entfernt: wieder der Anflug im Tal, neu gerechnet');
  /* A9 Anflug «direkt»: eine Höhe bis zum Ziel, abgestiegen wird erst zur Landung */
  await p.selectOption('[data-zq="app"]', '0'); await p.waitForTimeout(300); await calc(p);
  s = await p.evaluate(() => { const R = BWZ.ST.res, r = R.rows[R.rows.length - 1].r, E = ZIEL.events(r, R.tgt), ld = E.find(e => e.k === 'ldg'); return { legs: r.legs.length, k: E.map(e => e.k).join(','), min: (R.tA - ld.t) / 60000, z: r.legs[0].z, app: R.app } });
  ok(s.legs === 1 && s.k === 'start,ldg,land' && s.app === 0 && Math.abs(s.min - (s.z - 500) / 2 / 60) < 1.5, 'Anflug «direkt»: absteigen zur Landung ' + Math.round(s.min) + ' min vor der Ankunft (aus ' + s.z + ' m mit 2 m/s)');
  await p.selectOption('[data-zq="app"]', '30'); await p.waitForTimeout(300);
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }

/* ===== B: Talwind – Bodenwind des feinen Modells aus anderer Richtung; breiter Bildschirm, dunkle Darstellung ===== */
{ CHMODE = 'tal'; const { p, ERR } = await open({ width: 1180, height: 820 }, 'david', '', true);
  await p.evaluate(() => { BW.pkApply('ziel', 46.95, 7.45, 'Testziel'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = 3000; location.hash = '#ziel' }); await p.waitForTimeout(900);
  await calc(p); await p.waitForTimeout(1200);
  /* Talwind in der Rechnung: die tiefe Fahrt kommt mit dem Bodenwind aus SO, die hohe aus NNW und biegt erst im Anflug ein */
  const t = await p.evaluate(() => { const R = BWZ.ST.res; return { err: BWZ.ST.err, tal: R && R.tal, lo: R && { z: R.rows[0].z, br: R.rows[0].br, legs: R.rows[0].r.legs.length }, hi: R && { z: R.rows[R.rows.length - 1].z, br: R.rows[R.rows.length - 1].br, km: R.rows[R.rows.length - 1].km }, last: R ? R.rows.length - 1 : 0, src: R ? document.querySelector('#z-res details.more').textContent : '' } });
  ok(!t.err && t.tal && t.lo.br > 95 && t.lo.br < 150 && (t.hi.br > 300 || t.hi.br < 20), 'Talwind in der Rechnung: die tiefe Fahrt (' + (t.lo && t.lo.z) + ' m) startet im SO (' + Math.round(t.lo ? t.lo.br : -1) + '°, Bodenwind ICON-CH), die hohe (' + (t.hi && t.hi.z) + ' m) im NNW (' + Math.round(t.hi ? t.hi.br : -1) + '°)' + (t.err ? ' – FEHLER: ' + t.err : ''));
  ok(/Talwind: bis 300 m über Grund gilt der Bodenwind aus ICON-CH/.test(t.src) && /oft stärker als am Boden/.test(t.src), '«Womit gerechnet wurde» nennt die Talwind-Annahme und ihre Grenze');
  /* Startpunkt ausserhalb des feinen Felds: dort rechnen bodennah die Modelle – weicht ICON-CH ab, steht die Warnung da */
  await p.click('#z-res tr[data-zrow="' + t.last + '"]'); await p.waitForTimeout(400);
  const s = await p.evaluate(() => ({ err: BWZ.ST.err, warn: (document.querySelector('#z-res .zwarn') || {}).textContent || '', off: document.querySelectorAll('#z-res .zch.off').length, docW: document.documentElement.scrollWidth, vw: innerWidth, mapW: document.querySelector('#z-map').getBoundingClientRect().width }));
  ok(!s.err && t.hi.km > 16.5 && /Talwind möglich/.test(s.warn) && s.off >= 1, 'Startpunkt ausserhalb des Talwind-Felds (' + (t.hi ? t.hi.km.toFixed(1) : '?') + ' km): Bodenwind ICON-CH aus SO statt NW – Warnung «Talwind möglich», Wert hervorgehoben');
  /* Talwind ausgeschaltet: die tiefe Fahrt kommt wieder aus NW (Modelle) */
  await p.evaluate(() => { BW.SET.ziel.tal = false; BW.saveSet(); BWZ.ST.res = null; BWZ.render() }); await calc(p);
  { const o = await p.evaluate(() => { const R = BWZ.ST.res; return { tal: R.tal, br: R.rows[0].br, src: document.querySelector('#z-res details.more').textContent } });
    ok(!o.tal && o.br > 285 && o.br < 330 && /Talwind ausgeschaltet/.test(o.src), 'Talwind ausgeschaltet: die tiefe Fahrt rechnet mit den Modellen (Start im NW, ' + Math.round(o.br) + '°), der Hinweis steht da');
    await p.evaluate(() => { BW.SET.ziel.tal = true; BW.saveSet(); BWZ.ST.res = null; BWZ.render() }); await calc(p); await p.waitForTimeout(800) }
  ok(s.docW <= s.vw + 1 && s.mapW > 500, 'breiter Bildschirm: Karte in voller Breite, nichts läuft über');
  if (SHOTS) await p.screenshot({ path: '/tmp/ziel-breit.png', fullPage: true });
  ok(!ERR.length, 'keine Skriptfehler (breit)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); CHMODE = 'same'; }

/* ===== B2: Startpunkt am Berg → nächster Talboden (erfundenes Gelände: nordwestlich des Ziels Bergketten mit flachen Talböden, sonst Ebene) ===== */
{ const { p, ERR } = await open({ width: 390, height: 844 }, 'david');
  await p.evaluate(() => { const c0 = Math.cos(46.95 * Math.PI / 180);
    /* ab 6 km nördlich des Ziels: Täler in Nord-Süd-Richtung alle 6 km, Talboden 800 m breit auf 600 m, Hänge 450 m je km bis 1700 m */
    B.elev = (lat, lon) => { const y = (lat - 46.95) * 111.32, x = (lon - 7.45) * 111.32 * c0; if (y < 6) return 500 + Math.max(0, y - 5) * 100; const d = Math.abs(((x % 6) + 6) % 6 - 3); return d <= 0.4 ? 600 : Math.min(1700, 600 + (d - 0.4) * 450) };
    B.vfVal = () => 1;/* feines Gelände gilt als geladen */
    BW.SET.ziel.wps = []; BW.SET.ziel.tal = true; BW.pkApply('ziel', 46.95, 7.45, 'Testziel'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = 3000; BW.SET.ziel.app = 30; BW.saveSet(); location.hash = '#ziel' }); await p.waitForTimeout(900);
  await calc(p);
  const s = await p.evaluate(() => { const R = BWZ.ST.res; if (!R) return { err: BWZ.ST.err }; const c0 = Math.cos(46.95 * Math.PI / 180), fl = (lat, lon) => { const y = (lat - 46.95) * 111.32, x = (lon - 7.45) * 111.32 * c0; return y >= 6 && Math.abs(((x % 6) + 6) % 6 - 3) <= 0.41 };
    return { err: BWZ.ST.err, rows: R.rows.map((r, i) => ({ i, z: r.z, tal: r.tal && { km: r.tal.km, drop: r.tal.drop }, berg: !!r.berg, el: r.r.site.elev, floor: fl(r.r.site.lat, r.r.site.lon), miss: r.r.miss, lv: r.lv, land: r.r.land.t, legs: r.r.legs.map(l => l.z), y: (r.r.site.lat - 46.95) * 111.32 })), tA: R.tA, tags: [...document.querySelectorAll('#z-res .ztab .ztag')].map(x => x.textContent), src: document.querySelector('#z-res details.more').textContent } });
  const T = (s.rows || []).filter(r => r.tal), M = (s.rows || []).filter(r => !r.tal && r.y >= 6.5);
  ok(!s.err && T.length >= 2 && T.every(r => r.floor && Math.abs(r.el - 600) < 2 && r.tal.km <= 3.2 && r.tal.drop >= 50), 'Startpunkte in den Bergen liegen auf dem nächsten Talboden: ' + T.map(r => r.z + ' m → ' + r.tal.km.toFixed(1) + ' km, ' + Math.round(r.tal.drop) + ' m tiefer').join(' | ') + (s.err ? ' – FEHLER: ' + s.err : ''));
  ok(T.every(r => r.miss < 2000 && Math.abs(r.land - s.tA) < 120000) && T.some(r => r.miss < 500), 'von dort neu geplant: Landung höchstens ' + Math.round(Math.max(0, ...T.map(r => r.miss))) + ' m neben dem Ziel, zur Ankunftszeit (' + T.map(r => r.legs.join(' → ')).join(' | ') + ')');
  ok(M.every(r => r.floor || r.berg), 'kein Startpunkt bleibt unbemerkt am Hang: die übrigen liegen schon im Tal oder sind als «am Berg» gekennzeichnet (' + M.map(r => r.z + (r.berg ? ' am Berg' : ' Tal')).join(', ') + ')');
  ok(s.tags.filter(t => t === 'Tal').length === T.length && /auf den nächsten Talboden verlegt/.test(s.src), 'Tabelle kennzeichnet die verlegten Startpunkte mit «Tal»; «Womit gerechnet wurde» nennt es');
  if (T.length) { await p.click('#z-res tr[data-zrow="' + T[0].i + '"]'); await p.waitForTimeout(400);
    const d = await p.evaluate(() => ({ tx: (document.querySelector('#z-res .ztal') || {}).textContent || '', mk: BW.mapZ.ov.marks.map(m => m.label), docW: document.documentElement.scrollWidth, vw: innerWidth }));
    ok(/Startpunkt ins Tal verlegt: [\d.]+ km vom berechneten Punkt, [\d'’]+ m tiefer/.test(d.tx.replace(/\s+/g, ' ')) && d.mk.includes('berechnet') && d.mk.some(x => /^Start \d\d:\d\d/.test(x)) && d.docW <= d.vw + 1, 'gewählte Fahrt: «Startpunkt ins Tal verlegt: …», Karte zeigt den Start im Tal und den berechneten Punkt (' + d.tx.replace(/\s+/g, ' ').trim().slice(0, 90) + ')');
    if (SHOTS) await p.screenshot({ path: '/tmp/ziel-tal.png', fullPage: true }) }
  ok(!ERR.length, 'keine Skriptfehler (Berge)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }

/* ===== B3: nie durch den Berg (David 1.1.2027 22:28) – erfundenes Gelände: ein 1000 m hoher Rücken quer zum Wind, 2,5 bis 4 km vor dem Ziel (Ziel auf 500 m) ===== */
{ const { p, ERR } = await open({ width: 390, height: 844 }, 'david');
  const setup = maxAlt => p.evaluate(maxAlt => { const c0 = Math.cos(46.95 * Math.PI / 180), br = 300 * Math.PI / 180;
    /* Abstand gegen den Wind (aus 300°) vom Ziel: Rücken zwischen 2,5 und 4 km, sonst 500 m */
    B.elev = (lat, lon) => { const y = (lat - 46.95) * 111.32, x = (lon - 7.45) * 111.32 * c0, u = x * Math.sin(br) + y * Math.cos(br); return u > 2.5 && u < 4 ? 1000 : 500 };
    BW.SET.ziel.wps = []; BW.SET.ziel.tal = true; BW.pkApply('ziel', 46.95, 7.45, 'Testziel'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = maxAlt; BW.SET.ziel.app = 30; BW.SET.ziel.appAgl = 300; BW.saveSet(); BWZ.ST.res = null; BWZ.ST.err = ''; BWZ.render(); location.hash = '#ziel' }, maxAlt);
  await setup(3000); await p.waitForTimeout(900); await calc(p);
  const s = await p.evaluate(() => { const R = BWZ.ST.res; if (!R) return { err: BWZ.ST.err }; const agl = r => Math.min(...r.path.slice(1, -1).map(q => q.alt - B.elev(q.lat, q.lon)));
    return { err: BWZ.ST.err, rows: R.rows.map(r => ({ z: r.z, hit: !!r.r.hit, thru: ZIEL.thru(r.r, B.elev), agl: agl(r.r), legs: r.r.legs.map(l => l.z), up: r.appUp, miss: r.r.miss, land: r.r.land.t })), blocked: R.blocked.map(b => ({ z: b.z, top: b.top })), tA: R.tA, note: ((document.querySelector('#z-res .zblk') || {}).textContent || '').replace(/\s+/g, ' '), src: document.querySelector('#z-res details.more').textContent } });
  ok(!s.err && s.rows && s.rows.length >= 3 && s.rows.every(r => !r.hit && !r.thru && r.agl > -5), 'keine angebotene Fahrt führt durch Gelände: ' + (s.rows || []).map(r => r.z + ' m (mind. ' + Math.round(r.agl) + ' m frei)').join(', ') + (s.err ? ' – FEHLER: ' + s.err : ''));
  ok(s.blocked && s.blocked.length >= 1 && s.blocked.every(b => b.z <= 1000 && b.top === 1000) && /Gelände im Weg – nicht fahrbar: [\d'’ m,]+/.test(s.note) && s.blocked.every(b => s.note.replace(/[’']/g, '').includes(String(b.z))), 'Höhen, die nur durch den Rücken führen, entfallen und stehen als «Gelände im Weg» da: ' + s.note);
  { const up = (s.rows || []).filter(r => r.up && r.up.z); ok(up.length >= 2 && up.every(r => r.up.z >= 1050 && r.legs.length === 2 && r.legs[1] === r.up.z && r.miss < 500 && Math.abs(r.land - s.tA) < 120000), 'Anflug im Tal wäre durch den Rücken gegangen: er liegt jetzt höher (' + up.map(r => r.z + ' → ' + r.up.z + ' m').join(', ') + '), Landung am Ziel zur Zeit');
    const i = await p.evaluate(() => BWZ.ST.res.rows.findIndex(r => r.appUp && r.appUp.z)); await p.click('#z-res tr[data-zrow="' + i + '"]'); await p.waitForTimeout(300);
    const d = await p.evaluate(() => { const sv = document.querySelector('#z-res svg.zside'), fl = sv.querySelector('path.fl').getAttribute('d').match(/-?[\d.]+,-?[\d.]+/g).map(q => q.split(',').map(Number)), tr = sv.querySelector('path.tr').getAttribute('d').match(/-?[\d.]+,-?[\d.]+/g).map(q => q.split(',').map(Number)).slice(1, -1);
      let under = 0; const dbg = []; for (let k = 1; k < fl.length - 1; k++) if (fl[k][1] > tr[k][1] + 0.6) { under++; if (dbg.length < 4) dbg.push(k + ':' + fl[k].join('/') + ' vs ' + tr[k].join('/')) } return { dbg, under, n: fl.length, tx: ((document.querySelector('#z-res .ztal') || {}).textContent || '').replace(/\s+/g, ' '), idea: document.querySelector('#z-ans').textContent.replace(/\s+/g, ' ') } });
    ok(d.under === 0 && d.n > 20 && /Anflug höher als eingestellt: auf [\d'’]+ m, weil tiefer Gelände im Weg ist/.test(d.tx), 'Seitenansicht: die Fahrlinie liegt nirgends unter dem Gelände (' + d.n + ' Punkte); Hinweis: ' + d.tx.trim() + (d.under ? ' – UNTER: ' + d.dbg.join(' | ') : ''));
    if (SHOTS) { await p.screenshot({ path: '/tmp/ziel-berg.png', fullPage: true });
      /* zwei Bildschirme, wie man sie am Handy sieht: Karte und Ablauf, je mit der Idee der Fahrt oben */
      await p.evaluate(() => { const m = document.querySelector('#z-mapc'); scrollTo(0, m.getBoundingClientRect().top + scrollY - 150) }); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/ziel-berg-karte.png' });
      await p.evaluate(() => { const m = document.querySelector('#z-res .ztab'); scrollTo(0, m.getBoundingClientRect().top + scrollY - 190) }); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/ziel-berg-ablauf.png' }); await p.evaluate(() => scrollTo(0, 0)) } }
  ok(/Keine Fahrt führt durch Gelände/.test(s.src || ''), '«Womit gerechnet wurde» nennt die Regel');
  /* Höchste Fahrhöhe zu tief: alles führt durch den Rücken → klare Meldung statt einer Fahrt durch den Berg */
  await setup(900); await p.waitForTimeout(600); await p.click('#z-run'); for (let i = 0; i < 90 && await p.evaluate(() => BWZ.ST.busy); i++) await p.waitForTimeout(500); await p.waitForTimeout(400);
  const e = await p.evaluate(() => ({ err: String(BWZ.ST.err).replace(/\s+/g, ' '), res: !!BWZ.ST.res, box: (document.querySelector('#z-head [role="alert"]') || {}).textContent || '', idea: document.querySelector('#z-ans').hidden, lines: (BW.mapZ.ov.lines || []).length }));
  ok(!e.res && /führt jede Fahrt durch Gelände \(auf dem Weg bis 1[’']000 m\)/.test(e.err) && /Höchste Fahrhöhe/.test(e.box) && e.idea && !e.lines, 'Höchste Fahrhöhe unter dem Rücken: keine Fahrt, klare Meldung – ' + e.err);
  ok(!ERR.length, 'keine Skriptfehler (Rücken)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }

/* ===== C: Paket – in «Aufwind» und «Startwiese» ist der Reiter gesperrt (Angebot statt Inhalt); Nutzer ohne Admin ===== */
{ const { p } = await open({ width: 1180, height: 820 }, 'david');
  for (const v of ['pro', 'std']) { await p.click('#acct-ic'); await p.selectOption('#acct-view', v); await p.waitForTimeout(400); await p.evaluate(() => { const m = document.getElementById('acct-menu'); if (m) m.hidden = true });
    await p.evaluate(() => document.querySelector('#tabs button[data-tab="ziel"]').click()); await p.waitForTimeout(400);
    const u = await p.evaluate(() => ({ ok: BWK.allowed('ziel'), lock: document.querySelector('#tabs button[data-tab="ziel"]').classList.contains('locked'), up: !document.querySelector('#upsell').hidden, txt: document.querySelector('#upsell').textContent, vis: !document.querySelector('#t-ziel').hidden }));
    ok(!u.ok && u.lock && u.up && /Ziel/.test(u.txt) && /Höhenflug/.test(u.txt) && !u.vis, 'Ansicht «' + v + '»: «Ziel» ist gesperrt und zeigt das Angebot für «Höhenflug»') }
  await p.context().close();
  const t = await open({ width: 1180, height: 820 }, 'thomas');
  const me = await t.p.evaluate(() => ({ g: [...document.querySelectorAll('#acct-menu .acct-g')].map(x => x.textContent), nach: !!document.querySelector('#acct-menu [data-mfnach]'), e: [...document.querySelectorAll('#acct-menu a,#acct-menu button')].map(x => x.textContent.trim()) }));
  ok(me.g.join('|') === 'Fahrten|Konto|Hilfe' && me.nach && !me.e.some(x => /Dashboard|Verwaltung/.test(x)), 'Nutzer ohne Admin: Menü Fahrten · Konto · Hilfe, «Nachrechnen» ist für alle da, keine Admin-Einträge (' + me.e.join(', ') + ')');
  await t.p.context().close(); }

/* ===== D: Englisch – nichts bleibt deutsch ===== */
{ const { p, ERR } = await open({ width: 1180, height: 820 }, 'david', 'en'); await p.waitForTimeout(1500);
  await p.evaluate(() => { BW.pkApply('ziel', 46.95, 7.45, 'Testziel'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = 3000; location.hash = '#ziel' }); await p.waitForTimeout(900);
  await calc(p); await p.waitForTimeout(1200); await p.evaluate(() => { const d = document.querySelector('#z-res details.more'); if (d) d.open = true }); await p.waitForTimeout(400);
  const grab = sel => p.evaluate(sel => { const out = [], w = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT); let x; while ((x = w.nextNode())) { const el = x.parentElement; if (!el || el.closest('script,style,[data-noi18n],.vmap,canvas') || !x.nodeValue.trim()) continue; const r = el.getBoundingClientRect(); if (!r.width) continue; out.push(x.nodeValue.trim()) } return out }, sel);
  const de = arr => p.evaluate(a => a.filter(s => window.BWI.mixed(s.replace(/[A-ZÄÖÜ][a-zäöüß]+(?:\s[A-ZÄÖÜ][a-zäöüß]+)*/g, m => /[äöüß]/.test(m) ? m : ''))), arr);
  const tx = await grab('#t-ziel'), d1 = await de(tx);
  ok(tx.length > 25 && !d1.length && tx.includes('Launch here'), 'Englisch: Reiter «Ziel» mit Ergebnis vollständig übersetzt (' + tx.length + ' Texte)' + (d1.length ? ' – DEUTSCH: ' + d1.join(' | ') : ''));
  await p.click('#acct-ic'); await p.waitForTimeout(300); const mn = await grab('#acct-menu'), d2 = await de(mn);
  ok(mn.length >= 8 && !d2.length, 'Englisch: Menü mit Gruppen übersetzt (' + mn.join(' | ') + ')' + (d2.length ? ' – DEUTSCH: ' + d2.join(' | ') : ''));
  await p.click('#acct-menu [data-fb]'); await p.waitForTimeout(300); await p.click('#fb-seg [data-fbm="bug"]'); await p.waitForTimeout(400); const fb = await grab('#fbbox'), d3 = await de(fb);
  ok(fb.length >= 5 && !d3.length, 'Englisch: Fenster «Problem melden» übersetzt' + (d3.length ? ' – DEUTSCH: ' + d3.join(' | ') : ''));
  const tab = await p.evaluate(() => document.querySelector('#tabs button[data-tab="ziel"]').textContent.trim()); ok(tab === 'Target', 'Englisch: Reiter heisst «Target» (' + tab + ')');
  ok(!ERR.length, 'keine Skriptfehler (Englisch)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }
/* Bilder für die Anleitung (hilfe/ziel.jpg, hilfe/ziel-ablauf.jpg, hilfe/menu.jpg): node test/t_ziel.mjs --hilfe → /tmp/hilfe-ziel.png, /tmp/hilfe-ziel-ablauf.png, /tmp/hilfe-menu.png */
if (process.argv.includes('--hilfe')) { const { p } = await open({ width: 1170, height: 900 }, 'thomas');
  await p.evaluate(() => { BW.pkApply('ziel', 46.95, 7.45, 'Landewiese'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = 3000; location.hash = '#ziel' }); await p.waitForTimeout(900);
  await calc(p); await p.waitForTimeout(1500); const y = await p.evaluate(() => { scrollTo(0, 0); return document.querySelector('#z-ans').getBoundingClientRect().top + scrollY - 8 });
  await p.screenshot({ path: '/tmp/hilfe-ziel.png', fullPage: true, clip: { x: 0, y, width: 1170, height: 900 } });
  { const i = await p.evaluate(() => BWZ.ST.res.rows.findIndex(r => r.z >= 1600)); await p.click('#z-res tr[data-zrow="' + i + '"]'); await p.waitForTimeout(400); await p.locator('#z-res .zsel').screenshot({ path: '/tmp/hilfe-ziel-ablauf.png' }) }
  await p.context().close(); const m = await open({ width: 450, height: 560 }, 'thomas'); await m.p.click('#acct-ic'); await m.p.waitForTimeout(400); await m.p.screenshot({ path: '/tmp/hilfe-menu.png' }); await m.p.context().close() }
await br.close(); srv.kill();
console.log('\n' + (bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden')); process.exit(bad ? 1 : 0);
