import { J, notify, teamList, trialDays, isAdmin, norm, okMail, getUser, putUser, hashPw, makeCookie, body, pub, enabled, pwOk, tooMany } from '../../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request), email = norm(b.email), vorname = String(b.vorname || '').trim().slice(0, 80), name = String(b.name || '').trim().slice(0, 80), pw = b.passwort;
  if (!vorname || !name) return J({ error: true, reason: 'Bitte Vorname und Name angeben' }, 400);
  if (!okMail(email)) return J({ error: true, reason: 'Bitte eine gültige E-Mail-Adresse angeben' }, 400);
  if (!pwOk(pw)) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400);
  if (!b.agb) return J({ error: true, reason: 'Bitte die Nutzungsbedingungen akzeptieren' }, 400);
  /* Ein Admin-Konto darf nur anlegen, wer sich über Cloudflare Access mit genau dieser Adresse ausgewiesen hat (der Türsteher reicht das durch). */
  if (isAdmin(env, email) && request.headers.get('x-bm-access') !== email) return J({ error: true, reason: 'Dieses Konto kann hier nicht angelegt werden' }, 403);
  if (await tooMany(env, 'reg:' + (request.headers.get('cf-connecting-ip') || 'x'), 10)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals' }, 429);
  if (await getUser(env, email)) return J({ error: true, reason: 'Diese E-Mail ist schon registriert – bitte anmelden oder Passwort zurücksetzen' }, 409);
  /* Adresse steht auf der Team-Liste → Kreis «Team»: alles frei, keine Testphase, kein Ablauf */
  const team = (await teamList(env)).includes(email), td = team ? 0 : trialDays(env), u = { email, vorname, name, pw: await hashPw(pw), pv: 0, created: Date.now(), plan: td ? 'full' : 'std', until: td ? Date.now() + td * 864e5 : 0, trial: td > 0, pays: [], agb: Date.now() };
  if (team) { u.team = true; u.teamBy = 'list' }
  await putUser(env, u);
  await notify(env, 'Neue Registrierung', [vorname + ' ' + name + ' <' + email + '>', team ? 'Kreis: Blaser Ballooning Team (alles frei)' : 'Kreis: Registriert', team ? '' : td ? 'Testphase Vollversion: ' + td + ' Tage' : 'Tarif: Standard', 'Adresse der Seite: ' + new URL(request.url).hostname]);
  return J({ ok: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, u) });
}
