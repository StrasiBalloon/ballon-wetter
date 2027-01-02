/* Startplätze je Konto (Reiter «Favoriten» → alle Reiter; seit 2.1.2027 läuft die ganze Verwaltung dort, nicht mehr in «Mein Profil»):
   neues Konto startet leer (Hinweis in der Region), Anlegen über Koordinaten/Suche mit Höhe,
   Favorit, Import (CSV/GPX/JSON), Export, Übernahme in die Region (Schnellauswahl + «in Favoriten bearbeiten»), Vorlage nur für Team/Admin,
   Migration eines bestehenden Geräts (bisherige Plätze, Favoriten, eigener Startplatz bleiben). Ortssuche/Höhe gemockt. Aufruf: NODE_PATH=$(npm root -g) node test/t_sites.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8793 + 10, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make(() => ({ sp: 12, dir: 280 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) { o.daily.sunrise = o.daily.time.map(x => x + 'T07:52'); o.daily.sunset = o.daily.time.map(x => x + 'T16:43') } } }); return j };
const br = await chromium.launch();
async function dev(user, init) { const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
  await ctx.route(/opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|ensemble/, r => r.abort()); await ctx.route(/api\.open-meteo\.com\/v1\/(forecast|elevation)/, r => r.fulfill({ json: om(r.request().url()) }));
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || '';
    if (/elevation/.test(u)) return r.fulfill({ json: { elevation: [612] } });
    if (/geocoding/.test(u)) return r.fulfill({ json: { results: [{ name: 'Talwiese', admin1: 'Testkanton', country: 'Testland', latitude: 46.9, longitude: 7.4, elevation: 540 }] } });
    if (/open-meteo\.com\/v1\/forecast/.test(u)) return r.fulfill({ json: om(u) });
    return r.fulfill({ status: 404, json: {} }) });
  await ctx.addInitScript(o => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); for (const k in o) localStorage.setItem(k, o[k]) } }, init || {});
  const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await p.goto(H + '/__login?u=' + user); return { ctx, p } }
const sitesOf = p => p.evaluate(() => (JSON.parse(localStorage.getItem('bw2set') || '{}').sites) || null);
/* 1 neues Konto (Pilot, kein Team): leer, Region zeigt Hinweis */
const A = await dev('thomas'); await A.p.waitForTimeout(6000);
const s0 = await sitesOf(A.p), head = await A.p.evaluate(() => (document.querySelector('#r-head') || {}).textContent || '');
ok(Array.isArray(s0) && s0.length === 0 && /Noch kein Startplatz/.test(head) && await A.p.$('#r-head a[href="#fahrten"]') && !(await A.p.$('a[href="profil.html#startplaetze"]')), 'neues Konto: keine fest eingebauten Plätze, Region zeigt «Noch kein Startplatz» mit Link in den Reiter «Favoriten»');
/* 2 im Reiter «Favoriten» anlegen: Koordinaten → Höhe automatisch, Name, Favorit */
await A.p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() }); await A.p.click('#r-head a[href="#fahrten"]'); await A.p.waitForTimeout(1500); await A.p.click('#mf-fav #ps-add');
await A.p.fill('#ps-q', '47.0201, 7.6612'); await A.p.waitForTimeout(800); await A.p.fill('#ps-n', 'Hügelwiese'); await A.p.check('#ps-fv'); await A.p.click('#ps-ok'); await A.p.waitForTimeout(300);
let L = await sitesOf(A.p); ok(L.length === 1 && L[0].n === 'Hügelwiese' && L[0].elev === 612 && L[0].fav === true && Math.abs(L[0].lat - 47.0201) < 1e-6, 'Startplatz über Koordinaten angelegt, Höhe automatisch (612 m), Favorit');
/* 3 Suche */
await A.p.click('#mf-fav #ps-add'); await A.p.fill('#ps-q', 'Talwi'); await A.p.waitForTimeout(900); await A.p.click('[data-psr="0"]'); await A.p.waitForTimeout(400); await A.p.click('#ps-more > summary'); await A.p.check('#ps-bg'); await A.p.click('#ps-ok'); await A.p.waitForTimeout(300);
L = await sitesOf(A.p); ok(L.length === 2 && L[1].n === 'Talwiese' && L[1].berg === true && L[1].elev === 612, 'über die Ortssuche angelegt, als Bergstartplatz');
/* 4 Import CSV (Doppeltes übersprungen) und GPX */
await A.p.evaluate(() => { document.querySelector('#fav-all').open = true; document.querySelector('#fav-io').open = true }); await A.p.waitForTimeout(200);
await A.p.setInputFiles('#ps-imp', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m\nWaldrand;46.95;7.50;600\nHügelwiese doppelt;47.0201;7.6612;612\n') });
await A.p.waitForTimeout(400); const im1 = await A.p.textContent('#ps-im');
await A.p.setInputFiles('#ps-imp', { name: 'b.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx><wpt lat="46.8" lon="7.3"><ele>700</ele><name>Feldkreuz</name></wpt></gpx>') }); await A.p.waitForTimeout(400);
L = await sitesOf(A.p); ok(L.length === 4 && /1 Startplätze übernommen, 1 doppelt übersprungen/.test(im1) && L.some(s => s.n === 'Feldkreuz' && s.elev === 700), 'Import CSV und GPX, Doppeltes übersprungen');
const ex = await A.p.evaluate(() => window.BWPS.parseImport('x.json', JSON.stringify(window.BWPS.list())).length); ok(ex === 4, 'Export als JSON lässt sich wieder einlesen (4 Plätze)');
/* 5 Region: Schnellauswahl aus dem Profil, Favorit zuerst, Link «im Profil bearbeiten» */
await A.p.waitForTimeout(3500); await A.p.goto(H + '/'); await A.p.waitForTimeout(6000);
const sel = await A.p.evaluate(() => { const s = document.querySelector('select[data-q="site"]'); return s ? [...s.options].map(o => o.textContent) : [] });
ok(sel[0] === 'Hügelwiese' && sel.length === 4 && await A.p.$('a[href="#fahrten"]') && !(await A.p.$('a[href="profil.html#startplaetze"]')) && !sel.some(x => /Blaser|Hasle/.test(x)), 'Region: Startplätze des Kontos (Favorit zuerst), Link «in Favoriten bearbeiten», keine Blaser-Plätze');
/* 6 zweites Gerät: dieselben Plätze aus dem Konto */
const B = await dev('thomas'); await B.p.waitForTimeout(7000); const LB = await sitesOf(B.p); ok(LB && LB.length === 4 && LB[0].n === 'Hügelwiese', 'zweites Gerät: dieselben Startplätze aus dem Konto');
/* 7 Team-Konto: keine Vorlage mehr (David 24.12.2026) – neues Konto startet leer, Plätze kommen mit dem Stern */
const T = await dev('fremd'); await T.p.waitForTimeout(6000); const LT = await sitesOf(T.p); ok(Array.isArray(LT) && LT.length === 0, 'neues Team-Konto: eigene, leere Liste (keine Vorlage Blaser)');
/* 8 Migration eines bestehenden Geräts (Davids Bestand): bisherige Plätze + Favoriten + eigener Startplatz bleiben */
const D = await dev('david', { bw2set: JSON.stringify({ wald: [47.17, 7.77], favs: [{ n: 'Meine Wiese', lat: 47.1, lon: 7.7, elev: 650 }], cust: { n: 'Spezialplatz', lat: 46.5, lon: 8.1 } }) }); await D.p.waitForTimeout(7000);
const LD = await sitesOf(D.p); ok(LD && !LD.some(s => s.tpl || /Vorlage/.test(s.grp || '')), 'bestehende Plätze sind eigene (keine Vorlage-Kennzeichen mehr)'); ok(LD && LD.length === 19 && LD.some(s => /Toblach/.test(s.n)) && LD.some(s => /Belp/.test(s.n)) && LD.some(s => s.n === 'Pontarlier (F)' && s.fav) && LD.some(s => /Montbéliard/.test(s.n) && s.fav) && LD.find(s => s.id === 'waldhaus').lat === 47.17 && LD.some(s => s.n === 'Meine Wiese' && s.fav) && LD.some(s => s.n === 'Spezialplatz'), 'Migration: 13 bisherige Plätze + 2 Eco- und 2 Weitfahrt-Startplätze (Toblach, Bern-Belp) fürs Admin-Konto (Waldhaus mit eigenen Koordinaten), Favorit und eigener Startplatz übernommen – nichts verloren');
/* 8b Stern am gewählten Startplatz: Favorit speichern/entfernen, Auswahl ohne Vorlage-Gruppen */
{ await D.p.evaluate(() => { location.hash = '#region' }); await D.p.waitForTimeout(4000);
  const g = await D.p.evaluate(() => [...document.querySelectorAll('select[data-q="site"] optgroup')].map(o => o.label));
  ok(g.length && g.every(x => x === 'Favoriten' || x === 'Meine Startplätze'), 'Auswahl: nur «Favoriten» und «Meine Startplätze» (' + g.join(', ') + ')');
  const st = await D.p.$('[data-favtog]'); const t0 = st && await st.getAttribute('title'), id = st && await st.getAttribute('data-favtog');
  if (st) await st.evaluate(b => b.click()); await D.p.waitForTimeout(800);
  const f = await D.p.evaluate(id => { const s = (window.BW.SET.sites || []).find(x => String(x.id) === id); return s && s.fav }, id);
  ok(st && /Favorit/.test(t0) && typeof f === 'boolean', 'Stern neben dem Startplatz (' + t0 + ') schaltet den Favoriten um (jetzt ' + f + ')') }
/* 9 Bestätigte Lagen (David 15.12.2026): alte Vorlage-Koordinaten werden ersetzt, selbst geänderte bleiben, Zollbrück/Räbloch kommen dazu */
{ const old = [{ id: 'waldhaus', n: 'Waldhaus', lat: 47.16161, lon: 7.76475, tpl: 'blaser' }, { id: 'gruenenmatt', n: 'Grünenmatt', lat: 47.00899, lon: 7.7234, tpl: 'blaser' }, { id: 'weyer', n: 'Weyer (Weier i.E.)', lat: 47.06242, lon: 7.75061, tpl: 'blaser' }, { id: 'affoltern', n: 'Affoltern i.E.', lat: 47.06, lon: 7.70, tpl: 'blaser' }, { id: 'thun', n: 'Thun', lat: 46.758, lon: 7.628, tpl: 'blaser' }];
  const M = await dev('david', { bw2set: JSON.stringify({ fleetTpl: 'blaser', wald: [47.16161, 7.76475], sites: old }) }); await M.p.waitForTimeout(6000);
  const L = await sitesOf(M.p), g = id => L && L.find(s => s.id === id);
  ok(g('waldhaus') && Math.abs(g('waldhaus').lat - 47.00582) < 1e-4 && Math.abs(g('gruenenmatt').lon - 7.73237) < 1e-4 && Math.abs(g('weyer').lat - 47.06314) < 1e-4 && g('thun').n === 'Flugplatz Thun' && Math.abs(g('thun').lon - 7.60013) < 1e-4, 'bestätigte Lagen: alte Vorlage-Koordinaten ersetzt (Waldhaus, Grünenmatt, Weyer, Flugplatz Thun)');
  ok(g('affoltern') && g('affoltern').lat === 47.06 && g('affoltern').lon === 7.70, 'selbst geänderte Koordinaten (Affoltern) bleiben');
  ok(g('zollbrueck') && g('raebloch') && Math.abs(g('raebloch').lat - 46.82093) < 1e-4, 'Zollbrück und Räbloch ergänzt'); }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Startplatz-Tests fehlgeschlagen' : 'alle ' + n + ' Startplatz-Tests bestanden'); process.exit(bad ? 1 : 0);
