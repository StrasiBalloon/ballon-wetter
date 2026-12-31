/* Laufzeit der Alpenüberquerung messen (Node, ohne Netz, Wetter aus test/mock.js).
   Konfiguration wie bei David am 16.12.2026: 9 Startplätze, 7 Tage, Landung in Norditalien, max. 5 h, max. 6000 m, Modell Standard.
   Aufruf: node tools/perf_alpen.js [--wx nord|wechsel] [--days n] [--worker [n]] [--grob] [--dump datei.json]
   --dump schreibt die vollständige Ergebnisliste (für den Vorher/Nachher-Vergleich in test/t_perfgleich.mjs).
   Ausgabe: Laufzeit, längste Blockade des Hauptthreads (Event-Loop-Verzögerung) und Zähler. */
const path = require('path'), fs = require('fs'), mock = require(path.join(__dirname, '..', 'test', 'mock.js'));
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null };
const WX = {
  /* Nordwind in der Höhe (wie test/t_page.js): viele Fahrten kommen über die Alpen */
  nord: (la, lo, z, k) => ({ sp: z < 1200 ? 9 : z < 3000 ? 35 : 65, dir: ((z < 1200 ? 300 : z < 3000 ? 352 : 20) + 12 * Math.sin((k || 0) / 5) + (lo - 8) * 6 + 360) % 360 }),
  /* Lage wechselt von Tag zu Tag (West, Südwest, Nord, Föhn): die meisten Starts bleiben rot – wie Davids Rechnung */
  wechsel: (la, lo, z, k) => { const d = Math.floor((k || 0) / 24) % 4, base = [270, 220, 350, 180][d]; return { sp: z < 1200 ? 8 : z < 3000 ? 25 + 5 * d : 45 + 8 * d, dir: (base + 15 * Math.sin((k || 0) / 7) + (la - 46) * 10 + 360) % 360 } }
};
const wxName = arg('--wx') || 'wechsel', wx = WX[wxName];
/* feste Uhrzeit: damit sind Starts und Ergebnisse reproduzierbar (auch über Tage hinweg) */
const NOW = Date.UTC(2026, 11, 16, 6, 30), _now = Date.now, T0real = _now();
Date.now = () => NOW + (_now() - T0real) * 0;
let m = null;
globalThis.__fetchText = async url => {
  if (!/open-meteo\.com/.test(url)) throw new Error('im Test nicht verfügbar');
  if (!m) m = mock.make(wx, { elev: (x, y) => globalThis.B.elev(x, y, false) || 500 }); const j = m(url);
  const sh = o => { if (o && o.hourly) { const d = Math.floor((NOW - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.time.map(s => s + 'T07:52'); o.daily.sunset = o.daily.time.map(s => s + 'T16:43') } } };
  (Array.isArray(j) ? j : [j]).forEach(sh); return JSON.stringify(j)
};
/* Wie im Browser auf der eigenen Seite: feines Alpen-Windfeld (alps.js FINEA). headless.js geht über die Connector-Attrappe (window.claude.use),
   dort rechnet alps.js sonst mit dem groben Artefakt-Raster. Nur die Abfrage in Zeile 10 von alps.js sieht hier kein «use». (--grob: grobes Raster) */
if (!process.argv.includes('--grob')) { let cv; Object.defineProperty(globalThis, 'claude', { configurable: true, get: () => cv, set: v => { const u = v && v.use; cv = v && Object.assign({}, v); if (cv) Object.defineProperty(cv, 'use', { get: () => /alps\.js:10\b/.test(new Error().stack) ? undefined : u }) } }) }
/* --worker [n]: Rechen-Helfer (alpw.js) über worker_threads wie Web Worker im Browser, n Helfer (Standard: Kerne − 1) */
const WKN = process.argv.includes('--worker') ? (+arg('--worker') || Math.max(1, require('os').cpus().length - 1)) : 0;
if (WKN) require('./nodeworker.js').install();
const { boot } = require('./headless.js');
const r6 = x => typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x;
/* Ergebnis einer Fahrt so, wie es der Pilot sieht (Ampel, Klassen, Landepunkt, Strecke, Warnungen, Weg) */
function summary(r) {
  return { i: r.i, site: r.site && r.site.id, t0: r.t0, ok: !!r.ok, lv: r.lv, nb: !!r.nb, why: r.why || null, notes: r.notes || [], warns: r.warns || [],
    end: r.end ? [r6(r.end.lat), r6(r.end.lon), r.end.t] : null, dflown: r6(r.dflown), dur: r.dur, maxAlt: r6(r.maxAlt), needMax: r6(r.needMax), topMax: r6(r.topMax), twMax: r6(r.twMax),
    alt: r.alt ? { ceil: r.alt.ceil, end: r.alt.end && [r6(r.alt.end.lat), r6(r.alt.end.lon), r.alt.end.t], dflown: r6(r.alt.dflown), n: r.alt.path && r.alt.path.length } : null, tight: r.tight,
    path: (r.path || []).map(p => [r6(p.lat), r6(p.lon), r6(p.alt), p.t, p.desc ? 1 : 0]) }
}
(async () => {
  const H = await boot({ wait: 2500 }), { W, A } = H, P = W.SET.A, St = A.A;
  if (WKN) W.awN = WKN;
  Object.assign(P, { sites: ['lausanne', 'fribourg', 'thun', 'hasle', 'buochs', 'ebnat', 'gossau', 'toblach', 'filzmoos'], days: +arg('--days') || 7, north: true, maxH: 5, ceil: +process.env.PERF_CEIL || 6000, model: 'best_match' });
  /* Wetter vorab laden (wie im Browser aus dem Speicher) – gemessen wird nur die Rechnung */
  St.busy = false; await A.run(); if (St.err) throw new Error(St.err);
  const nCalls = H.calls.length;
  /* Event-Loop-Verzögerung: wie lange blockiert die Rechnung den Hauptthread am Stück? */
  let lag = 0, last = _now(), tick = true; let lagMsg = ''; const iv = setInterval(() => { const n = _now(); if (n - last - 5 > lag) { lag = n - last - 5; lagMsg = St.msg } last = n }, 5);
  const msgs = new Set(); const R0 = A.render; let progressSeen = 0;
  const pm = setInterval(() => { if (St.msg) { msgs.add(St.msg.replace(/\d+/g, '#')); progressSeen++ } }, 20);
  const CNT = { sim: 0, simMs: 0, pot: 0, potMs: 0, rnd: 0, rndMs: 0 }; if (process.env.PERF_CNT) { const B = H.B, s0 = B.simulate, p0 = B.potential; B.simulate = o => { const t = _now(); const r = s0(o); CNT.sim++; const d = _now() - t; CNT.simMs += d; CNT.simMax = Math.max(CNT.simMax || 0, d); return r }; B.potential = (F, o) => { const t = _now(); const r = p0(F, o); CNT.pot++; CNT.potMs += _now() - t; return r } }
  const t0 = _now(), c0 = process.cpuUsage(), e0 = performance.eventLoopUtilization(); St.busy = false; St.res = null; await A.run(); const dt = _now() - t0, cpu = process.cpuUsage(c0), cpuMs = Math.round((cpu.user + cpu.system) / 1000), mainMs = Math.round(performance.eventLoopUtilization(e0).active);
  clearInterval(iv); clearInterval(pm);
  if (St.err) throw new Error(St.err);
  const R = St.res, ok = R.filter(r => r.ok).length;
  console.log('Wetter: ' + wxName + ' · ' + R.length + ' Starts, ' + ok + ' erreichen Italien, ' + R.filter(x => x.ok && x.lv === 0).length + ' grün, ' + R.filter(x => x.ok && x.lv === 1).length + ' gelb, ' + R.filter(x => !(x.ok && x.lv < 2)).length + ' rot, ' + R.filter(x => x.nb).length + ' nicht beurteilbar');
  console.log('Laufzeit Rechnung: ' + (dt / 1000).toFixed(2) + ' s (CPU gesamt ' + (cpuMs / 1000).toFixed(2) + ' s, Hauptfaden aktiv ' + (mainMs / 1000).toFixed(2) + ' s' + (WKN ? ', ' + WKN + ' Rechen-Helfer' : '') + ') · längste Blockade: ' + lag + ' ms · Abrufe beim 2. Lauf: ' + (H.calls.length - nCalls));
  if (process.env.PERF_CNT) console.log('Zähler: ' + JSON.stringify(CNT));
  if (process.env.PERF_CNT && H.B.PERF) console.log('Läufe: ' + JSON.stringify(H.B.PERF));
  if (process.env.PERF_CNT) console.log('längste Blockade nach Meldung: ' + lagMsg);
  console.log('Fortschritt: ' + [...msgs].slice(0, 6).join(' | '));
  if (arg('--dump')) fs.writeFileSync(arg('--dump'), JSON.stringify({ wx: wxName, n: R.length, res: R.map(summary), rank: A.ranked().map(x => x.i) }));
  if (process.env.PERF_OUT) fs.writeFileSync(process.env.PERF_OUT, JSON.stringify({ dt, cpuMs, mainMs, lag, n: R.length }));
  process.exit(0)
})().catch(e => { console.error(e); process.exit(1) });
