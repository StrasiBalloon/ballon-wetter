import { J, makeCookie, session, body, checkPw, hashPw, putUser, pub, pwOk, enabled, tooMany, logEv, trackOf, sha, DB, curOk } from '../../../lib/auth.js';
import { pidxPut } from '../../../lib/track.js';
import { applyPlace, unameSet, PWHY } from '../../../lib/profile.js';
/* Eigenes Profil ändern: Vorname, Name, Telefon, Ort, E-Mail-Benachrichtigungen; neues Passwort nur mit dem bisherigen. Die E-Mail-Adresse bleibt (Benutzername). */
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const b = await body(request), u = s.u, t = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const vorname = t(b.vorname, 80), name = t(b.name, 80);
  if (!vorname || !name) return J({ error: true, reason: 'Bitte Vorname und Name angeben' }, 400);
  if (b.neu) {
    if (await tooMany(env, 'pw:' + s.email, 5)) return J({ error: true, reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals' }, 429);
    if (!(await checkPw(String(b.alt || ''), u.pw))) return J({ error: true, reason: 'Bisheriges Passwort falsch' }, 401);
    if (!pwOk(b.neu)) return J({ error: true, reason: 'Neues Passwort mindestens 8 Zeichen' }, 400);
    u.pw = await hashPw(String(b.neu)); u.pv = (u.pv || 0) + 1
  }
  /* Wohnort, Land, Adresse und Anzeige; ohne die neuen Felder (ältere Seite) bleibt alles, wie es war */
  if (b.ort !== undefined || b.land !== undefined || b.plz !== undefined || b.strasse !== undefined || b.show !== undefined) {
    const x = Object.assign({}, { ort: u.ort, plz: u.plz, strasse: u.strasse, land: u.land }, b), pe = applyPlace(u, x, false); if (pe) return J({ error: true, code: pe, reason: PWHY[pe] }, 400) }
  if (b.uname !== undefined) { const r = await unameSet(DB(env), u, b.uname); if (r.code) return J({ error: true, code: r.code, reason: PWHY[r.code], until: r.until || null }, r.code === 'uname_taken' ? 409 : 400) }
  u.vorname = vorname; u.name = name; u.tel = t(b.tel, 40);
  if (typeof b.mails === 'boolean' && b.mails !== (u.mails !== false)) { u.mails = b.mails; u.mailsAt = Date.now() }
  /* Währung für Pakete und Zahlungen (CHF, EUR, USD) – Vorgabe, bis eine Zahlung in einer Währung erfolgt ist */
  if (b.cur !== undefined) { if (!curOk(b.cur)) return J({ error: true, code: 'cur', reason: 'Unbekannte Währung' }, 400); u.cur = b.cur }
  await putUser(env, u); await logEv(env, s.email, 'Profil geändert', b.neu ? 'mit neuem Passwort' : '');
  if (trackOf(env, u.email, u)) await pidxPut(DB(env), sha, u, true); /* Name im Pilotenindex nachführen */
  /* nach einem Passwortwechsel gelten alte Sitzungen nicht mehr – diese hier bekommt ein neues Cookie */
  return J({ ok: true, me: pub(env, u, s.email) }, 200, b.neu ? { 'set-cookie': await makeCookie(env, u) } : undefined);
}
