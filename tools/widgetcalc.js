/* Widget-Ampeln aus gerechneten Daten der App (tools/widget.js, test/t_widget.mjs). Keine eigene Ampel-Logik:
   Region = B.evalWin (dieselbe Funktion und dieselben Grenzwerte SET.th wie die Fensterliste im Reiter Region),
   übrige Arten = Stufe lv der Ergebnisse der Reiter-Rechnung (ok && lv<2 fahrbar, wie ranked() in den Reitern).
   Farbe wie lamp()/isNd() in app.js: fehlen Werte (nd) und ist die Stufe nicht Rot → grau, nie grün. */
const { ndOf } = require('./watchsum.js');
const colorOf = (lv, nd) => lv == null ? 'n' : lv >= 2 ? 'r' : nd && nd.length ? 'n' : lv === 1 ? 'y' : 'g';
const RANK = { g: 0, y: 1, n: 1.5, r: 2 };
const zday = (t, tz) => new Date(t).toLocaleDateString('sv', { timeZone: tz || 'Europe/Zurich' });
const zhour = (t, tz) => +new Date(t).toLocaleTimeString('de-CH', { timeZone: tz || 'Europe/Zurich', hour: '2-digit', hourCycle: 'h23' }).slice(0, 2);
/* Datum + n Tage (Audit C 17.12.2026: «now + n·24 h» trifft in der Nacht der Sommerzeit-Umstellung einen Tag zu weit) */
const dayAdd = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const why = a => (a || []).slice().sort((x, y) => /über Meer/.test(y) - /über Meer/.test(x)).slice(0, 3).map(x => String(x).slice(0, 80)).join(' · ');
/* Startplätze für die Region-Ampel: eigene (Eig/Fav), sonst die im Tal – wie die Kopfkarte «Bestes Fenster» im Reiter Region; sonst alle */
function regSites(surf) { const own = surf.filter(s => s.g === 'Eig' || s.g === 'Fav'); if (own.length) return own; const tal = surf.filter(s => s.g === 'Tal'); return tal.length ? tal : surf }
/* Region: je Tag (0..N-1 ab heute in der Zeit des Startplatzes) und Fenster das beste der Startplätze */
function regionCells(B, surf, th, N, now) {
  now = now || Date.now(); const out = new Map();
  for (const S of regSites(surf || [])) { if (!S.daily || !S.daily.time) continue;
    const today = zday(now, S.tz), lastD = dayAdd(today, N - 1);
    for (let d = 0; d < S.daily.time.length; d++) { const date = S.daily.time[d]; if (date < today || date > lastD) continue;
      for (const w of ['am', 'pm']) { const e = B.evalWin(S, d, w, th, now); if (!e || e.past) continue;
        const c = colorOf(e.lv, e.nd), k = date + w, o = out.get(k);
        if (!o || RANK[c] < RANK[o.c] || (RANK[c] === RANK[o.c] && e.start < o.t0)) out.set(k, { d: date, w, c, site: String(S.n || '').split(' (')[0], sid: S.id, t0: e.start, why: e.nd && e.nd.length && e.lv < 2 ? 'Daten fehlen: ' + e.nd.join(', ') : why(e.why) }) } } }
  return [...out.values()].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.w < b.w ? -1 : 1);
}
/* Stufe eines Ergebnisses wie im Reiter: Eco legt keine Stufe lv ab, dort gilt lv = spWarn ? 1 : 0 (eco.js lvE); ohne Fahrt (ok false) Rot */
const lvOf = r => r.lv != null ? r.lv : r.ok ? (r.spWarn ? 1 : 0) : 2;
/* Übrige Arten: Ergebnisse (je Startzeit) → Zelle Tag × Fenster (Morgen = Start vor 12 Uhr Ortszeit des Startplatzes, sonst Abend), je Zelle das beste */
function resCells(B, res, N, now) {
  now = now || Date.now(); const out = new Map();
  for (const r of res || []) { if (!r || !r.t0 || r.adjOf) continue;
    const tz = (r.site && (r.site.tz || (B.zoneAt && B.zoneAt(r.site)))) || 'Europe/Zurich', date = zday(r.t0, tz);
    if (date < zday(now, tz) || date > dayAdd(zday(now, tz), N - 1)) continue;
    const lv = lvOf(r), w = zhour(r.t0, tz) < 12 ? 'am' : 'pm', ok = !!(r.ok && lv < 2 && r.path && r.path.length > 1), nd = ndOf(r), c = ok ? colorOf(lv, nd) : 'r', k = date + w, o = out.get(k);
    if (!o || RANK[c] < RANK[o.c] || (RANK[c] === RANK[o.c] && r.t0 < o.t0)) out.set(k, { d: date, w, c, site: r.site ? String(r.site.n || '').split(' (')[0] : '', sid: r.site && r.site.id, t0: r.t0, why: c === 'n' ? 'Daten fehlen: ' + nd.join(', ') : ok ? why(r.notes) : why([r.why].concat(r.warns || []).filter(Boolean)) }) }
  return [...out.values()].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.w < b.w ? -1 : 1);
}
/* Karte der Möglichkeiten (Wunsch David 20.12.2026): je Fenster die beste Fahrt als vereinfachte Linie (höchstens 32 Punkte, 3 Stellen)
   plus Startort – daraus zeichnet der Server das Kartenbild fürs Widget. Klein gehalten: rund 10 Linien, wenige kB. */
function mapOf(B, res, cells) {
  const keep = new Set(cells.map(x => x.t0)), P = [], seen = new Set(); let site = null;
  for (const r of res || []) { if (!r || r.adjOf || !keep.has(r.t0) || seen.has(r.t0) || !r.path || r.path.length < 2) continue; seen.add(r.t0);
    const c = cells.find(x => x.t0 === r.t0), n = r.path.length, k = Math.max(1, Math.ceil(n / 31)), q = [];
    for (let i = 0; i < n; i += k) q.push([+r.path[i].lat.toFixed(3), +r.path[i].lon.toFixed(3)]);
    const L = r.path[n - 1]; if (q[q.length - 1][0] !== +L.lat.toFixed(3) || q[q.length - 1][1] !== +L.lon.toFixed(3)) q.push([+L.lat.toFixed(3), +L.lon.toFixed(3)]);
    P.push(Object.assign({ d: c.d, w: c.w, c: c.c, q }, r.seaKm >= 5 ? { sea: Math.round(r.seaKm) } : {})); /* Strecke über offenem Meer gehört sichtbar zur «besten Chance» */ if (!site && r.site && isFinite(r.site.lat)) site = [+r.site.lat.toFixed(3), +r.site.lon.toFixed(3), String(r.site.n || '').split(' (')[0]] }
  return P.length ? { s: site, p: P } : null;
}
/* Zahl der Startplätze, über die die Region-Ampel das beste Fenster nimmt (für «Bester von N Startplätzen» im Widget) */
const regSitesN = surf => regSites(surf || []).filter(S => S.daily && S.daily.time).length;
module.exports = { colorOf, regionCells, resCells, regSites, regSitesN, mapOf, zday, lvOf, dayAdd };
