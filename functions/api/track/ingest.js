import { J, DB, session, sha, trackOk, trackOf, mailReady, sendMail } from '../../../lib/auth.js';
import { pushUser } from '../../../lib/push.js';
import { TK, rkey, okId, ingest, putRide, putBlock, blocked as blk, strike as stk, notifyLive } from '../../../lib/track.js';
/* Live-Tracking: Punkte annehmen.
   1. Cockpit (Handy an Bord, angemeldet): POST { ride, points:[…] } mit Sitzung – nur für eigene Fahrten und nur für freigeschaltete Konten.
   2. Andere Geräte (Traccar, OsmAnd, Tasker, eigene App): Geräte-Token der Fahrt, ohne Sitzung –
      Kopf «Authorization: Bearer <token>» oder «X-BM-Token», bei OsmAnd/Traccar auch ?id=<token>.
      Körper: JSON (ein Punkt, Liste oder { points|locations:[…] }) oder Formular/Abfrage im OsmAnd-Format (lat, lon, timestamp, altitude, speed in Knoten).
      Das Token gilt nur, solange der Eigentümer für «Fahrt verfolgen» freigeschaltet ist.
   Grenzen: Körper bis 96 KB, 600 Punkte je Sendung, höchstens eine Sendung je 4 s und Fahrt; Fehlversuche mit falschem Token werden gebremst.
   Protokolliert wird nichts davon (keine Positionen in Logs). */
const ipOf = rq => rq.headers.get('cf-connecting-ip') || 'x';
const blocked = (env, ip) => blk(DB(env), 'trkin', ip), strike = (env, ip) => stk(DB(env), 'trkin', ip);

function osm(q) {
  const g = k => q.get(k); if (g('lat') == null || g('lon') == null) return null;
  const sp = g('speed'); return [{ lat: g('lat'), lon: g('lon'), timestamp: g('timestamp'), altitude: g('altitude'), speed_kmh: sp != null && sp !== '' ? +sp * 1.852 : null, course: g('bearing') || g('heading'), accuracy: g('accuracy') || g('hdop'), satellites: g('sat') }];
}
async function handle(request, env, waitUntil) {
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
    if (!r || !r.dev || r.dev !== await sha(String(tok)) || !(await trackOk(env, r.owner))) { await strike(env, ip); return J({ error: true, reason: 'Geräte-Token ungültig' }, 401) }
  } else {
    const s = await session(request, env);
    if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden oder Geräte-Token mitschicken' }, 401);
    if (!(await trackOk(env, s.email, s.u))) return J({ error: true, code: 'track', reason: 'Kein Zugang' }, 403);
    const id = String(b && b.ride || ''); r = okId(id) ? await DB(env).get(rkey(id), { type: 'json' }) : null;
    if (!r) return J({ error: true, reason: 'Fahrt nicht gefunden' }, 404);
    if (r.owner !== s.email) return J({ error: true, reason: 'Nur auf eigene Fahrten senden' }, 403);
  }
  if (r.status === 'ended') return J({ error: true, code: 'ended', reason: 'Die Fahrt ist beendet' }, 409);
  if (!raw.length) return J({ ok: true, acc: 0, dup: 0, rej: 0, seq: r.seq, status: r.status });
  if (r.inAt && now - r.inAt < TK.MININT) return J({ error: true, code: 'rate', reason: 'Zu schnell – höchstens alle 4 s senden', retry: Math.ceil((TK.MININT - (now - r.inAt)) / 1000) }, 429);
  const was = r.status, o = ingest(r, raw, now);
  for (const blk of o.blocks) await putBlock(DB(env), r, blk, now);
  const first = was === 'plan' && r.status === 'live' && !r.notified; if (first) r.notified = now;
  if (o.acc || o.blocks.length) await putRide(DB(env), r, now);
  /* erste gültige Position: Favoriten benachrichtigen – genau einmal je Fahrt (Marker r.notified), im Hintergrund */
  if (first) { const job = notifyLive(env, DB(env), r, { trackOf, pushUser, mailReady, sendMail, origin: request.url }).catch(() => null); if (waitUntil) waitUntil(job); else await job }
  return J({ ok: true, acc: o.acc, dup: o.dup, rej: o.rej, why: o.why, seq: r.seq, status: r.status });
}
export const onRequestPost = ({ request, env, waitUntil }) => handle(request, env, waitUntil);
export const onRequestGet = ({ request, env, waitUntil }) => handle(request, env, waitUntil);
