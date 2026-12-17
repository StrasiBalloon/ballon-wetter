/* «Meine Fahrten»: jede Fahrt ansehen und einzeln löschen (Auftrag David 16.12.2026, 14:32).
   Prüft: jede Stufe (Heute, Läuft, Beobachtet, Gefahren, Abgesagt/Archiv, Spontanfahrt, Geteilt, Nachgerechnet) hat «Ansehen» und «Löschen» (laufende: Hinweis statt Löschen);
   Ansicht #fahrten&f=<id> mit Karte (Plan + Spur aus dem Konto), Eckdaten, Plan gegen Ist, Wetterstand, GPX/KML; Zurück; Löschen mit Rückfrage auf der Seite (kein Browser-Dialog)
   entfernt alle Schlüssel (Fahrt, Spur, wxsnap, Teilen-Link, verknüpfte Live-Fahrt); fremdes Konto darf nicht löschen; laufende Fahrt geschützt; Handy und Desktop, hell und dunkel.
   Attrappen: test/track_srv.mjs (echte Functions, KV im Speicher, /__kv zum Nachsehen), Wetter gesperrt, Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_fahrtansicht.mjs   Bilder: /tmp/fa-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const keys = async p => (await fetch(H + '/__kv?p=' + encodeURIComponent(p))).json(), put = (k, v) => fetch(H + '/__kv?k=' + encodeURIComponent(k), { method: 'POST', body: typeof v === 'string' ? v : JSON.stringify(v) });
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 }, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
await ctx.route(u => !/localhost/.test(u.host), r => r.abort());
const p = await ctx.newPage(), ERR = [], DLG = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => { DLG.push(d.message()); d.dismiss() });
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
await p.goto(H + '/__login?u=thomas'); await wait(4000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click(); BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() });
const E = 'thomas@example.org';
/* ---------- Testfahrten: heute, beobachtet, abgesagt, archiviert, gefahren (mit Spur im Konto), dazu Spontanspur, Nachrechnung, geteilte Fahrt, meteoblue-Momentaufnahme, Live-Fahrt ---------- */
const ids = await ev(async () => { const now = Date.now(), mid = new Date(new Date().toDateString()).getTime() + 864e5, tH = Math.min(now + 40 * 60000, mid - 2 * 60000);
  const mkPath = (t0, n) => { const a = []; for (let i = 0; i <= n; i++)a.push({ lat: 46.996 + i * 0.01, lon: 7.66 + i * 0.03, t: t0 + i * 15 * 60000, alt: 600 + Math.min(i, 6) * 150 }); return a };
  const P = window.BWP, post = b => fetch('/api/trips', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const mk = async (o, t0) => (await post({ action: 'save', watch: true, trip: Object.assign({ set: { lift: { ball: 'M-130' } }, site: { id: 'hasle', n: 'Hasle', lat: 46.996, lon: 7.66, elev0: 580 }, path: P.enc({ path: mkPath(t0, 12) }), t0, t1: t0 + 3 * 36e5, kind: 'weit', sum: { ok: true, lv: 0, dist: 40, dur: 180, maxAlt: 1500, end: { lat: 47.116, lon: 8.02 }, warns: [] } }, o) })).id;
  const heute = await mk({ title: 'Heute ab Hasle' }, tH), beob = await mk({ title: 'Beobachtet ab Hasle' }, now + 3 * 864e5), abg = await mk({ title: 'Abgesagt ab Hasle' }, now + 2 * 864e5), arch = await mk({ title: 'Archiv ab Hasle' }, now + 4 * 864e5);
  const gef = await mk({ title: 'Gefahren ab Hasle' }, now - 2 * 36e5);
  await post({ action: 'cancel', id: abg, on: true }); await post({ action: 'archive', id: arch, on: true });
  const pts = []; for (let i = 0; i < 300; i++)pts.push({ lat: 46.996 + i * 0.0004, lon: 7.66 + i * 0.0011, t: now - 2 * 36e5 + i * 12000, alt: 600 + Math.min(i, 80) * 10 });
  const fl = await post({ action: 'flown', id: gef, trk: BWC.encTrk(pts), fl: { t0: pts[0].t, t1: pts[299].t, dist: 31.2, maxAlt: 1400, n: 300, dev: 6.5, end: { lat: pts[299].lat, lon: pts[299].lon } } });
  /* Spontanspur von gestern nur auf diesem Gerät */
  const L = [{ id: 'tsp1', title: 'Spontanfahrt gestern', t0: now - 864e5, t1: now - 864e5 + 36e5, dist: 9.4, maxAlt: 1100, pts: pts.slice(0, 120).map(q => Object.assign({}, q, { t: q.t - 864e5 + 2 * 36e5 })), trip: null }];
  localStorage.setItem('bwTracks', JSON.stringify(L));
  return { heute, beob, abg, arch, gef, fl: fl.ok, now } });
ok(ids.fl && ids.gef && ids.heute, 'Testfahrten angelegt, gefahrene Fahrt mit Spur im Konto');
const now = ids.now;
await put('wxs:' + E + ':123456:' + ids.gef, { v: 1 }); await put('wxs:' + E + ':123457:' + ids.beob, { v: 1 });
await put('shrx:' + E + ':abcabc0000000000000000000000000000a1', { title: 'Gefahren ab Hasle', t0: now - 2 * 36e5, exp: now + 864e5, made: now - 864e5 }); await put('shr:abcabc0000000000000000000000000000a1', { title: 'Gefahren ab Hasle' });
await put('shrx:' + E + ':fedfed0000000000000000000000000000b2', { title: 'Andere Fahrt', t0: now + 5 * 864e5, exp: now + 864e5, made: now - 864e5 }); await put('shr:fedfed0000000000000000000000000000b2', { title: 'Andere Fahrt' });
await put('nach:' + E + ':n1abc', { id: 'n1abc', at: now - 864e5, name: 'Nachrechnung Test', model: 'icon_d2', tot: { k: 1.1, dd: 4, ve: 6.2 }, bands: [], tracks: [{ id: 'x', t0: now - 3 * 864e5, t1: now - 3 * 864e5 + 36e5, dist: 12, seg: [[900, 1, 10, 9, 80, 75]] }] });
/* Live-Fahrt zur gefahrenen Fahrt (Fahrtenbuch) und eine laufende zur beobachteten */
const rides = await ev(async ([g, b]) => { const P = x => fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) }).then(r => r.json());
  const a = await P({ action: 'create', trip: g }), c = await P({ action: 'create', trip: b }); return { a: a.id, c: c.id } }, [ids.gef, ids.beob]);
{ const r = JSON.parse(await (await fetch(H + '/__kv?p=__nix')).text() || '[]'); void r }
ok(rides.a && rides.c, 'Live-Fahrten zu «Gefahren» und «Beobachtet» angelegt');
/* laufend machen: Status live (wie nach dem ersten Punkt) */
{ const k = 'trk:' + rides.c, cur = await ev(async k => (await (await fetch('/__kv?p=' + encodeURIComponent(k))).json()), k); void cur }
await ev(async id => { const r = await fetch('/api/track?ride=' + id, { cache: 'no-store' }).then(x => x.json()); return r }, rides.c);
{ const raw = await (await fetch(H + '/__kvget?k=trk:' + rides.c)).text().catch(() => ''); void raw }

await p.reload(); await wait(3500);
await ev(() => document.querySelector('#tabs button[data-tab="fahrten"]').click()); await wait(1500);
/* «Läuft»: Cockpit für die Fahrt von heute bereit machen */
await ev(id => { BWMF.cockpit(id); BWC.close() }, ids.heute); await wait(600); await ev(() => BWMF.render()); await wait(300);
const per = await ev(() => { const r = {}; for (const s of ['mf-heute', 'mf-lauf', 'mf-beob', 'mf-gef', 'mf-arch', 'shr', 'mf-nach']) { const el = document.getElementById(s); if (!el) { r[s] = null; continue } if (el.tagName === 'DETAILS') el.open = true;
    r[s] = [...el.querySelectorAll('.mf-card')].map(c => ({ t: (c.querySelector('h3') || {}).textContent, v: !!c.querySelector('[data-mfview],[data-mfopen]'), d: !!c.querySelector('[data-mfdel]'), run: !!c.querySelector('.mf-runhint') })) } return r });
const every = (s, f) => per[s] && per[s].length && per[s].every(f);
ok(every('mf-lauf', c => c.v && c.run && !c.d), 'Läuft: «Ansehen», Löschen erst nach «Fahrt beenden» (Hinweis)');
ok(every('mf-beob', c => c.v && c.d) && every('mf-gef', c => c.v && c.d) && every('mf-arch', c => c.v && c.d), 'Beobachtet, Gefahren (Konto und Gerät), Abgesagt/Archiv: jede Karte «Ansehen» und «Löschen» (' + ['mf-beob', 'mf-gef', 'mf-arch'].map(s => s + ':' + (per[s] || []).length).join(' ') + ')');
ok(every('shr', c => c.v && c.d) && every('mf-nach', c => c.v && c.d), 'Geteilt und Nachgerechnet: «Ansehen» und «Löschen»');
await ev(() => { BWC.S.arm = false; BWC.S.trip = null; BWMF.render() }); await wait(300);
ok(await ev(() => [...document.querySelectorAll('#mf-heute .mf-card')].every(c => c.querySelector('[data-mfview],[data-mfopen]') && c.querySelector('[data-mfdel]'))), 'Heute: «Ansehen» und «Löschen»');

/* ---------- Ansicht einer gefahrenen Fahrt: Spur aus dem Konto (nicht vom Gerät) ---------- */
await ev(() => localStorage.setItem('bwTracks', JSON.stringify(JSON.parse(localStorage.getItem('bwTracks')).filter(x => !x.trip))));
await p.locator('#mf-gef .mf-card', { hasText: 'Gefahren ab Hasle' }).locator('[data-mfview]').click(); await wait(2000);
const v = await ev(() => ({ h: location.hash, t: document.querySelector('#mf-main').textContent.replace(/\s+/g, ' '), map: !!document.querySelector('#mfv-map canvas'), tr: (BWMF.MF.trk[location.hash.split('f=')[1]] || []).length }));
ok(new RegExp('^#fahrten&f=' + ids.gef + '$').test(v.h) && /Gefahren ab Hasle/.test(v.t), 'Ansicht im Reiter, Adresse #fahrten&f=<id>');
ok(v.map && v.tr === 300 && /rot = gefahrene Spur/.test(v.t), 'Karte mit Plan und gefahrener Spur (300 Punkte aus dem Konto geladen)');
if(process.env.DBG)console.log(v.t.slice(v.t.indexOf('Eckdaten'),v.t.indexOf('Eckdaten')+900));ok(/Eckdaten/.test(v.t) && /StartplatzHasle/.test(v.t) && /BallonM-130/.test(v.t) && /Strecke31[.,]2 km/.test(v.t) && /Plan gegen Ist/.test(v.t) && /6[.,]5 km vom Plan/.test(v.t) && /Wetter- und Modellstand/.test(v.t), 'Eckdaten (Startplatz, Ballon, Strecke), Plan gegen Ist (Landung 6.5 km vom Plan), Wetter- und Modellstand');
ok(await ev(() => !!document.querySelector('[data-mfvx="gpx"]') && !!document.querySelector('[data-mfvx="kml"]') && !!document.querySelector('#mf-main [data-mfnach]') && /<coordinates>7\.660000,46\.996000,600/.test(BWMF.kml('x', [{ lat: 46.996, lon: 7.66, alt: 600 }, { lat: 47, lon: 7.7, alt: 700 }]))), 'GPX, KML (gültige Koordinaten lon,lat,alt) und Nachrechnen');
{ const fl = await ev(() => ({ n: !!document.querySelector('#mf-main [data-mfnach]'), r: [...document.querySelectorAll('#mf-main a')].some(a => /Mit aktuellem Wetter neu rechnen/.test(a.textContent)) }));
  await ev(id => { location.replace('#fahrten&f=' + id) }, ids.beob); await wait(1500);
  const nf = await ev(() => ({ n: !!document.querySelector('#mf-main [data-mfnach]'), r: [...document.querySelectorAll('#mf-main a')].some(a => /Mit aktuellem Wetter neu rechnen/.test(a.textContent) && /^#trip=/.test(a.getAttribute('href').replace('/', ''))) }));
  ok(fl.n && !fl.r && !nf.n && nf.r, 'gefahren: «Nachrechnen» (Spur gegen Prognose); noch nicht gefahren: nur «Mit aktuellem Wetter neu rechnen», kein «Nachrechnen» (' + JSON.stringify([fl, nf]) + ')');
  await ev(id => { location.replace('#fahrten&f=' + id) }, ids.gef); await wait(1500) }
{ const c = await ev(() => { const s = (d, e, lv, w) => ({ ok: true, lv, dist: d, dur: 400, maxAlt: 4500, end: e, warns: w || [] });
    const a = BWTRIP.compare(s(440, { lat: 49.70, lon: 12.03 }, 1), s(200, { lat: 49.47, lon: 11.71 }, 1)), b = BWTRIP.compare(s(440, { lat: 49.70, lon: 12.03 }, 0), s(440, { lat: 49.70, lon: 12.03 }, 2)),
      d = BWTRIP.compare(s(440, { lat: 49.70, lon: 12.03 }, 0), s(440, { lat: 49.70, lon: 12.03 }, 0, ['Luftraum CTR Test']));
    return { a: a.rows.map(r => [r.n, r.l, r.a, r.b]), aAll: a.all, bAll: b.all, dAll: d.all } });
  ok(c.a.every(r => r[0] === 'Bewertung' || r[0] === 'Warnungen' || r[1] <= 1) && c.aAll === 1 && c.bAll === 2 && c.dAll === 2, 'Vergleich: Strecke −55 %, Landeort 35 km → höchstens gelb; rot nur bei schlechterer Bewertung oder neuer Luftraumwarnung (' + JSON.stringify([c.aAll, c.bAll, c.dAll]) + ')');
  const lo = c.a.find(r => r[0] === 'Landeort'); ok(lo && !/°N/.test(lo[2] + lo[3]), 'Landeort mit Ortsnamen statt Koordinaten: «' + (lo && lo[2]) + '» → «' + (lo && lo[3]) + '»') }
for (const [w, h, cs] of [[390, 844, 'light'], [390, 844, 'dark'], [1280, 900, 'light'], [1280, 900, 'dark']]) { await p.setViewportSize({ width: w, height: h }); await p.emulateMedia({ colorScheme: cs }); await ev(() => { const e = document.querySelector('#mf-main'); e.dataset.k = ''; BWMF.render() }); await wait(900);
  if(process.env.DBG)console.log(await ev(() => [...document.querySelectorAll('#mf-main *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 5).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right))));
  ok(await ev(() => document.documentElement.scrollWidth - window.innerWidth <= 1), 'Ansicht ' + w + ' px ' + cs + ': nichts ragt hinaus'); await p.screenshot({ path: '/tmp/fa-ansicht-' + w + '-' + cs + '.png', fullPage: w > 500 }) }
await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: 'light' });
await p.goBack(); await wait(1200);
ok(await ev(() => location.hash === '#fahrten' && !!document.querySelector('#mf-gef') && !document.querySelector('.mf-vw')), 'Zurück (Browser) führt zur Liste');
/* Karte antippen öffnet die Ansicht, «← Meine Fahrten» führt zurück */
await p.locator('#mf-beob .mf-card h3').first().click(); await wait(900);
ok(await ev(id => location.hash === '#fahrten&f=' + id && /Noch nicht gefahren/.test(document.querySelector('#mf-main').innerText), ids.beob), 'ganze Karte antippbar → Ansicht (beobachtet: «Noch nicht gefahren»)');
await ev(() => document.querySelector('[data-mfback]').click()); await wait(900);
ok(await ev(() => !document.querySelector('.mf-vw') && !!document.querySelector('#mf-beob')), '«← Meine Fahrten» zurück zur Liste');
/* Spontanspur, Nachrechnung, geteilte Fahrt: eigene Ansicht */
for (const [vid, re] of [['Ltsp1', /Spontanfahrt gestern[\s\S]*Strecke\s+9[.,]4 km/], ['Nn1abc', /Nachrechnung Test[\s\S]*Windfehler\s+6[.,]2 km\/h/], ['Sabcabc0000000000000000000000000000a1', /Gefahren ab Hasle[\s\S]*Momentaufnahme öffnen/]]) {
  await ev(id => { location.hash = '#fahrten&f=' + id }, vid); await wait(900); ok(await ev(re => new RegExp(re).test(document.querySelector('#mf-main').innerText), re.source), 'Ansicht ' + vid[0] + ': ' + re.source.slice(0, 40)) }
await ev(() => { location.hash = '#fahrten' }); await wait(800);

/* ---------- Löschen ---------- */
const before = { trip: await keys('trip:' + E + ':' + ids.gef), trk: await keys('tripk:' + E + ':' + ids.gef), wxs: await keys('wxs:' + E + ':123456:' + ids.gef), shr: await keys('shr:abcabc'), shx: await keys('shrx:' + E + ':abcabc'), ride: await keys('trk:' + rides.a) };
ok(Object.values(before).every(x => x.length === 1), 'vorher im Speicher: Fahrt, Spur, wxsnap, Teilen-Link (2 Schlüssel), Live-Fahrt');
/* fremdes Konto darf nicht löschen */
{ const lg = await fetch(H + '/__login?u=david', { redirect: 'manual' }), ck = (lg.headers.get('set-cookie') || '').split(';')[0];
  const r = await fetch(H + '/api/trips', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'del', id: ids.gef }) });
  ok(r.status === 404 && (await keys('trip:' + E + ':' + ids.gef)).length === 1 && (await keys('tripk:' + E + ':' + ids.gef)).length === 1, 'fremdes Konto: Löschen abgelehnt (404), nichts entfernt') }
/* Rückfrage auf der Seite: erster Tipp fragt, «Abbrechen» lässt alles stehen */
const gefCard = () => p.locator('#mf-gef .mf-card', { hasText: 'Gefahren ab Hasle' });
await gefCard().locator('[data-mfdel]').click(); await wait(300);
ok(await gefCard().locator('.mf-delq', { hasText: 'Wirklich löschen?' }).count() === 1, 'erster Tipp: «Wirklich löschen?» mit «Ja, löschen» und «Abbrechen» auf der Seite');
await gefCard().locator('[data-mfdelno]').click(); await wait(300);
ok(await gefCard().locator('.mf-delq').count() === 0 && (await keys('trip:' + E + ':' + ids.gef)).length === 1, '«Abbrechen»: nichts gelöscht');
const badge0 = await ev(() => { const b = document.querySelector('#tabs button[data-tab="fahrten"] .mf-badge'); return b.hidden ? 0 : +b.textContent });
await gefCard().locator('[data-mfdel]').click(); await wait(200); await gefCard().locator('[data-mfdelok]').click(); await wait(1800);
const after = { trip: await keys('trip:' + E + ':' + ids.gef), trk: await keys('tripk:' + E + ':' + ids.gef), wxs: await keys('wxs:' + E + ':123456:' + ids.gef), shr: await keys('shr:abcabc'), shx: await keys('shrx:' + E + ':abcabc'), ride: await keys('trk:' + rides.a), other: await keys('shr:fedfed'), wxo: await keys('wxs:' + E + ':123457:' + ids.beob) };
ok(['trip', 'trk', 'wxs', 'shr', 'shx', 'ride'].every(k => after[k].length === 0), 'gelöscht: Fahrt, Spur, wxsnap, Teilen-Link, verknüpfte Live-Fahrt');
ok(after.other.length === 1 && after.wxo.length === 1, 'andere Fahrten bleiben (anderer Teilen-Link, wxsnap der beobachteten Fahrt)');
ok(await ev(() => !/Gefahren ab Hasle/.test(document.querySelector('#mf-gef').textContent)) && /Fahrt gelöscht/.test(await ev(() => document.querySelector('.mf-top [role=status]').textContent)), 'Karte verschwindet, Meldung «Fahrt gelöscht»');
ok(await ev(b0 => { const b = document.querySelector('#tabs button[data-tab="fahrten"] .mf-badge'); return (b.hidden ? 0 : +b.textContent) === b0 }, badge0), 'Zahl im Reiter stimmt (gefahrene Fahrt zählte nicht)');
/* laufende Live-Fahrt schützt die Fahrt (Server) */
await put('trk:' + rides.c, Object.assign(JSON.parse(await ev(async id => JSON.stringify(await (await fetch('/api/track?ride=' + id)).json()), rides.c)).ride || {}, { id: rides.c, owner: E, trip: ids.beob, status: 'live' }));
{ const j = await ev(id => fetch('/api/trips', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'del', id }) }).then(r => r.json().then(x => Object.assign(x, { st: r.status }))), ids.beob);
  ok(j.st === 409 && j.code === 'running' && /Fahrt beenden/.test(j.reason) && (await keys('trip:' + E + ':' + ids.beob)).length === 1, 'laufende Live-Fahrt: Löschen abgelehnt mit Hinweis «zuerst Fahrt beenden»') }
/* Cockpit läuft für diese Fahrt: schon in der App geschützt */
await ev(id => { BWC.S.arm = true; BWC.S.trip = { id }; BWMF.doDel('trip:' + id) }, ids.heute); await wait(500);
ok(/zuerst im Cockpit «Fahrt beenden»/.test(await ev(() => BWMF.MF.msg)) && (await keys('trip:' + E + ':' + ids.heute)).length === 1, 'Cockpit bereit/zeichnet auf: Löschen in der App gesperrt mit Hinweis');
await ev(() => { BWC.S.arm = false; BWC.S.trip = null });
/* Heute-Fahrt jetzt löschen → Zahl im Reiter sinkt */
const b1 = await ev(() => { const b = document.querySelector('#tabs button[data-tab="fahrten"] .mf-badge'); return b.hidden ? 0 : +b.textContent });
await ev(() => BWMF.render()); await wait(200);
await p.locator('#mf-heute .mf-card', { hasText: 'Heute ab Hasle' }).locator('[data-mfdel]').click(); await wait(200); await p.locator('#mf-heute [data-mfdelok]').click(); await wait(1500);
ok(await ev(b1 => { const b = document.querySelector('#tabs button[data-tab="fahrten"] .mf-badge'); return (b.hidden ? 0 : +b.textContent) === b1 - 1 }, b1) && (await keys('trip:' + E + ':' + ids.heute)).length === 0, 'Heute-Fahrt gelöscht, Zahl im Reiter um 1 kleiner');
/* Nachrechnung, geteilte Fahrt, Spur nur auf dem Gerät, abgesagte Fahrt aus der Ansicht */
await p.locator('#mf-nach').evaluate(d => d.open = true); await p.locator('#mf-nach [data-mfdel]').click(); await wait(200); await p.locator('#mf-nach [data-mfdelok]').click(); await wait(1200);
ok((await keys('nach:' + E + ':n1abc')).length === 0, 'Nachrechnung gelöscht');
await p.locator('#shr').evaluate(d => d.open = true); await p.locator('#shr [data-mfdel]').first().click(); await wait(200); await p.locator('#shr [data-mfdelok]').click(); await wait(1200);
if(process.env.DBG)console.log(await ev(()=>JSON.stringify({s:BWMF.MF.shr,m:BWMF.MF.msg})));ok((await keys('shr:fedfed')).length === 0 && (await keys('shrx:' + E + ':fedfed')).length === 0, 'geteilte Fahrt zurückgezogen und gelöscht');
await p.locator('#mf-gef .mf-card', { hasText: 'Spontanfahrt' }).locator('[data-mfdel]').click(); await wait(200); await p.locator('#mf-gef [data-mfdelok]').click(); await wait(800);
ok(await ev(() => !JSON.parse(localStorage.getItem('bwTracks') || '[]').some(x => x.id === 'tsp1')), 'Spur nur auf diesem Gerät gelöscht');
await ev(id => { location.hash = '#fahrten&f=' + id }, ids.abg); await wait(900); await p.locator('.mf-vw [data-mfdel]').click(); await wait(200); await p.locator('.mf-vw [data-mfdelok]').click(); await wait(1500);
ok((await keys('trip:' + E + ':' + ids.abg)).length === 0 && await ev(() => location.hash === '#fahrten' && !document.querySelector('.mf-vw')), 'Löschen aus der Ansicht: Fahrt weg, zurück zur Liste');
await p.screenshot({ path: '/tmp/fa-liste-390.png', fullPage: true });
ok(!DLG.length, 'kein Browser-Dialog (confirm/alert)' + (DLG.length ? ': ' + DLG.join(' | ') : ''));
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Tests «Fahrt ansehen und löschen» fehlgeschlagen' : 'alle ' + n + ' Tests «Fahrt ansehen und löschen» bestanden'); process.exit(bad ? 1 : 0);
