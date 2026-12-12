/* Balloon Manager – Profilangaben: Wohnort, Land (ISO 3166-1), freiwillige Adresse, eigener Username und öffentlicher Anzeigename.
   Datenschutz: Adresse, Wohnort und Land gehen nie an andere Konten oder öffentliche Seiten – nur ans eigene Konto (/api/me)
   und an den Betreiber in der Verwaltung. Nach aussen erscheint nur der Anzeigename (Username oder Vorname + Initial).
   Username-Index: uname:<klein> → E-Mail (eindeutig; nach dem Schreiben nochmals gelesen, damit eine gleichzeitige Vergabe auffällt). */

/* ISO-3166-1-Alpha-2 (Stand 2024) plus XK (Kosovo, von vielen Stellen verwendet). Namen liefert der Browser lokalisiert (Intl.DisplayNames). */
export const ISO = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ ' +
  'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM ' +
  'PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');
const ISOS = new Set(ISO);
export const okLand = c => ISOS.has(String(c || '').toUpperCase());

/* Freitext: Buchstaben (alle Sprachen), Ziffern, Leerzeichen und wenige Satzzeichen; keine Steuerzeichen, keine spitzen Klammern */
const TXT = /^[\p{L}\p{M}\p{N} .,'’()\/&#-]*$/u;
export function txt(v, max) { const s = String(v == null ? '' : v).normalize('NFC').replace(/\s+/g, ' ').trim(); if (s.length > max || !TXT.test(s)) return null; return s }
export const okPlz = v => /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(v);

/* Username: 3–20 Zeichen a–z, 0–9, Punkt, Unterstrich, Bindestrich; Anfang und Ende Buchstabe/Ziffer; Gross/Klein egal */
export const unameNorm = v => String(v == null ? '' : v).trim().toLowerCase();
export const unameOk = n => /^[a-z0-9](?:[a-z0-9._-]{1,18})[a-z0-9]$/.test(n) && !/[._-]{2}/.test(n);
const RES = new Set(('admin administrator root system sysadmin support help hilfe info kontakt contact claude anthropic david strasmann blaser balloonmanager ' +
  'balloon-manager betreiber operator moderator mod team staff service security abuse postmaster webmaster noreply no-reply null undefined api www mail ' +
  'test pilot gast guest anonymous anonym official offiziell owner owner.admin').split(' '));
const RESPART = ['admin', 'support', 'claude', 'anthropic', 'blaser', 'balloonmanager', 'strasmann', 'betreiber', 'moderator'];
const BAD = ['fuck', 'shit', 'cunt', 'nazi', 'hitler', 'heil', 'nigg', 'fick', 'fotze', 'hure', 'wichs', 'arschl', 'porn', 'rape', 'kkk', 'siegheil', 'schlampe', 'bitch', 'whore'];
export const unameBlocked = n => RES.has(n) || RESPART.some(p => n.includes(p)) || BAD.some(p => n.replace(/[._-]/g, '').includes(p));
export const UNAME_WAIT = 30 * 864e5;

/* Vorname + Initial (wie bisher) */
export const realShort = u => { const v = String(u && u.vorname || '').trim(), n = String(u && u.name || '').trim(); return ((v || 'Pilot') + (n ? ' ' + n[0].toUpperCase() + '.' : '')).slice(0, 40) };
/* Öffentlicher Anzeigename: Username, sobald einer gesetzt ist (ausser der Nutzer wählt den Klarnamen), sonst Vorname + Initial */
export const showOf = u => u && u.uname && u.show !== 'name' ? 'user' : 'name';
export const displayName = u => showOf(u) === 'user' ? String(u.unameDisp || u.uname) : realShort(u);
/* Suchschlüssel: nur, was öffentlich angezeigt wird – wer den Username zeigt, ist nicht über den Klarnamen auffindbar */
export const searchKey = u => showOf(u) === 'user' ? String(u.uname) : (realShort(u) + ' ' + String(u && u.name || '')).toLowerCase();

/* Username setzen, ändern oder entfernen ('' = entfernen). → { ok } oder { code } */
export async function unameSet(kv, u, raw, now) {
  now = now || Date.now(); const disp = String(raw == null ? '' : raw).trim(), n = unameNorm(disp), old = u.uname || '';
  if (n === old) { if (n) u.unameDisp = disp; return { ok: true, same: true } }
  if (old && u.unameAt && now - u.unameAt < UNAME_WAIT) return { code: 'uname_wait', until: u.unameAt + UNAME_WAIT };
  if (n) {
    if (!unameOk(n)) return { code: 'uname_bad' };
    if (unameBlocked(n)) return { code: 'uname_taken' };
    const k = 'uname:' + n, have = await kv.get(k); if (have && have !== u.email) return { code: 'uname_taken' };
    await kv.put(k, u.email); const chk = await kv.get(k); if (chk !== u.email) return { code: 'uname_taken' };
  }
  if (old) { const ok = await kv.get('uname:' + old); if (ok === u.email) await kv.delete('uname:' + old) }
  if (n) { u.uname = n; u.unameDisp = disp } else { delete u.uname; delete u.unameDisp }
  u.unameAt = now; return { ok: true };
}
/* frei? (für die Live-Prüfung beim Tippen) – nur ja/nein */
export async function unameFree(kv, raw, email) {
  const n = unameNorm(raw); if (!unameOk(n) || unameBlocked(n)) return false;
  const have = await kv.get('uname:' + n); return !have || have === email;
}

/* Profilfelder aus einer Anfrage prüfen und übernehmen. need: Wohnort und Land Pflicht (Registrierung). → null oder Fehlercode */
export function applyPlace(u, b, need) {
  const ort = txt(b.ort, 80), plz = txt(b.plz, 10), str = txt(b.strasse, 120), land = String(b.land || '').toUpperCase().trim();
  if (ort == null) return 'ort_bad'; if (plz == null || (plz && !okPlz(plz))) return 'plz_bad'; if (str == null) return 'str_bad';
  if (land && !okLand(land)) return 'land_bad';
  if (need && !ort) return 'ort_need'; if (need && !land) return 'land_need';
  u.ort = ort; u.plz = plz; u.strasse = str; if (land) u.land = land; else if (!need) delete u.land;
  if (b.show === 'name' || b.show === 'user') u.show = b.show;
  return null;
}
export const PWHY = {
  ort_bad: 'Wohnort: bitte nur Buchstaben, Ziffern und einfache Satzzeichen (höchstens 80 Zeichen).',
  plz_bad: 'Postleitzahl: 2–10 Zeichen, Buchstaben, Ziffern, Leerzeichen oder Bindestrich.',
  str_bad: 'Adresse: bitte nur Buchstaben, Ziffern und einfache Satzzeichen (höchstens 120 Zeichen).',
  land_bad: 'Bitte ein Land aus der Liste wählen.', ort_need: 'Bitte den Wohnort angeben.', land_need: 'Bitte das Land wählen.',
  uname_bad: 'Username: 3–20 Zeichen, nur a–z, 0–9, Punkt, Unterstrich oder Bindestrich; am Anfang und Ende ein Buchstabe oder eine Ziffer.',
  uname_taken: 'Dieser Username ist leider schon vergeben – probier eine Variante, zum Beispiel mit einer Zahl.',
  uname_wait: 'Den Username kannst du höchstens alle 30 Tage ändern.'
};
/* Profil unvollständig? (dezenter Hinweis, kein Zwang) */
export const incomplete = u => !(u && u.ort && u.land);
