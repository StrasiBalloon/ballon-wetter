/* Cloudflare Pages Function: /api/ping – sagt dem Tool, dass der Zwischenserver da ist und welche Schlüssel hinterlegt sind (nicht die Schlüssel selbst). */
export async function onRequest({ env }) {
  return new Response(JSON.stringify({ ok: true, cache: !!env.CACHE, om: !!env.OM_KEY, mb: !!env.MB_KEY }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
