/* Strasi-Lernmodell (GitHub-Aktion, einmal pro Woche): alle gespeicherten Nachrechnungen zusammenfassen – wie stark und in welche Richtung
   der echte Wind vom Modellwind abwich, gesamt und je Höhenband – und als Korrektur ablegen (cfg:learn). Die App und die Überwachung
   beziehen sie in jede Rechnung ein. Wenig Daten = kleine Korrektur: der gemessene Wert wird mit n/(n+150) gewichtet und begrenzt.
   Live-Fahrten («Fahrt verfolgen») bringen zusätzlich je Modell (ICON, ECMWF, GFS) den mittleren Windfehler mit: daraus lernt das Strasi-Modell,
   wie stark es die Modelle mischt (mw – Faktor auf die Gewichte aus den Messstationen; wenig Daten = Faktor nahe 1).
   Dazu kommen die anonymen Modellvergleiche aus dem Wetterarchiv (lrn:…, «Nachrechnen» mit eigener Spur): je Modell inkl. ICON-D2, ICON-EU, meteoblue und Strasi.
   Öffentliches Protokoll: nur Zahlen, keine Nutzer oder Fahrten. */
const { make } = require('./kv.js');
const BANDS = [[0, 500], [500, 1000], [1000, 2000], [2000, 3000], [3000, 9000]], N0 = 150;
const med = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
const wrap = d => ((d + 540) % 360) - 180, cl = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
function stats(seg) { const s = seg.filter(x => x[3] >= 5 && x[2] >= 3), k = med(s.map(x => x[2] / x[3])), dd = med(s.map(x => wrap(x[4] - x[5]))), n = s.length, w = n / (n + N0);
  return { n, k: isFinite(k) ? r3(k) : null, dd: isFinite(dd) ? r1(dd) : null, mae: isFinite(dd) ? r1(med(s.map(x => Math.abs(wrap(x[4] - x[5]))))) : null, kEff: isFinite(k) ? r3(cl(1 + (k - 1) * w, 0.8, 1.25)) : 1, ddEff: isFinite(dd) ? r1(cl(dd * w, -15, 15)) : 0 } }
const N0W = 150, FMODS = ['icon_seamless', 'ecmwf_ifs025', 'gfs_seamless'];
/* Modellgewichte: gepoolter Vektorfehler ve je Modell → Rohgewicht 1/(ve+2)², auf Mittel 1 normiert, mit n/(n+150) zur 1 hin gezogen, begrenzt 0.5…2 */
function modelWeights(recs) {
  const acc = {}; for (const r of recs) { const m = r && r.mods; if (!m) continue; for (const id of FMODS.concat(['strasi', 'icon_d2', 'icon_eu', 'mb'])) { const x = m[id]; if (!x || !(x.n > 0) || x.ve == null || !isFinite(x.ve)) continue; const a = acc[id] = acc[id] || { n: 0, s: 0, f: 0 }; a.n += x.n; a.s += x.n * x.ve; a.f++ } }
  const ids = FMODS.filter(id => acc[id]), raw = {}; for (const id of ids) raw[id] = 1 / Math.pow(acc[id].s / acc[id].n + 2, 2);
  const mean = ids.length ? ids.reduce((s, id) => s + raw[id], 0) / ids.length : 1, mods = {};
  for (const id of Object.keys(acc)) { const a = acc[id], ve = r1(a.s / a.n), o = { n: a.n, flights: a.f, ve }; if (raw[id] != null) { const w = a.n / (a.n + N0W); o.f = r3(cl(1 + (raw[id] / mean - 1) * w, 0.5, 2)) } mods[id] = o }
  const n = ids.reduce((s, id) => s + acc[id].n, 0);
  const fl = Math.max(0, ...ids.map(id => acc[id].f));
  return { use: ids.length >= 2 && fl >= 2 && n >= 90, n, flights: fl, mods };
}
function summarize(recs, prev, now) {
  let all = [], flights = 0;
  for (const r of recs) { if (!r || !Array.isArray(r.tracks)) continue; for (const t of r.tracks) { if (!Array.isArray(t.seg) || !t.seg.length) continue; flights++; all = all.concat(t.seg) } }
  const tot = stats(all), out = Object.assign({ at: now || Date.now(), flights, use: flights >= 3 && tot.n >= 40, bands: BANDS.map(b => Object.assign({ b }, stats(all.filter(x => x[0] >= b[0] && x[0] < b[1])))) }, tot);
  /* Gewichte gemeinsam und je Ballonart (Heissluft/Gas getrennt, sobald es dafür genug Daten hat); eine Live-Fahrt ist ein Eintrag (laufend aktualisiert, nie addiert) */
  out.mw = modelWeights(recs); out.mw.byType = { hot: modelWeights(recs.filter(r => r && !r.gas)), gas: modelWeights(recs.filter(r => r && r.gas)) }; out.live = recs.filter(r => r && r.src === 'live').length;
  out.hist = ((prev && prev.hist) || []).concat([{ at: out.at, flights, n: tot.n, kEff: tot.kEff, ddEff: tot.ddEff, mw: Object.fromEntries(Object.entries(out.mw.mods).filter(e => e[1].f != null).map(e => [e[0], e[1].f])) }]).slice(-60);
  return out;
}
module.exports = { summarize, modelWeights, stats };
if (require.main === module) (async () => {
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt – übersprungen.'); return }
  const keys = await kv.list('nach:'), recs = [];
  for (const k of keys) { const r = await kv.get(k); if (r) recs.push(r) }
  /* anonyme Modellvergleiche aus dem Wetterarchiv (Nachrechnen mit eigener Spur): nur Werte je Modell, ohne Konto */
  for (const k of await kv.list('lrn:')) { const r = await kv.get(k); if (r && r.mods) recs.push(r) }
  const out = summarize(recs, await kv.get('cfg:learn')), tot = out;
  await kv.put('cfg:learn', out);
  const mw = Object.entries(out.mw.mods).map(([id, x]) => id + ' ' + x.ve + ' km/h' + (x.f != null ? ' ×' + x.f : '')).join(', ');
  console.log('Nachrechnungen: ' + keys.length + ' (davon live: ' + out.live + '), Fahrten: ' + out.flights + ', auswertbare Abschnitte: ' + tot.n + ' · Windstärke ×' + (tot.k == null ? '–' : tot.k) + ', Richtung ' + (tot.dd == null ? '–' : tot.dd + '°') + ' · angewandt: ' + (out.use ? '×' + tot.kEff + ', ' + tot.ddEff + '°' : 'nein (zu wenig Daten)') + ' · Modellgewichte: ' + (mw || '–') + (out.mw.use ? ' (angewandt)' : ' (noch nicht angewandt)'));
})().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).slice(0, 200)); process.exit(1) });
