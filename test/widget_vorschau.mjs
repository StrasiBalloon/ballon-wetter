/* Vorschau des Scriptable-Widgets (Attrappe test/scriptable_dom.js in Chrome, @2x) und des Android-Bilds (lib/widget.js) mit Testdaten.
   Aufruf: NODE_PATH=$(npm root -g) node test/widget_vorschau.mjs <Zielordner>   – die Bilder gehören NICHT ins Repository. */
import fs from 'node:fs'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright'), { render } = require(R + 'test/scriptable_dom.js');
const WL = await import(R + 'lib/widget.js'), OUT = process.argv[2] || '/tmp/widget-preview'; fs.mkdirSync(OUT, { recursive: true });
const SRC = fs.readFileSync(R + 'widget/balloon-manager-widget.js', 'utf8'), KEY = 'bmw_' + 'c'.repeat(32);
const NOW = Date.parse(process.env.VNOW || '2026-12-16T07:40:00+01:00'), day = i => WL.zday(NOW + i * 864e5);
const pat = { region: 'gyrgnygyrg', alpen: 'rrygrnrryg', weit: 'ygrrgyyrng', eco: 'nygrrgygry', gas: 'rygyrrgnyy' };
const dat = kinds => ({ at: NOW - 40 * 60000, kinds: Object.fromEntries(kinds.map(k => [k, { cells: [0, 1, 2, 3, 4].flatMap(i => ['am', 'pm'].map((w, x) => ({ d: day(i), w, c: pat[k][2 * i + x] }))) }])) });
const J = (kinds, days = 5) => WL.compact({ kinds, days }, dat(kinds), NOW, 'https://dev.balloonmanager.com');
const ALL = ['region', 'alpen', 'weit', 'eco', 'gas'];
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), report = [];
try {
  const ctx = await br.newContext({ deviceScaleFactor: 2, timezoneId: 'Europe/Zurich', locale: 'de-CH' }), p = await ctx.newPage();
  const go = async (name, o) => { const r = await render(p, Object.assign({ src: SRC, param: 'dev:' + KEY, now: NOW, shot: OUT + '/' + name + '.png' }, o)); report.push(name + ': ' + (r.issues.length ? r.issues.join('; ') : 'ok')); return r };
  for (const dark of [false, true]) { const t = dark ? 'dunkel' : 'hell';
    await go('klein-' + t, { fam: 'small', dark, data: J(['region', 'alpen']) });
    await go('mittel-' + t, { fam: 'medium', dark, data: J(['region', 'alpen', 'gas']) });
    await go('mittel5-' + t, { fam: 'medium', dark, data: J(ALL) });
    await go('gross-' + t, { fam: 'large', dark, data: J(ALL) });
    await go('mittel-leer-' + t, { fam: 'medium', dark, data: WL.compact({ kinds: ['region', 'alpen'], days: 5 }, null, NOW, 'https://dev.balloonmanager.com') });
    await go('klein-leer-' + t, { fam: 'small', dark, data: WL.compact({ kinds: ['region'], days: 5 }, null, NOW) });
    await go('gross-leer-' + t, { fam: 'large', dark, data: WL.compact({ kinds: ['region'], days: 5 }, null, NOW) });
    await go('mittel-ohneschluessel-' + t, { fam: 'medium', dark, param: '', data: null });
    await go('klein-ohneschluessel-' + t, { fam: 'small', dark, param: '', data: null }) }
  await go('mittel-en-dunkel', { fam: 'medium', dark: true, prefLangs: ['en-GB'], locale: 'en_GB', data: J(['region', 'alpen']) });
  await go('mittel-fr-hell', { fam: 'medium', dark: false, param: 'dev:' + KEY + ' fr', data: J(ALL) });
  await go('gross-fr-hell', { fam: 'large', dark: false, param: 'dev:' + KEY + ' fr', data: J(ALL) });
  await go('mittel-se-dejavu', { fam: 'medium', screen: 375, font: 'DejaVu Sans', data: J(ALL) });
  await go('klein-se-dejavu-fr', { fam: 'small', screen: 375, font: 'DejaVu Sans', param: 'dev:' + KEY + ' fr', data: J(ALL) });
  await go('gross-se-dejavu-fr', { fam: 'large', screen: 375, font: 'DejaVu Sans', param: 'dev:' + KEY + ' fr', data: J(ALL) });
  for (const [ph, iso] of [['morgen', '2026-12-16T08:05:00+01:00'], ['abend', '2026-12-16T16:50:00+01:00'], ['nacht', '2026-12-16T22:30:00+01:00']]) {
    const n = Date.parse(iso); for (const dark of [false, true]) await go('mittel-' + ph + '-' + (dark ? 'dunkel' : 'hell'), { fam: 'medium', dark, now: n, data: J(['region', 'alpen', 'weit']) }) }
  /* Android-Bild */ if (!process.env.NOPNG) {
  for (const t of ['dark', 'light']) for (const g of ['m', 's', 'l']) { const b = await WL.png(J(ALL), { lang: 'de', theme: t, size: g, now: NOW }); fs.writeFileSync(OUT + '/android-' + g + '-' + t + '.png', b) }
  { const b = await WL.png(WL.compact({ kinds: ['region'], days: 5 }, null, NOW), { lang: 'de', theme: 'dark', size: 'm', now: NOW }); fs.writeFileSync(OUT + '/android-m-leer-dark.png', b) }
  { const b = await WL.png(J(['region', 'alpen']), { lang: 'fr', theme: 'light', size: 'm', now: Date.parse('2026-12-16T22:30:00+01:00') }); fs.writeFileSync(OUT + '/android-m-fr-nacht-light.png', b) }
  }
} finally { await br.close() }
console.log(report.join('\n')); console.log('Bilder in ' + OUT);
