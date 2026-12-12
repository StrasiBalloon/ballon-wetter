/* Balloon Manager – Web Push ohne Zusatzpakete (nur WebCrypto): Inhalt verschlüsselt nach RFC 8291 (aes128gcm, RFC 8188), Absender per VAPID (RFC 8292, ES256).
   Schlüssel: gesetzte Cloudflare-Werte VAPID_PUBLIC (65 Byte, base64url), VAPID_PRIVATE (32 Byte d, base64url), VAPID_SUBJECT (mailto:…) gelten zuerst.
   Fehlen sie, erzeugt der Server beim ersten Gebrauch selbst ein Schlüsselpaar und legt es im Speicher ab (cfg:vapid) – nichts davon im Repository, nie in einem Protokoll, nie in einer Antwort ausser dem öffentlichen Teil.
   Abos: push:<email> = [{ endpoint, keys:{ p256dh, auth }, at }] (höchstens 5 Geräte); tote Abos (404/410) werden gelöscht. */
const te = new TextEncoder();
export const b64u = a => { let s = ''; for (const x of new Uint8Array(a)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
export const ub64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), c => c.charCodeAt(0));
const cat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o };
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)) }
export const pushReady = env => !!(env.VAPID_PUBLIC && env.VAPID_PRIVATE);
/* Schlüssel holen: Umgebung, sonst Speicher, sonst einmalig erzeugen. Gibt eine Umgebungs-Kopie mit VAPID_* zurück (oder null ohne Speicher). */
export async function pushKeys(env, kv) {
  if (pushReady(env)) return env;
  if (!kv) return null;
  let k = await kv.get('cfg:vapid', { type: 'json' }).catch(() => null);
  if (!k || !k.pub || !k.d) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']), j = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = b64u(new Uint8Array([4, ...ub64u(j.x), ...ub64u(j.y)]));
    await kv.put('cfg:vapid', JSON.stringify({ pub, d: j.d, at: Date.now() }));
    k = (await kv.get('cfg:vapid', { type: 'json' }).catch(() => null)) || { pub, d: j.d };
  }
  return Object.assign({}, env, { VAPID_PUBLIC: k.pub, VAPID_PRIVATE: k.d });
}
const jwkOf = (pubRaw, d) => ({ kty: 'EC', crv: 'P-256', x: b64u(pubRaw.slice(1, 33)), y: b64u(pubRaw.slice(33, 65)), d: d ? b64u(d) : undefined, ext: true });

/* RFC 8291: Inhalt für ein Abo verschlüsseln. opts.salt / opts.asPub + opts.asPriv nur für Tests mit festen Werten (Testvektor aus RFC 8291, Anhang A). */
export async function encrypt(payload, sub, opts) {
  opts = opts || {}; const uaPub = ub64u(sub.keys.p256dh), auth = ub64u(sub.keys.auth), salt = opts.salt ? ub64u(opts.salt) : crypto.getRandomValues(new Uint8Array(16));
  let asPub, asKey;
  if (opts.asPriv) { asPub = ub64u(opts.asPub); asKey = await crypto.subtle.importKey('jwk', jwkOf(asPub, ub64u(opts.asPriv)), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) }
  else { const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); asKey = kp.privateKey; asPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)) }
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asKey, 256));
  const prkKey = await hmac(auth, ecdh), ikm = await hmac(prkKey, cat(te.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
  const prk = await hmac(salt, ikm), cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16), nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), pt = typeof payload === 'string' ? te.encode(payload) : payload;
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(pt, new Uint8Array([2]))));
  const rs = 4096, head = cat(salt, new Uint8Array([rs >>> 24, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255, asPub.length]), asPub);
  return cat(head, ct);
}
/* VAPID: signiertes JWT (ES256) für den Push-Dienst des Abos */
export async function vapid(endpoint, env, now) {
  const pub = ub64u(env.VAPID_PUBLIC), key = await crypto.subtle.importKey('jwk', jwkOf(pub, ub64u(env.VAPID_PRIVATE)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const h = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), c = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor((now || Date.now()) / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'mailto:noreply@balloonmanager.com' })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(h + '.' + c)));
  return 'vapid t=' + h + '.' + c + '.' + b64u(sig) + ', k=' + env.VAPID_PUBLIC;
}
/* eine Nachricht an ein Abo → HTTP-Status (201 ok; 404/410 = Abo tot) */
export async function sendPush(env, sub, msg, fetcher) {
  const body = await encrypt(JSON.stringify(msg), sub), r = await (fetcher || fetch)(sub.endpoint, { method: 'POST', headers: { authorization: await vapid(sub.endpoint, env), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'high' }, body });
  return r.status;
}
/* alle Geräte eines Kontos benachrichtigen; tote Abos entfernen → Anzahl zugestellt */
export async function pushUser(env, kv, email, msg, fetcher) {
  const E = await pushKeys(env, kv); if (!E) return 0; const L = (await kv.get('push:' + email, { type: 'json' })) || []; let n = 0; const keep = [];
  let stale = false;
  for (const s of L) {
    /* Abo mit einem älteren Schlüssel angelegt (Schlüssel gewechselt): der Pushdienst würde mit 403 ablehnen → gar nicht erst senden */
    if (s.kid && s.kid !== E.VAPID_PUBLIC) { stale = true; continue }
    let st = 0; try { st = await sendPush(E, s, msg, fetcher) } catch (e) { st = 0 }
    if (st === 404 || st === 410) continue;
    /* 401/403 vom Pushdienst (FCM, Apple, Mozilla): Schlüssel oder Signatur passt nicht zum Abo – Abo bereinigen; das Gerät abonniert beim nächsten Öffnen neu */
    if (st === 401 || st === 403) { stale = true; continue }
    keep.push(s); if (st >= 200 && st < 300) n++
  }
  if (keep.length !== L.length) await kv.put('push:' + email, JSON.stringify(keep));
  if (stale) await kv.put('pushstale:' + email, '1', { expirationTtl: 90 * 86400 });
  return n;
}
