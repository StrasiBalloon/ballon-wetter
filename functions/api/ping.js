/* Cloudflare Pages Function: /api/ping – sagt dem Tool, dass der Zwischenserver da ist, welche Schlüssel hinterlegt sind (nicht die Schlüssel selbst)
   und wer angemeldet ist. admin = darf Wetterdaten neu abrufen (Standard david@strasmann.eu, Umgebungsvariable ADMIN);
   free = ohne Abrufgrenze freigeschaltet (Spender: Liste in KV „cfg:frei“ oder Umgebungsvariable FREI). */
export async function onRequest({ request, env }) {
  const who = (request.headers.get('cf-access-authenticated-user-email') || '').toLowerCase();
  const admins = String(env.ADMIN || 'david@strasmann.eu').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  let frei = String(env.FREI || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  if (env.CACHE) try { frei = frei.concat(((await env.CACHE.get('cfg:frei', { type: 'json' })) || []).map(x => String(x).toLowerCase())) } catch (e) {}
  const admin = !who || admins.includes(who);
  return new Response(JSON.stringify({ ok: true, cache: !!env.CACHE, om: !!env.OM_KEY, mb: !!env.MB_KEY, user: who || null, admin, free: admin || frei.includes(who), limit: +env.LIMIT || 10 }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
