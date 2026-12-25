import { J, session, pub, enabled, mailReady, ppReady, remindDue, trackOk, payFix, putUser } from '../../lib/auth.js';
import { mlang } from '../../lib/mailtext.js';
import { waLink, waGroup } from './admin/wa.js';
import { subDue } from '../../lib/ppsub.js';
/* Wer ist angemeldet, welcher Tarif? auth:false = eigene Anmeldung ist hier nicht eingeschaltet. */
const FIX = new Map();
export async function onRequest({ request, env, waitUntil }) {
  if (!enabled(env, request.url)) return J({ auth: false });
  const s = await session(request, env); if (!s) return J({ auth: true, login: false, access: request.headers.get('x-bm-access') || null });
  /* fehlende Gutschriften aus den Zahlungsbelegen nachtragen (höchstens alle 10 min je Konto und Instanz – kostet eine Liste im KV) */
  try { const t = FIX.get(s.email) || 0; if (Date.now() - t > 600000) { FIX.set(s.email, Date.now()); if (FIX.size > 5000) FIX.clear(); await payFix(env, s.u) } } catch (e) {}
  /* PayPal-Abo: Stand nachführen, wenn die bezahlte Zeit bald endet (falls eine Meldung von PayPal ausblieb) */
  try { const v = await subDue(env, s.u); if (v) s.u = v } catch (e) {}
  /* Sprache des Geräts merken (für Mails, lib/mailtext.js) – nur schreiben, wenn sie sich geändert hat */
  try { const l = mlang(new URL(request.url).searchParams.get('l')); if (l && s.u.lang !== l) { s.u.lang = l; await putUser(env, s.u) } } catch (e) {}
  try { const job = remindDue(env, new URL(request.url).origin).catch(() => 0); if (waitUntil) waitUntil(job) } catch (e) {}
  return J(Object.assign({ auth: true, login: true, feat: true, mail: mailReady(env), pay: ppReady(env), track: await trackOk(env, s.email, s.u), wa: await waLink(env) || undefined, waGroup: await waGroup(env, s.u) || undefined }, pub(env, s.u, s.email)));
}
