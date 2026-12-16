/* Cloudflare Pages Function: /api/webcams?lat=&lon=&r=&n= – nächste Windy-Webcams (Webcams API v3) zu einem Punkt, nur für Angemeldete.
   Der Schlüssel liegt nur als Cloudflare-Pages-Secret WINDY_KEY vor (nie im Repository, nie im Protokoll, nie in der Antwort). Ohne Schlüssel: 503 { err:'nokey' }.
   Die Antwort enthält nur die nötigen Felder; Bild- und Player-Adressen kommen unverändert von Windy (nur https auf windy.com, nicht gestreckt, nicht umgeschrieben).
   Die Bild-Adressen laufen bei Windy nach 10 Minuten (Gratis-Plan) ab: Zwischenspeicher höchstens 5 Minuten (Reserve für die Zeit, die jemand die Ansicht offen hält; die Antwort trägt age = Alter in s) (Cache-API, gerundeter Punkt, für alle gleich), Antwort an den Browser no-store.
   Bedingungen Gratis-Plan: Bilder auf windy.com verlinken oder Player einbetten, Hinweis «Webcams provided by windy.com» zeigen (macht webcam.js). */
import { J, whoOf } from '../../lib/auth.js';
const NS = { 'cache-control': 'private, no-store', vary: 'Cookie' };
const TTL = 300, API = 'https://api.windy.com/webcams/api/v3/webcams';
const okHost = u => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)windy\.com$/.test(x.hostname) } catch (e) { return false } };
const url = u => (typeof u === 'string' && okHost(u)) ? u : null;
const km = (a, b, c, d) => { const R = 6371, t = x => x * Math.PI / 180, dl = t(c - a), dn = t(d - b), h = Math.sin(dl / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))) };
const num = x => typeof x === 'number' && isFinite(x) ? x : null;
/* Windy-Webcam → schlanker Eintrag */
export function slim(w, lat, lon) {
  const L = w.location || {}, im = (w.images && w.images.current) || {}, sz = (w.images && w.images.sizes) || {}, la = num(L.latitude), lo = num(L.longitude);
  const pick = (...k) => { for (const x of k) if (url(im[x])) return { u: im[x], w: num(sz[x] && sz[x].width), h: num(sz[x] && sz[x].height) }; return null };
  const big = pick('preview', 'thumbnail', 'icon'), th = pick('thumbnail', 'icon', 'preview'), P = w.player || {}, pl = {};
  for (const k of ['live', 'day', 'month', 'year', 'lifetime']) if (url(P[k])) pl[k] = P[k];
  return { id: String(w.webcamId), title: String(w.title || '').slice(0, 120), city: String(L.city || '').slice(0, 60), region: String(L.region || '').slice(0, 60), country: L.country_code ? String(L.country_code).slice(0, 3) : '',
    lat: la, lon: lo, elev: num(L.elevation), km: la != null && lo != null ? Math.round(km(lat, lon, la, lo) * 10) / 10 : null, upd: typeof w.lastUpdatedOn === 'string' ? w.lastUpdatedOn : null, active: w.status !== 'inactive',
    img: big, thumb: th, player: pl, link: url(w.urls && w.urls.detail) }
}
export async function onRequestGet(ctx) {
  const who = await whoOf(ctx);
  if (!who) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401, NS);
  const key = String((ctx.env && ctx.env.WINDY_KEY) || '').trim();
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) return J({ err: 'nokey' }, 503, NS);
  const q = new URL(ctx.request.url).searchParams, lat = +q.get('lat'), lon = +q.get('lon');
  if (!(q.get('lat') && q.get('lon')) || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return J({ err: 'param' }, 400, NS);
  const r = Math.min(100, Math.max(1, Math.round(+q.get('r') || 30))), n = Math.min(12, Math.max(1, Math.round(+q.get('n') || 8)));
  const ck = new Request('https://webcams.cache.invalid/v3/' + lat.toFixed(2) + '/' + lon.toFixed(2) + '/' + r + '/' + n), C = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  if (C) { try { const hit = await C.match(ck); if (hit) { const j = await hit.json(); j.age = Math.max(0, Math.round((Date.now() - j.at) / 1000)); return J(j, 200, NS) } } catch (e) {} }
  let res;
  try { res = await fetch(API + '?' + new URLSearchParams({ nearby: lat.toFixed(4) + ',' + lon.toFixed(4) + ',' + r, limit: '30', include: 'images,location,player,urls', lang: 'de' }), { headers: { 'x-windy-api-key': key, accept: 'application/json' } }) }
  catch (e) { return J({ err: 'upstream' }, 502, NS) }
  if (res.status === 429) return J({ err: 'limit' }, 503, NS);
  if (res.status === 401 || res.status === 403) return J({ err: 'badkey' }, 503, NS);
  if (!res.ok) return J({ err: 'upstream', status: res.status }, 502, NS);
  let d; try { d = await res.json() } catch (e) { return J({ err: 'upstream' }, 502, NS) }
  const list = (Array.isArray(d && d.webcams) ? d.webcams : []).filter(w => w && w.webcamId != null && w.status !== 'inactive').map(w => slim(w, lat, lon)).filter(w => w.km != null).sort((a, b) => a.km - b.km).slice(0, n);
  const out = { cams: list, at: Date.now(), age: 0, ttl: TTL, by: 'windy.com' };
  if (C) { try { await C.put(ck, new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL } })) } catch (e) {} }
  return J(out, 200, NS);
}
