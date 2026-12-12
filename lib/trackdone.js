/* Balloon Manager – Abschluss einer Live-Fahrt: Nachrechnen speichern (einmal je Fahrt, Version) und genau eine Zusammenfassungs-Mail an den Sender.
   Wird vom Server (POST action 'post' des sendenden Geräts) und von tools/trackpost.js (Nachholen im GitHub-Lauf) benutzt.
   deps: { getUser, sendMail, mailReady, payEmail, origin, tooMany? } – im Lauf mit eigenem Mailversand. Keine Adressen oder Positionen in Protokolle. */
import { pointsSince, akey, putAna } from './track.js';
import { trackStats, mwOf, buildMail, cleanPost, maxCross } from './trackpost.js';
export async function finishRide(env, kv, r, post, deps) {
  const now = Date.now(), A = (await kv.get(akey(r.id), { type: 'json' })) || {}; let stored = false;
  const P = post ? cleanPost(post) : null;
  if (P && !(A.post && A.post.ver >= P.ver)) { A.post = P; A.analysed = { at: now, ver: P.ver, by: P.by }; stored = true }
  let mail = null;
  if (A.post && !A.mailed && (A.mailTry || 0) < 3) mail = await mailOnce(env, kv, r, A, deps);
  if (stored || mail) await putAna(kv, r, A, now);
  return { stored, already: !!(post && !stored), mailed: !!A.mailed, mail };
}
async function mailOnce(env, kv, r, A, deps) {
  const u = await deps.getUser(env, r.owner).catch(() => null);
  if (!u || u.mails === false) { A.mailed = 'aus'; return 'aus' }
  if (!deps.mailReady(env)) return 'nicht eingerichtet';
  if (deps.tooMany && await deps.tooMany(env, 'tmail:' + r.owner, 10)) return 'gebremst';
  const pts = await pointsSince(kv, r, 0), stats = trackStats(pts, r), plan = (A.ana && A.ana.path && A.ana.path.length > 1 ? A.ana.path : r.plan) || [];
  /* Lernbasis vorher/nachher: alle Lerneinträge mit und ohne diese Fahrt */
  const recs = []; let cur, mine = null;
  do { const l = await kv.list({ prefix: 'nach:', cursor: cur }); for (const k of l.keys) { const x = await kv.get(k.name, { type: 'json' }); if (!x) continue; if (k.name === 'nach:' + r.owner + ':live' + r.id) mine = x; else recs.push(x) } cur = l.list_complete ? null : l.cursor } while (cur);
  const all = mine ? recs.concat([mine]) : recs, seg = mine && mine.tracks && mine.tracks[0] ? mine.tracks[0].seg.length : null;
  const total = { flights: all.filter(x => x.tracks && x.tracks.some(t => t.seg && t.seg.length)).length, seg: all.reduce((s, x) => s + (x.tracks || []).reduce((q, t) => q + (t.seg ? t.seg.length : 0), 0), 0) };
  const donate = 'https://www.paypal.com/donate/?business=' + encodeURIComponent(deps.payEmail(env)) + '&currency_code=CHF';
  const M = buildMail({ ride: r, stats, post: A.post, ana: A.ana, before: mwOf(recs), after: mwOf(all), total: mine ? total : null, seg, cross: maxCross(pts, plan), link: String(deps.origin || 'https://' + (env.SITE_HOST || 'dev.balloonmanager.com')).replace(/\/$/, '') + '/track#ride=' + r.id, donate, vorname: u.vorname || '' });
  let ok = false; try { ok = await deps.sendMail(env, r.owner, M.subject, M.text, M.html) } catch (e) { ok = false }
  if (ok) { A.mailed = Date.now(); return 'gesendet' } A.mailTry = (A.mailTry || 0) + 1; A.mailErr = 'Versand fehlgeschlagen'; return 'fehlgeschlagen';
}
