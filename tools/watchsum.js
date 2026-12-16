/* Überwachung: Zusammenfassung einer gerechneten Fahrt, Vergleich zweier Stände und Text «Neuer Stand» (tools/watch.js, test/t_watchnd.js) */
const good = s => !!(s && s.ok && s.lv < 2);
const AIR = /Luftraum|CTR|TMA|CTA|Sperr|Gefahren|\bLS-?[RDP]|\bLI-?[RDP]|Zone/i;
/* fehlende Ampelwerte (R-03): aus dem Startwetter (sv.nd, Landeort) und aus den Hinweisen «Daten fehlen: …» */
const ndOf = r => { const s = new Set(); for (const x of [].concat((r.sv && r.sv.nd) || [], (r.wx && r.wx.nd) || [])) s.add(x);
  for (const t of [].concat(r.notes || [], r.warns || [])) { const m = /Daten fehlen: ([^·()–]+)/.exec(String(t)); if (m) m[1].split(',').map(x => x.trim()).filter(Boolean).forEach(x => s.add(x)); if (/Nebeldaten fehlen/.test(String(t))) s.add('Nebel am Landeort') } return [...s] };
const sumOf = r => ({ nd: ndOf(r), ok: !!r.ok, lv: r.lv == null ? (r.ok ? 0 : 2) : r.lv, end: (r.end || r.land) ? { lat: +(r.end || r.land).lat.toFixed(4), lon: +(r.end || r.land).lon.toFixed(4) } : null, dist: Math.round(r.dflown || r.dist || 0), dur: Math.round((r.dur || 0) / 60000), maxAlt: Math.round(r.maxAlt || (r.maxFt ? r.maxFt * 0.3048 : 0)), warns: (r.warns || []).slice(0, 12).map(x => String(x).slice(0, 160)), notes: (r.notes || []).slice(0, 8).map(x => String(x).slice(0, 160)), wx: globalThis.B && globalThis.B.tripWx ? globalThis.B.tripWx(r) : null });
/* kind 'region' (Standardfahrt ab Startplatz, kurze Fahrt): Landeort ab 10 km statt 30 km, dazu Ampelwechsel gelb ↔ grün */
const SHIFT = { region: 10 };
function diff(a, b, B, kind) { const ch = [], lim = SHIFT[kind] || 30;
  /* G-R-10: fehlende Wetterdaten sind ein eigener Stand, kein «fahrbar mit Vorbehalt» */
  const na = (a && a.nd) || [], nb = (b && b.nd) || [];
  if (nb.length && nb.join() !== na.join()) ch.push('Daten fehlen: ' + nb.join(', ') + ' – Fahrt nicht beurteilbar');
  if (na.length && !nb.length && b && b.ok) ch.push('Wetterdaten wieder vollständig');
  if (good(a) && !good(b)) ch.push('Nicht mehr fahrbar' + (b.warns && b.warns[0] ? ' (' + b.warns[0] + ')' : ''));
  if (!good(a) && good(b)) ch.push('Wieder fahrbar: ' + b.dist + ' km, bis ' + b.maxAlt + ' m');
  if (good(a) && good(b) && a.end && b.end) { const d = B.dist(a.end.lat, a.end.lon, b.end.lat, b.end.lon); if (d > lim) ch.push('Landeort um ' + Math.round(d) + ' km verschoben (neu ' + b.end.lat.toFixed(2) + '°N ' + b.end.lon.toFixed(2) + '°E, ' + b.dist + ' km)') }
  if (kind === 'region' && good(a) && good(b) && (a.lv || 0) !== (b.lv || 0)) ch.push(b.lv ? 'Ampel jetzt gelb' + (b.notes && b.notes[0] ? ' (' + b.notes[0] + ')' : '') : 'Ampel jetzt grün');
  if (good(b)) { const nw = (b.warns || []).filter(w => AIR.test(w) && !(a.warns || []).includes(w)); if (nw.length) ch.push('Neue Luftraumwarnung: ' + nw.slice(0, 2).join('; ')) }
  return ch }
const standTxt = cur => good(cur) ? (cur.nd && cur.nd.length ? 'Daten fehlen (' + cur.nd.join(', ') + ') – nicht beurteilbar, nicht als fahrbar gewertet' : 'fahrbar' + (cur.lv === 1 ? ' mit Vorbehalt' : '') + ' · ' + cur.dist + ' km · bis ' + cur.maxAlt + ' m') : 'nicht fahrbar';
module.exports = { good, AIR, sumOf, diff, standTxt, ndOf };
