/* Emmentaler Ballontage 2027 – Anmeldungen: Speicherorte, Positivlisten und Prüfungen.
   Benutzt von functions/api/ebt.js. Nur der Admin schreibt; Leser brauchen den Schlüssel (siehe functions/api/ebt.js). */
export const EBT = {
  cfg: 'ebt:cfg', data: 'ebt:data', meta: 'ebt:meta', files: 'ebt:files',
  img: (pid, id) => 'ebt:img:' + pid + ':' + id,
  MAX_PILOTS: 200, MAX_HELFER: 500, TXT: 500, MAX_IMG: 4 * 1024 * 1024, MAX_FILES: 20, MAX_EINS: 20,
  IMG: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' },
};
export const PILOT_FIELDS = ['pilot', 'email', 'tel', 'lizenz', 'medical', 'kennzeichen', 'groesse', 'arc', 'versicherung', 'police', 'kategorie', 'training', 'sensor', 'sensor_id', 'watchmefly', 'fahrten', 'nightglow', 'passagiere', 'passagiere_anzahl', 'passagiere_starts', 'crew', 'fondue', 'fondue_personen', 'brunch', 'brunch_personen', 'bemerkung'];
export const HELFER_FIELDS = ['name', 'mobil', 'email', 'meldungen', 'einsaetze', 'fondue', 'fondue_personen', 'brunch', 'brunch_personen', 'bemerkung'];
export const NATIONS = ['Schweiz', 'Deutschland', 'Luxemburg', 'Frankreich', 'Österreich', 'USA', 'Belgien', 'Dänemark', 'Finnland', 'Griechenland', 'Grossbritannien', 'Irland', 'Italien', 'Japan', 'Kanada', 'Kroatien', 'Liechtenstein', 'Niederlande', 'Norwegen', 'Polen', 'Portugal', 'Schweden', 'Slowakei', 'Slowenien', 'Spanien', 'Tschechien', 'Ungarn', 'Andere'];
export const ID_OK = /^[A-Za-z0-9_-]{1,64}$/;

/* Werte übernehmen: Texte höchstens 500 Zeichen, Zahlen und Ja/Nein, alles andere leer */
export const cleanVal = v => typeof v === 'string' ? v.slice(0, EBT.TXT) : (typeof v === 'number' && isFinite(v)) || typeof v === 'boolean' ? v : '';

/* Nur Felder aus der Positivliste; unbekannte Schlüssel fallen weg */
export function cleanRec(src, fields) {
  const o = {};
  for (const f of fields) {
    if (!(f in src)) continue;
    if (f === 'einsaetze') o[f] = (Array.isArray(src[f]) ? src[f] : []).slice(0, EBT.MAX_EINS).map(x => String(x).slice(0, 120));
    else o[f] = cleanVal(src[f]);
  }
  return o;
}

/* Anmeldedaten prüfen: { v: {pilots, helfer} } oder { err: Text } */
export function checkData(b) {
  if (!Array.isArray(b.pilots)) return { err: 'Piloten fehlen (Liste)' };
  const P = b.pilots, H = Array.isArray(b.helfer) ? b.helfer : [];
  if (P.length > EBT.MAX_PILOTS) return { err: 'höchstens ' + EBT.MAX_PILOTS + ' Piloten' };
  if (H.length > EBT.MAX_HELFER) return { err: 'höchstens ' + EBT.MAX_HELFER + ' Helfer' };
  const pilots = [], helfer = [], seen = new Set();
  for (const p of P) {
    if (!p || typeof p !== 'object' || !ID_OK.test(String(p.id || ''))) return { err: 'Pilot ohne gültige id' };
    if (seen.has(String(p.id))) return { err: 'doppelte id ' + p.id };
    seen.add(String(p.id));
    pilots.push(cleanRec(Object.assign({}, p, { id: String(p.id) }), ['id', ...PILOT_FIELDS]));
  }
  seen.clear();
  for (const h of H) {
    if (!h || typeof h !== 'object' || !ID_OK.test(String(h.id || ''))) return { err: 'Helfer ohne gültige id' };
    if (seen.has(String(h.id))) return { err: 'doppelte Helfer-id ' + h.id };
    seen.add(String(h.id));
    helfer.push(cleanRec(Object.assign({}, h, { id: String(h.id) }), ['id', ...HELFER_FIELDS]));
  }
  return { v: { pilots, helfer } };
}

/* Dateikopf prüfen: nur die erlaubten Typen, und der Inhalt muss zum Typ passen */
export function magicOk(u8, type) {
  const s = (o, n) => String.fromCharCode(...u8.slice(o, o + n));
  if (type === 'image/jpeg') return u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff;
  if (type === 'image/png') return u8[0] === 0x89 && s(1, 3) === 'PNG';
  if (type === 'image/webp') return s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP';
  if (type === 'application/pdf') return s(0, 4) === '%PDF';
  return false;
}
