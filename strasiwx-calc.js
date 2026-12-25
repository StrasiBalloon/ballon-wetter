/* Balloon Manager – Strasi-Wetter: Rechenkern (David 25.12.2026). Läuft im Browser (window.BWSWX), im Lauf tools/strasiwx.js und in den Tests (require).
   Idee: Strasi gleicht alle 3 Stunden die Prognose der Modelle mit den Messungen der Wetterstationen (METAR der Flugplätze, Europa) ab und lernt daraus,
   wo die Modelle zu streng oder zu milde sind – getrennt für Bodenwind, Böen, Niederschlag, Sicht und Nebel/tiefe Wolken.
   Die Strasi-Ampel ist eine ZWEITE Ampel neben der Modell-Ampel. Sie rechnet mit denselben Grenzwerten des Piloten, aber mit den korrigierten Werten,
   und sagt in einem Satz, warum sie anders steht. Die Modell-Ampel bleibt unverändert; die Entscheidung liegt beim Piloten.
   Vorsicht eingebaut: jede Korrektur ist begrenzt, wirkt erst ab einer Mindestzahl Vergleiche und umso schwächer, je weniger Daten da sind.
   CAPE (Gewitter), fehlende Daten, Gebirge und Webcam-Nebel korrigiert Strasi nie. */
(function (root) {
'use strict';
const KT = 1.852, DECAY = 0.985, N0 = 12, NMIN = 6, EVMIN = 5, NOW_H = 6;
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), num = v => typeof v === 'number' && isFinite(v);
/* Europa (vorerst das einzige Gebiet mit Strasi): Kontinent samt Britischen Inseln, Skandinavien, Iberien, Balkan bis zum Schwarzen Meer */
const EU = { la0: 34, la1: 72, lo0: -12, lo1: 32 };
const inEU = (lat, lon) => num(+lat) && num(+lon) && +lat >= EU.la0 && +lat <= EU.la1 && +lon >= EU.lo0 && +lon <= EU.lo1;
const TILE = 5, tileOf = (lat, lon) => Math.floor(lat / TILE) * TILE + ':' + Math.floor(lon / TILE) * TILE;
function dist(la1, lo1, la2, lo2) { const R = 6371, r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)) }
/* ---- Messung aus einer METAR-Meldung (aviationweather.gov, JSON) → { t, w, g, vis, rain, fog, low, sp } ; Wind km/h, Sicht m (höchstens 10 000) ---- */
function visM(v) { if (v == null || v === '') return null; const s = String(v), n = parseFloat(s); if (!isFinite(n)) return null; return Math.min(10000, Math.round(n * 1609.344)) }
function obsOf(x) { if (!x || x.obsTime == null) return null; const wx = String(x.wxString || ''), cls = Array.isArray(x.clouds) ? x.clouds : [], vis = visM(x.visib);
  const low = cls.some(c => c && /BKN|OVC|OVX/.test(c.cover || '') && num(+c.base) && +c.base < 1000) ? 1 : 0;
  return { t: +x.obsTime * 1000, w: x.wspd == null ? null : +x.wspd * KT, g: x.wgst == null ? null : +x.wgst * KT, vis, rain: /RA|DZ|SN|SG|PL|GR|GS|SH|TS/.test(wx) ? 1 : 0, fog: /FG/.test(wx) || (vis != null && vis < 1000) ? 1 : 0, low, sp: num(+x.temp) && num(+x.dewp) && x.temp != null && x.dewp != null ? +x.temp - +x.dewp : null } }
/* ---- Lernstand je Station: abklingende Summen (Halbwert rund 6 Tage bei 8 Abgleichen pro Tag) ---- */
const S0 = () => ({ n: 0, lw: 0, nw: 0, lg: 0, ng: 0, r: [0, 0, 0, 0], lv: 0, nv: 0, v: [0, 0, 0, 0], f: [0, 0, 0, 0], ds: 0, ns: 0 });
const fcRain = f => num(f.p) && f.p >= 0.2, fcFog = f => (num(f.sp) && f.sp < 1.5) || (num(f.cl) && f.cl >= 80), fcVis = f => num(f.vis) && f.vis < 5000;
function tally(a, fc, ob) { a[fc ? (ob ? 0 : 1) : (ob ? 2 : 3)] += 1 }
/* ein Vergleich Prognose f gegen Messung o */
function learn(S, f, o) { S = S || S0(); for (const k of ['n', 'lw', 'nw', 'lg', 'ng', 'lv', 'nv', 'ds', 'ns']) S[k] *= DECAY; for (const k of ['r', 'v', 'f']) S[k] = S[k].map(x => x * DECAY);
  S.n += 1;
  if (num(o.w) && num(f.w) && Math.max(o.w, f.w) >= 6) { S.lw += Math.log(Math.max(o.w, 2) / Math.max(f.w, 2)); S.nw += 1 }
  if (num(o.g) && num(f.g) && f.g >= 8) { S.lg += Math.log(Math.max(o.g, 4) / Math.max(f.g, 4)); S.ng += 1 }
  tally(S.r, fcRain(f), !!o.rain);
  if (num(o.vis) && num(f.vis)) { tally(S.v, fcVis(f), o.vis < 5000); if (Math.min(o.vis, f.vis) < 10000) { S.lv += Math.log(Math.max(Math.min(o.vis, 10000), 100) / Math.max(Math.min(f.vis, 10000), 100)); S.nv += 1 } }
  tally(S.f, fcFog(f), !!(o.fog || o.low));
  if (num(o.sp) && num(f.sp)) { S.ds += o.sp - f.sp; S.ns += 1 }
  return S }
/* ---- Korrektur für einen Ort aus den Stationen im Umkreis. L: [{ id, name, km, S, obs, now }] (now = Prognose der Modelle für die Stunde der Messung) ---- */
function combine(L, at) { const K = { at: at || 0, st: [], n: 0, kw: 1, nw: 0, kg: 1, ng: 0, rainFA: null, rainMiss: null, rainN: 0, visR: 1, nv: 0, fogFA: null, fogMiss: null, fogN: 0, ds: 0, ns: 0, now: { n: 0, dry: 0, wet: 0, mRain: 0, clear: 0, foggy: 0, mFog: 0, visOk: 0, mVisLow: 0 } };
  let W = 0, lw = 0, nw = 0, lg = 0, ng = 0, lv = 0, nv = 0, ds = 0, ns = 0; const r = [0, 0, 0, 0], f = [0, 0, 0, 0];
  for (const s of L || []) { if (!s) continue; const w = 1 / (1 + Math.pow((s.km || 0) / 35, 2)), S = s.S || S0(); W += w; K.st.push({ id: s.id, n: s.name || s.id, km: Math.round(s.km || 0) });
    K.n += S.n * w; lw += S.lw * w; nw += S.nw * w; lg += S.lg * w; ng += S.ng * w; lv += S.lv * w; nv += S.nv * w; ds += S.ds * w; ns += S.ns * w; for (let i = 0; i < 4; i++) { r[i] += S.r[i] * w; f[i] += S.f[i] * w }
    const o = s.obs, m = s.now; if (o && at && Math.abs(at - o.t) < 100 * 60000) { K.now.n++; if (o.rain) K.now.wet++; else K.now.dry++; if (o.fog || o.low) K.now.foggy++; else K.now.clear++; if (num(o.vis) && o.vis >= 8000) K.now.visOk++;
      if (m) { if (fcRain(m)) K.now.mRain++; if (fcFog(m)) K.now.mFog++; if (fcVis(m)) K.now.mVisLow++ } } }
  if (!W) return K; const q = x => x / W;
  K.n = q(K.n); K.nw = q(nw); K.ng = q(ng); K.nv = q(nv); K.ns = q(ns); K.kw = nw > 0 ? Math.exp(lw / nw) : 1; K.kg = ng > 0 ? Math.exp(lg / ng) : 1; K.visR = nv > 0 ? Math.exp(lv / nv) : 1; K.ds = ns > 0 ? ds / ns : 0;
  K.rainN = q(r[0] + r[1]); K.rainFA = r[0] + r[1] > 0 ? r[1] / (r[0] + r[1]) : null; K.rainMiss = r[2] + r[3] > 0 ? r[2] / (r[2] + r[3]) : null;
  K.fogN = q(f[0] + f[1]); K.fogFA = f[0] + f[1] > 0 ? f[1] / (f[0] + f[1]) : null; K.fogMiss = f[2] + f[3] > 0 ? f[2] / (f[2] + f[3]) : null;
  return K }
/* ---- Stufe je Merkmal mit den Grenzwerten des Piloten (wie judge() in core.js) ---- */
function crit(m, th) { const c = { wind: 0, gust: 0, rain: 0, vis: 0, fog: 0 };
  if (num(m.wind)) c.wind = m.wind > th.wNo ? 2 : m.wind > th.wGo ? 1 : 0; if (num(m.gust)) c.gust = m.gust > th.gNo ? 2 : m.gust > th.gGo ? 1 : 0;
  if (num(m.precip)) c.rain = m.precip > th.pNo ? 2 : m.precip > th.pGo ? 1 : 0; if (num(m.vis)) c.vis = m.vis < th.visNo * 1000 ? 2 : m.vis < th.visGo * 1000 ? 1 : 0;
  c.fog = (num(m.spread) && m.spread < th.spread) || (num(m.cl) && m.cl >= (th.clGo != null ? th.clGo : 80)) ? 1 : 0; return c }
const wgt = n => n / (n + N0), pct = x => Math.round(x * 100), r1 = x => Math.round(x * 10) / 10;
/* Texte der Begründung in der Sprache des Nutzers (de, en, fr) */
const TX = {
  de: { name: ['grün', 'gelb', 'rot'], same: (c, w) => 'Strasi bestätigt die Modelle (' + c + ')' + (w ? ' – ' + w : ''), diff: (a, b, w) => 'Strasi sieht ' + a + ' statt ' + b + (w ? ': ' + w : ''), src: (n, l) => 'Abgleich mit ' + n + (n === 1 ? ' Station' : ' Stationen') + ' (' + l + ')',
    wind: (p, weaker, a, b) => 'Bodenwind: an den Stationen im Mittel ' + p + ' % ' + (weaker ? 'schwächer' : 'stärker') + ' als vorhergesagt – Strasi rechnet mit ' + a + ' statt ' + b + ' km/h', gust: (weaker, a, b) => 'Böen: gemessen im Mittel ' + (weaker ? 'schwächer' : 'stärker') + ' als vorhergesagt – Strasi rechnet mit ' + a + ' statt ' + b + ' km/h',
    rainFA: p => 'vorhergesagter Niederschlag blieb hier zuletzt in ' + p + ' % der Fälle aus', rainDry: n => 'aktuell melden ' + n + ' Stationen trocken, obwohl die Modelle jetzt Niederschlag zeigen', rainWet: (a, n) => 'Niederschlag: aktuell melden ' + a + ' von ' + n + ' Stationen Niederschlag, die Modelle zeigen keinen', rain: (t, a, b) => 'Niederschlag: ' + t + ' – Strasi rechnet mit ' + a + ' statt ' + b + ' mm',
    visB: better => 'die Sicht war zuletzt im Mittel ' + (better ? 'besser' : 'schlechter') + ' als vorhergesagt', visOk: n => 'aktuell melden alle ' + n + ' Stationen gute Sicht, die Modelle zeigen schlechte', visFog: (a, n) => 'Sicht: aktuell melden ' + a + ' von ' + n + ' Stationen Nebel oder tiefe Wolken, die Modelle zeigen gute Sicht', vis: (t, a, b) => 'Sicht: ' + t + ' – Strasi rechnet mit ' + a + ' statt ' + b + ' km',
    sp: (d, bigger) => 'der Taupunktabstand war gemessen im Mittel ' + d + ' °C ' + (bigger ? 'grösser' : 'kleiner') + ' als vorhergesagt', fogFA: p => 'die Nebelwarnung der Modelle war hier zuletzt in ' + p + ' % der Fälle unnötig', fogNone: n => 'aktuell meldet keine der ' + n + ' Stationen Nebel oder tiefe Wolken', fogYes: (a, n) => 'aktuell melden ' + a + ' von ' + n + ' Stationen Nebel oder tiefe Wolken, die Modelle zeigen keine', fog: t => 'Nebel: ' + t,
    cap: 'Gebirge, Webcams und fehlende Daten bleiben massgebend', lamp: 'Strasi-Ampel', stand: 'Stand', hint: 'Zweite Meinung aus dem Abgleich mit Messstationen. Die Modell-Ampel bleibt unverändert; die Entscheidung liegt bei dir.' },
  en: { name: ['green', 'yellow', 'red'], same: (c, w) => 'Strasi confirms the models (' + c + ')' + (w ? ' – ' + w : ''), diff: (a, b, w) => 'Strasi sees ' + a + ' instead of ' + b + (w ? ': ' + w : ''), src: (n, l) => 'Compared with ' + n + (n === 1 ? ' station' : ' stations') + ' (' + l + ')',
    wind: (p, weaker, a, b) => 'Surface wind: at the stations on average ' + p + ' % ' + (weaker ? 'weaker' : 'stronger') + ' than forecast – Strasi uses ' + a + ' instead of ' + b + ' km/h', gust: (weaker, a, b) => 'Gusts: measured on average ' + (weaker ? 'weaker' : 'stronger') + ' than forecast – Strasi uses ' + a + ' instead of ' + b + ' km/h',
    rainFA: p => 'forecast precipitation recently failed to arrive here in ' + p + ' % of cases', rainDry: n => n + ' stations currently report dry although the models show precipitation now', rainWet: (a, n) => 'Precipitation: ' + a + ' of ' + n + ' stations currently report precipitation, the models show none', rain: (t, a, b) => 'Precipitation: ' + t + ' – Strasi uses ' + a + ' instead of ' + b + ' mm',
    visB: better => 'visibility was recently ' + (better ? 'better' : 'worse') + ' than forecast on average', visOk: n => 'all ' + n + ' stations currently report good visibility, the models show poor', visFog: (a, n) => 'Visibility: ' + a + ' of ' + n + ' stations currently report fog or low cloud, the models show good visibility', vis: (t, a, b) => 'Visibility: ' + t + ' – Strasi uses ' + a + ' instead of ' + b + ' km',
    sp: (d, bigger) => 'the measured dew point spread was on average ' + d + ' °C ' + (bigger ? 'larger' : 'smaller') + ' than forecast', fogFA: p => 'the fog warning of the models was recently unnecessary here in ' + p + ' % of cases', fogNone: n => 'none of the ' + n + ' stations currently reports fog or low cloud', fogYes: (a, n) => a + ' of ' + n + ' stations currently report fog or low cloud, the models show none', fog: t => 'Fog: ' + t,
    cap: 'mountains, webcams and missing data remain decisive', lamp: 'Strasi light', stand: 'as of', hint: 'A second opinion from the comparison with weather stations. The model light stays unchanged; the decision is yours.' },
  fr: { name: ['vert', 'jaune', 'rouge'], same: (c, w) => 'Strasi confirme les modèles (' + c + ')' + (w ? ' – ' + w : ''), diff: (a, b, w) => 'Strasi voit ' + a + ' au lieu de ' + b + (w ? ' : ' + w : ''), src: (n, l) => 'Comparé avec ' + n + (n === 1 ? ' station' : ' stations') + ' (' + l + ')',
    wind: (p, weaker, a, b) => 'Vent au sol : aux stations en moyenne ' + p + ' % ' + (weaker ? 'plus faible' : 'plus fort') + ' que prévu – Strasi calcule avec ' + a + ' au lieu de ' + b + ' km/h', gust: (weaker, a, b) => 'Rafales : mesurées en moyenne ' + (weaker ? 'plus faibles' : 'plus fortes') + ' que prévu – Strasi calcule avec ' + a + ' au lieu de ' + b + ' km/h',
    rainFA: p => 'les précipitations prévues ne sont pas arrivées ici dans ' + p + ' % des cas récents', rainDry: n => n + ' stations signalent actuellement un temps sec alors que les modèles montrent des précipitations', rainWet: (a, n) => 'Précipitations : ' + a + ' stations sur ' + n + ' signalent actuellement des précipitations, les modèles n’en montrent pas', rain: (t, a, b) => 'Précipitations : ' + t + ' – Strasi calcule avec ' + a + ' au lieu de ' + b + ' mm',
    visB: better => 'la visibilité a été récemment ' + (better ? 'meilleure' : 'moins bonne') + ' que prévu en moyenne', visOk: n => 'les ' + n + ' stations signalent actuellement une bonne visibilité, les modèles en montrent une mauvaise', visFog: (a, n) => 'Visibilité : ' + a + ' stations sur ' + n + ' signalent actuellement du brouillard ou des nuages bas, les modèles montrent une bonne visibilité', vis: (t, a, b) => 'Visibilité : ' + t + ' – Strasi calcule avec ' + a + ' au lieu de ' + b + ' km',
    sp: (d, bigger) => 'l’écart au point de rosée mesuré était en moyenne ' + d + ' °C ' + (bigger ? 'plus grand' : 'plus petit') + ' que prévu', fogFA: p => 'l’alerte brouillard des modèles était récemment inutile ici dans ' + p + ' % des cas', fogNone: n => 'aucune des ' + n + ' stations ne signale actuellement de brouillard ou de nuages bas', fogYes: (a, n) => a + ' stations sur ' + n + ' signalent actuellement du brouillard ou des nuages bas, les modèles n’en montrent pas', fog: t => 'Brouillard : ' + t,
    cap: 'montagne, webcams et données manquantes restent déterminants', lamp: 'Feu Strasi', stand: 'état', hint: 'Un second avis issu de la comparaison avec les stations météo. Le feu des modèles reste inchangé ; la décision t’appartient.' } };
/* ---- Fenster m (aus evalWin) mit der Korrektur K neu bewerten. judge = judge() aus core.js. → null (kein Strasi) oder { lv, base, same, why[], txt, src, at } ---- */
function apply(m, th, K, judge, lang) { if (!m || !K || !K.st || !K.st.length || !(K.n >= 1)) return null;
  const T = TX[lang] || TX.de, m2 = Object.assign({}, m), why = [], near = num(m.start) && K.at && m.start - K.at < NOW_H * 3600000 && m.start - K.at > -3 * 3600000, N = K.now || {}, c0 = crit(m, th), R = {};
  const stn = K.st.slice(0, 3).map(s => s.n + ' ' + s.km + ' km').join(', ');
  /* Bodenwind und Böen */
  if (K.nw >= NMIN && num(m.wind)) { const k = cl(1 + (K.kw - 1) * wgt(K.nw), 0.75, 1.35); m2.wind = m.wind * k; R.wind = T.wind(K.kw < 1 ? pct(1 - K.kw) : pct(K.kw - 1), K.kw < 1, Math.round(m2.wind), Math.round(m.wind)) }
  if (num(m.gust)) { const k = K.ng >= NMIN ? cl(1 + (K.kg - 1) * wgt(K.ng), 0.75, 1.35) : K.nw >= NMIN ? cl(1 + (K.kw - 1) * wgt(K.nw) * 0.5, 0.85, 1.2) : 1; if (k !== 1) { m2.gust = m.gust * k; R.gust = T.gust(k < 1, Math.round(m2.gust), Math.round(m.gust)) } }
  /* Niederschlag */
  if (num(m.precip)) { let pf = 1; const t = [];
    if (K.rainFA != null && K.rainN >= EVMIN && m.precip > 0) { pf *= 1 - K.rainFA * wgt(K.rainN) * 0.8; if (K.rainFA >= 0.4) t.push(T.rainFA(pct(K.rainFA))) }
    if (near && N.n >= 2) { if (N.mRain >= 2 && N.wet === 0 && m.precip > 0) { pf *= 0.5; t.push(T.rainDry(N.dry)) }
      else if (N.wet >= 1 && N.mRain === 0 && m.precip <= th.pGo) { m2.precip = th.pGo + 0.1; R.rain = T.rainWet(N.wet, N.n) } }
    if (!R.rain) { m2.precip = Math.max(m.precip * cl(pf, 0.2, 1), 0); if (t.length) R.rain = T.rain(t.join('; '), m2.precip.toFixed(1), m.precip.toFixed(1)) } }
  /* Sicht */
  if (num(m.vis)) { let vr = 1; const t = [];
    if (K.nv >= NMIN) { vr = cl(1 + (K.visR - 1) * wgt(K.nv), 0.5, 2.5); if (Math.abs(vr - 1) >= 0.15) t.push(T.visB(vr > 1)) }
    if (near && N.n >= 2) { if (N.mVisLow >= 2 && N.visOk === N.n) { vr = Math.max(vr, 1.8); t.push(T.visOk(N.n)) }
      else if (N.foggy >= 2 && N.mFog === 0 && N.mVisLow === 0 && m.vis >= th.visGo * 1000) { m2.vis = th.visGo * 1000 - 100; R.vis = T.visFog(N.foggy, N.n) } }
    if (!R.vis) { m2.vis = Math.min(m.vis * vr, Math.max(m.vis, 30000)); if (t.length) R.vis = T.vis(t.join('; '), r1(m2.vis / 1000), r1(m.vis / 1000)) } }
  /* Nebel und tiefe Wolken (Taupunktabstand, tiefe Bewölkung) */
  { const t = []; let cf = 1;
    if (K.ns >= NMIN && num(m.spread)) { const d = cl(K.ds, -2, 3) * wgt(K.ns); m2.spread = m.spread + d; if (Math.abs(d) >= 0.3) t.push(T.sp(r1(Math.abs(K.ds)), K.ds > 0)) }
    if (K.fogFA != null && K.fogN >= EVMIN) { cf *= 1 - K.fogFA * wgt(K.fogN) * 0.8; if (K.fogFA >= 0.4) t.push(T.fogFA(pct(K.fogFA))) }
    if (near && N.n >= 2) { if (N.mFog >= 2 && N.foggy === 0) { cf *= 0.6; if (num(m2.spread)) m2.spread += 0.8; t.push(T.fogNone(N.n)) }
      else if (N.foggy >= 2 && N.mFog === 0) { cf = 1; m2.cl = Math.max(num(m.cl) ? m.cl : 0, 85); m2.spread = num(m.spread) ? Math.min(m.spread, th.spread - 0.1) : m.spread; t.length = 0; t.push(T.fogYes(N.foggy, N.n)) } }
    if (num(m.cl) && cf < 1) m2.cl = Math.min(m2.cl != null ? m2.cl : m.cl, m.cl * cl(cf, 0.2, 1));
    if (t.length) R.fog = T.fog(t.join('; ')) }
  /* neu bewerten: gleiche Regeln, gleiche Grenzwerte */
  const j = judge(m2, th), c1 = crit(m2, th);
  for (const k of ['wind', 'gust', 'rain', 'vis', 'fog']) if (c1[k] !== c0[k] && R[k]) why.push(R[k]);
  const base = judge(m, th).lv, out = { lv: j.lv, base, why, src: T.src(K.st.length, stn), at: K.at, c0, c1, lang: TX[lang] ? lang : 'de' };
  return text(out) }
/* Text neu setzen (auch nachdem Gebirge oder Webcams die Stufe angehoben haben: out.cap) */
function text(o) { const T = TX[o.lang] || TX.de, w = o.why.concat(o.cap ? [T.cap] : []).join('. '); o.same = o.lv === o.base; o.txt = o.same ? T.same(T.name[o.lv], w) : T.diff(T.name[o.lv], T.name[o.base], w); o.lamp = T.lamp; o.stand = T.stand; o.hint = T.hint; return o }
const API = { KT, DECAY, N0, EU, inEU, TILE, tileOf, dist, visM, obsOf, S0, learn, combine, crit, apply, text, TX, fcRain, fcFog, fcVis };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BWSWX = API;
})(typeof window !== 'undefined' ? window : globalThis);
