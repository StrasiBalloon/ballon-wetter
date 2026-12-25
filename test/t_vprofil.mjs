/* Vertikalprofil (David 25.12.2026): Rechnung (Profil aus den Druckflächen, Luftpaket), Grafik in drei Sprachen, Einbau im Reiter Wetter und im Fahrt-PDF.
   Aufruf: node test/t_vprofil.mjs (ohne Netz) */
import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), V = require(R + 'vprofil.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const t = Date.UTC(2026, 11, 27, 8), z = { 1000: 120, 975: 330, 950: 620, 925: 840, 900: 1070, 850: 1500, 800: 1990, 700: 3010, 600: 4200, 500: 5570, 400: 7180, 300: 9160, 250: 10360 };
const mk = (Tz, rh, sfc) => { const h = {}; for (const p of V.LEV) { h['temperature_' + p + 'hPa'] = [Tz(z[p])]; h['relative_humidity_' + p + 'hPa'] = [rh(z[p])]; h['cloud_cover_' + p + 'hPa'] = [z[p] > 1000 && z[p] < 2100 ? 80 : 0]; h['wind_speed_' + p + 'hPa'] = [8 + z[p] / 90]; h['wind_direction_' + p + 'hPa'] = [250]; h['geopotential_height_' + p + 'hPa'] = [z[p]] }
  Object.assign(h, { temperature_2m: [4.7], dew_point_2m: [4.0], relative_humidity_2m: [94], wind_speed_10m: [7.7], wind_direction_10m: [240], wind_gusts_10m: [27], pressure_msl: [1025], surface_pressure: [953], cape: [78], visibility: [9220], precipitation: [0.8], freezing_level_height: [2400], cloud_cover: [90], cloud_cover_low: [80] }, sfc || {}); return { t: [t], h, elev: 589 } };
/* stabil mit Inversion 1500–2000 m */
const D = V.build(mk(zz => zz < 1500 ? 4.7 - (zz - 589) * 0.0062 : zz < 2000 ? -0.9 + (zz - 1500) * 0.003 : 0.6 - (zz - 2000) * 0.0066, zz => zz < 2100 ? 92 : 35), t, { lat: 47.01, lon: 7.65, name: 'Hasle b. Burgdorf' });
ok(D && D.L.length === 11 && D.L[0].p === 950 && D.s.p === 953 && Math.abs(D.L[0].td - (D.L[0].t - 1.2)) < 0.4, 'Profil: nur Druckflächen über dem Boden (ab 950 hPa), Taupunkt aus Temperatur und Feuchte');
const P = V.parcel(D); ok(P && P.lcl.p < 953 && P.lcl.p > 930 && Math.abs(P.lcl.z - 680) < 60 && !P.conv && !P.top, 'Luftpaket: Kondensationsniveau knapp über Boden (' + Math.round(P.lcl.z) + ' m), stabile Schichtung ohne konvektive Obergrenze');
const s = V.svg(D, { lang: 'de' }), f = V.facts(D, { lang: 'de' });
ok(/^<svg/.test(s) && /Hasle b\. Burgdorf/.test(s) && /Kondensationsniveau/.test(s) && /FL100/.test(s) && /fill="#d93025"/.test(s) && /80 %/.test(s) && !/NaN|undefined|\[object/.test(s + f), 'Grafik: Titel, Flugflächen, Wolken, Inversion rot markiert, keine Fehlwerte');
ok(/Inversionen<\/td><td[^>]*>1500–1990 m \(\+1\.5 °C\)/.test(f) && /stabil geschichtet/.test(f) && /Hodograph/.test(f) && /953|1025 hPa/.test(f), 'Kennwerte: Inversion mit Höhe und Betrag, Stabilität, QNH, Hodograph');
ok(!/class="(ax|fl|hl|cl|al|ti|su)"/.test(s) && /class="vp-ax"/.test(s), 'eigene Klassennamen (vp-…), damit die Stile andere Grafiken der Seite nicht verändern');
const e = V.html(D, { lang: 'en', dark: true, unit: 'ft' }), fr = V.html(D, { lang: 'fr' }); ok(/Condensation level/.test(e) && /Strongest shear/.test(e) && /#161b24/.test(e) && / ft</.test(e) && /Niveau de condensation/.test(fr) && !/Kondensationsniveau|Inversionen/.test(e + fr), 'englisch (dunkel, Fuss) und französisch');
/* labil: warme, feuchte Bodenluft unter kalter Höhenluft → konvektive Wolkenbasis und Obergrenze */
const D2 = V.build(mk(zz => 22 - (zz - 589) * 0.0085, zz => 45, { temperature_2m: [24], dew_point_2m: [15], relative_humidity_2m: [57] }), t, {}), P2 = V.parcel(D2);
ok(P2 && P2.conv && P2.lcl.z > 1200 && P2.lcl.z < 2200 && (!P2.top || P2.top.z > P2.lcl.z + 1000), 'labile Schichtung: konvektive Basis bei ' + Math.round(P2.lcl.z) + ' m' + (P2.top ? ', Obergrenze ' + Math.round(P2.top.z) + ' m' : ', Obergrenze über 250 hPa'));
ok(/Konvektive Wolkenbasis/.test(V.svg(D2, { lang: 'de' })), 'Grafik nennt bei Labilität die konvektive Wolkenbasis');
ok(V.build({ t: [t], h: {} }, t) === null && V.build(mk(() => 1, () => 50), t + 5 * 36e5) === null, 'keine Daten oder falsche Stunde: kein Profil statt einer leeren Grafik');
ok(/geopotential_height_250hPa/.test(V.url(47, 7.6)) && /latitude=47\.0000&longitude=7\.6000/.test(V.url(47, 7.6)) && !/apikey/.test(V.url(47, 7.6)), 'Abruf: Druckflächen bis 250 hPa, ohne Schlüssel in der Adresse');
const ix = fs.readFileSync(R + 'index.html', 'utf8'), fl = fs.readFileSync(R + 'flow.js', 'utf8'), fp = fs.readFileSync(R + 'tools/fahrtpdf.js', 'utf8');
ok(/<script src="vprofil\.js"><\/script>/.test(ix) && /wx-vp/.test(fl) && /dataset\.wxp='hoehe'/.test(fl) && /window\.BWVP\.mount\(vp,q\)/.test(fl), 'Reiter Wetter: Vertikalprofil im Register «Höhenwind» eingebaut');
ok(/require\('\.\.\/vprofil\.js'\)/.test(fp) && /VP\.svg\(D\.vp/.test(fp) && /VP\.facts\(D\.vp/.test(fp), 'Fahrt-PDF: dieselbe Grafik eingebaut');
console.log(bad ? bad + ' von ' + n + ' Vertikalprofil-Tests fehlgeschlagen' : 'alle ' + n + ' Vertikalprofil-Tests bestanden'); process.exit(bad ? 1 : 0);
