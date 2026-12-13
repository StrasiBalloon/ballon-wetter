import { J, DB, body, norm, adminOnly } from '../../../lib/auth.js';
/* Nur Admin (prüft jede Funktion selbst, zusätzlich der Türsteher): Nutzer-Protokoll und Fehlerberichte.
   GET ?email=…&day=JJJJ-MM-TT → Schritte dieses Nutzers an diesem Tag · GET ?bug=<Nr.> → ein Bericht ganz · GET → Liste der Berichte
   POST { bug, done } erledigt/offen · POST { bug, del: true } löschen */
export async function onRequestGet(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const u = new URL(request.url), email = norm(u.searchParams.get('email')), day = String(u.searchParams.get('day') || '').replace(/[^0-9-]/g, ''), bug = String(u.searchParams.get('bug') || '').replace(/[^a-f0-9]/g, '');
  if (bug) { const r = await DB(env).get('bug:' + bug, { type: 'json' }); return r ? J({ bug: r }) : J({ error: true, reason: 'Bericht nicht gefunden' }, 404) }
  if (email) { const ev = [], days = new Set(); let cur;
    do { const l = await DB(env).list({ prefix: 'log:' + email + ':' + (day ? day + ':' : ''), cursor: cur }); for (const k of l.keys) { days.add(k.name.split(':').slice(-2)[0]); if (day) { const r = await DB(env).get(k.name, { type: 'json' }); if (Array.isArray(r)) ev.push(...r) } } cur = l.list_complete ? null : l.cursor } while (cur);
    return J({ email, day, days: [...days].sort().reverse(), ev: ev.sort((a, b) => a.t - b.t) }) }
  const bugs = []; let cur;
  do { const l = await DB(env).list({ prefix: 'bug:', cursor: cur }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r) bugs.push({ id: r.id, at: r.at, email: r.email, name: r.name, text: r.text.slice(0, 300), done: !!r.done, ver: r.info && r.info.ver, tab: r.info && r.info.tab }) } cur = l.list_complete ? null : l.cursor } while (cur);
  return J({ bugs: bugs.sort((a, b) => b.at - a.at) });
}
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const b = await body(request), id = String(b.bug || '').replace(/[^a-f0-9]/g, ''), r = id ? await DB(env).get('bug:' + id, { type: 'json' }) : null; if (!r) return J({ error: true, reason: 'Bericht nicht gefunden' }, 404);
  if (b.del) { await DB(env).delete('bug:' + id); return J({ ok: true }) }
  r.done = !!b.done; await DB(env).put('bug:' + id, JSON.stringify(r), { expirationTtl: 365 * 86400, metadata: { e: r.email } }); return J({ ok: true });
}
