import { displayName, searchKey } from './profile.js';
import { langOf, followMail } from './mailtext.js';
/* Balloon Manager – Live-Tracking («Fahrt verfolgen»): reine Logik für die Endpunkte unter functions/api/track/.
   Speicher (KV über DB(env)):
     trk:<id>        Fahrt: Kopfdaten, geplante Bahn, offener Block («tail») der jüngsten Punkte, Landeerkennung
     trkb:<id>:<n>   abgeschlossene Blöcke zu je TAIL Punkten (nie mehr geändert)
   So kostet ein Sendevorgang (alle ~15 s) einen Schreibvorgang, dazu alle TAIL Punkte einen weiteren für den Block –
   nicht ein Schlüssel je Punkt. Aufbewahrung: 30 Tage nach der letzten Aktivität bzw. nach der Landung, ausser archiviert.
   Punkte kompakt: s Laufnummer, t Zeit (ms), la/lo Position, a GPS-Höhe m, v km/h, c Kurs °, n Satelliten, acc Genauigkeit m,
   T °C, p hPa, h % Feuchte, g Höhe über Grund (LiDAR) m, vs Steigen m/s, rb Restballast kg, db Abwurf kg (Gas), fu Gasvorrat % und he Hüllentemperatur °C
   (Heissluft), bat Akku %, e Ereignis. */

/* Klare Fehlermeldungen: jede Ablehnung hat einen Code und einen kurzen Grund mit der nächsten Handlung – nie nur «Fehler» oder «HTTP 403».
   Die Seiten ordnen den Code zu (track.js BWTK.why, übersetzbar); der Text hier ist der Rückfall. */
export const WHY = {
  login: 'Bitte zuerst anmelden.',
  token: 'Das Geräte-Token ist ungültig – in «Fahrt verwalten › Erweitert» ein neues erzeugen.',
  track: 'Dein Konto ist für Live-Tracking nicht freigeschaltet – bitte beim Betreiber melden.',
  gone: 'Diese Fahrt gibt es nicht mehr – sie wurde gelöscht oder ist abgelaufen.',
  owner: 'Nur der Pilot dieser Fahrt kann das ändern.',
  ended: 'Die Fahrt ist beendet – es werden keine Punkte mehr angenommen.',
  rate: 'Zu schnell gesendet – das Gerät wartet kurz und sendet dann weiter.',
  locked: 'Zu viele Fehlversuche – bitte in 15 Minuten nochmals versuchen.',
  big: 'Zu viele Daten auf einmal – das Gerät sendet in kleineren Teilen weiter.',
  json: 'Die Sendung war nicht lesbar – bitte die Seite neu laden.',
  action: 'Das kennt der Server nicht – bitte die Seite neu laden (veraltete Version).',
  store: 'Der Speicher ist gerade nicht erreichbar – bitte später nochmals versuchen.',
  limit: 'Zu viele Suchen – bitte eine Minute warten.',
  pilot: 'Pilot nicht gefunden – vielleicht hat er Live-Tracking abgeschaltet.',
  badsub: 'Das Abo dieses Geräts ist ungültig – Benachrichtigung aus- und wieder einschalten.',
  nokeys: 'Benachrichtigungen sind auf dem Server noch nicht bereit – bitte später nochmals versuchen.',
  trip: 'Die gespeicherte Fahrt gibt es nicht mehr – bitte in «Meine Fahrten» neu wählen.',
  why: 'Bitte einen Grund angeben (Datenschutz) – das Löschen wird protokolliert.',
  maxact: 'Zu viele offene Fahrten – bitte zuerst eine beenden oder löschen.',
  nopos: 'Noch keine Position – eine Landung kann erst nach dem ersten Punkt gemeldet werden.',
  early: 'Nachrechnen geht erst, wenn die Fahrt beendet ist.',
  ana: 'Die Auswertung war unvollständig – sie wird beim nächsten Durchgang neu gerechnet.',
  plan: 'Die geplante Bahn ist zu gross – bitte die Fahrt neu speichern.',
  view: 'Der Link ist ungültig oder wurde widerrufen – bitte beim Piloten einen neuen verlangen.',
  viewold: 'Der Link ist abgelaufen – bitte beim Piloten einen neuen verlangen.'
};
/* Antwort mit Code und Grund (gleiches Format wie J in lib/auth.js) */
export const no = (code, status, extra) => new Response(JSON.stringify(Object.assign({ error: true, code, reason: WHY[code] || WHY.action }, extra || {})), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
export const TK = { TAIL: 240, MAXPTS: 600, MAXBODY: 96 * 1024, MININT: 4000, KEEP: 30 * 864e5, MAXACT: 20, PLAN: 600, REC: 900000, LANDWIN: 180000, MAXANA: 90000, MAXBOOK: 500, ARCHPAGE: 100 };
/* Ballonart der Fahrt: Heissluft (kurz, schnelle Wechsel) oder Gas (lange, träge, auch nachts und hoch). Gespeicherte Fahrten: alpen/weit/eco = hot, gas = gas. */
export const typeOf = (t, kind) => t === 'gas' || t === 'hot' ? t : kind === 'gas' ? 'gas' : 'hot';
/* Landeerkennung je Art: Gas ruhiger und länger (5 min, 150 m, 20 m Höhe), Heissluft 3 min, 100 m, 15 m; «in der Luft» ab 60 m (Heissluft) bzw. 100 m (Gas) über der Starthöhe */
export const LAND = { hot: { win: 180000, km: 0.1, dz: 15, air: 60 }, gas: { win: 300000, km: 0.15, dz: 20, air: 100 } };
export const rkey = id => 'trk:' + id;
export const bkey = (id, n) => 'trkb:' + id + ':' + n;
/* Analyse des Senders und Lernstand liegen in einem eigenen Schlüssel – so überschreibt die Analyse nie gleichzeitig eintreffende Punkte */
export const akey = id => 'trka:' + id;
export const putAna = (kv, r, a, now) => { const t = ttlOf(r, now); return kv.put(akey(r.id), JSON.stringify(a), t ? { expirationTtl: t + 86400 } : {}) };
export const okId = id => /^[a-f0-9]{16}$/.test(String(id || ''));

const num = (v, a, b) => { if (v == null || v === '') return null; v = +v; return isFinite(v) && v >= a && v <= b ? v : null };
const R = Math.PI / 180;
export const distKm = (a, b) => { const x = (b.lo - a.lo) * Math.cos((a.la + b.la) / 2 * R) * 111.32, y = (b.la - a.la) * 111.32; return Math.hypot(x, y) };
const pick = (x, ...k) => { for (const n of k) if (x[n] != null && x[n] !== '') return x[n]; return null };

/* Einen eingehenden Punkt prüfen und kompakt machen. Lange Namen (wie die Eimers-Geräte) und kurze (Cockpit) gehen beide.
   Ungültige Zusatzwerte fallen weg; ohne gültige Position oder mit Zeit in der Zukunft wird der Punkt abgelehnt. */
export function cleanPt(x, now) {
  if (!x || typeof x !== 'object') return { err: 'kein Punkt' };
  const la = num(pick(x, 'latitude', 'lat'), -90, 90), lo = num(pick(x, 'longitude', 'lon', 'lng'), -180, 180);
  if (la == null || lo == null || (la === 0 && lo === 0)) return { err: 'Position fehlt oder ungültig' };
  let t = pick(x, 'timestamp', 't', 'time');
  if (t == null) t = now;
  else if (typeof t === 'string' && !/^\d+(\.\d+)?$/.test(t.trim())) t = Date.parse(t);
  else { t = +t; if (t < 1e11) t *= 1000 }
  if (!isFinite(t) || t <= 0) return { err: 'Zeit ungültig' };
  t = Math.round(t);
  if (t > now + 60000) return { err: 'Zeit liegt in der Zukunft' };
  if (t < now - 3 * 864e5) return { err: 'Zeit älter als 3 Tage' };
  const p = { t, la: +la.toFixed(6), lo: +lo.toFixed(6) }, set = (k, v, d) => { if (v != null) p[k] = d == null ? Math.round(v) : +v.toFixed(d) };
  const sq = num(x.seq, 1, 1e9); if (sq != null) p.s = Math.floor(sq);
  set('a', num(pick(x, 'altitude', 'alt'), -500, 15000), 1);
  set('v', num(pick(x, 'speed_kmh', 'spd'), 0, 400), 1);
  set('c', num(pick(x, 'course', 'heading', 'bearing', 'crs'), 0, 360));
  set('n', num(pick(x, 'satellites', 'sat'), 0, 99));
  set('acc', num(pick(x, 'accuracy', 'acc'), 0, 5000));
  set('T', num(pick(x, 'temperature', 'temp'), -90, 70), 1);
  set('p', num(pick(x, 'pressure', 'pres'), 100, 1100), 1);
  set('h', num(pick(x, 'humidity', 'hum'), 0, 100), 1);
  set('g', num(pick(x, 'lidar_distance_m', 'agl'), 0, 2000), 1);
  set('vs', num(pick(x, 'vario_ms', 'vs'), -40, 40), 2);
  set('rb', num(pick(x, 'remaining_kg', 'ballast_kg', 'rb'), 0, 3000), 1);
  set('bat', num(pick(x, 'battery', 'bat'), 0, 100));
  set('fu', num(pick(x, 'fuel_pct', 'fuel', 'fu'), 0, 100));
  set('he', num(pick(x, 'envelope_c', 'envelope_temp', 'he'), -40, 200));
  const db = num(pick(x, 'drop_kg', 'db'), 0, 3000); if (db) p.db = +db.toFixed(1);
  const e = String(x.event || '').toLowerCase().replace(/[^a-z_-]/g, '').slice(0, 20); if (e) p.e = e;
  return { p };
}

/* Landeerkennung: erst wenn die Fahrt in der Luft war (mehr als 20 m über Grund laut LiDAR oder 60 m über der tiefsten Höhe zu Beginn),
   dann LANDWIN lang praktisch kein Weg (unter 100 m in 3 min, d. h. < 2 km/h) und kaum Höhenänderung (< 15 m) – mit LiDAR zusätzlich < 3 m über Grund. */
export function airborne(r, p) {
  if (p.g != null && p.g > 20) return true;
  if (p.a == null) return false;
  if (p.t - r.tStart < 120000) r.a0 = r.a0 == null ? p.a : Math.min(r.a0, p.a);
  return r.a0 != null && p.a > r.a0 + LAND[typeOf(r.type, r.kind)].air;
}
export function detectLanding(rec, win, type) {
  const L = LAND[type === 'gas' ? 'gas' : 'hot']; win = win || L.win; if (!rec || rec.length < 4) return null;
  const e = rec[rec.length - 1], w = rec.filter(p => p.t >= e.t - win); if (w.length < 4 || e.t - w[0].t < win * 0.85) return null;
  let lo = Infinity, hi = -Infinity, gs = [];
  for (const p of w) { if (p.a != null) { lo = Math.min(lo, p.a); hi = Math.max(hi, p.a) } if (p.g != null) gs.push(p.g) }
  const moved = Math.max(...w.map(p => distKm(w[0], p)));
  if (moved > L.km) return null; if (isFinite(lo) && hi - lo > L.dz) return null;
  if (gs.length) { gs.sort((x, y) => x - y); if (gs[gs.length >> 1] > 3) return null }
  return { t: w[0].t, la: w[0].la, lo: w[0].lo, a: w[0].a, how: 'auto' };
}

/* Punkte in die Fahrt übernehmen. Verändert r; gibt die abzuschliessenden Blöcke zurück. */
export function ingest(r, raw, now) {
  const out = { acc: 0, dup: 0, rej: 0, why: [], blocks: [] }, bad = w => { out.rej++; if (out.why.length < 5 && !out.why.includes(w)) out.why.push(w) };
  const list = [];
  for (const x of raw.slice(0, TK.MAXPTS)) { const c = cleanPt(x, now); if (c.err) bad(c.err); else list.push(c.p) }
  if (raw.length > TK.MAXPTS) { out.rej += raw.length - TK.MAXPTS; out.why.push('höchstens ' + TK.MAXPTS + ' Punkte je Sendung') }
  list.sort((a, b) => (a.s != null && b.s != null ? a.s - b.s : 0) || a.t - b.t);
  r.tail = r.tail || []; r.rec = r.rec || []; r.blk = r.blk || []; r.drops = r.drops || [];
  for (const p of list) {
    if (p.s != null && p.s <= r.seq) { out.dup++; continue }
    const l = r.last;
    if (l && p.t < l.t - 1000) { bad('Zeit läuft rückwärts'); continue }
    if (l) { const d = distKm(l, p), h = Math.max(1, (p.t - l.t) / 1000) / 3600; if (d > 1 && d / h > 400) { bad('Positionssprung (über 400 km/h)'); continue }
      if (p.a != null && l.a != null && Math.abs(p.a - l.a) > 200 && Math.abs(p.a - l.a) / Math.max(1, (p.t - l.t) / 1000) > 50) delete p.a }
    if (p.s == null) p.s = r.seq + 1;
    r.seq = p.s; r.n = (r.n || 0) + 1;
    if (r.tStart == null) { r.tStart = p.t; r.p0 = { la: p.la, lo: p.lo } }
    if (l) r.dist = +((r.dist || 0) + distKm(l, p)).toFixed(3);
    if (p.a != null) r.maxA = Math.max(r.maxA == null ? -1e9 : r.maxA, p.a);
    if (p.rb != null) r.rb = p.rb;
    if (p.db || p.e === 'drop' || p.e === 'ballast') { r.drops.push({ t: p.t, la: p.la, lo: p.lo, a: p.a, kg: p.db || null }); if (r.drops.length > 200) r.drops.shift() }
    r.last = p; r.tail.push(p); out.acc++;
    r.rec.push({ t: p.t, la: p.la, lo: p.lo, a: p.a, g: p.g }); while (r.rec.length && r.rec[0].t < p.t - TK.REC) r.rec.shift(); if (r.rec.length > 400) r.rec.splice(0, r.rec.length - 400);
    if (!r.air && airborne(r, p)) r.air = true;
    if (r.status === 'plan') r.status = 'live';
    if (r.status === 'landed' && r.landed && ((p.a != null && r.landed.a != null && p.a > r.landed.a + 50) || (p.g != null && p.g > 30))) { r.status = 'live'; r.hops = (r.hops || 0) + 1; r.landed = null }
    if (r.status === 'live' && /^land/.test(p.e || '')) { r.status = 'landed'; r.landed = { t: p.t, la: p.la, lo: p.lo, a: p.a, how: 'gerät' } }
  }
  if (r.status === 'live' && r.air) { const L = detectLanding(r.rec, null, typeOf(r.type, r.kind)); if (L) { r.status = 'landed'; r.landed = L } }
  while (r.tail.length >= TK.TAIL) { const b = r.tail.splice(0, TK.TAIL), n = r.blk.length; r.blk.push([n, b[0].s, b[b.length - 1].s]); out.blocks.push({ n, pts: b }) }
  if (out.acc) r.inAt = now;
  return out;
}

/* Punkte ab Laufnummer since: Blöcke nur laden, wenn sie Neueres enthalten */
export async function pointsSince(kv, r, since) {
  let pts = [];
  for (const [n, , to] of r.blk || []) if (to > since) { const b = await kv.get(bkey(r.id, n), { type: 'json' }); if (b) pts = pts.concat(b.filter(p => p.s > since)) }
  return pts.concat((r.tail || []).filter(p => p.s > since));
}

/* Aufbewahrung in Sekunden (null = ohne Ablauf, archiviert) */
export const ttlOf = (r, now) => r.arch ? null : Math.max(3600, Math.ceil((Math.max(now, r.t0 || 0, r.landed ? r.landed.t : 0, r.inAt || 0) + TK.KEEP - now) / 1000));
/* Eigentümer als Metadaten (o): Listen liefern ihn ohne Einzel-Lesen – Kontolöschung ohne Voll-Scan (S-10) */
export const putRide = (kv, r, now) => { const t = ttlOf(r, now), o = { metadata: { o: r.owner } }; if (t) o.expirationTtl = t; return kv.put(rkey(r.id), JSON.stringify(r), o) };
export const putBlock = (kv, r, b, now) => { const t = ttlOf(r, now); return kv.put(bkey(r.id, b.n), JSON.stringify(b.pts), t ? { expirationTtl: t + 86400 } : {}) };

/* Gespeicherte Fahrt (trip:*): Bahn wie praxis.js dec() – Base64 aus Zahlen (Zeit in min, Position in 1/10000°, Höhe in 10 m, je als Differenz) */
export function decPath(s) {
  try { const a = atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/')).split(',').map(Number), p = []; let t = a[0], la = 0, lo = 0, z = 0;
    for (let i = 1; i + 3 < a.length; i += 4) { la += a[i]; lo += a[i + 1]; t += a[i + 2]; z += a[i + 3]; p.push({ lat: la / 1e4, lon: lo / 1e4, t: t * 60000, alt: z * 10 }) }
    return p.filter(q => isFinite(q.lat) && isFinite(q.lon)) } catch (e) { return [] }
}
/* Geplante Bahn bereinigen und ausdünnen */
export function cleanPlan(path) {
  if (!Array.isArray(path)) return [];
  let p = path.map(q => ({ lat: num(q && q.lat, -90, 90), lon: num(q && q.lon, -180, 180), t: num(q && q.t, 1e12, 9e12), alt: num(q && (q.alt != null ? q.alt : q.ft != null ? q.ft * 0.3048 : null), -500, 15000) }))
    .filter(q => q.lat != null && q.lon != null).map(q => { const o = { lat: +q.lat.toFixed(5), lon: +q.lon.toFixed(5) }; if (q.t != null) o.t = Math.round(q.t); if (q.alt != null) o.alt = Math.round(q.alt); return o });
  if (p.length > TK.PLAN) { const st = (p.length - 1) / (TK.PLAN - 1), o = []; for (let i = 0; i < TK.PLAN; i++) o.push(p[Math.round(i * st)]); p = o }
  return p.length >= 2 ? p : [];
}
/* Was die Seite von einer Fahrt sieht (ohne Geräte-Fingerabdruck und interne Fenster) */
export function pubRide(r, email) {
  return { id: r.id, title: r.title, kind: r.kind || 'hot', type: typeOf(r.type, r.kind), pilot: r.pilot || '', col: colOf(r.owner), p0: r.p0 || null, mine: r.owner === email, status: r.status, t0: r.t0, created: r.created, tStart: r.tStart || null, n: r.n || 0, seq: r.seq || 0,
    dist: r.dist || 0, maxA: r.maxA == null ? null : r.maxA, rb: r.rb == null ? null : r.rb, last: r.last || null, landed: r.landed || null, hops: r.hops || 0, drops: r.drops || [], plan: r.plan || [], arch: !!r.arch, ended: r.ended || null, trip: r.trip || null, site: r.site || '', tz: r.tz || null, viewLink: !!r.view, book: !!(r.arch && r.status === 'ended'), dev: !!r.dev, inAt: r.inAt || null, note: r.note || '' };
}

/* Lerneintrag aus einer Live-Fahrt: gleiches Format wie «Nachrechnen» (functions/api/nach.js) – nur Vergleichswerte je Abschnitt
   [Höhe m, Zeit, Ist km/h, Modell km/h, Ist-Kurs °, Modell-Kurs °], nicht die Spur – dazu je Modell (ICON, ECMWF, GFS, Strasi) die Kennzahlen,
   aus denen das Strasi-Modell die Gewichte der Modelle lernt (tools/learn.js). */
const f1 = v => isFinite(+v) && v !== null && v !== '' ? Math.round(+v * 10) / 10 : null;
const st1 = o => o && typeof o === 'object' ? { n: Math.max(0, Math.floor(+o.n || 0)), k: isFinite(+o.k) && o.k != null ? Math.round(+o.k * 1000) / 1000 : null, dd: f1(o.dd), ve: f1(o.ve), mae: f1(o.mae) } : null;
export const MODS_LIVE = ['icon_seamless', 'ecmwf_ifs025', 'gfs_seamless', 'strasi'];
export function nachRec(b, r, now, prev) {
  b = b && typeof b === 'object' ? b : {};
  const seg = (Array.isArray(b.seg) ? b.seg : []).slice(0, 400).map(x => Array.isArray(x) ? [Math.round(+x[0]), Math.round(+x[1] / 60000), f1(x[2]), f1(x[3]), Math.round(+x[4]), Math.round(+x[5])] : null)
    .filter(x => x && x.every(v => v != null && isFinite(v)));
  if (!seg.length) return null;
  const mods = {}; for (const m of MODS_LIVE) { const x = st1(b.mods && b.mods[m]); if (x && x.n) mods[m] = x }
  const t0 = r.tStart || (seg[0][1] * 60000), t1 = r.landed ? r.landed.t : (r.last ? r.last.t : t0);
  return { id: 'live' + r.id, email: r.owner, at: now, ver: ((prev && prev.ver) || 0) + 1, first: (prev && (prev.first || prev.at)) || now, sig: 'live|' + r.id, src: 'live', ride: r.id, type: typeOf(r.type, r.kind), name: 'Live: ' + String(r.title || 'Fahrt').slice(0, 100), model: String(b.model || 'best_match').slice(0, 40), gas: typeOf(r.type, r.kind) === 'gas',
    tot: st1(b.tot), bands: (Array.isArray(b.bands) ? b.bands : []).slice(0, 8).map(x => Object.assign({ b: [+(x.b && x.b[0]) || 0, +(x.b && x.b[1]) || 0] }, st1(x))), mods,
    tracks: [{ id: 'live:' + r.id, t0, t1, dist: f1(r.dist || 0), seg }] };
}

/* Fehlversuche je Adresse (falsches Geräte-Token, falscher Ansichts-Schlüssel) bremsen: nur der Fehlschlag schreibt, ein gültiger Abruf kostet keinen Schreibvorgang */
export async function blocked(kv, kind, ip, max) { const a = ((await kv.get('try:' + kind + ':' + ip, { type: 'json' }).catch(() => null)) || []).filter(t => Date.now() - t < 900000); return a.length >= (max || 20) }
export async function strike(kv, kind, ip) { const k = 'try:' + kind + ':' + ip, now = Date.now(); const a = ((await kv.get(k, { type: 'json' }).catch(() => null)) || []).filter(t => now - t < 900000); a.push(now); await kv.put(k, JSON.stringify(a.slice(-30)), { expirationTtl: 900 }).catch(() => {}) }
/* Zugang der Eigentümer einer Liste von Fahrten (je Adresse nur einmal nachschlagen) */
export function ownerCheck(env, trackOk) { const m = new Map(); return email => { if (!m.has(email)) m.set(email, trackOk(env, email)); return m.get(email) } }
/* Was ein Ansichts-Link zeigt: dieselbe Ansicht mit allen Infos dieser einen Fahrt (Spur, Bordwerte, Plan, Modelle, Strasi, Soll/Ist) – nur lesend.
   Keine Mailadressen, kein Name des Kontos, keine Verweise auf gespeicherte Fahrten oder andere Fahrten. */
export function viewRide(r) {
  const p = pubRide(r, '');
  for (const k of ['mine', 'ownerName', 'trip', 'dev', 'viewLink', 'note']) delete p[k];
  p.view = true; return p;
}

/* Analyse und Lernstand zur Antwort legen (anaQ: Stand, den der Abrufer schon hat → nicht nochmals schicken) */
export async function withAna(kv, r, p, anaQ) {
  const A = await kv.get(akey(r.id), { type: 'json' }); if (!A) return p;
  p.anaAt = A.at || null; p.learn = A.learn || null; p.post = A.post || null; p.analysed = A.analysed || null; if (!(anaQ && +anaQ === A.at)) p.ana = A.ana || null; return p;
}

/* Pilot sichtbar: Vorname und Initial des Nachnamens (nie die Adresse); eigene Farbe je Pilot für Symbol und Liste */
/* Name nach aussen: der vom Piloten gewählte Anzeigename (Username oder Vorname + Initial), nie die Adresse oder der volle Name */
export const pilotOf = u => displayName(u).slice(0, 40);
export const PCOL = ['#008bd2', '#c2185b', '#e67e22', '#2e8b57', '#8e44ad', '#b8860b', '#00838f', '#6d4c41'];
export const colOf = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PCOL[h % PCOL.length] };

/* Benachrichtigen, wenn ein Pilot live geht: genau einmal je Fahrt (Marker r.notified, gesetzt vom Ingest), nie an den Piloten selbst.
   An alle Konten mit Zugang, die ihn als Favoriten markiert haben und die Fahrt nach seeOf sehen dürfen (einseitig, Index fol:<Pilot> – kein Durchsuchen aller Konten): Web Push auf ihre Geräte, sonst – wenn gewählt – E-Mail. Keine Positionen im Text. */
const liveTitle = (l, pilot, gas) => ({ de: (pilot || 'Ein Pilot') + ' ist live (' + (gas ? 'Gas' : 'Heissluft') + ')', en: (pilot || 'A pilot') + ' is live (' + (gas ? 'gas' : 'hot air') + ')', fr: (pilot || 'Un pilote') + ' est en direct (' + (gas ? 'gaz' : 'air chaud') + ')' })[l];
export async function notifyLive(env, kv, r, deps) {
  const ty = typeOf(r.type, r.kind) === 'gas' ? 'Gas' : 'Heissluft', msg = { title: (r.pilot || 'Ein Pilot') + ' ist live (' + ty + ')', body: String(r.title || '').slice(0, 80) + ' – tippen zum Verfolgen', url: '/track#ride=' + r.id, tag: 'live-' + r.id };
  let n = 0, m = 0; const F = (await kv.get('fol:' + r.owner, { type: 'json' }).catch(() => null)) || [];
  for (const em of F) { if (em === r.owner) continue; const u = await kv.get('u:' + em, { type: 'json' }); if (!u || !(u.follow || []).includes(r.owner) || (u.fpush && u.fpush[r.owner] === false) || !deps.trackOf(env, u.email, u)) continue;
    /* nur wer die Fahrt sehen darf (S-03/G-S-07: keine Testkonten); ohne Prüffunktion keine Meldung. Abos bleiben, sie werden nur nicht beliefert. */
    if (!deps.seeOf || !deps.seeOf(env, u.email, u)(r.owner)) continue;
    /* Mitteilung in der Sprache des Empfängers (de, en, fr) */
    const fl = langOf(u, await kv.get('pref:' + u.email, { type: 'json' }).catch(() => null)), gasR = typeOf(r.type, r.kind) === 'gas', ttl = liveTitle(fl, r.pilot, gasR);
    const got = await deps.pushUser(env, kv, u.email, fl === 'de' ? msg : Object.assign({}, msg, { title: ttl, body: String(r.title || '').slice(0, 80) + (fl === 'fr' ? ' – touche pour suivre' : ' – tap to follow') }), deps.fetcher); n += got;
    if (!got && u.pushMail && deps.mailReady(env)) { { const FMl = followMail(fl, ttl, new URL(deps.origin).origin + msg.url); if (await deps.sendMail(env, u.email, FMl.subject, FMl.text)) m++ } } }
  return { push: n, mail: m };
}

/* ---------- Indizes, damit nichts mit der Zahl der Nutzer oder Fahrten linear wächst ----------
   tidx:act          aktive Fahrten (geplant, live, gelandet) und solche, die vor höchstens 48 h endeten: [{ id, o, t, e }]
   tidx:book:<email> Fahrtenbuch eines Piloten: [id, …] (höchstens TK.MAXBOOK)
   pidx              Namensindex der freigeschalteten Konten: [{ id, n: 'Vorname I.', k: Suchtext, e: Adresse (nur Server) }]
   fol:<email>       wer diesem Piloten folgt (Favorit): [Adresse, …] – für die Push-Nachricht beim Start */
const ACT = 'tidx:act', RECENT = 48 * 36e5;
export async function actList(kv) { return (await kv.get(ACT, { type: 'json' }).catch(() => null)) || [] }
export async function actSet(kv, id, owner, ended) {
  const now = Date.now(); let L = (await actList(kv)).filter(x => x.id !== id && !(x.e && now - x.e > RECENT));
  if (id && ended !== null) L.push({ id, o: owner, t: now, e: ended || 0 }); await kv.put(ACT, JSON.stringify(L.slice(-2000)));
}
export async function actDrop(kv, id) { const L = await actList(kv); if (L.some(x => x.id === id)) await kv.put(ACT, JSON.stringify(L.filter(x => x.id !== id))) }
export async function bookList(kv, email) { return (await kv.get('tidx:book:' + email, { type: 'json' }).catch(() => null)) || [] }
export async function bookAdd(kv, email, id) { const L = (await bookList(kv, email)).filter(x => x !== id); L.push(id); await kv.put('tidx:book:' + email, JSON.stringify(L)); return L.length }
export async function bookDrop(kv, email, id) { const L = await bookList(kv, email); if (L.includes(id)) await kv.put('tidx:book:' + email, JSON.stringify(L.filter(x => x !== id))) }
/* Namensindex: nur freigeschaltete Konten; Name = Vorname + Initial; die Adresse bleibt auf dem Server */
export const pidOf = async (sha, email) => (await sha('f|' + String(email).toLowerCase())).slice(0, 16);
export async function pidxPut(kv, sha, u, on) {
  const L = ((await kv.get('pidx', { type: 'json' }).catch(() => null)) || []).filter(x => x.e !== u.email);
  if (on) { const n = pilotOf(u); L.push({ id: await pidOf(sha, u.email), n, k: searchKey(u), e: u.email }) }
  await kv.put('pidx', JSON.stringify(L));
}
export async function pidxFind(kv, q, max, skip) {
  q = String(q || '').toLowerCase().trim(); if (q.length < 2) return []; const L = (await kv.get('pidx', { type: 'json' }).catch(() => null)) || [], out = [];
  for (const x of L) { if (x.e === skip) continue; if (x.k.split(/\s+/).some(w => w.startsWith(q)) || x.k.startsWith(q)) { out.push({ id: x.id, name: x.n }); if (out.length >= (max || 8)) break } }
  return out;
}
export async function pidxById(kv, ids) { const L = (await kv.get('pidx', { type: 'json' }).catch(() => null)) || [], S = new Set(ids); return L.filter(x => S.has(x.id)) }
export async function folSet(kv, pilot, follower, on) { const k = 'fol:' + pilot, L = ((await kv.get(k, { type: 'json' }).catch(() => null)) || []).filter(e => e !== follower); if (on) L.push(follower); await kv.put(k, JSON.stringify(L.slice(-5000))) }

/* Archiv aller beendeten Fahrten – nur für den Betreiber (Admin). Index statt Durchsuchen:
     tidx:day:<JJJJ-MM-TT>  Kurzzeilen der an diesem Tag (Zürich) gestarteten, beendeten Fahrten [{ id, t, dur, km, ty, p, pid, ti }]
     tidx:days              { 'JJJJ-MM-TT': Anzahl } – daraus baut die Seite Jahr → Monat → Tag
   Keine Mailadressen: Pilot nur als Anzeigename (Vorname + Initial) und pid (Hash). */
const DAYF = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayOf = t => DAYF.format(new Date(t));
export const archT = r => r.tStart || r.t0 || r.created || r.ended || 0;
export function archRow(r, pid) {
  const t = archT(r), t1 = r.landed ? r.landed.t : r.last ? r.last.t : null;
  return { id: r.id, t, dur: r.tStart && t1 ? Math.max(0, t1 - r.tStart) : null, km: r.dist ? Math.round(r.dist * 10) / 10 : null, ty: typeOf(r.type, r.kind), p: String(r.pilot || '').slice(0, 40), pid: pid || '', ti: String(r.title || '').slice(0, 80) };
}
async function daysPut(kv, day, n) { const D = (await kv.get('tidx:days', { type: 'json' }).catch(() => null)) || {}; if (n) D[day] = n; else delete D[day]; await kv.put('tidx:days', JSON.stringify(D)) }
export async function archAdd(kv, r, pid) {
  const day = dayOf(archT(r)), k = 'tidx:day:' + day, L = ((await kv.get(k, { type: 'json' }).catch(() => null)) || []).filter(x => x.id !== r.id);
  L.push(archRow(r, pid)); L.sort((a, b) => b.t - a.t); await kv.put(k, JSON.stringify(L)); await daysPut(kv, day, L.length);
}
export async function archDrop(kv, r) {
  const day = dayOf(archT(r)), k = 'tidx:day:' + day, L = (await kv.get(k, { type: 'json' }).catch(() => null)) || [];
  if (!L.some(x => x.id === r.id)) return; const M = L.filter(x => x.id !== r.id);
  if (M.length) await kv.put(k, JSON.stringify(M)); else await kv.delete(k); await daysPut(kv, day, M.length);
}
