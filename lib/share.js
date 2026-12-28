/* Geplante Fahrt teilen (Bestellung David, 13.12.2026): feste Momentaufnahme einer gerechneten Fahrt, im Browser des Teilenden fertig gerechnet.
   Der Server prüft und speichert nur (KV shr:<Kennung>, Index shrx:<E-Mail>:<Kennung>), beide mit Ablauf 3 Tage nach der geplanten Landung, höchstens 30 Tage.
   Positivliste: clean() baut die Momentaufnahme Feld für Feld neu – alles andere (E-Mail, Einstellungen, Grenzwerte, Ballon, Kennung, Tragkraft, andere Startplätze) fällt weg. */
export const SHR = { MAXB: 200000, MAXPTS: 1500, MAXMSG: 60, MAXACT: 20, NOTE: 280, KEEP: 3 * 864e5, MAXAGE: 30 * 864e5, MKMAX: 20 };
/* Reiter je Art: Teilen nur mit einem Paket, das diesen Reiter enthält (Gasballon bewusst nicht) */
export const TAB = { alpen: 'alpen', weit: 'weit', eco: 'eco', gas: 'gas', std: 'region' };
export const okSid = id => typeof id === 'string' && /^[a-f0-9]{36}$/.test(id);
export const kShr = id => 'shr:' + id, kIdx = (email, id) => 'shrx:' + email + ':' + id;
/* Feldnamen der öffentlichen Antwort (im Test festgehalten) */
export const FIELDS = ['kind', 'title', 'site', 'tz', 't0', 't1', 'pts', 'lv', 'nd', 'msgs', 'kz', 'model', 'run', 'calc', 'note', 'pilot', 'made', 'exp'];
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, n);
const num = (v, a, b) => { v = +v; return isFinite(v) && v >= a && v <= b ? v : null };
const r = (v, d) => Math.round(v * d) / d;
/* → { snap } oder { err } */
export function clean(x, now) {
  now = now || Date.now(); if (!x || typeof x !== 'object') return { err: 'Momentaufnahme fehlt' };
  const kind = String(x.kind || ''); if (!TAB[kind]) return { err: 'Diese Art Fahrt lässt sich nicht teilen' };
  const t0 = num(x.t0, now - 2 * 864e5, now + 16 * 864e5), t1 = t0 == null ? null : num(x.t1, t0, t0 + 4 * 864e5);
  if (t0 == null || t1 == null) return { err: 'Start- oder Landezeit ungültig' };
  if (t1 + SHR.KEEP < now + 60000) return { err: 'Die Fahrt liegt zu weit zurück' };
  const tz = /^[A-Za-z][A-Za-z0-9_+\-\/]{1,39}$/.test(String(x.tz || '')) ? String(x.tz) : 'Europe/Zurich';
  if (!Array.isArray(x.pts) || x.pts.length < 2 || x.pts.length > SHR.MAXPTS) return { err: 'Route fehlt oder hat zu viele Punkte' };
  const pts = [];
  for (const p of x.pts) { if (!Array.isArray(p)) return { err: 'Route ungültig' };
    const la = num(p[0], -90, 90), lo = num(p[1], -180, 180), z = num(p[2], -500, 12000), t = num(p[3], t0 - 36e5, t1 + 36e5), g = p[4] == null ? null : num(p[4], -500, 9000);
    if (la == null || lo == null || z == null || t == null) return { err: 'Route ungültig' };
    pts.push(g == null ? [r(la, 1e5), r(lo, 1e5), Math.round(z), Math.round(t)] : [r(la, 1e5), r(lo, 1e5), Math.round(z), Math.round(t), Math.round(g)]) }
  const msgs = []; if (Array.isArray(x.msgs)) for (const m of x.msgs.slice(0, SHR.MAXMSG)) { const t = str(m && m.x, 500); if (t && !msgs.some(q => q.x === t)) msgs.push({ l: [0, 1, 2].includes(+m.l) ? +m.l : 1, x: t }) }
  const k = x.kz && typeof x.kz === 'object' ? x.kz : {};
  const snap = { kind, title: str(x.title, 140) || 'Fahrt', site: str(x.site, 80), tz, t0: Math.round(t0), t1: Math.round(t1), pts,
    lv: [0, 1, 2].includes(+x.lv) ? +x.lv : 2, nd: !!x.nd, msgs,
    kz: { dist: num(k.dist, 0, 5000), dur: num(k.dur, 0, 6000), maxAlt: num(k.maxAlt, -500, 12000), land: str(k.land, 120) },
    model: str(x.model, 80), run: str(x.run, 60), calc: num(x.calc, now - 3 * 864e5, now + 60000) || now, note: str(x.note, SHR.NOTE) };
  if (JSON.stringify(snap).length > SHR.MAXB) return { err: 'Momentaufnahme zu gross' };
  return { snap };
}
/* Ablauf: 3 Tage nach der geplanten Landung, höchstens 30 Tage ab jetzt */
export const expOf = (snap, now) => Math.min(snap.t1 + SHR.KEEP, (now || Date.now()) + SHR.MAXAGE);
/* öffentliche Antwort: nur die Felder der Positivliste */
export function pubSnap(rec) { const o = {}; for (const f of FIELDS) if (rec[f] !== undefined) o[f] = rec[f]; return o }
