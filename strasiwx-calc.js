/* Balloon Manager – Strasi-Wetter: Rechenkern (David 25.12.2026). Läuft im Browser (window.BWSWX), im Lauf tools/strasiwx.js und in den Tests (require).
   Idee: Strasi gleicht alle 3 Stunden die Prognose JEDES Modells (ICON, ECMWF, GFS, AROME/ARPEGE) mit den Messungen der Wetterstationen ab
   (METAR der Flugplätze, Europa) – getrennt nach Vorlauf (Tag 1, Tag 2, Tag 3) und nach Bodenwind, Böen, Niederschlag, Sicht, Nebel/tiefe Wolken.
   Daraus macht Strasi eine EIGENE Prognose bis 3 Tage voraus: jedes Modell wird um seinen gelernten Fehler korrigiert und nach seiner Trefferquote
   an den Stationen der Gegend gewichtet. Liegt ein Modell regelmässig daneben, zählt es kaum noch.
   Die Strasi-Ampel ist eine ZWEITE Ampel neben der Modell-Ampel, mit denselben Grenzwerten des Piloten, und sagt in einem Satz, warum sie anders steht.
   Die Modell-Ampel bleibt unverändert; die Entscheidung liegt beim Piloten.
   Vorsicht eingebaut: jede Korrektur ist begrenzt und wirkt erst ab einer Mindestzahl Vergleiche; ohne genug Vergleiche steht «Strasi lernt noch».
   CAPE (Gewitter), fehlende Daten, Gebirge und Webcam-Nebel korrigiert Strasi nie. */
(function (root) {
'use strict';
const KT = 1.852, DECAY = 0.985, N0 = 12, NMIN = 6, EVMIN = 5, CAMMIN = 5, NOW_H = 6, FC_H = 72;
/* die Modelle, die Strasi einzeln prüft (Open-Meteo-Namen), und die Vorlauf-Klassen: [von, bis, Mitte] in Stunden */
const MODELS = [['icon_seamless', 'ICON'], ['ecmwf_ifs025', 'ECMWF'], ['gfs_seamless', 'GFS'], ['meteofrance_seamless', 'AROME/ARPEGE']];
const LEADS = [[6, 24, 12], [24, 48, 36], [48, 72, 60]];
const bucketOf = h => !(h <= FC_H) ? -1 : h < 24 ? 0 : h < 48 ? 1 : 2;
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
const S0 = () => ({ n: 0, aw: 0, lw: 0, nw: 0, lg: 0, ng: 0, r: [0, 0, 0, 0], lv: 0, nv: 0, v: [0, 0, 0, 0], f: [0, 0, 0, 0], ds: 0, ns: 0 });
/* Nebelregel – dieselbe wie fogRule() in core.js (29.12.2026): Bodennebel = Taupunktabstand unter dem Grenzwert bei höchstens 12 km/h Wind;
   Hochnebel = tiefe Wolken ab 80 % und Taupunktabstand unter Grenzwert + 2 °C (ohne Taupunktabstand zählt die tiefe Decke). t_nebelregel.mjs prüft die Gleichheit. */
const fogLv = (m, th) => { const k = m.fogK || 0, sp = num(m.spread) ? m.spread + 1.5 * k : null, low = num(m.cl) && m.cl * (1 - 0.3 * k) >= (th.clGo != null ? th.clGo : 80); return (low && (sp == null || sp < th.spread + 2)) || (sp != null && sp < th.spread && !(m.wind > 12)) };
const fcRain = f => num(f.p) && f.p >= 0.2, fcFog = f => fogLv({ spread: f.sp, cl: f.cl, wind: f.w }, { spread: 1 }), fcVis = f => num(f.vis) && f.vis < 5000;
function tally(a, fc, ob) { a[fc ? (ob ? 0 : 1) : (ob ? 2 : 3)] += 1 }
/* ein Vergleich Prognose f gegen Messung o */
function learn(S, f, o) { S = S || S0(); if (!num(S.aw)) S.aw = 0; for (const k of ['n', 'aw', 'lw', 'nw', 'lg', 'ng', 'lv', 'nv', 'ds', 'ns']) S[k] *= DECAY; for (const k of ['r', 'v', 'f']) S[k] = S[k].map(x => x * DECAY);
  S.n += 1;
  if (num(o.w) && num(f.w) && Math.max(o.w, f.w) >= 6) { const e = Math.log(Math.max(o.w, 2) / Math.max(f.w, 2)); S.lw += e; S.aw += Math.abs(e); S.nw += 1 }
  if (num(o.g) && num(f.g) && f.g >= 8) { S.lg += Math.log(Math.max(o.g, 4) / Math.max(f.g, 4)); S.ng += 1 }
  if (o.rain != null) tally(S.r, fcRain(f), !!o.rain);
  if (num(o.vis) && num(f.vis)) { tally(S.v, fcVis(f), o.vis < 5000); if (Math.min(o.vis, f.vis) < 10000) { S.lv += Math.log(Math.max(Math.min(o.vis, 10000), 100) / Math.max(Math.min(f.vis, 10000), 100)); S.nv += 1 } }
  if (o.fog != null || o.low != null) tally(S.f, fcFog(f), !!(o.fog || o.low));
  if (num(o.sp) && num(f.sp)) { S.ds += o.sp - f.sp; S.ns += 1 }
  return S }
/* ---- Korrektur für einen Ort aus den Stationen im Umkreis. L: [{ id, name, km, S, obs, now }] (now = Prognose der Modelle für die Stunde der Messung) ---- */
function combine(L, at) { const K = { at: at || 0, st: [], n: 0, kw: 1, nw: 0, kg: 1, ng: 0, rainFA: null, rainMiss: null, rainN: 0, visR: 1, nv: 0, fogFA: null, fogMiss: null, fogN: 0, ds: 0, ns: 0, now: { n: 0, nR: 0, nF: 0, dry: 0, wet: 0, mRain: 0, clear: 0, foggy: 0, mFog: 0, visOk: 0, mVisLow: 0 } };
  let aw = 0, W = 0, lw = 0, nw = 0, lg = 0, ng = 0, lv = 0, nv = 0, ds = 0, ns = 0; const r = [0, 0, 0, 0], f = [0, 0, 0, 0], v = [0, 0, 0, 0];
  for (const s of L || []) { if (!s) continue; const w = 1 / (1 + Math.pow((s.km || 0) / 35, 2)), S = s.S || S0(); W += w; K.st.push({ id: s.id, n: s.name || s.id, km: Math.round(s.km || 0) });
    K.n += S.n * w; aw += (S.aw || 0) * w; lw += S.lw * w; nw += S.nw * w; lg += S.lg * w; ng += S.ng * w; lv += S.lv * w; nv += S.nv * w; ds += S.ds * w; ns += S.ns * w; for (let i = 0; i < 4; i++) { r[i] += S.r[i] * w; f[i] += S.f[i] * w; v[i] += S.v[i] * w }
    const o = s.obs, m = s.now; if (o && at && Math.abs(at - o.t) < 100 * 60000) { K.now.n++; const hR = o.rain != null, hF = o.fog != null || o.low != null;
      /* Regen und Nebel zählen nur bei Stationen, die das melden (Flugplätze ja, automatische Windstationen ohne Sichtmessung nein) */
      if (hR) { K.now.nR++; if (o.rain) K.now.wet++; else K.now.dry++; if (m && fcRain(m)) K.now.mRain++ }
      if (hF) { K.now.nF++; if (o.fog || o.low) K.now.foggy++; else K.now.clear++; if (num(o.vis) && o.vis >= 8000) K.now.visOk++; if (m) { if (fcFog(m)) K.now.mFog++; if (fcVis(m)) K.now.mVisLow++ } } } }
  if (!W) return K; const q = x => x / W;
  K.n = q(K.n); K.nw = q(nw); K.ng = q(ng); K.nv = q(nv); K.ns = q(ns); K.kw = nw > 0 ? Math.exp(lw / nw) : 1; K.kg = ng > 0 ? Math.exp(lg / ng) : 1; K.visR = nv > 0 ? Math.exp(lv / nv) : 1; K.ds = ns > 0 ? ds / ns : 0;
  K.rainN = q(r[0] + r[1]); K.rainFA = r[0] + r[1] > 0 ? r[1] / (r[0] + r[1]) : null; K.rainMiss = r[2] + r[3] > 0 ? r[2] / (r[2] + r[3]) : null;
  K.fogN = q(f[0] + f[1]); K.fogFA = f[0] + f[1] > 0 ? f[1] / (f[0] + f[1]) : null; K.fogMiss = f[2] + f[3] > 0 ? f[2] / (f[2] + f[3]) : null;
  /* Güte des Modells an diesen Stationen: mittlerer Windfehler (als Faktor) und Trefferquote je Ereignis (richtig vorhergesagt oder richtig nicht vorhergesagt) */
  const acc = a => { const t = a[0] + a[1] + a[2] + a[3]; return t > 0 ? (a[0] + a[3]) / t : null }, tot = a => q(a[0] + a[1] + a[2] + a[3]);
  K.mae = nw > 0 ? aw / nw : null; K.rAcc = acc(r); K.rT = tot(r); K.fAcc = acc(f); K.fT = tot(f); K.vAcc = acc(v); K.vT = tot(v);
  return K }
/* Werte eines Modells für die Stunden eines Fensters. F: { t:[ms], w, g, p, vis, sp, cl } → { wind, gust, precip, vis, spread, cl } wie in evalWin; fehlt eine Stunde → null */
function winOf(F, times) { if (!F || !Array.isArray(F.t) || !times || !times.length) return null; const ix = times.map(t => F.t.indexOf(t)); if (ix.some(i => i < 0)) return null;
  const col = k => ix.map(i => (F[k] || [])[i]), all = a => a.every(num) ? a : null, mx = k => { const a = all(col(k)); return a ? Math.max.apply(null, a) : null }, mn = k => { const a = all(col(k)); return a ? Math.min.apply(null, a) : null }, p = all(col('p'));
  return { wind: mx('w'), gust: mx('g'), precip: p ? p.reduce((a, b) => a + b, 0) : null, vis: mn('vis'), spread: mn('sp'), cl: mx('cl') } }
/* Güte eines Modells mit noch zu wenigen Vergleichen: das Mittel der schon geprüften Modelle am selben Ort (ohne geprüfte: d0). Ein fester guter Vorgabewert
   drängte sonst ausgerechnet das einzige geprüfte Modell hinaus (Test 27.12.2026: GFS im Emmental 7 %, weil es als erstes genug Vergleiche hatte) */
const norm = (L, ok, val, d0) => { const a = L.filter(ok).map(val); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : d0 };
const weights = L => { const kW = x => x.K.nw >= NMIN && x.K.mae != null, dW = norm(L, kW, x => x.K.mae, 0.3); return { wW: x => 1 / Math.pow(0.08 + (kW(x) ? x.K.mae : dW), 2),
  ev: (a, t) => { const k = x => x.K[t] >= EVMIN && x.K[a] != null, d = norm(L, k, x => x.K[a], 0.7); return x => Math.pow(k(x) ? x.K[a] : d, 4) + 0.02 } } };
/* Fairer Vergleich (27.12.2026): Strasi und alle Modelle an GENAU denselben Fällen – Strasi wird erst geprüft, seit es gelernt hat, die Modelle schon länger.
   P: { id: [Summe |ln|, n Wind, Treffer Regen, n, Treffer Nebel, n] } abklingend; F: { id: { w, p, vis, sp, cl } } mit «strasi» */
function paired(P, F, o) { P = P || {}; const ids = Object.keys(F); for (const id of ids) P[id] = (P[id] || [0, 0, 0, 0, 0, 0]).map(v => v * DECAY);
  if (num(o.w) && ids.every(id => num(F[id].w)) && Math.max(o.w, ids.reduce((a, id) => a + F[id].w, 0) / ids.length) >= 6) for (const id of ids) { P[id][0] += Math.abs(Math.log(Math.max(o.w, 2) / Math.max(F[id].w, 2))); P[id][1]++ }
  if (o.rain != null && ids.every(id => num(F[id].p))) for (const id of ids) { P[id][2] += fcRain(F[id]) === !!o.rain ? 1 : 0; P[id][3]++ }
  if ((o.fog != null || o.low != null) && ids.every(id => num(F[id].sp) || num(F[id].cl))) for (const id of ids) { P[id][4] += !!fcFog(F[id]) === !!(o.fog || o.low) ? 1 : 0; P[id][5]++ }
  for (const id of ids) P[id] = P[id].map(v => Math.round(v * 1000) / 1000); return P }
/* Sind sich die Modelle für dieses Fenster einig? (David 30.12.2026, aus seiner zweiten App.) mods wie bei apply; verglichen werden Bodenwind, Böen und trocken/nass.
   → null (weniger als zwei Modelle) oder { lv: 0 einig | 1 uneinig | 2 stark uneinig, n, dw, dg (Spanne km/h), wet (Modelle mit Niederschlag) }.
   Schwellen wie dort: einig bis 3 kt Wind und 5 kt Böen und gleich bei trocken/nass; stark ab 5 kt Wind, 8 kt Böen oder 0,3 mm bei nur einem Teil der Modelle. */
function agree(mods) { const W = (mods || []).map(x => x && x.win).filter(w => w && num(w.wind)); if (W.length < 2) return null;
  const sp = k => { const a = W.map(w => w[k]).filter(num); return a.length < 2 ? 0 : Math.max.apply(null, a) - Math.min.apply(null, a) }, dw = sp('wind'), dg = sp('gust'), P = W.map(w => w.precip).filter(num), wet = P.filter(p => p >= 0.1).length, mixed = wet > 0 && wet < P.length, pmax = P.length ? Math.max.apply(null, P) : 0;
  const lv = dw >= 5 * KT || dg >= 8 * KT || (mixed && pmax >= 0.3) ? 2 : dw > 3 * KT || dg > 5 * KT || mixed ? 1 : 0; return { lv, n: W.length, dw: Math.round(dw), dg: Math.round(dg), wet } }
/* ---- Eigene Strasi-Prognose für ein Fenster. mods: [{ id, name, win (winOf), K (combine für dieses Modell und diesen Vorlauf) }]
   Je Merkmal: Modellwert um den gelernten Fehler korrigieren, dann nach Güte gewichtet mitteln. → { v:{wind,…}, R:{wind:{best,bp,worst,wp},…}, n, learned } ---- */
function blend(mods) { const L = (mods || []).filter(x => x && x.win && x.K), out = { v: {}, R: {}, n: L.length, learned: L.some(x => x.K.n >= NMIN), cmp: L.length ? Math.round(L.reduce((a, x) => a + x.K.n, 0) / L.length) : 0 };
  if (L.length < 2 || !out.learned) return out;
  const mix = (key, val, wt, score, geo) => { const P = L.map(x => ({ x, v: val(x), w: wt(x), s: score(x) })).filter(o => num(o.v) && num(o.w)); if (P.length < 2) return;
    const W = P.reduce((a, o) => a + o.w, 0); out.v[key] = geo ? Math.exp(P.reduce((a, o) => a + o.w * Math.log(Math.max(o.v, 1)), 0) / W) : P.reduce((a, o) => a + o.w * o.v, 0) / W;
    const S = P.filter(o => o.s != null).sort((a, b) => b.w - a.w); if (S.length >= 2 && S[0].w > S[S.length - 1].w * 1.25) return { best: S[0].x.name, bp: S[0].s, worst: S[S.length - 1].x.name, wp: S[S.length - 1].s, share: Math.round(S[0].w / W * 100) }; return { n: P.length } };
  const { wW, ev } = weights(L), sW = x => x.K.nw >= NMIN && x.K.mae != null ? pct(Math.exp(x.K.mae) - 1) : null;
  const es = (a, t) => x => x.K[t] >= EVMIN && x.K[a] != null ? pct(x.K[a]) : null;
  const kf = (k, n, lo, hi) => cl(1 + (k - 1) * wgt(n), lo, hi);
  out.R.wind = mix('wind', x => num(x.win.wind) ? x.win.wind * (x.K.nw >= NMIN ? kf(x.K.kw, x.K.nw, 0.75, 1.35) : 1) : null, wW, sW);
  out.R.gust = mix('gust', x => num(x.win.gust) ? x.win.gust * (x.K.ng >= NMIN ? kf(x.K.kg, x.K.ng, 0.75, 1.35) : x.K.nw >= NMIN ? cl(1 + (x.K.kw - 1) * wgt(x.K.nw) * 0.5, 0.85, 1.2) : 1) : null, wW, sW);
  out.R.rain = mix('precip', x => num(x.win.precip) ? x.win.precip * (x.K.rainFA != null && x.K.rainN >= EVMIN ? cl(1 - x.K.rainFA * wgt(x.K.rainN) * 0.8, 0.2, 1) : 1) : null, ev('rAcc', 'rT'), es('rAcc', 'rT'));
  out.R.vis = mix('vis', x => num(x.win.vis) ? Math.min(x.win.vis * (x.K.nv >= NMIN ? kf(x.K.visR, x.K.nv, 0.5, 2.5) : 1), Math.max(x.win.vis, 30000)) : null, ev('vAcc', 'vT'), es('vAcc', 'vT'), true);
  out.R.fog = mix('spread', x => num(x.win.spread) ? x.win.spread + (x.K.ns >= NMIN ? cl(x.K.ds, -2, 3) * wgt(x.K.ns) : 0) : null, ev('fAcc', 'fT'), es('fAcc', 'fT'));
  mix('cl', x => num(x.win.cl) ? x.win.cl * (x.K.fogFA != null && x.K.fogN >= EVMIN ? cl(1 - x.K.fogFA * wgt(x.K.fogN) * 0.8, 0.2, 1) : 1) : null, ev('fAcc', 'fT'), es('fAcc', 'fT'));
  return out }
/* ---- Strasis Schluss in Zahlen (für den Bericht): je Merkmal das Gewicht jedes Modells, seine Güte und die Korrektur, die Strasi anbringt.
   mods: [{ id, name, K }] – dieselben Formeln wie blend(). → { wind:[{ id, name, share, score, corr }], gust, rain, vis, fog } (share und score in %, corr je nach Merkmal) ---- */
function explain(mods) { const L = (mods || []).filter(x => x && x.K && x.K.n >= NMIN), out = {}; if (L.length < 2) return null;
  const kf = (k, n, lo, hi) => cl(1 + (k - 1) * wgt(n), lo, hi), { wW, ev } = weights(L);
  const mk = (key, wt, score, corr) => { const W = L.reduce((a, x) => a + wt(x), 0); out[key] = L.map(x => ({ id: x.id, name: x.name, share: Math.round(wt(x) / W * 100), score: score(x), corr: corr(x) })).sort((a, b) => b.share - a.share) };
  mk('wind', wW, x => x.K.nw >= NMIN && x.K.mae != null ? pct(Math.exp(x.K.mae) - 1) : null, x => x.K.nw >= NMIN ? Math.round((kf(x.K.kw, x.K.nw, 0.75, 1.35) - 1) * 100) : 0);
  mk('gust', wW, x => x.K.nw >= NMIN && x.K.mae != null ? pct(Math.exp(x.K.mae) - 1) : null, x => Math.round(((x.K.ng >= NMIN ? kf(x.K.kg, x.K.ng, 0.75, 1.35) : x.K.nw >= NMIN ? cl(1 + (x.K.kw - 1) * wgt(x.K.nw) * 0.5, 0.85, 1.2) : 1) - 1) * 100));
  mk('rain', ev('rAcc', 'rT'), x => x.K.rT >= EVMIN && x.K.rAcc != null ? pct(x.K.rAcc) : null, x => x.K.rainFA != null && x.K.rainN >= EVMIN ? Math.round((cl(1 - x.K.rainFA * wgt(x.K.rainN) * 0.8, 0.2, 1) - 1) * 100) : 0);
  mk('vis', ev('vAcc', 'vT'), x => x.K.vT >= EVMIN && x.K.vAcc != null ? pct(x.K.vAcc) : null, x => x.K.nv >= NMIN ? Math.round((kf(x.K.visR, x.K.nv, 0.5, 2.5) - 1) * 100) : 0);
  mk('fog', ev('fAcc', 'fT'), x => x.K.fT >= EVMIN && x.K.fAcc != null ? pct(x.K.fAcc) : null, x => x.K.ns >= NMIN ? r1(cl(x.K.ds, -2, 3) * wgt(x.K.ns)) : 0);
  for (const o of out.fog) { const x = L.find(y => y.id === o.id); o.fa = x.K.fogFA != null && x.K.fogN >= EVMIN ? pct(x.K.fogFA) : null }
  for (const o of out.rain) { const x = L.find(y => y.id === o.id); o.fa = x.K.rainFA != null && x.K.rainN >= EVMIN ? pct(x.K.rainFA) : null }
  return out }
/* ---- Stufe je Merkmal mit den Grenzwerten des Piloten (wie judge() in core.js) ---- */
function crit(m, th) { const c = { wind: 0, gust: 0, rain: 0, vis: 0, fog: 0 };
  if (num(m.wind)) c.wind = m.wind > th.wNo ? 2 : m.wind > th.wGo ? 1 : 0; if (num(m.gust)) c.gust = m.gust > th.gNo ? 2 : m.gust > th.gGo ? 1 : 0;
  if (num(m.precip)) c.rain = m.precip > th.pNo ? 2 : m.precip > th.pGo ? 1 : 0; if (num(m.vis)) c.vis = m.vis < th.visNo * 1000 ? 2 : m.vis < th.visGo * 1000 ? 1 : 0;
  c.fog = !m.noFog && fogLv(m, th) ? 1 : 0; return c }
const wgt = n => n / (n + N0), pct = x => Math.round(x * 100), r1 = x => Math.round(x * 10) / 10;
/* Texte der Begründung in der Sprache des Nutzers (de, en, fr) */
const TX = {
  de: { name: ['grün', 'gelb', 'rot'], same: (c, w) => 'Strasi bestätigt die Modelle (' + c + ')' + (w ? ' – ' + w : ''), diff: (a, b, w) => 'Strasi sieht ' + a + ' statt ' + b + (w ? ': ' + w : ''), src: (n, l) => 'Abgleich mit ' + n + (n === 1 ? ' Station' : ' Stationen') + ' (' + l + ')',
    wind: (p, weaker, a, b) => 'Bodenwind: an den Stationen im Mittel ' + p + ' % ' + (weaker ? 'schwächer' : 'stärker') + ' als vorhergesagt – Strasi rechnet mit ' + a + ' statt ' + b + ' km/h', gust: (weaker, a, b) => 'Böen: gemessen im Mittel ' + (weaker ? 'schwächer' : 'stärker') + ' als vorhergesagt – Strasi rechnet mit ' + a + ' statt ' + b + ' km/h',
    rainFA: p => 'vorhergesagter Niederschlag blieb hier zuletzt in ' + p + ' % der Fälle aus', rainDry: n => 'aktuell melden ' + n + ' Stationen trocken, obwohl die Modelle jetzt Niederschlag zeigen', rainWet: (a, n) => 'Niederschlag: aktuell melden ' + a + ' von ' + n + ' Stationen Niederschlag, die Modelle zeigen keinen', rain: (t, a, b) => 'Niederschlag: ' + t + ' – Strasi rechnet mit ' + a + ' statt ' + b + ' mm',
    visB: better => 'die Sicht war zuletzt im Mittel ' + (better ? 'besser' : 'schlechter') + ' als vorhergesagt', visOk: n => 'aktuell melden alle ' + n + ' Stationen gute Sicht, die Modelle zeigen schlechte', visFog: (a, n) => 'Sicht: aktuell melden ' + a + ' von ' + n + ' Stationen Nebel oder tiefe Wolken, die Modelle zeigen gute Sicht', vis: (t, a, b) => 'Sicht: ' + t + ' – Strasi rechnet mit ' + a + ' statt ' + b + ' km',
    sp: (d, bigger) => 'der Taupunktabstand war gemessen im Mittel ' + d + ' °C ' + (bigger ? 'grösser' : 'kleiner') + ' als vorhergesagt', camFA: (p, n) => 'auf den Webcams der Gegend war bei ' + p + ' % der letzten ' + n + ' Nebelwarnungen kein Nebel zu sehen', fogFA: p => 'die Nebelwarnung der Modelle war hier zuletzt in ' + p + ' % der Fälle unnötig', fogNone: n => 'aktuell meldet keine der ' + n + ' Stationen Nebel oder tiefe Wolken', fogYes: (a, n) => 'aktuell melden ' + a + ' von ' + n + ' Stationen Nebel oder tiefe Wolken, die Modelle zeigen keine', fog: t => 'Nebel: ' + t,
    mdlW: (a, ap, b, bp) => a + ' lag hier zuletzt im Mittel ' + ap + ' % daneben, ' + b + ' ' + bp + ' % – Strasi gewichtet ' + a + ' stärker', mdl: (a, ap, b, bp) => a + ' traf hier zuletzt in ' + ap + ' % der Fälle, ' + b + ' nur in ' + bp + ' % – Strasi gewichtet ' + a + ' stärker', mix: n => 'Strasi-Mittel aus ' + n + ' Modellen, je um den gemessenen Fehler korrigiert',
    windB: (t, a, b) => 'Bodenwind: ' + t + ' und rechnet mit ' + a + ' statt ' + b + ' km/h', gustB: (t, a, b) => 'Böen: ' + t + ' und rechnet mit ' + a + ' statt ' + b + ' km/h', rainB: (t, a, b) => 'Niederschlag: ' + t + ' und rechnet mit ' + a + ' statt ' + b + ' mm', visBl: (t, a, b) => 'Sicht: ' + t + ' und rechnet mit ' + a + ' statt ' + b + ' km', fogB: (t, a, b) => 'Nebel: ' + t + ' und rechnet mit Taupunktabstand ' + a + ' statt ' + b + ' °C',
    learning: c => 'Strasi lernt noch: für diesen Vorlauf gibt es erst zu wenige Vergleiche mit den Stationen – vorerst wie die Modelle (' + c + ')', own: (n, d) => 'eigene Prognose aus ' + n + ' Modellen für Tag ' + d,
    cap: 'Gebirge, Webcams und fehlende Daten bleiben massgebend', lamp: 'Strasi-Ampel', stand: 'Stand', hint: 'Strasi rechnet eine eigene Prognose bis 3 Tage voraus: jedes Modell wird an den Messstationen geprüft, korrigiert und nach Trefferquote gewichtet. Die Modell-Ampel bleibt unverändert; die Entscheidung liegt bei dir.' },
  en: { name: ['green', 'yellow', 'red'], same: (c, w) => 'Strasi confirms the models (' + c + ')' + (w ? ' – ' + w : ''), diff: (a, b, w) => 'Strasi sees ' + a + ' instead of ' + b + (w ? ': ' + w : ''), src: (n, l) => 'Compared with ' + n + (n === 1 ? ' station' : ' stations') + ' (' + l + ')',
    wind: (p, weaker, a, b) => 'Surface wind: at the stations on average ' + p + ' % ' + (weaker ? 'weaker' : 'stronger') + ' than forecast – Strasi uses ' + a + ' instead of ' + b + ' km/h', gust: (weaker, a, b) => 'Gusts: measured on average ' + (weaker ? 'weaker' : 'stronger') + ' than forecast – Strasi uses ' + a + ' instead of ' + b + ' km/h',
    rainFA: p => 'forecast precipitation recently failed to arrive here in ' + p + ' % of cases', rainDry: n => n + ' stations currently report dry although the models show precipitation now', rainWet: (a, n) => 'Precipitation: ' + a + ' of ' + n + ' stations currently report precipitation, the models show none', rain: (t, a, b) => 'Precipitation: ' + t + ' – Strasi uses ' + a + ' instead of ' + b + ' mm',
    visB: better => 'visibility was recently ' + (better ? 'better' : 'worse') + ' than forecast on average', visOk: n => 'all ' + n + ' stations currently report good visibility, the models show poor', visFog: (a, n) => 'Visibility: ' + a + ' of ' + n + ' stations currently report fog or low cloud, the models show good visibility', vis: (t, a, b) => 'Visibility: ' + t + ' – Strasi uses ' + a + ' instead of ' + b + ' km',
    sp: (d, bigger) => 'the measured dew point spread was on average ' + d + ' °C ' + (bigger ? 'larger' : 'smaller') + ' than forecast', camFA: (p, n) => 'the webcams of the area showed no fog for ' + p + ' % of the last ' + n + ' fog warnings', fogFA: p => 'the fog warning of the models was recently unnecessary here in ' + p + ' % of cases', fogNone: n => 'none of the ' + n + ' stations currently reports fog or low cloud', fogYes: (a, n) => a + ' of ' + n + ' stations currently report fog or low cloud, the models show none', fog: t => 'Fog: ' + t,
    mdlW: (a, ap, b, bp) => a + ' was recently off by ' + ap + ' % on average here, ' + b + ' by ' + bp + ' % – Strasi weights ' + a + ' more', mdl: (a, ap, b, bp) => a + ' was recently right here in ' + ap + ' % of cases, ' + b + ' only in ' + bp + ' % – Strasi weights ' + a + ' more', mix: n => 'Strasi mean of ' + n + ' models, each corrected by its measured error',
    windB: (t, a, b) => 'Surface wind: ' + t + ' and uses ' + a + ' instead of ' + b + ' km/h', gustB: (t, a, b) => 'Gusts: ' + t + ' and uses ' + a + ' instead of ' + b + ' km/h', rainB: (t, a, b) => 'Precipitation: ' + t + ' and uses ' + a + ' instead of ' + b + ' mm', visBl: (t, a, b) => 'Visibility: ' + t + ' and uses ' + a + ' instead of ' + b + ' km', fogB: (t, a, b) => 'Fog: ' + t + ' and uses a dew point spread of ' + a + ' instead of ' + b + ' °C',
    learning: c => 'Strasi is still learning: too few comparisons with the stations for this lead time yet – for now same as the models (' + c + ')', own: (n, d) => 'own forecast from ' + n + ' models for day ' + d,
    cap: 'mountains, webcams and missing data remain decisive', lamp: 'Strasi light', stand: 'as of', hint: 'Strasi makes its own forecast up to 3 days ahead: each model is checked against weather stations, corrected and weighted by its hit rate. The model light stays unchanged; the decision is yours.' },
  fr: { name: ['vert', 'jaune', 'rouge'], same: (c, w) => 'Strasi confirme les modèles (' + c + ')' + (w ? ' – ' + w : ''), diff: (a, b, w) => 'Strasi voit ' + a + ' au lieu de ' + b + (w ? ' : ' + w : ''), src: (n, l) => 'Comparé avec ' + n + (n === 1 ? ' station' : ' stations') + ' (' + l + ')',
    wind: (p, weaker, a, b) => 'Vent au sol : aux stations en moyenne ' + p + ' % ' + (weaker ? 'plus faible' : 'plus fort') + ' que prévu – Strasi calcule avec ' + a + ' au lieu de ' + b + ' km/h', gust: (weaker, a, b) => 'Rafales : mesurées en moyenne ' + (weaker ? 'plus faibles' : 'plus fortes') + ' que prévu – Strasi calcule avec ' + a + ' au lieu de ' + b + ' km/h',
    rainFA: p => 'les précipitations prévues ne sont pas arrivées ici dans ' + p + ' % des cas récents', rainDry: n => n + ' stations signalent actuellement un temps sec alors que les modèles montrent des précipitations', rainWet: (a, n) => 'Précipitations : ' + a + ' stations sur ' + n + ' signalent actuellement des précipitations, les modèles n’en montrent pas', rain: (t, a, b) => 'Précipitations : ' + t + ' – Strasi calcule avec ' + a + ' au lieu de ' + b + ' mm',
    visB: better => 'la visibilité a été récemment ' + (better ? 'meilleure' : 'moins bonne') + ' que prévu en moyenne', visOk: n => 'les ' + n + ' stations signalent actuellement une bonne visibilité, les modèles en montrent une mauvaise', visFog: (a, n) => 'Visibilité : ' + a + ' stations sur ' + n + ' signalent actuellement du brouillard ou des nuages bas, les modèles montrent une bonne visibilité', vis: (t, a, b) => 'Visibilité : ' + t + ' – Strasi calcule avec ' + a + ' au lieu de ' + b + ' km',
    sp: (d, bigger) => 'l’écart au point de rosée mesuré était en moyenne ' + d + ' °C ' + (bigger ? 'plus grand' : 'plus petit') + ' que prévu', camFA: (p, n) => 'les webcams de la région ne montraient aucun brouillard pour ' + p + ' % des ' + n + ' dernières alertes brouillard', fogFA: p => 'l’alerte brouillard des modèles était récemment inutile ici dans ' + p + ' % des cas', fogNone: n => 'aucune des ' + n + ' stations ne signale actuellement de brouillard ou de nuages bas', fogYes: (a, n) => a + ' stations sur ' + n + ' signalent actuellement du brouillard ou des nuages bas, les modèles n’en montrent pas', fog: t => 'Brouillard : ' + t,
    mdlW: (a, ap, b, bp) => a + ' s’est récemment trompé ici de ' + ap + ' % en moyenne, ' + b + ' de ' + bp + ' % – Strasi pondère davantage ' + a, mdl: (a, ap, b, bp) => a + ' a eu raison ici dans ' + ap + ' % des cas récents, ' + b + ' seulement dans ' + bp + ' % – Strasi pondère davantage ' + a, mix: n => 'moyenne Strasi de ' + n + ' modèles, chacun corrigé de son erreur mesurée',
    windB: (t, a, b) => 'Vent au sol : ' + t + ' et calcule avec ' + a + ' au lieu de ' + b + ' km/h', gustB: (t, a, b) => 'Rafales : ' + t + ' et calcule avec ' + a + ' au lieu de ' + b + ' km/h', rainB: (t, a, b) => 'Précipitations : ' + t + ' et calcule avec ' + a + ' au lieu de ' + b + ' mm', visBl: (t, a, b) => 'Visibilité : ' + t + ' et calcule avec ' + a + ' au lieu de ' + b + ' km', fogB: (t, a, b) => 'Brouillard : ' + t + ' et calcule avec un écart au point de rosée de ' + a + ' au lieu de ' + b + ' °C',
    learning: c => 'Strasi apprend encore : trop peu de comparaisons avec les stations pour cette échéance – pour l’instant comme les modèles (' + c + ')', own: (n, d) => 'prévision propre à partir de ' + n + ' modèles pour le jour ' + d,
    cap: 'montagne, webcams et données manquantes restent déterminants', lamp: 'Feu Strasi', stand: 'état', hint: 'Strasi établit sa propre prévision jusqu’à 3 jours : chaque modèle est vérifié aux stations météo, corrigé et pondéré selon son taux de réussite. Le feu des modèles reste inchangé ; la décision t’appartient.' } };
/* ---- Fenster m (aus evalWin) neu bewerten. K = combine() der Stationen (für «was melden sie jetzt»), mods = Modelle mit Fensterwerten und Lernstand (blend),
   day = Vorlauf-Tag 1–3. judge = judge() aus core.js. → null (kein Strasi) oder { lv, base, same, learn, why[], txt, src, at } ---- */
function apply(m, th, K, judge, lang, mods, day) { if (!m || !K || !K.st || !K.st.length) return null;
  const T = TX[lang] || TX.de, why = [], near = num(m.start) && K.at && m.start - K.at < NOW_H * 3600000 && m.start - K.at > -3 * 3600000, N = K.now || {}, c0 = crit(m, th), R = {};
  const stn = K.st.slice(0, 3).map(s => s.n + ' ' + s.km + ' km').join(', '), Bl = blend(mods), s = Object.assign({}, m, Bl.v), m2 = Object.assign({}, s);
  /* Begründung der eigenen Prognose je Merkmal */
  const say = (r, w) => !r ? null : r.best ? (w ? T.mdlW(r.best, r.bp, r.worst, r.wp) : T.mdl(r.best, r.bp, r.worst, r.wp)) : T.mix(r.n), B = Bl.R, ch = (a, b) => num(a) && num(b) && Math.abs(a - b) > 1e-9;
  if (B.wind && ch(s.wind, m.wind)) R.wind = T.windB(say(B.wind, 1), Math.round(s.wind), Math.round(m.wind));
  if (B.gust && ch(s.gust, m.gust)) R.gust = T.gustB(say(B.gust, 1), Math.round(s.gust), Math.round(m.gust));
  if (B.rain && ch(s.precip, m.precip)) R.rain = T.rainB(say(B.rain), s.precip.toFixed(1), m.precip.toFixed(1));
  if (B.vis && ch(s.vis, m.vis)) R.vis = T.visBl(say(B.vis), r1(s.vis / 1000), r1(m.vis / 1000));
  if (B.fog && ch(s.spread, m.spread)) R.fog = T.fogB(say(B.fog), r1(s.spread), r1(m.spread));
  /* was die Stationen JETZT melden (nur für Fenster in den nächsten Stunden) */
  if (near && N.nR >= 2 && num(s.precip)) { if (N.mRain >= 2 && N.wet === 0 && s.precip > 0) { m2.precip = s.precip * 0.5; R.rain = T.rain(T.rainDry(N.dry), m2.precip.toFixed(1), m.precip.toFixed(1)) }
    else if (N.wet >= 1 && N.mRain === 0 && s.precip <= th.pGo) { m2.precip = th.pGo + 0.1; R.rain = T.rainWet(N.wet, N.nR) } }
  if (near && N.nF >= 2) {
    if (num(s.vis)) { if (N.mVisLow >= 2 && N.visOk === N.nF) { m2.vis = Math.min(s.vis * 1.8, Math.max(s.vis, 30000)); R.vis = T.vis(T.visOk(N.nF), r1(m2.vis / 1000), r1(m.vis / 1000)) }
      else if (N.foggy >= 2 && N.mFog === 0 && N.mVisLow === 0 && s.vis >= th.visGo * 1000) { m2.vis = th.visGo * 1000 - 100; R.vis = T.visFog(N.foggy, N.nF) } }
    if (N.mFog >= 2 && N.foggy === 0) { if (num(s.spread)) m2.spread = s.spread + 0.8; if (num(s.cl)) m2.cl = s.cl * 0.6; R.fog = T.fog(T.fogNone(N.nF)) }
    else if (N.foggy >= 2 && N.mFog === 0) { m2.cl = Math.max(num(s.cl) ? s.cl : 0, 85); m2.spread = num(s.spread) ? Math.min(s.spread, th.spread - 0.1) : s.spread; R.fog = T.fog(T.fogYes(N.foggy, N.nF)) } }
  /* Webcams der Gegend (K.cam aus /api/camfog): war die Nebelwarnung des Modells hier zuletzt meist unnötig, rechnet Strasi mit weniger Nebel –
     erst ab CAMMIN Vergleichen, ab 60 % unnötig, und nie, wenn Stationen jetzt Nebel melden.
     In der App steckt das schon in der Nebelregel selbst (m.fogK, core.js fogRule) – dann hier nicht noch einmal. */
  { const C = K.cam, n = C && Array.isArray(C.f) ? C.f[0] + C.f[1] : 0, fa = n > 0 ? C.f[1] / n : 0;
    if (!m.fogK && n >= CAMMIN && fa >= 0.6 && c0.fog && !(near && N.foggy >= 1)) { const k = fa * wgt(n); if (num(m2.spread)) m2.spread = m2.spread + 1.5 * k; if (num(m2.cl)) m2.cl = m2.cl * (1 - 0.5 * k); if (!R.fog) R.fog = T.fog(T.camFA(pct(fa), Math.round(n))) } }
  /* neu bewerten: gleiche Regeln, gleiche Grenzwerte */
  const j = judge(m2, th), c1 = crit(m2, th);
  for (const k of ['wind', 'gust', 'rain', 'vis', 'fog']) if (c1[k] !== c0[k] && R[k]) why.push(R[k]);
  const base = judge(m, th).lv, learn = !(Bl.learned && Bl.n >= 2), out = { lv: j.lv, base, why, learn, cmp: Bl.cmp, src: T.src(K.st.length, stn) + (learn ? '' : ' · ' + T.own(Bl.n, day || 1)), at: K.at, c0, c1, v: { wind: m2.wind, gust: m2.gust, precip: m2.precip, vis: m2.vis, spread: m2.spread, cl: m2.cl }, lang: TX[lang] ? lang : 'de' };
  return text(out) }
/* Text neu setzen (auch nachdem Gebirge oder Webcams die Stufe angehoben haben: out.cap) */
function text(o) { const T = TX[o.lang] || TX.de, w = o.why.concat(o.cap ? [T.cap] : []).join('. '); o.same = o.lv === o.base; o.txt = o.same ? (o.learn && !w ? T.learning(T.name[o.lv]) : T.same(T.name[o.lv], w)) : T.diff(T.name[o.lv], T.name[o.base], w); o.lamp = T.lamp; o.stand = T.stand; o.hint = T.hint; return o }
const API = { MODELS, LEADS, FC_H, NMIN, bucketOf, winOf, blend, explain, paired, KT, DECAY, N0, EU, inEU, TILE, tileOf, dist, visM, obsOf, S0, learn, combine, crit, apply, agree, text, TX, fcRain, fcFog, fcVis, fogLv, CAMMIN };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BWSWX = API;
})(typeof window !== 'undefined' ? window : globalThis);
