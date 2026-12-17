/* Echtlauf: die App mit ECHTEN Wetter- und Kartendaten, ein Durchlauf, wenige Abrufe. Läuft nur mit ECHT=1 (GitHub-Job «Echtlauf»),
   weil die Arbeitsumgebung das Netz sperrt. Lokaler Testserver (test/track_srv.mjs, Testkonto, KV im Speicher); /api/get wird hier
   nachgebildet: der Testlauf holt die Adresse selbst aus dem Netz (wie der Cloudflare-Zwischenserver), Karten lädt der Browser direkt.
   Je Schritt: Konsolenfehler, Abrufe je Host mit Status, Dauer, Plausibilität, Tempo-Messwerte, Bild.
   Ampel: ROT = Fehler in unserer Auswertung (Skriptfehler, NaN, Werte ausserhalb, Zeiten nicht aufsteigend, Trajektorie nicht am Startplatz);
          GELB = äussere Quelle ausgefallen oder nicht prüfbar; GRÜN = alles gut. Exit ≠ 0 nur bei ROT.
   Öffentliche Protokolle: nur Zahlen, Hosts und technische Meldungen – keine Konten, Namen, Kennungen; Startplatz ist ein öffentlicher Ort.
   Aufruf: ECHT=1 NODE_PATH=$(npm root -g) node test/echt.mjs   Ausgabe: echtlauf.json, echtlauf/*.png, $GITHUB_STEP_SUMMARY */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import zlib from 'node:zlib';
if (process.env.ECHT !== '1') { console.log('Echtlauf übersprungen (nur mit ECHT=1, braucht Netz)'); process.exit(0) }
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8830, H = 'http://localhost:' + PORT, OUT = R + 'echtlauf/'; fs.mkdirSync(OUT, { recursive: true });
/* öffentlicher Ort, kein Startplatz eines Nutzers */
const SITE = { n: 'Testplatz Bern Allmend', lat: 46.9585, lon: 7.4650, elev: 560 };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const STEPS = [], NET = []; let cur = null;
const hostOf = u => { try { return new URL(u).host } catch (e) { return '?' } };
const own = h => /^localhost/.test(h);
/* Datenmenge je Schritt nach Art: Open-Meteo, Kartenkacheln, eigene Schnittstelle (/api/ ohne /api/get), andere; je «entpackt» und «komprimiert»
   (Browser: übertragene Grösse; Zwischenserver-Nachbildung: gzip der Antwort als Schätzung dessen, was Cloudflare überträgt) */
const kindOf = x => /open-meteo\.com$/.test(x.host) ? 'Open-Meteo' : own(x.host) ? 'eigene API' : /tile|opentopomap|openstreetmap|arcgis|basemap|carto/.test(x.host) ? 'Kacheln' : 'andere';
const br = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}') } catch (e) {}
  window.__lt = 0; window.__lts = 0; try { new PerformanceObserver(l => { for (const e of l.getEntries()) { window.__lt = Math.max(window.__lt, e.duration); window.__lts += e.duration } }).observe({ type: 'longtask', buffered: true }) } catch (e) {} });
/* E-A: Ohne /api/ping hält die App den Zwischenserver für abwesend, ruft Open-Meteo direkt ab und bremst sich selbst auf das freie
   Minutenbudget (480 Gewicht/min, app.js omBudget) – Alpen dauerte so 406 s. Produktion läuft über /api/get mit Schlüssel (OM_KEY).
   Darum hier wie in Produktion: /api/ping antwortet, die App geht über /api/get. Weil der Testlauf ohne Schlüssel abruft, bremst
   der nachgebildete Zwischenserver selbst höflich (gleiches Gewicht wie Open-Meteo); diese Wartezeit wird getrennt ausgewiesen (Testaufbau). */
await ctx.route(/\/api\/ping(\?|$)/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, test: true }) }));
const omW = u => { try { const x = new URL(u); if (!/open-meteo\.com$/.test(x.hostname)) return 0; const nl = (x.searchParams.get('latitude') || '').split(',').length, nv = ['hourly', 'daily', 'current', 'minutely_15'].reduce((a, k) => a + (x.searchParams.get(k) || '').split(',').filter(Boolean).length, 0) * Math.max(1, (x.searchParams.get('models') || '').split(',').filter(Boolean).length), nd = (+x.searchParams.get('forecast_days') || 7) + (+x.searchParams.get('past_days') || 0); return nl * Math.max(1, nv / 10) * Math.max(1, nd / 14) } catch (e) { return 1 } };
const OMB = []; let omQ = Promise.resolve();
const omSlot = w => { if (!w) return Promise.resolve(0); const job = omQ.then(async () => { const t0 = Date.now(); for (;;) { const now = Date.now(); while (OMB.length && now - OMB[0].t > 60000) OMB.shift(); const m = OMB.reduce((a, x) => a + x.w, 0); if (m + w <= 480 || m === 0) { OMB.push({ t: now, w }); return Date.now() - t0 } await new Promise(r => setTimeout(r, 1000)) } }); omQ = job.catch(() => 0); return job };
/* Zwischenserver nachgebildet: echter Abruf aus dem Netz, gemessen (Netz, Wartezeit Budget, 429 mit Retry-After, Wiederholungen) */
await ctx.route(/\/api\/get\?/, async r => { const u = new URL(r.request().url()).searchParams.get('url') || '', t0 = Date.now(), rec = { step: cur && cur.name, host: hostOf(u), path: (() => { try { return new URL(u).pathname } catch (e) { return '' } })(), via: 'proxy', t0 };
  try { rec.waitMs = await omSlot(omW(u));
    /* Netzfehler (TypeError «fetch failed», Abbruch nach 60 s) auf geteilten Runner-Adressen: bis 3 Versuche mit Pause; 429 einmal nach Retry-After.
       Jeder Versuch mit Frist (auch der nach 429). Pausen zählen als Warten (Testaufbau). */
    const get1 = async () => { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 60000); try { const x = await fetch(u, { signal: ac.signal, headers: { 'user-agent': 'balloon-manager-echtlauf' } }); const b = Buffer.from(await x.arrayBuffer()); return { x, b } } finally { clearTimeout(tm) } };
    let got = null, lastErr = null;
    for (let i = 0; i < 3 && !got; i++) { try { got = await get1() } catch (e) { lastErr = e; rec.retry = (rec.retry || 0) + (i < 2 ? 1 : 0); if (i < 2) { const pz = 5000 * (i + 1); rec.waitMs += pz; await new Promise(r => setTimeout(r, pz)) } } }
    if (!got) throw lastErr;
    if (got.x.status === 429) { rec.r429 = 1; rec.retry = (rec.retry || 0) + 1; const ra = Math.min(60, +got.x.headers.get('retry-after') || 15) * 1000; rec.waitMs += ra; await new Promise(r => setTimeout(r, ra)); got = await get1() }
    const x = got.x, b = got.b;
    Object.assign(rec, { status: x.status, bytes: b.length, raw: b.length, gz: zlib.gzipSync(b).length, enc: x.headers.get('content-encoding') || '', ms: Date.now() - t0, t1: Date.now() }); NET.push(rec); return r.fulfill({ status: x.status, body: b, headers: { 'content-type': x.headers.get('content-type') || 'application/json' } }) }
  catch (e) { Object.assign(rec, { status: 0, err: String(e.name || e.message).slice(0, 60), ms: Date.now() - t0, t1: Date.now() }); NET.push(rec); return r.fulfill({ status: 502, body: '{}' }) } });
const p = await ctx.newPage();
p.on('console', m => { if (m.type() === 'error' && cur) cur.console.push(m.text().replace(/https?:\/\/[^\s]+/g, u => hostOf(u)).slice(0, 160)) });
p.on('pageerror', e => { if (cur) cur.jsErr.push(String(e.message).slice(0, 160)) });
const QT = new WeakMap(); p.on('request', q => QT.set(q, Date.now()));
p.on('requestfinished', async q => { const h = hostOf(q.url()); const qt0 = QT.get(q) || Date.now(), qt1 = Date.now(); if (own(h) && !/\/api\//.test(q.url())) return; if (/\/api\/get\?/.test(q.url())) return; let s = 0, st = 0, raw = 0; try { const rs = await q.response(); st = rs ? rs.status() : 0; s = (await q.sizes()).responseBodySize; try { raw = rs ? (await rs.body()).length : 0 } catch (e) { raw = s } } catch (e) {} NET.push({ step: cur && cur.name, host: h, path: own(h) ? new URL(q.url()).pathname : '', status: st, bytes: s, raw, gz: s, via: 'browser', t0: qt0, t1: qt1, ms: qt1 - qt0 }) });
p.on('requestfailed', q => { const h = hostOf(q.url()); NET.push({ step: cur && cur.name, host: h, status: 0, err: (q.failure() || {}).errorText || 'failed', via: 'browser' }) });
const begin = name => { cur = { name, t0: Date.now(), console: [], jsErr: [], checks: [], warn: [] }; STEPS.push(cur); console.log('== ' + name); p.evaluate(() => { window.__lt = 0; window.__lts = 0; if (window.BW && window.BW.ST) { window.BW.ST.omWaitN = 0 } }).catch(() => {}) };
const chk = (c, t) => { cur.checks.push({ ok: !!c, t }); console.log((c ? 'ok  ' : 'ROT ') + t) };
const warn = t => { cur.warn.push(t); console.log('GELB ' + t) };
const textOf = sel => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : '' }, sel);
const noJunk = async (sel, label) => { const t = await textOf(sel); chk(t.length > 20 && !/\bNaN\b|\bundefined\b|Infinity/.test(t), label + ': Text ohne NaN/undefined (' + t.length + ' Zeichen)');
  const kmh = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*km\/h/g)].map(m => +m[1].replace(',', '.')); if (kmh.length) chk(kmh.every(v => v >= 0 && v <= 200), label + ': Wind ' + Math.min(...kmh) + '–' + Math.max(...kmh) + ' km/h im Bereich 0–200') };
const end = async shot => { cur.ms = Date.now() - cur.t0; if (shot) { try { await p.screenshot({ path: OUT + shot + '.png' }) } catch (e) {} } cur.lt = await p.evaluate(() => window.__lt || 0).catch(() => 0);
  const n = NET.filter(x => x.step === cur.name), bad = n.filter(x => !own(x.host) && (x.status === 0 || x.status >= 400) && !(x.via === 'browser' && /ERR_FAILED/.test(x.err || '') && NET.some(y => y.host === x.host && y.via === 'proxy' && y.status > 0 && y.status < 400)));
  /* direkter Abruf vom Browser gesperrt (CORS), über den Zwischenserver erfolgreich: so vorgesehen, nur Hinweis */
  for (const h of new Set(n.filter(x => x.via === 'browser' && /ERR_FAILED/.test(x.err || '') && !bad.includes(x)).map(x => x.host))) console.log('   Hinweis: ' + h + ' direkt gesperrt (CORS), über den Zwischenserver geladen');
  const byHost = {}; for (const x of bad) { const k = x.host + ' ' + (x.status || x.err); byHost[k] = (byHost[k] || 0) + 1 } for (const k in byHost) warn('Quelle: ' + k + ' ×' + byHost[k]);
  for (const e of cur.jsErr) chk(false, 'Skriptfehler: ' + e);
  cur.calls = n.length; cur.bytes = n.reduce((a, x) => a + (x.bytes || 0), 0);
  { const D = {}; for (const x of n) { const k = kindOf(x), o = D[k] = D[k] || { n: 0, raw: 0, gz: 0 }; o.n++; o.raw += x.raw || x.bytes || 0; o.gz += x.gz || x.bytes || 0 } cur.data = D;
    console.log('   Datenmenge: ' + Object.entries(D).map(([k, o]) => k + ' ' + o.n + ' Abrufe, ' + (o.raw / 1048576).toFixed(1) + ' MB entpackt / ' + (o.gz / 1048576).toFixed(1) + ' MB komprimiert').join(' · ')) }
  /* E-A: Zeit aufteilen – Netz (Zeit mit mindestens einem offenen Abruf), davon Warten auf das Budget im Testaufbau, Rechnen (Long Tasks), Rest = Leerlauf/Warten in der App */
  { const iv = n.filter(x => x.t0 && x.t1).map(x => [x.t0 + (x.waitMs || 0), x.t1]).sort((a, b) => a[0] - b[0]); let wall = 0, e = 0; for (const [a, b] of iv) { const s0 = Math.max(a, e); if (b > s0) { wall += b - s0; e = b } }
    const wv = n.filter(x => x.waitMs).map(x => [x.t0, x.t0 + x.waitMs]).sort((a, b) => a[0] - b[0]); let wwall = 0, we = 0; for (const [a, b] of wv) { const s0 = Math.max(a, we); if (b > s0) { wwall += b - s0; we = b } }
    const lts = await p.evaluate(() => window.__lts || 0).catch(() => 0), app = await p.evaluate(() => (window.BW && window.BW.ST && window.BW.ST.omWaitN) || 0).catch(() => 0);
    const H = {}; for (const x of n) { if (own(x.host) && x.via !== 'proxy') continue; const k = x.host + (x.via === 'proxy' ? ' (über /api/get)' : ''), o = H[k] = H[k] || { n: 0, ms: 0, s429: 0, err: 0, retry: 0, waitMs: 0 }; o.n++; o.ms += x.ms || 0; o.waitMs += x.waitMs || 0; if (x.r429 || x.status === 429) o.s429++; if (!x.status || x.status >= 400) o.err++; if (x.retry) o.retry++ }
    cur.split = { netWallMs: wall, budgetWaitMs: wwall, cpuMs: Math.round(lts), idleMs: Math.max(0, (Date.now() - cur.t0) - wall - wwall - lts), appBudgetPauses: app, hosts: H };
    console.log('   Zeit: Netz ' + (wall / 1000).toFixed(1) + ' s · Warten Budget (Testaufbau) ' + (wwall / 1000).toFixed(1) + ' s · Rechnen ' + (lts / 1000).toFixed(1) + ' s · Rest ' + (cur.split.idleMs / 1000).toFixed(1) + ' s' + (app ? ' · App-Budgetpausen ' + app : ''));
    for (const k in H) if (!/tile/.test(k)) console.log('     ' + k + ': ' + H[k].n + ' Abrufe, ' + (H[k].ms / 1000).toFixed(1) + ' s' + (H[k].waitMs ? ', davon Warten ' + (H[k].waitMs / 1000).toFixed(1) + ' s' : '') + (H[k].s429 ? ', 429 ×' + H[k].s429 : '') + (H[k].retry ? ', Wiederholungen ' + H[k].retry : '') + (H[k].err ? ', Fehler ' + H[k].err : '')) }
  cur.state = cur.checks.some(c => !c.ok) ? 'ROT' : cur.warn.length || cur.console.length ? 'GELB' : 'GRÜN';
  console.log('   ' + cur.state + ' · ' + (cur.ms / 1000).toFixed(1) + ' s · ' + cur.calls + ' Abrufe · ' + Math.round(cur.bytes / 1024) + ' KB · längste Blockade ' + Math.round(cur.lt) + ' ms') };
const tab = async t => { await p.evaluate(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(800) };
const LIM = 600000, HARD = 900000;
/* Wartezeit auf das nachgebildete Minutenbudget (Testaufbau, nicht die App) im laufenden Schritt, als Wandzeit (überlappende Abrufe einmal gezählt) */
const budgetWait = () => { const wv = NET.filter(x => x.step === cur.name && x.waitMs).map(x => [x.t0, x.t0 + x.waitMs]).sort((a, b) => a[0] - b[0]); let w = 0, e = 0; for (const [a, b] of wv) { const s0 = Math.max(a, e); if (b > s0) { w += b - s0; e = b } } return w };
const waitRun = async (btn, ms, own) => { const t0 = Date.now(); await p.waitForTimeout(1500); while (Date.now() - t0 < ms && !(own && Date.now() - t0 - budgetWait() >= own)) { const busy = await p.evaluate(s => { const b = document.querySelector(s); return !b || b.disabled || /Rechne|…/.test(b.textContent) }, btn); if (!busy) break; await p.waitForTimeout(1000) } return Date.now() - t0 };
try {
  /* 1 Start: Anmeldung (Testkonto), Startplatz (öffentlicher Ort) über den CSV-Import im Profil */
  begin('Start'); const t0 = Date.now(); await p.goto(H + '/__login?u=thomas'); await p.waitForLoadState('domcontentloaded');
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1500);
  await p.setInputFiles('#ps-imp', { name: 'platz.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m\n' + SITE.n + ';' + SITE.lat + ';' + SITE.lon + ';' + SITE.elev + '\n') }); await p.waitForTimeout(1500);
  chk(await p.evaluate(n => JSON.stringify(JSON.parse(localStorage.getItem('bw2set') || '{}').sites || []).includes(n), SITE.n), 'Startplatz angelegt (öffentlicher Ort)');
  await end();
  /* 2 Region: Fenster und Trajektorien */
  begin('Region'); const tr0 = Date.now(); await p.goto(H + '/#region');
  let ready = 0; for (let i = 0; i < 90; i++) { if (await p.evaluate(() => !!(window.BW && window.BW.ST && window.BW.ST.surf && window.BW.ST.surf.length))) { ready = Date.now() - tr0; break } await p.waitForTimeout(1000) }
  cur.readyMs = ready; if (ready) chk(true, 'Region: Daten geladen, bedienbar nach ' + (ready / 1000).toFixed(1) + ' s');
  else if (NET.some(x => x.step === 'Region' && !own(x.host) && (!x.status || x.status >= 400))) warn('Region: keine Wetterdaten – Quelle ausgefallen'); else chk(false, 'Region: keine Wetterdaten, obwohl die Quellen antworten');
  /* Windfelder der Modelle laden nach den Stationsdaten (mehrere Abrufe): bis 120 s warten, statt nach 4 s zu urteilen */
  { const tf = Date.now(); while (Date.now() - tf < 120000 && !(await p.evaluate(() => { const c = window.BW.trajCtx && window.BW.trajCtx(); return !!(c && c.avail.length) }).catch(() => false))) await p.waitForTimeout(1000); cur.fieldMs = Date.now() - tf; console.log('   Windfelder nach ' + (cur.fieldMs / 1000).toFixed(1) + ' s') }
  await p.waitForTimeout(1500);
  if (ready) {
    const d = await p.evaluate(() => { const W = window.BW, S = W.ST.surf[0], h = S.h || {}, t = S.t || [], ws = h.wind_speed_10m || [], wg = h.wind_gusts_10m || [];
      const asc = t.every((x, i) => !i || x > t[i - 1]), num = a => a.filter(v => v != null), bad = a => a.some(v => v != null && !isFinite(v));
      const c = W.trajCtx && W.trajCtx(), out = { n: t.length, asc, wsMin: Math.min(...num(ws)), wsMax: Math.max(...num(ws)), wgMax: Math.max(...num(wg).concat([0])), nan: bad(ws) || bad(wg) || bad(h.temperature_2m || []), elev: S.elev, models: [], fieldErr: [] };
      for (const g in W.ST.fields || {}) { const fd = W.ST.fields[g]; for (const k in (fd && fd.m) || {}) if (fd.m[k] && fd.m[k].err) out.fieldErr.push(k) }
      if (c && c.avail.length) { out.models = c.avail.map(m => m.n); const m = c.avail[0], wind = (a, b, z, tt) => window.B.windF(m.F, a, b, z, tt), path = window.B.traj(wind, c.S.lat, c.S.lon, c.S.elev + 510, c.t0, 60, 5);
        const km = (a, b) => { const R = 6371, d = x => x * Math.PI / 180, dl = d(b.lat - a.lat), dn = d(b.lon - a.lon), q = Math.sin(dl / 2) ** 2 + Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(q)) };
        out.trStart = km(path[0], { lat: c.S.lat, lon: c.S.lon }); out.trMaxKmh = Math.max(...path.slice(1).map((p2, i) => km(path[i], p2) / ((p2.min - path[i].min) / 60))); out.trAsc = path.every((x, i) => !i || x.min > path[i - 1].min); out.trN = path.length; out.trNaN = path.some(x => !isFinite(x.lat) || !isFinite(x.lon)) }
      out.run = /Lauf \d\d\.\d\d\. \d\dZ/.test((document.querySelector('#r-lay') || {}).innerText || ''); out.stn = (W.ST.stn && (W.ST.stn.length || Object.keys(W.ST.stn).length)) || 0;
      return out });
    chk(d.n >= 24 && d.asc, 'Region: ' + d.n + ' Stunden, Zeiten aufsteigend');
    chk(!d.nan && d.wsMin >= 0 && d.wsMax <= 200 && d.wgMax <= 250, 'Region: Wind ' + Math.round(d.wsMin) + '–' + Math.round(d.wsMax) + ' km/h, Böen bis ' + Math.round(d.wgMax) + ' km/h, keine NaN');
    chk(d.elev > 0 && d.elev < 5000, 'Region: Höhe Startplatz ' + Math.round(d.elev) + ' m');
    if (d.models.length) { chk(d.trStart < 0.05 && d.trAsc && !d.trNaN && d.trN > 5, 'Trajektorie beginnt am Startplatz (' + Math.round(d.trStart * 1000) + ' m), ' + d.trN + ' Punkte, Zeiten aufsteigend');
      chk(d.trMaxKmh <= 250, 'Trajektorie: Tempo höchstens ' + Math.round(d.trMaxKmh) + ' km/h'); console.log('   Modelle: ' + d.models.join(', ')) }
    else if (await p.evaluate(() => /Punktwind/.test((document.querySelector('#r-lay .lymodel') || {}).textContent || ''))) warn('Trajektorien: Modellfelder nach ' + (cur.fieldMs / 1000).toFixed(0) + ' s noch nicht da – Schichten-Baustein rechnet mit dem Punktwind am Startplatz (kein Widerspruch)');
    else warn('Trajektorien: kein Modellfeld im gewählten Fenster');
    for (const k of d.fieldErr) warn('Modellquelle antwortet nicht: ' + k);
    if (!d.run && d.models.length) warn('Laufzeit des Modells im Schichten-Baustein nicht gefunden (Statusdatei nicht abrufbar?)'); /* ohne Modellfeld zeigt der Baustein «Punktwind am Startplatz», keine Laufzeit (E-D) */
    if (d.stn) chk(true, 'Messstationen geladen (' + d.stn + ')'); else warn('Messstationen nicht geladen');
    /* Schichten-Baustein: Ballon auf drei Höhen ziehen. Seit 15.12. (Register «Höhenwind», ganze Fahrt) rechnet die gewählte Höhe die ganze Fahrt ab dem
       echten Start, gedrosselt (setZ wirkt erst nach ~150 ms) – darum je Höhe warten. Eine Wahrheit: Distanz im Text = Ende der gezeichneten Bahn. */
    if (await p.$('#r-lay svg')) { const L = [];
      for (const off of [250, 1000, 2000]) { await p.evaluate(off => { const c = window.BWLAY.state('region').c; window.BWLAY.setZ('region', c.elev + 10 + off) }, off); await p.waitForTimeout(700);
        L.push(await p.evaluate(off => { const st = window.BWLAY.state('region'), c = st.c, F = c.full || c, e = st.path[st.path.length - 1], w = c.wind(c.lat, c.lon, st.z, c.t0), wt = st.root.querySelector('[data-ly="w"]').textContent, dt = st.root.querySelector('[data-ly="d"]').textContent;
          const mine = (dt.match(/(?:→|:)\s*([\d.]+)\s*km/) || [])[1];
          return { off, z: st.z, end: [e.lat, e.lon], kmh: Math.round(Math.hypot(w[0], w[1]) * 3.6), wt, mine, path: window.B.dist(F.lat, F.lon, e.lat, e.lon).toFixed(1), top: Math.max(...st.path.map(q => q.alt || 0)), start: window.B.dist(c.lat, c.lon, st.path[0].lat, st.path[0].lon) } }, off)) }
      chk(L.every(x => x.mine && x.mine === x.path && Math.abs(x.top - x.z) < 1), 'Schichten: Distanz im Text = Ende der Bahn, Bahn erreicht die gewählte Höhe (' + L.map(x => '+' + x.off + ' m ' + x.mine + '/' + x.path + ' km').join(', ') + ')');
      chk(L.every(x => x.start < 0.01 && x.kmh >= 0 && x.kmh <= 200 && new RegExp('\\b' + x.kmh + '\\s*km/h').test(x.wt)), 'Schichten: Linie beginnt am Startplatz, Wind passt zur Höhe (' + L.map(x => Math.round(x.z) + ' m ' + x.kmh + ' km/h').join(', ') + ')');
      chk(new Set(L.map(x => x.end.join())).size === 3, 'Schichten: Fahrtlinie wechselt mit der Höhe');
      try { await (await p.$('#r-trajcard')).screenshot({ path: OUT + 'region-schichten.png' }) } catch (e) {} }
    else warn('Schichten-Baustein nicht sichtbar (keine Modelldaten)');
    await noJunk('#t-region', 'Region') }
  await end('region');
  /* 3 Wetterkarte: Modellwechsel */
  begin('Wetterkarte'); await tab('wetter'); await p.waitForTimeout(6000);
  const opts = await p.$$eval('#x-model option', o => o.map(x => x.value)).catch(() => []); chk(opts.length >= 1, 'Wetterkarte: ' + opts.length + ' Modelle wählbar');
  if (opts.length > 1) { await p.selectOption('#x-model', opts[1]).catch(() => {}); await p.waitForTimeout(6000) }
  await noJunk('#t-wetter', 'Wetterkarte'); await end('wetter');
  /* 4–6 Alpen, Weit, Eco: je eine Rechnung */
  for (const [t, btn, det, name] of [['alpen', '#a-run', '#a-detail', 'Alpen'], ['weit', '#w-run', '#w-detail', 'Weit'], ['eco', '#e-run', '#e-detail', 'Eco']]) {
    begin(name); await tab(t); await p.evaluate(b => { const x = document.querySelector(b); if (x) { const w = x.closest('[data-wz]'); x.click() } }, btn);
    /* Grenze LIM gilt für die Zeit der App ohne das Warten auf das nachgebildete Budget (Produktion ruft mit Schlüssel ab, ohne dieses Warten).
       Fertig → ok; nicht fertig und App-Zeit ≥ LIM → ROT; nicht fertig nur wegen Budget im Testaufbau (Wandzeit HARD erreicht) → GELB. */
    const ms = await waitRun(btn, HARD, LIM), wt = budgetWait(), own = ms - wt, done = await p.evaluate(s => { const b = document.querySelector(s); return !!b && !b.disabled && !/Rechne|…/.test(b.textContent) }, btn); cur.runMs = ms; cur.runOwnMs = own;
    if (done) chk(own < LIM, name + ': Rechnung fertig nach ' + (ms / 1000).toFixed(1) + ' s (davon Warten Budget Testaufbau ' + (wt / 1000).toFixed(0) + ' s)');
    else if (own >= LIM) chk(false, name + ': Rechnung nicht fertig innerhalb ' + LIM / 1000 + ' s App-Zeit (' + (ms / 1000).toFixed(0) + ' s gesamt, Warten Budget ' + (wt / 1000).toFixed(0) + ' s)');
    else warn(name + ': nach ' + HARD / 1000 + ' s nicht fertig, davon ' + (wt / 1000).toFixed(0) + ' s Warten auf das Budget im Testaufbau (freies Open-Meteo ohne Schlüssel) – App-Zeit ' + (own / 1000).toFixed(0) + ' s, nicht beurteilbar');
    const txt = await textOf('#t-' + t); if (/Keine Startzeit|keine Fahrt|Fehler/i.test(txt)) warn(name + ': Hinweis im Ergebnis – ' + (txt.match(/[^\n]*(Keine Startzeit|keine Fahrt|Fehler)[^\n]*/i) || [''])[0].slice(0, 100));
    await noJunk('#t-' + t, name); await end(t) }
  /* 7 Nachrechnen (eingebaute Spuren) */
  begin('Nachrechnen'); await tab('nach'); await p.evaluate(() => { const b = document.querySelector('[data-nrun]'); if (b) b.click() }); const nm = await waitRun('[data-nrun]', 180000);
  chk(nm < 180000, 'Nachrechnen fertig nach ' + (nm / 1000).toFixed(1) + ' s'); await noJunk('#t-nach', 'Nachrechnen'); await end('nach');
  /* 8 Tragkraft */
  begin('Tragkraft'); await tab('lift'); await p.waitForTimeout(1500); await noJunk('#t-lift', 'Tragkraft');
  chk(await p.evaluate(() => { const r = window.BW.liftFor().R; return isFinite(r.total) && isFinite(r.surplus) && r.total > 100 }), 'Tragkraft: Startgewicht und Überschuss gerechnet'); await end('lift');
  /* 9 Gas: nur öffnen (Entscheid David: Gasballon bleibt wie auf main) */
  begin('Gas'); await tab('gas'); await p.waitForTimeout(1500); await noJunk('#t-gas', 'Gas'); await end('gas');
  /* 10 Welt (E4): Gelände am Startplatz ausserhalb Europas über /api/get (Denver, öffentlicher Ort), Hülle für die Startphase */
  begin('Welt'); { const wr = await p.evaluate(async () => { try { await window.BWF.ensureDemLocal(39.7475, -104.9500); const B = window.B, g = B.DEM.grids.find(x => /^L/.test(x.id)), e = B.elev(39.7475, -104.95, false), t = B.terrMax(39.7475, -104.95);
      return { ok: !!g, n: g && g.z.length, bad: g ? g.z.filter(v => !isFinite(v)).length : -1, e, t, hi: g ? Math.max(...g.z) : null } } catch (e) { return { err: String(e && e.message || e) } } });
    if (wr.err) warn('Welt: Gelände Denver nicht geladen – ' + wr.err.slice(0, 100));
    else { chk(wr.ok && wr.bad === 0, 'Welt: Geländeraster Denver ' + wr.n + ' Punkte, alle Werte gültig'); chk(wr.e > 1450 && wr.e < 1850 && wr.t >= wr.e, 'Welt: Denver Gelände ' + Math.round(wr.e) + ' m, Hülle ' + Math.round(wr.t) + ' m, höchster Rasterpunkt ' + wr.hi + ' m') } }
  /* E5: Gebirgsüberquerung Tatra mit echtem Datensatz, Start Nowy Targ (öffentlicher Ort) – nur Gelände, Wind, Luftraum */
  { const gr = await p.evaluate(async () => { const W = window.BW, P = W.SET.A, keep = { geb: P.geb, cust: P.cust, sites: P.sites };
      try { const r = await fetch('gebirge/tatra.json'); if (!r.ok) return { none: true }; P.geb = 'tatra'; P.cust = { n: 'Nowy Targ', lat: 49.477, lon: 20.032 }; const A = window.BWA || null;
        const btn = document.querySelector('#a-run'); if (btn) btn.click(); for (let i = 0; i < 300; i++) { await new Promise(z => setTimeout(z, 1000)); const b = document.querySelector('#a-run'); if (b && !b.disabled && !/Rechne/.test(b.textContent)) break }
        const h = (document.querySelector('#t-alpen') || {}).innerText || ''; return { rules: /keine Fachregeln hinterlegt/.test(h), err: (h.match(/Für dieses Gebirge[^\n]*|Geländedaten fehlen[^\n]*/) || [''])[0].slice(0, 120), hero: (h.match(/(Bestes Fenster|Kein Fenster)[^\n]*/) || [''])[0].slice(0, 160) } }
      catch (e) { return { jsErr: String(e && e.message || e) } } finally { Object.assign(P, keep) } });
    if (gr.none) warn('Gebirge: gebirge/tatra.json fehlt – Workflow «Welt-Daten» (Zeile gebirge:) noch nicht gelaufen');
    else if (gr.jsErr) chk(false, 'Gebirge Tatra: ' + gr.jsErr);
    else { chk(gr.rules, 'Gebirge Tatra: Hinweis «keine Fachregeln» sichtbar'); chk(!!gr.hero || !!gr.err, 'Gebirge Tatra gerechnet: ' + (gr.hero || gr.err)) } }
  /* E4: Luftraum je Land – Länderdaten vorhanden? Denver liegt in einem Land mit Daten oder bekommt den Hinweis */
  { const ar = await p.evaluate(async () => { const F = window.BWF; F.airWorldLoad(); for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 200)) } const ix = await fetch('luftraum/index.json').then(r => r.ok ? r.json() : null).catch(() => null), L = await fetch('luftraum/laender.json').then(r => r.ok ? r.json() : null).catch(() => null);
      if (!ix || !L) return { none: true }; const LB = L.c.map(c => Object.assign({}, c, { bb: (() => { let a = 90, b = -90, x = 180, y = -180; for (const R of c.p) for (const q of R) { a = Math.min(a, q[1]); b = Math.max(b, q[1]); x = Math.min(x, q[0]); y = Math.max(y, q[0]) } return [a, b, x, y] })() })), c = F.ccAt(LB, 39.7475, -104.95),
        g = F.airGaps([{ lat: 39.7475, lon: -104.95 }], LB, new Set(Object.keys(ix.laender || {})));
      return { n: Object.keys(ix.laender || {}).length, cc: c && c.cc, has: !!(c && ix.laender[c.cc]), keys: Object.keys(ix.laender || {}), unknown: !!(g && g.unknown), miss: g && g.miss } });
    if (ar.none) warn('Welt: luftraum/index.json oder laender.json fehlt – Workflow «Welt-Daten» noch nicht gelaufen'); else {
      /* Umfang der Länderdaten bestimmt David über .github/welt-daten.txt (Stand 13.12.: Europa). Der Index muss genau diese Liste abdecken;
         Länder der Liste ohne Daten bei openAIP (z.B. Kleinstaaten) sind nur ein Hinweis. Ausserhalb (Denver): App meldet «Land nicht sicher bestimmbar» bzw. «keine Luftraumdaten». */
      const lst = ((fs.readFileSync(R + '.github/welt-daten.txt', 'utf8').match(/^luftraum:(.*)$/m) || [])[1] || '').trim().split(/\s+/).filter(Boolean), miss = lst.filter(c => !ar.keys.includes(c)), extra = ar.keys.filter(c => !lst.includes(c));
      chk(ar.n >= 1 && !extra.length && miss.length <= lst.length / 4, 'Welt: Luftraum für ' + ar.n + ' von ' + lst.length + ' Ländern der Liste' + (extra.length ? ', nicht in der Liste: ' + extra.join(' ') : ''));
      if (miss.length) warn('Welt: Länder der Liste ohne Luftraumdaten: ' + miss.join(' '));
      chk(ar.cc ? (ar.has || (ar.miss || []).length > 0) : ar.unknown, 'Welt: Denver liegt in ' + (ar.cc || 'keinem Land der Länderdaten') + (ar.has ? ' (Luftraumdaten vorhanden)' : ar.cc ? ' (keine Luftraumdaten – App nennt das Land)' : ' – App meldet «Land nicht sicher bestimmbar»')) } }
  /* E4: Region-Modell ausserhalb Europas (ICON global, Denver) liefert Höhenwinde */
  { const mr = await p.evaluate(async () => { try { const F = await window.BW.fetchField([39.70, 39.80], [-105.00, -104.90], 'icon_global', window.B.PL_REG, false, undefined, 'Welt'); return { ok: isFinite(F.tv0) && isFinite(F.tv1), h: Math.round((F.tv1 - F.tv0) / 36e5) } } catch (e) { return { err: String(e && e.message || e) } } });
    if (mr.err) warn('Welt: ICON global Denver – ' + mr.err.slice(0, 100)); else chk(mr.ok && mr.h >= 24, 'Welt: ICON global liefert Höhenwinde in Denver (' + mr.h + ' h)') }
  await end();
} catch (e) { if (cur) { cur.jsErr.push('Testlauf abgebrochen: ' + String(e.message).slice(0, 160)); await end() } }
await br.close(); srv.kill();
/* Bericht */
const hosts = {}; for (const x of NET) { if (own(x.host)) continue; const h = hosts[x.host] = hosts[x.host] || { calls: 0, bad: 0, bytes: 0, status: {} }; h.calls++; h.bytes += x.bytes || 0; if (!x.status || x.status >= 400) h.bad++; const k = x.status || x.err || 0; h.status[k] = (h.status[k] || 0) + 1 }
const J = { when: new Date().toISOString(), commit: process.env.GITHUB_SHA || null, site: { lat: SITE.lat, lon: SITE.lon }, steps: STEPS.map(s => ({ name: s.name, state: s.state, ms: s.ms, readyMs: s.readyMs, calls: s.calls, bytes: s.bytes, longTaskMs: Math.round(s.lt || 0), split: s.split, checks: s.checks, warn: s.warn, console: s.console.slice(0, 20), jsErr: s.jsErr })), hosts,
  total: { calls: NET.length, bytes: NET.reduce((a, x) => a + (x.bytes || 0), 0) } };
fs.writeFileSync(R + 'echtlauf.json', JSON.stringify(J, null, 1));
const red = STEPS.filter(s => s.state === 'ROT'), yel = STEPS.filter(s => s.state === 'GELB'), ico = { 'GRÜN': '🟢', 'GELB': '🟡', 'ROT': '🔴' };
console.log('\nSchritt        Ampel  Dauer    Abrufe  KB      Blockade'); for (const s of STEPS) console.log(s.name.padEnd(15) + String(s.state).padEnd(7) + ((s.ms / 1000).toFixed(1) + ' s').padEnd(9) + String(s.calls).padEnd(8) + String(Math.round(s.bytes / 1024)).padEnd(8) + Math.round(s.lt || 0) + ' ms');
console.log('\nHosts: ' + Object.entries(hosts).map(([h, x]) => h + ' ' + x.calls + (x.bad ? ' (' + x.bad + ' fehlgeschlagen)' : '')).join(' · '));
if (process.env.GITHUB_STEP_SUMMARY) { const md = ['## Echtlauf – ' + (red.length ? red.length + ' ROT' : yel.length ? 'GELB (Quellen)' : 'alles GRÜN'), '', '| Schritt | Ampel | Dauer | Abrufe | Daten | längste Blockade |', '|---|---|---|---|---|---|']
  .concat(STEPS.map(s => '| ' + s.name + ' | ' + ico[s.state] + ' ' + s.state + ' | ' + (s.ms / 1000).toFixed(1) + ' s | ' + s.calls + ' | ' + Math.round(s.bytes / 1024) + ' KB | ' + Math.round(s.lt || 0) + ' ms |'), ['', '### Quellen', '| Host | Abrufe | fehlgeschlagen | Status |', '|---|---|---|---|'],
    Object.entries(hosts).map(([h, x]) => '| ' + h + ' | ' + x.calls + ' | ' + x.bad + ' | ' + Object.entries(x.status).map(([k, v]) => k + '×' + v).join(', ') + ' |'),
    ['', '### Datenmenge je Reiter (MB entpackt / komprimiert; Zwischenserver: gzip geschätzt)', '| Schritt | Open-Meteo | Kacheln | eigene API | andere |', '|---|---|---|---|---|'],
    STEPS.map(s => '| ' + s.name + ' | ' + ['Open-Meteo', 'Kacheln', 'eigene API', 'andere'].map(k => { const o = (s.data || {})[k]; return o ? o.n + '× ' + (o.raw / 1048576).toFixed(1) + ' / ' + (o.gz / 1048576).toFixed(1) : '–' }).join(' | ') + ' |'));
  for (const s of STEPS) { const L = s.checks.filter(c => !c.ok).map(c => '🔴 ' + c.t).concat(s.warn.map(w => '🟡 ' + w), s.console.slice(0, 5).map(c => '🟡 Konsole: ' + c)); if (L.length) md.push('', '**' + s.name + '**', ...L.map(x => '- ' + x.replace(/\|/g, '/'))) }
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n') }
console.log(red.length ? red.length + ' Schritte ROT' : 'Echtlauf ohne ROT (' + yel.length + ' GELB)'); process.exit(red.length ? 1 : 0);
