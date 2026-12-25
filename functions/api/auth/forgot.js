import { forgotMail, mlang } from '../../../lib/mailtext.js';
import { J, norm, okMail, getUser, body, enabled, DB, rnd, sha, sendMail, mailReady, tooMany } from '../../../lib/auth.js';
/* Passwort vergessen: einmaliger Link, 60 Minuten gültig. Gespeichert wird nur der Fingerabdruck des Links.
   Die Antwort ist immer gleich – sie verrät nicht, ob es das Konto gibt.
   Ist der E-Mail-Versand noch nicht eingerichtet, sieht der Admin die Anfrage in der Verwaltung und kann den Link weitergeben. */
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b0 = await body(request), email = norm(b0.email);
  if (b0.website) return J({ ok: true, mail: mailReady(env) }); /* Honigtopf */
  if (!okMail(email)) return J({ error: true, reason: 'Bitte eine gültige E-Mail-Adresse angeben' }, 400);
  /* zuerst je Adresse (B-07): sonst schrieb jede Anfrage mit einer neuen, erfundenen E-Mail einen KV-Eintrag und verschickte bei bestehenden Konten Mails ohne Grenze */
  if (await tooMany(env, 'fgip:' + (request.headers.get('cf-connecting-ip') || 'x'), 12)) return J({ ok: true, mail: mailReady(env) });
  if (await tooMany(env, 'fg:' + email, 4)) return J({ ok: true, mail: mailReady(env) });
  const u = await getUser(env, email);
  if (u) {
    const tok = rnd(32), link = new URL(request.url).origin + '/reset.html#' + tok;
    await DB(env).put('rst:' + await sha(tok), JSON.stringify({ email, t: Date.now() }), { expirationTtl: 3600 });
    const pl = (await DB(env).get('pref:' + email, { type: 'json' }).catch(() => null)), FM = forgotMail(u, mlang(pl && pl.f && pl.f.lang && pl.f.lang.v) || mlang(u.lang) || mlang(b0.lang) || 'de', link);
    const sent = await sendMail(env, email, FM.subject, FM.text);
    if (!sent) await DB(env).put('rstq:' + email, JSON.stringify({ email, link, t: Date.now() }), { expirationTtl: 3600 });
  }
  return J({ ok: true, mail: mailReady(env) });
}
