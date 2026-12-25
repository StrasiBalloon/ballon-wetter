/* Balloon Manager – Abschluss einer Live-Fahrt: Nachrechnen speichern (einmal je Fahrt, Version) und genau eine Zusammenfassungs-Mail an den Sender.
   Wird vom Server (POST action 'post' des sendenden Geräts) und von tools/trackpost.js (Nachholen im GitHub-Lauf) benutzt.
   deps: { getUser, sendMail, mailReady, payEmail, origin, tooMany? } – im Lauf mit eigenem Mailversand. Keine Adressen oder Positionen in Protokolle. */
import { pointsSince, akey, putAna } from './track.js';
import { trackStats, mwOf, buildMail, cleanPost, maxCross } from './trackpost.js';
import { langOf } from './mailtext.js';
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
  /* höchstens MAXREC Lerneinträge lesen (Grenze ~1000 KV-Zugriffe je Aufruf, S-10); sind es mehr, entfällt der Vorher/Nachher-Vergleich in der Mail */
  const recs = [], MAXREC = 500; let cur, mine = (await kv.get('nach:' + r.owner + ':live' + r.id, { type: 'json' }).catch(() => null)), many = false;
  do { const l = await kv.list({ prefix: 'nach:', cursor: cur }); for (const k of l.keys) { if (k.name === 'nach:' + r.owner + ':live' + r.id) continue; if (recs.length >= MAXREC) { many = true; break } const x = await kv.get(k.name, { type: 'json' }); if (x) recs.push(x) } cur = !many && !l.list_complete ? l.cursor : null } while (cur);
  if (many) recs.length = 0;
  const all = mine ? recs.concat([mine]) : recs, seg = mine && mine.tracks && mine.tracks[0] ? mine.tracks[0].seg.length : null;
  const total = { flights: all.filter(x => x.tracks && x.tracks.some(t => t.seg && t.seg.length)).length, seg: all.reduce((s, x) => s + (x.tracks || []).reduce((q, t) => q + (t.seg ? t.seg.length : 0), 0), 0) };
  const donate = 'https://www.paypal.com/donate/?business=' + encodeURIComponent(deps.payEmail(env)) + '&currency_code=CHF';
  const M = buildMail({ ride: r, stats, post: A.post, ana: A.ana, before: many ? null : mwOf(recs), after: many ? null : mwOf(all), total: mine && !many ? total : null, seg, cross: maxCross(pts, plan), link: String(deps.origin || 'https://' + (env.SITE_HOST || 'dev.balloonmanager.com')).replace(/\/$/, '') + '/track#ride=' + r.id, donate, vorname: u.vorname || '', lang: langOf(u, await kv.get('pref:' + r.owner, { type: 'json' }).catch(() => null)) });
  let ok = false; try { ok = await deps.sendMail(env, r.owner, M.subject, M.text, M.html) } catch (e) { ok = false }
  if (ok) { A.mailed = Date.now(); return 'gesendet' } A.mailTry = (A.mailTry || 0) + 1; A.mailErr = 'Versand fehlgeschlagen'; return 'fehlgeschlagen';
}
