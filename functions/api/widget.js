import { J, DB, session, body, sha, rnd, norm } from '../../lib/auth.js';
import { blocked, strike } from '../../lib/track.js';
import { wantOf, effKinds, okCfg, okLoc, locMoved, onlyRows, mapPng, mapKey, MAPKIND, compact, choices, png, pngKey, cfgKey, keyKey, datKey, KEY_RE } from '../../lib/widget.js';
/* Widget für den Startbildschirm (lib/widget.js). Zwei Zugänge:
   1) Mit Widget-Schlüssel (Scriptable, KWGT – ohne Anmelde-Cookie): GET ?k=<Schlüssel>[&a=RAWEG (nur diese Arten, für mehrere Widgets)][&map=A|W|E|G (Karte der Möglichkeiten, &w=&h= Grösse in pt)][&fmt=png&l=de|en|fr&t=dark|light&g=s|m|l] → nur die Ampeln (kompakt) bzw. ein Bild.
      Der Schlüssel erlaubt NUR das Lesen der Ampeln. Er wird nie gespeichert (nur sein SHA-256) und nie protokolliert. Falsche Schlüssel werden je Adresse gebremst,
      gültige je Schlüssel (höchstens RATE Abrufe in 15 min).
      Startplatz «aktueller Ort» (cfg.site = 'here', Wunsch David 19.12.2026): das Widget schickt la/lo mit (Scriptable: Ort des iPhones; KWGT: $li(lat)$/$li(lon)$).
      Gespeichert wird nur auf 0,02° gerundet (rund 2 km) unter wgc:<email>.here und nur bei deutlicher Verschiebung; die nächste Vorberechnung rechnet dafür.
      Wird ein anderer Startplatz gewählt, wird der Ort gelöscht. Nie protokolliert.
   2) Mit Sitzung (App): GET → Einstellungen, ob ein Schlüssel besteht, und die Auswahl für #widget; POST { act:'cfg', kinds, days } | { act:'key' } (neuer Schlüssel,
      wird genau einmal zurückgegeben; der alte gilt sofort nicht mehr) | { act:'revoke' }. */
export const RATE = 60;
const NOCACHE = { 'cache-control': 'private, no-store' };
async function byKey(request, env, url) {
  const kv = DB(env), ip = request.headers.get('cf-connecting-ip') || 'x', k = String(url.searchParams.get('k') || request.headers.get('x-bm-widget') || '').trim();
  if (await blocked(kv, 'wgbad', ip)) return J({ error: true, code: 'locked' }, 429, { 'retry-after': '900' });
  const h = KEY_RE.test(k) ? await sha(k) : '', rec = h ? await kv.get(keyKey(h), { type: 'json' }).catch(() => null) : null;
  const cfg = rec && rec.email ? await kv.get(cfgKey(rec.email), { type: 'json' }).catch(() => null) : null;
  if (!rec || !cfg || !(cfg.kh === h || (Array.isArray(cfg.khs) && cfg.khs.some(x => x && x.h === h)))) { await strike(kv, 'wgbad', ip); return J({ error: true, code: 'key' }, 401, NOCACHE) }
  /* je Schlüssel gebremst (Widget aktualisiert ohnehin höchstens alle 15–30 min) */
  /* Zähler im Cloudflare-Zwischenspeicher des Rechenzentrums statt im KV (B-09): jedes Widget aktualisiert alle 15–30 min – ein KV-Schreibvorgang je Abruf
     hätte das Schreibkontingent mit wenigen Widgets verbraucht. Ohne Zwischenspeicher (Tests, lokal) wie bisher im KV. */
  { const now = Date.now(), C = typeof caches !== 'undefined' && caches.default ? caches.default : null, rk = 'try:wgk:' + h, ck = C ? new Request('https://widget-rate.invalid/' + h) : null;
    let a = []; if (C) { try { const x = await C.match(ck); if (x) a = await x.json() } catch (e) {} } else a = (await kv.get(rk, { type: 'json' }).catch(() => null)) || [];
    a = (Array.isArray(a) ? a : []).filter(t => now - t < 900000);
    if (a.length >= RATE) return J({ error: true, code: 'limit' }, 429, { 'retry-after': '600' }); a.push(now); a = a.slice(-RATE);
    if (C) await C.put(ck, new Response(JSON.stringify(a), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' } })).catch(() => {});
    else await kv.put(rk, JSON.stringify(a), { expirationTtl: 900 }).catch(() => {}) }
  if (okCfg(cfg).site === 'here') { const L = okLoc(url.searchParams.get('la'), url.searchParams.get('lo')), now = Date.now();
    if (L && locMoved(cfg.here, L, now)) { cfg.here = Object.assign(L, { at: now }); await kv.put(cfgKey(rec.email), JSON.stringify(cfg)).catch(() => {}) } }
  /* verlangte Arten merken (höchstens einmal am Tag je Art schreiben) und gleich mitzeigen */
  { const now = Date.now(), have = okCfg(cfg).kinds, w = cfg.want && typeof cfg.want === 'object' ? cfg.want : {}, add = wantOf(url.searchParams.get('a'), url.searchParams.get('map')).filter(k => !have.includes(k) && !(+w[k] > now - 864e5));
    if (add.length) { cfg.want = Object.assign({}, w); for (const k of add) cfg.want[k] = now; await kv.put(cfgKey(rec.email), JSON.stringify(cfg)).catch(() => {}) } }
  const cfgE = Object.assign({}, cfg, { kinds: effKinds(cfg, Date.now()) });
  /* Antippen des Widgets öffnet immer die Live-App – auch wenn ein älteres Widget seine Daten noch von dev.… holt (David 25.12.2026) */
  const OPEN = /^dev\./.test(url.hostname) ? 'https://www.balloonmanager.com' : url.origin;
  const dat = await kv.get(datKey(rec.email), { type: 'json' }).catch(() => null), j = onlyRows(compact(url.searchParams.get('a') ? cfgE : cfg, dat, Date.now(), OPEN), url.searchParams.get('a')); /* vorgemerkte Arten nur im Widget, das sie verlangt */
  /* Karte der Möglichkeiten (Wunsch David 20.12.2026): ?map=A|W|E|G → Kartenbild der Art (nur wenn sie im Profil gewählt ist) */
  const mk = MAPKIND[String(url.searchParams.get('map') || '').toUpperCase()];
  if (mk) {
    const RR = (compact(cfgE, dat, Date.now(), OPEN).rows || []).filter(r => r.k === mk), D = dat && dat.kinds && dat.kinds[mk];
    /* mehrere fest gewählte Startplätze: ein Kopf mit allen Namen, Karte mit allen Starts */
    const row = RR.length > 1 ? { k: mk, a: RR[0].a, s: { m: 'site', n: RR.map(r => r.s && r.s.n).filter(Boolean).join(' / ') } } : RR[0] || { k: mk, a: String(url.searchParams.get('map')).toUpperCase() };
    const o = { lang: url.searchParams.get('l'), theme: url.searchParams.get('t'), scale: url.searchParams.get('s'), size: url.searchParams.get('g'), w: url.searchParams.get('w'), h: url.searchParams.get('h'), now: Date.now(), at: D && D.at || dat && dat.at || 0 };
    const M = cfgE.kinds.includes(mk) && D && D.map || null, H = { 'content-type': 'image/png', 'cache-control': 'private, max-age=300', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };
    const cache = typeof caches !== 'undefined' && caches.default, ck = cache ? new Request('https://widget-png.invalid/' + await sha(mapKey(row, M, o, o.now) + o.at)) : null;
    const hit = ck ? await cache.match(ck).catch(() => null) : null; if (hit) return new Response(hit.body, { headers: H });
    const img = await mapPng(row, M, o);
    if (ck) await cache.put(ck, new Response(img, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=1800' } })).catch(() => {});
    return new Response(img, { headers: H });
  }
  if (url.searchParams.get('fmt') === 'png') {
    /* Bild zeichnen kostet Rechenzeit (rund 30–80 ms): fertige Bilder im Cloudflare-Zwischenspeicher, Schlüssel = Hash aus Ampeln, Tageszeit-Himmel,
       vorbei-Stand und Einstellungen (kein Widget-Schlüssel, keine E-Mail). Neu gezeichnet wird nur, wenn sich etwas davon ändert. */
    const o = { lang: url.searchParams.get('l'), theme: url.searchParams.get('t'), scale: url.searchParams.get('s'), size: url.searchParams.get('g') }, now = Date.now();
    const H = { 'content-type': 'image/png', 'cache-control': 'private, max-age=300', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };
    const cache = typeof caches !== 'undefined' && caches.default, ck = cache ? new Request('https://widget-png.invalid/' + await sha(pngKey(j, o, now))) : null;
    const hit = ck ? await cache.match(ck).catch(() => null) : null; if (hit) return new Response(hit.body, { headers: H });
    const img = await png(j, Object.assign(o, { now }));
    if (ck) await cache.put(ck, new Response(img, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=1800' } })).catch(() => {});
    return new Response(img, { headers: H });
  }
  return J(j, 200, { 'cache-control': 'private, max-age=300', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' });
}
export async function onRequestGet({ request, env }) {
  if (!DB(env)) return J({ error: true, code: 'store' }, 503);
  const url = new URL(request.url);
  if (url.searchParams.has('k') || request.headers.has('x-bm-widget')) return byKey(request, env, url);
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (s.u && s.u.ver === false) return J({ error: true, code: 'verify', reason: 'Bitte zuerst die E-Mail-Adresse bestätigen' }, 403);
  const kv = DB(env), e = norm(s.email), c = await kv.get(cfgKey(e), { type: 'json' }).catch(() => null), cfg = okCfg(c || {}), dat = await kv.get(datKey(e), { type: 'json' }).catch(() => null);
  return J({ cfg, on: !!(c && c.kh), kAt: c && c.kh ? c.kAt || 0 : 0, dev: c && c.kh ? (c.khs || []).length || 1 : 0, at: dat && dat.at || 0, list: choices(cfg, dat), now: Date.now() }, 200, NOCACHE);
}
export async function onRequestPost({ request, env }) {
  if (!DB(env)) return J({ error: true, code: 'store' }, 503);
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (s.u && s.u.ver === false) return J({ error: true, code: 'verify', reason: 'Bitte zuerst die E-Mail-Adresse bestätigen' }, 403);
  const kv = DB(env), e = norm(s.email), b = await body(request), now = Date.now();
  const old = (await kv.get(cfgKey(e), { type: 'json' }).catch(() => null)) || {}, next = Object.assign({}, old, okCfg(b.act === 'cfg' ? b : old), { at: now });
  if (next.site !== 'here') delete next.here;
  let key = '';
  /* Schlüssel je Gerät (Wunsch David 20.12.2026: Widget auch auf dem iPad): «add» gibt ein weiteres Gerät frei, ohne die anderen abzuschalten (höchstens 5,
     das älteste fällt weg); «key» (Neuer Schlüssel) und «revoke» schalten alle Geräte ab. kh = jüngster Schlüssel (aktiv), khs = alle gültigen. */
  const allH = [...new Set([old.kh].concat((old.khs || []).map(x => x && x.h)).filter(Boolean))];
  if (b.act === 'key' || b.act === 'add') {
    let keep = b.act === 'add' ? (old.khs || (old.kh ? [{ h: old.kh, at: old.kAt || now }] : [])).filter(x => x && x.h) : [];
    if (b.act === 'key') for (const x of allH) await kv.delete(keyKey(x));
    key = 'bmw_' + rnd(16); const h = await sha(key); keep.push({ h, at: now });
    while (keep.length > 5) { const o = keep.shift(); await kv.delete(keyKey(o.h)) }
    next.kh = h; next.khs = keep; next.kAt = b.act === 'add' && old.kAt ? old.kAt : now; await kv.put(keyKey(h), JSON.stringify({ email: e, at: now })) }
  else if (b.act === 'revoke') { for (const x of allH) await kv.delete(keyKey(x)); next.kh = null; next.khs = []; next.kAt = 0 }
  else if (b.act !== 'cfg') return J({ error: true, code: 'act', reason: 'Unbekannte Aktion' }, 400);
  await kv.put(cfgKey(e), JSON.stringify(next));
  return J(Object.assign({ ok: true, cfg: okCfg(next), on: !!next.kh, kAt: next.kAt || 0, dev: next.kh ? (next.khs || []).length || 1 : 0 }, key ? { key } : {}), 200, NOCACHE);
}
