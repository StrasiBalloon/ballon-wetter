/* Überwachung: Zusammenfassung einer gerechneten Fahrt, Vergleich zweier Stände und Text «Neuer Stand» (tools/watch.js, test/t_watchnd.js) */
const good = s => !!(s && s.ok && s.lv < 2);
const AIR = /Luftraum|CTR|TMA|CTA|Sperr|Gefahren|\bLS-?[RDP]|\bLI-?[RDP]|Zone/i;
/* fehlende Ampelwerte (R-03): aus dem Startwetter (sv.nd, Landeort) und aus den Hinweisen «Daten fehlen: …» */
const ndOf = r => { const s = new Set(); for (const x of [].concat((r.sv && r.sv.nd) || [], (r.wx && r.wx.nd) || [])) s.add(x);
  for (const t of [].concat(r.notes || [], r.warns || [])) { const m = /Daten fehlen: ([^·()–]+)/.exec(String(t)); if (m) m[1].split(',').map(x => x.trim()).filter(Boolean).forEach(x => s.add(x)); if (/Nebeldaten fehlen/.test(String(t))) s.add('Nebel am Landeort') } return [...s] };
const sumOf = r => ({ nd: ndOf(r), ok: !!r.ok, lv: r.lv == null ? (r.ok ? 0 : 2) : r.lv, end: (r.end || r.land) ? { lat: +(r.end || r.land).lat.toFixed(4), lon: +(r.end || r.land).lon.toFixed(4) } : null, dist: Math.round(r.dflown || r.dist || 0), dur: Math.round((r.dur || 0) / 60000), maxAlt: Math.round(r.maxAlt || (r.maxFt ? r.maxFt * 0.3048 : 0)), maxFt: Math.round(r.maxFt || (r.maxAlt ? r.maxAlt / 0.3048 : 0)), warns: (r.warns || []).slice(0, 12).map(x => String(x).slice(0, 160)), notes: (r.notes || []).slice(0, 8).map(x => String(x).slice(0, 160)), wx: globalThis.B && globalThis.B.tripWx ? globalThis.B.tripWx(r) : null });
/* kind 'region' (Standardfahrt ab Startplatz, kurze Fahrt): Landeort ab 10 km statt 30 km, dazu Ampelwechsel gelb ↔ grün */
/* Höhe in der Einheit des Nutzers (SET.units.alt, aus pref:<E-Mail>): ft aus dem ungerundeten Wert der Rechnung (maxFt), auf 100 ft – nie aus gerundeten Metern zurückgerechnet.
   Ältere Stände ohne maxFt: aus maxAlt, ebenfalls auf 100 ft. */
const altTxt = (s, u) => { s = s || {}; if (u === 'ft') { const f = +s.maxFt > 0 ? +s.maxFt : (+s.maxAlt || 0) / 0.3048; return Math.round(f / 100) * 100 + ' ft' } return (s.maxAlt || 0) + ' m' };
/* Einheit aus den gespeicherten Einstellungen (lib/prefs.js: { f: { 'set.units': { v: { alt } } } }) – Standard m */
const altUnitOf = P => P && P.f && P.f['set.units'] && P.f['set.units'].v && P.f['set.units'].v.alt === 'ft' ? 'ft' : 'm';
const SHIFT = { region: 10 };
function diff(a, b, B, kind, u) { const ch = [], lim = SHIFT[kind] || 30;
  /* G-R-10: fehlende Wetterdaten sind ein eigener Stand, kein «fahrbar mit Vorbehalt» */
  const na = (a && a.nd) || [], nb = (b && b.nd) || [];
  if (nb.length && nb.join() !== na.join()) ch.push('Daten fehlen: ' + nb.join(', ') + ' – Fahrt nicht beurteilbar');
  if (na.length && !nb.length && b && b.ok) ch.push('Wetterdaten wieder vollständig');
  if (good(a) && !good(b)) ch.push('Nicht mehr fahrbar' + (b.warns && b.warns[0] ? ' (' + b.warns[0] + ')' : ''));
  if (!good(a) && good(b)) ch.push('Wieder fahrbar: ' + b.dist + ' km, bis ' + altTxt(b, u));
  if (good(a) && good(b) && a.end && b.end) { const d = B.dist(a.end.lat, a.end.lon, b.end.lat, b.end.lon); if (d > lim) ch.push('Landeort um ' + Math.round(d) + ' km verschoben (neu ' + b.end.lat.toFixed(2) + '°N ' + b.end.lon.toFixed(2) + '°E, ' + b.dist + ' km)') }
  if (kind === 'region' && good(a) && good(b) && (a.lv || 0) !== (b.lv || 0)) ch.push(b.lv ? 'Ampel jetzt gelb' + (b.notes && b.notes[0] ? ' (' + b.notes[0] + ')' : '') : 'Ampel jetzt grün');
  if (good(b)) { const nw = (b.warns || []).filter(w => AIR.test(w) && !(a.warns || []).includes(w)); if (nw.length) ch.push('Neue Luftraumwarnung: ' + nw.slice(0, 2).join('; ')) }
  return ch }
const standTxt = (cur, u) => good(cur) ? (cur.nd && cur.nd.length ? 'Daten fehlen (' + cur.nd.join(', ') + ') – nicht beurteilbar, nicht als fahrbar gewertet' : 'fahrbar' + (cur.lv === 1 ? ' mit Vorbehalt' : '') + ' · ' + cur.dist + ' km · bis ' + altTxt(cur, u)) : 'nicht fahrbar';
/* Hinweise am Fahrtag (Auftrag David 16.12.2026), ohne neue Zugangsdaten – mit den Läufen der Überwachung (05:23 und 17:23 UTC):
   Abendlauf (ab 12 UTC): Fahrt morgen → Erinnerung am Vorabend. Morgenlauf: Fahrt heute, frühestens in 60 min → Erinnerung am Fahrtag (trifft Abendfahrten).
   Je Art höchstens einmal (t.rem). Ein Hinweis genau 2 h vor dem Start braucht häufigere Läufe oder Push (Phase 2).
   → null oder { k: 'eve'|'day', subj, lines } – Zeiten in der Zone des Startplatzes (tz), sonst Europe/Zurich. */
function remindOf(t, now, site, tz, u) { if (!t || !t.watch || t.cancel || t.arch || t.flown || !(t.t0 > now)) return null;
  const Z = tz || 'Europe/Zurich', day = x => new Date(x).toLocaleDateString('sv', { timeZone: Z }), hm = x => new Date(x).toLocaleTimeString('de-CH', { timeZone: Z, hour: '2-digit', minute: '2-digit' });
  const d0 = day(t.t0), today = day(now), tom = day(now + 864e5), eve = new Date(now).getUTCHours() >= 12, rem = t.rem || {};
  let k = null; if (eve && d0 === tom && !rem.eve) k = 'eve'; else if (!eve && d0 === today && t.t0 > now + 60 * 60000 && !rem.day) k = 'day'; if (!k) return null;
  const when = (k === 'eve' ? 'Morgen ' : 'Heute ') + hm(t.t0) + (t.site && t.site.n ? ' ab ' + t.site.n : '');
  return { k, subj: 'Balloon Manager – ' + when + ': deine Fahrt', lines: [when + ': «' + t.title + '».', '', 'Stand: ' + standTxt(t.sum || {}, u), '',
    'Am Fahrtag öffnest du «Meine Fahrten» und tippst «Cockpit starten»: kurze Startliste (Briefing, Gas/Ballast, Crew-Link), die Aufzeichnung beginnt von selbst beim Abheben.',
    (site || '') + '/#fahrten&mail', '', 'Planungshilfe – die Entscheidung über die Fahrt liegt bei dir als Pilot. Erinnerungen kommen nur für beobachtete Fahrten; die Überwachung schaltest du in «Meine Fahrten» aus.', '', 'Balloon Manager'] } }
<<<<<<< HEAD
/* Tag der Fahrt ab heute (0 = heute) in der Zone des Startplatzes – wie W.dayIn in der App (Audit C 17.12.2026: vorher immer Zürich;
   Lauf 05:23 UTC ist in Denver noch der Vortag → falscher Tag gerechnet, Meldung «kein Start mehr möglich») */
function dayOff(t0, now, tz) { const Z = tz || 'Europe/Zurich', day = x => new Date(x).toLocaleDateString('sv', { timeZone: Z }); return Math.round((Date.parse(day(t0)) - Date.parse(day(now))) / 864e5) }
module.exports = { good, AIR, sumOf, diff, standTxt, ndOf, remindOf, dayOff };
=======
module.exports = { good, AIR, sumOf, diff, standTxt, ndOf, remindOf, altTxt, altUnitOf };
>>>>>>> 2442ad1 (Überwachungs- und Nachrechnungs-Mail: Höhen in der Einheit des Kontos (m oder ft))
