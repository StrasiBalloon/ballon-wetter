import { J, DB, session, body, rnd, pause } from '../../lib/auth.js';
import { load, save, merge, keepOld, MAXBYTES } from '../../lib/prefs.js';
/* Einstellungen je Konto (lib/prefs.js). GET → { schema, rev, at, f, now }   POST { since, ch: { feld: { v, t } } } → zusammengeführter Stand + was übernommen/behalten wurde.
   Schreibrate: höchstens ein Schreiben je 2 s und Konto (das Gerät bündelt ohnehin mehrere Sekunden). */
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const P = await load(DB(env), s.email); return J(Object.assign({}, P, { now: Date.now() }), 200, { 'cache-control': 'private, no-store' });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (+(request.headers.get('content-length') || 0) > MAXBYTES * 2) return J({ error: true, code: 'big', reason: 'Zu viele Einstellungen auf einmal.' }, 413);
  const b = await body(request), kv = DB(env), now = Date.now(); let cur = await load(kv, s.email);
  if (cur.at && now - cur.at < 2000) return J({ error: true, code: 'rate', retry: 2 }, 429);
  /* Lesen – Mischen – Schreiben mit Schreibmarke (w) und Nachlesen: hat inzwischen ein anderes Gerät geschrieben, wird dessen Stand neu gelesen
     und die Änderung dieses Geräts nochmals daraufgemischt (höchstens 4 Versuche). Klappt es nicht, meldet der Server «busy» – das Gerät
     behält seine Änderung und schickt sie erneut (nichts wird als übernommen gemeldet, was nicht gespeichert ist). */
  /* zweite, verzögerte Prüfung nur, wenn ein anderes Gerät eben erst geschrieben hat oder ein Wettlauf beobachtet wurde – sonst reicht ein Nachlesen */
  let r = null, done = false, first = null, seen = 0, need = cur.at && now - cur.at < 15000 ? 2 : 1;
  /* gilt als gespeichert, wenn jedes übernommene Feld im aktuellen Stand steht (oder dort inzwischen ein neuerer Wert) */
  const has = (P, ks, nx) => ks.every(k => P.f[k] && (P.f[k].t > nx.f[k].t || JSON.stringify(P.f[k]) === JSON.stringify(nx.f[k])));
  for (let i = 0; i < 8; i++) {
    if (i) cur = await load(kv, s.email);
    if (first && has(cur, first.applied, first.next)) { if (++seen >= need) { done = true; break } await pause(); continue }
    if (first) need = 2; seen = 0;
    r = merge(cur, b.ch || {}, b.since, now, !(+b.v >= 2));
    if (r.error) return J({ error: true, code: r.error, reason: r.error === 'size' ? 'Die Einstellungen sind zu gross (höchstens ' + Math.round(MAXBYTES / 1024) + ' KB je Konto).' : 'Zu viele Einstellungen.' }, 413);
    if (!first) first = r;
    if (!r.applied.length) { done = true; break }
    r.next.w = rnd(6); await keepOld(kv, s.email, r.conflicts); await save(kv, s.email, r.next);
  }
  if (first && r !== first) { r = Object.assign({}, r, { applied: first.applied, kept: first.kept, conflicts: first.conflicts, rejected: first.rejected }) }
  if (done && first && first.applied.length) r.next = await load(kv, s.email);
  if (!done) return J({ error: true, code: 'busy', retry: 2, reason: 'Gerade schreibt ein anderes Gerät – bitte gleich nochmals.' }, 429);
  const P = r.applied.length ? r.next : cur;
  return J(Object.assign({}, P, { now, applied: r.applied, kept: r.kept, conflicts: r.conflicts.map(c => c.k), rejected: r.rejected }), 200, { 'cache-control': 'private, no-store' });
}
