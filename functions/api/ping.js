/* Cloudflare Pages Function: /api/ping – sagt dem Tool, dass der Zwischenserver da ist, welche Schlüssel hinterlegt sind (nicht die Schlüssel selbst)
   und wer angemeldet ist. admin = darf Wetterdaten neu abrufen (Standard david@strasmann.eu, Umgebungsvariable ADMIN);
   free = ohne Abrufgrenze freigeschaltet (Spender: Liste in KV „cfg:frei“ oder Umgebungsvariable FREI). */
import { whoOf, whyOf, accessMsg, isAdmin, mbAllowed } from '../../lib/auth.js';
/* Wer: nur Sitzung oder geprüfter Access-Nachweis (whoOf). Ohne Nutzer ist niemand Admin. */
export async function onRequest(ctx) {
  const { env } = ctx, who = await whoOf(ctx);
  let frei = String(env.FREI || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  if (env.CACHE) try { frei = frei.concat(((await env.CACHE.get('cfg:frei', { type: 'json' })) || []).map(x => String(x).toLowerCase())) } catch (e) {}
  const admin = !!who && isAdmin(env, who), mb = !!who && await mbAllowed(env, who).catch(() => false);
  return new Response(JSON.stringify(Object.assign({ ok: true, cache: !!env.CACHE, om: !!env.OM_KEY, mb: !!env.MB_KEY && mb, mbNo: !!env.MB_KEY && !mb, user: who || null, admin, free: admin || (!!who && frei.includes(who)), limit: +env.LIMIT || 0 }, whyOf(ctx) ? { access: { ok: false, why: whyOf(ctx), msg: accessMsg(whyOf(ctx)) } } : {})), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
