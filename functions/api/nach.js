import { J, DB, session, body, rnd, sendMail, logEv, tooMany } from '../../lib/auth.js';
import { load as prefLoad } from '../../lib/prefs.js';
import { langOf } from '../../lib/mailtext.js';
/* Nachgerechnete Fahrten (echte Spur gegen damalige Prognose) je Nutzer: nach:<email>:<id>.
   Gespeichert werden nur die Vergleichswerte je Abschnitt (Höhe, Zeit, echte und vorhergesagte Geschwindigkeit und Richtung) und die Zusammenfassung – nicht die Spur selbst.
   Aus allen gespeicherten Nachrechnungen lernt einmal pro Woche das Strasi-Modell (GitHub-Aktion «Lernen»). Der Nutzer bekommt sein Ergebnis per E-Mail.
   POST { name, model, gas, tot, bands, tracks:[{id,t0,t1,dist,seg:[[z,t,as,ms,ah,mh],…]}] } · GET → eigene Nachrechnungen (ohne Abschnitte)
   Löschen: POST ?id=<id> mit Kopf «x-bm-action: del» (ohne Körper, damit der Grössen- und Ratenschutz der Sendungen nicht greift) */
const f1 = v => isFinite(+v) ? Math.round(+v * 10) / 10 : null;
const MN = { icon_d2: 'ICON-D2', icon_eu: 'ICON-EU', ecmwf_ifs025: 'ECMWF', gfs_seamless: 'GFS', mb: 'meteoblue', strasi: 'Strasi' }, CMP = Object.keys(MN).concat(['icon_seamless']);
/* Modellvergleich je Modell { n, k, dd, ve, mae, src: 'archiv'|'om' } – nur bekannte Modelle, nur Zahlen */
const cmpOf = o => { if (!o || typeof o !== 'object') return null; const out = {}; for (const id of CMP) { const x = o[id]; if (!x || !(+x.n > 0) || !isFinite(+x.ve)) continue; out[id] = Object.assign(st(x), { src: x.src === 'om' ? 'om' : 'archiv' }) } return Object.keys(out).length ? out : null };
const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const st = o => o ? { n: +o.n || 0, k: isFinite(+o.k) ? Math.round(+o.k * 1000) / 1000 : null, dd: f1(o.dd), ve: f1(o.ve), mae: f1(o.mae) } : null;
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const out = []; let cur;
  do { const l = await DB(env).list({ prefix: 'nach:' + s.email + ':', cursor: cur }); for (const k of l.keys) { const r = await DB(env).get(k.name, { type: 'json' }); if (r) out.push({ id: r.id, at: r.at, name: r.name, model: r.model, tot: r.tot, bands: r.bands, tracks: r.tracks.map(t => ({ id: t.id, t0: t.t0, t1: t.t1, dist: t.dist, n: t.seg.length })) }) } cur = l.list_complete ? null : l.cursor } while (cur);
  return J({ list: out.sort((a, b) => b.at - a.at) });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  /* einzeln löschen (Meine Fahrten): nur der eigene Eintrag (Schlüssel mit der eigenen Adresse) */
  if ((request.headers.get('x-bm-action') || '') === 'del') { const id = String(new URL(request.url).searchParams.get('id') || '').replace(/[^\w]/g, '').slice(0, 20); if (!id || !(await DB(env).get('nach:' + s.email + ':' + id))) return J({ error: true, reason: 'Nicht gefunden' }, 404);
    await DB(env).delete('nach:' + s.email + ':' + id); return J({ ok: true, deleted: true }) }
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
  /* Modellvergleich aus dem Wetterarchiv (alle Modelle inkl. meteoblue und Strasi): als anonymer Lerneintrag ohne Konto, Spur oder Ort (lrn:<Tag>:<Zufall>, 2 Jahre).
     Gleiche Spur nochmals → gleicher Schlüssel (aus der Signatur), zählt nicht doppelt. */
  const mods = cmpOf(b.mods);
  if (mods) { const day = new Date(tracks[0].t0).toISOString().slice(0, 10), lk = 'lrn:' + day + ':' + (await hash(s.email + '|' + sig)).slice(0, 16);
    await DB(env).put(lk, JSON.stringify({ at: Date.now(), src: 'upload', gas: !!b.gas, mods }), { expirationTtl: 730 * 86400 }) }
  /* Höhenbänder in der Einheit des Nutzers (SET.units.alt): ft aus den Meter-Grenzen, auf 100 ft */
  let ft = false; try { const P = await prefLoad(DB(env), s.email); ft = !!(P.f && P.f['set.units'] && P.f['set.units'].v && P.f['set.units'].v.alt === 'ft') } catch (e) {}
  const hb = (a, b) => ft ? Math.round(a / 0.3048 / 100) * 100 + '–' + Math.round(b / 0.3048 / 100) * 100 + ' ft' : a + '–' + b + ' m';
  /* Mail in der Sprache des Nutzers (lib/mailtext.js): de, en, fr */
  let ul = 'de'; try { ul = langOf(s.u, await prefLoad(DB(env), s.email)) } catch (e) {}
  const NT = { de: { hi: 'Hallo ', saved: (n, f, a) => 'deine Nachrechnung «' + n + '» ist gespeichert (' + f + (f === 1 ? ' Fahrt, ' : ' Fahrten, ') + a + ' Abschnitte).', head: 'Echter Wind gegenüber der damaligen Prognose:', sp: '· Geschwindigkeit: ', asf: 'wie vorhergesagt', str: 'stärker', weak: 'schwächer', than: ' als vorhergesagt', di: '· Richtung: ', mdev: ' (mittlere Abweichung ', mve: '· Mittlerer Windfehler: ', byAlt: 'Nach Höhe:', segs: ' Abschnitte)', noT: 'keine Drehung', r: 'nach rechts', le: 'nach links',
      all: 'Alle Modelle im Vergleich (mittlerer Windfehler, kleiner ist besser):', wind: ', Wind ', dir: ', Richtung ', om: ' (Open-Meteo-Rückblick)', foot: 'Diese Werte fliessen einmal pro Woche in das Strasi-Modell ein. Gespeichert sind nur die Vergleichswerte, nicht deine Spur.', subj: n => 'Balloon Manager – deine Nachrechnung «' + n + '»' },
    en: { hi: 'Hello ', saved: (n, f, a) => 'your recalculation «' + n + '» has been saved (' + f + (f === 1 ? ' flight, ' : ' flights, ') + a + ' segments).', head: 'Actual wind compared with the forecast at the time:', sp: '· Speed: ', asf: 'as forecast', str: 'stronger', weak: 'weaker', than: ' than forecast', di: '· Direction: ', mdev: ' (mean deviation ', mve: '· Mean wind error: ', byAlt: 'By altitude:', segs: ' segments)', noT: 'no turn', r: 'to the right', le: 'to the left',
      all: 'All models compared (mean wind error, smaller is better):', wind: ', wind ', dir: ', direction ', om: ' (Open-Meteo hindcast)', foot: 'These values feed into the Strasi model once a week. Only the comparison values are stored, not your track.', subj: n => 'Balloon Manager – your recalculation «' + n + '»' },
    fr: { hi: 'Bonjour ', saved: (n, f, a) => 'ton recalcul «' + n + '» est enregistré (' + f + (f === 1 ? ' vol, ' : ' vols, ') + a + ' segments).', head: 'Vent réel par rapport à la prévision de l’époque :', sp: '· Vitesse : ', asf: 'comme prévu', str: 'plus fort', weak: 'plus faible', than: ' que prévu', di: '· Direction : ', mdev: ' (écart moyen ', mve: '· Erreur de vent moyenne : ', byAlt: 'Par altitude :', segs: ' segments)', noT: 'aucune rotation', r: 'vers la droite', le: 'vers la gauche',
      all: 'Tous les modèles comparés (erreur de vent moyenne, plus petit = mieux) :', wind: ', vent ', dir: ', direction ', om: ' (rétrospective Open-Meteo)', foot: 'Ces valeurs alimentent le modèle Strasi une fois par semaine. Seules les valeurs de comparaison sont enregistrées, pas ta trace.', subj: n => 'Balloon Manager – ton recalcul «' + n + '»' } }[ul];
  const T = rec.tot || {}, pct = T.k != null ? Math.round((T.k - 1) * 100) : null, dir = d => d == null ? '–' : Math.abs(d) < 0.5 ? NT.noT : Math.abs(d) + '° ' + (d > 0 ? NT.r : NT.le);
  const lines = [NT.hi + (s.u.vorname || ''), '', NT.saved(rec.name, tracks.length, tracks.reduce((a, t) => a + t.seg.length, 0)), '',
    NT.head, NT.sp + (pct == null ? '–' : pct === 0 ? NT.asf : Math.abs(pct) + ' % ' + (pct > 0 ? NT.str : NT.weak) + NT.than), NT.di + dir(T.dd) + NT.mdev + (T.mae == null ? '–' : T.mae + '°') + ')', NT.mve + (T.ve == null ? '–' : T.ve + ' km/h'), '',
    NT.byAlt].concat(rec.bands.filter(x => x.n).map(x => '· ' + hb(x.b[0], x.b[1]) + ': ' + (x.k == null ? '–' : (x.k >= 1 ? '+' : '') + Math.round((x.k - 1) * 100) + ' %') + ', ' + dir(x.dd) + ' (' + x.n + NT.segs),
    mods ? ['', NT.all].concat(Object.entries(mods).filter(e => e[1].n && e[0] !== 'icon_seamless').sort((a, c) => a[1].ve - c[1].ve).map(e => '· ' + (MN[e[0]] || e[0]) + ': ' + e[1].ve + ' km/h' + NT.wind + (e[1].k == null ? '–' : (e[1].k >= 1 ? '+' : '') + Math.round((e[1].k - 1) * 100) + ' %') + NT.dir + dir(e[1].dd) + (e[1].src === 'om' ? NT.om : ''))) : [],
    ['', NT.foot, '', new URL(request.url).origin + '/#fahrten&nach', '', 'Balloon Manager']);
  const mail = await sendMail(env, s.email, NT.subj(rec.name), lines.join('\n'));
  return J({ ok: true, id: rec.id, mail, replaced: !!id });
}
