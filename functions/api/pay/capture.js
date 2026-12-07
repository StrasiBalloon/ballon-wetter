import { J, session, getUser, putUser, ppBase, ppToken, pub, body, DB } from '../../../lib/auth.js';
/* Zahlung abschliessen und prüfen (Status, Betrag, Währung, Konto) – erst dann gilt der Tarif für 30 Tage */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  const id = String((await body(request)).orderID || '').replace(/[^A-Z0-9]/gi, '');
  if (!id) return J({ error: true, reason: 'Bestellnummer fehlt' }, 400);
  if (await DB(env).get('pay:' + id)) return J({ error: true, reason: 'Diese Zahlung wurde schon verbucht' }, 409);
  const ord = await DB(env).get('ord:' + id, { type: 'json' });
  if (!ord || ord.email !== s.email) return J({ error: true, reason: 'Bestellung gehört nicht zu diesem Konto' }, 403);
  try {
    const tok = await ppToken(env);
    const r = await fetch(ppBase(env) + '/v2/checkout/orders/' + id + '/capture', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } });
    const j = await r.json(), pu = j.purchase_units && j.purchase_units[0], cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
    if (j.status !== 'COMPLETED' || !cap || cap.status !== 'COMPLETED') return J({ error: true, reason: 'Zahlung nicht abgeschlossen (' + (cap && cap.status || j.status || j.name || 'unbekannt') + ')' }, 402);
    if (cap.amount.currency_code !== ord.cur || Math.abs(+cap.amount.value - ord.amt) > 0.001) return J({ error: true, reason: 'Betrag stimmt nicht' }, 402);
    const u = await getUser(env, s.email), now = Date.now();
    /* gleicher Tarif: verlängern; Wechsel: 30 Tage ab heute im neuen Tarif */
    u.until = (u.plan === ord.plan ? Math.max(now, u.until || 0) : now) + 30 * 864e5; u.plan = ord.plan;
    (u.pays = u.pays || []).push({ id, cap: cap.id, at: now, plan: ord.plan, amt: ord.amt, cur: ord.cur });
    await putUser(env, u);
    await DB(env).put('pay:' + id, JSON.stringify({ email: s.email, at: now, cap: cap.id, plan: ord.plan, amt: ord.amt, cur: ord.cur }));
    return J({ ok: true, me: pub(env, u, s.email) });
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
