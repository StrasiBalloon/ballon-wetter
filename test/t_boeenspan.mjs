/* Böen in der Planung (David 29.12.2026): die Ampel sah bisher nur die Startstunde bzw. die drei Stunden des Fensters.
   A gustSpan: Wind und Böen nach dem Start bis zur Landung (Bodenprognose des Startplatzes) – nur wenn sie zunehmen und über dem Grenzwert liegen;
   B Morgenfenster der Region: nehmen die Böen in der Stunde nach dem Fenster zu, wird es gelb «früh starten» – an jedem Planungstag, nicht erst am Fahrtag.
   Aufruf: node test/t_boeenspan.mjs */
import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B, th = B.thFix(null), H = 3600e3;
const mk = (day, gust, wind) => { const S = { tz: 'UTC', daily: { time: [day], sunrise: [day + 'T07:00'], sunset: [day + 'T16:00'] }, hIdx: {}, t: [], h: { temperature_2m: [], dew_point_2m: [], wind_speed_10m: [], wind_gusts_10m: [], precipitation: [], visibility: [], cape: [], cloud_cover_low: [], cloud_cover: [], wind_direction_10m: [] } };
  for (let h = 0; h < 24; h++) { S.hIdx[day + 'T' + String(h).padStart(2, '0') + ':00'] = h; S.t.push(Date.parse(day + 'T00:00:00Z') + h * H); S.h.temperature_2m.push(8); S.h.dew_point_2m.push(2); S.h.wind_speed_10m.push(wind(h)); S.h.wind_gusts_10m.push(gust(h)); S.h.precipitation.push(0); S.h.visibility.push(30000); S.h.cape.push(0); S.h.cloud_cover_low.push(0); S.h.cloud_cover.push(0); S.h.wind_direction_10m.push(240) } return S };
const day = '2027-01-04', t = h => Date.parse(day + 'T00:00:00Z') + h * H;
/* Böen steigen bis Mittag: 7–9 Uhr 12, 10 Uhr 26, 11 Uhr 35, 12 Uhr 40 km/h */
const S = mk(day, h => h <= 9 ? 12 : h === 10 ? 26 : h === 11 ? 35 : 40, h => h <= 9 ? 6 : 10);
/* ---------- A ---------- */
ok(B.gustSpan(S, t(7), t(8.5), th) === null, 'Fahrt 7–8.30 Uhr: Böen bleiben klein – nichts');
{ const g = B.gustSpan(S, t(8), t(10), th); ok(g && g.lv === 1 && Math.round(g.gust) === 26 && g.t === t(10) && /^Bis zur Landung Böen 26 km\/h um 10:00 \(Prognose am Startplatz\)$/.test(g.txt), 'Fahrt 8–10 Uhr: gelb, «Bis zur Landung Böen 26 km/h um 10:00» (' + (g && g.txt) + ')') }
{ const g = B.gustSpan(S, t(9), t(10.5), th); ok(g && g.lv === 2 && Math.round(g.gust) === 35, 'Fahrt 9–10.30 Uhr: Landung in 35 km/h Böen – rot'); ok(B.gustSpan(S, t(9), t(10.5), th, 1).lv === 1, 'lange Fahrt (cap): höchstens gelb, weil der Landeort weit weg liegt') }
ok(B.evalHour(S, t(9), th).lv === 0, 'Gegenprobe: die Startstunde allein war grün');
{ const D = mk(day, h => h <= 8 ? 40 : 30, () => 6); ok(B.gustSpan(D, t(8), t(10), th) === null, 'Böen nehmen nach dem Start ab: kein zweiter Hinweis (der Start selbst ist schon rot)') }
{ const Wd = mk(day, () => 10, h => h <= 8 ? 6 : 24), g = B.gustSpan(Wd, t(8), t(10), th); ok(g && g.lv === 2 && /Bodenwind 24 km\/h/.test(g.txt), 'auch der Bodenwind zählt: ' + (g && g.txt)) }
ok(B.gustSpan(null, t(8), t(10), th) === null && B.gustSpan(S, t(8), t(8), th) === null && B.gustSpan(S, t(30), t(32), th) === null, 'ohne Daten, ohne Dauer oder ausserhalb der Prognose: nichts (kein Absturz)');
/* ---------- B Morgenfenster, Planung Tage voraus ---------- */
{ const now = t(0) - 6 * 24 * H, e = B.evalWin(S, 0, 'am', th, now);
  ok(e && !e.past && e.hrs.join() === '7,8,9' && Math.round(e.gust) === 12, 'Morgenfenster 7–10 Uhr, sechs Tage voraus: Böen im Fenster 12 km/h');
  ok(e.lv === 1 && e.after && Math.round(e.after.gust) === 26 && e.why.some(x => /^Böen nehmen zu: 26 km\/h ab 10:00 – früh starten$/.test(x)), 'Böen 26 km/h in der Stunde danach: gelb «Böen nehmen zu … früh starten» (' + e.why.join(' | ') + ')');
  const C = mk(day, () => 12, () => 6), c = B.evalWin(C, 0, 'am', th, now); ok(c.lv === 0 && !c.after, 'ruhiger Morgen ohne Zunahme: grün');
  const P = B.evalWin(S, 0, 'pm', th, now); ok(P && !P.after && !P.why.some(x => /nehmen zu/.test(x)), 'Abendfenster: kein Zusatz (Landung vor Sonnenuntergang liegt im Fenster)');
  const G = mk(day, h => h <= 9 ? 30 : 31, () => 6), g = B.evalWin(G, 0, 'am', th, now); ok(g.lv === 1 && g.why.filter(x => /Böen/.test(x)).length === 2, 'schon im Fenster gelb und danach noch mehr: beides genannt') }
/* ---------- C windAt: nur Wind und Böen einer Stunde (Eco: Start, Gas: Landung am Landeort) ---------- */
{ ok(B.windAt(S, t(8), th).lv === 0 && B.windAt(S, t(8), th).what === '', 'Start 8 Uhr, Böen 12 km/h: grün');
  let w = B.windAt(S, t(10), th); ok(w.lv === 1 && w.what === 'Böen' && w.val === 26 && w.t === t(10), 'Start 10 Uhr, Böen 26 km/h: gelb');
  w = B.windAt(S, t(11.4), th); ok(w.lv === 2 && w.val === 35, 'Start 11.24 Uhr: Stunde 11, Böen 35 km/h rot');
  const G = { wGo: 15, wNo: 1e9, gGo: 25, gNo: 1e9 }; w = B.windAt(S, t(12), G); ok(w.lv === 1 && w.val === 40, 'Gas-Landung: Böen 40 km/h über der Startgrenze 25 – gelb, nie rot');
  ok(B.windAt(S, t(8), G).lv === 0, 'Gas-Landung in ruhiger Stunde: nichts');
  ok(B.windAt(S, t(40), th) === null && B.windAt(null, t(8), th) === null, 'Landung hinter der Prognose oder ohne Daten: keine Aussage');
  const far = await import('node:fs').then(f => f.readFileSync(R + 'far.js', 'utf8')), eco = await import('node:fs').then(f => f.readFileSync(R + 'eco.js', 'utf8'));
  ok(/function judgeGas\(r,S\)\{[\s\S]*?B\.windAt\(r\.LS,r\.land\.t,\{wGo:G\.launchWind,wNo:1e9,gGo:G\.launchGust,gNo:1e9\}\)[\s\S]*?r\.lv=lv;r\.notes=nm;/.test(far) && !/function judgeNight[\s\S]*?windAt[\s\S]*?function judgeRegion/.test(far), 'Gas: Landewind steckt in judgeGas (Startgrenzen, höchstens gelb)');
  ok(/B\.windAt\(S0,r\.t0,SET\.th\)/.test(eco) && /B\.gustSpan\(S0,r\.t0,[^;]*SET\.th,1\)/.test(eco) && !/\(a\.spWarn\?1:0\)-\(b\.spWarn\?1:0\)/.test(eco), 'Eco: Wind am Start und bis zur Landung in der Ampel, Rangliste sortiert nach der Ampel') }
console.log(bad ? bad + ' von ' + n + ' FEHLER' : 'alle ' + n + ' Tests zu Böen in der Planung bestanden'); process.exit(bad ? 1 : 0);
