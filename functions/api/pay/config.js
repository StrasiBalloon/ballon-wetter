import { J, prices, ppReady } from '../../../lib/auth.js';
/* Öffentliche Angaben für die Tarifseite (keine Geheimnisse) */
export async function onRequest({ env }) { return J({ clientId: ppReady(env) ? env.PAYPAL_CLIENT_ID : null, sandbox: env.PAYPAL_ENV !== 'live', prices: prices(env), currencies: ['CHF', 'EUR'], days: 30 }) }
