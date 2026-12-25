/* Balloon Manager – Live-Fahrt nach dem Ende: Nachrechnen (echte Spur gegen die Modelle), Eckdaten und die Zusammenfassungs-Mail an den Sender.
   Nachgerechnet wird primär im sendenden Browser (live.js, hat die Modelle geladen); fällt das Handy aus, holt tools/trackpost.js es im
   regelmässigen GitHub-Lauf nach (Modellwind aus Open-Meteo, Windmessung aus der Spur mit cockpit.js). Beides liefert dasselbe Format «post»:
   { ver, at, by: 'gerät'|'lauf', n, mods: { id: { n, k, dd, mae, ve, hit } }, best, bands: [...], land: { id: km } }.
   Idempotent: je Fahrt einmal (Marker in trka:<id>: post.ver, mailed). */
export const FM = ['icon_seamless', 'ecmwf_ifs025', 'gfs_seamless'];
export const MN = { icon_seamless: 'ICON', ecmwf_ifs025: 'ECMWF', gfs_seamless: 'GFS', strasi: 'Strasi' };
const R = Math.PI / 180, med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
const km = (a, b) => Math.hypot((b.lo - a.lo) * Math.cos((a.la + b.la) / 2 * R) * 111.32, (b.la - a.la) * 111.32);
const r1 = v => v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
const angN = d => ((d % 360) + 540) % 360 - 180, hdg = (u, v) => (Math.atan2(u, v) / R + 360) % 360;
/* Kennzahlen je Modell; «Treffer» = Messung innerhalb 15° und 5 km/h (wie die grüne Ampel im Cockpit) */
export function mstat(rows) {
  const s = rows.filter(r => r.ms >= 1.5 && r.as >= 1.5); let ew = 0, e = 0, hw = 0;
  for (const r of rows) { ew += r.w; e += r.w * r.ve; const a = Math.min(r.as, r.ms) >= 1.5 ? Math.abs(r.dd) : 0; if (a < 15 && Math.abs(r.dk) < 5) hw += r.w }
  return { n: rows.length, k: s.length ? Math.round(med(s.map(r => r.as / r.ms)) * 1000) / 1000 : null, dd: s.length ? r1(med(s.map(r => r.dd))) : null, mae: s.length ? r1(med(s.map(r => Math.abs(r.dd)))) : null, ve: ew ? r1(e / ew) : null, hit: ew ? Math.round(hw / ew * 100) / 100 : null };
}
/* Spur (kompakte Punkte) gegen Modelle: windSamples aus cockpit.js (BWC), Messungen mit Güte < 0.3 fallen weg (Steigen/Sinken > 2.5 m/s, GPS, Sprünge) */
export function compare(pts, fns, C, ref) {
  const fx = pts.filter(p => p.a != null).map(p => ({ lat: p.la, lon: p.lo, t: p.t, alt: p.a, acc: p.acc })); if (fx.length < 10) return null;
  const S = C.windSamples(fx).filter(s => s.z != null && s.w >= 0.3), per = {}, seg = [];
  const at = t => { let b = fx[0]; for (const p of fx) { if (p.t > t) break; b = p } return b };
  for (const s of S) { const p = at(s.t), as = Math.hypot(s.u, s.v), ah = hdg(s.u, s.v);
    for (const id of Object.keys(fns)) { let w = null; try { w = fns[id](s.z, s.t, p.lat, p.lon) } catch (e) {} if (!w || !isFinite(w[0]) || !isFinite(w[1])) continue;
      const ms = Math.hypot(w[0], w[1]), mh = hdg(w[0], w[1]); (per[id] = per[id] || []).push({ z: s.z, as, ms, dd: angN(ah - mh), dk: (as - ms) * 3.6, ve: Math.hypot(s.u - w[0], s.v - w[1]) * 3.6, w: s.w });
      if (id === ref) seg.push([Math.round(s.z), s.t, Math.round(as * 36) / 10, Math.round(ms * 36) / 10, Math.round(ah), Math.round(mh)]) } }
  const mods = {}; for (const id of Object.keys(per)) mods[id] = mstat(per[id]);
  const B = [[0, 500], [500, 1000], [1000, 2000], [2000, 3000], [3000, 9000]], rr = per[ref] || [];
  return { n: S.length, mods, seg, best: bestOf(mods), bands: B.map(b => Object.assign({ b }, mstat(rr.filter(r => r.z >= b[0] && r.z < b[1])))).filter(x => x.n), ref };
}
export const bestOf = mods => { let b = null; for (const id of Object.keys(mods || {})) { const m = mods[id]; if (m && m.n >= 5 && m.ve != null && (!b || m.ve < mods[b].ve)) b = id } return b };
/* Eckdaten aus allen Punkten */
export function trackStats(pts, r) {
  if (!pts.length) return null; const a = pts.filter(p => p.a != null), t0 = pts[0].t, t1 = r && r.landed ? r.landed.t : pts[pts.length - 1].t; let d = 0, vmax = 0;
  for (let i = 1; i < pts.length; i++) { const x = km(pts[i - 1], pts[i]); d += x; const dt = (pts[i].t - pts[i - 1].t) / 36e5; if (dt > 0 && x / dt < 400 && dt < 0.05) vmax = Math.max(vmax, pts[i].v != null ? pts[i].v : x / dt) }
  let up = null, dn = null; const vs = pts.filter(p => p.vs != null).map(p => p.vs); if (vs.length) { up = Math.max(...vs); dn = Math.min(...vs) }
  else for (let i = 5; i < a.length; i++) { const dt = (a[i].t - a[i - 5].t) / 1000; if (dt >= 8 && dt < 120) { const v = (a[i].a - a[i - 5].a) / dt; up = up == null ? v : Math.max(up, v); dn = dn == null ? v : Math.min(dn, v) } }
  return { t0, t1, dur: Math.round((t1 - t0) / 60000), dist: r1(d), maxA: a.length ? Math.round(Math.max(...a.map(p => p.a))) : null, meanA: a.length ? Math.round(a.reduce((s, p) => s + p.a, 0) / a.length) : null,
    vMean: t1 > t0 ? r1(d / ((t1 - t0) / 36e5)) : null, vMax: vmax ? r1(vmax) : null, up: r1(up), dn: r1(dn), p0: { la: pts[0].la, lo: pts[0].lo }, p1: r && r.landed ? { la: r.landed.la, lo: r.landed.lo } : { la: pts[pts.length - 1].la, lo: pts[pts.length - 1].lo } };
}
/* Landeort je Modell (Steuerplan nachgefahren, aus der Analyse) gegen die echte Landung */
export function landDev(ana, p1) { const out = {}; if (!ana || !ana.models || !p1) return out; for (const id of Object.keys(ana.models)) { const e = ana.models[id].e; if (e && !e.out) out[id] = r1(km({ la: e.lat, lo: e.lon }, p1)) } return out }
/* Modellgewichte wie tools/learn.js (modelWeights): Vektorfehler gepoolt, 1/(ve+2)², auf Mittel 1, n/(n+150), 0.5…2; angewandt ab 2 Fahrten und 90 Abschnitten */
export function mwOf(recs) {
  const acc = {}; for (const r of recs) { const m = r && r.mods; if (!m) continue; for (const id of FM) { const x = m[id]; if (!x || !(x.n > 0) || x.ve == null || !isFinite(x.ve)) continue; const a = acc[id] = acc[id] || { n: 0, s: 0, f: 0 }; a.n += x.n; a.s += x.n * x.ve; a.f++ } }
  const ids = FM.filter(id => acc[id]), raw = {}; for (const id of ids) raw[id] = 1 / Math.pow(acc[id].s / acc[id].n + 2, 2);
  const mean = ids.length ? ids.reduce((s, id) => s + raw[id], 0) / ids.length : 1, f = {}; for (const id of ids) { const w = acc[id].n / (acc[id].n + 150); f[id] = Math.round(Math.min(2, Math.max(0.5, 1 + (raw[id] / mean - 1) * w)) * 1000) / 1000 }
  const n = ids.reduce((s, id) => s + acc[id].n, 0), fl = Math.max(0, ...ids.map(id => acc[id].f));
  const sh = {}, tot = ids.reduce((s, id) => s + f[id], 0); for (const id of ids) sh[id] = tot ? f[id] / tot : null;
  return { use: ids.length >= 2 && fl >= 2 && n >= 90, n, flights: fl, f, share: sh, ve: Object.fromEntries(ids.map(id => [id, r1(acc[id].s / acc[id].n)])) };
}

/* ---------- Zusammenfassungs-Mail an den Sender ---------- */
const p2 = n => String(n).padStart(2, '0');
const dt = (t, tz) => { try { return new Date(t).toLocaleString('de-CH', { timeZone: tz || 'Europe/Zurich', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) } catch (e) { return new Date(t).toISOString().slice(0, 16).replace('T', ' ') } };
const day = (t, tz) => { try { return new Date(t).toLocaleDateString('de-CH', { timeZone: tz || 'Europe/Zurich', day: '2-digit', month: '2-digit', year: 'numeric' }) } catch (e) { return new Date(t).toISOString().slice(0, 10) } };
const hm = m => Math.floor(m / 60) + ':' + p2(m % 60) + ' h';
const nf = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toFixed(d || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
const pc = x => x == null ? '–' : Math.round(x * 100) + ' %';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const area = p => p ? p.la.toFixed(3) + '° N, ' + p.lo.toFixed(3) + '° E' : '–';
/* Texte der Fahrt-Zusammenfassung in der Sprache des Piloten (25.12.2026): de, en, fr. o.lang fehlt → Deutsch. */
const TX = {
  de: { loc: 'de-CH', subj: d => 'Deine Fahrt vom ' + d + ' – Zusammenfassung', hi: 'Hallo ', intro: (g, t) => 'danke, dass du mit Balloon Manager live gefahren bist. Hier ist die Zusammenfassung deiner ' + (g ? 'Gasballonfahrt' : 'Heissluftballonfahrt') + ' «' + t + '».',
    key: 'Eckdaten', start: 'Start: ', at: ' bei ', land: 'Landung: ', dur: 'Fahrzeit: ', dist: ' · Strecke: ', alt: (a, b) => 'Höhe: max. ' + a + ' m, im Mittel ' + b + ' m ü. M.', gs: 'Fahrt über Grund: im Mittel ', max: ', max. ', vs: 'Steigen/Sinken: ', nocalc: 'nicht berechenbar',
    ball: (rb, n, kg) => 'Ballast: Restballast ' + rb + ', ' + n + ' Abwürfe' + (kg ? ' (' + kg + ' kg)' : ''), plan: 'Planung: ', pSaved: 'gespeicherte Fahrt', pPlan: 'Plan aus dem Fahrtdetail', pNew: 'neu gerechnet ab dem Start', cross: 'Grösste Abweichung von der geplanten Bahn: ',
    landM: (m, d) => 'Landeort ' + m + ' mit deinem Steuerplan: ' + d + ' km neben der echten Landung', landNo: 'Landeort gegen Prognose: nicht berechenbar (keine Modellbahnen vorhanden)', sollist: 'Soll gegen Ist',
    windNo: 'Wind gegen Modell: nicht berechenbar (zu wenige ruhige Messungen oder keine Modelldaten).', mod: (m, ve, dd, k, hit, n) => m + ': mittlerer Windfehler ' + ve + ' km/h, Richtung ' + dd + ', Stärke ' + k + ', Treffer ' + hit + ' (' + n + ' Messungen)', best: m => 'Am besten lag: ' + m + '.',
    band: (a, b, ve, dd, n) => 'Höhenband ' + a + '–' + b + ' m: Windfehler ' + ve + ' km/h, Richtung ' + dd + ' (' + n + ')', windH: 'Wind gemessen gegen Modell', meas: (n, seg) => 'Verwertbare ruhige Messungen dieser Fahrt: ' + n + (seg != null ? ', davon ' + seg + ' Abschnitte im Lerneintrag' : '') + '.',
    tot: (f, s, t) => 'Deine Fahrt ist Fahrt ' + f + ' in der Lernbasis; sie bringt ' + s + ' von insgesamt ' + t + ' Abschnitten.', wts: c => 'Gewichte der Modelle im Strasi-Mischfeld durch diese Fahrt: ' + c + '.',
    ve: (a, b) => 'Mittlerer Windfehler auf genau dieser Fahrt, geschätzt aus den Fehlern je Modell: vorher ' + a + ' km/h, mit den neuen Gewichten ' + b + ' km/h.', veNo: 'Vorher/Nachher-Vergleich des Windfehlers: nicht berechenbar.',
    notYet: (fl, sg) => 'Das Strasi-Modell nutzt diese Gewichte noch nicht: es braucht noch ' + (fl ? fl + (fl === 1 ? ' Fahrt' : ' Fahrten') : '') + (fl && sg ? ' und ' : '') + (sg ? sg + ' Abschnitte' : '') + ' (Mindestmenge, damit es nicht aus Zufällen lernt).',
    next: 'Die Gewichte werden beim nächsten wöchentlichen Lauf im Strasi-Modell angewandt.', wNo: 'Gewichtsverschiebung: nicht berechenbar (keine Modellvergleiche aus dieser Fahrt).', learnH: 'So hat deine Fahrt das Strasi-Modell verbessert',
    viewH: 'Fahrt ansehen', view: ' (nach der Anmeldung, nur lesend)', thxH: 'Danke', thx: 'Herzlichen Dank fürs Mitfahren und dass du mit deiner Spur das Strasi-Modell für alle besser machst.', donH: 'Unterstützen',
    don: 'Balloon Manager kannst du jederzeit freiwillig per PayPal unterstützen – eine freiwillige Spende, ohne Gegenleistung und ohne Abo:', only: 'Diese Mail geht nur an dich als Pilot dieser Fahrt.' },
  en: { loc: 'en-GB', subj: d => 'Your flight on ' + d + ' – summary', hi: 'Hello ', intro: (g, t) => 'thank you for flying live with Balloon Manager. Here is the summary of your ' + (g ? 'gas balloon flight' : 'hot-air balloon flight') + ' «' + t + '».',
    key: 'Key data', start: 'Launch: ', at: ' at ', land: 'Landing: ', dur: 'Flight time: ', dist: ' · Distance: ', alt: (a, b) => 'Altitude: max. ' + a + ' m, mean ' + b + ' m AMSL', gs: 'Ground speed: mean ', max: ', max. ', vs: 'Climb/descent: ', nocalc: 'cannot be calculated',
    ball: (rb, n, kg) => 'Ballast: remaining ballast ' + rb + ', ' + n + ' drops' + (kg ? ' (' + kg + ' kg)' : ''), plan: 'Planning: ', pSaved: 'saved flight', pPlan: 'plan from the flight details', pNew: 'recalculated from launch', cross: 'Largest deviation from the planned path: ',
    landM: (m, d) => 'Landing site ' + m + ' with your steering plan: ' + d + ' km from the real landing', landNo: 'Landing site versus forecast: cannot be calculated (no model paths available)', sollist: 'Plan versus actual',
    windNo: 'Wind versus model: cannot be calculated (too few calm measurements or no model data).', mod: (m, ve, dd, k, hit, n) => m + ': mean wind error ' + ve + ' km/h, direction ' + dd + ', strength ' + k + ', hits ' + hit + ' (' + n + ' measurements)', best: m => 'Best match: ' + m + '.',
    band: (a, b, ve, dd, n) => 'Altitude band ' + a + '–' + b + ' m: wind error ' + ve + ' km/h, direction ' + dd + ' (' + n + ')', windH: 'Measured wind versus model', meas: (n, seg) => 'Usable calm measurements of this flight: ' + n + (seg != null ? ', of which ' + seg + ' segments in the learning record' : '') + '.',
    tot: (f, s, t) => 'Your flight is flight ' + f + ' in the learning base; it contributes ' + s + ' of ' + t + ' segments in total.', wts: c => 'Model weights in the Strasi blend through this flight: ' + c + '.',
    ve: (a, b) => 'Mean wind error on exactly this flight, estimated from the errors per model: before ' + a + ' km/h, with the new weights ' + b + ' km/h.', veNo: 'Before/after comparison of the wind error: cannot be calculated.',
    notYet: (fl, sg) => 'The Strasi model does not use these weights yet: it still needs ' + (fl ? fl + (fl === 1 ? ' flight' : ' flights') : '') + (fl && sg ? ' and ' : '') + (sg ? sg + ' segments' : '') + ' (minimum amount, so that it does not learn from coincidences).',
    next: 'The weights will be applied in the Strasi model at the next weekly run.', wNo: 'Weight shift: cannot be calculated (no model comparisons from this flight).', learnH: 'How your flight improved the Strasi model',
    viewH: 'View the flight', view: ' (after signing in, read-only)', thxH: 'Thank you', thx: 'Many thanks for flying with us and for making the Strasi model better for everyone with your track.', donH: 'Support',
    don: 'You can support Balloon Manager voluntarily via PayPal at any time – a voluntary donation, with nothing in return and no subscription:', only: 'This email is sent only to you as the pilot of this flight.' },
  fr: { loc: 'fr-CH', subj: d => 'Ton vol du ' + d + ' – résumé', hi: 'Bonjour ', intro: (g, t) => 'merci d’avoir volé en direct avec Balloon Manager. Voici le résumé de ton ' + (g ? 'vol en ballon à gaz' : 'vol en montgolfière') + ' «' + t + '».',
    key: 'Données clés', start: 'Décollage : ', at: ' à ', land: 'Atterrissage : ', dur: 'Durée du vol : ', dist: ' · Distance : ', alt: (a, b) => 'Altitude : max. ' + a + ' m, moyenne ' + b + ' m AMSL', gs: 'Vitesse sol : moyenne ', max: ', max. ', vs: 'Montée/descente : ', nocalc: 'non calculable',
    ball: (rb, n, kg) => 'Lest : lest restant ' + rb + ', ' + n + ' largages' + (kg ? ' (' + kg + ' kg)' : ''), plan: 'Planification : ', pSaved: 'vol enregistré', pPlan: 'plan du détail du vol', pNew: 'recalculé depuis le décollage', cross: 'Plus grand écart par rapport à la trajectoire prévue : ',
    landM: (m, d) => 'Lieu d’atterrissage ' + m + ' avec ton plan de pilotage : ' + d + ' km de l’atterrissage réel', landNo: 'Lieu d’atterrissage contre prévision : non calculable (aucune trajectoire de modèle)', sollist: 'Prévu contre réel',
    windNo: 'Vent contre modèle : non calculable (trop peu de mesures calmes ou pas de données de modèle).', mod: (m, ve, dd, k, hit, n) => m + ' : erreur de vent moyenne ' + ve + ' km/h, direction ' + dd + ', force ' + k + ', réussite ' + hit + ' (' + n + ' mesures)', best: m => 'Le plus proche : ' + m + '.',
    band: (a, b, ve, dd, n) => 'Tranche d’altitude ' + a + '–' + b + ' m : erreur de vent ' + ve + ' km/h, direction ' + dd + ' (' + n + ')', windH: 'Vent mesuré contre modèle', meas: (n, seg) => 'Mesures calmes exploitables de ce vol : ' + n + (seg != null ? ', dont ' + seg + ' segments dans l’apprentissage' : '') + '.',
    tot: (f, s, t) => 'Ton vol est le vol ' + f + ' de la base d’apprentissage ; il apporte ' + s + ' segments sur ' + t + ' au total.', wts: c => 'Poids des modèles dans le mélange Strasi après ce vol : ' + c + '.',
    ve: (a, b) => 'Erreur de vent moyenne sur ce vol précis, estimée à partir des erreurs par modèle : avant ' + a + ' km/h, avec les nouveaux poids ' + b + ' km/h.', veNo: 'Comparaison avant/après de l’erreur de vent : non calculable.',
    notYet: (fl, sg) => 'Le modèle Strasi n’utilise pas encore ces poids : il faut encore ' + (fl ? fl + (fl === 1 ? ' vol' : ' vols') : '') + (fl && sg ? ' et ' : '') + (sg ? sg + ' segments' : '') + ' (quantité minimale pour ne pas apprendre du hasard).',
    next: 'Les poids seront appliqués au modèle Strasi lors du prochain passage hebdomadaire.', wNo: 'Déplacement des poids : non calculable (aucune comparaison de modèles pour ce vol).', learnH: 'Comment ton vol a amélioré le modèle Strasi',
    viewH: 'Voir le vol', view: ' (après connexion, lecture seule)', thxH: 'Merci', thx: 'Un grand merci d’avoir volé avec nous et d’améliorer le modèle Strasi pour tous grâce à ta trace.', donH: 'Soutenir',
    don: 'Tu peux soutenir Balloon Manager à tout moment par PayPal – un don volontaire, sans contrepartie et sans abonnement :', only: 'Cet e-mail n’est envoyé qu’à toi, pilote de ce vol.' } };
/* o: { ride, stats, post, ana, before, after, total:{ flights, seg }, link, donate, vorname, lang } → { subject, text, html, parts } */
export function buildMail(o) {
  const r = o.ride, S = o.stats, P = o.post || {}, gas = r.type === 'gas', A = o.ana, sec = [], lg = TX[o.lang] ? o.lang : 'de', X = TX[lg];
  const dtL = t => lg === 'de' ? dt(t) : new Date(t).toLocaleString(X.loc, { timeZone: 'Europe/Zurich', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), dayL = t => lg === 'de' ? day(t) : new Date(t).toLocaleDateString(X.loc, { timeZone: 'Europe/Zurich', day: 'numeric', month: 'long', year: 'numeric' });
  const subject = X.subj(S ? dayL(S.t0) : dayL(r.t0)), dd = v => v == null ? '–' : (v > 0 ? '+' : '') + nf(v) + '°';
  sec.push([X.hi + (o.vorname || ''), [X.intro(gas, r.title)], 'hi']);
  if (S) sec.push([X.key, [X.start + dtL(S.t0) + X.at + area(S.p0) + (r.site ? ' (' + r.site + ')' : ''), X.land + dtL(S.t1) + X.at + area(S.p1), X.dur + hm(S.dur) + X.dist + nf(S.dist, 1) + ' km',
    X.alt(nf(S.maxA), nf(S.meanA)), X.gs + nf(S.vMean, 1) + ' km/h' + (S.vMax != null ? X.max + nf(S.vMax, 1) + ' km/h' : ''),
    X.vs + (S.up != null ? '+' + nf(S.up, 1) + ' / ' + nf(S.dn, 1) + ' m/s' : X.nocalc)].concat(gas ? [X.ball(r.rb != null ? nf(r.rb) + ' kg' : '–', (r.drops || []).length, (r.drops || []).length ? nf(r.drops.reduce((s, d) => s + (d.kg || 0), 0)) : '')] : []), 'list']);
  { const L = [], ld = P.land || {}; if (A && A.src) L.push(X.plan + (A.src.kind === 'saved' ? X.pSaved : A.src.kind === 'plan' ? X.pPlan : X.pNew));
    if (o.cross != null) L.push(X.cross + nf(o.cross, 1) + ' km');
    const ids = Object.keys(ld); if (ids.length) for (const id of ids) L.push(X.landM(MN[id] || id, nf(ld[id], 1))); else L.push(X.landNo);
    sec.push([X.sollist, L, 'list']) }
  { const L = [], ids = Object.keys(P.mods || {}).filter(id => P.mods[id].n);
    if (!ids.length) L.push(X.windNo);
    else { for (const id of ids) { const m = P.mods[id]; L.push(X.mod(MN[id] || id, nf(m.ve, 1), dd(m.dd), m.k == null ? '–' : (m.k >= 1 ? '+' : '−') + nf(Math.abs(m.k - 1) * 100) + ' %', pc(m.hit), m.n)) }
      if (P.best) L.push(X.best(MN[P.best] || P.best));
      for (const b of P.bands || []) L.push(X.band(b.b[0], b.b[1], nf(b.ve, 1), dd(b.dd), b.n)) }
    sec.push([X.windH, L, 'list']) }
  { const L = [], bf = o.before, af = o.after, n = (P.n || 0);
    L.push(X.meas(n, o.seg));
    if (o.total) L.push(X.tot(o.total.flights, o.seg || 0, o.total.seg));
    if (bf && af && af.share && Object.keys(af.share).length) { const ch = FM.filter(id => af.share[id] != null).map(id => (MN[id]) + ' ' + pc(bf.share && bf.share[id] != null ? bf.share[id] : 1 / Object.keys(af.share).length) + ' → ' + pc(af.share[id])); L.push(X.wts(ch.join(', ')));
      const veB = FM.reduce((s, id) => s + ((bf.share && bf.share[id] != null ? bf.share[id] : 1 / FM.length) * ((P.mods || {})[id] ? P.mods[id].ve || 0 : 0)), 0), veA = FM.reduce((s, id) => s + ((af.share[id] || 0) * ((P.mods || {})[id] ? P.mods[id].ve || 0 : 0)), 0);
      if (veB > 0 && veA > 0) L.push(X.ve(nf(veB, 1), nf(veA, 1)));
      else L.push(X.veNo);
      if (!af.use) { const fl = Math.max(0, 2 - (af.flights || 0)), sg = Math.max(0, 90 - (af.n || 0)); L.push(X.notYet(fl, sg)) }
      else L.push(X.next) }
    else L.push(X.wNo);
    sec.push([X.learnH, L, 'list']) }
  sec.push([X.viewH, [o.link + X.view], 'plain']);
  sec.push([X.thxH, [X.thx], 'plain']);
  if (o.donate) sec.push([X.donH, [X.don, o.donate], 'plain']);
  const text = sec.map(([h, L, k]) => (k === 'hi' ? h + '\n\n' : h + '\n' + '-'.repeat(h.length) + '\n') + L.map(x => (k === 'list' ? '· ' : '') + x).join('\n')).join('\n\n') + '\n\nBalloon Manager\n';
  const link = s => esc(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#008bd2">$1</a>');
  const html = '<!DOCTYPE html><html lang="' + lg + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f2f6fa;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#13263a">' +
    '<div style="max-width:560px;margin:0 auto;padding:16px"><div style="background:#003a75;color:#fff;border-radius:12px 12px 0 0;padding:14px 18px;font-weight:700;font-size:18px">Balloon Manager</div><div style="background:#fff;border-radius:0 0 12px 12px;padding:16px 18px;font-size:15px;line-height:1.5">' +
    sec.map(([h, L, k]) => k === 'hi' ? '<p>' + esc(h) + '</p>' + L.map(x => '<p>' + link(x) + '</p>').join('') : '<h3 style="color:#003a75;font-size:16px;margin:18px 0 6px">' + esc(h) + '</h3>' + (k === 'plain' ? L.map(x => '<p style="margin:4px 0">' + link(x) + '</p>').join('') : '<ul style="padding-left:18px;margin:0">' + L.map(x => '<li style="margin:3px 0">' + link(x) + '</li>').join('') + '</ul>')).join('') +
    '</div><p style="font-size:12px;color:#5d6b7a;text-align:center">' + X.only + '</p></div></body></html>';
  return { subject, text, html, parts: sec.map(s => s[0]) };
}

/* grösster Abstand der Spur zur geplanten Bahn (km) */
export function maxCross(pts, path) {
  if (!path || path.length < 2 || !pts.length) return null; let mx = 0; const step = Math.max(1, Math.floor(pts.length / 400));
  for (let k = 0; k < pts.length; k += step) { const p = pts[k]; let best = 1e9; const en = (la, lo) => [(lo - p.lo) * 111.32 * Math.cos((la + p.la) / 2 * R), (la - p.la) * 111.32];
    for (let i = 1; i < path.length; i++) { const a = en(path[i - 1].lat, path[i - 1].lon), b = en(path[i].lat, path[i].lon), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let f = L2 > 0 ? (-a[0] * dx - a[1] * dy) / L2 : 0; f = Math.max(0, Math.min(1, f)); best = Math.min(best, Math.hypot(a[0] + f * dx, a[1] + f * dy)) }
    mx = Math.max(mx, best) }
  return r1(mx);
}
/* «post» bereinigen (Zahlen, bekannte Modelle, keine Positionen) */
export function cleanPost(p) {
  if (!p || typeof p !== 'object') return null; const num = v => v == null || !isFinite(+v) ? null : +v, ms = {};
  for (const id of FM.concat(['strasi'])) { const m = p.mods && p.mods[id]; if (m) ms[id] = { n: Math.max(0, Math.floor(+m.n || 0)), k: num(m.k), dd: num(m.dd), mae: num(m.mae), ve: num(m.ve), hit: num(m.hit) } }
  const land = {}; for (const id of Object.keys(p.land || {})) if (MN[id] && num(p.land[id]) != null) land[id] = num(p.land[id]);
  return { ver: Math.max(1, Math.floor(+p.ver || 1)), at: Date.now(), by: p.by === 'lauf' ? 'lauf' : 'gerät', n: Math.max(0, Math.floor(+p.n || 0)), mods: ms, best: MN[p.best] ? p.best : bestOf(ms), land,
    bands: (Array.isArray(p.bands) ? p.bands : []).slice(0, 8).map(b => ({ b: [+(b.b && b.b[0]) || 0, +(b.b && b.b[1]) || 0], n: Math.floor(+b.n || 0), ve: num(b.ve), dd: num(b.dd), k: num(b.k), hit: num(b.hit) })) };
}
