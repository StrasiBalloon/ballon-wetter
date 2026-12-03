import { J, price } from '../../../lib/auth.js';
/* Öffentliche PayPal-Client-ID für die Zahlknöpfe (keine Geheimnisse) */
export async function onRequest({ env }) { return J({ clientId: env.PAYPAL_CLIENT_ID || null, sandbox: env.PAYPAL_ENV === 'sandbox', price: price(env), currency: 'CHF' }) }
