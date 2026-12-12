import { applyPlace, unameSet, PWHY } from '../../../lib/profile.js';
import { DB, sendMail, J, logEv, verAsk, notify, teamList, teamMatch, teamAsk, mailReady, trialDays, isAdmin, norm, okMail, getUser, putUser, hashPw, makeCookie, body, pub, enabled, pwOk, tooMany } from '../../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request), email = norm(b.email), vorname = String(b.vorname || '').trim().slice(0, 80), name = String(b.name || '').trim().slice(0, 80), pw = b.passwort;
  /* Honigtopf: das unsichtbare Feld füllen nur Programme – Antwort wie bei Erfolg, nichts wird angelegt */
  if (b.website) return J({ ok: true, check: true });
  if (!vorname || !name) return J({ error: true, reason: 'Bitte Vorname und Name angeben' }, 400);
  if (!okMail(email)) return J({ error: true, reason: 'Bitte eine gültige E-Mail-Adresse angeben' }, 400);
  if (!pwOk(pw)) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400);
  if (!b.agb) return J({ error: true, reason: 'Bitte die Nutzungsbedingungen akzeptieren' }, 400);
  if (!b.mails) return J({ error: true, reason: 'Bitte dem Empfang der System-E-Mails zustimmen' }, 400);
  /* Wohnort und Land sind Pflicht, Postleitzahl und Adresse freiwillig; der Username ist freiwillig */
  const tmp = {}, pe = applyPlace(tmp, b, true); if (pe) return J({ error: true, code: pe, reason: PWHY[pe] }, 400);
  /* Ein Admin-Konto darf nur anlegen, wer sich über Cloudflare Access mit genau dieser Adresse ausgewiesen hat (der Türsteher reicht das durch). */
  if (isAdmin(env, email) && request.headers.get('x-bm-access') !== email) return J({ error: true, reason: 'Dieses Konto kann hier nicht angelegt werden' }, 403);
  if (await tooMany(env, 'reg:' + (request.headers.get('cf-connecting-ip') || 'x'), 10)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals' }, 429);
  /* Adresse schon registriert: dieselbe Antwort wie bei einer neuen Registrierung (verrät nicht, ob es das Konto gibt); der Inhaber bekommt einen Hinweis per Mail */
  { const ex = await getUser(env, email); if (ex) { if (mailReady(env)) await sendMail(env, email, 'Balloon Manager – Registrierung mit deiner Adresse', 'Hallo ' + (ex.vorname || '') + '\n\nmit deiner E-Mail-Adresse wollte sich gerade jemand neu registrieren. Du hast schon ein Konto – melde dich einfach an oder setze das Passwort zurück:\n\n' + new URL(request.url).origin + '/login.html\n\nWarst du es nicht, kannst du diese Nachricht ignorieren.\n\nBalloon Manager').catch(() => 0); return J({ ok: true, check: true }) } }
  /* Adresse steht auf der Team-Liste → Kreis «Team»: alles frei, keine Testphase, kein Ablauf */
  const tm = teamMatch(await teamList(env), email), team = tm === 'mail', td = team ? 0 : trialDays(env), u = { email, vorname, name, pw: await hashPw(pw), pv: 0, created: Date.now(), plan: td ? 'full' : 'std', until: td ? Date.now() + td * 864e5 : 0, trial: td > 0, pays: [], agb: Date.now(), mails: true, mailsAt: Date.now() };
  Object.assign(u, tmp); if (b.paket === 'pro' || b.paket === 'full') u.want = b.paket; /* gewünschtes Paket (für die Erinnerung am Ende der Testphase) */
  if (b.uname) { const x = await unameSet(DB(env), u, b.uname); if (x.code) return J({ error: true, code: x.code, reason: PWHY[x.code] }, x.code === 'uname_taken' ? 409 : 400); delete u.unameAt }
  if (team) { u.team = true; u.teamBy = 'list' }
  /* ganze Domain auf der Liste: Team erst nach Bestätigung der E-Mail; bis dahin läuft die normale Testphase */
  if (tm === 'dom') u.teamWait = true;
  /* E-Mail-Bestätigung (sobald der Versand eingerichtet ist): Konto bleibt gesperrt, bis der Link aus der Mail geöffnet wurde. Bei einer Team-Domain gilt dieselbe Bestätigung auch fürs Team. */
  const ver = mailReady(env) && !isAdmin(env, email); if (ver) u.ver = false;
  await putUser(env, u); await logEv(env, email, 'Registriert', tm === 'mail' ? 'Team' : tm === 'dom' ? 'Team-Domain, wartet auf Bestätigung' : 'Registriert');
  if (ver) await verAsk(env, u, new URL(request.url).origin); else if (tm === 'dom') await teamAsk(env, u, new URL(request.url).origin);
  await notify(env, 'Neue Registrierung', [vorname + ' ' + name + ' <' + email + '>', team ? 'Kreis: Blaser Ballooning Team (alles frei)' : tm === 'dom' ? 'Kreis: Team-Domain – wartet auf Bestätigung der E-Mail' + (mailReady(env) ? '' : ' (E-Mail-Versand fehlt: in der Verwaltung von Hand zuteilen)') : 'Kreis: Registriert', team ? '' : td ? 'Testphase Vollversion: ' + td + ' Tage' : 'Tarif: Standard', 'Adresse der Seite: ' + new URL(request.url).hostname]);
  return J({ ok: true, check: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, u) });
}
