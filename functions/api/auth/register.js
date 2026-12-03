import { J, norm, okMail, getUser, putUser, hashPw, makeCookie, body, pub } from '../../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  const b = await body(request), email = norm(b.email), vorname = String(b.vorname || '').trim().slice(0, 80), name = String(b.name || '').trim().slice(0, 80), pw = String(b.passwort || '');
  if (!vorname || !name) return J({ error: true, reason: 'Bitte Vorname und Name angeben' }, 400);
  if (!okMail(email)) return J({ error: true, reason: 'Bitte eine gültige E-Mail-Adresse angeben' }, 400);
  if (pw.length < 8) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400);
  if (!b.agb) return J({ error: true, reason: 'Bitte die Nutzungsbedingungen akzeptieren' }, 400);
  if (await getUser(env, email)) return J({ error: true, reason: 'Diese E-Mail ist schon registriert – bitte anmelden' }, 409);
  const u = { email, vorname, name, pw: await hashPw(pw), created: Date.now(), until: 0, pays: [], agb: Date.now() };
  await putUser(env, u);
  return J({ ok: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, email) });
}
