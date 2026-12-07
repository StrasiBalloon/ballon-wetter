import { J, session, ppBase, ppToken, prices, body, DB, PLANS } from '../../../lib/auth.js';
/* Bestellung für einen Monat (30 Tage) Pro oder Voll anlegen: Betrag bestimmt nur der Server, Währung CHF oder EUR */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  const b = await body(request), plan = b.plan === 'full' ? 'full' : b.plan === 'pro' ? 'pro' : null, cur = b.cur === 'EUR' ? 'EUR' : 'CHF';
  if (!plan) return J({ error: true, reason: 'Tarif fehlt' }, 400);
  try {
    const tok = await ppToken(env), amt = prices(env)[plan].toFixed(2);
    const r = await fetch(ppBase(env) + '/v2/checkout/orders', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
      body: JSON.stringify({ intent: 'CAPTURE', purchase_units: [{ amount: { currency_code: cur, value: amt }, description: 'Balloon Manager ' + PLANS[plan].name + ' – 30 Tage', custom_id: s.email, invoice_id: 'BM-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) }],
        payment_source: { paypal: { experience_context: { brand_name: 'Balloon Manager', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' } } } }) });
    const j = await r.json(); if (!j.id) return J({ error: true, reason: 'PayPal: ' + (j.message || j.name || 'Bestellung nicht angelegt') }, 502);
    await DB(env).put('ord:' + j.id, JSON.stringify({ email: s.email, plan, cur, amt: +amt, t: Date.now() }), { expirationTtl: 86400 });
    return J({ id: j.id });
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
