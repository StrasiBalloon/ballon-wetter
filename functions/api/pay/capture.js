import { tSig, J, session, credit, ppBase, ppToken, pub, body, DB, DAYS_OF, notify, amtOk, paidBefore } from '../../../lib/auth.js';
/* Zahlung abschliessen und prüfen (Status, Betrag, Währung, Konto) – erst dann gilt der Tarif für 365 Tage */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  const id = String((await body(request)).orderID || '').replace(/[^A-Z0-9]/gi, '');
  if (!id) return J({ error: true, reason: 'Bestellnummer fehlt' }, 400);
  if (await DB(env).get('pay:' + id)) return J({ error: true, reason: 'Diese Zahlung wurde schon verbucht' }, 409);
  const ord = await DB(env).get('ord:' + id, { type: 'json' });
  if (!ord || ord.email !== s.email) return J({ error: true, reason: 'Bestellung gehört nicht zu diesem Konto' }, 403);
  /* Willkommensrabatt nur einmal (S-06): vor dem Abbuchen prüfen */
  if (ord.intro && paidBefore(s.u)) return J({ error: true, code: 'intro', reason: 'Der Willkommensrabatt wurde schon genutzt – bitte neu bestellen (voller Preis).' }, 409);
  try {
    const tok = await ppToken(env);
    const r = await fetch(ppBase(env) + '/v2/checkout/orders/' + id + '/capture', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, ...tSig(25000) });
    const j = await r.json(), pu = j.purchase_units && j.purchase_units[0], cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
    if (j.status !== 'COMPLETED' || !cap || cap.status !== 'COMPLETED') return J({ error: true, reason: 'Zahlung nicht abgeschlossen (' + (cap && cap.status || j.status || j.name || 'unbekannt') + ')' }, 402);
    if (cap.amount.currency_code !== ord.cur || !amtOk(env, ord, cap.amount.value, cap.amount.currency_code)) return J({ error: true, reason: 'Betrag stimmt nicht' }, 402);
    /* Belege zuerst (G-S-10): unter der Bestellnummer und der Capture-ID – meldet PayPal dieselbe Zahlung zusätzlich per IPN (txn_id = Capture-ID), ist sie schon verbucht */
    const now = Date.now(), rec = JSON.stringify({ email: s.email, at: now, cap: cap.id, order: id, plan: ord.plan, per: ord.per, amt: ord.amt, cur: ord.cur });
    await DB(env).put('pay:' + id, rec); if (cap.id) await DB(env).put('pay:' + String(cap.id).replace(/[^A-Z0-9]/gi, ''), rec);
    const u = await credit(env, s.email, ord.plan, DAYS_OF[ord.per], { id, cap: cap.id, amt: +cap.amount.value, cur: ord.cur, per: ord.per, intro: !!ord.intro && Math.abs(+cap.amount.value - ord.amt) < 0.001 });
    await DB(env).delete('ord:' + id);
    await notify(env, 'Zahlung bestätigt (PayPal)', [s.email, ord.plan + ' · ' + DAYS_OF[ord.per] + ' Tage · ' + ord.amt + ' ' + ord.cur, 'Automatisch freigeschaltet.']);
    return J({ ok: true, me: pub(env, u, s.email) });
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
