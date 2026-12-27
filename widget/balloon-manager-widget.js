// Balloon Manager – Widget für den Startbildschirm (iPhone/iPad, App «Scriptable», gratis im App Store).
// Zeigt NUR Ampeln: grün / gelb / rot, grau = für dieses Fenster keine Daten. Zahlen zeigt es keine, ausser der Uhrzeit «Stand».
// Arten: Region, Alpen, Weit, Eco, Gas – je Tag Morgen (Sonnenaufgang) und Abend (Sonnenuntergang). Tippen öffnet Balloon Manager mit der Auswahl.
//
// Einrichten (4 Schritte, auch in Balloon Manager → Mein Profil → Widget):
//   1. App «Scriptable» aus dem App Store laden.
//   2. In Balloon Manager → Mein Profil → Widget «Skript mit Schlüssel kopieren» tippen.
//   3. In Scriptable «+» tippen, das SKRIPT einfügen (nicht nur den Schlüssel) und oben «Balloon Manager» nennen.
//   4. Startbildschirm lange drücken → «+» → Scriptable → Grösse wählen; Widget lange drücken → «Widget bearbeiten» → Script «Balloon Manager». Fertig.
//
// Fortgeschritten: Statt des eingetragenen Schlüssels geht auch der Parameter des Widgets: «bmw_…», «dev:bmw_…» (Testumgebung) und/oder
// eine Sprache «de», «en», «fr», z. B. «dev:bmw_… fr». Der Schlüssel erlaubt nur das Lesen der Ampeln; neu erzeugen oder widerrufen im Profil.
// In der Datei im Repository steht nie ein Schlüssel: die zwei Zeilen unten füllt erst «Skript mit Schlüssel kopieren» auf deinem Gerät.

const KEY = '';
const SPRACHE = '';

const KC = 'balloon-manager-widget-key';
const HOSTS = { www: 'https://www.balloonmanager.com', dev: 'https://dev.balloonmanager.com' };
const FAM = config.widgetFamily || 'medium';
const NOW = new Date();

/* ---------- Texte ---------- */
const TX = {
  de: { kn: { region: 'Region', alpen: 'Alpenüberquerung', weit: 'Weitfahrt', eco: 'Eco Flight', gas: 'Gasballon' }, here: 'Standort', allS: c => 'Bester von ' + c + ' Startplätzen', multiS: c => c + ' Startplätze', days: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], win: ['Morgen', 'Abend'], today: 'Heute', best: 'Beste Chance', none: 'Keine Chance', soon: 'in den nächsten Tagen',
    stand: 'Stand', arts: { region: 'Region', alpen: 'Alpen', weit: 'Weit', eco: 'Eco', gas: 'Gas' }, leg: ['Gut', 'Knapp', 'Nein', 'Keine Daten'],
    emptyT: 'Noch keine Ampeln', emptyX: 'Ampeln folgen nach der ersten Vorberechnung.',
    failT: 'Ampeln konnten nicht berechnet werden', failX: 'In der App öffnen – dort steht der Grund.',
    keyT: 'Widget einrichten', keyX: 'Balloon Manager → Mein Profil → Widget → «Skript mit Schlüssel kopieren».',
    badT: 'Schlüssel gilt nicht mehr', badX: 'Im Profil das Skript mit Schlüssel neu kopieren.',
    offT: 'Keine Verbindung', offX: 'Tippen öffnet Balloon Manager.', ask: 'Widget-Schlüssel aus «Mein Profil → Widget» einfügen', cancel: 'Abbrechen', when: (d, w) => d + ' ' + w },
  en: { kn: { region: 'Region', alpen: 'Alps crossing', weit: 'Distance flight', eco: 'Eco flight', gas: 'Gas balloon' }, here: 'Location', allS: c => 'Best of ' + c + ' sites', multiS: c => c + ' sites', days: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], win: ['Morning', 'Evening'], today: 'Today', best: 'Best chance', none: 'No chance', soon: 'in the coming days',
    stand: 'As of', arts: { region: 'Region', alpen: 'Alps', weit: 'Distance', eco: 'Eco', gas: 'Gas' }, leg: ['Go', 'Marginal', 'No-go', 'No data'],
    emptyT: 'No lights yet', emptyX: 'Lights follow after the first pre-calculation.',
    failT: 'Lights could not be calculated', failX: 'Open the app to see why.',
    keyT: 'Set up the widget', keyX: 'Balloon Manager → My profile → Widget → “Copy script with key”.',
    badT: 'Key no longer valid', badX: 'Copy the script with key again in your profile.',
    offT: 'No connection', offX: 'Tap to open Balloon Manager.', ask: 'Paste the widget key from “My profile → Widget”', cancel: 'Cancel', when: (d, w) => d + ' ' + w.toLowerCase() },
  fr: { kn: { region: 'Région', alpen: 'Traversée des Alpes', weit: 'Vol de distance', eco: 'Vol éco', gas: 'Ballon à gaz' }, here: 'Position', allS: c => 'Meilleur de ' + c + ' sites', multiS: c => c + ' sites', days: ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'], win: ['Matin', 'Soir'], today: 'Auj.', best: 'Meilleure chance', none: 'Aucune chance', soon: 'les prochains jours',
    stand: 'État', arts: { region: 'Région', alpen: 'Alpes', weit: 'Distance', eco: 'Eco', gas: 'Gaz' }, leg: ['Bon', 'Limite', 'Non', 'Sans données'],
    emptyT: 'Pas encore de feux', emptyX: 'Les feux suivent après le premier calcul.',
    failT: 'Les feux n’ont pas pu être calculés', failX: 'Ouvrir l’app pour voir la raison.',
    keyT: 'Configurer le widget', keyX: 'Balloon Manager → Mon profil → Widget → « Copier le script avec la clé ».',
    badT: 'Clé plus valable', badX: 'Recopier le script avec la clé dans le profil.',
    offT: 'Pas de connexion', offX: 'Toucher pour ouvrir Balloon Manager.', ask: 'Coller la clé du widget de « Mon profil → Widget »', cancel: 'Annuler', when: (d, w) => d + ' ' + w.toLowerCase() }
};

/* ---------- Schlüssel und Sprache ---------- */
// Parameter: Schlüssel (mit «dev:»/«www:») und/oder Sprache, getrennt durch Leerzeichen, Komma oder Semikolon
function parseKey(s) {
  s = String(s || '').trim(); let host = HOSTS.www;
  const m = /^(dev|www):(.*)$/.exec(s); if (m) { host = HOSTS[m[1]]; s = m[2].trim() }
  return /^bmw_[a-f0-9]{32}$/.test(s) ? { key: s, host } : null;
}
const PTOK = String(args.widgetParameter || '').split(/[\s,;]+/).filter(Boolean);
function paramKey() { for (const t of PTOK) { const k = parseKey(t); if (k) return k } return null }
function paramLang() { for (const t of PTOK) { const l = t.toLowerCase(); if (TX[l]) return l } return '' }
// Sprache: Parameter → App-Einstellung (beim Kopieren eingetragen) → bevorzugte Sprachen des iPhones → Region → Deutsch.
// Nicht Device.language(): Scriptable selbst ist nur englisch und meldet dort «en», auch auf einem deutschen iPhone.
function pickLang() {
  const c = [paramLang(), SPRACHE];
  try { c.push(...(Device.preferredLanguages() || [])) } catch (e) {}
  try { c.push(Device.locale()) } catch (e) {}
  for (const x of c) { const l = String(x || '').slice(0, 2).toLowerCase(); if (TX[l]) return l }
  return 'de';
}
const LANG = pickLang(), X = TX[LANG];
async function getKey() {
  let k = paramKey() || parseKey(KEY);
  if (!k && Keychain.contains(KC)) k = parseKey(Keychain.get(KC));
  if (!k && !config.runsInWidget) {
    const a = new Alert(); a.title = 'Balloon Manager'; a.message = X.ask; a.addTextField('bmw_…', ''); a.addAction('OK'); a.addCancelAction(X.cancel);
    if (await a.present() === 0) { const v = a.textFieldValue(0); k = parseKey(v); if (k) Keychain.set(KC, v.trim()) }
  }
  return k;
}

/* ---------- Daten (mit Zwischenspeicher für Funklöcher) ---------- */
function cacheFile() { try { const fm = FileManager.local(); return { fm, p: fm.joinPath(fm.cacheDirectory(), 'balloon-manager-widget.json') } } catch (e) { return null } }
// Startplatz «aktueller Ort» (in der App eingestellt): Ort des iPhones grob (rund 3 km) mitschicken; der Server rundet nochmals auf rund 2 km.
async function where() { try { Location.setAccuracyToThreeKilometers(); const l = await Location.current(); return l && isFinite(l.latitude) ? '?la=' + l.latitude.toFixed(2) + '&lo=' + l.longitude.toFixed(2) : '' } catch (e) { return '' } }
function wantLoc() { const c = cacheFile(); try { if (c && c.fm.fileExists(c.p)) return !!JSON.parse(c.fm.readString(c.p)).loc } catch (e) {} return false }
async function fetchJ(k, q) { const r = new Request(k.host + '/api/widget' + (q || '')); r.headers = { 'x-bm-widget': k.key, accept: 'application/json' }; r.timeoutInterval = 20;
  try { return await r.loadJSON() } catch (e) { return null } }
async function load(k) {
  let q = wantLoc() ? await where() : '', j = await fetchJ(k, q);
  if (j && j.loc && !q) { q = await where(); if (q) { const j2 = await fetchJ(k, q); if (j2) j = j2 } }
  if (j && !j.error && Array.isArray(j.rows)) { const c = cacheFile(); if (c) try { c.fm.writeString(c.p, JSON.stringify(j)) } catch (e) {} return { j } }
  if (j && j.code === 'key') return { bad: true };
  const c = cacheFile();
  if (c) try { if (c.fm.fileExists(c.p)) { const o = JSON.parse(c.fm.readString(c.p)); if (o && Array.isArray(o.rows)) return { j: o, off: true } } } catch (e) {}
  return { off: true };
}

/* ---------- Gestaltung ---------- */
const C = (l, d, a, b) => Color.dynamic(new Color(l, a == null ? 1 : a), new Color(d, b == null ? (a == null ? 1 : a) : b));
const INK = C('#0D1B31', '#FFFFFF'), INK2 = C('#0D1B31', '#FFFFFF', 0.64, 0.74), INK3 = C('#0D1B31', '#FFFFFF', 0.42, 0.5);
const GLASS = C('#FFFFFF', '#FFFFFF', 0.42, 0.09), GLASS2 = C('#FFFFFF', '#FFFFFF', 0.78, 0.2), COL = C('#FFFFFF', '#FFFFFF', 0.3, 0.06);
// Ampelfarben (Kern, Schatten): leuchtend, auf hellem und dunklem Himmel lesbar
const LAMP = { g: ['#2FD27E', '#0E8F4E'], y: ['#FFC83D', '#C98A00'], r: ['#FF5A5F', '#B8232B'], n: ['#A3ACBA', '#6E7889'] };
const SYM = { region: ['mappin.and.ellipse', 'mappin'], alpen: ['mountain.2.fill', 'mountain.2', 'triangle.fill'], weit: ['arrow.up.right', 'arrow.right'],
  eco: ['leaf.fill', 'leaf'], gas: ['balloon.fill', 'balloon', 'circle.fill'] };
const ORDER = ['region', 'alpen', 'weit', 'eco', 'gas'];
function F(w, s) { return w === 'h' ? Font.heavyRoundedSystemFont(s) : w === 'b' ? Font.boldRoundedSystemFont(s) : w === 's' ? Font.semiboldRoundedSystemFont(s) : w === 'm' ? Font.mediumRoundedSystemFont(s) : Font.regularRoundedSystemFont(s) }
function symImg(names, size, w) {
  for (const n of [].concat(names)) { const s = SFSymbol.named(n); if (s) { s.applyFont(w === 'b' ? Font.boldSystemFont(size) : Font.semiboldSystemFont(size)); return s.image } }
  return null;
}
function txt(st, s, size, w, color, o) {
  o = o || {}; const t = st.addText(String(s)); t.font = F(w, size); t.textColor = color || INK; t.lineLimit = o.lines || 1; t.minimumScaleFactor = o.min || 0.7;
  if (o.shadow !== false) { t.shadowColor = C('#FFFFFF', '#000000', 0.0, 0.25); t.shadowRadius = 2; t.shadowOffset = new Point(0, 1) }
  return t;
}
// fester Kasten (Breite × Höhe), Inhalt mittig – damit Kürzel nie umbrechen
function box(st, w, h) { const b = st.addStack(); b.size = new Size(w, h); b.layoutHorizontally(); b.centerAlignContent(); return b }
function img(st, im, w, h, tint, op) { if (!im) return null; const i = st.addImage(im); i.imageSize = new Size(w, h || w); if (tint) i.tintColor = tint; if (op != null) i.imageOpacity = op; return i }

// Grösse des Widgets in Punkten nach Bildschirmbreite (Apple-Masse; unbekannt → grösstes)
function famSize(f) {
  let sw = 430; try { const s = Device.screenSize(); sw = Math.min(s.width, s.height) } catch (e) {}
  const T = [[430, 170, 364, 382], [428, 170, 364, 382], [414, 169, 360, 379], [393, 158, 338, 354], [390, 158, 338, 354], [375, 155, 329, 345], [360, 155, 329, 345], [320, 141, 292, 311]];
  let r = T[0]; for (const t of T) if (sw >= t[0]) { r = t; break } else r = t;
  // iPad (Wunsch David 20.12.2026): grössere Widgets, dazu «extra gross» (nur iPad) – Masse ungefähr nach Apple (12,9″ bzw. 11″/10,9″/mini)
  /* quer gemessen auf Davids iPad 11″ (Bildschirmfoto 20.12.2026): klein 136, gross 306 – hochkant sind die Widgets grösser, darum die kleineren Querformat-Masse */
  if (sw >= 1000) r = [sw, 160, 356, 356]; else if (sw >= 744) r = [sw, 136, 306, 306];
  if (f === 'extraLarge') return { w: 2 * r[2] + (sw >= 1000 ? 30 : 30), h: r[3] };
  return f === 'small' ? { w: r[1], h: r[1] } : f === 'large' ? { w: r[2], h: r[3] } : { w: r[2], h: r[1] };
}

// Himmel nach Tageszeit (Sonnenauf-/untergang grob für 47° N); dunkel: satter und tiefer
function phase(d) {
  const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), len = 12.2 + 3.7 * Math.cos(2 * Math.PI * (doy - 172) / 365);
  const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), noon = 12.5 + (d.getTimezoneOffset() < jan ? 1 : 0);
  const up = noon - len / 2, dn = noon + len / 2, h = d.getHours() + d.getMinutes() / 60;
  return h >= up - 1 && h < up + 1.5 ? 'dawn' : h >= up + 1.5 && h < dn - 1.5 ? 'day' : h >= dn - 1.5 && h < dn + 1 ? 'dusk' : 'night';
}
const SKY = {
  dawn: { l: ['#9DB7EC', '#E9C3CF', '#FFE2C6'], d: ['#141C45', '#4A2D63', '#9A4E5E'] },
  day: { l: ['#5DA6F2', '#97C8F7', '#DDEFFF'], d: ['#08244F', '#123F78', '#1F5E9C'] },
  dusk: { l: ['#7F98DA', '#E7A9A7', '#FFCF9F'], d: ['#0D1435', '#3F2152', '#8E3E3A'] },
  night: { l: ['#C5CFE8', '#D9DFF0', '#EEF1F9'], d: ['#030817', '#091532', '#14264D'] }
};
function sky(w) {
  const p = SKY[phase(NOW)], g = new LinearGradient();
  g.colors = [0, 1, 2].map(i => Color.dynamic(new Color(p.l[i]), new Color(p.d[i]))); g.locations = [0, 0.55, 1];
  g.startPoint = new Point(0.15, 0); g.endPoint = new Point(0.85, 1); w.backgroundGradient = g;
}

/* ---------- Bilder: leuchtende Ampel, Ballon ---------- */
const IMC = {};
function hx(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) }
function mix(a, b, t) { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('') }
// Licht: Kern mit Rand und leichter Wölbung, dezenter Glanz; nur das grosse Licht hat einen schwachen Schein (grau ohne Schein, gedämpft)
function lamp(c, s, glow) {
  const id = c + s + (glow ? 'g' : ''); if (IMC[id]) return IMC[id];
  const L = LAMP[c] || LAMP.n, grey = !LAMP[c] || c === 'n', dc = new DrawContext();
  dc.size = new Size(s, s); dc.opaque = false; dc.respectScreenScale = true;
  const core = grey ? s * 0.62 : glow ? s * 0.7 : s * 0.8, o = (s - core) / 2, el = (x, y, w, h, col, a) => { dc.setFillColor(new Color(col, a)); dc.fillEllipse(new Rect(x, y, w, h)) };
  if (!grey && glow) { const n = 5; for (let i = 0; i < n; i++) { const r = s / 2 - (s / 2 - core / 2) * i / n; el(s / 2 - r, s / 2 - r, 2 * r, 2 * r, L[0], 0.03 + 0.015 * i / n) } }
  const a = grey ? 0.55 : 1;
  el(o, o, core, core, L[1], a);
  el(o + core * 0.05, o + core * 0.03, core * 0.9, core * 0.9, L[0], a);
  el(o + core * 0.2, o + core * 0.5, core * 0.6, core * 0.4, mix(L[0], '#FFFFFF', 0.4), grey ? 0.1 : 0.18);
  el(o + core * 0.27, o + core * 0.1, core * 0.46, core * 0.26, '#FFFFFF', grey ? 0.18 : 0.28);
  el(o + core * 0.36, o + core * 0.13, core * 0.28, core * 0.12, '#FFFFFF', grey ? 0.08 : 0.14);
  return (IMC[id] = dc.getImage());
}
// Heissluftballon als Silhouette (Vorlage, eingefärbt über tintColor)
function balloon() {
  if (IMC.bal) return IMC.bal;
  const dc = new DrawContext(); dc.size = new Size(100, 124); dc.opaque = false; dc.respectScreenScale = true;
  const P = (x, y) => new Point(x, y), p = new Path();
  p.move(P(50, 3)); p.addCurve(P(97, 42), P(77, 3), P(97, 19)); p.addCurve(P(62, 90), P(97, 64), P(74, 77)); p.addLine(P(38, 90));
  p.addCurve(P(3, 42), P(26, 77), P(3, 64)); p.addCurve(P(50, 3), P(3, 19), P(23, 3)); p.closeSubpath();
  dc.addPath(p); dc.setFillColor(new Color('#000000', 1)); dc.fillPath();
  const q = new Path(); q.addRoundedRect(new Rect(39, 104, 22, 17), 4, 4); dc.addPath(q); dc.fillPath();
  const r = new Path(); r.move(P(40, 90)); r.addLine(P(42, 104)); r.move(P(60, 90)); r.addLine(P(58, 104)); r.move(P(50, 90)); r.addLine(P(50, 104));
  dc.addPath(r); dc.setStrokeColor(new Color('#000000', 1)); dc.setLineWidth(3.2); dc.strokePath();
  return (IMC.bal = dc.getImage());
}

/* ---------- Auswertung (nur Ampeln) ---------- */
const RANK = { g: 0, y: 1, n: 1.5, r: 2 };
const loc = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const TODAY = loc(NOW);
// vorbei: heutiger Morgen ab 11 Uhr, heutiger Abend ab 21 Uhr
function past(d, wi) { if (d < TODAY) return true; if (d > TODAY) return false; const h = NOW.getHours(); return wi === 0 ? h >= 11 : h >= 21 }
const dayName = d => d === TODAY ? X.today : X.days[new Date(d + 'T12:00:00Z').getUTCDay()];
const dayAbbr = d => X.days[new Date(d + 'T12:00:00Z').getUTCDay()];
/* Zeilen derselben Art zu einer zusammenfassen: je Fenster die beste Ampel (wie «bester von» in der Region) */
function fold(j) { const out = []; for (const r of j.rows || []) { const o = out.find(x => x.k === r.k);
    if (!o) out.push(Object.assign({}, r, { c: r.c.slice(), i: undefined, s: r.i ? null : r.s }));
    else o.c = o.c.map((c, x) => { const d = r.c[x] || 'n', R = { g: 0, y: 1, n: 1.5, r: 2 }; return (R[d] ?? 3) < (R[c] ?? 3) ? d : c }) }
  return Object.assign({}, j, { rows: out }) }
function rowsOf(j) { return (j.rows || []).slice().sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k)) }
function best(j) {
  let b = null;
  for (let di = 0; di < j.days.length; di++) for (let wi = 0; wi < 2; wi++) for (const r of rowsOf(j)) {
    const c = r.c[2 * di + wi] || 'n'; if (c === 'n' || past(j.days[di], wi)) continue;
    if (!b || RANK[c] < RANK[b.c]) b = { k: r.k, d: j.days[di], wi, c };
  }
  return b;
}
function dayBest(j, di) { let c = null; for (const r of rowsOf(j)) for (let wi = 0; wi < 2; wi++) { if (past(j.days[di], wi)) continue; const x = r.c[2 * di + wi] || 'n'; if (c == null || RANK[x] < RANK[c]) c = x } return c || 'n' }
const isEmpty = j => !j || !j.rows || !j.rows.length || j.rows.every(r => r.c.every(c => !c || c === 'n'));
const hm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') };

function labTxt(x) { if (!x) return ''; if (x.m === 'all') return X.allS(x.c || 0); if (x.m === 'multi') return X.multiS(x.c || 0); if (x.m === 'here') return X.here + (x.n ? ' ' + x.n : ''); return String(x.n || '') }
// Beschriftung einer Zeile mit fest gewähltem Startplatz (Wunsch David 20.12.2026: vorne sehen, welche Reihe wofür gilt)
function rowSite(r) { if (!r || !r.i || !r.s) return ''; return labTxt(r.s).replace(/^(Standort|Location|Position) /, '') }
function placeLine(j) { const A = j && j.rows || []; if (A.length === 1) { const r = A[0], t = labTxt(r.s), k = X.kn[r.k] || r.k; return t ? k + ' · ' + t : k }
  if (A.every(r => r.k === A[0].k) && A.some(r => r.i)) return X.kn[A[0].k] || A[0].k;
  if (A.some(r => r.i)) return '';
  const R = A.filter(r => r.s); if (!R.length) return ''; const t = R.map(r => labTxt(r.s)), same = t.every(x => x === t[0]);
  return same && R.length === A.length ? t[0] : R.map((r, i) => r.a + ' ' + t[i]).join(' · ') }
// Mehrere Widgets: Parameter mit Kürzeln (z. B. «A» = nur Alpenüberquerung, «RA» = Region und Alpen). Gerechnet wird, was im Profil gewählt ist.
function paramOnly() { for (const t of PTOK) { if (/^[RAWEG]{1,5}$/.test(t)) return t; if (/^[AWEG]K$/.test(t)) return t[0] } return '' }
function onlyRows(j) { const m = paramOnly(); if (!j || !m || !j.rows) return j; const rows = j.rows.filter(r => m.includes(r.a)); return rows.length ? Object.assign({}, j, { rows }) : j }
/* ---------- Bausteine ---------- */
function header(w, j, o, small) {
  const h = w.addStack(); h.layoutHorizontally(); h.centerAlignContent();
  img(h, balloon(), small ? 13 : 12, small ? 16 : 15, INK);
  // Startplatz statt «Balloon Manager», sobald die Vorberechnung ihn liefert (Wunsch David 19.12.2026)
  // (klein: eigene Zeile unter dem Kopf, siehe placeRow)
  const pl = small ? '' : placeLine(j);
  if (pl) { h.addSpacer(6); if (j.loc) { img(h, symImg('location.fill', 10), 10, 10, INK); h.addSpacer(3) } txt(h, pl, 13, 'b', INK, { min: 0.6 }); h.addSpacer(4) }
  else if (!small) { h.addSpacer(6); txt(h, 'Balloon Manager', 13, 'b', INK) }
  h.addSpacer();
  if (o && o.off) { img(h, symImg('wifi.slash', 10), 11, 11, INK2); h.addSpacer(4) }
  if (j && j.at) txt(h, X.stand + ' ' + hm(j.at), small ? 10 : 11, 's', INK2);
  return h;
}
function heroLight(st, b, s) {
  const L = st.addStack(); L.size = new Size(s, s); L.backgroundImage = lamp(b.c, s, true); L.layoutHorizontally(); L.centerAlignContent();
  img(L, b.c === 'r' ? symImg('xmark', s * 0.2, 'b') : symImg(SYM[b.k], s * 0.2, 'b'), s * 0.25, s * 0.25, new Color('#FFFFFF', 0.96));
  return L;
}
function heroText(st, b, big) {
  const v = st.addStack(); v.layoutVertically();
  const row = () => { const r = v.addStack(); r.layoutHorizontally(); return r }, end = r => r.addSpacer();
  let r = row(); txt(r, b.c === 'r' ? X.none : X.best, big ? 12 : 11, 's', INK2, { min: 0.6 }); end(r);
  if (b.c === 'r') { r = row(); txt(r, X.soon, big ? 17 : 14, 'b', INK, { lines: 2, min: 0.8 }); end(r) }
  else { r = row(); txt(r, X.arts[b.k] || b.k, big ? 24 : 19, 'h', INK); end(r); r = row(); txt(r, X.when(dayName(b.d), X.win[b.wi]), big ? 15 : 13, 's', INK, { min: 0.6 }); end(r) }
  return v;
}
// Raster Art × Tage: je Tag eine Säule (heute hervorgehoben) mit Morgen ☀︎↑ und Abend ☀︎↓; alle Breiten fest, Kürzel einzeilig
function grid(w, j, o) {
  const rows = rowsOf(j), nD = Math.min(o.days, j.days.length), P = o.pad;
  const panel = w.addStack(); panel.layoutHorizontally(); panel.topAlignContent(); panel.backgroundColor = GLASS; panel.cornerRadius = 16; panel.setPadding(P[0], P[1], P[2], P[1]);
  // Lampen nie breiter als die Tagesspalte (Fehler 20.12.2026: grosses Widget mit nur einer Art → 22-pt-Lampen in 45-pt-Spalten, iOS schob sie aus den Spalten)
  const inner = o.w - 2 * P[1], colW = Math.floor((inner - o.lab) / nD), cg = 3, cw = colW - cg, D = Math.max(8, Math.min(o.D, Math.floor((cw - 8) / 2))), gap = Math.max(2, Math.min(5, cw - 2 * D - 6)), rh = D + o.rg;
  // Spalte links: Art (Symbol und Kürzel bzw. Name)
  // Zeilen verteilen sich mit dehnenden Abständen auf die ganze Höhe; alle Säulen sind gleich gebaut, darum bleiben die Zeilen bündig
  const lc = panel.addStack(); lc.layoutVertically(); lc.size = new Size(o.lab, 0); lc.setPadding(o.top, 0, o.rg, 0); lc.addSpacer(o.dh + o.sh);
  for (const r of rows) { lc.addSpacer(); const b = lc.addStack(); b.size = new Size(o.lab, rh); b.layoutHorizontally(); b.centerAlignContent();
    img(b, symImg(SYM[r.k], o.fs), o.fs + 2, o.fs + 2, INK); b.addSpacer(4); const st = rowSite(r);
    // gross: Zeichen der Art + Startplatz; mittel: Kürzel + Startplatz
    txt(b, st ? (o.names ? st : (r.a || '?') + ' ' + st) : o.names ? (X.arts[r.k] || r.k) : (r.a || '?'), o.fs, 'b', INK, { min: st ? 0.55 : 0.65 });
    b.addSpacer() }
  lc.addSpacer();
  const sU = symImg('sunrise.fill', o.sh), sD = symImg('sunset.fill', o.sh);
  for (let i = 0; i < nD; i++) {
    if (i) panel.addSpacer(cg);
    const today = j.days[i] === TODAY, col = panel.addStack(); col.layoutVertically(); col.size = new Size(cw, 0); col.cornerRadius = Math.min(14, cw / 2);
    col.backgroundColor = today ? GLASS2 : COL; col.setPadding(o.top, 0, o.rg, 0);
    const t = col.addStack(); t.size = new Size(cw, o.dh); t.layoutHorizontally(); t.centerAlignContent(); txt(t, dayAbbr(j.days[i]), o.fs, today ? 'h' : 'b', INK, { min: 0.6 });
    const s = col.addStack(); s.size = new Size(cw, o.sh); s.layoutHorizontally(); s.centerAlignContent();
    for (let x = 0; x < 2; x++) { const b = s.addStack(); b.size = new Size(D, o.sh); b.layoutHorizontally(); b.centerAlignContent(); img(b, x ? sD : sU, o.sh + 2, o.sh, INK2); if (!x) s.addSpacer(gap) }
    for (const r of rows) { col.addSpacer(); const b = col.addStack(); b.size = new Size(cw, rh); b.layoutHorizontally(); b.centerAlignContent();
      for (let x = 0; x < 2; x++) { const cc = r.c[2 * i + x] || 'n'; img(b, lamp(cc, D, false), D, D, null, past(j.days[i], x) ? 0.3 : 1); if (!x) b.addSpacer(gap) } }
    col.addSpacer();
  }
  return panel;
}
function legend(w, fs) {
  const l = w.addStack(); l.layoutHorizontally(); l.centerAlignContent();
  ['g', 'y', 'r', 'n'].forEach((c, i) => { img(l, lamp(c, fs + 4, false), fs + 4, fs + 4); l.addSpacer(3); txt(l, X.leg[i], fs, 's', INK2, { min: 0.6 }); if (i < 3) l.addSpacer() });
  return l;
}
function legend2(w, fs) {
  const l = w.addStack(); l.layoutHorizontally(); l.centerAlignContent();
  [['sunrise.fill', 0], ['sunset.fill', 1]].forEach(([s, i]) => { img(l, symImg(s, fs), fs + 4, fs + 2, INK2); l.addSpacer(4); txt(l, X.win[i], fs, 's', INK2); l.addSpacer(14) });
  l.addSpacer();
  return l;
}
function note(w, sym, t, x, big) {
  const st = w.addStack(); st.layoutHorizontally(); st.centerAlignContent();
  if (big !== 'small') { img(st, sym === 'bal' ? balloon() : symImg(sym, 30), big ? 50 : 40, big ? 62 : sym === 'bal' ? 50 : 40, INK2); st.addSpacer(12) }
  const v = st.addStack(); v.layoutVertically();
  let r = v.addStack(); txt(r, t, big === 'small' ? 15 : big ? 18 : 16, 'h', INK, { lines: 2, min: 0.8 }); r.addSpacer(); v.addSpacer(3);
  r = v.addStack(); txt(r, x, big === 'small' ? 12 : 13, 'm', INK2, { lines: big === 'small' ? 4 : 3, min: 0.75 }); r.addSpacer();
  return st;
}

// Tippen: «Beste Chance» und Karten öffnen genau diese Fahrt (Wunsch David 27.12.2026), alles andere die Auswahl. l = R|A|W|E|G
function openUrl(j, k, l) { const u = (j && j.open) || (k ? k.host : HOSTS.www) + '/login.html?r=%2F%23widget'; return l && /%23widget$/.test(u) ? u + '%3D' + l : u }
const KL = { region: 'R', alpen: 'A', weit: 'W', eco: 'E', gas: 'G' };

/* ---------- Widget ---------- */
function build(R, k) {
  const w = new ListWidget(), j = R && R.j, S = famSize(FAM), pad = FAM === 'small' ? 14 : 15;
  sky(w); w.setPadding(pad, pad, pad, pad); w.spacing = 0;
  w.url = openUrl(j, k);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  const IW = S.w - 2 * pad, small = FAM === 'small';
  // Zustände ohne Ampeln
  let state = null;
  if (!k) state = ['key.fill', X.keyT, X.keyX];
  else if (R && R.bad) state = ['exclamationmark.triangle.fill', X.badT, X.badX];
  else if (!j) state = ['wifi.slash', X.offT, X.offX];
  else if (isEmpty(j)) state = j.rows && j.rows.some(r => r.f) ? ['exclamationmark.triangle.fill', X.failT, X.failX] : ['bal', X.emptyT, X.emptyX];
  if (state) {
    header(w, j, R, small); w.addSpacer();
    note(w, state[0], state[1], state[2], small ? 'small' : FAM === 'large' || FAM === 'extraLarge');
    w.addSpacer();
    return w;
  }
  const b = best(j);
  // klein oder nur eine Art: das ganze Widget öffnet die beste Fahrt; gross mit mehreren Arten: nur die Karte «Beste Chance»
  if (b && (small || new Set(j.rows.map(r => r.k)).size === 1)) w.url = openUrl(j, k, KL[b.k]);
  if (small) {
    header(w, j, R, true);
    { const row = b && j.rows.find(r => r.k === b.k) || j.rows[0], t = row ? (X.arts[row.k] || row.k) + (row.s ? ' · ' + labTxt(row.s) : '') : '';
      if (t) { w.addSpacer(3); const pr = w.addStack(); pr.layoutHorizontally(); pr.centerAlignContent(); if (j.loc) { img(pr, symImg('location.fill', 9), 9, 9, INK2); pr.addSpacer(3) } txt(pr, t, 11, 's', INK2, { lines: 2, min: 0.75 }); pr.addSpacer() } } /* iPad quer: kleines Widget nur 136 pt breit → zweizeilig */
    w.addSpacer();
    const hr = w.addStack(); hr.layoutHorizontally(); hr.centerAlignContent();
    if (b) { heroLight(hr, b, 50); hr.addSpacer(4); heroText(hr, b, false) } else { txt(hr, X.emptyT, 14, 'b', INK, { lines: 2 }); hr.addSpacer() }
    w.addSpacer();
    const nD = Math.min(4, j.days.length), mr = w.addStack(); mr.layoutHorizontally(); mr.backgroundColor = GLASS; mr.cornerRadius = 12; mr.setPadding(5, 4, 5, 4);
    const cw = Math.floor((IW - 8) / nD);
    for (let i = 0; i < nD; i++) { const c = mr.addStack(); c.size = new Size(cw, 30); c.layoutVertically(); c.centerAlignContent();
      const t = c.addStack(); t.size = new Size(cw, 12); t.layoutHorizontally(); t.centerAlignContent(); txt(t, dayAbbr(j.days[i]), 10, j.days[i] === TODAY ? 'h' : 's', INK, { min: 0.6 });
      c.addSpacer(2); const l = c.addStack(); l.size = new Size(cw, 15); l.layoutHorizontally(); l.centerAlignContent(); img(l, lamp(dayBest(j, i), 15, false), 15, 15) }
    return w;
  }
  const n = Math.max(1, j.rows.length);
  if (FAM === 'large' || FAM === 'extraLarge') {
    header(w, j, R, false); w.addSpacer(10);
    /* viele Zeilen (David 20.12.2026: 7 Zeilen sprengten das grosse Widget): ohne «Beste Chance»-Karte, Zeilen enger, Schrift kleiner */
    const base = S.h - 2 * pad - 16 - 10 - 16 - 6 - 18 - 11 - 8 - 34 - 10, hero = Math.floor(base - 94) / n >= 26;
    if (hero) {
      const card = w.addStack(); card.layoutHorizontally(); card.centerAlignContent(); card.backgroundColor = GLASS; card.cornerRadius = 20; card.setPadding(10, 10, 10, 12);
      if (b) { card.url = openUrl(j, k, KL[b.k]); heroLight(card, b, 64); card.addSpacer(12); heroText(card, b, true) } else txt(card, X.emptyT, 16, 'b', INK);
      card.addSpacer(); img(card, balloon(), 40, 50, C('#0D1B31', '#FFFFFF', 0.12, 0.16));
      w.addSpacer(10) }
    const rg = 5, avail = base - (hero ? 94 : 0), rh = Math.max(12, Math.min(34, Math.floor(avail / n))), D = Math.max(8, Math.min(22, rh - rg)), fs = Math.max(10, Math.min(13, rh - 4));
    grid(w, j, { w: IW, days: 5, lab: j.rows.some(r => r.i) ? (FAM === 'extraLarge' ? 140 : 96) : 70, D, dh: 18, sh: 11, fs, rg: Math.min(rg, Math.max(2, rh - D)), top: 6, names: true, pad: [8, 8, 8] });
    w.addSpacer(8);
    legend(w, 11); w.addSpacer(5); legend2(w, 11);
    return w;
  }
  // mittel
  header(w, j, R, false); w.addSpacer(7);
  const rg = 3, avail = S.h - 2 * pad - 16 - 7 - 10 - 4 - 15 - 10 - 2 * rg;
  /* zu viele Zeilen für «mittel» (unter 14 pt je Zeile): Startplätze einer Art zu einer Zeile «bester Platz» zusammenfassen */
  const jm = Math.floor(avail / n) < 14 ? fold(j) : j, nm = Math.max(1, jm.rows.length);
  const rh = Math.max(12, Math.min(28, Math.floor(avail / nm))), D = Math.min(20, rh - rg);
  grid(w, jm, { w: IW, days: 5, lab: jm.rows.some(r => r.i) ? 76 : 32, D, dh: 15, sh: 10, fs: 11, rg, top: 4, names: false, pad: [5, 6, 5] });
  return w;
}

const k = await getKey();
const R0 = k ? await load(k) : null, R = R0 && R0.j ? Object.assign({}, R0, { j: onlyRows(R0.j) }) : R0;
// Karte der Möglichkeiten (Wunsch David 20.12.2026): Parameter «K» (z. B. «A K» = Karte der Alpenüberquerung). Das Bild zeichnet der Server
// in der Grösse des Widgets; ohne Netz oder bei Fehler zeigt das Widget wie gewohnt die Ampeln.
function paramMap() { return PTOK.some(t => /^(K|KARTE|MAP)$/i.test(t) || /^[AWEG]K$/i.test(t)) }
function mapKind(j) { const t = PTOK.find(x => /^[AWEG]K?$/i.test(x)); if (t) return t[0].toUpperCase(); const r = j && (j.rows || []).find(x => x.k !== 'region'); return r ? r.a : 'A' }
async function mapWidget(R, k) {
  if (!k || !paramMap() || !R || R.off) return null;
  const S = famSize(FAM), g = FAM === 'small' ? 's' : FAM === 'large' ? 'l' : FAM === 'extraLarge' ? 'xl' : 'm';
  let dark = false; try { dark = Device.isUsingDarkAppearance() } catch (e) {}
  let sc = 2; try { sc = Math.min(3, Math.max(1, Math.round(Device.screenScale()))) } catch (e) {}
  const r = new Request(k.host + '/api/widget?map=' + mapKind(R.j) + '&g=' + g + '&w=' + Math.round(S.w) + '&h=' + Math.round(S.h) + '&t=' + (dark ? 'dark' : 'light') + '&l=' + LANG + '&s=' + sc);
  r.headers = { 'x-bm-widget': k.key }; r.timeoutInterval = 20;
  let im = null; try { im = await r.loadImage() } catch (e) { im = null } if (!im) return null;
  // Bild einpassen statt als Hintergrund strecken: Ist das Widget grösser oder anders geschnitten als erwartet (neue Geräte, neue Widget-Grössen),
  // wurde das Hintergrundbild vergrössert und an den Rändern abgeschnitten (Meldung David 25.12.2026). So bleibt die Karte immer ganz sichtbar.
  const w = new ListWidget(); sky(w); w.setPadding(0, 0, 0, 0); w.addSpacer();
  const im2 = w.addImage(im); im2.applyFittingContentMode(); im2.centerAlignImage(); w.addSpacer();
  w.url = openUrl(R.j, k, mapKind(R.j)); return w;
}
const widget = (await mapWidget(R0, k)) || build(R, k);
if (config.runsInWidget) Script.setWidget(widget); else if (FAM === 'small') await widget.presentSmall(); else if (FAM === 'large') await widget.presentLarge(); else if (FAM === 'extraLarge') await widget.presentExtraLarge(); else await widget.presentMedium();
Script.complete();
