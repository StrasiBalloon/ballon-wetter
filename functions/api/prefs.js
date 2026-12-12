import { J, DB, session, body } from '../../lib/auth.js';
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
  const b = await body(request), kv = DB(env), now = Date.now(), cur = await load(kv, s.email);
  if (cur.at && now - cur.at < 2000) return J({ error: true, code: 'rate', retry: 2 }, 429);
  const r = merge(cur, b.ch || {}, b.since, now);
  if (r.error) return J({ error: true, code: r.error, reason: r.error === 'size' ? 'Die Einstellungen sind zu gross (höchstens ' + Math.round(MAXBYTES / 1024) + ' KB je Konto).' : 'Zu viele Einstellungen.' }, 413);
  if (r.applied.length) { await keepOld(kv, s.email, r.conflicts); await save(kv, s.email, r.next) }
  const P = r.applied.length ? r.next : cur;
  return J(Object.assign({}, P, { now, applied: r.applied, kept: r.kept, conflicts: r.conflicts.map(c => c.k), rejected: r.rejected }), 200, { 'cache-control': 'private, no-store' });
}
