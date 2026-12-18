import { J, DB, body, adminOnly } from '../../../lib/auth.js';
/* Nur Admin: WhatsApp-Nummer für Rückmeldungen (Wunsch David 18.12.2026). Angemeldete Nutzer sehen daraus einen Chat-Link wa.me/<Nummer>
   (über /api/me). Die Nummer steht nur im Speicher, nie im öffentlichen Code. Leer lassen schaltet den WhatsApp-Knopf aus. */
export const waNorm = v => { const d = String(v || '').replace(/^\s*00/, '+').replace(/[^\d+]/g, ''); const n = d.replace(/\D/g, ''); return n }
export async function onRequestGet(ctx) { const no = await adminOnly(ctx); if (no) return no; const w = (await DB(ctx.env).get('cfg:wa', { type: 'json' })) || {}; return J({ wa: w }) }
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const b = await body(request), num = waNorm(b.num);
  if (num && (num.length < 9 || num.length > 15)) return J({ error: true, reason: 'Nummer mit Ländervorwahl eingeben, z. B. +41 79 123 45 67' }, 400);
  if (num && /^0/.test(num)) return J({ error: true, reason: 'Bitte mit Ländervorwahl (+41 …), nicht mit 0 beginnen' }, 400);
  const wa = { num }; await DB(env).put('cfg:wa', JSON.stringify(wa)); WA.t = 0; return J({ ok: true, wa });
}
/* kleiner Zwischenspeicher je Instanz (5 min), damit /api/me nicht bei jedem Aufruf den Speicher fragt */
export const WA = { t: 0, v: '' };
export async function waLink(env) {
  if (Date.now() - WA.t < 300000) return WA.v;
  let n = ''; try { const w = await DB(env).get('cfg:wa', { type: 'json' }); n = (w && w.num) || '' } catch (e) {}
  WA.t = Date.now(); WA.v = n ? 'https://wa.me/' + n : ''; return WA.v;
}
