import { DB, getUser, putUser, grant, DAYS_OF, payEmail, notify, amtOk } from '../../../lib/auth.js';
/* PayPal-Zahlungsmeldung (IPN). Jeder kann diese Adresse aufrufen – darum zählt nur, was PayPal selbst bestätigt:
   die Meldung wird unverändert an PayPal zurückgeschickt; nur bei "VERIFIED" und passendem Empfänger, Betrag, Währung und Bestellung wird freigeschaltet. Jede Zahlung nur einmal. */
export async function onRequestPost({ request, env }) {
  const raw = await request.text(), ok = new Response('OK');
  let v = ''; try { const r = await fetch('https://ipnpb.paypal.com/cgi-bin/webscr', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'BalloonManager-IPN' }, body: 'cmd=_notify-validate&' + raw }); v = (await r.text()).trim() } catch (e) { return new Response('später nochmals', { status: 503 }) }
  if (v !== 'VERIFIED') return ok;
  const p = new URLSearchParams(raw), txn = String(p.get('txn_id') || '').replace(/[^A-Z0-9]/gi, ''), tok = String(p.get('custom') || '').replace(/[^a-f0-9]/g, '');
  if (!txn || !tok || p.get('payment_status') !== 'Completed') return ok;
  if (![p.get('receiver_email'), p.get('business')].some(x => String(x || '').toLowerCase() === payEmail(env))) return ok;
  if (await DB(env).get('pay:' + txn)) return ok;
  const ord = await DB(env).get('ord:' + tok, { type: 'json' }); if (!ord) return ok;
  if (p.get('mc_currency') !== ord.cur || !amtOk(env, ord, p.get('mc_gross'), p.get('mc_currency'))) { await DB(env).put('ord:' + tok, JSON.stringify(Object.assign(ord, { note: 'Betrag stimmt nicht: ' + p.get('mc_gross') + ' ' + p.get('mc_currency') })), { expirationTtl: 14 * 86400 }); return ok }
  const u = await getUser(env, ord.email); if (!u) return ok;
  grant(u, ord.plan, DAYS_OF[ord.per], { id: txn, amt: +p.get('mc_gross'), cur: ord.cur, per: ord.per, intro: !!ord.intro && Math.abs(+p.get('mc_gross') - ord.amt) < 0.001 });
  await putUser(env, u);
  await DB(env).put('pay:' + txn, JSON.stringify({ email: ord.email, at: Date.now(), plan: ord.plan, per: ord.per, amt: ord.amt, cur: ord.cur }));
  await DB(env).delete('ord:' + tok);
  await notify(env, 'Zahlung bestätigt (PayPal)', [ord.email, ord.plan + ' · ' + DAYS_OF[ord.per] + ' Tage · ' + ord.amt + ' ' + ord.cur, 'Automatisch freigeschaltet. PayPal-Vorgang: ' + txn]);
  return ok;
}
