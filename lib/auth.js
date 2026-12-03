/* Abo-Version: Anmeldung, Sitzung und Nutzerdaten (Cloudflare Pages Functions).
   Nutzer liegen im KV-Namespace USERS (Schlüssel u:<email>), Zahlungen unter pay:<orderId>.
   Passwörter: PBKDF2-SHA256 mit eigenem Salz; Sitzung: signiertes Cookie (HMAC-SHA256 mit SESSION_SECRET). */
export const J = (o, s, h) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, h || {}) });
export const DB = env => env.USERS || env.CACHE;
export const norm = m => String(m || '').trim().toLowerCase();
export const okMail = m => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(m) && m.length < 200;
export const isAdmin = (env, m) => String(env.ADMIN || 'david@strasmann.eu').toLowerCase().split(/[,;\s]+/).filter(Boolean).includes(norm(m));
export const price = env => +env.PRICE_CHF || 100;
const enc = new TextEncoder();
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
const ITER = 20000;
export async function hashPw(pw, salt, iter) {
  salt = salt ? ub64(salt) : crypto.getRandomValues(new Uint8Array(16)); iter = iter || ITER;
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256);
  return { s: b64(salt), h: b64(bits), i: iter };
}
export async function checkPw(pw, rec) { if (!rec || !rec.s) return false; const x = await hashPw(pw, rec.s, rec.i); return x.h === rec.h }
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(msg))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const DAYS = 30;
export async function makeCookie(env, email) {
  const exp = Date.now() + DAYS * 864e5, body = b64u(email) + '.' + exp;
  return 'bw_s=' + body + '.' + await hmac(env.SESSION_SECRET, body) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + DAYS * 86400;
}
export const clearCookie = 'bw_s=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
export async function session(request, env) {
  if (!env.SESSION_SECRET) return null;
  const c = (request.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith('bw_s='));
  if (!c) return null;
  const v = c.slice(5), i = v.lastIndexOf('.'), body = v.slice(0, i), sig = v.slice(i + 1), p = body.split('.');
  if (p.length !== 2 || +p[1] < Date.now()) return null;
  if (await hmac(env.SESSION_SECRET, body) !== sig) return null;
  try { return norm(ub64u(p[0])) } catch (e) { return null }
}
export async function getUser(env, email) { return await DB(env).get('u:' + norm(email), { type: 'json' }) }
export async function putUser(env, u) { await DB(env).put('u:' + u.email, JSON.stringify(u)) }
export const active = (env, u, email) => isAdmin(env, email) || !!(u && u.until > Date.now());
export const pub = (env, u, email) => ({ email, vorname: u ? u.vorname : '', name: u ? u.name : '', until: u ? u.until || 0 : 0, active: active(env, u, email), admin: isAdmin(env, email), price: price(env) });
export async function body(request) { try { return await request.json() } catch (e) { return {} } }
/* PayPal REST (Orders v2). PAYPAL_ENV=sandbox für Tests, sonst live. */
export const ppBase = env => env.PAYPAL_ENV === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
export async function ppToken(env) {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) throw new Error('PayPal ist auf dem Server noch nicht eingerichtet');
  const r = await fetch(ppBase(env) + '/v1/oauth2/token', { method: 'POST', headers: { authorization: 'Basic ' + btoa(env.PAYPAL_CLIENT_ID + ':' + env.PAYPAL_SECRET), 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
  const j = await r.json(); if (!j.access_token) throw new Error('PayPal-Anmeldung fehlgeschlagen'); return j.access_token;
}
