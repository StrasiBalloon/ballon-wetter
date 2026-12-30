/* Überlauf-Wächter (Grundsatz David 15.12.2026: «Nichts ragt über seinen Container, nichts wird abgeschnitten, nichts überdeckt die Karte»).
   Für Region, Alpen, Weit, Eco, Gas mit gerechnetem Ergebnis und gewählter Fahrt: Schritt 6 Trajektorie, Reiter Wetter (alle Register),
   Schritt 8 Luftraum, Schritt 9 Entscheidung – bei 390, 820, 1180, 1440, 1920 px, hell und dunkel. Für jedes sichtbare Element:
   (a) liegt waagrecht in seiner nächsten Karte/Spalte (.card bzw. Grid-Zelle); ausgenommen Inhalt in einem waagrecht scrollbaren Wrapper.
   (b) kein Text-Element überdeckt eine Karte (.vmap, .leaflet-container), die es nicht enthält – geprüft an mehreren Scroll-Stellen (klebende Karte).
       Ausgenommen die unten klebende Leiste «← Zurück / Weiter →» (.flnav): sie ist Bedienleiste wie die Reiterleiste oben.
   (c) kein Element mit Inhalt ist abgeschnitten (scrollHeight/scrollWidth grösser als sichtbar bei overflow hidden/clip).
   (d) Text und Bedienelemente (Knöpfe, Auswahlfelder, Eingaben) überlappen sich nicht; Abspielleiste der Wetterkarte: Zeit auf einer Zeile, Hinweis «geglättet» höchstens zwei Zeilen.
   Ergebnis-Tabelle (Rangliste) ab 1180 px ohne waagrechten Scrollbedarf (scrollWidth ≤ clientWidth + 2).
   Register Höhenwind: ab 1180 px Schichten und Karte nebeneinander (oben und unten bündig ±10 px, Profil so hoch wie die Karte, Karte rechts, breiter als 50 %),
   bei 390/820 untereinander (Karte oben, Profil mindestens 400 px hoch).
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt, Landeraum (OpenStreetMap) als Attrappe: eine grosse Wiese mit Feldweg um den Landeort.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_ueberlauf.mjs [--tabs=weit,alpen] [--w=1920,390] [--hell|--dunkel] [--shots]
   Bilder (--shots): /tmp/ueberlauf-<reiter>-<breite>.png, /tmp/ueberlauf-hoehenwind-<reiter>-<breite>.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); if (o.daily.sunset) o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
/* Overpass-Attrappe: Wiese über den ganzen Ausschnitt, ein Feldweg quer durch – ergibt eine Landefeld-Tabelle wie bei David */
const ovp = u => { const q = decodeURIComponent((u.split('data=')[1] || '')), m = q.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/); if (!m) return { elements: [] };
  const [s, w, n, e] = m.slice(1).map(Number), g = (a, b) => ({ lat: a, lon: b });
  return { elements: [{ type: 'way', tags: { landuse: 'meadow' }, geometry: [g(s, w), g(s, e), g(n, e), g(n, w), g(s, w)] }, { type: 'way', tags: { highway: 'track' }, geometry: [g((s + n) / 2, w), g((s + n) / 2, e)] }] } };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), opt = k => (ARG.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TABS = (opt('tabs') || 'region,alpen,weit,eco,gas').split(','), WIDTHS = (opt('w') || '390,820,1180,1440,1920').split(',').map(Number);
const SCHEMES = ARG.includes('--hell') ? [false] : ARG.includes('--dunkel') ? [true] : [false, true];
const HGT = { 360: 780, 390: 844, 820: 1180, 1180: 820, 1440: 900, 1920: 1000 };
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
/* Nach einem Wechsel warten, bis die App nichts mehr lädt (BWNET.running() = 0, zwei Bildaufbauten lang), frühestens nach min, spätestens nach max
   (= der frühere feste Wert) – spart Zeit, wenn die nachgestellten Daten schnell da sind, und wartet nie kürzer als min */
const calm = (min, max) => ev(([min, max]) => new Promise(res => { const t0 = performance.now(); let q = 0;
  const tick = () => { const n = performance.now() - t0, idle = !(window.BWNET && window.BWNET.running && window.BWNET.running()); q = idle ? q + 1 : 0; if ((n >= min && q >= 2) || n >= max) res(); else requestAnimationFrame(tick) }; requestAnimationFrame(tick) }), [min, max]);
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

/* ---------- Prüfung im Browser ---------- */
const CHECK = (onlyB) => {
  const root = [...document.querySelectorAll('section[id^="t-"]')].find(s => !s.hidden && s.getClientRects().length);
  const vis = e => { if (!e.getClientRects().length) return false; if (e.checkVisibility && !e.checkVisibility({ contentVisibilityAuto: true })) return false; /* Inhalt zugeklappter <details> */ const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && +cs.opacity !== 0 };
  const nm = x => x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (x.classList.length ? '.' + [...x.classList].slice(0, 2).join('.') : '');
  const sel = e => { const q = []; for (let x = e; x && x !== root && q.length < 3; x = x.parentElement) q.unshift(nm(x)); return q.join('>') };
  const txt = e => ((e.innerText || e.value || e.getAttribute('aria-label') || '') + '').replace(/\s+/g, ' ').trim().slice(0, 45);
  const own = e => [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) || /^(INPUT|BUTTON|IMG|SELECT|TEXTAREA)$/.test(e.tagName);
  const inSkip = e => !!(e.parentElement && e.parentElement.closest('.vmap,.leaflet-container,svg,select,template,.vm-lay'));
  const ovx = cs => cs.overflowX, ovy = cs => cs.overflowY, scr = v => v === 'auto' || v === 'scroll', clip = v => v === 'hidden' || v === 'clip';
  /* sichtbares Rechteck: an allen Vorfahren mit overflow ≠ visible beschnitten */
  const vr = e => { const r = e.getBoundingClientRect(); let L = r.left, T = r.top, Rr = r.right, B = r.bottom;
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a), A = a.getBoundingClientRect(); if (cs.overflowX !== 'visible') { L = Math.max(L, A.left); Rr = Math.min(Rr, A.right) } if (cs.overflowY !== 'visible') { T = Math.max(T, A.top); B = Math.min(B, A.bottom) } }
    return { left: L, top: T, right: Rr, bottom: B } };
  const all = [...root.querySelectorAll('*')].filter(e => !inSkip(e) && !/^(STYLE|SCRIPT|OPTION|BR|TEMPLATE)$/.test(e.tagName) && vis(e) && getComputedStyle(e).position !== 'fixed');
  const A = [], C = [], Bv = [];
  const off = new Set();
  /* onlyB: an weiteren Scroll-Stellen zählt nur (b) – (a) und (c) hängen nicht vom Scrollen ab */
  if (!onlyB) for (const e of all) { const r = e.getBoundingClientRect(); if (r.width < 2 && r.height < 2) continue;
    /* (a) nächste Karte/Spalte; ein scrollbarer Wrapper dazwischen nimmt das Element aus */
    let box = null, why = '';
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a);
      if (scr(ovx(cs))) { box = null; why = 'scroll'; break }
      if (clip(ovx(cs))) { box = a; why = 'abgeschnitten von ' + nm(a); break }
      if (getComputedStyle(a).display === 'contents') continue;
      if (a.classList.contains('card') || (a.parentElement && getComputedStyle(a.parentElement).display === 'grid') || a === root) { box = a; why = 'ragt aus ' + nm(a); break } }
    if (box) { const Bx = box.getBoundingClientRect(); if (r.left < Bx.left - 1 || r.right > Bx.right + 1) { off.add(e); if (!off.has(e.parentElement)) A.push(sel(e) + ' ' + why + ' (' + Math.round(r.left) + '–' + Math.round(r.right) + ' statt ' + Math.round(Bx.left) + '–' + Math.round(Bx.right) + ') «' + txt(e) + '»') } }
    /* (c) abgeschnitten: Text in einem Element mit overflow hidden/clip ragt über dessen Rand (Schmuck wie ::after zählt nicht) */
    const cs = getComputedStyle(e);
    if ((clip(ovx(cs)) || clip(ovy(cs))) && !e.matches('.vmap,.leaflet-container,svg,canvas,select,textarea,input') && (e.innerText || '').trim()) {
      const E = e.getBoundingClientRect(), cx = clip(ovx(cs)), cy = clip(ovy(cs));
      for (const x of [e, ...e.querySelectorAll('*')]) { if (x !== e && (inSkip(x) || !vis(x) || !own(x))) continue; if (x === e && !own(x)) continue;
        let nest = false; for (let a = x.parentElement; a && a !== e; a = a.parentElement) { const s2 = getComputedStyle(a); if (s2.overflowX !== 'visible' || s2.overflowY !== 'visible') { nest = true; break } } if (nest) continue;
        let Q; if (/^(INPUT|BUTTON|IMG|SELECT|TEXTAREA)$/.test(x.tagName)) Q = x.getBoundingClientRect(); else { const rg = document.createRange(); const tn = [...x.childNodes].filter(c => c.nodeType === 3 && c.textContent.trim()); if (!tn.length) continue; rg.setStartBefore(tn[0]); rg.setEndAfter(tn[tn.length - 1]); Q = rg.getBoundingClientRect() }
        if (Q.width < 1 && Q.height < 1) continue;
        if ((cy && (Q.bottom > E.bottom + 1 || Q.top < E.top - 1)) || (cx && (Q.right > E.right + 1 || Q.left < E.left - 1))) { C.push(sel(x) + ' abgeschnitten von ' + nm(e) + ' «' + txt(x) + '»'); break } } } }
  /* (b) Text über einer Karte */
  const maps = [...root.querySelectorAll('.vmap,.leaflet-container')].filter(m => vis(m) && m.getBoundingClientRect().width > 50);
  for (const m of maps) { const Mr = m.getBoundingClientRect();
    for (const e of all) { if (!own(e) || m.contains(e) || e.contains(m) || e.closest('.flnav,.fl-slots' /* Zeitleiste klebt oben wie die Reiterleiste (David 30.12.2026) */)) continue; const r = vr(e); const w = Math.min(r.right, Mr.right) - Math.max(r.left, Mr.left), h = Math.min(r.bottom, Mr.bottom) - Math.max(r.top, Mr.top);
      if (w > 2 && h > 2) Bv.push(sel(e) + ' überdeckt Karte ' + nm(m) + ' «' + txt(e) + '»') } }
  /* (d) Text und Bedienelemente überlappen sich nicht (Meldung David 16.12.2026: in der Abspielleiste der Wetterkarte lief der Hinweis «geglättet»
     unter den ▶-Knopf). Geprüft an Knöpfen, Auswahlfeldern, Eingaben und den Textzeilen (Range-Rechtecke, also die echte Schrift) ausserhalb von Karten;
     dazu in der Abspielleiste: Zeit auf einer Zeile, Hinweis höchstens zwei Zeilen. */
  const D = [];
  if (!onlyB) { const ctl = all.filter(e => /^(BUTTON|SELECT|INPUT|TEXTAREA)$/.test(e.tagName) && !(e.tagName === 'INPUT' && /^(checkbox|radio|hidden)$/.test(e.type)) && !e.closest('.vmap,.leaflet-container,.flnav'));
    const boxes = ctl.map(e => ({ e, r: vr(e), t: 'c' }));
    for (const e of all) { if (e.closest('.vmap,.leaflet-container,.flnav') || /^(BUTTON|SELECT|OPTION|TEXTAREA)$/.test(e.tagName) || e.closest('button,select,label.lyc')) continue;
      for (const c of e.childNodes) { if (c.nodeType !== 3 || !c.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(c); /* abgeschnittener Text zählt nicht: eine auf zwei Zeilen gekürzte Notiz (.nclamp) meldet über Range auch ihre unsichtbaren Zeilen – nur der sichtbare Teil wird geprüft (30.12.2026) */
        let cl = null; for (let n = e; n && n !== root.parentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { cl = n.getBoundingClientRect(); break } }
        for (const q0 of rg.getClientRects()) { const q = cl ? { left: Math.max(q0.left, cl.left), right: Math.min(q0.right, cl.right), top: Math.max(q0.top, cl.top), bottom: Math.min(q0.bottom, cl.bottom) } : q0, qw = q.right - q.left, qh = q.bottom - q.top; if (qw > 1 && qh > 1) boxes.push({ e, r: q, t: 't' }) } } }
    const seen = new Set();
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.t === 't' && b.t === 't') continue; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 2 && h > 2) { const k = sel(a.e) + '|' + sel(b.e); if (seen.has(k)) continue; seen.add(k); D.push(sel(a.e) + ' «' + txt(a.e) + '» überlappt ' + sel(b.e) + ' «' + txt(b.e) + '»') } }
    const tm = root.querySelector('#x-time'); if (tm && vis(tm)) { const lines = n => { const rg = document.createRange(); rg.selectNodeContents(n); return new Set([...rg.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top))).size };
      const tn = [tm, ...tm.querySelectorAll('*')].flatMap(x => [...x.childNodes].filter(c => c.nodeType === 3 && c.textContent.trim())), first = tn[0], note = tm.querySelector('.wxint');
      if (first && lines(first) > 1) D.push('Abspielleiste: Zeit «' + first.textContent.trim() + '» bricht auf ' + lines(first) + ' Zeilen um');
      if (note && note.textContent.trim() && lines(note) > 2) D.push('Abspielleiste: Hinweis «' + note.textContent.trim().slice(0, 30) + '» läuft über ' + lines(note) + ' Zeilen') } }
  return { A, B: Bv, C, D, root: root && root.id };
};
/* Geschwindigkeit (der Gesamtlauf brach nach 600 s ab): früher je Scroll-Stelle ein Rundgang Node↔Browser mit fester Wartezeit 120 ms und voller Prüfung (a)–(c).
   Jetzt alle Scroll-Stellen in EINEM Aufruf im Browser, nach jedem Scrollen zwei Bildaufbauten (requestAnimationFrame: Layout, klebende Elemente und
   Scroll-Ereignisse der App sind dann erledigt) und nur (b), denn (a) und (c) ändern sich mit dem Scrollen nicht. Dieselben Stellen wie bisher (je 70 % Bildhöhe, höchstens 10). */
const scan = async () => { /* (a),(c) oben; (b) an mehreren Scroll-Stellen (klebende Karten) */
  await ev(() => new Promise(r => { window.scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(r)) })); const r = await ev(CHECK, false);
  const more = await ev(async src => { const CHK = (0, eval)('(' + src + ')'), out = [], H = document.documentElement.scrollHeight - innerHeight, vh = innerHeight;
    for (let y = vh * 0.7, k = 0; y < H + vh * 0.7 && k < 10; y += vh * 0.7, k++) { const yy = Math.min(y, H); window.scrollTo(0, yy); await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))); for (const b of CHK(true).B) out.push([b, yy]) }
    window.scrollTo(0, 0); return out }, CHECK.toString());
  const seen = new Set(r.B); for (const [b, y] of more) if (!seen.has(b)) { seen.add(b); r.B.push(b + ' (gescrollt ' + Math.round(y) + ')') }
  return r };
const report = (r, where) => { const L = [...r.A.map(x => '(a) ' + x), ...r.B.map(x => '(b) ' + x), ...r.C.map(x => '(c) ' + x), ...(r.D || []).map(x => '(d) ' + x)];
  ok(!L.length, where + (L.length ? ': ' + L.length + ' Befunde\n      ' + L.slice(0, 8).join('\n      ') : ': nichts ragt über, nichts abgeschnitten, nichts überlappt, Karte frei')) };
const HW = () => { const c = [...document.querySelectorAll('#t-wetter .lycard')].find(x => x.getClientRects().length); if (!c) return null;
  const pr = c.querySelector('.lyhost') || c.querySelector('.lybox'), mp = c.querySelector('.lymap'); if (!pr || !mp || !mp.getClientRects().length) return { nomap: true };
  const C = c.getBoundingClientRect(), sv = c.querySelector('svg.lyprof'), P = (sv || c.querySelector('.lybox') || pr).getBoundingClientRect(), Q = P, Mr = mp.getBoundingClientRect();
  return { dt: Math.round(Mr.top - Q.top), right: Mr.left >= Q.right - 1, wide: Mr.width > C.width * 0.5, tall: Math.abs(Mr.height - P.height) <= 10 && Math.abs(Mr.bottom - P.bottom) <= 10, ph420: P.height >= 400, below: Mr.bottom <= Q.top + 1, mw: Math.round(Mr.width), cw: Math.round(C.width), ph: Math.round(P.height), mh: Math.round(Mr.height) } };

/* Je Ansicht beide Farbschemata nacheinander (umschalten statt neu hinnavigieren): gleiche Abdeckung wie bisher (jede Breite × hell/dunkel × Reiter × Ansicht),
   aber die Wartezeiten fürs Hinnavigieren fallen je Ansicht nur einmal an – der Gesamtlauf brach sonst nach 600 s ab. */
let curDark = null;
const schemes = async fn => { const L = curDark != null && SCHEMES.includes(curDark) ? [curDark].concat(SCHEMES.filter(d => d !== curDark)) : SCHEMES.slice();
  for (const dark of L) { if (dark !== curDark) { await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); curDark = dark; await wait(300) } await fn(dark) } };
for (const w of WIDTHS) {
  await p.setViewportSize({ width: w, height: HGT[w] || 900 }); await wait(300);
  const SC = dark => w + ' ' + (dark ? 'dunkel' : 'hell');
  for (const t of TABS) { if (!READY[t]) continue;
    await tab(t); await ev(t => BWFL.go(t, 'res'), t); await wait(900);
    await schemes(async dark => { const sc = SC(dark);
      report(await scan(), t + ' · Schritt 6 Trajektorie · ' + sc);
      /* Ergebnis-Tabelle (Spalten nach Inhalt, Wunsch David 15.12.2026, 14:52): ab 1180 px ohne waagrechten Scrollbedarf in ihrer Spalte */
      if (w >= 1180 && t !== 'region') { const tw = await ev(t => { const x = document.querySelector('#t-' + t + ' .fl-list .top10c .tw'); return x ? { sw: x.scrollWidth, cw: x.clientWidth, tw: x.querySelector('table').getBoundingClientRect().width } : null }, t);
        ok(tw && tw.sw <= tw.cw + 2, t + ' · Ergebnis-Tabelle · ' + sc + ': ohne waagrechtes Scrollen (' + (tw ? tw.sw + ' / ' + tw.cw + ' px' : 'keine Tabelle') + ')') }
      if (SHOTS && !dark && [1920, 1180, 390].includes(w)) { await ev(t => { const e = document.querySelector('#t-' + t + ' .fldet .card') || document.querySelector('#t-' + t + ' .flmap'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }, t); await wait(300); await p.screenshot({ path: '/tmp/ueberlauf-' + t + '-' + w + '.png' }); await ev(() => window.scrollTo(0, 0)) } });
    await step(t, 6); await calm(600, 1200);
    const regs = await ev(() => [...document.querySelectorAll('#wx-reg [data-wxr]')].map(b => b.dataset.wxr));
    for (const g of regs) { await ev(g => document.querySelector('#wx-reg [data-wxr="' + g + '"]').click(), g); await calm(350, 700);
      /* Abspielleiste mit Zwischenzeitpunkt (15-min-Schritt, Hinweis «geglättet» sichtbar) – so wie David sie auf dem Handy sah */
      if (g === 'karte') { await ev(() => { const s = document.querySelector('#x-stepw'); if (s) { s.value = '15'; s.dispatchEvent(new Event('change', { bubbles: true })) } if (window.BWX && BWX.F()) BWX.setPos(Math.floor(BWX.M.ti) + 0.75) }); await wait(300) }
      if (g === 'hoehe') { await ev(() => { const d = [...document.querySelectorAll('#t-wetter details.lydet')].find(x => x.getClientRects().length); if (d && !d.open) d.querySelector('summary').click() }); await wait(1200) }
      await schemes(async dark => { const sc = SC(dark);
        report(await scan(), t + ' · Wetter/' + g + ' · ' + sc);
        if (g === 'hoehe') { const h = await ev(HW);
          if (!h) ok(false, t + ' · Höhenwind · ' + sc + ': keine Schichten-Ansicht');
          else if (h.nomap) ok(false, t + ' · Höhenwind · ' + sc + ': keine Karte neben den Schichten');
          else if (w >= 1000) ok(Math.abs(h.dt) <= 10 && h.right && h.wide && h.tall, t + ' · Höhenwind · ' + sc + ': Schichten und Karte nebeneinander, gleich hoch (Versatz ' + h.dt + ' px, Karte ' + h.mw + ' von ' + h.cw + ' px, Höhe ' + h.mh + '/' + h.ph + ' px)');
          else ok(h.below && h.ph420, t + ' · Höhenwind · ' + sc + ': Karte über den Schichten, Profil ' + h.ph + ' px hoch');
          if (SHOTS && !dark && [1920, 390].includes(w)) { await ev(() => { const e = [...document.querySelectorAll('#t-wetter .lycard')].find(x => x.getClientRects().length); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70) }); await wait(300); await p.screenshot({ path: '/tmp/ueberlauf-hoehenwind-' + t + '-' + w + '.png' }); await ev(() => window.scrollTo(0, 0)) } } }) }
    await step(t, 7); await calm(500, 1000); await schemes(async dark => report(await scan(), t + ' · Schritt 8 Luftraum · ' + SC(dark)));
    await step(t, 8); await calm(400, 800); await schemes(async dark => report(await scan(), t + ' · Schritt 9 Entscheidung · ' + SC(dark)));
  } }
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Überlauf-Tests fehlgeschlagen' : 'alle ' + n + ' Überlauf-Tests bestanden'); process.exit(bad ? 1 : 0);
