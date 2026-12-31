/* Nebelregel (David 29.12.2026): Nebel-Gelb kam zu oft. Geprüft wird
   A die neue Regel (Bodennebel nur bei schwachem Wind, Hochnebel nur bei tiefer Decke MIT kleinem Taupunktabstand), gleich in core.js und strasiwx-calc.js;
   B klare Webcams am Fahrtag heben die Nebelwarnung des Modells auf (m.noFog), Niederschlag-Sicht bleibt;
   C die gespeicherte alte Vorgabe 1,5 °C wird einmal auf 1,0 °C gesetzt, ein eigener Wert bleibt;
   D /api/camfog zählt Modell gegen Webcams je Gegend (nur angemeldet, höchstens einmal je Stunde);
   E Strasi rechnet mit weniger Nebel, wenn die Warnung hier zuletzt meist unnötig war.
   Aufruf: node test/t_nebelregel.mjs */
import { createRequire } from 'node:module'; import crypto from 'node:crypto';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), C = require(R + 'strasiwx-calc.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B, th = B.thFix(null);
const base = { wind: 5, gust: 8, precip: 0, vis: 20000, cape: 0, spread: 5, cl: 10 }, J = o => B.judge(Object.assign({}, base, o), th), fog = r => r.why.filter(x => /ebel/.test(x));
/* ---------- A Regel ---------- */
ok(th.spread === 1 && B.TH0.spread === 1, 'Vorgabe Taupunktabstand 1,0 °C (vorher 1,5)');
ok(J({ spread: 1.2 }).lv === 0, 'Taupunktabstand 1,2 °C, ruhig, keine tiefe Decke: grün (vorher gelb)');
ok(J({ spread: 0.6 }).lv === 1 && /Nebelgefahr \(Taupunktabstand 0\.6/.test(fog(J({ spread: 0.6 }))[0]), 'Taupunktabstand 0,6 °C bei schwachem Wind: gelb «Nebelgefahr»');
ok(J({ spread: 0.6, wind: 13 }).lv === 0, 'Taupunktabstand 0,6 °C bei 13 km/h Wind: kein Bodennebel, grün');
ok(J({ spread: 4, cl: 95 }).lv === 0, 'tiefe Wolken 95 %, Taupunktabstand 4 °C (Decke rund 500 m): kein Nebel, grün (vorher gelb)');
ok(J({ spread: 2.4, cl: 95 }).lv === 1 && /Hochnebel möglich \(tiefe Wolken 95 %, Basis rund 300 m/.test(fog(J({ spread: 2.4, cl: 95 }))[0]), 'tiefe Wolken 95 %, Taupunktabstand 2,4 °C: gelb «Hochnebel möglich, Basis rund 300 m»');
ok(J({ spread: 0.5, cl: 95, wind: 13 }).lv === 1, 'tiefe Decke mit kleinem Taupunktabstand bleibt gelb, auch mit Wind');
ok(J({ spread: null, cl: 95 }).lv === 1 && fog(J({ spread: null, cl: 95 })).length === 1, 'tiefe Decke ohne Taupunktabstand: bleibt gelb (unbekannt ist nie frei)');
ok(J({ vis: 1000 }).lv === 2 && J({ vis: 4000 }).lv === 1, 'Sicht des Modells unverändert: unter 1,5 km rot, unter 5 km gelb');
{ let dif = 0, cnt = 0; for (const sp of [null, 0, 0.5, 0.99, 1, 1.5, 2.9, 3, 4]) for (const cl of [null, 0, 79, 80, 100]) for (const w of [null, 0, 12, 12.1, 20]) for (const lim of [1, 1.5, 2]) { cnt++; const m = { spread: sp, cl, wind: w }, t = { spread: lim }; if (!!B.fogRule(m, t) !== !!C.fogLv(m, t)) dif++; if (!!C.fogLv(m, t) !== !!C.crit(m, Object.assign({}, th, t)).fog) dif++ }
  ok(dif === 0, 'core.js und strasiwx-calc.js urteilen gleich (' + cnt + ' Fälle)') }
ok(C.fcFog({ sp: 1.2, cl: 10, w: 5 }) === false && C.fcFog({ sp: 0.5, cl: 10, w: 5 }) === true && C.fcFog({ sp: 4, cl: 95, w: 5 }) === false, 'Strasi lernt mit derselben Regel (was als «Nebel vorhergesagt» zählt)');
/* ---------- B klare Webcams ---------- */
{ const m = Object.assign({}, base, { spread: 0.3, cl: 95, vis: 800, noFog: true }), r = B.judge(m, th);
  ok(r.lv === 0 && !r.why.length, 'Webcams klar (noFog): Nebel, Hochnebel und Nebel-Sicht des Modells entfallen – grün');
  const r2 = B.judge(Object.assign({}, m, { precip: 0.2 }), th); ok(r2.lv >= 1 && r2.why.some(x => /Sicht/.test(x)) && !fog(r2).length, 'mit Niederschlag bleibt die Sichtwarnung (schlechte Sicht kommt dann nicht vom Nebel)');
  const r3 = B.judge(Object.assign({}, m, { gust: 40 }), th); ok(r3.lv === 2, 'alles andere bleibt: Böen 40 km/h rot');
  ok(C.crit(m, th).fog === 0, 'Strasi: bei klaren Webcams ebenfalls kein Nebel') }
/* ---------- C gespeicherte Grenzwerte ---------- */
ok(B.thFix({ spread: 1.5, wGo: 10 }).spread === 1 && B.thFix({ spread: 1.5, wGo: 10 }).wGo === 10 && B.thFix({ spread: 1.5 }).fv === 4, 'gespeicherte alte Vorgabe 1,5 °C → 1,0 °C, übrige Werte bleiben');
ok(B.thFix({ spread: 2 }).spread === 2 && B.thFix({ spread: 1.5, fv: 2 }).spread === 1.5, 'eigener Wert bleibt; nach der Umstellung selbst gewählte 1,5 °C bleiben');
/* ---------- D /api/camfog ---------- */
{ const A = await import(R + 'lib/auth.js'), F = await import(R + 'functions/api/camfog.js'), store = new Map();
  const CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) } };
  const ENV = { CACHE, AUTH: 'on', SESSION_SECRET: crypto.randomBytes(16).toString('hex') };
  await CACHE.put('u:pilot@example.org', JSON.stringify({ email: 'pilot@example.org', vorname: 'P', name: 'Q', pv: 0, ver: true }));
  const CK = (await A.makeCookie(ENV, { email: 'pilot@example.org', pv: 0 })).split(';')[0], H = 'https://dev.balloonmanager.com/api/camfog';
  const post = (b, ck = CK) => F.onRequestPost({ env: ENV, request: new Request(H, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, ck ? { cookie: ck } : {}), body: JSON.stringify(b) }) });
  const get = (q, ck = CK) => F.onRequestGet({ env: ENV, request: new Request(H + q, { headers: ck ? { cookie: ck } : {} }) });
  ok((await post({ lat: 47, lon: 7.7, mf: 1, of: 0 }, null)).status === 401 && (await get('?lat=47&lon=7.7', null)).status === 401, 'ohne Anmeldung: 401');
  ok((await post({ lat: 47, lon: 7.7, mf: 2, of: 0 })).status === 400 && (await post({ lat: 'x', lon: 7.7, mf: 1, of: 0 })).status === 400 && (await get('?lat=47')).status === 400, 'ungültige Angaben: 400');
  let r = await (await post({ lat: 47.02, lon: 7.71, mf: 1, of: 0 })).json(); ok(r.ok && r.f.join() === '0,1,0,0' && r.n === 1, 'Modell Nebel, Webcams klar: als unnötige Warnung gezählt');
  r = await (await post({ lat: 47.04, lon: 7.69, mf: 1, of: 0 })).json(); ok(r.dup && !r.ok && r.f.join() === '0,1,0,0', 'gleiches Feld in derselben Stunde: nicht doppelt gezählt');
  ok([...store.keys()].filter(k => /^camfog:/.test(k)).join() === 'camfog:47.0,7.7' && !/pilot|example/.test(store.get('camfog:47.0,7.7')), 'gespeichert wird nur die Zählung je Feld von 0,1° – kein Nutzer, kein Bild');
  const real = Date.now; let h = 1; try { for (const [mf, of] of [[1, 0], [1, 1], [0, 1], [1, 0]]) { Date.now = () => real() + (h++) * 3600e3; await post({ lat: 47, lon: 7.7, mf, of }) } } finally { Date.now = real }
  r = await (await get('?lat=47.01&lon=7.72')).json(); ok(r.f[1] > 2.7 && r.f[1] < 3 && r.f[0] > 0.9 && r.f[2] > 0.9 && r.n > 3.6 && r.n < 4, 'weitere Stunden: gezählt und abklingend (' + JSON.stringify(r) + ')');
  r = await (await get('?lat=10&lon=10')).json(); ok(r.f.join() === '0,0,0,0' && r.n === 0, 'Gegend ohne Vergleiche: leer') }
/* ---------- F die App lernt selbst: Nebelregel mit dem Lernstand der Webcams (fogK) ---------- */
{ ok(B.fogK({ f: [0, 4, 0, 0] }) === null && B.fogK({ f: [8, 4, 0, 0] }) === null && B.fogK(null) === null, 'zu wenige Vergleiche (4) oder Warnung meist berechtigt (8 von 12): nichts gelernt');
  const L = B.fogK({ f: [1, 11, 0, 0] }); ok(L && L.p === 92 && L.n === 12 && L.k > 0.45 && L.k < 0.47, '11 von 12 Warnungen unnötig: gelernt, Anteil ' + (L && L.k.toFixed(2)));
  ok(J({ spread: 0.7 }).lv === 1 && J({ spread: 0.7, fogK: L.k }).lv === 0, 'Taupunktabstand 0,7 °C: ohne Gelerntes gelb, mit Gelerntem grün');
  ok(J({ spread: 2.4, cl: 95, fogK: L.k }).lv === 0, 'Hochnebel-Warnung (95 %, 2,4 °C) entfällt mit Gelerntem');
  ok(J({ spread: 0.1, fogK: L.k }).lv === 1 && J({ spread: 0.2, cl: 100, fogK: 0.5 }).lv === 1 && B.fogK({ f: [0, 500, 0, 0] }).k === 0.5 && J({ vis: 800, fogK: 0.5 }).lv === 2, 'begrenzt: klarer Nebelfall bleibt gelb, Sicht des Modells bleibt');
  ok(!!B.fogRule({ spread: 0.7, wind: 3, fogK: L.k }, th, true) && !B.fogRule({ spread: 0.7, wind: 3, fogK: L.k }, th), 'für das Weiterlernen zählt, was das Modell ohne Gelerntes sagt');
  let dif = 0; for (const sp of [null, 0, 0.3, 0.7, 1.2, 2.5]) for (const cl of [null, 50, 90, 100]) for (const k of [0, 0.3, 0.46, 1]) { const m = { spread: sp, cl, wind: 4, fogK: k }; if (!!B.fogRule(m, th) !== !!C.fogLv(m, th)) dif++ } ok(dif === 0, 'Strasi rechnet mit Gelerntem gleich wie die App');
  const S = { daily: { time: ['2026-12-29'], sunrise: ['2026-12-29T08:15'], sunset: ['2026-12-29T16:45'] }, hIdx: {}, t: [], h: { temperature_2m: [], dew_point_2m: [], wind_speed_10m: [], wind_gusts_10m: [], precipitation: [], visibility: [], cape: [], cloud_cover_low: [], cloud_cover: [], wind_direction_10m: [] } };
  for (let h = 0; h < 24; h++) { S.hIdx['2026-12-29T' + String(h).padStart(2, '0') + ':00'] = h; S.t.push(Date.UTC(2026, 11, 29, h - 1)); S.h.temperature_2m.push(1); S.h.dew_point_2m.push(0.3); S.h.wind_speed_10m.push(4); S.h.wind_gusts_10m.push(8); S.h.precipitation.push(0); S.h.visibility.push(20000); S.h.cape.push(0); S.h.cloud_cover_low.push(10); S.h.cloud_cover.push(10); S.h.wind_direction_10m.push(200) }
  const now = Date.UTC(2026, 11, 28, 12); let e = B.evalWin(S, 0, 'am', th, now); ok(e && e.lv === 1 && e.fogM && !e.camL, 'Fenster ohne Lernstand: gelb wegen Nebel');
  B.camFog = () => ({ f: [1, 11, 0, 0] }); e = B.evalWin(S, 0, 'am', th, now); ok(e.lv === 0 && e.fogM === true && e.camL && e.camL.p === 92, 'Fenster mit Lernstand der Gegend: grün, Modellaussage bleibt für den Abgleich erhalten'); delete B.camFog }
/* ---------- E Strasi ---------- */
{ const at = Date.UTC(2026, 11, 25, 15), K0 = () => C.combine([{ id: 'a', name: 'A', km: 5 }, { id: 'b', name: 'B', km: 9 }], at), m = Object.assign({}, base, { start: at + 30 * 3600e3, spread: 0.7, cl: 20 });
  let K = K0(), r = C.apply(m, th, K, B.judge, 'de', [], 2); ok(r.base === 1 && r.lv === 1, 'ohne Webcam-Lernstand: Strasi wie das Modell (gelb)');
  K = K0(); K.cam = { f: [0, 4, 0, 0] }; r = C.apply(m, th, K, B.judge, 'de', [], 2); ok(r.lv === 1, 'erst 4 Vergleiche: noch keine Wirkung');
  K = K0(); K.cam = { f: [1, 11, 0, 0] }; r = C.apply(m, th, K, B.judge, 'de', [], 2);
  ok(r.lv === 0 && r.base === 1 && /auf den Webcams der Gegend war bei 92 % der letzten 12 Nebelwarnungen kein Nebel zu sehen/.test(r.txt), 'Warnung hier 11 von 12 Mal unnötig: Strasi grün statt gelb, mit Begründung (' + r.txt.slice(0, 110) + ')');
  K = K0(); K.cam = { f: [8, 4, 0, 0] }; r = C.apply(m, th, K, B.judge, 'de', [], 2); ok(r.lv === 1, 'Warnung traf meist zu (8 von 12): keine Wirkung');
  K = K0(); K.cam = { f: [1, 11, 0, 0] }; r = C.apply(Object.assign({}, m, { spread: 0.1 }), th, K, B.judge, 'de', [], 2); ok(r.lv === 1, 'begrenzt: sehr kleiner Taupunktabstand bleibt gelb');
  ok(/webcams of the area/.test(C.TX.en.camFA(90, 12)) && /webcams de la région/.test(C.TX.fr.camFA(90, 12)), 'Begründung auch englisch und französisch') }
console.log(bad ? bad + ' von ' + n + ' FEHLER' : 'alle ' + n + ' Tests zur Nebelregel bestanden'); process.exit(bad ? 1 : 0);
