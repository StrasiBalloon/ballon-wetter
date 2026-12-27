/* Balloon Manager – Widget für den Startbildschirm (iPhone: Scriptable, Android: KWGT), Auftrag David 16.12.2026 («Ohne App Store»).
   NUR Ampeln: grün / gelb / rot, grau = keine Daten. Die Ampeln rechnet NICHT das Widget und NICHT diese Schnittstelle, sondern die GitHub-Aktion
   «Widget» (tools/widget.js) mit genau dem Code der App (B.evalWin bzw. die Rechnung des Reiters) und legt sie je Konto ab. Die Schnittstelle liest nur.
   Ablage (KV):
     wgc:<email>  = { kinds:[…], days:N, kh:<sha256 des Schlüssels>|null, kAt, at }   Einstellungen des Widgets
     wgk:<sha>    = { email, at }                                                    Schlüssel → Konto (nur der Hash; der Schlüssel selbst wird nie gespeichert)
     wgd:<email>  = { at, kinds: { <art>: { at, cells:[{ d:'JJJJ-MM-TT', w:'am'|'pm', c:'g'|'y'|'r'|'n', site?, why? }], err?, note? } } }   vorberechnete Ampeln
   Der Schlüssel erlaubt nur das Lesen der Ampeln dieses Kontos – und den Namen des Startplatzes (bzw. «Standort · bei X» für den Ort des Handys) – keine Fahrten, keine E-Mail-Adresse, keine Schreibrechte. */
import { FB, FS } from './widgetfont.js';
import { BASE } from './widgetbase.js';
import { ALP } from './widgetalp.js';
import { EU } from './widgeteu.js';
export const KINDS = ['region', 'alpen', 'weit', 'eco', 'gas'];
/* Art-Kürzel im Widget (gleich in allen Sprachen) */
export const ABBR = { region: 'R', alpen: 'A', weit: 'W', eco: 'E', gas: 'G' };
export const DAYS_MAX = 5, DAYS_DEF = 3;
export const cfgKey = e => 'wgc:' + e, keyKey = h => 'wgk:' + h, datKey = e => 'wgd:' + e;
/* Schlüssel: «bmw_» + 32 Hex-Zeichen (128 bit Zufall) */
export const KEY_RE = /^bmw_[a-f0-9]{32}$/;
export const okCfg = c => {
  c = c && typeof c === 'object' ? c : {};
  const kinds = [...new Set((Array.isArray(c.kinds) ? c.kinds : []).filter(k => KINDS.includes(k)))];
  const days = Math.max(1, Math.min(DAYS_MAX, Math.round(+c.days || DAYS_DEF)));
  /* Startplatz für die Region (Wunsch David 19.12.2026): '' = bester aus allen Startplätzen, 'here' = aktueller Ort des Handys, sonst Kennung eines Startplatzes */
  /* Startplätze je Art fest im Widget (Wunsch David 20.12.2026): sel = { region:[…], alpen:[…], weit:[…], eco:[…], gas:[…] }, je Art höchstens 3;
     jeder gewählte Startplatz bekommt eine eigene Zeile Ampeln. Leer = wie bisher (Region: bester aus allen, sonst Einstellung im Reiter).
     Region kennt zusätzlich 'here' = aktueller Ort des Handys. Ältere Felder (site, sites, asite, asites) werden übernommen. */
  const ids = (v, re, n) => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && re.test(x)))].slice(0, n);
  const RE = /^(here|[\w.:-]{1,60})$/, sel = {}, src = c.sel && typeof c.sel === 'object' ? c.sel : {};
  for (const k of KINDS) { let L = ids(src[k], RE, 3); if (k !== 'region') L = L.filter(x => x !== 'here'); if (L.length) sel[k] = L }
  if (!sel.region) { const L = c.site === 'here' ? ['here'] : ids(c.sites, RE, 3).filter(x => x !== 'here'); if (!L.length && typeof c.site === 'string' && c.site && c.site !== 'here' && RE.test(c.site)) L.push(c.site); if (L.length) sel.region = L }
  if (!sel.alpen) { const L = ids(c.asites, RE, 3).filter(x => x !== 'here'); if (!L.length && typeof c.asite === 'string' && RE.test(c.asite) && c.asite !== 'here') L.push(c.asite); if (L.length) sel.alpen = L }
  const site = (sel.region || []).includes('here') ? 'here' : '';
  return { kinds: kinds.length ? kinds : ['region'], days, site, sel };
};
/* Ort des Handys für «aktueller Ort»: auf 0,02° gerundet (rund 2 km), nur gültige Koordinaten */
export const okLoc = (la, lo) => { la = +la; lo = +lo; if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 85 || Math.abs(lo) > 180 || (la === 0 && lo === 0)) return null;
  const r = v => Math.round(v * 50) / 50; return { lat: r(la), lon: r(lo) } };
const kmBetween = (a, b) => { const R = Math.PI / 180, x = (b.lon - a.lon) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371 };
/* neuen Ort nur speichern, wenn er sich deutlich verschoben hat (> 2,5 km) oder der alte älter als 12 h ist – spart Schreibvorgänge */
export const locMoved = (old, nu, now) => !old || !isFinite(old.lat) || kmBetween(old, nu) > 2.5 || (now || Date.now()) - (old.at || 0) > 12 * 3600e3;
/* Text für den Startplatz einer Zeile (lab aus der Vorberechnung): site = Name, here = Ort des Handys, all = bester aus N Plätzen, multi = mehrere */
export function labTxt(s, X) { if (!s) return ''; if (s.m === 'all') return X.allS(s.c || 0); if (s.m === 'multi') return X.multiS(s.c || 0); if (s.m === 'here') return X.here + (s.n ? ' ' + s.n : ''); return String(s.n || '') }
/* Kopfzeile: ein Startplatz für alle Zeilen → nur der Name; sonst je Zeile «Kürzel Name» */
/* Eine Art im Widget (Wunsch David 20.12.2026): «Alpenüberquerung · Ballonwiese Blaser» – Art ausgeschrieben, dazu der Startplatz */
export function placeLine(j, X) { const A = j && j.rows || []; if (A.length === 1) { const r = A[0], t = labTxt(r.s, X), k = X.kn && X.kn[r.k] || r.k; return t ? k + ' · ' + t : k }
  if (A.every(r => r.k === A[0].k) && A.some(r => r.i)) return X.kn && X.kn[A[0].k] || A[0].k;
  if (A.some(r => r.i)) return '';
  const R = A.filter(r => r.s); if (!R.length) return '';
  const t = R.map(r => labTxt(r.s, X)), same = t.every(x => x === t[0]); return same && R.length === A.length ? t[0] : R.map((r, i) => r.a + ' ' + t[i]).join(' · ') }
/* Beschriftung einer Zeile vorne: bei fest gewählten Startplätzen (r.i) mit Startplatz, damit man sieht, welche Reihe wofür gilt */
export function rowSite(r, X) { if (!r || !r.i || !r.s) return ''; const t = labTxt(r.s, X).replace(/^(Standort|Location|Position) /, ''); return t }
/* Mehrere Widgets mit einem Schlüssel: jedes zeigt nur bestimmte Arten (Kürzel R A W E G, z. B. «A» oder «RA»); gerechnet wird, was im Profil gewählt ist */
export function onlyRows(j, q) { const m = String(q || '').toUpperCase(); if (!j || !/^[RAWEG]{1,5}$/.test(m)) return j; const rows = (j.rows || []).filter(r => m.includes(r.a)); return rows.length ? Object.assign({}, j, { rows }) : j }
/* Datum in einer Zeitzone (JJJJ-MM-TT) */
export const zday = (t, tz) => new Date(t).toLocaleDateString('sv', { timeZone: tz || 'Europe/Zurich' });
/* Ampel aus Stufe und fehlenden Werten – dieselbe Regel wie lamp()/isNd() in app.js (R-03): fehlen Werte und ist die Stufe nicht Rot → grau, nie grün */
export const colorOf = (lv, nd) => lv == null ? 'n' : lv >= 2 ? 'r' : nd && nd.length ? 'n' : lv === 1 ? 'y' : 'g';
/* Rangfolge für «bestes Fenster» in einer Zelle: wie ranked() in den Reitern (tiefste Stufe zuerst), bei gleicher Stufe ohne fehlende Werte zuerst */
export const rankOf = c => ({ g: 0, y: 1, n: 1.5, r: 2 })[c] ?? 3;
/* Art fehlgeschlagen: die Vorberechnung hat einen Fehler abgelegt (nicht «nicht im Paket») – das Widget zeigt dann «in der App öffnen» statt «Noch keine Ampeln» */
export const failed = D => !!(D && D.err && D.err !== 'nicht im Paket');
/* Kompakte Antwort für das Widget: nur die eingestellten Arten und Tage ab heute, je Tag Morgen und Abend. Fehlt eine Zelle → 'n' (grau). */
export function compact(cfg, dat, now, origin) {
  cfg = okCfg(cfg); now = now || Date.now();
  const tz = 'Europe/Zurich', days = []; for (let i = 0; i < cfg.days; i++) days.push(zday(now + i * 864e5, tz));
  const cellsOf = L => { const out = []; for (const d of days) for (const w of ['am', 'pm']) { const x = (L || []).find(c => c.d === d && c.w === w); out.push(x ? x.c : 'n') } return out };
  const K = (dat && dat.kinds) || {}, rows = cfg.kinds.map(k => {
    const D = K[k] || null, cells = cellsOf(D && D.cells);
    return Object.assign({ k, a: ABBR[k], c: cells }, failed(D) ? { f: 1 } : {}, D && D.lab ? { s: D.lab } : {});
  });
  /* je gewählten Startplatz eine eigene Zeile (D.sub aus der Vorberechnung) */
  for (let i = rows.length - 1; i >= 0; i--) { const r = rows[i], D = dat && dat.kinds && dat.kinds[r.k];
    if (!D || !Array.isArray(D.sub) || D.sub.length < 2) continue;
    const sub = D.sub.map(x => Object.assign({ k: r.k, a: r.a, c: cellsOf(x.cells), s: x.lab || { m: 'site', n: x.n || '' }, i: x.id }, x.err ? { f: 1 } : {}));
    rows.splice(i, 1, ...sub) }
  return Object.assign({ v: 1, at: dat && dat.at || 0, days, w: ['am', 'pm'], rows, open: (origin || '') + '/login.html?r=%2F%23widget' }, cfg.site === 'here' ? { loc: 1 } : {});
}
/* Liste für die Auswahl in der App (#widget): alle Zellen mit Startplatz, Grund und Stand – nur für die angemeldete Person selbst */
export function choices(cfg, dat, now) {
  cfg = okCfg(cfg); now = now || Date.now();
  const days = []; for (let i = 0; i < cfg.days; i++) days.push(zday(now + i * 864e5));
  const K = (dat && dat.kinds) || {}, out = [];
  for (const k of cfg.kinds) { const D0 = K[k] || null;
    /* fest gewählte Startplätze (D.sub): je Startplatz eine eigene Gruppe, damit jede Zeile des Widgets antippbar ist (David 20.12.2026) */
    const G = D0 && Array.isArray(D0.sub) && D0.sub.length > 1 ? D0.sub.map(x => Object.assign({ at: D0.at, note: D0.note }, x)) : [D0];
    for (const D of G) { const gid = D && D0 && D0.sub && D0.sub.length > 1 ? String(D.id || '') : '', gn = gid ? String(D.lab && D.lab.n || D.n || gid) : '';
    for (const d of days) for (const w of ['am', 'pm']) { const x = D && D.cells ? D.cells.find(c => c.d === d && c.w === w) : null;
      out.push({ k, gid, gn, d, w, c: x ? x.c : 'n', site: x && x.site || null, sid: x && x.sid || null, t0: x && x.t0 || null, why: x ? x.why || '' : (D && D.err ? D.err : D ? 'keine Fahrt in diesem Fenster' : 'noch nicht gerechnet'), at: D && D.at || (dat && dat.at) || 0, note: D && D.note || '', err: D && D.err || '' }) } } }
  return out;
}


/* ---------- Bild (PNG) für Android/KWGT – gleiches Bild wie das iPhone-Widget (widget/balloon-manager-widget.js) ----------
   Himmelsverlauf nach Tageszeit (Zürich), Glasflächen, leuchtende Ampeln mit Schein und Glanz, Schrift Inter (lib/widgetfont.js, als Vielecke),
   Grössen s (170×170), m (364×170), l (364×382) Punkte, Massstab 1–3 (Standard 2). Ohne Bibliothek: eigene Rasterung mit Kantenglättung,
   PNG-Kodierung mit CompressionStream (in Workers und Node vorhanden). Warum kein SVG: KWGT lädt Bilder aus einer Adresse nur als Rastergrafik. */
export const DAYN = { de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], fr: ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'] };
export const WINN = { de: ['Morgen', 'Abend'], en: ['Morning', 'Evening'], fr: ['Matin', 'Soir'] };
const PTX = {
  de: { sea: k => k + ' km über Meer', nr: 'bei', noMap: 'Noch keine Fahrten für die Karte – folgen nach der nächsten Vorberechnung', kn: { region: 'Region', alpen: 'Alpenüberquerung', weit: 'Weitfahrt', eco: 'Eco Flight', gas: 'Gasballon' }, here: 'Standort', allS: c => 'Bester von ' + c + ' Startplätzen', multiS: c => c + ' Startplätze', today: 'Heute', best: 'Beste Chance', none: 'Keine Chance', soon: 'in den nächsten Tagen', stand: 'Stand', arts: { region: 'Region', alpen: 'Alpen', weit: 'Weit', eco: 'Eco', gas: 'Gas' }, leg: ['Gut', 'Knapp', 'Nein', 'Keine Daten'], emptyT: 'Noch keine Ampeln', emptyX: ['Ampeln folgen nach der', 'ersten Vorberechnung.'], failT: 'Ampeln konnten nicht', failX: ['berechnet werden –', 'in der App öffnen.'], when: (d, w) => d + ' ' + w },
  en: { sea: k => k + ' km over sea', nr: 'near', noMap: 'No flights for the map yet – they follow with the next pre-calculation', kn: { region: 'Region', alpen: 'Alps crossing', weit: 'Distance flight', eco: 'Eco flight', gas: 'Gas balloon' }, here: 'Location', allS: c => 'Best of ' + c + ' sites', multiS: c => c + ' sites', today: 'Today', best: 'Best chance', none: 'No chance', soon: 'in the coming days', stand: 'As of', arts: { region: 'Region', alpen: 'Alps', weit: 'Distance', eco: 'Eco', gas: 'Gas' }, leg: ['Go', 'Marginal', 'No-go', 'No data'], emptyT: 'No lights yet', emptyX: ['Lights follow after the', 'first pre-calculation.'], failT: 'Lights could not', failX: ['be calculated –', 'open the app.'], when: (d, w) => d + ' ' + w.toLowerCase() },
  fr: { sea: k => k + ' km sur mer', nr: 'près de', noMap: 'Pas encore de vols pour la carte – ils suivent au prochain calcul', kn: { region: 'Région', alpen: 'Traversée des Alpes', weit: 'Vol de distance', eco: 'Vol éco', gas: 'Ballon à gaz' }, here: 'Position', allS: c => 'Meilleur de ' + c + ' sites', multiS: c => c + ' sites', today: 'Auj.', best: 'Meilleure chance', none: 'Aucune chance', soon: 'les prochains jours', stand: 'État', arts: { region: 'Région', alpen: 'Alpes', weit: 'Distance', eco: 'Eco', gas: 'Gaz' }, leg: ['Bon', 'Limite', 'Non', 'Sans données'], emptyT: 'Pas encore de feux', emptyX: ['Les feux suivent après', 'le premier calcul.'], failT: 'Feux non calculés', failX: ['Ouvrir l’app pour', 'voir la raison.'], when: (d, w) => d + ' ' + w.toLowerCase() }
};
export const COL = { g: ['#2FD27E', '#0E8F4E'], y: ['#FFC83D', '#C98A00'], r: ['#FF5A5F', '#B8232B'], n: ['#A3ACBA', '#6E7889'] };
const SKYP = {
  dawn: { l: ['#9DB7EC', '#E9C3CF', '#FFE2C6'], d: ['#141C45', '#4A2D63', '#9A4E5E'] },
  day: { l: ['#5DA6F2', '#97C8F7', '#DDEFFF'], d: ['#08244F', '#123F78', '#1F5E9C'] },
  dusk: { l: ['#7F98DA', '#E7A9A7', '#FFCF9F'], d: ['#0D1435', '#3F2152', '#8E3E3A'] },
  night: { l: ['#C5CFE8', '#D9DFF0', '#EEF1F9'], d: ['#030817', '#091532', '#14264D'] }
};
const RANKP = { g: 0, y: 1, n: 1.5, r: 2 }, ORDERP = KINDS;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/* Zeit in Zürich */
let ZF = null; const ZM = new Map();
function zoned(t) { t = Math.floor(t / 60000) * 60000; const m = ZM.get(t); if (m) return m; if (ZM.size > 64) ZM.clear();
  ZF = ZF || new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset' });
  const p = {}; for (const x of ZF.formatToParts(new Date(t))) p[x.type] = x.value;
  const r = { d: p.year + '-' + p.month + '-' + p.day, h: +p.hour + +p.minute / 60, hm: p.hour + ':' + p.minute, dst: /\+2/.test(p.timeZoneName || '') }; ZM.set(t, r); return r }
export function skyPhase(t) {
  const z = zoned(t), y = +z.d.slice(0, 4), doy = Math.round((Date.parse(z.d + 'T12:00:00Z') - Date.UTC(y, 0, 0)) / 864e5), len = 12.2 + 3.7 * Math.cos(2 * Math.PI * (doy - 172) / 365);
  const noon = 12.5 + (z.dst ? 1 : 0), up = noon - len / 2, dn = noon + len / 2, h = z.h;
  return h >= up - 1 && h < up + 1.5 ? 'dawn' : h >= up + 1.5 && h < dn - 1.5 ? 'day' : h >= dn - 1.5 && h < dn + 1 ? 'dusk' : 'night';
}
/* Leinwand: vormultiplizierte Farben als Float */
class Cv {
  constructor(w, h, S) { this.S = S; this.W = Math.round(w * S); this.H = Math.round(h * S); this.px = new Float32Array(this.W * this.H * 4) }
  put(i, c, a) { if (a <= 0) return; if (a > 1) a = 1; const p = this.px, k = i * 4, q = 1 - a; p[k] = c[0] * a + p[k] * q; p[k + 1] = c[1] * a + p[k + 1] * q; p[k + 2] = c[2] * a + p[k + 2] * q; p[k + 3] = a + p[k + 3] * q }
  /* Fläche über eine Abstandsfunktion (in Pixeln, negativ = innen), Farbe je Pixel möglich */
  sdf(x0, y0, x1, y1, f, col) { const S = this.S; x0 = Math.max(0, Math.floor(x0 * S)); y0 = Math.max(0, Math.floor(y0 * S)); x1 = Math.min(this.W, Math.ceil(x1 * S)); y1 = Math.min(this.H, Math.ceil(y1 * S));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const r = f((x + 0.5) / S, (y + 0.5) / S); if (!r) continue; this.put(y * this.W + x, r[0] || col, r[1]) } }
  rrect(x, y, w, h, rad, col, a) { const c = rgb(col), S = this.S, W = this.W, X0 = Math.max(0, Math.floor(x * S)), Y0 = Math.max(0, Math.floor(y * S)), X1 = Math.min(W, Math.ceil((x + w) * S)), Y1 = Math.min(this.H, Math.ceil((y + h) * S)), cx = x + w / 2, cy = y + h / 2, ix = w / 2 - rad, iy = h / 2 - rad;
    for (let Y = Y0; Y < Y1; Y++) { const py = (Y + 0.5) / S, qy = Math.abs(py - cy) - iy;
      for (let X = X0; X < X1; X++) { const px = (X + 0.5) / S, qx = Math.abs(px - cx) - ix; let v;
        if (qx <= 0 && qy <= 0) { const e = Math.min(-qx, -qy); v = e * S > rad * S - 0.5 ? 1 : Math.min(1, Math.max(0, 0.5 - (Math.max(qx, qy) - rad) * S)) }
        else { const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad; v = Math.min(1, Math.max(0, 0.5 - d * S)) }
        if (v > 0) this.put(Y * W + X, c, v * a) } } }
  /* Vieleck mit Kantenglättung (Nicht-Null-Regel, 5 Unterzeilen, waagrecht genau), Punkte in Pixeln */
  poly(cs, col, a) { const c = rgb(col), W = this.W, SUB = 5; let ymin = 1e9, ymax = -1e9, xmin = 1e9, xmax = -1e9; const E = [];
    for (const p of cs) for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, x0 = p[i], y0 = p[i + 1], x1 = p[j], y1 = p[j + 1]; if (y0 === y1) continue; E.push([x0, y0, x1, y1, y1 > y0 ? 1 : -1]); ymin = Math.min(ymin, y0, y1); ymax = Math.max(ymax, y0, y1); xmin = Math.min(xmin, x0, x1); xmax = Math.max(xmax, x0, x1) }
    if (!E.length) return; const Y0 = Math.max(0, Math.floor(ymin)), Y1 = Math.min(this.H, Math.ceil(ymax)), X0 = Math.max(0, Math.floor(xmin)), X1 = Math.min(W, Math.ceil(xmax) + 1); if (X1 <= X0 || Y1 <= Y0) return; const acc = new Float32Array(X1 - X0 + 1);
    for (let Y = Y0; Y < Y1; Y++) { acc.fill(0);
      for (let s = 0; s < SUB; s++) { const sy = Y + (s + 0.5) / SUB, X = [];
        for (const e of E) { const lo = Math.min(e[1], e[3]), hi = Math.max(e[1], e[3]); if (sy < lo || sy >= hi) continue; X.push([e[0] + (sy - e[1]) * (e[2] - e[0]) / (e[3] - e[1]), e[4]]) }
        X.sort((p, q) => p[0] - q[0]); let w = 0;
        for (let i = 0; i < X.length - 1; i++) { w += X[i][1]; if (!w) continue; let a0 = Math.max(X0, X[i][0]), a1 = Math.min(X1, X[i + 1][0]); if (a1 <= a0) continue;
          let ia = Math.floor(a0), ib = Math.floor(a1); if (ia === ib) { acc[ia - X0] += (a1 - a0) / SUB; continue }
          acc[ia - X0] += (ia + 1 - a0) / SUB; for (let k = ia + 1; k < ib; k++) acc[k - X0] += 1 / SUB; if (ib < X1) acc[ib - X0] += (a1 - ib) / SUB } }
      for (let x = X0; x < X1; x++) { const v = acc[x - X0]; if (v > 0.002) this.put(Y * W + x, c, Math.min(1, v) * a) } } }
  async png() { const W = this.W, H = this.H, raw = new Uint8Array(H * (W * 4 + 1)), p = this.px;
    for (let y = 0; y < H; y++) { const o = y * (W * 4 + 1); raw[o] = 0; for (let x = 0; x < W; x++) { const k = (y * W + x) * 4, a = p[k + 3], q = o + 1 + x * 4;
      if (a > 0) { raw[q] = Math.round(Math.min(1, p[k] / a) * 255); raw[q + 1] = Math.round(Math.min(1, p[k + 1] / a) * 255); raw[q + 2] = Math.round(Math.min(1, p[k + 2] / a) * 255); raw[q + 3] = Math.round(Math.min(1, a) * 255) } } }
    /* Zeilenfilter «Sub» (Unterschied zum linken Nachbarn): Kartenbilder werden damit deutlich kleiner */
    if (this.fil) for (let i = 0; i < raw.length; i++) if (i % (W * 4 + 1)) raw[i] = raw[i] > 250 ? 255 : raw[i] & 252;
    if (this.fil) for (let y = 0; y < H; y++) { const o = y * (W * 4 + 1); raw[o] = 1; for (let i = W * 4; i > 4; i--) raw[o + i] = (raw[o + i] - raw[o + i - 4]) & 255 }
    const ih = new Uint8Array(13), dv = new DataView(ih.buffer); dv.setUint32(0, W); dv.setUint32(4, H); ih[8] = 8; ih[9] = 6;
    const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
    const out = new Uint8Array(parts.reduce((a, q) => a + q.length, 0)); let off = 0; for (const q of parts) { out.set(q, off); off += q.length } return out }
}
/* Schrift */
const GC = new Map();
function gl(F, ch) { const id = (F === FB ? 'b' : 's') + ch; if (GC.has(id)) return GC.get(id); const s = F[ch] || F[ch.normalize('NFD')[0]] || F['?'], d = i => (s.charCodeAt(i) - 35) * 90 + s.charCodeAt(i + 1) - 35 - 2000;
  const adv = d(0), cs = s.length > 2 ? s.slice(2).split('~').map(c => { const a = []; for (let i = 0; i < c.length; i += 2) a.push((c.charCodeAt(i) - 35) * 90 + c.charCodeAt(i + 1) - 35 - 2000); return a }) : [];
  const g = { adv, cs }; GC.set(id, g); return g }
const tw = (s, size, F) => [...String(s)].reduce((a, ch) => a + gl(F, ch).adv, 0) * size / 1000;
function text(cv, s, x, y, size, F, col, a, al, maxW) {
  /* y = Grundlinie (pt); al: 'l' | 'c' | 'r'; passt der Text nicht, wird er bis 70 % verkleinert */
  let w = tw(s, size, F); if (maxW && w > maxW) { size = Math.max(size * 0.7, size * maxW / w); w = tw(s, size, F) }
  let cx = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x; const S = cv.S, cs = [];
  for (const ch of String(s)) { const g = gl(F, ch); for (const c of g.cs) { const p = []; for (let i = 0; i < c.length; i += 2) p.push((cx + c[i] * size / 1000) * S, (y - c[i + 1] * size / 1000) * S); cs.push(p) } cx += g.adv * size / 1000 }
  if (cs.length) cv.poly(cs, col, a == null ? 1 : a); return w }
/* Formen (pt) */
const circ = (cx, cy, r, n = 28, rev) => { const p = []; for (let i = 0; i < n; i++) { const t = (rev ? -1 : 1) * i / n * 2 * Math.PI; p.push(cx + r * Math.cos(t), cy + r * Math.sin(t)) } return p };
function shape(cv, cs, col, a) { cv.poly(cs.map(c => c.map(v => v * cv.S)), col, a) }
function balloonShape(cv, x, y, w, col, a) { /* Heissluftballon, 100 × 124 Einheiten */
  const k = w / 100, P = (u, v) => [x + u * k, y + v * k], bez = (p0, c1, c2, p1, n = 10) => { const o = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push(u ** 3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p1[0], u ** 3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p1[1]) } return o };
  const env = [...P(50, 3), ...bez(P(50, 3), P(77, 3), P(97, 19), P(97, 42)), ...bez(P(97, 42), P(97, 64), P(74, 77), P(62, 90)), ...P(38, 90), ...bez(P(38, 90), P(26, 77), P(3, 64), P(3, 42)), ...bez(P(3, 42), P(3, 19), P(23, 3), P(50, 3))];
  const rect = (u, v, ww, hh) => [...P(u, v), ...P(u + ww, v), ...P(u + ww, v + hh), ...P(u, v + hh)];
  shape(cv, [env, rect(39, 104, 22, 17), rect(39.5, 90, 3, 14), rect(57.5, 90, 3, 14), rect(48.6, 90, 2.8, 14)], col, a) }
function sunIcon(cv, cx, cy, s, up, col, a) { /* Sonne am Horizont mit Pfeil (auf = Morgen, ab = Abend), s = Höhe */
  const r = s * 0.34, hz = cy + s * 0.32, half = []; for (let i = 0; i <= 14; i++) { const t = Math.PI + i / 14 * Math.PI; half.push(cx + r * Math.cos(t), hz - 0.6 + r * Math.sin(t)) }
  const bar = [cx - s * 0.5, hz, cx + s * 0.5, hz, cx + s * 0.5, hz + s * 0.11, cx - s * 0.5, hz + s * 0.11], ty = cy - s * 0.5, aw = s * 0.2;
  const arr = up ? [cx, ty, cx + aw, ty + aw, cx - aw, ty + aw] : [cx, ty + aw * 1.2, cx + aw, ty + aw * 0.2, cx - aw, ty + aw * 0.2];
  shape(cv, [half, bar, arr], col, a) }
function artIcon(cv, k, cx, cy, s, col, a) { /* weisse Symbole in der grossen Ampel und vor den Zeilen */
  const h = s / 2;
  if (k === 'region') { const pin = [], r = h * 0.6, py = cy - h * 0.22; for (let i = 0; i <= 24; i++) { const t = (-38 + i / 24 * 256) * Math.PI / 180; pin.push(cx + r * Math.cos(t), py - r * Math.sin(t)) } pin.push(cx, cy + h * 0.85); shape(cv, [pin, circ(cx, py, r * 0.4, 16)], col, a) }
  else if (k === 'alpen') shape(cv, [[cx - h, cy + h * 0.7, cx - h * 0.25, cy - h * 0.65, cx + h * 0.15, cy + h * 0.05, cx + h * 0.4, cy - h * 0.3, cx + h, cy + h * 0.7]], col, a);
  else if (k === 'weit') { const t = h * 0.2; shape(cv, [[cx - h * 0.75 - t * 0.7, cy + h * 0.75 - t * 0.7, cx + h * 0.35 - t * 0.7, cy - h * 0.35 - t * 0.7, cx + h * 0.35 + t * 0.7, cy - h * 0.35 + t * 0.7, cx - h * 0.75 + t * 0.7, cy + h * 0.75 + t * 0.7], [cx - h * 0.2, cy - h * 0.8, cx + h * 0.8, cy - h * 0.8, cx + h * 0.8, cy + h * 0.2]], col, a) }
  else if (k === 'eco') { const lf = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 2 * Math.PI, ex = h * 0.95 * Math.cos(t), ey = h * 0.48 * Math.sin(t); lf.push(cx + (ex - ey) * 0.7071, cy + (-ex - ey) * 0.7071 * -1) } shape(cv, [lf], col, a) }
  else if (k === 'gas') shape(cv, [circ(cx, cy - h * 0.15, h * 0.68, 24), [cx - h * 0.16, cy + h * 0.6, cx + h * 0.16, cy + h * 0.6, cx, cy + h * 0.85]], col, a);
  else if (k === 'x') { const t = h * 0.17, l = h * 0.62; for (const sg of [1, -1]) shape(cv, [[cx - l - t * sg, cy - l * sg + t, cx - l + t * sg, cy - l * sg - t, cx + l + t * sg, cy + l * sg - t, cx + l - t * sg, cy + l * sg + t]], col, a) }
  else shape(cv, [circ(cx, cy, h * 0.5)], col, a) }
/* leuchtende Ampel: Kern d (pt), Schein bis g × d */
function lampP(cv, c, cx, cy, d, glow, op) {
  const L = COL[c] || COL.n, grey = !COL[c] || c === 'n', c0 = rgb(L[0]), c1 = rgb(L[1]), hi = mixc(c0, [1, 1, 1], 0.4), R = d / 2, G = grey ? R : R * (glow || 1.45), o = op == null ? 1 : op, S = cv.S, W = cv.W;
  const X0 = Math.max(0, Math.floor((cx - G) * S)), X1 = Math.min(W, Math.ceil((cx + G) * S)), Y0 = Math.max(0, Math.floor((cy - G) * S)), Y1 = Math.min(cv.H, Math.ceil((cy + G) * S)), col = [0, 0, 0], base = grey ? 0.55 : 1, ga = grey ? 0.18 : 0.28;
  for (let Y = Y0; Y < Y1; Y++) { const y = (Y + 0.5) / S;
    for (let X = X0; X < X1; X++) { const x = (X + 0.5) / S, r = Math.hypot(x - cx, y - cy); if (r > G) continue;
      if (r > R) { if (grey) continue; const t = (r - R) / (G - R); cv.put(Y * W + X, c0, 0.16 * (1 - t) * (1 - t) * o); continue }
      const t3 = Math.pow(r / R, 3) * 0.9; for (let i = 0; i < 3; i++) col[i] = c0[i] + (c1[i] - c0[i]) * t3;
      const by = (y - (cy + R * 0.32)) / (R * 0.55), bx = (x - cx) / (R * 0.75), b = 1 - (bx * bx + by * by); if (b > 0) for (let i = 0; i < 3; i++) col[i] += (hi[i] - col[i]) * b * 0.22;
      const gy = (y - (cy - R * 0.42)) / (R * 0.34), gx = (x - cx) / (R * 0.62), g = 1 - (gx * gx + gy * gy); if (g > 0) { const k = Math.min(1, g * 2.2) * ga; for (let i = 0; i < 3; i++) col[i] += (1 - col[i]) * k }
      const e = Math.min(1, Math.max(0, (R - r) * S + 0.5)); cv.put(Y * W + X, col, e * base * o) } } }
/* Schlüssel für den Bild-Zwischenspeicher: alles, was das Bild ändert (ohne Widget-Schlüssel und ohne Konto) */
export function pngKey(j, o, now) { const z = zoned(now); return JSON.stringify([j.days, (j.rows || []).map(r => [r.k, r.a, r.c, r.s || 0, r.i || 0]), j.at ? zoned(j.at).hm : 0, skyPhase(now), z.d, z.h >= 11, z.h >= 21, o.lang || '', o.theme || '', o.size || '', o.scale || '']) }
function pastP(t, d, wi) { const z = zoned(t); if (d < z.d) return true; if (d > z.d) return false; return wi === 0 ? z.h >= 11 : z.h >= 21 }
/* Himmel mit runden Ecken (ausserhalb durchsichtig) */
function sky(cv, W, H, S, now, dark) {
  const P = SKYP[skyPhase(now)][dark ? 'd' : 'l'].map(rgb);
  { const px = cv.px, WW = cv.W, rad = 22, den = 0.7 * W + H;
    for (let Y = 0; Y < cv.H; Y++) { const y = (Y + 0.5) / S, qy = Math.abs(y - H / 2) - H / 2 + rad;
      for (let X = 0; X < WW; X++) { const x = (X + 0.5) / S, t = Math.max(0, Math.min(1, ((x - 0.15 * W) * 0.7 + y) / den)), A = t < 0.55 ? P[0] : P[1], B = t < 0.55 ? P[1] : P[2], u = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
        let v = 1; const qx = Math.abs(x - W / 2) - W / 2 + rad; if (qx > 0 && qy > 0) v = Math.min(1, Math.max(0, 0.5 - (Math.hypot(qx, qy) - rad) * S));
        const k = (Y * WW + X) * 4; px[k] = (A[0] + (B[0] - A[0]) * u) * v; px[k + 1] = (A[1] + (B[1] - A[1]) * u) * v; px[k + 2] = (A[2] + (B[2] - A[2]) * u) * v; px[k + 3] = v } } }
}
export async function png(j, o) {
  o = o || {}; const lang = PTX[o.lang] ? o.lang : 'de', X = PTX[lang], dark = o.theme !== 'light', S = Math.max(1, Math.min(3, Math.round(+o.scale || 2))), now = o.now || Date.now();
  const g = { s: 's', small: 's', l: 'l', large: 'l' }[o.size] || 'm', W = g === 's' ? 170 : 364, H = g === 'l' ? 382 : 170, cv = new Cv(W, H, S);
  const INK = dark ? '#FFFFFF' : '#0D1B31', a2 = dark ? 0.74 : 0.64, a3 = dark ? 0.5 : 0.42, glassA = dark ? 0.1 : 0.42, glass2A = dark ? 0.2 : 0.78, colA = dark ? 0.06 : 0.3;
  sky(cv, W, H, S, now, dark);
  const pad = g === 's' ? 14 : 15, rows = (j.rows || []).slice().sort((a, b) => ORDERP.indexOf(a.k) - ORDERP.indexOf(b.k)), today = zoned(now).d;
  const dayAbbr = d => DAYN[lang][new Date(d + 'T12:00:00Z').getUTCDay()], dayName = d => d === today ? X.today : dayAbbr(d);
  /* Kopf */
  balloonShape(cv, pad, pad, g === 's' ? 13 : 12, INK, 1);
  /* Kopf: Startplatz statt «Balloon Manager», sobald die Vorberechnung ihn liefert (Wunsch David 19.12.2026); Ballon-Zeichen bleibt */
  { const pl = placeLine(j, X), st = j.at ? X.stand + ' ' + zoned(j.at).hm : '', sw = st ? tw(st, g === 's' ? 10 : 11, FS) + 8 : 0, x0 = pad + 18, mw = W - pad - sw - x0;
    if (pl) { const fz = g === 's' ? 11 : 13; let t = pl; while (t.length > 4 && tw(t, fz * 0.7, FB) > mw) t = t.slice(0, -2).trimEnd() + '…', t = t.replace(/……$/, '…'); text(cv, t, x0, pad + 12, fz, FB, INK, 1, 'l', mw) }
    else if (g !== 's') text(cv, 'Balloon Manager', x0, pad + 12, 13, FB, INK, 1, 'l');
    if (st) text(cv, st, W - pad, pad + 11.5, g === 's' ? 10 : 11, FS, INK, a2, 'r') }
  const empty = !rows.length || rows.every(r => r.c.every(c => !c || c === 'n'));
  if (empty) { const cy = H / 2 + 6, fl = rows.some(r => r.f), eT = fl ? X.failT : X.emptyT, eX = fl ? X.failX : X.emptyX; if (g !== 's') { balloonShape(cv, pad + 4, cy - 30, 44, INK, a2) } const tx = g === 's' ? pad : pad + 64;
    text(cv, eT, tx, cy - 4, g === 's' ? 15 : 17, FB, INK, 1, 'l', W - tx - pad); eX.forEach((l, i) => text(cv, l, tx, cy + 15 + i * 16, g === 's' ? 12 : 13, FS, INK, a2, 'l', W - tx - pad)); return cv.png() }
  /* beste Chance */
  let b = null; for (let di = 0; di < j.days.length; di++) for (let wi = 0; wi < 2; wi++) for (const r of rows) { const c = r.c[2 * di + wi] || 'n'; if (c === 'n' || pastP(now, j.days[di], wi)) continue; if (!b || RANKP[c] < RANKP[b.c]) b = { k: r.k, d: j.days[di], wi, c } }
  const hero = (x, cy, d, big) => { if (!b) return; lampP(cv, b.c, x + d / 2, cy, d * 0.66, 1.3); artIcon(cv, b.c === 'r' ? 'x' : b.k, x + d / 2, cy, d * 0.26, '#FFFFFF', 0.96); const tx = x + d + (big ? 10 : 4), mw = W - tx - pad - (big ? 60 : 0);
    text(cv, b.c === 'r' ? X.none : X.best, tx, cy - (big ? 15 : 13), big ? 12 : 11, FS, INK, a2, 'l', mw);
    if (b.c === 'r') text(cv, X.soon, tx, cy + 6, big ? 17 : 13, FB, INK, 1, 'l', mw);
    else { text(cv, X.arts[b.k] || b.k, tx, cy + (big ? 9 : 7), big ? 24 : 19, FB, INK, 1, 'l', mw); text(cv, X.when(dayName(b.d), WINN[lang][b.wi]), tx, cy + (big ? 28 : 24), big ? 15 : 13, FS, INK, 1, 'l', mw) } };
  if (g === 's') {
    hero(pad - 2, 74, 54, false);
    const nD = Math.min(4, j.days.length), y0 = H - pad - 40, cw = (W - 2 * pad - 8) / nD; cv.rrect(pad, y0, W - 2 * pad, 40, 12, '#FFFFFF', glassA);
    for (let i = 0; i < nD; i++) { const cx = pad + 4 + cw * (i + 0.5); text(cv, dayAbbr(j.days[i]), cx, y0 + 16, 10, FB, INK, 1, 'c', cw - 2);
      let c = null; for (const r of rows) for (let wi = 0; wi < 2; wi++) { if (pastP(now, j.days[i], wi)) continue; const x = r.c[2 * i + wi] || 'n'; if (c == null || RANKP[x] < RANKP[c]) c = x } lampP(cv, c || 'n', cx, y0 + 28, 10.5, 1.12) }
    return cv.png() }
  /* Raster (mittel, gross) */
  const big = g === 'l', n = Math.max(1, rows.length); let top = pad + 16 + (big ? 10 : 7);
  if (big) { cv.rrect(pad, top, W - 2 * pad, 84, 20, '#FFFFFF', glassA); hero(pad + 10, top + 42, 64, true); balloonShape(cv, W - pad - 52, top + 17, 40, INK, dark ? 0.16 : 0.12); top += 94 }
  const hasS = rows.some(r => r.i), lab = big ? (hasS ? 104 : 72) : (hasS ? 78 : 32), nD = Math.min(5, j.days.length), pp = big ? 8 : 6, ptop = big ? 8 : 5, dh = big ? 18 : 15, sh = big ? 11 : 10, rg = big ? 5 : 3, ctop = big ? 6 : 4;
  const ph = big ? H - pad - 34 - 8 - top : H - pad - top, avail = ph - 2 * ptop - ctop - dh - sh - 2 * rg, D = Math.max(9, Math.min(big ? 22 : 20, Math.floor(avail / n) - rg));
  const inner = W - 2 * pad - 2 * pp, colW = Math.floor((inner - lab) / nD), cg = 3, cw = colW - cg, gap = Math.max(2, Math.min(5, cw - 2 * D - 8));
  cv.rrect(pad, top, W - 2 * pad, ph, 16, '#FFFFFF', glassA);
  const fs = big ? 13 : 11, ry0 = top + ptop + ctop + dh + sh, ry1 = top + ph - ptop - rg, gR = (ry1 - ry0 - n * D) / (n + 1), rowY = ri => ry0 + gR * (ri + 1) + D * ri + D / 2, x0 = pad + pp + lab;
  rows.forEach((r, ri) => { const cy = rowY(ri), st = rowSite(r, X), tx = pad + pp + fs + 6, mw = lab - fs - 8; artIcon(cv, r.k, pad + pp + fs / 2 + 1, cy, fs + 2, INK, 1);
    if (st) { const pre = big ? '' : r.a + ' '; let t = st; while (t.length > 3 && tw(pre + t, fs * 0.7, FB) > mw) t = t.slice(0, -2).trimEnd() + '…', t = t.replace(/……$/, '…'); text(cv, pre + t, tx, cy + fs * 0.36, fs, FB, INK, 1, 'l', mw) }
    else text(cv, big ? (X.arts[r.k] || r.k) : r.a || '?', tx, cy + fs * 0.36, fs, FB, INK, 1, 'l', mw) });
  for (let i = 0; i < nD; i++) { const isT = j.days[i] === today, ccx = x0 + i * colW + cw / 2;
    cv.rrect(x0 + i * colW, top + ptop, cw, ph - 2 * ptop, Math.min(14, cw / 2), '#FFFFFF', isT ? glass2A : colA);
    text(cv, dayAbbr(j.days[i]), ccx, top + ptop + ctop + dh * 0.78, fs, FB, INK, 1, 'c', cw - 4);
    const l0 = ccx - gap / 2 - D / 2, l1 = ccx + gap / 2 + D / 2, sy = top + ptop + ctop + dh + sh / 2; sunIcon(cv, l0, sy, sh, true, INK, a2); sunIcon(cv, l1, sy, sh, false, INK, a2);
    rows.forEach((r, ri) => { const cy = rowY(ri); for (let x = 0; x < 2; x++) lampP(cv, r.c[2 * i + x] || 'n', x ? l1 : l0, cy, D * 0.8, 1.12, pastP(now, j.days[i], x) ? 0.3 : 1) }) }
  if (big) { const ly = H - pad - 26; ['g', 'y', 'r', 'n'].forEach((c, i) => { const lx = pad + i * (W - 2 * pad) / 4; lampP(cv, c, lx + 6, ly, 10, 1.1); text(cv, X.leg[i], lx + 15, ly + 4, 11, FS, INK, a2, 'l', (W - 2 * pad) / 4 - 18) });
    const ly2 = H - pad - 6; let lx = pad; [0, 1].forEach(i => { sunIcon(cv, lx + 6, ly2 - 3, 11, i === 0, INK, a2); lx += 15 + text(cv, WINN[lang][i], lx + 15, ly2 + 1, 11, FS, INK, a2, 'l') + 14 }) }
  return cv.png();
}
function crc32(b) { let c, t = crc32.t; if (!t) { t = crc32.t = new Uint32Array(256); for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } } c = 0xffffffff; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
async function deflate(u8) { const cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()) }
function chunk(type, data) { const o = new Uint8Array(12 + data.length), dv = new DataView(o.buffer); dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(data, 8); dv.setUint32(8 + data.length, crc32(o.subarray(4, 8 + data.length))); return o }

/* ---------- Karte der Möglichkeiten (Wunsch David 20.12.2026) ----------
   Für eine Art (Alpen, Weit, Eco, Gas): je Fenster der kommenden Tage die beste Fahrt als Linie in der Farbe ihrer Ampel, die beste Chance dick mit
   Landepunkt, dazu Startort, Seen, Gletscher, Grenzen und grössere Orte (Natural Earth, lib/widgetbase.js). Daten: wgd:<email>.kinds[k].map aus der Vorberechnung. */
const MAPC = { g: '#2DB54B', y: '#E8B300', r: '#E0443A', n: '#9AA0A6' }, RANKM = { g: 0, y: 1, r: 2, n: 3 };
export const MAPKIND = { A: 'alpen', W: 'weit', E: 'eco', G: 'gas' };
/* Arten, die ein Widget verlangt (Parameter G, «G K» …), auch wenn sie im Profil nicht angehakt sind (David 20.12.2026: Gas-Widget blieb leer).
   cfg.want = { art: Zeitpunkt der letzten Anfrage }; die Vorberechnung rechnet sie 14 Tage lang mit. */
export const LETKIND = { R: 'region', A: 'alpen', W: 'weit', E: 'eco', G: 'gas' }, WANT_MS = 14 * 864e5;
export function wantOf(a, map) { const m = (String(a || '') + String(map || '')).toUpperCase(); return /^[RAWEG]{1,6}$/.test(m) ? [...new Set([...m].map(x => LETKIND[x]))] : [] }
export function effKinds(cfg, now) { const k = okCfg(cfg).kinds.slice(), w = cfg && cfg.want && typeof cfg.want === 'object' ? cfg.want : {};
  for (const x of KINDS) if (!k.includes(x) && +w[x] > (now || Date.now()) - WANT_MS) k.push(x); return k }
function strokeP(cv, pts, w, col, a, round) { /* Linie als ein Vieleck (Vierecke je Abschnitt + runde Gelenke, gleiche Drehrichtung) */
  const S = cv.S, h = w / 2, cs = [];
  for (let i = 0; i + 1 < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue;
    const nx = -(y1 - y0) / L * h, ny = (x1 - x0) / L * h; cs.push([x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny].map(v => v * S)) }
  if (round !== false) for (const [x, y] of pts) cs.push(circ(x, y, h, 12).map(v => v * S));
  if (cs.length) cv.poly(fixWind(cs), col, a) }
function fixWind(cs) { return cs.map(c => { let A = 0; for (let i = 0; i < c.length; i += 2) { const j = (i + 2) % c.length; A += c[i] * c[j + 1] - c[j] * c[i + 1] } if (A >= 0) return c; const r = []; for (let i = c.length - 2; i >= 0; i -= 2) r.push(c[i], c[i + 1]); return r }) }
function blit(dst, src, x, y, w, h, rad) { /* Karte mit runden Ecken in das Bild setzen */
  const S = dst.S, X0 = Math.round(x * S), Y0 = Math.round(y * S), cx = w / 2, cy = h / 2;
  for (let Y = 0; Y < src.H; Y++) for (let X = 0; X < src.W; X++) { const k = (Y * src.W + X) * 4, a = src.px[k + 3]; if (a <= 0) continue;
    const px = (X + 0.5) / S, py = (Y + 0.5) / S, qx = Math.abs(px - cx) - cx + rad, qy = Math.abs(py - cy) - cy + rad; let v = 1;
    if (qx > 0 && qy > 0) v = Math.min(1, Math.max(0, 0.5 - (Math.hypot(qx, qy) - rad) * S)); if (v <= 0) continue;
    const DX = X0 + X, DY = Y0 + Y; if (DX < 0 || DY < 0 || DX >= dst.W || DY >= dst.H) continue;
    dst.put(DY * dst.W + DX, [src.px[k] / a, src.px[k + 1] / a, src.px[k + 2] / a], a * v) } }
export function mapKey(row, M, o, now) { const z = zoned(now); return JSON.stringify(['map2', row && row.k, row && row.s, M, o.lang, o.theme, o.size, o.w, o.h, o.scale, skyPhase(now), z.d, z.h >= 11, z.h >= 21]) }
/* Alpenkarte unter den Fahrten */
let RELB = null; const relAt = (la, lo) => { if (!RELB) { const t = atob(ALP.rel); RELB = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) RELB[i] = t.charCodeAt(i) }
  const y = (la - ALP.box[0]) / ALP.d, x = (lo - ALP.box[2]) / ALP.d, y0 = Math.floor(y), x0 = Math.floor(x); if (y0 < 0 || x0 < 0 || y0 >= ALP.ny - 1 || x0 >= ALP.nx - 1) return 0;
  const k = y0 * ALP.nx + x0, a = RELB[k], b = RELB[k + 1], c = RELB[k + ALP.nx], d = RELB[k + ALP.nx + 1]; if (!a || !b || !c || !d) return 0; const fy = y - y0, fx = x - x0; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy };
function alpMap(m, q) { const { mw, mh, S, P2, cLa, cLo, sc, kx, dark, INK } = q, W = m.W, Hh = m.H, lt = [1, 1, 1], dk = dark ? [0.02, 0.06, 0.16] : [0.10, 0.22, 0.42];
  /* Schummerung: am Rand des Geländerasters weich auslaufen */
  const n = S >= 2 ? 2 : 1; /* Blöcke von 2 × 2 Pixeln: gleiches Bild fürs Auge, viertel Rechenzeit, kleinere Datei */
  for (let y = 0; y < Hh; y += n) { const la = cLa + (mh / 2 - (y + n / 2) / S) / sc; for (let x = 0; x < W; x += n) { const lo = cLo + ((x + n / 2) / S - mw / 2) / (kx * sc), v = relAt(la, lo); if (!v) continue;
    const ed = Math.min(1, Math.min(la - ALP.box[0], ALP.box[1] - la, lo - ALP.box[2], ALP.box[3] - lo) / 0.15), t = Math.round((v - 128) / 5) * 5 / 127, a = ed * Math.min(0.7, Math.abs(t) * (t > 0 ? (dark ? 0.55 : 0.75) : (dark ? 0.9 : 0.6))); if (a > 0) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (x + i < W && y + j < Hh) m.put((y + j) * W + x + i, t > 0 ? lt : dk, a) } }
  const near = f => { let a0 = 99, a1 = -99, o0 = 999, o1 = -999; for (let i = 0; i < f.length; i += 2) { a0 = Math.min(a0, f[i]); a1 = Math.max(a1, f[i]); o0 = Math.min(o0, f[i + 1]); o1 = Math.max(o1, f[i + 1]) } return a1 >= cLa - mh / 2 / sc && a0 <= cLa + mh / 2 / sc && o1 >= cLo - mw / 2 / sc / kx && o0 <= cLo + mw / 2 / sc / kx };
  const line = (L, w, col, a) => { for (const f of L) { if (!near(f)) continue; const p = []; for (let i = 0; i < f.length; i += 2) { const c = P2(f[i], f[i + 1]), l = p[p.length - 1]; if (!l || i >= f.length - 2 || Math.hypot(c[0] - l[0], c[1] - l[1]) > 1.2) p.push(c) } if (p.length > 1) strokeP(m, p, w, col, a, false) } };
  line(ALP.rivers, 0.9, dark ? '#6DB8F2' : '#3E8ED0', dark ? 0.6 : 0.7);
  { const cs = ALP.lakes.filter(near).map(f => { const c = []; for (let i = 0; i < f.length; i += 2) { const [x, y] = P2(f[i], f[i + 1]); c.push(x * S, y * S) } return c }); if (cs.length) m.poly(fixWind(cs), dark ? '#5AA9E6' : '#6FB3E6', 0.9) }
  line(ALP.roads, 0.9, dark ? '#F2C879' : '#C98A2B', dark ? 0.38 : 0.5);
  line(ALP.border, 2.6, dark ? '#0B1B3A' : '#FFFFFF', 0.45); line(ALP.border, 1.1, INK, dark ? 0.75 : 0.6) }
/* Beschriftung über den Fahrten: Start, Landefenster, Orte, Gipfel, Massstab – was keinen Platz hat, entfällt */
function alpText(m, q) { const { mw, mh, S, P2, g, dark, INK, M, ps, best, fut, lang, LB, dn, sc } = q, big = g === 'l' || g === 'xl', fs = g === 's' ? 8 : big ? 10 : 9, plate = dark ? '#0B1B3A' : '#FFFFFF';
  const free = b => b[0] >= 2 && b[1] >= 2 && b[2] <= mw - 2 && b[3] <= mh - 2 && !LB.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]);
  const lab = (t, x, y, sz, F, col, a, pa) => { const w = tw(t, sz, F); for (const [dx, dy] of [[5, sz * 0.36], [-w - 5, sz * 0.36], [-w / 2, -5], [-w / 2, sz + 4]]) { const b = [x + dx - 2, y + dy - sz * 0.86, x + dx + w + 2, y + dy + sz * 0.3]; if (!free(b)) continue; LB.push(b); m.rrect(b[0], b[1], b[2] - b[0], b[3] - b[1], 3, plate, pa); text(m, t, x + dx, y + dy, sz, F, col, a, 'l'); return true } return false };
  /* Linien freihalten: Stützpunkte der besten Fahrt, alle Enden, Startplätze */
  const hold = (x, y, r) => LB.push([x - r, y - r, x + r, y + r]); if (best) { const p = best.q.map(c => P2(c[0], c[1])); for (let i = 1; i < p.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 7)); for (let k = 0; k <= n; k++) hold(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n, 2.5) } }
  for (const p of ps) { const e = p.q[p.q.length - 1], [x, y] = P2(e[0], e[1]); hold(x, y, p === best ? 6 : 3) }
  const SS = Array.isArray(M.ss) && M.ss.length ? M.ss : M.s ? [M.s] : []; for (const s of SS) { const [x, y] = P2(s[0], s[1]); hold(x, y, 5) }
  for (const s of SS) if (s[2]) { const [x, y] = P2(s[0], s[1]); lab(String(s[2]), x, y, fs + 1, FB, INK, 1, 0.6) }
  /* Fenster am Ende jeder kommenden Fahrt: «Heute Abend», «Mo Morgen» */
  if (g !== 's') for (const p of fut.slice().sort((a, b) => (b === best) - (a === best) || RANKM[a.c] - RANKM[b.c])) { const e = p.q[p.q.length - 1], [x, y] = P2(e[0], e[1]); lab(dn(p.d) + ' ' + WINN[lang][p.w === 'am' ? 0 : 1], x, y, fs - 0.5, FB, dark ? ({ g: '#7CF29A', y: '#FFD75E', r: '#FF9A92' }[p.c] || INK) : INK, 1, 0.62) }
  const inM = (x, y) => x > 5 && y > 8 && x < mw - 5 && y < mh - 5; let n = 0; const mxP = g === 's' ? 5 : g === 'm' ? 9 : g === 'l' ? 20 : 34;
  for (const p of ALP.places.slice().sort((a, b) => a[3] - b[3])) { if (n >= mxP) break; const [x, y] = P2(p[1], p[2]); if (!inM(x, y) || SS.some(s => s[2] && String(s[2]).split(' ')[0] === p[0])) continue; if (!free([x - 2, y - 2, x + 2, y + 2])) continue;
    if (lab(p[0], x, y, p[3] <= 60 ? fs + 0.5 : fs - 0.5, p[3] <= 60 ? FB : FS, INK, dark ? 0.95 : 0.85, dark ? 0.34 : 0.45)) { m.poly([circ(x, y, 2, 12).map(v => v * S)], plate, 0.9); m.poly([circ(x, y, 1.4, 12).map(v => v * S)], INK, 1); hold(x, y, 2); n++ } }
  if (g !== 's') { let k = 0; for (const p of ALP.peaks.slice().sort((a, b) => b[3] - a[3])) { if (k >= (big ? 6 : 2)) break; const [x, y] = P2(p[1], p[2]); if (!inM(x, y) || !free([x - 3, y - 3, x + 3, y + 3])) continue; if (lab(p[0] + ' ' + p[3], x, y, fs - 1.5, FS, INK, 0.8, 0.28)) { m.poly([[x - 3, y + 2.2, x, y - 3, x + 3, y + 2.2].map(v => v * S)], dark ? '#E8D9C2' : '#7A5B36', 0.95); hold(x, y, 3); k++ } } }
  /* Massstab */
  const kmPt = 110.57 / sc, L = [5, 10, 20, 25, 50, 100].filter(v => v / kmPt < mw * 0.3).pop(); if (L) { const w = L / kmPt; for (const [x0, y0] of [[8, mh - 8], [mw - 8 - w, mh - 8], [mw - 8 - w, 18]]) { const b = [x0 - 3, y0 - 13, x0 + w + 3, y0 + 4]; if (!free(b)) continue; LB.push(b); m.rrect(b[0], b[1], b[2] - b[0], b[3] - b[1], 4, plate, 0.4); m.rrect(x0, y0 - 1, w, 1.6, 0.8, INK, 0.95); m.rrect(x0, y0 - 4, 1.4, 4, 0.5, INK, 0.95); m.rrect(x0 + w - 1.4, y0 - 4, 1.4, 4, 0.5, INK, 0.95); text(m, L + ' km', x0 + w / 2, y0 - 4.5, 8, FS, INK, 0.95, 'c'); break } } }
/* Zusatz zur besten Chance: Luftlinie und nächster grösserer Ort beim Landepunkt (nur im Gebiet der Alpenkarte) */
const kmLL = (a, b) => Math.hypot((b[0] - a[0]) * 110.57, (b[1] - a[1]) * 111.32 * Math.cos((a[0] + b[0]) / 2 * Math.PI / 180));
function bestTxt(p, X) { const e = p.q[p.q.length - 1], km = kmLL(p.q[0], e); let n = null, d = 25; for (const o of ALP.places) { const v = kmLL(e, [o[1], o[2]]) + (o[3] > 200 ? 4 : 0); if (v < d) { d = v; n = o[0] } } return km >= 5 ? ' · ' + Math.round(km) + ' km' + (n ? ' · ' + X.nr + ' ' + n : '') + (p.sea >= 5 ? ' · ' + X.sea(p.sea) : '') : '' }
export async function mapPng(row, M, o) {
  o = o || {}; const lang = PTX[o.lang] ? o.lang : 'de', X = PTX[lang], dark = o.theme !== 'light', S = Math.max(1, Math.min(3, Math.round(+o.scale || 2))), now = o.now || Date.now();
  const g = { s: 's', small: 's', l: 'l', large: 'l', xl: 'xl', extraLarge: 'xl' }[o.size] || 'm';
  let W = g === 's' ? 170 : g === 'xl' ? 795 : 364, H = g === 'l' || g === 'xl' ? 382 : 170;
  if (+o.w >= 120 && +o.w <= 900) W = Math.round(+o.w); if (+o.h >= 120 && +o.h <= 460) H = Math.round(+o.h);
  const cv = new Cv(W, H, S), INK = dark ? '#FFFFFF' : '#0D1B31', a2 = dark ? 0.74 : 0.64, pad = g === 's' ? 12 : 15, today = zoned(now).d;
  sky(cv, W, H, S, now, dark); cv.fil = 1;
  /* Kopf: Art · Startplatz, Stand */
  balloonShape(cv, pad, pad, g === 's' ? 13 : 12, INK, 1);
  { const pl = row ? placeLine({ rows: [row] }, X) : 'Balloon Manager', st = o.at ? X.stand + ' ' + zoned(o.at).hm : '', fz = g === 's' ? 11 : 13, sw = st && g !== 's' ? tw(st, 11, FS) + 8 : 0, x0 = pad + 18, mw = W - pad - sw - x0;
    let t = pl; while (t.length > 4 && tw(t, fz * 0.7, FB) > mw) t = t.slice(0, -2).trimEnd() + '…', t = t.replace(/……$/, '…'); text(cv, t, x0, pad + 12, fz, FB, INK, 1, 'l', mw);
    if (sw) text(cv, st, W - pad, pad + 11.5, 11, FS, INK, a2, 'r') }
  const top = pad + 22, foot = g === 's' ? 16 : 20, mx = pad - 3, mw = W - 2 * mx, mh = H - top - foot - pad + 6;
  const ps = (M && M.p) || [], fut = ps.filter(p => !pastP(now, p.d, p.w === 'am' ? 0 : 1)), best = fut.slice().sort((a, b) => RANKM[a.c] - RANKM[b.c] || (a.d < b.d ? -1 : a.d > b.d ? 1 : a.w < b.w ? -1 : 1))[0];
  if (!ps.length) { cv.rrect(mx, top, mw, mh, 14, '#FFFFFF', dark ? 0.08 : 0.35); const fz = g === 's' ? 11 : 13, Ls = X.noMap.split(' – '); /* zweizeilig: einzeilig ragte im mittleren iPad-Widget über den Rand */
    Ls.forEach((t, i) => text(cv, t, W / 2, top + mh / 2 + 4 + (i - (Ls.length - 1) / 2) * fz * 1.4, fz, FS, INK, a2, 'c', mw - 16)); return cv.png() }
  /* Ausschnitt: alle Linien und der Start, Rand 10 %, mindestens rund 70 km hoch, Seitenverhältnis des Kartenfelds */
  let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180; const add = (a, b) => { la0 = Math.min(la0, a); la1 = Math.max(la1, a); lo0 = Math.min(lo0, b); lo1 = Math.max(lo1, b) };
  for (const p of ps) for (const q of p.q) add(q[0], q[1]); for (const st of (M.ss || []).concat(M.s ? [M.s] : [])) add(st[0], st[1]);
  const lc = (la0 + la1) / 2, kx = Math.cos(lc * Math.PI / 180); let dLa = Math.max(0.6, (la1 - la0) * 1.2), dLo = Math.max(0.6 / kx, (lo1 - lo0) * 1.2);
  if (dLo * kx / dLa < mw / mh) dLo = dLa * (mw / mh) / kx; else dLa = dLo * kx / (mw / mh);
  const cLa = lc, cLo = (lo0 + lo1) / 2, sc = mh / dLa, P2 = (a, b) => [mw / 2 + (b - cLo) * kx * sc, mh / 2 - (a - cLa) * sc];
  const inV = (a, b) => Math.abs(a - cLa) < dLa / 2 + 0.3 && Math.abs(b - cLo) < dLo / 2 + 0.3;
  const m = new Cv(mw, mh, S), land = dark ? '#FFFFFF' : '#FFFFFF';
  /* Europa (David 21.12.2026: Gasfahrten gehen bis an die Nordsee – man muss sehen, wohin): Meer, Länder, Küsten, Grenzen, grosse Seen.
     Fläche zählt, wenn ihr Rahmen den Ausschnitt schneidet (nicht nur ein Eckpunkt – sonst fehlt Land, wenn man mitten hinein zoomt). */
  const vB = [cLa - dLa / 2 - 0.3, cLa + dLa / 2 + 0.3, cLo - dLo / 2 - 0.3, cLo + dLo / 2 + 0.3];
  const hit = f => { let a0 = 90, a1 = -90, o0 = 180, o1 = -180; for (let i = 0; i < f.length; i += 2) { const a = f[i], b = f[i + 1]; if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < o0) o0 = b; if (b > o1) o1 = b } return a1 >= vB[0] && a0 <= vB[1] && o1 >= vB[2] && o0 <= vB[3] };
  m.rrect(0, 0, mw, mh, 0, dark ? '#2B6CB0' : '#8EC3EE', dark ? 0.16 : 0.45);
  { const L = EU.land.filter(hit), cs = L.map(f => { const c = []; for (let i = 0; i < f.length; i += 2) { const [x, y] = P2(f[i], f[i + 1]); c.push(x * S, y * S) } return c });
    if (cs.length) m.poly(fixWind(cs), land, dark ? 0.1 : 0.55);
    if (dLa > 2.5) for (const f of L) { const pts = []; for (let i = 0; i < f.length; i += 2) pts.push(P2(f[i], f[i + 1])); pts.push(pts[0]); strokeP(m, pts, 0.8, INK, dark ? 0.3 : 0.28, false) }
    const lk = EU.lakes.filter(hit).map(f => { const c = []; for (let i = 0; i < f.length; i += 2) { const [x, y] = P2(f[i], f[i + 1]); c.push(x * S, y * S) } return c });
    if (lk.length && dLa > 2.5) m.poly(fixWind(lk), dark ? '#5AA9E6' : '#7FBCE8', dark ? 0.55 : 0.85) }
  /* Alpenkarte (David 26.12.2026 «mehr Details»): Relief, Flüsse, Strassen, Grenzen, Orte, Gipfel – sobald die Mitte im Alpenbogen liegt und der Ausschnitt nicht zu weit ist */
  const alp = dLa <= 4.2 && cLa > ALP.box[0] && cLa < ALP.box[1] && cLo > ALP.box[2] && cLo < ALP.box[3];
  const wide = !alp && dLa > 2.5; /* weiter Ausschnitt: Alpen-Einzelheiten weglassen, Städte aus der Europa-Karte */
  const polyF = (flat, col, a) => { const cs = []; for (const f of flat) { let near = false; const c = []; for (let i = 0; i < f.length; i += 2) { if (inV(f[i], f[i + 1])) near = true; const [x, y] = P2(f[i], f[i + 1]); c.push(x * S, y * S) } if (near && c.length >= 6) cs.push(c) } if (cs.length) m.poly(fixWind(cs), col, a) };
  if (alp) alpMap(m, { mw, mh, S, P2, cLa, cLo, sc, kx, dLa, dark, INK });
  else if (!wide) { polyF(BASE.glaciers, '#FFFFFF', dark ? 0.35 : 0.75);
  polyF(BASE.lakes, dark ? '#5AA9E6' : '#7FBCE8', dark ? 0.55 : 0.85) }
  if (!wide && !alp) for (const f of BASE.border) { const pts = []; let near = false; for (let i = 0; i < f.length; i += 2) { if (inV(f[i], f[i + 1])) near = true; pts.push(P2(f[i], f[i + 1])) } if (near) strokeP(m, pts, 1, INK, dark ? 0.35 : 0.3, false) }
  const LB = []; /* belegte Flächen der Beschriftung: [x0, y0, x1, y1] */
  if (!alp) { const fsP = g === 's' ? 8.5 : 9.5, used = (M.ss || []).concat(M.s ? [M.s] : []).map(st => P2(st[0], st[1]).concat([22])); const list = (wide ? EU.places : BASE.places).filter(p => inV(p[1], p[2])).sort((a, b) => b[3] - a[3]);
    for (const p of list) { const [x, y] = P2(p[1], p[2]); if (x < 6 || y < 10 || x > mw - 6 || y > mh - 4) continue; const w = tw(p[0], fsP, FS) + 6;
      if (used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 4 && Math.abs(u[1] - y) < 13)) continue; used.push([x, y, w]);
      m.poly([circ(x, y, 1.6, 10).map(v => v * S)], INK, 0.55); text(m, p[0], x + 3, y - 2.5, fsP, FS, INK, dark ? 0.62 : 0.55, 'l'); if (used.length >= (g === 's' ? 3 : g === 'xl' ? 9 : 6)) break } }
  /* Fahrten: zuerst schwache, zuletzt die beste */
  const lw = g === 's' ? 1.6 : 2.2;
  for (const p of ps.slice().sort((a, b) => RANKM[b.c] - RANKM[a.c])) { if (p === best) continue; const pts = p.q.map(q => P2(q[0], q[1])), past = !fut.includes(p);
    strokeP(m, pts, lw, MAPC[p.c] || MAPC.n, past ? 0.25 : p.c === 'r' ? 0.45 : 0.8); const e = pts[pts.length - 1]; m.poly([circ(e[0], e[1], lw * 1.1, 12).map(v => v * S)], MAPC[p.c] || MAPC.n, past ? 0.3 : 0.85) }
  if (best) { const pts = best.q.map(q => P2(q[0], q[1])); strokeP(m, pts, lw * 2.4 + 2, '#FFFFFF', dark ? 0.55 : 0.85); strokeP(m, pts, lw * 2.4, MAPC[best.c], 1);
    const e = pts[pts.length - 1]; lampP(m, best.c, e[0], e[1], g === 's' ? 9 : 12, 1.3) }
  if (alp) alpText(m, { mw, mh, S, P2, g, dark, INK, M, ps, best, fut, lang, LB, dn: d => d === today ? X.today : DAYN[lang][new Date(d + 'T12:00:00Z').getUTCDay()], sc });
  for (const st of (Array.isArray(M.ss) && M.ss.length ? M.ss : M.s ? [M.s] : [])) { const [x, y] = P2(st[0], st[1]); m.poly([circ(x, y, 5.2, 18).map(v => v * S)], '#FFFFFF', 1); m.poly([circ(x, y, 3.4, 16).map(v => v * S)], INK, 1) }
  blit(cv, m, mx, top, mw, mh, 14);
  /* Fuss: beste Chance */
  { const dayAbbr = d => DAYN[lang][new Date(d + 'T12:00:00Z').getUTCDay()], dn = d => d === today ? X.today : dayAbbr(d), fy = H - pad + (g === 's' ? 1 : 0), fz = g === 's' ? 10 : 11;
    if (best) { lampP(cv, best.c, pad + 5, fy - 3.5, 9, 1.1); text(cv, X.best + ': ' + dn(best.d) + ' ' + WINN[lang][best.w === 'am' ? 0 : 1] + (g === 's' ? '' : bestTxt(best, X)), pad + 14, fy, fz, FB, INK, 1, 'l', W - 2 * pad - 14) }
    else text(cv, X.none + ' ' + X.soon, pad, fy, fz, FS, INK, a2, 'l', W - 2 * pad) }
  return cv.png();
}
