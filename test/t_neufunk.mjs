/* Neue Funktionen vom 30.12.2026 (aus Davids zweiter App übernommen, eigener Code):
   A steerRange: Spanne der Fahrtrichtungen 250–3000 ft, über Nord hinweg, schwacher Wind zählt nicht;
   B thermik: Schätzung aus Erwärmung, Bewölkung und CAPE – nie ohne Daten;
   C agree: Modelle einig / uneinig / stark uneinig;
   D Startplätze als Link: hin und zurück, Doppelte übersprungen, Unsinn im Link schadet nicht.
   Aufruf: node test/t_neufunk.mjs */
import { createRequire } from 'node:module';
import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B, C = require(R + 'strasiwx-calc.js'), H = 3600e3, rad = Math.PI / 180;
const to = (hd, ms) => [Math.sin(hd * rad) * ms, Math.cos(hd * rad) * ms];

/* A */
let s = B.steerRange(z => to(40 + z / 30, 5), 0);
ok(s && s.n === 8 && s.span >= 26 && s.span <= 30, 'A1 gleichmässige Drehung: Spanne rund 28° (' + (s && s.span) + ')');
ok(Math.abs(s.from - 42.5) < 1 && Math.abs(s.to - 70.5) < 1, 'A2 von/bis im Uhrzeigersinn');
s = B.steerRange(z => to(350 + z / 25, 4), 0);
ok(s.span > 30 && s.span < 45 && s.from > 340 && s.to < 40, 'A3 über Nord hinweg: nicht 320°, sondern ' + s.span + '°');
s = B.steerRange(z => z < 700 ? [0.3, 0.3] : to(90, 3), 500);
ok(s.span === 0 && s.n < 8 && Math.round(s.from) === 90, 'A4 schwacher Wind unten zählt nicht, eine Richtung = 0°');
ok(B.steerRange(() => [0.2, 0.1], 0) === null, 'A5 überall schwach: keine Aussage');
ok(B.steerRange(() => null, 0) === null && B.steerRange(() => { throw 1 }, 0) === null, 'A6 ohne Winddaten: keine Aussage, kein Absturz');
s = B.steerRange(z => to(z < 400 ? 10 : 190, 4), 0);
ok(s.span === 180, 'A7 Gegenläufig: 180°');

/* Obergrenze (Region FL100, übrige Reiter max. Fahrthöhe) */
s = B.steerRange(z => to(z < 1500 ? 90 : 150, 5), 500, 3048);
ok(s.span === 60 && Math.round(s.top) === 3048 && s.list.some(x => x.ft === 4000) && s.list[s.list.length - 1].ft === Math.round(2548 / 0.3048), 'A8 bis FL100: Drehung oberhalb 3000 ft über Grund zählt mit (' + s.span + '°, ' + s.n + ' Höhen)');
ok(B.steerRange(z => to(z < 1000 ? 90 : 150, 5), 500).span === 60 && B.steerRange(z => to(z < 2000 ? 90 : 150, 5), 500).span === 0, 'A9 ohne Obergrenze wie bisher nur bis 3000 ft über Grund');
s = B.steerRange(z => to(z > 5000 ? 200 : 90, 5), 600, 4000);
ok(s.span === 0 && s.top === 4000 && s.list.every(x => 600 + x.ft * 0.3048 <= 4001), 'A10 nichts oberhalb der max. Fahrthöhe');
s = B.steerRange(z => to(90, 5), 600, 900); ok(s && s.top <= 901 && s.n >= 3, 'A11 Obergrenze knapp über dem Startplatz: nur die Höhen darunter');

/* B */
const day = '2027-06-15', mk = (T, cc, cape) => { const S = { daily: { time: [day], sunrise: [day + 'T05:30'], sunset: [day + 'T21:20'] }, hIdx: {}, t: [], h: { temperature_2m: [], cloud_cover: [], cape: [] } };
  for (let h = 0; h < 24; h++) { S.hIdx[day + 'T' + String(h).padStart(2, '0') + ':00'] = h; S.t.push(Date.parse(day + 'T00:00:00Z') + h * H); S.h.temperature_2m.push(T(h)); S.h.cloud_cover.push(cc(h)); S.h.cape.push(cape(h)) } return S };
const hr = t => new Date(t).getUTCHours();
let k = B.thermik(mk(h => h < 6 ? 10 : Math.min(24, 10 + (h - 6) * 2), () => 20, () => 0), 0);
ok(k && !k.none && hr(k.from) === 8 && hr(k.to) === 22, 'B1 sonniger Sommertag: ab 08 (+4 °C) bis Sonnenuntergang (' + (k && hr(k.from)) + '–' + (k && hr(k.to)) + ')');
k = B.thermik(mk(h => h < 6 ? 10 : Math.min(24, 10 + (h - 6) * 2), () => 95, () => 0), 0);
ok(k && k.none, 'B2 bedeckt: keine Thermik');
k = B.thermik(mk(() => 3, () => 30, () => 0), 0);
ok(k && k.none, 'B3 keine Erwärmung: keine Thermik');
k = B.thermik(mk(() => 12, () => 95, h => h >= 14 && h <= 17 ? 400 : 0), 0);
ok(k && hr(k.from) === 14 && hr(k.to) === 18, 'B4 CAPE allein reicht');
ok(B.thermik(null, 0) === null && B.thermik({ daily: { time: [day] }, h: {} }, 0) === null, 'B5 ohne Daten: null, nicht «keine Thermik»');
const S5 = mk(() => null, () => 20, () => 0); ok(B.thermik(S5, 0) === null, 'B6 Temperatur fehlt: null');

/* C */
const m = (wind, gust, precip) => ({ win: { wind, gust, precip } });
ok(C.agree([m(10, 18, 0)]) === null && C.agree([]) === null && C.agree(null) === null, 'C1 weniger als zwei Modelle: keine Aussage');
ok(C.agree([m(10, 18, 0), m(13, 22, 0), m(12, 20, 0)]).lv === 0, 'C2 nah beieinander: einig');
ok(C.agree([m(10, 18, 0), m(17, 22, 0)]).lv === 1, 'C3 7 km/h Wind auseinander: uneinig');
ok(C.agree([m(10, 18, 0), m(21, 22, 0)]).lv === 2, 'C4 11 km/h Wind auseinander: stark uneinig');
ok(C.agree([m(10, 15, 0), m(11, 31, 0)]).lv === 2, 'C5 Böen 16 km/h auseinander: stark uneinig');
ok(C.agree([m(10, 18, 0), m(11, 19, 0.1)]).lv === 1, 'C6 einer nass (0,1 mm): uneinig');
ok(C.agree([m(10, 18, 0), m(11, 19, 0.6)]).lv === 2, 'C7 einer deutlich nass: stark uneinig');
ok(C.agree([m(10, 18, 0.5), m(11, 19, 0.8)]).lv === 0, 'C8 alle nass: einig (die Ampel sagt das Nötige)');
ok(C.agree([m(10, 18, 0), { win: null }, m(11, 19, 0)]).n === 2, 'C9 Modell ohne Werte zählt nicht');

/* D */
const store = {}; let asked = '';
const el = () => ({ textContent: '', innerHTML: '', addEventListener() {}, querySelector: () => null, closest: () => null });
const win = { __ME: {}, localStorage: { getItem: k2 => store[k2] || null, setItem: (k2, v) => { store[k2] = String(v) } }, location: { origin: 'https://app.example.org', pathname: '/profil.html', hash: '' },
  document: { querySelector: () => el(), getElementById: () => el(), addEventListener() {}, createElement: el, body: { appendChild() {} } }, history: { replaceState() {} }, navigator: {}, confirm: t => { asked = t; return true },
  btoa: x => Buffer.from(x, 'binary').toString('base64'), atob: x => Buffer.from(x, 'base64').toString('binary'), escape, unescape, encodeURIComponent, decodeURIComponent, JSON, Math, Date, isFinite, String, Array, Object, Number, RegExp, setTimeout, clearTimeout, console, fetch: () => Promise.reject(1) };
win.window = win; win.B = B;
const src = fs.readFileSync(R + 'profil-sites.js', 'utf8');
let PS = null; try { new Function('window', 'with(window){' + src + '}')(win); PS = win.BWPS } catch (e) { console.log('   Ladefehler', String(e).slice(0, 200)) }
ok(PS && PS.shareLink && PS.takeLink, 'D0 profil-sites.js lädt');
if (PS) {
  PS.save([{ id: 's1', n: 'Wiese «Ä» Nord', lat: 46.123456, lon: 7.654321, elev: 612, berg: true, note: 'privat', fav: true }, { id: 's2', n: 'Feld', lat: 47, lon: 8 }]);
  const u = PS.shareLink(); ok(/^https:\/\/app\.example\.org\/profil\.html#plaetze=[A-Za-z0-9_-]+$/.test(u), 'D1 Link ohne Sonderzeichen');
  const j = JSON.parse(Buffer.from(u.split('=')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  ok(j.length === 2 && j[0].n === 'Wiese «Ä» Nord' && j[0].elev === 612 && j[0].berg === 1, 'D2 Name mit Umlaut, Höhe und Bergstart kommen mit');
  ok(!('note' in j[0]) && !('fav' in j[0]) && !('id' in j[0]), 'D3 Notiz, Favorit und Kennung bleiben privat');
  const hash = u.slice(u.indexOf('#'));
  let r = PS.takeLink(hash); ok(r && r.n === 2 && r.add === 0 && PS.list().length === 2, 'D4 dieselben Plätze: nichts doppelt');
  PS.save([{ id: 'x', n: 'Feld', lat: 47, lon: 8 }]); asked = '';
  r = PS.takeLink(hash); ok(r.add === 1 && PS.list().length === 2 && /Wiese/.test(asked), 'D5 fehlender Platz kommt dazu – nach Rückfrage mit Namen');
  PS.save([]); r = PS.takeLink(hash, () => false); ok(r.add === 0 && r.no && PS.list().length === 0, 'D6 abgelehnt: nichts übernommen');
  ok(PS.takeLink('#startplaetze') === null && PS.takeLink('') === null, 'D7 anderer Anker: nichts');
  r = PS.takeLink('#plaetze=AAAA'); ok(r && r.add === 0 && PS.list().length === 0, 'D8 kaputter Link: nichts, kein Absturz');
  const evil = '#plaetze=' + Buffer.from(JSON.stringify([{ n: '<img src=x onerror=alert(1)>', lat: 999, lon: 8 }, { n: 'ok', lat: 'a', lon: 1 }])).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  r = PS.takeLink(evil); ok(r.add === 0, 'D9 ungültige Koordinaten werden verworfen');
}
/* E «nicht beurteilbar»: mit feinem Gelände ist nicht das Gelände grob, sondern die Bahn ungenau – der Text sagt, was zutrifft (31.12.2026) */
{ const f = { cls: 'b', T: 2923, M: 1808, al: 2730, d: 7.2, h: 3223 }, a = B.nbText(Object.assign({ r: 6000 }, f)), b = B.nbText(f), c = B.nbText(Object.assign({ r: 400 }, f, { cls: 'c', al: 3000 }));
  ok(/±6 km/.test(a) && /höchster Punkt in diesem Korridor 2923 m/.test(a) && !/grob/.test(a), 'E1 feines Gelände: Korridor ±6 km und höchster Punkt genannt, nichts von «grob»');
  ok(/grob/.test(b) && /Gelände-Hülle/.test(b), 'E2 ohne feines Gelände: Text wie bisher');
  ok(/±0\.4 km/.test(c) && /Abstand 77 m statt verlangt 300 m/.test(c), 'E3 Klasse c mit Korridor: Abstand genannt') }
/* F «Berg: nötiges Steigen» rot ab 5 m/s (David 31.12.2026), gelb bleibt bei 1,5; alte Vorgaben wandern mit, eigene Werte bleiben */
ok(B.TH0.mRateNo === 5 && B.TH0.mRateGo === 1.5, 'F1 Vorgabe gelb ab 1,5, rot ab 5 m/s');
ok(B.thFix({ mRateNo: 3, mRateGo: 1.5, fv: 2 }).mRateNo === 5 && B.thFix({ mRateNo: 3, mRateGo: 1.5 }).mRateGo === 1.5, 'F2 alte Vorgabe rot 3 → 5, gelb bleibt');
ok(B.thFix({ mRateNo: 2.5, mRateGo: 1, fv: 2 }).mRateNo === 2.5 && B.thFix({ mRateNo: 3, mRateGo: 1.5, fv: 4 }).mRateNo === 3, 'F3 eigene Werte und bewusst wieder gesetzte 3 m/s bleiben');
ok(B.thFix({ mRateNo: 5, mRateGo: 3, fv: 3 }).mRateGo === 1.5 && B.thFix({ mRateNo: 5, mRateGo: 3, fv: 4 }).mRateGo === 3, 'F4 die kurz verteilte Gelb-Grenze 3 m/s wird zurückgenommen, ein später selbst gesetzter Wert bleibt');
console.log('\n' + (n - bad) + ' von ' + n + ' bestanden'); process.exit(bad ? 1 : 0);
