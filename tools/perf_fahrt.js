/* Rechenzeit der Fahrreiter messen (Node, ohne Netz, Wetter aus test/mock.js): Weitfahrt, Nachtfahrt, Weitfahrt Schweiz (ch), Eco Flight, Gasballon.
   Je Reiter zwei Läufe: der erste lädt das (erfundene) Wetter, gemessen wird der zweite – also nur die Rechnung.
   Aufruf: node tools/perf_fahrt.js [--nur weit,nacht,ch,eco,gas] [--wx nord|wechsel] [--days n] [--einmal] [--dump datei.json]
   --einmal: nur ein Lauf je Reiter (für den Ergebnisvergleich, ohne Zeitmessung). Umgebung POTFULL=1: Vorausschau über das ganze Raster wie vor dem 31.12.2026 (Vergleich); PERF_CNT=1: Zähler.
   --dump schreibt die vollständigen Ergebnislisten: damit lässt sich vor und nach einer Änderung prüfen, dass genau dasselbe herauskommt. */
const path = require('path'), fs = require('fs'), mock = require(path.join(__dirname, '..', 'test', 'mock.js'));
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null };
const WX = {
  nord: (la, lo, z, k) => ({ sp: z < 1200 ? 9 : z < 3000 ? 35 : 65, dir: ((z < 1200 ? 300 : z < 3000 ? 352 : 20) + 12 * Math.sin((k || 0) / 5) + (lo - 8) * 6 + 360) % 360 }),
  wechsel: (la, lo, z, k) => { const d = Math.floor((k || 0) / 24) % 4, base = [270, 220, 350, 180][d]; return { sp: z < 1200 ? 8 : z < 3000 ? 25 + 5 * d : 45 + 8 * d, dir: (base + 15 * Math.sin((k || 0) / 7) + (la - 46) * 10 + 360) % 360 } }
};
const wxName = arg('--wx') || 'wechsel', wx = WX[wxName], NUR = (arg('--nur') || 'weit,nacht,ch,eco,gas').split(','), EINMAL = process.argv.includes('--einmal');
if (process.env.POTFULL) globalThis.POTFULL = 1;
const NOW = Date.UTC(2026, 11, 16, 6, 30), _now = Date.now, T0real = _now();
Date.now = () => NOW + (_now() - T0real) * 0;
let m = null;
globalThis.__fetchText = async url => {
  if (!/open-meteo\.com/.test(url)) throw new Error('im Test nicht verfügbar');
  if (!m) m = mock.make(wx, { elev: (x, y) => globalThis.B.elev(x, y, false) || 500 }); const j = m(url);
  const sh = o => { if (o && o.hourly) { const d = Math.floor((NOW - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.time.map(s => s + 'T07:52'); o.daily.sunset = o.daily.time.map(s => s + 'T16:43') } } };
  (Array.isArray(j) ? j : [j]).forEach(sh); return JSON.stringify(j)
};
const { boot } = require('./headless.js');
const r6 = x => typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x;
const pt = p => p ? [r6(p.lat), r6(p.lon), p.t] : null;
function summary(r) {
  return { i: r.i, site: r.site && (r.site.id || r.site.n), t0: r.t0, ok: !!r.ok, lv: r.lv, why: r.why || null, notes: r.notes || [], warns: r.warns || [], end: pt(r.end), land: pt(r.land), dist: r6(r.dist), dflown: r6(r.dflown), dur: r.dur, maxAlt: r6(r.maxAlt),
    gas: r.gas != null && typeof r.gas !== 'object' ? r6(r.gas) : undefined, bal: r.bal != null && typeof r.bal !== 'object' ? r6(r.bal) : undefined,
    path: (r.path || []).map(p => [r6(p.lat), r6(p.lon), r6(p.alt != null ? p.alt : p.ft), p.t, p.desc ? 1 : 0]) }
}
(async () => {
  const H = await boot({ wait: 2500 }), { W } = H, BWF = globalThis.BWF, BWE = globalThis.BWE, S = W.SET, days = +arg('--days') || 3, out = {};
  const day = { when: 'days', days };
  const RUN = {
    weit: async () => { Object.assign(S.far, day, { mode: 'weit' }); const st = BWF.weitSt(); st.busy = false; st.res = null; await BWF.runWeit(); if (st.err) throw new Error(st.err); return st.res || [] },
    nacht: async () => { Object.assign(S.far, day, { mode: 'nacht' }); const st = BWF.FG.night; st.busy = false; st.res = null; await BWF.runNacht(); if (st.err) throw new Error(st.err); return st.res || [] },
    ch: async () => { Object.assign(S.far, day, { mode: 'ch' }); const st = BWF.FG.ch; st.busy = false; st.res = null; await BWF.runRegion('ch'); if (st.err) throw new Error(st.err); return st.res || [] },
    eco: async () => { Object.assign(S.eco, day, { mode: 'days' }); const st = BWE.ST; st.busy = false; st.res = null; await BWE.run(); if (st.err) throw new Error(st.err); return st.res || [] },
    gas: async () => { Object.assign(S.gas, day); const st = BWF.FG.gas; st.busy = false; st.res = null; await BWF.runGas(); if (st.err) throw new Error(st.err); return st.res || [] }
  };
  /* PERF_CNT=1: Zähler der Vorausschau – wie viele Zellen gerechnet wurden (von allen), wie viele davon erst in der Fahrtrechnung (nicht in Scheiben vorgerechnet) und wie lange das am Stück dauerte */
  let nPot = 0; { const p0 = H.B.potLazy; if (p0) H.B.potLazy = (F, o, h) => { nPot++; return p0(F, o, h) } }
  const POTS = []; if (process.env.PERF_CNT && H.B.potLazy) { const p0 = H.B.potLazy; H.B.potLazy = (F, o, h) => { const p = p0(F, o, h), at = p.at; p.lateMs = 0; p.lateMax = 0; p.at = (a, b, t) => { const n = p.stat.n; if (!n && !p.stat.warm) { /* erste Abfrage ohne Vorrechnen */ } const t0 = performance.now(), v = at(a, b, t); if (p.stat.n !== n) { const d = performance.now() - t0; p.lateMs += d; if (d > p.lateMax) p.lateMax = d } return v }; POTS.push(p); return p } }
  for (const k of NUR) { if (!RUN[k]) continue;
    try { if (!EINMAL) await RUN[k](); const nC = H.calls.length; POTS.length = 0;
      let lag = 0, last = _now(); const iv = setInterval(() => { const n = _now(); if (n - last - 5 > lag) lag = n - last - 5; last = n }, 5);
      const t0 = _now(), c0 = process.cpuUsage(); const R = await RUN[k](); const dt = _now() - t0, cpu = process.cpuUsage(c0), cpuMs = Math.round((cpu.user + cpu.system) / 1000); clearInterval(iv);
      out[k] = { n: R.length, res: R.map(summary) };
      if (POTS.length) { const q = POTS.reduce((a, p) => ({ n: a.n + p.stat.n, warm: a.warm + p.stat.warm, all: a.all + p.stat.all, ms: a.ms + p.lateMs, mx: Math.max(a.mx, p.lateMax) }), { n: 0, warm: 0, all: 0, ms: 0, mx: 0 });
        console.log('       Vorausschau: ' + POTS.length + ' Felder, gerechnet ' + q.n + ' von ' + q.all + ' Zellen (' + (100 * q.n / q.all).toFixed(1) + ' %), davon erst in der Fahrtrechnung ' + (q.n - q.warm) + ' (' + q.ms.toFixed(0) + ' ms gesamt, längstes Stück ' + q.mx.toFixed(0) + ' ms)') }
      console.log(k.padEnd(6) + ' ' + String(R.length).padStart(4) + ' Fahrten, ' + R.filter(r => r.ok).length + ' zulässig · Rechnung ' + (dt / 1000).toFixed(2) + ' s (CPU ' + (cpuMs / 1000).toFixed(2) + ' s) · längste Blockade ' + lag + ' ms · Abrufe im 2. Lauf: ' + (H.calls.length - nC)) }
    catch (e) { console.log(k.padEnd(6) + ' FEHLER ' + String(e && e.message || e).slice(0, 200)) } }
  if (arg('--dump')) fs.writeFileSync(arg('--dump'), JSON.stringify({ wx: wxName, pot: nPot, out }));
  process.exit(0)
})().catch(e => { console.error(e); process.exit(1) });
