import { J, DB, body, adminOnly } from '../../../lib/auth.js';
/* Nur Admin: Rückmeldungen der Nutzer. GET → Liste (neueste zuerst) · POST { id, read } gelesen/ungelesen · POST { id, del: true } löschen */
const idOf = v => String(v || '').replace(/[^a-z0-9]/g, '').slice(0, 40);
export async function onRequestGet(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const kv = DB(ctx.env), L = []; let cur;
  do { const l = await kv.list({ prefix: 'fb:', cursor: cur }); for (const k of l.keys) { const r = await kv.get(k.name, { type: 'json' }).catch(() => null); if (r) L.push(r) } cur = l.list_complete ? null : l.cursor } while (cur);
  return J({ fb: L.sort((a, b) => b.at - a.at), unread: L.filter(x => !x.read).length });
}
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const kv = DB(ctx.env), b = await body(ctx.request), id = idOf(b.id), r = id ? await kv.get('fb:' + id, { type: 'json' }) : null;
  if (!r) return J({ error: true, reason: 'Rückmeldung nicht gefunden' }, 404);
  if (b.del) { await kv.delete('fb:' + id); return J({ ok: true }) }
  r.read = !!b.read; await kv.put('fb:' + id, JSON.stringify(r), { expirationTtl: Math.max(86400, Math.round((r.at + 365 * 864e5 - Date.now()) / 1000)), metadata: { e: r.email } }); return J({ ok: true });
}
