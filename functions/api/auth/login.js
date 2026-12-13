import { J, logEv, norm, getUser, checkPw, hashPw, makeCookie, body, pub, enabled, DB, sha } from '../../../lib/auth.js';
/* gleiche Rechenzeit, ob es das Konto gibt oder nicht (kein Rückschluss über die Antwortzeit) */
let DUMMY = null;
export async function onRequestPost({ request, env }) {
  if (!enabled(env, request.url)) return J({ error: true, reason: 'Anmeldung ist hier nicht eingeschaltet' }, 404);
  const b = await body(request), email = norm(b.email);
  /* Honigtopf: das unsichtbare Feld füllen nur Programme */
  if (b.website) return J({ error: true, reason: 'E-Mail oder Passwort falsch' }, 401);
  /* Bremse (S-12): nur Fehlschläge zählen, je 15 min. Konto+Adresse 8 (die Adresse des Angreifers ist gesperrt, der Inhaber kommt von seiner Adresse weiter),
     Adresse über alle Konten 30 (Durchprobieren vieler Konten), Konto über alle Adressen 50 (verteiltes Durchprobieren – hoch genug, dass Fremde
     ein Konto nur mit grossem Aufwand kurz bremsen können; «Passwort vergessen» hebt die Sperre auf). Nach Erfolg zählt Konto+Adresse neu. */
  const ip = request.headers.get('cf-connecting-ip') || 'x', ih = (await sha('ip|' + ip)).slice(0, 16), K = ['try:inp:' + email + ':' + ih, 'try:inip:' + ip, 'try:in:' + email], MAX = [8, 30, 50], now = Date.now();
  const C = await Promise.all(K.map(k => DB(env).get(k, { type: 'json' }).catch(() => null).then(a => (a || []).filter(t => now - t < 900000))));
  if (C.some((a, i) => a.length >= MAX[i])) return J({ error: true, code: 'limit', reason: 'Zu viele Versuche – bitte in 15 Minuten nochmals oder Passwort zurücksetzen' }, 429);
  const u = await getUser(env, email);
  if (!DUMMY) DUMMY = await hashPw('x'.repeat(12));
  const okPw = await checkPw(String(b.passwort || ''), u ? u.pw : DUMMY);
  if (!u || !okPw) { await Promise.all(K.map((k, i) => DB(env).put(k, JSON.stringify(C[i].concat(now).slice(-60)), { expirationTtl: 900 }).catch(() => {}))); return J({ error: true, reason: 'E-Mail oder Passwort falsch' }, 401) }
  if (C[0].length) await DB(env).delete(K[0]).catch(() => {});
  await logEv(env, email, 'Angemeldet', (request.headers.get('user-agent') || '').slice(0, 120));
  return J({ ok: true, me: pub(env, u, email) }, 200, { 'set-cookie': await makeCookie(env, u) });
}
