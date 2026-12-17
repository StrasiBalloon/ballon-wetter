import { tSig, J, session, ppBase, ppToken, priceFor, body, DB, PLANS, DAYS_OF, curOk, curOfUser } from '../../../lib/auth.js';
/* PayPal-Knöpfe (mit Entwicklerzugang): Bestellung für Monat oder Jahr anlegen – Betrag bestimmt nur der Server, Währung CHF, EUR oder USD (feste Preise je Währung) */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  if (s.u.team) return J({ error: true, reason: 'Du gehörst zum Blaser Ballooning Team – für dich ist alles frei' }, 400);
  const b = await body(request), plan = b.plan === 'full' ? 'full' : b.plan === 'pro' ? 'pro' : null, per = b.per === 'm' ? 'm' : 'y', cur = curOk(b.cur) || curOfUser(s.u);
  if (!plan) return J({ error: true, reason: 'Tarif fehlt' }, 400);
  if (!b.verzicht) return J({ error: true, reason: 'Bitte bestätige die sofortige Freischaltung ohne Rückerstattung' }, 400);
  try {
    const P = priceFor(env, plan, per, s.u, cur), tok = await ppToken(env), amt = P.amt.toFixed(2);
    const r = await fetch(ppBase(env) + '/v2/checkout/orders', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
      body: JSON.stringify({ intent: 'CAPTURE', purchase_units: [{ amount: { currency_code: cur, value: amt }, description: 'Balloon Manager ' + PLANS[plan].name + ' – ' + DAYS_OF[per] + ' Tage' + (P.intro ? ' (Willkommensrabatt erstes Jahr)' : ''), custom_id: s.email, invoice_id: 'BM-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) }],
        payment_source: { paypal: { experience_context: { brand_name: 'Balloon Manager', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' } } } }), ...tSig(20000) });
    const j = await r.json(); if (!j.id) return J({ error: true, reason: 'PayPal: ' + (j.message || j.name || 'Bestellung nicht angelegt') }, 502);
    await DB(env).put('ord:' + j.id, JSON.stringify({ tok: j.id, email: s.email, plan, per, cur, amt: +amt, full: P.full, intro: P.intro, t: Date.now(), via: 'api', verzicht: Date.now() }), { expirationTtl: 86400, metadata: { e: s.email } });
    return J({ id: j.id });
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
