/* Strasi-Lernmodell (GitHub-Aktion, einmal pro Woche): alle gespeicherten Nachrechnungen zusammenfassen – wie stark und in welche Richtung
   der echte Wind vom Modellwind abwich, gesamt und je Höhenband – und als Korrektur ablegen (cfg:learn). Die App und die Überwachung
   beziehen sie in jede Rechnung ein. Wenig Daten = kleine Korrektur: der gemessene Wert wird mit n/(n+150) gewichtet und begrenzt.
   Öffentliches Protokoll: nur Zahlen, keine Nutzer oder Fahrten. */
const { make } = require('./kv.js');
const BANDS = [[0, 500], [500, 1000], [1000, 2000], [2000, 3000], [3000, 9000]], N0 = 150;
const med = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
const wrap = d => ((d + 540) % 360) - 180, cl = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
function stats(seg) { const s = seg.filter(x => x[3] >= 5 && x[2] >= 3), k = med(s.map(x => x[2] / x[3])), dd = med(s.map(x => wrap(x[4] - x[5]))), n = s.length, w = n / (n + N0);
  return { n, k: isFinite(k) ? r3(k) : null, dd: isFinite(dd) ? r1(dd) : null, mae: isFinite(dd) ? r1(med(s.map(x => Math.abs(wrap(x[4] - x[5]))))) : null, kEff: isFinite(k) ? r3(cl(1 + (k - 1) * w, 0.8, 1.25)) : 1, ddEff: isFinite(dd) ? r1(cl(dd * w, -15, 15)) : 0 } }
(async () => {
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt – übersprungen.'); return }
  const keys = await kv.list('nach:'); let all = [], flights = 0;
  for (const k of keys) { const r = await kv.get(k); if (!r || !Array.isArray(r.tracks)) continue; for (const t of r.tracks) { if (!Array.isArray(t.seg) || !t.seg.length) continue; flights++; all = all.concat(t.seg) } }
  const tot = stats(all), out = Object.assign({ at: Date.now(), flights, use: flights >= 3 && tot.n >= 40, bands: BANDS.map(b => Object.assign({ b }, stats(all.filter(x => x[0] >= b[0] && x[0] < b[1])))) }, tot);
  const prev = await kv.get('cfg:learn'); out.hist = ((prev && prev.hist) || []).concat([{ at: out.at, flights, n: tot.n, kEff: tot.kEff, ddEff: tot.ddEff }]).slice(-60);
  await kv.put('cfg:learn', out);
  console.log('Nachrechnungen: ' + keys.length + ', Fahrten: ' + flights + ', auswertbare Abschnitte: ' + tot.n + ' · Windstärke ×' + (tot.k == null ? '–' : tot.k) + ', Richtung ' + (tot.dd == null ? '–' : tot.dd + '°') + ' · angewandt: ' + (out.use ? '×' + tot.kEff + ', ' + tot.ddEff + '°' : 'nein (zu wenig Daten)'));
})().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).slice(0, 200)); process.exit(1) });
