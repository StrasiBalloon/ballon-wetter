import { J, prices, ppReady, payEmail, trialDays } from '../../../lib/auth.js';
/* Öffentliche Angaben für die Tarifseite (keine Geheimnisse). mode: "api" = PayPal-Knöpfe mit sofortiger Prüfung, "link" = Zahlung an die PayPal-Adresse. */
export async function onRequest({ env }) { return J({ mode: ppReady(env) ? 'api' : 'link', clientId: ppReady(env) ? env.PAYPAL_CLIENT_ID : null, sandbox: env.PAYPAL_ENV !== 'live', payTo: payEmail(env), prices: prices(env), currencies: ['CHF', 'EUR'], trialDays: trialDays(env) }) }
