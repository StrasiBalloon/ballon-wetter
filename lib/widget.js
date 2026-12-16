/* Balloon Manager – Widget für den Startbildschirm (iPhone: Scriptable, Android: KWGT), Auftrag David 16.12.2026 («Ohne App Store»).
   NUR Ampeln: grün / gelb / rot, grau = keine Daten. Die Ampeln rechnet NICHT das Widget und NICHT diese Schnittstelle, sondern die GitHub-Aktion
   «Widget» (tools/widget.js) mit genau dem Code der App (B.evalWin bzw. die Rechnung des Reiters) und legt sie je Konto ab. Die Schnittstelle liest nur.
   Ablage (KV):
     wgc:<email>  = { kinds:[…], days:N, kh:<sha256 des Schlüssels>|null, kAt, at }   Einstellungen des Widgets
     wgk:<sha>    = { email, at }                                                    Schlüssel → Konto (nur der Hash; der Schlüssel selbst wird nie gespeichert)
     wgd:<email>  = { at, kinds: { <art>: { at, cells:[{ d:'JJJJ-MM-TT', w:'am'|'pm', c:'g'|'y'|'r'|'n', site?, why? }], err?, note? } } }   vorberechnete Ampeln
   Der Schlüssel erlaubt nur das Lesen der Ampeln dieses Kontos – keine Namen, keine Orte, keine E-Mail-Adresse, keine Schreibrechte. */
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
  return { kinds: kinds.length ? kinds : ['region'], days };
};
/* Datum in einer Zeitzone (JJJJ-MM-TT) */
export const zday = (t, tz) => new Date(t).toLocaleDateString('sv', { timeZone: tz || 'Europe/Zurich' });
/* Ampel aus Stufe und fehlenden Werten – dieselbe Regel wie lamp()/isNd() in app.js (R-03): fehlen Werte und ist die Stufe nicht Rot → grau, nie grün */
export const colorOf = (lv, nd) => lv == null ? 'n' : lv >= 2 ? 'r' : nd && nd.length ? 'n' : lv === 1 ? 'y' : 'g';
/* Rangfolge für «bestes Fenster» in einer Zelle: wie ranked() in den Reitern (tiefste Stufe zuerst), bei gleicher Stufe ohne fehlende Werte zuerst */
export const rankOf = c => ({ g: 0, y: 1, n: 1.5, r: 2 })[c] ?? 3;
/* Kompakte Antwort für das Widget: nur die eingestellten Arten und Tage ab heute, je Tag Morgen und Abend. Fehlt eine Zelle → 'n' (grau). */
export function compact(cfg, dat, now, origin) {
  cfg = okCfg(cfg); now = now || Date.now();
  const tz = 'Europe/Zurich', days = []; for (let i = 0; i < cfg.days; i++) days.push(zday(now + i * 864e5, tz));
  const K = (dat && dat.kinds) || {}, rows = cfg.kinds.map(k => {
    const D = K[k] || null, cells = [];
    for (const d of days) for (const w of ['am', 'pm']) { const x = D && D.cells ? D.cells.find(c => c.d === d && c.w === w) : null; cells.push(x ? x.c : 'n') }
    return { k, a: ABBR[k], c: cells };
  });
  return { v: 1, at: dat && dat.at || 0, days, w: ['am', 'pm'], rows, open: (origin || '') + '/login.html?r=%2F%23widget' };
}
/* Liste für die Auswahl in der App (#widget): alle Zellen mit Startplatz, Grund und Stand – nur für die angemeldete Person selbst */
export function choices(cfg, dat, now) {
  cfg = okCfg(cfg); now = now || Date.now();
  const days = []; for (let i = 0; i < cfg.days; i++) days.push(zday(now + i * 864e5));
  const K = (dat && dat.kinds) || {}, out = [];
  for (const k of cfg.kinds) { const D = K[k] || null;
    for (const d of days) for (const w of ['am', 'pm']) { const x = D && D.cells ? D.cells.find(c => c.d === d && c.w === w) : null;
      out.push({ k, d, w, c: x ? x.c : 'n', site: x && x.site || null, sid: x && x.sid || null, t0: x && x.t0 || null, why: x ? x.why || '' : (D && D.err ? D.err : D ? 'keine Fahrt in diesem Fenster' : 'noch nicht gerechnet'), at: D && D.at || (dat && dat.at) || 0, note: D && D.note || '' }) } }
  return out;
}

/* ---------- Bild (PNG) für Android/KWGT: Raster Art × Tage mit Ampelpunkten, nur Kürzel ----------
   Eigene kleine Pixelschrift (5×7, nur Grossbuchstaben) und PNG-Kodierung ohne Bibliothek (Deflate über CompressionStream, in Workers und Node vorhanden). */
const FONT = { A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010', G: '0e1110171111 0f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c', K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', P: '1e11111e101010', Q: '0e111111151209', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '11111115151b11', X: '11110a040a1111', Y: '11110a04040404', Z: '1f01020408101f', '?': '0e110102040004', ' ': '00000000000000' };
const glyph = ch => { const h = (FONT[ch] || FONT['?']).replace(/\s/g, ''); const rows = []; for (let i = 0; i < 7; i++) rows.push(parseInt(h.slice(i * 2, i * 2 + 2), 16) || 0); return rows };
export const DAYN = { de: ['SO', 'MO', 'DI', 'MI', 'DO', 'FR', 'SA'], en: ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], fr: ['DI', 'LU', 'MA', 'ME', 'JE', 'VE', 'SA'] };
export const WINN = { de: ['M', 'A'], en: ['AM', 'PM'], fr: ['M', 'S'] };
export const COL = { g: [24, 160, 80], y: [240, 180, 0], r: [214, 48, 49], n: [140, 150, 160] };
function crc32(b) { let c, t = crc32.t; if (!t) { t = crc32.t = new Uint32Array(256); for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } } c = 0xffffffff; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
async function deflate(u8) { const cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()) }
function chunk(type, data) { const o = new Uint8Array(12 + data.length), dv = new DataView(o.buffer); dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(data, 8); dv.setUint32(8 + data.length, crc32(o.subarray(4, 8 + data.length))); return o }
export async function png(j, o) {
  o = o || {}; const lang = DAYN[o.lang] ? o.lang : 'de', dark = o.theme !== 'light', S = Math.max(1, Math.min(4, Math.round(+o.scale || 2)));
  const nd = j.days.length, cell = 14, lab = 14, W = (lab + nd * 2 * cell + (nd - 1) * 4 + 8) * S, H = (12 + j.rows.length * cell + 8) * S;
  const px = new Uint8Array(W * H * 4), bg = dark ? [22, 30, 40, 235] : [250, 251, 252, 235], fg = dark ? [225, 232, 240, 255] : [30, 40, 55, 255];
  for (let i = 0; i < W * H; i++) px.set(bg, i * 4);
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = c[3] == null ? 255 : c[3] };
  const text = (s, x0, y0, c, sz) => { sz = sz || 1; let x = x0; for (const ch of String(s).toUpperCase()) { const g = glyph(ch); for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) if (g[r] & (16 >> k)) for (let a = 0; a < sz * S; a++) for (let b = 0; b < sz * S; b++) put(x + k * sz * S + b, y0 + r * sz * S + a, c); x += 6 * sz * S } };
  const dot = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) put(cx + x, cy + y, c) };
  /* Kopf: Tag (2 Buchstaben) über seinen beiden Fenstern */
  for (let i = 0; i < nd; i++) { const wd = new Date(j.days[i] + 'T12:00:00Z').getUTCDay(), x = (lab + i * (2 * cell + 4)) * S + (cell * S) - 6 * S; text(DAYN[lang][wd], x, 3 * S, fg) }
  j.rows.forEach((row, ri) => { const y = (12 + ri * cell) * S + 2 * S; text(row.a, 4 * S, y + 2 * S, fg);
    row.c.forEach((c, ci) => { const di = Math.floor(ci / 2), wi = ci % 2, cx = (lab + di * (2 * cell + 4) + wi * cell + cell / 2) * S, cy = y + (cell / 2) * S - S; dot(Math.round(cx), Math.round(cy), Math.round(5 * S), COL[c] || COL.n) }) });
  const raw = new Uint8Array(H * (W * 4 + 1)); for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (W * 4 + 1) + 1) }
  const ih = new Uint8Array(13), dv = new DataView(ih.buffer); dv.setUint32(0, W); dv.setUint32(4, H); ih[8] = 8; ih[9] = 6; ih[10] = 0; ih[11] = 0; ih[12] = 0;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let off = 0; for (const p of parts) { out.set(p, off); off += p.length } return out;
}
