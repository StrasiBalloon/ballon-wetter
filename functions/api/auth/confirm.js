import { J, session, body, DB, sha, putUser, pub, enabled, tooMany, teamList, teamMatch, teamAsk, mailReady } from '../../../lib/auth.js';
/* Team-Zugang über eine freigegebene Domain bestätigen. Es braucht beides: die Sitzung dieses Kontos UND den Link aus der Mail an diese Adresse.
   So reicht weder ein erfundenes Konto (kein Link) noch ein Mail-Filter, der Links vorab öffnet (keine Sitzung).
   POST { token } bestätigt · POST { resend: true } schickt die Mail nochmals. */
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte zuerst anmelden und den Link aus der E-Mail danach nochmals öffnen' }, 401);
  const b = await body(request), u = s.u;
  if (b.resend) {
    if (!u.teamWait || u.team) return J({ error: true, reason: 'Für dieses Konto ist keine Bestätigung offen' }, 400);
    if (!mailReady(env)) return J({ error: true, reason: 'Der E-Mail-Versand ist noch nicht eingerichtet – der Betreiber teilt dich von Hand zu' }, 503);
    if (await tooMany(env, 'tc:' + u.email, 3)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals' }, 429);
    return (await teamAsk(env, u, new URL(request.url).origin)) ? J({ ok: true }) : J({ error: true, reason: 'Die E-Mail konnte nicht verschickt werden' }, 502);
  }
  const tok = String(b.token || '').replace(/[^a-f0-9]/g, ''); if (tok.length !== 64) return J({ error: true, reason: 'Link ungültig' }, 400);
  if (u.team) return J({ ok: true, me: pub(env, u, u.email) });
  const k = 'tc:' + await sha(tok), rec = await DB(env).get(k, { type: 'json' });
  if (!rec) return J({ error: true, reason: 'Link abgelaufen oder schon verwendet' }, 410);
  if (rec.email !== u.email) return J({ error: true, reason: 'Dieser Link gehört zu einem anderen Konto – bitte mit der Adresse anmelden, an die die E-Mail ging' }, 403);
  if (!teamMatch(await teamList(env), u.email)) return J({ error: true, reason: 'Diese Adresse ist nicht mehr für das Team freigegeben' }, 403);
  u.team = true; u.teamBy = 'list'; u.teamWait = false; await putUser(env, u); await DB(env).delete(k);
  return J({ ok: true, me: pub(env, u, u.email) });
}
