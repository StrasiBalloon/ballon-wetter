import { J, DB, sha, trackOk } from '../../../lib/auth.js';
import { no, TK, rkey, okId, pointsSince, viewRide, blocked, strike, withAna } from '../../../lib/track.js';
/* Ansichts-Link einer einzelnen Fahrt – ohne Konto, ohne Cookie. Der Schlüssel kommt im Kopf «X-BM-View» (nicht in der Adresse, damit er nicht in Logs landet).
   GET ?since=<Laufnummer>&ana=<Stand> → { ride, pts }: dieselbe Ansicht mit allen Infos DIESER Fahrt (Spur, Bordwerte, Plan, Modelle, Strasi, Soll/Ist),
   nur lesend. Keine Mailadressen, keine Namen der Konten, keine anderen Fahrten, keine Schreibrechte. Gültig, solange der Eigentümer den Link nicht widerrufen oder erneuert hat und die Fahrt nicht abgelaufen ist
   (30 Tage nach der Landung, ausser Archiv). Falsche Schlüssel werden je Adresse gebremst. */
export async function onRequestGet({ request, env }) {
  if (!DB(env)) return no('store', 503);
  const kv = DB(env), ip = request.headers.get('cf-connecting-ip') || 'x', key = String(request.headers.get('x-bm-view') || '').trim();
  if (await blocked(kv, 'trkview', ip)) return no('locked', 429);
  const id = key.split('.')[0], r = okId(id) && key.length < 120 ? await kv.get(rkey(id), { type: 'json' }) : null;
  if (!r || !r.view || r.view !== await sha(key)) { await strike(kv, 'trkview', ip); return no('view', 404) }
  if (!r.arch && r.landed && Date.now() > r.landed.t + TK.KEEP) return no('viewold', 410);
  if (!(await trackOk(env, r.owner))) return no('view', 404);
  const since = Math.max(0, Math.floor(+new URL(request.url).searchParams.get('since') || 0));
  const pts = (await pointsSince(kv, r, since)).map(p => { const q = Object.assign({}, p); delete q.acc; return q });
  const p = viewRide(r), u = new URL(request.url); if (since > 0) p.plan = undefined; await withAna(kv, r, p, u.searchParams.get('ana'));
  return J({ ride: p, pts, now: Date.now() }, 200, { 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' });
}
