import { J, logEv, session, prices, body, DB, PLANS, DAYS_OF, payEmail, rnd, notify } from '../../../lib/auth.js';
/* Zahlung an die PayPal-Adresse (ohne PayPal-Entwicklerzugang): Der Server legt eine Bestellung an und gibt den PayPal-Link zurück.
   Betrag, Währung und Empfänger bestimmt nur der Server. PayPal meldet die Zahlung an /api/pay/ipn; dort wird sie geprüft und der Tarif freigeschaltet.
   Kommt keine Meldung an, sieht der Admin die offene Bestellung in der Verwaltung und schaltet nach Zahlungseingang von Hand frei. */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  if (s.u.team) return J({ error: true, reason: 'Du gehörst zum Blaser Ballooning Team – für dich ist alles frei' }, 400);
  const b = await body(request), plan = b.plan === 'full' ? 'full' : b.plan === 'pro' ? 'pro' : null, per = b.per === 'm' ? 'm' : 'y', cur = b.cur === 'EUR' ? 'EUR' : 'CHF';
  if (!plan) return J({ error: true, reason: 'Tarif fehlt' }, 400);
  if (!b.verzicht) return J({ error: true, reason: 'Bitte bestätige die sofortige Freischaltung ohne Rückerstattung' }, 400);
  const amt = prices(env)[plan][per], tok = rnd(12), origin = new URL(request.url).origin;
  await logEv(env, s.email, 'Bestellung ausgelöst', plan + ' · ' + (b.via === 'twint' ? 'Twint' : 'PayPal') + ' · ' + amt + ' ' + cur);
  if (b.via === 'twint') { /* Twint: nur CHF; der Käufer überweist an die hinterlegte Nummer mit dem Bestell-Code als Mitteilung, der Admin schaltet nach Eingang frei */
    const pc = (await DB(env).get('cfg:pay', { type: 'json' })) || {}; if (!pc.twint) return J({ error: true, reason: 'Twint ist noch nicht eingerichtet' }, 400);
    const code = 'BM-' + tok.slice(0, 8).toUpperCase();
    await DB(env).put('ord:' + tok, JSON.stringify({ tok, code, email: s.email, plan, per, cur: 'CHF', amt, t: Date.now(), via: 'twint', verzicht: Date.now() }), { expirationTtl: 14 * 86400 });
    await notify(env, 'Bestellung ausgelöst (Twint)', [s.email, PLANS[plan].name + ' · ' + DAYS_OF[per] + ' Tage · ' + amt + ' CHF', 'Code in der Twint-Mitteilung: ' + code, 'Nach Zahlungseingang in der Verwaltung freischalten.']);
    return J({ twint: pc.twint, twintName: pc.twintName || '', amt, cur: 'CHF', code, tok });
  }
  await DB(env).put('ord:' + tok, JSON.stringify({ tok, email: s.email, plan, per, cur, amt, t: Date.now(), via: 'link', verzicht: Date.now() }), { expirationTtl: 14 * 86400 });
  await notify(env, 'Bestellung ausgelöst (PayPal)', [s.email, PLANS[plan].name + ' · ' + DAYS_OF[per] + ' Tage · ' + amt + ' ' + cur, 'Bestell-Code: ' + tok, 'Der Käufer ist jetzt bei PayPal. Bestätigt PayPal die Zahlung, wird automatisch freigeschaltet – sonst in der Verwaltung.']);
  const q = new URLSearchParams({ cmd: '_xclick', business: payEmail(env), item_name: 'Balloon Manager ' + PLANS[plan].name + ' – ' + DAYS_OF[per] + ' Tage', amount: amt.toFixed(2), currency_code: cur, custom: tok, no_shipping: '1', no_note: '1', notify_url: origin + '/api/pay/ipn', return: origin + '/abo.html?bezahlt=1', cancel_return: origin + '/abo.html' });
  return J({ url: 'https://www.paypal.com/cgi-bin/webscr?' + q.toString(), tok });
}
