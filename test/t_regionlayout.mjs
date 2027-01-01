/* Region, Schritt 6 Trajektorie – Anordnung und Startplatz-Vergleich (Wunsch David 15.12.2026, iPad quer):
   - Startplätze im Vergleich stehen in der Trajektorie (Kacheln mit Ampel und kurzem Grund, bester markiert, Antippen wählt den Startplatz),
     nicht mehr im Reiter Wetter; kein zusätzlicher Wetterabruf.
   - Breite Bildschirme: Fensterliste links klebend (keine grosse leere Fläche), Tragkraft-Hinweis volle Breite oben bei der Empfehlung, vollständig lesbar.
   - Handy 390 px und Tablet hoch: nichts läuft seitlich über.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_regionlayout.mjs [--shots]   Bilder: /tmp/region-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const CSV = 'name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;Tal;0;0\nGrünenmatt Test;47.0090;7.7250;640;Tal;0;0\nAffoltern Test;47.0650;7.7350;780;Tal;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n';
async function open(view, dark, nm) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: dark ? 'dark' : 'light', viewport: view, deviceScaleFactor: 1, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  const CALLS = [];
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
  /* laufende Datenabrufe (Wetter und Gelände), für den Ruhezustand vor und nach dem Antippen */
  const PEND = new Set(), dat = q => /open-meteo|historical-forecast|\/api\/get\?/.test(q.url()); p.on('request', q => { if (dat(q)) PEND.add(q) }); p.on('requestfinished', q => PEND.delete(q)); p.on('requestfailed', q => PEND.delete(q));
  /* Neuladen bricht laufende Abrufe der alten Seite ab, ohne dass immer «requestfailed» kommt: beim Seitenwechsel neu zählen */
  p.on('framenavigated', f => { if (f === p.mainFrame()) PEND.clear() });
  p.idle = async (ms = 1200, max = 60000) => { const t0 = Date.now(); let q0 = 0; while (Date.now() - t0 < max) { if (!PEND.size) { if (!q0) q0 = Date.now(); if (Date.now() - q0 >= ms) return true } else q0 = 0; await p.waitForTimeout(100) } p.busy = [...PEND].map(q => q.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 2000)); return false };
  await p.goto(H + '/__login?u=' + nm); await p.waitForTimeout(4000);
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
  await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) }); await p.waitForTimeout(1200);
  await p.goto(H + '/#region'); await p.waitForTimeout(3000);
  await p.evaluate(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
  await p.reload(); for (let i = 0; i < 40 && !(await p.evaluate(() => (() => { const f = BWFL.FL.region; if (f.has && document.querySelector('#t-region').dataset.stage !== 'res') { const b = document.querySelector('#t-region [data-flart="region"]'); if (b) b.click(); else BWFL.go('region', 'res') } return document.querySelector('#t-region').dataset.stage === 'res' })() && !!document.querySelector('#r-sites'))); i++) await p.waitForTimeout(500);
  await p.waitForTimeout(2500);
  return { ctx, p, ERR, CALLS };
}
const geo = p => p.evaluate(() => {
  const r = e => e && e.getBoundingClientRect(), sec = document.querySelector('#t-region'), S = r(sec), ll = document.querySelector('#t-region .liftline'), L = r(ll), W = r(document.querySelector('#r-wins')),
    rec = r(document.querySelector('#t-region [data-flrec] .hero')), hero = r(document.querySelector('#t-region .fl-hero')), si = document.querySelector('#r-sites'), SI = r(si);
  return { secW: S.width, secL: S.left, secR: S.right, docW: document.documentElement.scrollWidth, vw: innerWidth,
    lift: ll ? { w: L.width, l: L.left, r: L.right, top: L.top + scrollY, sw: ll.scrollWidth, cw: ll.clientWidth, txt: ll.textContent } : null,
    wins: W ? { top: W.top + scrollY, w: W.width } : null, rec: rec ? rec.top + scrollY : null, hero: hero ? hero.top + scrollY : null,
    sites: si ? { top: SI.top + scrollY, w: SI.width, n: si.querySelectorAll('.sitec').length, lamps: si.querySelectorAll('.sitec .lamp').length, best: si.querySelectorAll('.sitec.best').length, sel: si.querySelectorAll('.sitec.sel').length, txt: si.textContent, over: [...si.querySelectorAll('.sitec')].some(b => b.scrollWidth > b.clientWidth + 1 || (getComputedStyle(b.parentElement).overflowX === 'visible' /* Handy: Karten zum seitlichen Wischen (30.12.2026) */ && b.getBoundingClientRect().right > S.right + 1)) } : null,
    nSurf: (BW.ST.surf || []).length };
});

const clipCheck = () => { const sec = document.querySelector('#t-region'), clipped = [];
  for (const e of sec.querySelectorAll('*')) { if (!e.getClientRects().length) continue; const cs = getComputedStyle(e); if (e.closest('.vmap,.tw,.chartx,.wzsteps,svg,canvas,select,.phead')) continue;
    const ov = cs.overflowY, ovx = cs.overflowX; if (e.scrollHeight > e.clientHeight + 2 && (ov === 'hidden' || ov === 'clip') && e.textContent.trim() && !(e.classList && e.classList.contains('nclamp')) /* Erklärtext absichtlich auf eine Zeile gekürzt, Antippen öffnet (28.12.2026) */) clipped.push((e.id || e.className || e.tagName) + '↕');
    if ((ov === 'auto' || ov === 'scroll') && e.scrollHeight > e.clientHeight + 2 && /fl-list|r-wins|days/.test(e.className + ' ' + e.id)) clipped.push((e.id || e.className) + ' (eigener Scrollbereich)') }
  const W = [...document.querySelectorAll('#r-wins .win')], L = W[W.length - 1], r = L && L.getBoundingClientRect(), H = document.documentElement.scrollHeight;
  let ok1 = !!L; for (let a = L && L.parentElement; a && a !== document.body; a = a.parentElement) { const A = a.getBoundingClientRect(), cs = getComputedStyle(a); if (cs.overflowY !== 'visible' && (r.bottom > A.bottom + 1 || r.top < A.top - 1)) ok1 = false }
  return { lastOk: ok1 && r.bottom + scrollY <= H + 1, clipped } };
/* 1. Tablet quer 1180×820, dunkel (wie Davids iPad) */
{ const { ctx, p, ERR, CALLS } = await open({ width: 1180, height: 820 }, true, 'thomas');
  ok(await p.evaluate(() => document.querySelector('#t-region').dataset.stage) === 'res', 'Tablet quer: Region in Schritt 6 Trajektorie');
  let g = await geo(p);
  ok(g.sites && g.sites.n === g.nSurf && g.sites.n >= 3 && g.sites.lamps === g.sites.n, 'Startplätze im Vergleich in der Trajektorie: ' + (g.sites && g.sites.n) + ' Kacheln mit Ampel (Startplätze ' + g.nSurf + ')');
  ok(g.sites && g.sites.best === 1 && g.sites.sel === 1, 'bester Startplatz markiert, gewählter hervorgehoben');
  /* seit 30.12.2026 (David, nach seiner zweiten App): jede Startplatz-Karte zeigt eine kleine Karte mit drei Fahrhöhen und die Bodenwerte des Fensters */
  { const c = await p.evaluate(() => [...document.querySelectorAll('#r-sites .sitex')].map(b => ({ map: !!b.querySelector('svg.mmap'), lines: b.querySelectorAll('svg.mmap polyline').length, img: b.querySelectorAll('svg.mmap image').length, dir: (b.querySelector('.scdir') || {}).textContent || '', t: [...b.querySelectorAll('.sct')].map(x => x.textContent), over: b.scrollWidth > b.clientWidth + 1 })));
    const cm = c.filter(x => x.map); /* Bergstart einer anderen Gruppe: ohne geladenes Windfeld keine Karte, nur die Bodenwerte */
    ok(c.length === g.sites.n && cm.length >= 3 && cm.every(x => x.lines >= 4 && x.lines <= 5 && x.img >= 1 && x.img <= 12), 'Startplatz-Karten mit kleiner Karte (' + cm.length + ' von ' + c.length + '): ' + cm.map(x => x.lines).join('/') + ' Fahrhöhen (2000–10000 ft über Meer, nichts unter dem Startplatz), ' + cm.map(x => x.img).join('/') + ' Kacheln');
    ok(cm.every(x => /Richtung [A-Z]+ · \d/.test(x.dir)), 'Richtung und Distanz unter der Karte («' + (c[0] && c[0].dir) + '»)');
    ok(c.every(x => x.t.length === 5 && /Bodenwind\d/.test(x.t[0]) && /Böen\d/.test(x.t[1]) && /2000 ft[\d–]/.test(x.t[2]) && /Regen[\d–]/.test(x.t[3]) && /Temperatur-?\d/.test(x.t[4])) && c.every(x => !x.over), 'fünf Werte je Karte: ' + (c[0] && c[0].t.join(' | '))) }
  ok(g.sites && g.sites.top < g.wins.top && g.sites.w > g.secW * 0.9, 'Vergleich volle Breite, oberhalb der Fensterliste');
  ok(g.lift && g.lift.w > g.secW * 0.9 && g.lift.r <= g.secR + 1 && g.lift.sw <= g.lift.cw + 1, 'Tragkraft-Hinweis volle Breite, nichts abgeschnitten (' + (g.lift ? Math.round(g.lift.w) + ' von ' + Math.round(g.secW) + ' px' : 'fehlt') + ')');
  ok(g.lift && g.rec != null && g.lift.top > g.rec && g.lift.top < (g.hero || 1e9) && g.lift.top < g.wins.top, 'Tragkraft-Hinweis oben bei der Empfehlung (vor «Bestes Fenster» und Fensterliste)');
  /* Bild David 07:38: nichts abgeschnitten – Fensterliste in voller Länge über volle Breite, darunter die Karte */
  const cut = await p.evaluate(clipCheck);
  ok(cut.lastOk && !cut.clipped.length, 'Tablet quer: letzte Fensterkarte vollständig erreichbar, kein Inhalt abgeschnitten' + (cut.clipped.length ? ' (' + cut.clipped.slice(0, 4).join(', ') + ')' : ''));
  ok(g.wins.w > g.secW * 0.9 && await p.evaluate(() => document.querySelector('#r-wins').getBoundingClientRect().bottom <= document.querySelector('#r-trajcard').getBoundingClientRect().top + 1), 'Fensterliste volle Breite über der Karte');
  const wr = await p.evaluate(() => [...document.querySelectorAll('#r-wins .win small'), ...document.querySelectorAll('#r-sites .sitec small'), document.querySelector('#t-region .fl-hero .note')].filter(Boolean).map(x => x.textContent));
  ok(wr.length && wr.every(t => !/\d+(?:[.,]\d+)?\s*(km\/h|mm|km|°C|%)/.test(t.replace(/Fahrt nach.*/, ''))), 'Fenster-Gründe ohne Wetterzahlen (z. B. «' + wr.find(t => /[a-z]/.test(t) && !/keine Beanstandung/.test(t)) + '»)');
  ok(await p.evaluate(() => /\d+\s*kg/.test(document.querySelector('#t-region .liftline').textContent)), 'Tragkraft-Zeile behält ihre Zahlen (kg)');
  /* Zeitleiste und Steuerbereich (David 30.12.2026) */
  { const z = await p.evaluate(() => { const q = s => document.querySelector(s), sl = q('#r-slots'), b = [...document.querySelectorAll('#r-slots .tslot')], st = q('#r-traj .steer'), r = e => e.getBoundingClientRect();
      return { vis: !!sl && getComputedStyle(sl).display !== 'none' && r(sl).height > 30, n: b.length, sel: b.filter(x => x.classList.contains('sel')).length, days: [...document.querySelectorAll('#r-slots .tday')].map(d => d.querySelectorAll('.tslot').length + ':' + d.querySelectorAll('.tslot i').length + ':' + [...d.querySelectorAll('.tslot b')].map(x => x.textContent).join('/')), small: b.filter(x => r(x).height < 40 || r(x).width < 44).length, nSurf: BW.ST.surf.length,
        wins: document.querySelectorAll('#r-wins .win:not(.past)').length, top: sl ? r(sl).top : 0, wtop: r(q('#r-wins')).top, /* ein schon vergangenes Fenster von heute (tagsüber: der Morgen) ist in der Leiste grau und nicht wählbar (lx) – der Test lief bis 1.1.2027 nur abends/nachts und kannte das nicht */
        same: b.every(x => { const w = document.querySelector('#r-wins .win[data-d="' + x.dataset.slot.split('|')[0] + '"][data-w="' + x.dataset.slot.split('|')[1] + '"]'); if (!w) return false; return x.classList.contains('lx') ? x.disabled : (!x.disabled && ['l0', 'l1', 'l2'].some(c => x.classList.contains(c)) && !!w.querySelector('.lamp')) }), past: b.filter(x => x.classList.contains('lx')).length,
        steer: st ? st.textContent : '', svg: !!(st && st.querySelector('svg path')), day: (q('#r-wins') || document.body).textContent.match(/Thermik[^·<]*/) } });
    ok(z.vis && z.n >= 4 && z.sel === 1, 'Zeitleiste sichtbar: ' + z.n + ' Fenster, eines gewählt');
    ok(z.days.length >= 3 && z.days.slice(1).every(x => x === '2:2:Morgen/Abend') && z.small === 0, 'je Tag zwei Balken – Morgen und Abend – für den gewählten Startplatz (' + z.days.length + ' Tage), gross genug zum Tippen');
    ok(z.top < z.wtop && z.same && z.past <= 1, 'Zeitleiste über der Fensterliste, jedes Feld hat sein Fenster in der Liste' + (z.past ? ' (ein vergangenes Fenster von heute grau und gesperrt)' : ''));
    ok(/Steuerbereich 250 ft – FL100: \d+°/.test(z.steer) && z.svg, 'Steuerbereich in der Trajektorie mit Keil («' + z.steer.slice(0, 70) + '»)');
    const want = await p.evaluate(() => { const b = [...document.querySelectorAll('#r-slots .tslot')].find(x => !x.classList.contains('sel') && !x.disabled); b.click(); return b.dataset.slot }); await p.waitForTimeout(600); await p.idle();
    const got = await p.evaluate(() => ({ s: (document.querySelector('#r-slots .tslot.sel') || { dataset: {} }).dataset.slot, q: (w => w && w.dataset.d + '|' + w.dataset.w)(document.querySelector('#r-wins .win.sel')) }));
    ok(got.s === want && got.q === want, 'Tipp auf ein Feld wählt das Fenster (' + want + ' → ' + got.q + ')');
    { const st = await p.evaluate(async () => { const sl = document.querySelector('#r-slots'), nav = document.querySelector('nav'); document.querySelector('#r-trajcard').scrollIntoView({ block: 'start' }); await new Promise(r => setTimeout(r, 300)); const a = sl.getBoundingClientRect(), n = nav.getBoundingClientRect(), hit = document.elementFromPoint(a.left + 40, a.top + a.height / 2); const o = { top: a.top, navB: n.bottom, hit: !!(hit && hit.closest('#r-slots')), y: scrollY }; window.scrollTo(0, 0); return o });
      ok(st.y > 200 && st.hit && Math.abs(st.top - st.navB) <= 3, 'Zeitleiste bleibt beim Blättern unter der Reiterleiste stehen und ist antippbar (oben ' + Math.round(st.top) + ', Reiter bis ' + Math.round(st.navB) + ')') }
    if (SHOTS) { await p.evaluate(() => document.querySelector('#r-sites').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/region-sites-1180.png' }); await p.evaluate(() => window.scrollTo(0, 0)) }
    if (SHOTS) { await p.screenshot({ path: '/tmp/region-slots-1180.png' }); await p.evaluate(() => document.querySelector('#r-traj .steer').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/region-steer-1180.png' }); await p.evaluate(() => window.scrollTo(0, 0)) } }
  /* Favoriten-Startplätze (David 31.12.2026): je Startplatz das beste Fenster und je Tag zwei Balken; ein Tipp öffnet die Region mit Startplatz und Fenster */
{ await p.evaluate(() => { BW.SET.sites.slice(0, 2).forEach(s => { s.fav = true }); const F = new Set(BW.SET.sites.filter(s => s.fav).map(s => String(s.id))); BW.ST.surf.forEach(x => { x.fav = F.has(String(x.id)) }); document.querySelector('#tabs button[data-tab="fahrten"]').click() }); await p.waitForTimeout(900);
  const fv = await p.evaluate(() => { const c = [...document.querySelectorAll('#mf-fav .favc')]; return { h1: document.querySelector('#t-fahrten h1').textContent, tab: document.querySelector('#tabs button[data-tab="fahrten"] span').textContent, n: c.length, nSurf: (BW.ST.surf || []).length, nFav: (BW.ST.surf || []).filter(x => x.fav).length,
    days: c.map(x => x.querySelectorAll('.favm small').length + ':' + x.querySelectorAll('.favm .tslot i').length + ':' + [...x.querySelectorAll('.favm b')].map(b => b.textContent).join('/')), best: c.map(x => x.querySelector('.favb b').textContent), lamp: c.every(x => x.querySelector('.favh .lamp')), over: document.documentElement.scrollWidth > innerWidth + 1,
    small: [...document.querySelectorAll('#mf-fav .tslot')].filter(b => { const r = b.getBoundingClientRect(); return r.width < 29.5 || r.height < 39.5 }).length, note: (document.querySelector('#mf-fav') || {}).textContent } });
  ok(fv.n === 2 && fv.nFav === 2 && fv.lamp, 'Startplätze: ' + fv.n + ' Karten (' + fv.nFav + ' Favoriten von ' + fv.nSurf + ' Startplätzen), jede mit Ampel');
  ok(fv.days.every(x => { const m = /^(\d):(\d+):Morgen\/Abend$/.exec(x); return m && +m[1] >= 2 && +m[1] <= 5 && +m[2] === 2 * +m[1] }) && fv.best.every(x => /(Morgen|Abend) \d\d–\d\d/.test(x)), 'je Tag zwei Balken, bestes Fenster genannt («' + fv.best[0] + '», Tage ' + fv.days[0] + ')');
  ok(!fv.over && fv.small === 0, 'Übersicht passt in die Breite, Balken gross genug zum Tippen');
  if (SHOTS) await p.screenshot({ path: '/tmp/region-favoriten-1180.png' });
  const want = await p.evaluate(() => { const b = [...document.querySelectorAll('#mf-fav .tslot:not([disabled])')].pop(); b.click(); return b.dataset.favgo }); await p.waitForTimeout(1500);
  const got = await p.evaluate(() => ({ tab: (document.querySelector('#tabs button.on, #tabs button[aria-selected="true"]') || {}).dataset ? (document.querySelector('#tabs button.on, #tabs button[aria-selected="true"]')).dataset.tab : '', vis: !document.querySelector('#t-region').hidden, q: BW.Q.site + '|' + BW.Q.day + '|' + BW.Q.win, sel: (document.querySelector('#r-slots .tslot.sel') || { dataset: {} }).dataset.slot }));
  ok(got.vis && got.q === want && got.sel === want.split('|').slice(1).join('|'), 'Tipp auf einen Balken öffnet die Region mit diesem Startplatz und Fenster (' + want + ' → ' + got.q + ', Zeitleiste ' + got.sel + ')');
  await p.evaluate(() => { BW.SET.sites.forEach(s => { s.fav = false }); BW.ST.surf.forEach(x => { x.fav = false }) }) }
  const ww = await p.evaluate(() => BW.whyW(['Bodenwind 16 km/h', 'Nebel-/Hochnebelgefahr (Taupunktabstand 0.0 °C)', 'Niederschlag 1.5 mm', 'Sicht 3.8 km', 'Böen 30 km/h', 'Gewitterneigung (CAPE 400 J/kg)']));
  ok(ww === 'Bodenwind, Nebelgefahr, Niederschlag, Sicht, Böen, Gewitter', 'Kürzung der Fenster-Gründe: «' + ww + '»');
  await p.evaluate(() => { const f = document.querySelector('#r-foot'); window.scrollTo(0, f.getBoundingClientRect().bottom + scrollY - innerHeight + 80) }); await p.waitForTimeout(300);
  if (SHOTS) await p.screenshot({ path: '/tmp/region-tablet-quer-dunkel-unten.png' });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300); if (SHOTS) await p.screenshot({ path: '/tmp/region-tablet-quer-dunkel.png' });
  /* Antippen einer Kachel wählt den Startplatz: Trajektorien-Kopf und Auswahl folgen; kein zusätzlicher Wetterabruf durchs Zeichnen */
  /* Zählung (Testfehler 15.12.2026: 2 bis 27 Abrufe je Lauf): vorher Ruhezustand abwarten – das Gelände am Startplatz (far.js ensureDemLocal, bis 27 Abrufe
     /v1/elevation) lädt seit dem ersten Laden im Hintergrund und fiel je nach Takt in das Zählfenster. Gezählt werden nur Wetterabrufe; Gelände und Laufzeit-Status nicht. */
  const tI = Date.now(), idle0 = await p.idle(1200, 90000); console.log('   Ruhe vor dem Antippen nach', Math.round((Date.now() - tI) / 1000), 's');
  const WXU = u => !/\/v1\/elevation|meta\.json/.test(u);
  const c0 = CALLS.length, other = await p.evaluate(() => { const b = [...document.querySelectorAll('#r-sites .sitec')].find(x => !x.classList.contains('sel') && !/Testberg/.test(x.textContent)); return b ? b.dataset.site : null });
  await p.locator('#r-sites .sitec[data-site="' + other + '"]').tap(); await p.waitForTimeout(1500); const idle1 = await p.idle();
  const after = await p.evaluate(o => ({ q: BW.Q.site, sel: (document.querySelector('#r-sites .sitec.sel') || {}).dataset?.site, head: document.querySelector('#r-traj h2').textContent, n: (BW.ST.surf.find(s => s.id === o) || {}).n }), other);
  ok(after.q === other && after.sel === other && after.head.includes(after.n.split(' (')[0]), 'Kachel angetippt: Startplatz «' + after.n + '» gewählt, Trajektorien ab dort');
  const all = CALLS.slice(c0), nw = all.filter(WXU), nl = await p.evaluate(o => { const s = BW.ST.surf.find(x => x.id === o); return s.lat }, other);
  ok(idle0 && idle1, 'Ruhezustand vor und nach dem Antippen erreicht (keine laufenden Abrufe)' + (idle0 && idle1 ? '' : ' – ' + (idle0 ? 'nachher' : 'vorher') + ' noch offen: ' + (p.busy || []).join(' | ').slice(-700)));
  ok(nw.every(u => u.includes('latitude=' + nl)) && nw.length <= 2, 'Antippen lädt nur, was die Startplatzwahl auch bisher lud (Wetterabrufe für den neuen Startplatz: ' + nw.length + (all.length > nw.length ? ', dazu ' + (all.length - nw.length) + ' Gelände/Status' : '') + ')' + (nw.length > 2 || !nw.every(u => u.includes('latitude=' + nl)) ? ' – ' + nw.map(u => u.slice(0, 90)).join(' | ') : ''));
  const c1 = CALLS.length; await p.evaluate(() => BW.renderRegion()); await p.waitForTimeout(800);
  ok(CALLS.length === c1, 'Zeichnen des Vergleichs: kein Abruf');
  /* Tragkraft-Zeile vollständig («Tragkraft» und Zahl mit kg) in Schritt 6 und 8; Bug 15.12.: in Schritt 8 blendete «.fldet>*:not(.card)» die fetten Teile aus */
  const liftTxt = () => p.evaluate(() => { const l = document.querySelector('#t-region .liftline'); if (!l || !l.getClientRects().length) return null; const r = document.createRange(); r.selectNodeContents(l); return l.innerText });
  const lt6 = await liftTxt();
  ok(lt6 && /^Tragkraft/.test(lt6.trim()) && /(Überschuss|es fehlen) \d+ kg auf/.test(lt6), 'Schritt 6: Tragkraft-Zeile vollständig («' + (lt6 || '').slice(0, 70) + '»)');
  await p.locator('#t-region [data-flbar] [data-fl9="7"]').tap(); await p.waitForTimeout(1200);
  const lt8 = await liftTxt();
  ok(await p.evaluate(() => document.querySelector('#t-region').dataset.stage) === 'air' && lt8 && /^Tragkraft/.test(lt8.trim()) && /(Überschuss|es fehlen) \d+ kg auf/.test(lt8), 'Schritt 8: Tragkraft-Zeile vollständig («' + (lt8 || '').slice(0, 70) + '»)');
  /* Schritt 8 Region: Lufträume der Trajektorien und im Umkreis, keine Standardfahrt-Felder */
  const a8 = await p.evaluate(() => { const c = document.querySelector('#t-region .flairp'); return c ? { txt: c.textContent, tbl: !!c.querySelector('.rairt'), near: !!c.querySelector('.rairn'), inp: document.querySelectorAll('#t-region input[data-std]').length, map: !!document.querySelector('#t-region #r-map').getClientRects().length, lamps: c.querySelectorAll('.lamp').length } : null });
  ok(a8 && !/siehe Lufträume am Startplatz/.test(a8.txt) && /Lufträume entlang der gezeichneten Trajektorien/.test(a8.txt) && (a8.tbl || /Keine Lufträume entlang/.test(a8.txt)), 'Schritt 8 Region: Lufträume entlang der Trajektorien statt «siehe Lufträume am Startplatz»');
  ok(a8 && a8.near && /Im Umkreis des Startplatzes/.test(a8.txt) && /Hochspannung/.test(a8.txt), 'Schritt 8 Region: Lufträume und Hochspannungsleitungen im Umkreis des Startplatzes');
  ok(a8 && a8.map && a8.inp === 0, 'Schritt 8 Region: Karte mit Trajektorien sichtbar, keine Standardfahrt-Felder');
  /* mit erfundenem Luftraum über dem Startplatz: Liste, Ampel, Zeit */
  const fake = await p.evaluate(() => { const S = BW.ST.surf.find(s => s.id === BW.Q.site), d = 0.05, z = { n: 'TEST CTR', cl: 'D', ty: 'CTR', k: 'CTR', f: 0, c: 3000, fa: 1, ca: 0, b: [S.lat - d, S.lat + d, S.lon - d, S.lon + d], pts: [[S.lon - d, S.lat - d], [S.lon + d, S.lat - d], [S.lon + d, S.lat + d], [S.lon - d, S.lat + d]], cc: 'CH', st: 'TEST TOWER', fq: '120.000' };
    const Z0 = MapData.zonesAll; MapData.zonesAll = Z0.concat([z]); const x = BW.regionAir(); MapData.zonesAll = Z0; return { n: x.n, lv: x.lv, why: x.why, row: /TEST CTR/.test(x.html) && /TEST TOWER/.test(x.html) && /\d\d:\d\d–\d\d:\d\d/.test(x.html) } });
  ok(fake.n >= 1 && fake.lv === 1 && fake.row, 'Region-Luftraum: erfundene CTR über dem Start erkannt (Ampel gelb, Zeile mit Zeit und Funk: ' + fake.why + ')');
  if (SHOTS) { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/region-luftraum-tablet-quer-dunkel.png' }) }
  /* 9er-Leiste: aktiver Chip mit Rahmen vollständig im sichtbaren Bereich (Bug 15.12.: oben abgeschnitten) – jeder Schritt */
  for (const k of [0, 4, 5, 7, 8]) { await p.evaluate(k => { const b = document.querySelector('#t-region [data-flbar] [data-fl9="' + k + '"]'); if (b) b.click() }, k); await p.waitForTimeout(300);
    const c = await p.evaluate(() => { const bar = document.querySelector('#t-region [data-flbar] .fl9'), on = bar && bar.querySelector('.wzst.on'); if (!on) return null; const B = bar.getBoundingClientRect(), O = on.getBoundingClientRect(), ow = parseFloat(getComputedStyle(on).outlineWidth) || 0, sh = 2;
      return { inside: O.top - ow - sh >= B.top + getComputedStyle(bar).borderTopWidth.replace('px', '') * 1 - 0.5 && O.bottom + ow <= B.bottom + 0.5 && O.left - ow >= B.left - 0.5 && O.right + ow <= B.right + 0.5, t: Math.round(O.top - B.top), b: Math.round(B.bottom - O.bottom) } });
    ok(c && c.inside, 'Leiste: aktiver Schritt ' + (k + 1) + ' mit Rahmen ganz sichtbar (oben ' + (c && c.t) + ' px, unten ' + (c && c.b) + ' px Platz)') }
  await p.evaluate(() => { const b = document.querySelector('#t-region [data-flbar] [data-fl9="5"]'); if (b) b.click() }); await p.waitForTimeout(500);
  /* Reiter Wetter: Startplatz-Vergleich nicht mehr dort */
  await p.evaluate(() => { const w = document.querySelector('#t-region .win'); if (w) w.click() }); await p.waitForTimeout(400);
  await p.locator('#t-region [data-flgo="wx"] >> visible=true').first().tap(); await p.waitForTimeout(1200);
  for (const r of ['fahrt', 'hoehe']) { await p.evaluate(r => { const b = document.querySelector('#wx-reg [data-wxr="' + r + '"]'); if (b) b.click() }, r); await p.waitForTimeout(300) }
  ok(await p.evaluate(() => !/Startplätze im Vergleich/.test(document.querySelector('#t-wetter').textContent) && !document.querySelector('#t-wetter [data-open="sites"]')), 'Reiter Wetter: kein «Alle Startplätze im Vergleich» mehr');
  /* Alpen, Schritt 5 Zeitraum (Bild David 15.12.): Radio-Knöpfe auf der Höhe ihres Textes, aktiver Chip ganz sichtbar */
  await p.evaluate(() => { const b = document.querySelector('#tabs button[data-tab="alpen"]'); b.click() }); await p.waitForTimeout(800);
  await p.evaluate(() => { const b = document.querySelector('#t-alpen [data-flbar] [data-fl9="4"]'); if (b) b.click() }); await p.waitForTimeout(600);
  const rd = await p.evaluate(() => [...document.querySelectorAll('#t-alpen .whbox label.slot')].filter(l => l.getClientRects().length).map(l => { const i = l.querySelector('input').getBoundingClientRect(), r = document.createRange(); r.setStart(l.lastChild, 0); r.setEnd(l.lastChild, l.lastChild.length); const t = r.getBoundingClientRect(); return Math.abs((i.top + i.bottom) / 2 - (t.top + t.bottom) / 2) }));
  ok(rd.length >= 2 && rd.every(d => d <= 2), 'Alpen Zeitraum: Radio-Knöpfe mittig zum Text (Abweichung ' + rd.map(d => d.toFixed(1)).join(', ') + ' px)');
  const ca = await p.evaluate(() => { const bar = document.querySelector('#t-alpen [data-flbar] .fl9'), on = bar.querySelector('.wzst.on'), B = bar.getBoundingClientRect(), O = on.getBoundingClientRect(), ow = parseFloat(getComputedStyle(on).outlineWidth) || 0; return O.top - ow >= B.top - 0.5 && O.bottom + ow <= B.bottom + 0.5 });
  ok(ca, 'Alpen Zeitraum: aktiver Chip mit Rahmen ganz sichtbar');
  if (SHOTS) { await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: '/tmp/region-alpen-zeitraum-tablet-quer-dunkel.png' }) }
  ok(!ERR.length, 'Tablet: keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await ctx.close() }

/* 2. Handy 390 hell, 3. Tablet hoch 820×1180 */
for (const [vp, dark, nm, file] of [[{ width: 390, height: 844 }, false, 'thomas', 'region-handy-hell'], [{ width: 820, height: 1180 }, false, 'thomas', 'region-tablet-hoch-hell']]) {
  const { ctx, p, ERR } = await open(vp, dark, nm); const g = await geo(p);
  if (g.sites && g.sites.over) console.log('   über:', await p.evaluate(() => [...document.querySelectorAll('#r-sites .sitec')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.clientWidth + '<' + b.scrollWidth + ' ' + [...b.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > b.getBoundingClientRect().right + 1).map(e => e.className || e.tagName).slice(0, 5).join(',')).join(' | ')));
  ok(g.sites && g.sites.n === g.nSurf && !g.sites.over, file + ': Startplatz-Kacheln vollständig (' + (g.sites && g.sites.n) + ')');
  ok(g.lift && g.lift.r <= g.vw + 1 && g.lift.sw <= g.lift.cw + 1, file + ': Tragkraft-Hinweis vollständig lesbar');
  ok(g.docW <= g.vw, file + ': kein seitliches Überlaufen (' + g.docW + ' ≤ ' + g.vw + ')');
  const cc = await p.evaluate(clipCheck); ok(cc.lastOk && !cc.clipped.length, file + ': letzte Fensterkarte erreichbar, nichts abgeschnitten' + (cc.clipped.length ? ' (' + cc.clipped.slice(0, 4).join(', ') + ')' : ''));
  if (SHOTS) { await p.evaluate(() => { const e = document.querySelector('#t-region [data-flrec]'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 60) }); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/' + file + '.png' }) }
  ok(!ERR.length, file + ': keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await ctx.close() }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Region-Anordnungs-Tests fehlgeschlagen' : 'alle ' + n + ' Region-Anordnungs-Tests bestanden'); process.exit(bad ? 1 : 0);
