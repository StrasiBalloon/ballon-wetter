/* Favoriten direkt im Reiter verwalten (David 1.1.2027: «Die Favoriten-Verwaltung muss noch einfacher gestaltet sein» – «Direkt im Reiter»).
   Im Reiter «Favoriten», Abschnitt «Startplätze»: Stern an jeder Karte (ein Tipp entfernt den Favoriten), die übrigen Startplätze als Knöpfe mit Stern
   (ein Tipp macht sie zum Favoriten), «+ Ort hinzufügen» mit der Ortssuche (neuer Ort wird Startplatz und gleich Favorit) – ohne Umweg über «Mein Profil».
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_favverwaltung.mjs [--shots]   Bild: /tmp/fav-verwaltung.png */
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
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
  await p.goto(H + '/__login?u=' + nm); await p.waitForTimeout(3500);
  await p.evaluate(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet(); location.hash = '#fahrten' });
  /* neu laden: so startet die App direkt im Reiter Favoriten und muss das Wetter der Startplätze selbst holen (vorher blieb «Lade Wetter der Startplätze …» stehen) */
  await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(2500);
  for (let i = 0; i < 40 && !(await p.evaluate(() => !!document.querySelector('#mf-fav .favc'))); i++) await p.waitForTimeout(500); await p.waitForTimeout(600);
  return { ctx, p, ERR };
}
const st = p => p.evaluate(() => ({ cards: [...document.querySelectorAll('#mf-fav .favc .favh span:first-child')].map(x => x.textContent), stars: [...document.querySelectorAll('#mf-fav .favc .favstar')].map(b => ({ on: b.classList.contains('on'), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, lab: b.getAttribute('aria-label') })), chips: [...document.querySelectorAll('#mf-fav .favadd')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), favs: (BW.SET.sites || []).filter(s => s.fav).map(s => s.n), n: (BW.SET.sites || []).length, box: !!document.querySelector('#mf-fav .favnew'), btn: (document.querySelector('#mf-fav [data-favnew]') || {}).textContent, docW: document.documentElement.scrollWidth, vw: innerWidth }));
const waitCards = async (p, k) => { for (let i = 0; i < 40 && (await p.evaluate(() => document.querySelectorAll('#mf-fav .favc').length)) !== k; i++) await p.waitForTimeout(500); await p.waitForTimeout(400) };

{ const { p, ERR } = await open('david'); let s = await st(p); const n0 = s.cards.length, all0 = s.n, chips0 = s.chips.length;
  ok(n0 >= 3 && s.stars.length === n0 && s.stars.every(x => x.on && x.w >= 39.5 && x.h >= 39.5 && x.lab === 'Favorit entfernen'), 'jede Favoriten-Karte hat einen Stern zum Entfernen, gross genug zum Antippen (' + s.cards.join(', ') + ')');
  ok(s.btn === '+ Ort hinzufügen' && !s.box && s.chips.every(c => /^☆ /.test(c)) && chips0 === all0 - s.favs.length, 'darunter «+ Ort hinzufügen» und die übrigen Startplätze als Knöpfe mit Stern (' + (s.chips.join(', ') || 'keine') + ')');
  /* 1 Favorit entfernen: ein Tipp auf den Stern */
  const name = s.cards[n0 - 1]; await p.click('#mf-fav .favc:last-child .favstar'); await waitCards(p, n0 - 1); s = await st(p);
  ok(s.cards.length === n0 - 1 && !s.cards.includes(name) && s.chips.length === chips0 + 1 && s.chips.includes('☆ ' + name) && s.n === all0 && !s.favs.some(f => f.indexOf(name) === 0), 'Stern antippen: «' + name + '» ist kein Favorit mehr, bleibt aber Startplatz und steht unter «Weitere Startplätze»');
  if (SHOTS) await p.screenshot({ path: '/tmp/fav-verwaltung.png', fullPage: true });
  /* 2 wieder zum Favoriten: ein Tipp auf den Knopf */
  await p.evaluate(nm => { const b = [...document.querySelectorAll('#mf-fav .favadd')].find(x => x.textContent.replace(/\s+/g, ' ').trim() === '☆ ' + nm); b.click() }, name); await waitCards(p, n0); s = await st(p);
  ok(s.cards.length === n0 && s.cards.includes(name) && s.chips.length === chips0, 'Knopf «☆ ' + name + '» antippen: wieder Favorit, Karte ist zurück');
  /* 3 neuer Ort über die Suche */
  await p.click('#mf-fav [data-favnew]'); await p.waitForSelector('#sb-q-fav', { timeout: 5000 }); s = await st(p);
  ok(s.box && s.btn === 'Fertig', '«+ Ort hinzufügen» öffnet die Ortssuche direkt im Reiter');
  await p.fill('#sb-q-fav', 'abc'); await p.evaluate(() => BWMF.render()); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.querySelector('#sb-q-fav') && document.querySelector('#sb-q-fav').value) === 'abc', 'die Eingabe bleibt stehen, auch wenn der Reiter sich im Hintergrund neu zeichnet');
  await p.fill('#sb-q-fav', '47.0500, 7.6500'); await p.waitForSelector('#sb-r-fav .sbhit', { timeout: 8000 }); await p.waitForTimeout(2500); await p.click('#sb-r-fav .sbhit'); await waitCards(p, n0 + 1); s = await st(p);
  const neu = await p.evaluate(() => { const o = (BW.SET.sites || []).find(x => Math.abs(x.lat - 47.05) < 1e-4 && Math.abs(x.lon - 7.65) < 1e-4); return o ? { n: o.n, fav: !!o.fav, id: o.id } : null });
  ok(neu && neu.fav && s.n === all0 + 1 && !s.box && s.cards.length === n0 + 1 && s.btn === '+ Ort hinzufügen', 'Ort gewählt: neuer Startplatz, gleich Favorit, die Suche schliesst und die neue Karte erscheint mit Wetter (' + (neu && neu.n) + ')');
  ok(neu && neu.n.length > 3 && neu.n !== 'Startplatz', 'der neue Startplatz hat einen brauchbaren Namen, auch wenn die Ortssuche keinen liefert (' + (neu && neu.n) + ')');
  /* 4 denselben Ort nochmals: kein Doppelter */
  await p.click('#mf-fav .favc:last-child .favstar'); await waitCards(p, n0); await p.click('#mf-fav [data-favnew]'); await p.waitForSelector('#sb-q-fav'); await p.fill('#sb-q-fav', '47.0500, 7.6500'); await p.waitForSelector('#sb-r-fav .sbhit', { timeout: 8000 }); await p.waitForTimeout(2500); await p.click('#sb-r-fav .sbhit'); await waitCards(p, n0 + 1); s = await st(p);
  ok(s.n === all0 + 1 && s.cards.length === n0 + 1, 'derselbe Ort nochmals gewählt: wird wieder Favorit, kein doppelter Startplatz');
  ok(s.docW <= s.vw + 1, 'Handy 390 px: nichts läuft seitlich über');
  /* 5 Karte antippen führt weiter in die Region (wie bisher), der Stern nicht */
  await p.click('#mf-fav .favc .favh'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => location.hash === '#region' || !document.querySelector('#t-region').hidden), 'Name der Karte antippen öffnet wie bisher die Region für diesen Startplatz');
  /* aufräumen: der Testort wieder weg (Testkonto) */
  await p.evaluate(() => { BW.SET.sites = (BW.SET.sites || []).filter(x => !(Math.abs(x.lat - 47.05) < 1e-4 && Math.abs(x.lon - 7.65) < 1e-4)); BW.saveSet() });
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
  await p.context().close(); }
/* Englisch */
{ const { p, ERR } = await open('david', 'en'); await p.waitForTimeout(1000); await p.click('#mf-fav .favc:last-child .favstar'); await p.waitForTimeout(1200);
  const t = await p.evaluate(() => ({ btn: document.querySelector('#mf-fav [data-favnew]').textContent, mg: [...document.querySelectorAll('#mf-fav .favmg .note, #mf-fav .favmg [data-favnew]')].map(x => x.textContent.trim()).join(' | '), lab: document.querySelector('#mf-fav .favc .favstar').getAttribute('aria-label') }));
  ok(t.btn === '+ Add a place' && /More launch sites/.test(t.mg) && /rename or delete in the profile/.test(t.mg) && !/Startpl|hinzuf|Profil/.test(t.mg) && t.lab === 'Remove favourite', 'Englisch: Verwaltung übersetzt (' + t.mg.trim().slice(0, 90) + ' | ' + t.lab + ')');
  await p.click('#mf-fav .favadd'); await p.waitForTimeout(800); ok(!ERR.length, 'keine Skriptfehler (Englisch)' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : '')); await p.context().close(); }
await br.close(); srv.kill();
console.log('\n' + (bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden')); process.exit(bad ? 1 : 0);
