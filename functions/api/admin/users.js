import { J, DB, norm, getUser, putUser, hashPw, body, planOf, PLANS, pwOk } from '../../../lib/auth.js';
/* Nur Admin (der Türsteher prüft): Nutzerliste mit Tarif, offene Passwort-Anfragen; Tarif von Hand setzen, Passwort setzen */
export async function onRequestGet({ env }) {
  const users = [], resets = []; let cur;
  do { const l = await DB(env).list({ prefix: 'u:', cursor: cur }); for (const k of l.keys) { const u = await DB(env).get(k.name, { type: 'json' }); if (u) users.push({ email: u.email, vorname: u.vorname, name: u.name, created: u.created, plan: planOf(env, u, u.email), until: u.until || 0, pays: (u.pays || []).length }) } cur = l.list_complete ? null : l.cursor } while (cur);
  const l = await DB(env).list({ prefix: 'rstq:' }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r) resets.push(r) }
  users.sort((a, b) => b.created - a.created); return J({ users, resets });
}
export async function onRequestPost({ request, env }) {
  const b = await body(request), u = await getUser(env, norm(b.email)); if (!u) return J({ error: true, reason: 'Nutzer nicht gefunden' }, 404);
  if (b.plan) {
    if (!PLANS[b.plan]) return J({ error: true, reason: 'Tarif unbekannt' }, 400);
    if (b.plan === 'std') { u.plan = 'std'; u.until = 0 } else { const d = Math.min(3660, Math.max(1, +b.days || 30)); u.until = (u.plan === b.plan ? Math.max(Date.now(), u.until || 0) : Date.now()) + d * 864e5; u.plan = b.plan; (u.pays = u.pays || []).push({ id: 'manuell', at: Date.now(), plan: b.plan, days: d }) }
  }
  if (b.passwort != null) { if (!pwOk(b.passwort)) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400); u.pw = await hashPw(b.passwort); u.pv = (u.pv || 0) + 1 }
  await putUser(env, u); return J({ ok: true });
}
