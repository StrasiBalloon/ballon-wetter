/* Cloudflare Pages Function: /api/webcams?lat=&lon=&r=&n= – nächste Windy-Webcams (Webcams API v3) zu einem Punkt, nur für Angemeldete.
   Der Schlüssel liegt nur als Cloudflare-Pages-Secret WINDY_KEY vor (nie im Repository, nie im Protokoll, nie in der Antwort). Ohne Schlüssel: 503 { err:'nokey' }.
   Die Antwort enthält nur die nötigen Felder; Bild- und Player-Adressen kommen unverändert von Windy (nur https auf windy.com, nicht gestreckt, nicht umgeschrieben).
   Die Bild-Adressen laufen bei Windy nach 10 Minuten (Gratis-Plan) ab: Zwischenspeicher höchstens 5 Minuten (Reserve für die Zeit, die jemand die Ansicht offen hält; die Antwort trägt age = Alter in s) (Cache-API, gerundeter Punkt, für alle gleich), Antwort an den Browser no-store.
   Bedingungen Gratis-Plan: Bilder auf windy.com verlinken oder Player einbetten, Hinweis «Webcams provided by windy.com» zeigen (macht webcam.js). */
import { aiLog } from '../../lib/aiuse.js';
import { J, whoOf } from '../../lib/auth.js';
const NS = { 'cache-control': 'private, no-store', vary: 'Cookie' };
const FOG_N = 5, FOG_TTL = 600, FOG_MAX_AGE = 3600e3, IMG_MAX = 2e6, MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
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

/* ---------- Nebel-Einstufung der Bilder (nur auf Wunsch, fog=1; Workers-AI-Bindung AI; ohne Bindung oder bei Fehler still aus) ----------
   Kein Bild wird gespeichert, nichts protokolliert. Ergebnis je Webcam und Aufnahme 10 Min im Cache. Nur die nächsten FOG_N Webcams, Bilder älter als 1 h gar nicht. */
const PROMPT = 'This is a webcam image. Classify the visibility conditions for a balloon launch. Answer ONLY with JSON like {"z":"clear","s":"sure"}. ' +
  'z must be one of: fog (dense fog at ground level, nearby objects hidden or very low visibility), low_stratus (low cloud deck or high fog covering hills and slopes, hills partly hidden in cloud), haze (haze or dust, reduced contrast but distant terrain visible), ' +
  'clear (good visibility, distant terrain clearly visible), sea_of_fog (the camera is above and looks down onto a fog or cloud layer below its level), unusable (night, too dark, snow or water on the lens, blocked or indoor view). s must be sure or unsure.';
const ZMAP = { fog: 'nebel', low_stratus: 'hochnebel_tief', haze: 'dunst', clear: 'klar', sea_of_fog: 'nebelmeer_unten', unusable: 'unbrauchbar' };
export function parseFog(r) {
  let t = r && typeof r === 'object' ? (r.response != null ? r.response : r.description != null ? r.description : r.result != null ? r.result : r) : r;
  if (t && typeof t === 'object') t = JSON.stringify(t);
  t = String(t || '').toLowerCase(); let z = null, sure = null;
  const m = /"z"\s*:\s*"([a-z_]+)"/.exec(t); if (m && ZMAP[m[1]]) z = ZMAP[m[1]];
  if (!z) { const k = Object.keys(ZMAP).sort((a, b) => b.length - a.length).find(k => t.includes(k)); if (k) z = ZMAP[k] }
  const q = /"s"\s*:\s*"(sure|unsure)"/.exec(t); sure = q ? q[1] === 'sure' : null;
  return z ? { z, s: sure === false ? 'unsicher' : 'sicher' } : null;
}
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) };
let AGREED = false;
async function aiRun(AI, model, body) {
  try { return await AI.run(model, body) } catch (e) {
    if (!AGREED && /agree|licen[sc]e|5016/i.test(String(e && e.message || e))) { try { await AI.run(model, { prompt: 'agree' }); AGREED = true; return await AI.run(model, body) } catch (e2) { throw e2 } }
    throw e }
}
async function fogOne(env, cam, now) {
  const age = cam.upd ? now - Date.parse(cam.upd) : null;
  if (!cam.img || !cam.img.u || age == null || isNaN(age) || age > FOG_MAX_AGE) return { z: 'unbrauchbar', s: 'sicher' };
  const C = typeof caches !== 'undefined' && caches.default ? caches.default : null, ck = new Request('https://webcams.cache.invalid/fog/' + encodeURIComponent(cam.id) + '/' + encodeURIComponent(cam.upd));
  if (C) { try { const h = await C.match(ck); if (h) return await h.json() } catch (e) {} }
  let v = null;
  try {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 7000);
    let ir; try { ir = await fetch(cam.img.u, { signal: ac.signal }) } finally { clearTimeout(to) }
    if (!ir.ok || !/^image\//.test(ir.headers.get('content-type') || '')) return null;
    const buf = new Uint8Array(await ir.arrayBuffer()); if (!buf.length || buf.length > IMG_MAX) return null;
    const model = String(env.WEBCAM_AI_MODEL || MODEL);
    let r; try { r = await aiRun(env.AI, model, { messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: 'data:' + (ir.headers.get('content-type') || 'image/jpeg').split(';')[0] + ';base64,' + b64(buf) } }] }], max_tokens: 40, temperature: 0 }) }
    catch (e) { r = await aiRun(env.AI, model, { prompt: PROMPT, image: Array.from(buf), max_tokens: 40, temperature: 0 }) }
    await aiLog(env, 'webcam', model, r);
    v = parseFog(r);
  } catch (e) { return null }
  if (v && C) { try { await C.put(ck, new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + FOG_TTL } })) } catch (e) {} }
  return v;
}
async function withFog(env, out) {
  const o = Object.assign({}, out, { ai: false });
  if (!env || !env.AI || typeof env.AI.run !== 'function') return o;
  o.ai = true; const now = Date.now(); o.cams = out.cams.map(c => Object.assign({}, c));
  await Promise.all(o.cams.slice(0, FOG_N).map(async c => { const v = await fogOne(env, c, now); if (v) c.fog = v }));
  return o;
}
export async function onRequestGet(ctx) {
  const who = await whoOf(ctx);
  if (!who) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401, NS);
  const key = String((ctx.env && ctx.env.WINDY_KEY) || '').trim();
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) return J({ err: 'nokey' }, 503, NS);
  const q = new URL(ctx.request.url).searchParams, lat = +q.get('lat'), lon = +q.get('lon');
  if (!(q.get('lat') && q.get('lon')) || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return J({ err: 'param' }, 400, NS);
  const wantFog = q.get('fog') === '1', r = Math.min(100, Math.max(1, Math.round(+q.get('r') || 30))), n = Math.min(12, Math.max(1, Math.round(+q.get('n') || 8)));
  const ck = new Request('https://webcams.cache.invalid/v3/' + lat.toFixed(2) + '/' + lon.toFixed(2) + '/' + r + '/' + n), C = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  if (C) { try { const hit = await C.match(ck); if (hit) { const j = await hit.json(); j.age = Math.max(0, Math.round((Date.now() - j.at) / 1000)); return J(wantFog ? await withFog(ctx.env, j) : j, 200, NS) } } catch (e) {} }
  let res;
  try { res = await fetch(API + '?' + new URLSearchParams({ nearby: lat.toFixed(4) + ',' + lon.toFixed(4) + ',' + r, limit: '30', include: 'images,location,player,urls', lang: 'de' }), Object.assign({ headers: { 'x-windy-api-key': key, accept: 'application/json' } }, (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(10000) } : {}))) }
  catch (e) { return J({ err: 'upstream' }, 502, NS) }
  if (res.status === 429) return J({ err: 'limit' }, 503, NS);
  if (res.status === 401 || res.status === 403) return J({ err: 'badkey' }, 503, NS);
  if (!res.ok) return J({ err: 'upstream', status: res.status }, 502, NS);
  let d; try { d = await res.json() } catch (e) { return J({ err: 'upstream' }, 502, NS) }
  const list = (Array.isArray(d && d.webcams) ? d.webcams : []).filter(w => w && w.webcamId != null && w.status !== 'inactive').map(w => slim(w, lat, lon)).filter(w => w.km != null).sort((a, b) => a.km - b.km).slice(0, n);
  const out = { cams: list, at: Date.now(), age: 0, ttl: TTL, by: 'windy.com' };
  if (C) { try { await C.put(ck, new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL } })) } catch (e) {} }
  return J(wantFog ? await withFog(ctx.env, out) : out, 200, NS);
}
