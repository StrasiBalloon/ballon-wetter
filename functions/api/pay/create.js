import { J, session, getUser, ppBase, ppToken, price } from '../../../lib/auth.js';
/* Bestellung für das Jahresabo anlegen: Betrag und Währung bestimmt nur der Server */
export async function onRequestPost({ request, env }) {
  const email = await session(request, env); if (!email) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  const u = await getUser(env, email); if (!u) return J({ error: true, reason: 'Nutzer nicht gefunden' }, 404);
  try {
    const tok = await ppToken(env), amt = price(env).toFixed(2);
    const r = await fetch(ppBase(env) + '/v2/checkout/orders', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
      body: JSON.stringify({ intent: 'CAPTURE', purchase_units: [{ amount: { currency_code: 'CHF', value: amt }, description: 'Blaser Ballooning Wetter – Jahresabo (365 Tage)', custom_id: email, invoice_id: 'BW-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) }],
        payment_source: { paypal: { experience_context: { brand_name: 'Blaser Ballooning Wetter', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW', locale: 'de-CH' } } } }) });
    const j = await r.json(); if (!j.id) return J({ error: true, reason: 'PayPal: ' + (j.message || j.name || 'Bestellung nicht angelegt') }, 502);
    return J({ id: j.id });
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
