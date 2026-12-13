import { J, DB } from '../../lib/auth.js';
import { blocked, strike } from '../../lib/track.js';
import { okSid, kShr, pubSnap } from '../../lib/share.js';
/* Geteilte Fahrt ansehen – ohne Konto, ohne Cookie. Die Kennung kommt im Kopf «X-BM-Share» (die Seite trägt sie hinter # in der Adresse,
   so landet sie weder in Server-Protokollen noch im Referrer). Liefert nur die gespeicherte Momentaufnahme (Positivliste), nie den Eigentümer.
   Falsche Kennungen werden je Adresse gebremst; Abrufe je Adresse und Instanz gedrosselt. Keine Protokolleinträge. */
const HITS = new Map();
const busy = (ip, now) => { let e = HITS.get(ip); if (!e || now - e.t > 600000) { e = { t: now, n: 0 }; HITS.set(ip, e) } e.n++; if (HITS.size > 5000) HITS.clear(); return e.n > 60 };
const H = { 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' };
export async function onRequestGet({ request, env }) {
  const kv = DB(env); if (!kv) return J({ error: true, code: 'store' }, 503, H);
  const ip = request.headers.get('cf-connecting-ip') || 'x', id = String(request.headers.get('x-bm-share') || '').trim().toLowerCase();
  if (busy(ip, Date.now()) || await blocked(kv, 'shrview', ip)) return J({ error: true, code: 'limit' }, 429, Object.assign({ 'retry-after': '60' }, H));
  const rec = okSid(id) ? await kv.get(kShr(id), { type: 'json' }) : null;
  if (!rec || !(rec.exp > Date.now())) { await strike(kv, 'shrview', ip); return J({ error: true, code: 'gone' }, 404, H) }
  return J({ snap: pubSnap(rec) }, 200, H);
}
