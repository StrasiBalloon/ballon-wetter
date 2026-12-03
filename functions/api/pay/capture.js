import { J, session, getUser, putUser, ppBase, ppToken, price, pub, body, DB } from '../../../lib/auth.js';
/* Zahlung abschliessen und prüfen (Status, Betrag, Währung, E-Mail im custom_id) – erst dann verlängert sich das Abo um 365 Tage */
export async function onRequestPost({ request, env }) {
  const email = await session(request, env); if (!email) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  const id = String((await body(request)).orderID || '').replace(/[^A-Z0-9]/gi, '');
  if (!id) return J({ error: true, reason: 'Bestellnummer fehlt' }, 400);
  if (await DB(env).get('pay:' + id)) return J({ error: true, reason: 'Diese Zahlung wurde schon verbucht' }, 409);
  try {
    const tok = await ppToken(env);
    const r = await fetch(ppBase(env) + '/v2/checkout/orders/' + id + '/capture', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } });
    const j = await r.json(), pu = j.purchase_units && j.purchase_units[0], cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
    if (j.status !== 'COMPLETED' || !cap || cap.status !== 'COMPLETED') return J({ error: true, reason: 'Zahlung nicht abgeschlossen (' + (cap && cap.status || j.status || j.name || 'unbekannt') + ')' }, 402);
    if (cap.amount.currency_code !== 'CHF' || Math.abs(+cap.amount.value - price(env)) > 0.001) return J({ error: true, reason: 'Betrag stimmt nicht' }, 402);
    if (String(cap.custom_id || pu.custom_id || '').toLowerCase() !== email) return J({ error: true, reason: 'Zahlung gehört zu einem anderen Konto' }, 403);
    const u = await getUser(env, email), now = Date.now();
    u.until = Math.max(now, u.until || 0) + 365 * 864e5;
    (u.pays = u.pays || []).push({ id, cap: cap.id, at: now, chf: +cap.amount.value, payer: j.payer && j.payer.email_address || '' });
    await putUser(env, u);
    await DB(env).put('pay:' + id, JSON.stringify({ email, at: now, cap: cap.id, chf: +cap.amount.value }));
    return J({ ok: true, me: pub(env, u, email) });
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
