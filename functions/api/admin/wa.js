import { J, DB, body, adminOnly } from '../../../lib/auth.js';
/* Nur Admin: WhatsApp-Nummer für Rückmeldungen und Einladung in die Beta-Gruppe (Wunsch David 18.12.2026).
   Angemeldete Nutzer sehen daraus einen Chat-Link wa.me/<Nummer> und – wenn ihr Konto bis zum Stichtag angelegt wurde – den Einladungslink
   der Beta-Gruppe (über /api/me). Nummer und Einladungslink stehen nur im Speicher, nie im öffentlichen Code (wer den Link hat, kann beitreten).
   Leer lassen schaltet den jeweiligen Knopf aus. Stichtag leer = alle angemeldeten Konten. */
export const waNorm = v => { const d = String(v || '').replace(/^\s*00/, '+').replace(/[^\d+]/g, ''); const n = d.replace(/\D/g, ''); return n }
export async function onRequestGet(ctx) { const no = await adminOnly(ctx); if (no) return no; const w = (await DB(ctx.env).get('cfg:wa', { type: 'json' })) || {}; return J({ wa: w }) }
export const grpNorm = v => { const m = String(v || '').trim().match(/^https:\/\/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{10,40})(?:[?#].*)?$/); return m ? 'https://chat.whatsapp.com/' + m[1] : null }
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const b = await body(request), num = waNorm(b.num);
  if (num && (num.length < 9 || num.length > 15)) return J({ error: true, reason: 'Nummer mit Ländervorwahl eingeben, z. B. +41 79 123 45 67' }, 400);
  if (num && /^0/.test(num)) return J({ error: true, reason: 'Bitte mit Ländervorwahl (+41 …), nicht mit 0 beginnen' }, 400);
  const gIn = String(b.group || '').trim(), group = gIn ? grpNorm(gIn) : '';
  if (group === null) return J({ error: true, reason: 'Einladungslink der Gruppe muss mit https://chat.whatsapp.com/ beginnen' }, 400);
  let bis = 0; if (b.bis) { const t = Date.parse(String(b.bis) + 'T23:59:59Z'); if (!isFinite(t)) return J({ error: true, reason: 'Stichtag nicht lesbar' }, 400); bis = t }
  const wa = { num, group, bis }; await DB(env).put('cfg:wa', JSON.stringify(wa)); WA.t = 0; return J({ ok: true, wa });
}
/* kleiner Zwischenspeicher je Instanz (5 min), damit /api/me nicht bei jedem Aufruf den Speicher fragt */
export const WA = { t: 0, v: '', w: {} };
async function waCfg(env) {
  if (Date.now() - WA.t < 300000) return WA.w;
  let w = {}; try { w = (await DB(env).get('cfg:wa', { type: 'json' })) || {} } catch (e) {}
  WA.t = Date.now(); WA.w = w; WA.v = w.num ? 'https://wa.me/' + w.num : ''; return w;
}
export async function waLink(env) { await waCfg(env); return WA.v }
/* Einladungslink der Beta-Gruppe für dieses Konto (nur Konten bis zum Stichtag) */
export async function waGroup(env, u) { const w = await waCfg(env); if (!w.group) return ''; if (w.bis && !(u && u.created && u.created <= w.bis)) return ''; return w.group }
