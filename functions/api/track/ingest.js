import { J, DB, session, sha, trackOk } from '../../../lib/auth.js';
import { TK, rkey, okId, ingest, putRide, putBlock } from '../../../lib/track.js';
/* Live-Tracking: Punkte annehmen.
   1. Cockpit (Handy an Bord, angemeldet): POST { ride, points:[…] } mit Sitzung – nur für eigene Fahrten und nur für Konten in TRACK_USERS.
   2. Andere Geräte (Traccar, OsmAnd, Tasker, eigene App): Geräte-Token der Fahrt, ohne Sitzung –
      Kopf «Authorization: Bearer <token>» oder «X-BM-Token», bei OsmAnd/Traccar auch ?id=<token>.
      Körper: JSON (ein Punkt, Liste oder { points|locations:[…] }) oder Formular/Abfrage im OsmAnd-Format (lat, lon, timestamp, altitude, speed in Knoten).
      Das Token gilt nur, solange die Fahrt einem der berechtigten Konten gehört.
   Grenzen: Körper bis 96 KB, 600 Punkte je Sendung, höchstens eine Sendung je 4 s und Fahrt; Fehlversuche mit falschem Token werden gebremst.
   Protokolliert wird nichts davon (keine Positionen in Logs). */
const ipOf = rq => rq.headers.get('cf-connecting-ip') || 'x';
async function blocked(env, ip) { const a = ((await DB(env).get('try:trkin:' + ip, { type: 'json' }).catch(() => null)) || []).filter(t => Date.now() - t < 900000); return a.length >= 20 }
async function strike(env, ip) { const k = 'try:trkin:' + ip, now = Date.now(); const a = ((await DB(env).get(k, { type: 'json' }).catch(() => null)) || []).filter(t => now - t < 900000); a.push(now); await DB(env).put(k, JSON.stringify(a.slice(-30)), { expirationTtl: 900 }).catch(() => {}) }

function osm(q) {
  const g = k => q.get(k); if (g('lat') == null || g('lon') == null) return null;
  const sp = g('speed'); return [{ lat: g('lat'), lon: g('lon'), timestamp: g('timestamp'), altitude: g('altitude'), speed_kmh: sp != null && sp !== '' ? +sp * 1.852 : null, course: g('bearing') || g('heading'), accuracy: g('accuracy') || g('hdop'), satellites: g('sat') }];
}
async function handle(request, env) {
  if (!DB(env)) return J({ error: true, reason: 'Speicher fehlt' }, 503);
  const ip = ipOf(request), u = new URL(request.url), now = Date.now();
  if (+(request.headers.get('content-length') || 0) > TK.MAXBODY) return J({ error: true, reason: 'Sendung zu gross' }, 413);
  const txt = request.method === 'POST' ? await request.text() : '';
  if (txt.length > TK.MAXBODY) return J({ error: true, reason: 'Sendung zu gross' }, 413);
  let b = null, raw = null; const ct = request.headers.get('content-type') || '';
  if (/json/.test(ct) || /^\s*[[{]/.test(txt)) { try { b = JSON.parse(txt) } catch (e) { return J({ error: true, reason: 'JSON nicht lesbar' }, 400) } }
  const form = !b && txt ? new URLSearchParams(txt) : null;
  if (Array.isArray(b)) raw = b; else if (b && Array.isArray(b.points)) raw = b.points; else if (b && Array.isArray(b.locations)) raw = b.locations; else if (b && (b.lat != null || b.latitude != null)) raw = [b];
  else raw = osm(form && form.get('lat') != null ? form : u.searchParams) || [];
  /* wer sendet? */
  const auth = request.headers.get('authorization') || '', tok = (/^Bearer\s+(\S+)$/i.exec(auth) || [])[1] || request.headers.get('x-bm-token') || u.searchParams.get('token') || u.searchParams.get('id') || (form && form.get('id')) || (b && !Array.isArray(b) && b.token) || '';
  let r = null;
  if (tok) {
    if (await blocked(env, ip)) return J({ error: true, reason: 'Zu viele Fehlversuche – bitte in 15 Minuten nochmals' }, 429);
    const id = String(tok).split('.')[0]; r = okId(id) ? await DB(env).get(rkey(id), { type: 'json' }) : null;
    if (!r || !r.dev || r.dev !== await sha(String(tok)) || !trackOk(env, r.owner)) { await strike(env, ip); return J({ error: true, reason: 'Geräte-Token ungültig' }, 401) }
  } else {
    const s = await session(request, env);
    if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden oder Geräte-Token mitschicken' }, 401);
    if (!trackOk(env, s.email)) return J({ error: true, code: 'track', reason: 'Kein Zugang' }, 403);
    const id = String(b && b.ride || ''); r = okId(id) ? await DB(env).get(rkey(id), { type: 'json' }) : null;
    if (!r) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
    if (r.owner !== s.email) return J({ error: true, reason: 'Nur auf eigene Fahrten senden' }, 403);
  }
  if (r.status === 'ended') return J({ error: true, code: 'ended', reason: 'Die Fahrt ist beendet' }, 409);
  if (!raw.length) return J({ ok: true, acc: 0, dup: 0, rej: 0, seq: r.seq, status: r.status });
  if (r.inAt && now - r.inAt < TK.MININT) return J({ error: true, code: 'rate', reason: 'Zu schnell – höchstens alle 4 s senden', retry: Math.ceil((TK.MININT - (now - r.inAt)) / 1000) }, 429);
  const o = ingest(r, raw, now);
  for (const blk of o.blocks) await putBlock(DB(env), r, blk, now);
  if (o.acc || o.blocks.length) await putRide(DB(env), r, now);
  return J({ ok: true, acc: o.acc, dup: o.dup, rej: o.rej, why: o.why, seq: r.seq, status: r.status });
}
export const onRequestPost = ({ request, env }) => handle(request, env);
export const onRequestGet = ({ request, env }) => handle(request, env);
