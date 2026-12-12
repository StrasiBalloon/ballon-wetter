import { J, DB, session, body, rnd, sendMail, logEv, tooMany } from '../../lib/auth.js';
/* Nachgerechnete Fahrten (echte Spur gegen damalige Prognose) je Nutzer: nach:<email>:<id>.
   Gespeichert werden nur die Vergleichswerte je Abschnitt (Höhe, Zeit, echte und vorhergesagte Geschwindigkeit und Richtung) und die Zusammenfassung – nicht die Spur selbst.
   Aus allen gespeicherten Nachrechnungen lernt einmal pro Woche das Strasi-Modell (GitHub-Aktion «Lernen»). Der Nutzer bekommt sein Ergebnis per E-Mail.
   POST { name, model, gas, tot, bands, tracks:[{id,t0,t1,dist,seg:[[z,t,as,ms,ah,mh],…]}] } · GET → eigene Nachrechnungen (ohne Abschnitte) */
const f1 = v => isFinite(+v) ? Math.round(+v * 10) / 10 : null;
const st = o => o ? { n: +o.n || 0, k: isFinite(+o.k) ? Math.round(+o.k * 1000) / 1000 : null, dd: f1(o.dd), ve: f1(o.ve), mae: f1(o.mae) } : null;
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const out = []; let cur;
  do { const l = await DB(env).list({ prefix: 'nach:' + s.email + ':', cursor: cur }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r) out.push({ id: r.id, at: r.at, name: r.name, model: r.model, tot: r.tot, bands: r.bands, tracks: r.tracks.map(t => ({ id: t.id, t0: t.t0, t1: t.t1, dist: t.dist, n: t.seg.length })) }) } cur = l.list_complete ? null : l.cursor } while (cur);
  return J({ list: out.sort((a, b) => b.at - a.at) });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  /* Missbrauchsschutz: höchstens 512 KB je Sendung, 10 Sendungen in 15 min, 30 je Tag; gleiche Spur ersetzt den alten Eintrag (siehe unten) */
  if (+(request.headers.get('content-length') || 0) > 512 * 1024) return J({ error: true, code: 'big', reason: 'Zu viele Daten auf einmal – bitte weniger Spuren je Nachrechnung.' }, 413);
  if (await tooMany(env, 'nach:' + s.email, 10)) return J({ error: true, code: 'limit', reason: 'Zu viele Nachrechnungen in kurzer Zeit – bitte 15 Minuten warten.' }, 429);
  { const dk = 'nachday:' + s.email + ':' + new Date().toISOString().slice(0, 10), dn = +(await DB(env).get(dk).catch(() => 0) || 0); if (dn >= 30) return J({ error: true, code: 'limit', reason: 'Heute sind schon 30 Nachrechnungen gespeichert – morgen geht es weiter.' }, 429); await DB(env).put(dk, String(dn + 1), { expirationTtl: 2 * 86400 }) }
  const b = await body(request), tracks = (Array.isArray(b.tracks) ? b.tracks : []).slice(0, 12).map(t => ({ id: String(t.id || '').slice(0, 80), t0: +t.t0 || 0, t1: +t.t1 || 0, dist: f1(t.dist),
    seg: (Array.isArray(t.seg) ? t.seg : []).slice(0, 400).map(x => [Math.round(+x[0]), Math.round(+x[1] / 60000), f1(x[2]), f1(x[3]), Math.round(+x[4]), Math.round(+x[5])]).filter(x => x.every(v => v != null && isFinite(v))) })).filter(t => t.seg.length && t.t0 > 0);
  if (!tracks.length) return J({ error: true, reason: 'Keine auswertbaren Abschnitte' }, 400);
  /* gleiche Spur nochmals nachgerechnet → alter Eintrag wird ersetzt (zählt beim Lernen nicht doppelt) */
  const sig = String(b.model || '') + '|' + tracks.map(t => t.t0 + '-' + t.t1).join(','); let id = null, cur;
  do { const l = await DB(env).list({ prefix: 'nach:' + s.email + ':', cursor: cur }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r && r.sig === sig) id = r.id } cur = l.list_complete ? null : l.cursor } while (cur && !id);
  const rec = { id: id || rnd(8), email: s.email, at: Date.now(), sig, name: String(b.name || 'Eigene Spuren').slice(0, 120), model: String(b.model || '').slice(0, 40), gas: !!b.gas, tot: st(b.tot), bands: (Array.isArray(b.bands) ? b.bands : []).slice(0, 8).map(x => Object.assign({ b: [+x.b[0] || 0, +x.b[1] || 0] }, st(x))), tracks };
  if (JSON.stringify(rec).length > 400000) return J({ error: true, reason: 'Nachrechnung zu gross zum Speichern' }, 413);
  await DB(env).put('nach:' + s.email + ':' + rec.id, JSON.stringify(rec)); await logEv(env, s.email, 'Nachrechnung gespeichert', rec.name + ' · ' + tracks.length + ' Fahrt(en)');
  const T = rec.tot || {}, pct = T.k != null ? Math.round((T.k - 1) * 100) : null, dir = d => d == null ? '–' : Math.abs(d) < 0.5 ? 'keine Drehung' : Math.abs(d) + '° ' + (d > 0 ? 'nach rechts' : 'nach links');
  const lines = ['Hallo ' + (s.u.vorname || ''), '', 'deine Nachrechnung «' + rec.name + '» ist gespeichert (' + tracks.length + (tracks.length === 1 ? ' Fahrt, ' : ' Fahrten, ') + tracks.reduce((a, t) => a + t.seg.length, 0) + ' Abschnitte).', '',
    'Echter Wind gegenüber der damaligen Prognose:', '· Geschwindigkeit: ' + (pct == null ? '–' : pct === 0 ? 'wie vorhergesagt' : Math.abs(pct) + ' % ' + (pct > 0 ? 'stärker' : 'schwächer') + ' als vorhergesagt'), '· Richtung: ' + dir(T.dd) + ' (mittlere Abweichung ' + (T.mae == null ? '–' : T.mae + '°') + ')', '· Mittlerer Windfehler: ' + (T.ve == null ? '–' : T.ve + ' km/h'), '',
    'Nach Höhe:'].concat(rec.bands.filter(x => x.n).map(x => '· ' + x.b[0] + '–' + x.b[1] + ' m: ' + (x.k == null ? '–' : (x.k >= 1 ? '+' : '') + Math.round((x.k - 1) * 100) + ' %') + ', ' + dir(x.dd) + ' (' + x.n + ' Abschnitte)'),
    ['', 'Diese Werte fliessen einmal pro Woche in das Strasi-Modell ein. Gespeichert sind nur die Vergleichswerte, nicht deine Spur.', '', new URL(request.url).origin + '/fahrten.html', '', 'Balloon Manager']);
  const mail = await sendMail(env, s.email, 'Balloon Manager – deine Nachrechnung «' + rec.name + '»', lines.join('\n'));
  return J({ ok: true, id: rec.id, mail, replaced: !!id });
}
