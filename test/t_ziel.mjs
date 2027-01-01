/* Reiter «Ziel» im echten Browser (1.1.2027): Rückwärtsplanung «Landeort angeben – Startplatz finden», dazu das neu geordnete Benutzer-Menü
   mit «Nachrechnen» (kein Reiter in der Leiste mehr) und das zusammengelegte Fenster «Rückmeldung / Etwas funktioniert nicht».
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
    ok(s.rows.every(r => r.n >= 5 && r.per >= 2 && r.sp != null && r.sp < 1) && s.H >= 3 && s.mods.length >= 2, 'je Höhe eine Linie (kürzere/längere Fahrt), Startgebiet als Umriss, Modellvergleich je Höhe (erfundenes Wetter: alle Modelle gleich, ± ' + Math.max(...s.rows.map(r => r.sp)).toFixed(2) + ' km)');
    ok(/Keiner deiner Startplätze liegt im Startgebiet/.test(s.txt) && s.own === 0, 'ohne eigenen Startplatz im Gebiet: klarer Hinweis statt leerer Liste'); }
  s = await p.evaluate(() => ({ L: BW.mapZ.ov.lines.length, mk: BW.mapZ.ov.marks.map(m => m.label), docW: document.documentElement.scrollWidth, vw: innerWidth, ch: BWZ.ST.res && BWZ.ST.res.ch, warn: !!document.querySelector('#z-res .zwarn'), wind: (document.querySelector('#z-res .zwind') || {}).textContent || '' }));
  ok(s.L >= 6 && s.mk.some(x => /^Start \d\d:\d\d/.test(x)) && s.mk.some(x => /^Ziel/.test(x)), 'Karte: Linien je Höhe, Startgebiet, gewählte Fahrt mit Startzeit, Ziel');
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
  ok(s.on && !s.rows && s.mk.some(x => /^Luvwiese · Start \d\d:\d\d/.test(x)), 'Startplatz antippen: Karte zeigt diese Fahrt, die Höhenzeile ist nicht mehr markiert');
  /* A7 Übergabe an Region */
  await p.click('#z-res [data-zreg]'); await p.waitForTimeout(3500);
  s = await p.evaluate(() => ({ hash: location.hash, site: BW.Q.site, nm: (BW.S1(BW.Q.site) || {}).n }));
  ok(s.hash === '#region' && s.site === 'tz1' && s.nm === 'Luvwiese', '«Diesen Start in Region prüfen»: Region öffnet mit diesem Startplatz (' + JSON.stringify(s) + ')');
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }

/* ===== B: Talwind – Bodenwind des feinen Modells aus anderer Richtung; breiter Bildschirm, dunkle Darstellung ===== */
{ CHMODE = 'tal'; const { p, ERR } = await open({ width: 1180, height: 820 }, 'david', '', true);
  await p.evaluate(() => { BW.pkApply('ziel', 46.95, 7.45, 'Testziel'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = 3000; location.hash = '#ziel' }); await p.waitForTimeout(900);
  await calc(p); await p.waitForTimeout(1200);
  const s = await p.evaluate(() => ({ err: BWZ.ST.err, warn: (document.querySelector('#z-res .zwarn') || {}).textContent || '', off: document.querySelectorAll('#z-res .zch.off').length, docW: document.documentElement.scrollWidth, vw: innerWidth, mapW: document.querySelector('#z-map').getBoundingClientRect().width }));
  ok(!s.err && /Talwind möglich/.test(s.warn) && s.off >= 1, 'Bodenwind ICON-CH aus SO statt NW: Warnung «Talwind möglich», abweichende Werte hervorgehoben');
  ok(s.docW <= s.vw + 1 && s.mapW > 500, 'breiter Bildschirm: Karte in voller Breite, nichts läuft über');
  if (SHOTS) await p.screenshot({ path: '/tmp/ziel-breit.png', fullPage: true });
  ok(!ERR.length, 'keine Skriptfehler (breit)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); CHMODE = 'same'; }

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
/* Bilder für die Anleitung (hilfe/ziel.jpg, hilfe/menu.jpg): node test/t_ziel.mjs --hilfe → /tmp/hilfe-ziel.png, /tmp/hilfe-menu.png */
if (process.argv.includes('--hilfe')) { const { p } = await open({ width: 1170, height: 900 }, 'thomas');
  await p.evaluate(() => { BW.pkApply('ziel', 46.95, 7.45, 'Landewiese'); BW.SET.ziel.day = 1; BW.SET.ziel.hm = '09:00'; BW.SET.ziel.dur = 60; BW.SET.ziel.maxAlt = 3000; location.hash = '#ziel' }); await p.waitForTimeout(900);
  await calc(p); await p.waitForTimeout(1500); const y = await p.evaluate(() => document.querySelector('#z-mapc').getBoundingClientRect().top + scrollY - 8);
  await p.screenshot({ path: '/tmp/hilfe-ziel.png', fullPage: true, clip: { x: 0, y, width: 1170, height: 900 } });
  await p.context().close(); const m = await open({ width: 450, height: 560 }, 'thomas'); await m.p.click('#acct-ic'); await m.p.waitForTimeout(400); await m.p.screenshot({ path: '/tmp/hilfe-menu.png' }); await m.p.context().close() }
await br.close(); srv.kill();
console.log('\n' + (bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden')); process.exit(bad ? 1 : 0);
