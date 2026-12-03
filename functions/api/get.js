/* Cloudflare Pages Function: /api/get?url=…
   Zwischenserver für das Ballon-Wetter-Tool. Holt Wetterdaten serverseitig, speichert sie für alle Nutzer
   zwischen (KV-Namespace „CACHE“) und hängt Schlüssel aus den Umgebungsvariablen an – die Schlüssel stehen
   nie im Browser und nie im Repository.
   Erlaubte Quellen: Open-Meteo, meteoblue, ballonfrieden.ch. */
const ALLOW = [/^api\.open-meteo\.com$/, /^customer-api\.open-meteo\.com$/, /(^|\.)ballonfrieden\.ch$/, /^my\.meteoblue\.com$/];

function ttlFor(u) {
  const h = u.hostname, p = u.pathname;
  if (/open-meteo/.test(h) && /elevation/.test(p)) return 30 * 86400;      // Gelände ändert sich nicht
  if (/open-meteo/.test(h) && !u.searchParams.get('hourly') && u.searchParams.get('daily') === 'temperature_2m_max') return 30 * 86400; // Geländeabfrage über Prognose-API
  if (/open-meteo/.test(h)) return 45 * 60;                                  // Modelle laufen alle 1–6 h
  if (/meteoblue/.test(h)) return 60 * 60;
  return 5 * 60;                                                             // Messstationen
}
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export async function onRequest({ request, env, waitUntil }) {
  const target = new URL(request.url).searchParams.get('url');
  if (!target) return J({ error: true, reason: 'Parameter url fehlt' }, 400);
  let t; try { t = new URL(target) } catch (e) { return J({ error: true, reason: 'ungültige Adresse' }, 400) }
  if (!/^https?:$/.test(t.protocol) || !ALLOW.some(r => r.test(t.hostname))) return J({ error: true, reason: 'Quelle nicht erlaubt: ' + t.hostname }, 403);

  const ttl = ttlFor(t);
  /* Cache-Schlüssel ohne apikey, damit ein Schlüssel nie im Cache landet */
  const ck = new URL(t.toString()); ck.searchParams.delete('apikey');
  const key = 'v1:' + await sha(ck.toString());

  if (env.CACHE) {
    try {
      const hit = await env.CACHE.get(key, { type: 'stream', cacheTtl: 60 });
      if (hit) return new Response(hit, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=' + Math.min(ttl, 600), 'x-bw-cache': 'HIT' } });
    } catch (e) {}
  }

  /* Schlüssel nur serverseitig anhängen */
  if (env.OM_KEY && t.hostname === 'api.open-meteo.com') { t.hostname = 'customer-api.open-meteo.com'; t.searchParams.set('apikey', env.OM_KEY) }
  if (/meteoblue/.test(t.hostname) && (t.searchParams.get('apikey') === '@server' || !t.searchParams.get('apikey'))) {
    if (!env.MB_KEY) return J({ error: true, error_message: 'meteoblue-Schlüssel ist auf dem Server nicht hinterlegt' }, 400);
    t.searchParams.set('apikey', env.MB_KEY);
  }

  let r;
  try { r = await fetch(t.toString(), { headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0', 'Accept': 'application/json,text/html;q=0.9,*/*;q=0.8' } }) }
  catch (e) { return J({ error: true, reason: 'Quelle nicht erreichbar: ' + String(e && e.message || e).slice(0, 100) }, 502) }

  const headers = { 'content-type': r.headers.get('content-type') || 'application/json; charset=utf-8', 'x-bw-cache': 'MISS', 'cache-control': r.ok ? 'private, max-age=' + Math.min(ttl, 600) : 'no-store' };
  if (!r.ok || !env.CACHE) return new Response(r.body, { status: r.status, headers });
  /* KV braucht einen Text bzw. Stream mit bekannter Länge – darum einmal ganz lesen */
  const body = await r.text();
  /* nc=1: nicht zwischenspeichern (Massenabrufe wie das einmalige Europa-Gelände, schont das KV-Schreibkontingent) */
  if (body.length < 24e6 && new URL(request.url).searchParams.get('nc') !== '1') waitUntil(env.CACHE.put(key, body, { expirationTtl: Math.max(60, ttl) }).catch(() => {}));
  return new Response(body, { status: r.status, headers });
}
