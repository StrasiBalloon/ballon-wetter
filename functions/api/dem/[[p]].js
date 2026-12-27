/* Cloudflare Pages Function: /api/dem/<Version>/<Stufe>/<Kachel>/<Teilstück> – feines Gelände (viewfinderpanoramas.org, Jonathan de Ferranti; Nutzung mit Erlaubnis, docs/lizenzen.md).
   Die Pakete liegen als Anhänge der GitHub-Veröffentlichung <Version> dieses (öffentlichen) Repositorys: <Stufe>_<Kachel>.bin (Format: demv.js).
   Der Zwischenserver holt nur den Kopf (412 Bytes) und das eine Teilstück per Range-Abruf, legt beides im Cloudflare-Zwischenspeicher ab (unveränderlich, die Version steht im Pfad)
   und liefert das gzip-gepackte Teilstück unverändert aus (leer = keine Daten). Andere Ablage: Umgebungsvariable DEM_BASE (Adresse bis vor <Version>/).
   Ab 17.12.2026 Ablage auf dem Ballonmanager-Server (df.eu): mit DEM_SRV (z. B. https://b-dev.balloonmanager.com/api/dem/) und DEM_KEY (Secret, gleich wie auf dem Server)
   holt dieser Zwischenserver das Teilstück dort (server-php/api/dem.php, Kopf X-BM-Dem-Key) – Cloudflare ist dann nur noch Durchgang mit Anmeldung der Seite und Zwischenspeicher,
   keine Ablage. Fehlt DEM_SRV oder antwortet der Server nicht, wie bisher aus der GitHub-Veröffentlichung (Rückfall bis zum Umzug). Stufe m = Höchstwerte (Teilstück 0 = ganze Kachel). */
const BASE = 'https://github.com/StrasiBalloon/ballon-wetter/releases/download/', K = 10, HDR = 8 + 4 * (K * K + 1);
const PATH = /^\/api\/dem\/(gelaende-v\d{1,3})\/([aem])\/([NS]\d\d[EW]\d\d\d)\/(\d{1,2})$/;
const IMM = { 'cache-control': 'public, max-age=31536000, immutable' };
const no = (st, why) => new Response(JSON.stringify({ error: true, reason: why }), { status: st, headers: { 'content-type': 'application/json', 'cache-control': st === 404 ? 'public, max-age=3600' : 'no-store' } });
async function range(url, a, b) { const r = await fetch(url, Object.assign({ headers: { Range: 'bytes=' + a + '-' + b }, cf: { cacheTtl: 86400, cacheEverything: true } }, (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : {})));
  if (r.status === 404) return null; if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status);
  const u = new Uint8Array(await r.arrayBuffer()); return r.status === 206 ? u : u.subarray(a, b + 1) }
export async function onRequestGet(ctx) {
  const { request, env } = ctx, u = new URL(request.url), m = PATH.exec(u.pathname); if (!m) return no(404, 'unbekannt');
  const [, tag, L, t, c] = m, ci = +c; if (ci >= K * K) return no(404, 'unbekannt');
  const cache = typeof caches !== 'undefined' ? caches.default : null, rv = /^[0-9a-f]{8}$/.test(u.searchParams.get('r') || '') ? '?r=' + u.searchParams.get('r') : '', key = new Request(u.origin + u.pathname + rv);
  if (cache) { const hit = await cache.match(key); if (hit) return hit }
  const src = (env.DEM_BASE || BASE) + tag + '/' + L + '_' + t + '.bin' + rv;
  /* 1. Ballonmanager-Server (df.eu) */
  if (env.DEM_SRV && env.DEM_KEY) try {
    const r = await fetch(String(env.DEM_SRV).replace(/\/?$/, '/') + tag + '/' + L + '/' + t + '/' + ci + rv, Object.assign({ headers: { 'X-BM-Dem-Key': env.DEM_KEY }, cf: { cacheTtl: 86400, cacheEverything: true } }, (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {})));
    if (r.status === 404) return no(404, 'keine Geländedaten für ' + t);
    if (r.ok) { const body = new Uint8Array(await r.arrayBuffer()), res = new Response(body, { headers: Object.assign({ 'content-type': 'application/octet-stream', 'x-bm-dem': L + ' ' + t + ' ' + ci + ' df' }, IMM) });
      if (cache) ctx.waitUntil(cache.put(key, res.clone())); return res }
  } catch (e) { /* weiter mit dem Rückfall */ }
  /* 2. Rückfall: GitHub-Veröffentlichung */
  try {
    const hk = new Request(u.origin + '/api/dem/' + tag + '/' + L + '/' + t + '/h' + rv); let hb = null;
    if (cache) { const h = await cache.match(hk); if (h) hb = new Uint8Array(await h.arrayBuffer()) }
    if (!hb) { hb = await range(src, 0, HDR - 1); if (!hb) return no(404, 'keine Geländedaten für ' + t); if (cache) ctx.waitUntil(cache.put(hk, new Response(hb, { headers: IMM }))) }
    const dv = new DataView(hb.buffer, hb.byteOffset, hb.length); if (hb.length < HDR || dv.getUint32(0, false) !== 0x424d5631) throw new Error('kein BMV1-Paket');
    const a = dv.getUint32(8 + 4 * ci, true), b = dv.getUint32(12 + 4 * ci, true), body = b > a ? await range(src, a, b - 1) : new Uint8Array(0);
    if (!body || body.length !== b - a) throw new Error('Teilstück unvollständig');
    const res = new Response(body, { headers: Object.assign({ 'content-type': 'application/octet-stream', 'x-bm-dem': L + ' ' + t + ' ' + ci }, IMM) });
    if (cache) ctx.waitUntil(cache.put(key, res.clone())); return res
  } catch (e) { return no(502, 'Geländedaten nicht erreichbar: ' + String(e && e.message || e).slice(0, 120)) }
}
