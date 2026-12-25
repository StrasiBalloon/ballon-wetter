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
/* Texte der Überwachungs-Mails in der Sprache des Nutzers (25.12.2026): de, en, fr. Hinweise aus der Rechnung selbst (Warnungen, fehlende Werte) bleiben deutsch. */
const WT = {
  de: { nd: x => 'Daten fehlen: ' + x + ' – Fahrt nicht beurteilbar', back: 'Wetterdaten wieder vollständig', no: 'Nicht mehr fahrbar', yes: (d, a) => 'Wieder fahrbar: ' + d + ' km, bis ' + a, land: (d, la, lo, km) => 'Landeort um ' + d + ' km verschoben (neu ' + la + '°N ' + lo + '°E, ' + km + ' km)', yel: 'Ampel jetzt gelb', grn: 'Ampel jetzt grün', air: 'Neue Luftraumwarnung: ',
    sNd: x => 'Daten fehlen (' + x + ') – nicht beurteilbar, nicht als fahrbar gewertet', sOk: 'fahrbar', sRes: ' mit Vorbehalt', sTo: ' · bis ', sNo: 'nicht fahrbar', tom: 'Morgen ', tod: 'Heute ', from: ' ab ', your: ': deine Fahrt', stand: 'Stand: ',
    cock: 'Am Fahrtag öffnest du «Meine Fahrten» und tippst «Cockpit starten»: kurze Startliste (Briefing, Gas/Ballast, Crew-Link), die Aufzeichnung beginnt von selbst beim Abheben.', remFoot: 'Planungshilfe – die Entscheidung über die Fahrt liegt bei dir als Pilot. Erinnerungen kommen nur für beobachtete Fahrten; die Überwachung schaltest du in «Meine Fahrten» aus.',
    chSubj: 'Balloon Manager – deine Fahrt hat sich geändert', chIntro: t => 'Deine überwachte Fahrt «' + t + '» wurde mit dem neusten Wetter neu gerechnet.', chHead: 'Geändert:', chNow: 'Neuer Stand: ', chCmp: 'Vergleich alt/neu auf der Karte: ', chAll: 'Alle beobachteten Fahrten: ', chFoot: 'Planungshilfe – die Entscheidung über die Fahrt liegt bei dir als Pilot. Die Überwachung schaltest du unter «Meine Fahrten» aus.', loc: 'de-CH' },
  en: { nd: x => 'Data missing: ' + x + ' – flight cannot be assessed', back: 'Weather data complete again', no: 'No longer flyable', yes: (d, a) => 'Flyable again: ' + d + ' km, up to ' + a, land: (d, la, lo, km) => 'Landing site moved by ' + d + ' km (new ' + la + '°N ' + lo + '°E, ' + km + ' km)', yel: 'Traffic light now yellow', grn: 'Traffic light now green', air: 'New airspace warning: ',
    sNd: x => 'Data missing (' + x + ') – cannot be assessed, not counted as flyable', sOk: 'flyable', sRes: ' with reservations', sTo: ' · up to ', sNo: 'not flyable', tom: 'Tomorrow ', tod: 'Today ', from: ' from ', your: ': your flight', stand: 'Status: ',
    cock: 'On flight day open «My flights» and tap «Start cockpit»: short launch list (briefing, gas/ballast, crew link); recording starts by itself at lift-off.', remFoot: 'Planning aid – the decision on the flight rests with you as the pilot. Reminders are only sent for watched flights; you switch watching off in «My flights».',
    chSubj: 'Balloon Manager – your flight has changed', chIntro: t => 'Your watched flight «' + t + '» was recalculated with the latest weather.', chHead: 'Changed:', chNow: 'New status: ', chCmp: 'Compare old/new on the map: ', chAll: 'All watched flights: ', chFoot: 'Planning aid – the decision on the flight rests with you as the pilot. You switch watching off under «My flights».', loc: 'en-GB' },
  fr: { nd: x => 'Données manquantes : ' + x + ' – vol non évaluable', back: 'Données météo de nouveau complètes', no: 'Plus réalisable', yes: (d, a) => 'De nouveau réalisable : ' + d + ' km, jusqu’à ' + a, land: (d, la, lo, km) => 'Lieu d’atterrissage déplacé de ' + d + ' km (nouveau ' + la + '°N ' + lo + '°E, ' + km + ' km)', yel: 'Feu maintenant jaune', grn: 'Feu maintenant vert', air: 'Nouvel avertissement d’espace aérien : ',
    sNd: x => 'Données manquantes (' + x + ') – non évaluable, non compté comme réalisable', sOk: 'réalisable', sRes: ' avec réserve', sTo: ' · jusqu’à ', sNo: 'non réalisable', tom: 'Demain ', tod: 'Aujourd’hui ', from: ' depuis ', your: ' : ton vol', stand: 'État : ',
    cock: 'Le jour du vol, ouvre « Mes vols » et touche « Lancer le cockpit » : courte liste de départ (briefing, gaz/lest, lien équipe) ; l’enregistrement démarre tout seul au décollage.', remFoot: 'Aide à la planification – la décision pour le vol t’appartient en tant que pilote. Les rappels ne sont envoyés que pour les vols surveillés ; tu désactives la surveillance dans « Mes vols ».',
    chSubj: 'Balloon Manager – ton vol a changé', chIntro: t => 'Ton vol surveillé «' + t + '» a été recalculé avec la météo la plus récente.', chHead: 'Changements :', chNow: 'Nouvel état : ', chCmp: 'Comparer ancien/nouveau sur la carte : ', chAll: 'Tous les vols surveillés : ', chFoot: 'Aide à la planification – la décision pour le vol t’appartient en tant que pilote. Tu désactives la surveillance sous « Mes vols ».', loc: 'fr-CH' } };
const wt = l => WT[l] || WT.de;
/* Sprache aus den gespeicherten Einstellungen (pref:<E-Mail>, Feld lang) bzw. vom Konto (u.lang) – wie lib/mailtext.js langOf */
const langOfUser = (U, P) => { const ok = x => { x = String(x == null ? '' : x).toLowerCase().slice(0, 2); return WT[x] ? x : '' }; return ok(P && P.f && P.f.lang && P.f.lang.v) || ok(U && U.lang) || 'de' };
/* Übersetzer für Texte aus der Rechnung (Warnungen, Hinweise, fehlende Werte): dieselbe Maschine und dasselbe Wörterbuch wie in der App (i18n.js, i18n.json).
   → tr(text, lang). Deutsch und unbekannte Sprachen: unverändert. Gelingt eine Übersetzung nicht vollständig, bleibt der deutsche Text (nie ein Gemisch). */
function makeTr(root) { const fs = require('fs'), path = require('path'), vm = require('vm'); let D = null, code = null; const ENG = {};
  return (text, l) => { if (!text || !WT[l] || l === 'de') return text;
    try { if (!ENG[l]) { if (!D) { D = JSON.parse(fs.readFileSync(path.join(root, 'i18n.json'), 'utf8')); code = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8') } const sb = {}; sb.window = sb; sb.globalThis = sb; vm.runInNewContext(code, sb); sb.BWI.setDict(D, l); ENG[l] = sb.BWI }
      const I = ENG[l], out = String(I.T(String(text))); return out && !I.mixed(out) ? out : text } catch (e) { return text } } }
const same = x => x;
function diff(a, b, B, kind, u, l, tr) { const ch = [], lim = SHIFT[kind] || 30, T = wt(l), X = y => (tr || same)(y, l);
  /* G-R-10: fehlende Wetterdaten sind ein eigener Stand, kein «fahrbar mit Vorbehalt» */
  const na = (a && a.nd) || [], nb = (b && b.nd) || [];
  if (nb.length && nb.join() !== na.join()) ch.push(T.nd(nb.map(X).join(', ')));
  if (na.length && !nb.length && b && b.ok) ch.push(T.back);
  if (good(a) && !good(b)) ch.push(T.no + (b.warns && b.warns[0] ? ' (' + X(b.warns[0]) + ')' : ''));
  if (!good(a) && good(b)) ch.push(T.yes(b.dist, altTxt(b, u)));
  if (good(a) && good(b) && a.end && b.end) { const d = B.dist(a.end.lat, a.end.lon, b.end.lat, b.end.lon); if (d > lim) ch.push(T.land(Math.round(d), b.end.lat.toFixed(2), b.end.lon.toFixed(2), b.dist)) }
  if (kind === 'region' && good(a) && good(b) && (a.lv || 0) !== (b.lv || 0)) ch.push(b.lv ? T.yel + (b.notes && b.notes[0] ? ' (' + X(b.notes[0]) + ')' : '') : T.grn);
  if (good(b)) { const nw = (b.warns || []).filter(w => AIR.test(w) && !(a.warns || []).includes(w)); if (nw.length) ch.push(T.air + nw.slice(0, 2).map(X).join('; ')) }
  return ch }
const standTxt = (cur, u, l, tr) => { const T = wt(l); return good(cur) ? (cur.nd && cur.nd.length ? T.sNd(cur.nd.map(y => (tr || same)(y, l)).join(', ')) : T.sOk + (cur.lv === 1 ? T.sRes : '') + ' · ' + cur.dist + ' km' + T.sTo + altTxt(cur, u)) : T.sNo };
/* Mail «deine Fahrt hat sich geändert» → { subj, text } */
const changeMail = (t, ch, cur, u, site, l, tr) => { const T = wt(l); return { subj: T.chSubj, text: [T.chIntro(t.title), '', T.chHead].concat(ch.map(x => '· ' + x), ['', T.chNow + standTxt(cur, u, l, tr), '', T.chCmp + site + '/#trip=' + t.id, T.chAll + site + '/#fahrten&mail', '', T.chFoot, '', 'Balloon Manager']).join('\n') } };
/* Hinweise am Fahrtag (Auftrag David 16.12.2026), ohne neue Zugangsdaten – mit den Läufen der Überwachung (05:23 und 17:23 UTC):
   Abendlauf (ab 12 UTC): Fahrt morgen → Erinnerung am Vorabend. Morgenlauf: Fahrt heute, frühestens in 60 min → Erinnerung am Fahrtag (trifft Abendfahrten).
   Je Art höchstens einmal (t.rem). Ein Hinweis genau 2 h vor dem Start braucht häufigere Läufe oder Push (Phase 2).
   → null oder { k: 'eve'|'day', subj, lines } – Zeiten in der Zone des Startplatzes (tz), sonst Europe/Zurich. */
function remindOf(t, now, site, tz, u, l, tr) { if (!t || !t.watch || t.cancel || t.arch || t.flown || !(t.t0 > now)) return null;
  const T = wt(l), Z = tz || 'Europe/Zurich', day = x => new Date(x).toLocaleDateString('sv', { timeZone: Z }), hm = x => new Date(x).toLocaleTimeString(T.loc === 'de-CH' ? 'de-CH' : 'en-GB', { timeZone: Z, hour: '2-digit', minute: '2-digit' });
  const d0 = day(t.t0), today = day(now), tom = day(now + 864e5), eve = new Date(now).getUTCHours() >= 12, rem = t.rem || {};
  let k = null; if (eve && d0 === tom && !rem.eve) k = 'eve'; else if (!eve && d0 === today && t.t0 > now + 60 * 60000 && !rem.day) k = 'day'; if (!k) return null;
  const when = (k === 'eve' ? T.tom : T.tod) + hm(t.t0) + (t.site && t.site.n ? T.from + t.site.n : '');
  return { k, subj: 'Balloon Manager – ' + when + T.your, lines: [when + ': «' + t.title + '».', '', T.stand + standTxt(t.sum || {}, u, l, tr), '', T.cock,
    (site || '') + '/#fahrten&mail', '', T.remFoot, '', 'Balloon Manager'] } }
/* Tag der Fahrt ab heute (0 = heute) in der Zone des Startplatzes – wie W.dayIn in der App (Audit C 17.12.2026: vorher immer Zürich;
   Lauf 05:23 UTC ist in Denver noch der Vortag → falscher Tag gerechnet, Meldung «kein Start mehr möglich») */
function dayOff(t0, now, tz) { const Z = tz || 'Europe/Zurich', day = x => new Date(x).toLocaleDateString('sv', { timeZone: Z }); return Math.round((Date.parse(day(t0)) - Date.parse(day(now))) / 864e5) }
module.exports = { good, AIR, sumOf, diff, standTxt, ndOf, remindOf, dayOff, altTxt, altUnitOf, changeMail, langOfUser, WT, makeTr };
