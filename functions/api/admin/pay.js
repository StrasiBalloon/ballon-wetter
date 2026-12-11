import { J, DB, body } from '../../../lib/auth.js';
/* Nur Admin (der Türsteher prüft): Zahlungsangaben, die Käufer bei einer Bestellung sehen – Twint-Nummer und Name des Empfängers */
export async function onRequestGet({ env }) { return J({ pay: (await DB(env).get('cfg:pay', { type: 'json' })) || {} }) }
export async function onRequestPost({ request, env }) {
  const b = await body(request), twint = String(b.twint || '').replace(/[^0-9+ ]/g, '').trim().slice(0, 24), name = String(b.twintName || '').trim().slice(0, 80);
  if (twint && twint.replace(/\D/g, '').length < 9) return J({ error: true, reason: 'Twint-Nummer unvollständig' }, 400);
  const pay = { twint, twintName: name }; await DB(env).put('cfg:pay', JSON.stringify(pay)); return J({ ok: true, pay });
}
