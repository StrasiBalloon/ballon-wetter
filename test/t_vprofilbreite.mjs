/* Vertikalprofil im Reiter Wetter (Register «Höhenwind») auf dem Handy: Die Kennzahlen-Tabelle neben dem Hodographen brach nicht um und machte
   die ganze Seite 1029 statt 390 px breit – das Handy zeigte danach alles verkleinert (Meldung David 27.12.2026, 20:55).
   Geprüft mit den Stilen aus index.html: Seite bleibt 390 px, Tabelle passt, Grafik lässt sich seitlich wischen (mind. 560 px).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_vprofilbreite.mjs */
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url), { chromium } = require('playwright');
const R = new URL('..', import.meta.url).pathname; globalThis.window = globalThis; const V = require(R + 'vprofil.js'), fs = require('fs');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const t = Date.UTC(2026, 11, 27, 8), z = { 1000: 120, 975: 330, 950: 620, 925: 840, 900: 1070, 850: 1500, 800: 1990, 700: 3010, 600: 4200, 500: 5570, 400: 7180, 300: 9160, 250: 10360 };
const h = {}; for (const p of V.LEV) { h['temperature_' + p + 'hPa'] = [z[p] < 1500 ? 4.7 - (z[p] - 589) * 0.0062 : z[p] < 2000 ? -0.9 + (z[p] - 1500) * 0.003 : 0.6 - (z[p] - 2000) * 0.0066]; h['relative_humidity_' + p + 'hPa'] = [z[p] < 2100 ? 92 : 35]; h['cloud_cover_' + p + 'hPa'] = [0]; h['wind_speed_' + p + 'hPa'] = [8 + z[p] / 90]; h['wind_direction_' + p + 'hPa'] = [250]; h['geopotential_height_' + p + 'hPa'] = [z[p]] }
Object.assign(h, { temperature_2m: [4.7], dew_point_2m: [4.0], relative_humidity_2m: [94], wind_speed_10m: [7.7], wind_direction_10m: [240], wind_gusts_10m: [27], pressure_msl: [1025], surface_pressure: [953], cape: [78], visibility: [9220], precipitation: [0.8], freezing_level_height: [2400], cloud_cover: [90], cloud_cover_low: [80] });
const D = V.build({ t: [t], h, elev: 589 }, t, { lat: 47.01, lon: 7.65, name: 'Hasle b. Burgdorf' }); ok(!!D, 'Profil gebaut');
const css = (fs.readFileSync(R + 'index.html', 'utf8').match(/<style>[\s\S]*?<\/style>/g) || []).join(''), src = fs.readFileSync(R + 'vprofil.js', 'utf8');
ok(/'<div class="vpsc"><div>' \+ svg\(D, O\) \+ '<\/div><\/div>' \+ facts\(D, O\)/.test(src), 'mount(): Grafik im Wischrahmen .vpsc, Kennzahlen darunter');
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const [w, mob] of [[390, true], [320, true], [1280, false]]) { const p = await (await br.newContext({ viewport: { width: w, height: 844 }, isMobile: mob })).newPage(), O = { lang: 'de', dark: true, unit: 'ft' };
  await p.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">' + css + '<main><section><div class="card"><details class="card" open><summary>Vertikalprofil</summary><div class="vpsc"><div>' + V.svg(D, O) + '</div></div>' + V.facts(D, O) + '</details></div></section></main>');
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), b = e => e.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, iw: innerWidth, tab: Math.round(b(q('.vpf table')).right), card: Math.round(b(q('details')).right), svg: Math.round(b(q('.vpsc svg')).width), sc: q('.vpsc').scrollWidth > q('.vpsc').clientWidth } });
  ok(r.sw <= w && r.iw === w, w + ' px: Seite bleibt ' + w + ' px breit (' + JSON.stringify(r) + ')');
  ok(r.tab <= r.card + 1, w + ' px: Kennzahlen bleiben im Kasten');
  if (mob) ok(r.svg >= 560 && r.sc, w + ' px: Grafik lesbar gross (' + r.svg + ' px), seitlich wischbar'); await p.close() }
await br.close(); console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Vertikalprofil-Breite-Tests bestanden'); process.exit(bad ? 1 : 0);
