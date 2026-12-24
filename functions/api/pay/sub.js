import { J, session, body, curOk, curOfUser, ppReady, pub, getUser, DB } from '../../../lib/auth.js';
import { subCreate, subSync, subCancel, subIdOk } from '../../../lib/ppsub.js';
/* PayPal-Abo: act 'create' legt das Abo an (Betrag und Plan bestimmt der Server), 'ok' prüft nach der Zustimmung bei PayPal und schaltet frei, 'cancel' kündigt. */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, reason: 'Bitte zuerst anmelden' }, 401);
  if (!ppReady(env)) return J({ error: true, reason: 'PayPal ist auf dem Server noch nicht eingerichtet' }, 503);
  const b = await body(request), act = String(b.act || ''), origin = new URL(request.url).origin;
  try {
    if (act === 'create') {
      if (s.u.team) return J({ error: true, reason: 'Du gehörst zum Blaser Ballooning Team – für dich ist alles frei' }, 400);
      const plan = b.plan === 'full' ? 'full' : b.plan === 'pro' ? 'pro' : null, per = b.per === 'm' ? 'm' : 'y', cur = curOk(b.cur) || curOfUser(s.u);
      if (!plan) return J({ error: true, reason: 'Tarif fehlt' }, 400);
      if (!b.verzicht) return J({ error: true, reason: 'Bitte bestätige die sofortige Freischaltung ohne Rückerstattung' }, 400);
      if (s.u.sub && s.u.sub.st === 'ACTIVE') return J({ error: true, code: 'sub', reason: 'Du hast schon ein laufendes Abo. Zum Wechseln zuerst das Abo kündigen.' }, 409);
      const r = await subCreate(env, s.u, s.email, plan, per, cur, origin); return J({ id: r.id });
    }
    if (act === 'ok') {
      const id = subIdOk(b.subscriptionID); if (!id) return J({ error: true, reason: 'Abo-Nummer fehlt' }, 400);
      const rec = await DB(env).get('sub:' + id, { type: 'json' }).catch(() => null); if (!rec || rec.email !== s.email) return J({ error: true, reason: 'Abo gehört nicht zu diesem Konto' }, 403);
      const x = await subSync(env, id, true); if (!x) return J({ error: true, reason: 'Abo gehört nicht zu diesem Konto' }, 403);
      if (x.st !== 'ACTIVE') return J({ error: true, reason: 'Abo noch nicht aktiv (' + x.st + ') – bitte in einer Minute die Seite neu laden.' }, 402);
      return J({ ok: true, me: pub(env, x.u, s.email) });
    }
    if (act === 'cancel') { const u = await subCancel(env, s.u, s.email); return J({ ok: true, me: pub(env, u || await getUser(env, s.email), s.email) }) }
    return J({ error: true, reason: 'unbekannt' }, 400);
  } catch (e) { return J({ error: true, reason: String(e.message || e) }, 500) }
}
