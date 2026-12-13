import { pidxPut } from '../../../lib/track.js';
import { sha, J, DB, norm, getUser, putUser, hashPw, body, planOf, PLANS, pwOk, grant, wipeUser, isAdmin, trackOf, trackUsers, logEv, DAYS_OF, adminOnly, whoOf, credit } from '../../../lib/auth.js';
/* Nur Admin (prüft jede Funktion selbst, zusätzlich der Türsteher). Hinweis Skalierung: die Kontenliste lädt bewusst alle Konten (nur Admin, selten) – bei vielen Tausend Konten wird sie langsam.
    Konten mit Tarif, offene Bestellungen (Zahlung an die PayPal-Adresse), offene Passwort-Anfragen;
   Tarif von Hand setzen (auch: Bestellung nach Zahlungseingang freischalten), Passwort setzen */
export async function onRequestGet(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { env, request } = ctx;
  /* Adresse nur im Detail eines Kontos (nicht in der Liste) */
  const one = request ? new URL(request.url).searchParams.get('u') : null; if (one) { const u = await getUser(env, norm(one)); return J(u ? { strasse: u.strasse || '', plz: u.plz || '', ort: u.ort || '', land: u.land || '' } : { error: true, reason: 'Konto nicht gefunden' }, u ? 200 : 404) }
  const users = [], resets = [], orders = []; let cur;
  do { const l = await DB(env).list({ prefix: 'u:', cursor: cur }); for (const k of l.keys) { const u = await DB(env).get(k.name, { type: 'json' }); if (u) users.push({ email: u.email, vorname: u.vorname, name: u.name, uname: u.unameDisp || u.uname || '', show: u.uname && u.show !== 'name' ? 'user' : 'name', ort: u.ort || '', land: u.land || '', created: u.created, plan: planOf(env, u, u.email), verify: u.ver === false, team: !!u.team, teamWait: !!u.teamWait && !u.team, trial: !u.team && !!u.trial && u.until > Date.now(), until: u.until || 0, pays: (u.pays || []).filter(p => p.amt).length, paid: (u.pays || []).filter(p => +p.amt > 0).reduce((o, p) => { const c = p.cur || 'CHF'; o[c] = Math.round(((o[c] || 0) + +p.amt) * 100) / 100; return o }, {}), track: trackOf(env, u.email, u), trackSet: u.track === true || u.track === false ? u.track : null, trackList: trackUsers(env).includes(u.email) }) } cur = l.list_complete ? null : l.cursor } while (cur);
  for (const pre of ['rstq:', 'ord:']) { const l = await DB(env).list({ prefix: pre }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r) (pre === 'ord:' ? orders : resets).push(r) } }
  users.sort((a, b) => b.created - a.created); orders.sort((a, b) => b.t - a.t); return J({ users, resets, orders: orders.filter(o => o.via === 'link' || o.via === 'twint') });
}
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const b = await body(request);
  if (b.order) { /* offene Bestellung freischalten oder verwerfen */
    const tok = String(b.order).replace(/[^a-f0-9]/g, ''), ord = await DB(env).get('ord:' + tok, { type: 'json' }); if (!ord) return J({ error: true, reason: 'Bestellung nicht gefunden' }, 404);
    if (!b.drop) { const u = await getUser(env, ord.email); if (!u) return J({ error: true, reason: 'Nutzer nicht gefunden' }, 404); await credit(env, ord.email, ord.plan, DAYS_OF[ord.per] || 365, { per: ord.per, id: 'manuell-' + tok, amt: ord.amt, cur: ord.cur, intro: !!ord.intro }) }
    await DB(env).delete('ord:' + tok); return J({ ok: true });
  }
  const u = await getUser(env, norm(b.email)); if (!u) return J({ error: true, reason: 'Nutzer nicht gefunden' }, 404);
  if (b.plan) {
    if (!PLANS[b.plan]) return J({ error: true, reason: 'Tarif unbekannt' }, 400);
    if (b.plan === 'std') { u.plan = 'std'; u.until = 0; u.trial = false } else grant(u, b.plan, Math.min(3660, Math.max(1, +b.days || 365)), { id: 'manuell' });
  }
  /* Konto ganz löschen (Testkonten aufräumen, Wunsch eines Nutzers) – nie das Admin-Konto */
  if (b.purge) { if (isAdmin(env, u.email)) return J({ error: true, reason: 'Das Admin-Konto kann nicht gelöscht werden' }, 400); await wipeUser(env, u.email); return J({ ok: true, purged: true }) }
  if (b.verify) { u.ver = true }
  if (b.team != null) { u.team = !!b.team; u.teamBy = 'manual'; u.teamWait = false }
  /* Fahrt verfolgen (Live-Tracking) ein-/ausschalten – nur dieser Haken gibt Zugang */
  if (b.track != null) { u.track = !!b.track; await pidxPut(DB(env), sha, u, trackOf(env, u.email, u)); await logEv(env, u.email, 'Fahrt verfolgen ' + (u.track ? 'freigegeben' : 'gesperrt'), 'durch Admin ' + String(await whoOf(ctx)).slice(0, 80)) }
  if (b.passwort != null) { if (!pwOk(b.passwort)) return J({ error: true, reason: 'Passwort mindestens 8 Zeichen' }, 400); u.pw = await hashPw(b.passwort); u.pv = (u.pv || 0) + 1 }
  await putUser(env, u); return J({ ok: true });
}
