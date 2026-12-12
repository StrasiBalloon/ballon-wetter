import { J, DB, body, adminOnly } from '../../../lib/auth.js';
/* Nur Admin (prüft jede Funktion selbst, zusätzlich der Türsteher): Zahlungsangaben, die Käufer bei einer Bestellung sehen – Twint-Nummer und Name des Empfängers */
export async function onRequestGet(ctx) { const no = await adminOnly(ctx); if (no) return no; const { env } = ctx; return J({ pay: (await DB(env).get('cfg:pay', { type: 'json' })) || {} }) }
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const b = await body(request), twint = String(b.twint || '').replace(/[^0-9+ ]/g, '').trim().slice(0, 24), name = String(b.twintName || '').trim().slice(0, 80);
  if (twint && twint.replace(/\D/g, '').length < 9) return J({ error: true, reason: 'Twint-Nummer unvollständig' }, 400);
  const pay = { twint, twintName: name }; await DB(env).put('cfg:pay', JSON.stringify(pay)); return J({ ok: true, pay });
}
