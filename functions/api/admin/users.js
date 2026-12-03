import { J, DB, norm, getUser, putUser, hashPw, body } from '../../../lib/auth.js';
/* Nur Admin (Middleware prüft): Nutzerliste, Abo von Hand verlängern (z. B. Banküberweisung), Passwort zurücksetzen */
export async function onRequestGet({ env }) {
  const out = []; let cur;
  do { const l = await DB(env).list({ prefix: 'u:', cursor: cur }); for (const k of l.keys) { const u = await DB(env).get(k.name, { type: 'json' }); if (u) out.push({ email: u.email, vorname: u.vorname, name: u.name, created: u.created, until: u.until || 0, pays: (u.pays || []).length, chf: (u.pays || []).reduce((a, p) => a + (p.chf || 0), 0) }) } cur = l.list_complete ? null : l.cursor } while (cur);
  out.sort((a, b) => b.created - a.created); return J({ users: out });
}
export async function onRequestPost({ request, env }) {
  const b = await body(request), u = await getUser(env, norm(b.email)); if (!u) return J({ error: true, reason: 'Nutzer nicht gefunden' }, 404);
  if (b.days) { u.until = Math.max(Date.now(), u.until || 0) + (+b.days) * 864e5; (u.pays = u.pays || []).push({ id: 'manuell', at: Date.now(), chf: +b.chf || 0, note: String(b.note || '').slice(0, 120) }) }
  if (b.stop) u.until = Date.now() - 1;
  if (b.passwort) { if (String(b.passwort).length < 8) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400); u.pw = await hashPw(String(b.passwort)) }
  await putUser(env, u); return J({ ok: true });
}
