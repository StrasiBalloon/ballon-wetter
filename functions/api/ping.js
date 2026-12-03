/* Cloudflare Pages Function: /api/ping – sagt dem Tool, dass der Zwischenserver da ist, welche Schlüssel hinterlegt sind (nicht die Schlüssel selbst)
   und wer angemeldet ist. admin = darf Wetterdaten neu abrufen (Standard david@strasmann.eu, Umgebungsvariable ADMIN). */
export async function onRequest({ request, env }) {
  const who = (request.headers.get('cf-access-authenticated-user-email') || '').toLowerCase();
  const admins = String(env.ADMIN || 'david@strasmann.eu').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  return new Response(JSON.stringify({ ok: true, cache: !!env.CACHE, om: !!env.OM_KEY, mb: !!env.MB_KEY, user: who || null, admin: !who || admins.includes(who) }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
