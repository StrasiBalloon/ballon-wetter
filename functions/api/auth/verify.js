import { J, session, body, DB, sha, getUser, putUser, pub, enabled, tooMany, teamList, teamMatch, verAsk, mailReady, logEv, makeCookie } from '../../../lib/auth.js';
/* E-Mail-Adresse bestätigen. POST { token } schaltet das Konto frei (der Link aus der Mail genügt – wer ihn hat, hat das Postfach);
   gehört die Adresse zu einer freigegebenen Team-Domain, ist das Konto damit auch im Team. POST { resend: true } schickt die Mail nochmals (angemeldet). */
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request);
  if (b.resend) { const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
    if (s.u.ver !== false) return J({ ok: true, done: true });
    if (!mailReady(env)) return J({ error: true, reason: 'Der E-Mail-Versand ist nicht eingerichtet' }, 503);
    if (await tooMany(env, 'ev:' + s.email, 3)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals' }, 429);
    return (await verAsk(env, s.u, new URL(request.url).origin)) ? J({ ok: true }) : J({ error: true, reason: 'Die E-Mail konnte nicht verschickt werden' }, 502) }
  const tok = String(b.token || '').replace(/[^a-f0-9]/g, ''); if (tok.length !== 64) return J({ error: true, reason: 'Link ungültig' }, 400);
  const k = 'ev:' + await sha(tok), rec = await DB(env).get(k, { type: 'json' }); if (!rec) return J({ error: true, reason: 'Link abgelaufen oder schon verwendet – melde dich an und lass dir die E-Mail nochmals schicken' }, 410);
  const u = await getUser(env, rec.email); if (!u) return J({ error: true, reason: 'Konto nicht gefunden' }, 404);
  u.ver = true; if (u.teamWait && !u.team && teamMatch(await teamList(env), u.email)) { u.team = true; u.teamBy = 'list'; u.teamWait = false }
  await putUser(env, u); await DB(env).delete(k); await logEv(env, u.email, 'E-Mail bestätigt', u.team ? 'Team' : '');
  const s = await session(request, env);
  return J({ ok: true, team: !!u.team, login: !!(s && s.email === u.email), me: s && s.email === u.email ? pub(env, u, u.email) : null });
}
