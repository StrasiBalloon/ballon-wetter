/* Die ganze Startplatz-Verwaltung läuft im Reiter «Favoriten» (David 2.1.2027: «Die ganze Startplatz Verwaltung soll unter Favoriten laufen, einfach soll es sein»;
   davor 1.1.2027 «Direkt im Reiter»). Abschnitt «Startplätze»: Stern an jeder Karte, EIN Knopf «+ Startplatz hinzufügen», Liste «Startplätze verwalten» mit Stern,
   «ändern» und «×», dazu Teilen, Import und Export. «Mein Profil» zeigt nur noch dorthin; die Verwaltung dort gibt es nur im Einrichtungsablauf.
   Wetter erfunden (test/mock.js), Ortssuche und Höhe gemockt, Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_favverwaltung.mjs [--shots]   Bilder: /tmp/fav-verwaltung*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : 28, dir: 300 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)) } }); return j };
const SHOTS = process.argv.includes('--shots');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(nm, lang) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: lang === 'en' ? 'en-GB' : 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(l => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec'); if (l) localStorage.setItem('bwLang', l) } catch (e) {} }, lang || '');
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || '';
    if (/\/v1\/elevation/.test(u)) return r.fulfill({ json: { elevation: [612] } });
    if (/geocoding/.test(u)) return r.fulfill({ json: { results: [{ name: 'Talwiese', admin1: 'Testkanton', country: 'Testland', latitude: 46.9, longitude: 7.4, elevation: 540 }] } });
    if (/open-meteo/.test(u) && !/ensemble/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.accept());
  await p.goto(H + '/__login?u=' + nm); await p.waitForTimeout(3500);
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet(); location.hash = '#fahrten' });
  /* neu laden: so startet die App direkt im Reiter Favoriten und muss das Wetter der Startplätze selbst holen (vorher blieb «Lade Wetter der Startplätze …» stehen) */
  await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(2500);
  for (let i = 0; i < 40 && !(await p.evaluate(() => !!document.querySelector('#mf-fav .favc'))); i++) await p.waitForTimeout(500); await p.waitForTimeout(600);
  return { ctx, p, ERR };
}
const st = p => p.evaluate(() => ({ cards: [...document.querySelectorAll('#mf-fav .favc .favh span:first-child')].map(x => x.textContent), stars: [...document.querySelectorAll('#mf-fav .favc .favstar')].map(b => ({ on: b.classList.contains('on'), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, lab: b.getAttribute('aria-label') })),
  rows: [...document.querySelectorAll('#mf-fav #ps-list .psrow')].map(r => ({ n: r.querySelector('.psn b').textContent, fav: r.querySelector('.psfav').getAttribute('aria-pressed') === 'true', ed: !!r.querySelector('[data-psed]'), del: !!r.querySelector('[data-psdel]') })),
  open: !!(document.querySelector('#fav-all') || {}).open, sum: ((document.querySelector('#fav-all > summary') || {}).textContent || '').replace(/\s+/g, ' ').trim(), add: [...document.querySelectorAll('#mf-fav button')].filter(b => /hinzufügen|Add/.test(b.textContent)).map(b => b.textContent.trim()),
  form: !!document.querySelector('#mf-fav #ps-form:not([hidden])'), favs: (BW.SET.sites || []).filter(s => s.fav).map(s => s.n), n: (BW.SET.sites || []).length, prof: document.querySelectorAll('#mf-fav a[href*="profil"]').length, docW: document.documentElement.scrollWidth, vw: innerWidth }));
const waitCards = async (p, k) => { for (let i = 0; i < 40 && (await p.evaluate(() => document.querySelectorAll('#mf-fav .favc').length)) !== k; i++) await p.waitForTimeout(500); await p.waitForTimeout(400) };
const openAll = p => p.evaluate(() => { const d = document.querySelector('#fav-all'); if (d && !d.open) d.open = true });

{ const { p, ERR } = await open('david'); let s = await st(p); const n0 = s.cards.length, all0 = s.n;
  ok(n0 >= 3 && s.stars.length === n0 && s.stars.every(x => x.on && x.w >= 39.5 && x.h >= 39.5 && x.lab === 'Favorit entfernen'), 'jede Favoriten-Karte hat einen Stern zum Entfernen, gross genug zum Antippen (' + s.cards.join(', ') + ')');
  ok(s.add.length === 1 && s.add[0] === '+ Startplatz hinzufügen' && !s.form && !s.prof && new RegExp('^Startplätze verwalten \\(' + all0 + '\\)$').test(s.sum), 'darunter genau EIN Knopf «+ Startplatz hinzufügen» und «' + s.sum + '» – kein Verweis mehr ins Profil');
  ok(s.open === (all0 <= 6), 'die Liste ist bei ' + all0 + ' Startplätzen ' + (all0 <= 6 ? 'offen' : 'zugeklappt (ab 7), ein Tipp öffnet sie'));
  await openAll(p); await p.waitForTimeout(200); s = await st(p);
  ok(s.rows.length === all0 && s.rows.every(r => r.ed && r.del) && s.rows.filter(r => r.fav).length === s.favs.length, 'Liste: alle ' + all0 + ' Startplätze mit Stern, «ändern» und «×»');
  /* 1 Favorit entfernen am Stern der Karte, in der Liste wieder zum Favoriten machen – ohne dass das Wetter neu lädt */
  const name = s.cards[n0 - 1]; await p.click('#mf-fav .favc:last-child .favstar'); await waitCards(p, n0 - 1); s = await st(p);
  ok(s.cards.length === n0 - 1 && !s.cards.includes(name) && s.n === all0 && s.open && s.rows.some(r => r.n.indexOf(name) === 0 && !r.fav), 'Stern an der Karte: «' + name + '» ist kein Favorit mehr, bleibt in der Liste (die offen bleibt)');
  await p.evaluate(nm => { const r = [...document.querySelectorAll('#ps-list .psrow')].find(x => x.querySelector('.psn b').textContent.indexOf(nm) === 0); r.querySelector('.psfav').click() }, name); await p.waitForTimeout(500); s = await st(p);
  ok(s.cards.length === n0 && s.cards.includes(name) && await p.evaluate(() => !!BW.ST.surf), 'Stern in der Liste: wieder Favorit, die Karte ist sofort zurück (Wetter nicht neu geladen)');
  /* 2 hinzufügen: über Koordinaten, Höhe automatisch, gleich Favorit; Eingabe übersteht das Neuzeichnen im Hintergrund */
  await p.click('#mf-fav #ps-add'); await p.waitForSelector('#ps-q', { timeout: 5000 }); await p.fill('#ps-n', 'Hügelwiese'); await p.evaluate(() => BWMF.render()); await p.waitForTimeout(200);
  ok(await p.evaluate(() => (document.querySelector('#ps-n') || {}).value) === 'Hügelwiese', 'das Formular bleibt stehen, auch wenn der Reiter sich im Hintergrund neu zeichnet');
  const f0 = await p.evaluate(() => ({ fav: document.querySelector('#ps-fv').checked, more: document.querySelector('#ps-more').open, vis: ['#ps-q', '#ps-c', '#ps-n', '#ps-gps', '#ps-mapb', '#ps-ok', '#ps-x'].every(q => { const e = document.querySelector(q); return e && e.getBoundingClientRect().height > 0 }), hid: ['#ps-e', '#ps-g', '#ps-no', '#ps-bg'].every(q => !!document.querySelector(q).closest('details:not([open])')), sw: document.querySelector('#ps-form label.sw').getBoundingClientRect().height }));
  ok(f0.fav && !f0.more && f0.vis && f0.hid && f0.sw >= 20, 'Formular einfach: Suche, Koordinaten, GPS, Karte, Name, «Favorit» (vorgewählt); Höhe, Gruppe, Notiz, Bergstartplatz unter «Mehr» ' + JSON.stringify(f0));
  if (SHOTS) await p.screenshot({ path: '/tmp/fav-verwaltung-form.png', fullPage: true });
  await p.fill('#ps-q', '47.0500, 7.6500'); await p.waitForTimeout(900); await p.click('#ps-ok'); await waitCards(p, n0 + 1); s = await st(p);
  let neu = await p.evaluate(() => (BW.SET.sites || []).find(x => x.n === 'Hügelwiese') || null);
  ok(neu && neu.fav === true && neu.elev === 612 && Math.abs(neu.lat - 47.05) < 1e-6 && s.n === all0 + 1 && !s.form && s.cards.includes('Hügelwiese') && s.rows.some(r => r.n === 'Hügelwiese' && r.fav), 'hinzugefügt über Koordinaten: Höhe automatisch (612 m), gleich Favorit, Karte mit Wetter erscheint, Formular schliesst');
  ok(await p.evaluate(() => (JSON.parse(localStorage.getItem('bw2set') || '{}').sites || []).some(x => x.n === 'Hügelwiese')), 'gespeichert (Gerät und damit Konto)');
  /* 3 über die Ortssuche, als Bergstartplatz (unter «Mehr») und ohne Favorit */
  await p.click('#mf-fav #ps-add'); await p.waitForSelector('#ps-q'); await p.fill('#ps-q', 'Talwi'); await p.waitForSelector('[data-psr="0"]', { timeout: 6000 }); await p.click('[data-psr="0"]'); await p.waitForTimeout(500);
  await p.click('#ps-more > summary'); await p.check('#ps-bg'); await p.uncheck('#ps-fv'); await p.click('#ps-ok'); await p.waitForTimeout(800); s = await st(p);
  neu = await p.evaluate(() => (BW.SET.sites || []).find(x => x.n === 'Talwiese') || null);
  ok(neu && neu.berg === true && !neu.fav && s.n === all0 + 2 && s.rows.some(r => r.n === 'Talwiese' && !r.fav) && !s.cards.includes('Talwiese'), 'über die Ortssuche angelegt, als Bergstartplatz und ohne Favorit: steht in der Liste, nicht bei den Karten');
  /* 4 ändern: umbenennen */
  await openAll(p); await p.evaluate(() => { const r = [...document.querySelectorAll('#ps-list .psrow')].find(x => x.querySelector('.psn b').textContent === 'Hügelwiese'); r.querySelector('[data-psed]').click() }); await p.waitForSelector('#ps-n');
  ok(await p.evaluate(() => /ändern/.test(document.querySelector('#ps-form h3').textContent) && document.querySelector('#ps-n').value === 'Hügelwiese' && document.querySelector('#ps-c').value === '47.05000, 7.65000'), '«ändern» öffnet dasselbe Formular mit den Angaben des Platzes');
  await p.fill('#ps-n', 'Hügelwiese Nord'); await p.click('#ps-ok'); await waitCards(p, n0 + 1); s = await st(p);
  ok(s.n === all0 + 2 && s.cards.includes('Hügelwiese Nord') && !s.cards.includes('Hügelwiese') && s.rows.some(r => r.n === 'Hügelwiese Nord'), 'umbenannt: Karte und Liste zeigen «Hügelwiese Nord», kein doppelter Platz');
  if (SHOTS) { await openAll(p); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/fav-verwaltung.png', fullPage: true }) }
  ok(s.docW <= s.vw + 1, 'Handy 390 px: nichts läuft seitlich über');
  /* 5 Import (CSV, Doppeltes übersprungen), Export, Teilen */
  await openAll(p); await p.evaluate(() => { document.querySelector('#fav-io').open = true });
  await p.setInputFiles('#mf-fav #ps-imp', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m\nWaldrand;46.95;7.50;600\nDoppelt;47.05;7.65;612\n') }); await p.waitForTimeout(900); s = await st(p);
  const im = await p.evaluate(() => (document.querySelector('#ps-im') || {}).textContent || '');
  ok(s.n === all0 + 3 && /1 Startplätze übernommen, 1 doppelt übersprungen/.test(im) && s.rows.some(r => r.n === 'Waldrand') && await p.evaluate(() => !!(document.querySelector('#fav-io') || {}).open), 'Import CSV im Reiter: 1 übernommen, 1 doppelt übersprungen – Meldung bleibt stehen (' + im + ')');
  const ex = await p.evaluate(() => ({ n: BWPS.parseImport('x.json', JSON.stringify(BWPS.list())).length, link: BWPS.shareLink() }));
  ok(ex.n === all0 + 3 && /\/profil\.html#plaetze=[A-Za-z0-9_-]+$/.test(ex.link), 'Export lässt sich wieder einlesen (' + ex.n + ' Plätze); der Teilen-Link führt auf die Übernahme-Seite');
  /* 6 löschen (mit Rückfrage) */
  for (const nm of ['Hügelwiese Nord', 'Talwiese', 'Waldrand']) { await openAll(p); await p.evaluate(nm => { const r = [...document.querySelectorAll('#ps-list .psrow')].find(x => x.querySelector('.psn b').textContent === nm); r.querySelector('[data-psdel]').click() }, nm); await p.waitForTimeout(500) }
  await waitCards(p, n0); s = await st(p);
  ok(s.n === all0 && s.cards.length === n0 && !s.rows.some(r => /Hügelwiese|Talwiese|Waldrand/.test(r.n)), '«×» löscht nach Rückfrage: die drei Testplätze sind weg, Karten und Liste stimmen (' + s.n + ')');
  /* 7 Name der Karte führt wie bisher in die Region */
  await p.click('#mf-fav .favc .favh'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => location.hash === '#region' || !document.querySelector('#t-region').hidden), 'Name der Karte antippen öffnet wie bisher die Region für diesen Startplatz');
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  /* 8 «Mein Profil»: nur noch der Verweis auf Favoriten; die Verwaltung dort ist ausgeblendet (sie bleibt für den Einrichtungsablauf) */
  await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1500);
  const pr = await p.evaluate(() => { const c = document.querySelector('#startplaetze'), vis = q => { const e = c.querySelector(q); return !!e && e.getBoundingClientRect().height > 0 }; return { go: vis('.ps-go a[href="/#fahrten"]'), txt: c.querySelector('.ps-go').textContent, list: vis('#ps-list'), add: vis('#ps-add'), imp: vis('#ps-imp') } });
  ok(pr.go && /Favoriten/.test(pr.txt) && !pr.list && !pr.add && !pr.imp, 'Mein Profil: «' + pr.txt.trim() + '» mit Knopf «Zu den Favoriten», keine zweite Verwaltung');
  await p.click('#startplaetze .ps-go a'); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => location.pathname === '/' && location.hash === '#fahrten' && !document.querySelector('#t-fahrten').hidden), 'der Knopf öffnet die App im Reiter «Favoriten»');
  await p.context().close(); }

/* 9 neues Konto ohne Startplätze: Region und Favoriten führen zum Hinzufügen, die Liste ist offen */
{ const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  await ctx.route(/api\.open-meteo\.com/, r => { try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(r.request().url())) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/\/v1\/elevation/.test(u)) return r.fulfill({ json: { elevation: [612] } }); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e)));
  await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(5000);
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); location.hash = '#region' }); await p.waitForTimeout(1500);
  const r0 = await p.evaluate(() => ({ head: (document.querySelector('#r-head') || {}).textContent || '', a: !!document.querySelector('#r-head a[href="#fahrten"]'), old: document.querySelectorAll('a[href*="profil.html#startplaetze"]').length, n: (BW.SET.sites || []).length }));
  ok(r0.n === 0 && /Noch kein Startplatz/.test(r0.head) && /Favoriten/.test(r0.head) && r0.a && !r0.old, 'neues Konto: Region zeigt «Noch kein Startplatz» und führt in den Reiter «Favoriten» ' + JSON.stringify(r0).slice(0, 400));
  await p.click('#r-head a[href="#fahrten"]'); await p.waitForTimeout(1500);
  const f = await p.evaluate(() => ({ tab: !document.querySelector('#t-fahrten').hidden, add: !!document.querySelector('#mf-fav #ps-add'), open: !!(document.querySelector('#fav-all') || {}).open, txt: (document.querySelector('#mf-fav') || {}).textContent || '' }));
  ok(f.tab && f.add && f.open && /Noch keine Startplätze/.test(f.txt), 'dort: «Noch keine Startplätze», der Knopf zum Hinzufügen und die offene Liste');
  await p.click('#mf-fav #ps-add'); await p.waitForSelector('#ps-q'); await p.fill('#ps-q', '46.9000, 7.4000'); await p.waitForTimeout(900); await p.fill('#ps-n', 'Erste Wiese'); await p.click('#ps-ok');
  for (let i = 0; i < 40 && !(await p.evaluate(() => !!document.querySelector('#mf-fav .favc'))); i++) await p.waitForTimeout(500);
  const g = await p.evaluate(() => ({ n: (BW.SET.sites || []).length, card: [...document.querySelectorAll('#mf-fav .favc .favh span:first-child')].map(x => x.textContent), sel: (() => { location.hash = '#region'; return 1 })() })); await p.waitForTimeout(2500);
  const sel = await p.evaluate(() => { const s = document.querySelector('select[data-q="site"]'); return s ? [...s.options].map(o => o.textContent) : [] });
  ok(g.n === 1 && g.card.includes('Erste Wiese') && sel.includes('Erste Wiese'), 'erster Startplatz angelegt: Karte mit Wetter in «Favoriten», in der Region wählbar');
  await p.evaluate(() => { BW.SET.sites = []; BW.saveSet() }); await p.waitForTimeout(1500);
  ok(!ERR.length, 'keine Skriptfehler (neues Konto)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await ctx.close(); }

/* 10 Englisch */
{ const { p, ERR } = await open('david', 'en'); await openAll(p); await p.waitForTimeout(800);
  const e = await p.evaluate(() => ({ add: (document.querySelector('#mf-fav #ps-add') || {}).textContent, sum: ((document.querySelector('#fav-all > summary') || {}).textContent || '').replace(/\s+/g, ' ').trim(), ed: (document.querySelector('#ps-list [data-psed]') || {}).textContent, sh: (document.querySelector('#mf-fav #ps-share') || {}).textContent, io: (document.querySelector('#fav-io > summary') || {}).textContent }));
  ok(/^\+ Add/.test(e.add) && /^Manage launch sites \(\d+\)$/.test(e.sum) && /edit|change/i.test(e.ed) && /share/i.test(e.sh) && /Import/.test(e.io) && !/[äöü]|Startpl|verwalten|hinzuf/.test(e.add + e.sum + e.ed + e.sh + e.io), 'Englisch: ' + e.add + ' · ' + e.sum + ' · ' + e.ed + ' · ' + e.sh + ' · ' + e.io);
  ok(!ERR.length, 'keine Skriptfehler (Englisch)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden'); process.exit(bad ? 1 : 0);
