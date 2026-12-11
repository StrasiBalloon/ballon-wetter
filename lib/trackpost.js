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
/* o: { ride, stats, post, ana, before, after, total:{ flights, seg }, link, donate, vorname } → { subject, text, html, parts } */
export function buildMail(o) {
  const r = o.ride, S = o.stats, P = o.post || {}, gas = r.type === 'gas', A = o.ana, sec = [];
  const subject = 'Deine Fahrt vom ' + (S ? day(S.t0) : day(r.t0)) + ' – Zusammenfassung';
  sec.push(['Hallo ' + (o.vorname || ''), ['danke, dass du mit Balloon Manager live gefahren bist. Hier ist die Zusammenfassung deiner ' + (gas ? 'Gasballonfahrt' : 'Heissluftballonfahrt') + ' «' + r.title + '».']]);
  if (S) sec.push(['Eckdaten', ['Start: ' + dt(S.t0) + ' bei ' + area(S.p0) + (r.site ? ' (' + r.site + ')' : ''), 'Landung: ' + dt(S.t1) + ' bei ' + area(S.p1), 'Fahrzeit: ' + hm(S.dur) + ' · Strecke: ' + nf(S.dist, 1) + ' km',
    'Höhe: max. ' + nf(S.maxA) + ' m, im Mittel ' + nf(S.meanA) + ' m ü. M.', 'Fahrt über Grund: im Mittel ' + nf(S.vMean, 1) + ' km/h' + (S.vMax != null ? ', max. ' + nf(S.vMax, 1) + ' km/h' : ''),
    'Steigen/Sinken: ' + (S.up != null ? '+' + nf(S.up, 1) + ' / ' + nf(S.dn, 1) + ' m/s' : 'nicht berechenbar')].concat(gas ? ['Ballast: Restballast ' + (r.rb != null ? nf(r.rb) + ' kg' : '–') + ', ' + (r.drops || []).length + ' Abwürfe' + ((r.drops || []).length ? ' (' + nf(r.drops.reduce((s, d) => s + (d.kg || 0), 0)) + ' kg)' : '')] : [])]);
  { const L = [], ld = P.land || {}; if (A && A.src) L.push('Planung: ' + (A.src.kind === 'saved' ? 'gespeicherte Fahrt' : A.src.kind === 'plan' ? 'Plan aus dem Fahrtdetail' : 'neu gerechnet ab dem Start'));
    if (o.cross != null) L.push('Grösste Abweichung von der geplanten Bahn: ' + nf(o.cross, 1) + ' km');
    const ids = Object.keys(ld); if (ids.length) for (const id of ids) L.push('Landeort ' + (MN[id] || id) + ' mit deinem Steuerplan: ' + nf(ld[id], 1) + ' km neben der echten Landung'); else L.push('Landeort gegen Prognose: nicht berechenbar (keine Modellbahnen vorhanden)');
    sec.push(['Soll gegen Ist', L]) }
  { const L = [], ids = Object.keys(P.mods || {}).filter(id => P.mods[id].n);
    if (!ids.length) L.push('Wind gegen Modell: nicht berechenbar (zu wenige ruhige Messungen oder keine Modelldaten).');
    else { for (const id of ids) { const m = P.mods[id]; L.push((MN[id] || id) + ': mittlerer Windfehler ' + nf(m.ve, 1) + ' km/h, Richtung ' + (m.dd == null ? '–' : (m.dd > 0 ? '+' : '') + nf(m.dd) + '°') + ', Stärke ' + (m.k == null ? '–' : (m.k >= 1 ? '+' : '−') + nf(Math.abs(m.k - 1) * 100) + ' %') + ', Treffer ' + pc(m.hit) + ' (' + m.n + ' Messungen)') }
      if (P.best) L.push('Am besten lag: ' + (MN[P.best] || P.best) + '.');
      for (const b of P.bands || []) L.push('Höhenband ' + b.b[0] + '–' + b.b[1] + ' m: Windfehler ' + nf(b.ve, 1) + ' km/h, Richtung ' + (b.dd == null ? '–' : (b.dd > 0 ? '+' : '') + nf(b.dd) + '°') + ' (' + b.n + ')') }
    sec.push(['Wind gemessen gegen Modell', L]) }
  { const L = [], bf = o.before, af = o.after, n = (P.n || 0);
    L.push('Verwertbare ruhige Messungen dieser Fahrt: ' + n + (o.seg != null ? ', davon ' + o.seg + ' Abschnitte im Lerneintrag' : '') + '.');
    if (o.total) L.push('Deine Fahrt ist Fahrt ' + o.total.flights + ' in der Lernbasis; sie bringt ' + (o.seg || 0) + ' von insgesamt ' + o.total.seg + ' Abschnitten.');
    if (bf && af && af.share && Object.keys(af.share).length) { const ch = FM.filter(id => af.share[id] != null).map(id => (MN[id]) + ' ' + pc(bf.share && bf.share[id] != null ? bf.share[id] : 1 / Object.keys(af.share).length) + ' → ' + pc(af.share[id])); L.push('Gewichte der Modelle im Strasi-Mischfeld durch diese Fahrt: ' + ch.join(', ') + '.');
      const veB = FM.reduce((s, id) => s + ((bf.share && bf.share[id] != null ? bf.share[id] : 1 / FM.length) * ((P.mods || {})[id] ? P.mods[id].ve || 0 : 0)), 0), veA = FM.reduce((s, id) => s + ((af.share[id] || 0) * ((P.mods || {})[id] ? P.mods[id].ve || 0 : 0)), 0);
      if (veB > 0 && veA > 0) L.push('Mittlerer Windfehler auf genau dieser Fahrt, geschätzt aus den Fehlern je Modell: vorher ' + nf(veB, 1) + ' km/h, mit den neuen Gewichten ' + nf(veA, 1) + ' km/h.');
      else L.push('Vorher/Nachher-Vergleich des Windfehlers: nicht berechenbar.');
      if (!af.use) { const fl = Math.max(0, 2 - (af.flights || 0)), sg = Math.max(0, 90 - (af.n || 0)); L.push('Das Strasi-Modell nutzt diese Gewichte noch nicht: es braucht noch ' + (fl ? fl + (fl === 1 ? ' Fahrt' : ' Fahrten') : '') + (fl && sg ? ' und ' : '') + (sg ? sg + ' Abschnitte' : '') + ' (Mindestmenge, damit es nicht aus Zufällen lernt).') }
      else L.push('Die Gewichte werden beim nächsten wöchentlichen Lauf im Strasi-Modell angewandt.') }
    else L.push('Gewichtsverschiebung: nicht berechenbar (keine Modellvergleiche aus dieser Fahrt).');
    sec.push(['So hat deine Fahrt das Strasi-Modell verbessert', L]) }
  sec.push(['Fahrt ansehen', [o.link + ' (nach der Anmeldung, nur lesend)']]);
  sec.push(['Danke', ['Herzlichen Dank fürs Mitfahren und dass du mit deiner Spur das Strasi-Modell für alle besser machst.']]);
  if (o.donate) sec.push(['Unterstützen', ['Balloon Manager kannst du jederzeit freiwillig per PayPal unterstützen – eine freiwillige Spende, ohne Gegenleistung und ohne Abo:', o.donate]]);
  const text = sec.map(([h, L]) => (h.startsWith('Hallo') ? h + '\n\n' : h + '\n' + '-'.repeat(h.length) + '\n') + L.map(x => (h.startsWith('Hallo') || h === 'Danke' || h === 'Unterstützen' || h === 'Fahrt ansehen' ? '' : '· ') + x).join('\n')).join('\n\n') + '\n\nBalloon Manager\n';
  const link = s => esc(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#008bd2">$1</a>');
  const html = '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f2f6fa;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#13263a">' +
    '<div style="max-width:560px;margin:0 auto;padding:16px"><div style="background:#003a75;color:#fff;border-radius:12px 12px 0 0;padding:14px 18px;font-weight:700;font-size:18px">Balloon Manager</div><div style="background:#fff;border-radius:0 0 12px 12px;padding:16px 18px;font-size:15px;line-height:1.5">' +
    sec.map(([h, L]) => h.startsWith('Hallo') ? '<p>' + esc(h) + '</p>' + L.map(x => '<p>' + link(x) + '</p>').join('') : '<h3 style="color:#003a75;font-size:16px;margin:18px 0 6px">' + esc(h) + '</h3>' + (['Danke', 'Unterstützen', 'Fahrt ansehen'].includes(h) ? L.map(x => '<p style="margin:4px 0">' + link(x) + '</p>').join('') : '<ul style="padding-left:18px;margin:0">' + L.map(x => '<li style="margin:3px 0">' + link(x) + '</li>').join('') + '</ul>')).join('') +
    '</div><p style="font-size:12px;color:#5d6b7a;text-align:center">Diese Mail geht nur an dich als Pilot dieser Fahrt.</p></div></body></html>';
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
