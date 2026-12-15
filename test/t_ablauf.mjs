/* Geführter Ablauf mit 9 Schritten (flow.js) im echten Browser, Handy 390 px:
   Schritt 1 Art (Karten), Reiter-Abkürzung überspringt Schritt 1, Art wählen nimmt den Zeitraum mit, Art filtert Ballone und Eckdaten,
   9 Schritte vor/zurück mit erhaltenen Eingaben, Trajektorie mit Systemempfehlung und Kurzhinweis Luftraum, Wetter (Schritt 7) mit Leiste und
   «Weiter → Luftraum», Luftraum zeigt alle Lufträume der Fahrt, Entscheidung mit drei Zeilen und gemerkter Pilotenwahl, Gasballon durch alle Schritte.
   Wetter erfunden (test/mock.js), Kartenkacheln gesperrt. Aufruf: NODE_PATH=$(npm root -g) node test/t_ablauf.mjs [--shots] [--dark]   Bilder: /tmp/ablauf-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), SHOTS = ARG.includes('--shots'), DARK = ARG.includes('--dark');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/ablauf-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const top = async sel => { await ev(sel => { const e = document.querySelector(sel); if (e) window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - 60)) }, sel); await wait(250) };
await p.goto(H + '/__login?u=thomas'); await wait(6000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
await p.goto(H + '/profil.html#startplaetze'); await wait(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await wait(1200);
await p.goto(H + '/#region'); await wait(6000);
const stage = t => ev(t => document.querySelector('#t-' + t).dataset.stage, t);
const bar = t => ev(t => { const s = document.querySelector(t === 'wetter' ? '#wx-flbar' : '#t-' + t + ' [data-flbar]'), b = s ? [...s.querySelectorAll('[data-fl9]')] : []; return { n: b.length, names: b.map(x => x.textContent.replace(/^[✓\d]+/, '')), on: b.findIndex(x => x.classList.contains('on')), done: b.map(x => x.classList.contains('done')) } }, t);
const step = (t, k) => ev(([t, k]) => { const b = document.querySelector('#t-' + t + ' [data-flbar] [data-fl9="' + k + '"]'); if (b) b.click(); return !!b }, [t, k]);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await wait(900) };

/* 1. Region ohne Einrichtung: Schritt 1 Art mit fünf Karten */
const b0 = await bar('region');
ok(b0.n === 9 && b0.names.join(',') === 'Art,Ballon,Startplatz,Eckdaten,Zeitraum,Trajektorie,Wetter,Luftraum,Entscheidung', '9 Schritte in der Leiste (' + b0.names.join(', ') + ')');
ok(await stage('region') === 'art' && await ev(() => document.querySelectorAll('#t-region [data-flart]').length === 5), 'Region ohne Einrichtung beginnt bei Schritt 1 «Art» mit 5 Karten');
await shot('1-art');
/* Art wählen: Zeitraum der Region wird mitgenommen, landet bei Schritt 2 */
await ev(() => { const S = BW.SET; S.reg = Object.assign(S.reg || {}, { when: 'day', dayOff: 2 }); S.A.when = 'days'; S.A.dayOff = 0 });
await ev(() => document.querySelector('#t-region [data-flart="alpen"]').click()); await wait(1200);
ok(!(await ev(() => document.querySelector('#t-alpen').hidden)) && await stage('alpen') === 'in' && (await bar('alpen')).on === 1, 'Art «Alpenüberquerung» gewählt: Reiter Alpen, Schritt 2 Ballon');
ok(await ev(() => BW.SET.A.when === 'days' && +BW.SET.A.dayOff === 0), 'Art beim App-Start gewählt: neue Planung, Zeitraum auf Standard (Präzisierung David 08:10; früher: Zeitraum der vorherigen Art übernommen)');
ok((await bar('alpen')).done[0], 'Schritt 1 abgehakt');
/* 2. Reiter-Abkürzung: Eco antippen → Schritt 1 gilt als beantwortet */
await tab('eco'); ok(await stage('eco') === 'in' && (await bar('eco')).done[0] && (await bar('eco')).on >= 1, 'Reiter-Abkürzung Eco: Schritt 1 übersprungen, Eingaben ab Schritt 2');
/* 3. Art filtert Ballone und Eckdaten */
await tab('gas'); await step('gas', 1); await wait(300);
const gb = await ev(() => { const s = document.querySelector('#t-gas [data-wzi="0"]'), o = [...s.querySelectorAll('select[data-ls="gball"] option')].map(x => x.value), ids = (BW.SET.gas.balloons || []).map(b => b.id), hot = BW.fleet().map(b => b.id);
  return { o, ids, hot, ballast0: !!s.querySelector('select[data-ls="ballast"]'), ballast2: !!document.querySelector('#t-gas [data-wzi="2"] select[data-ls="ballast"]') } });
ok(gb.o.length > 0 && gb.o.every(x => gb.ids.includes(x)) && !gb.o.some(x => gb.hot.includes(x) && !gb.ids.includes(x)), 'Gas: Schritt Ballon zeigt nur Gasballone (' + gb.o.join(', ') + ')');
ok(!gb.ballast0 && gb.ballast2, 'Gas: Ballast im Schritt Eckdaten, nicht beim Ballon');
await top('#t-gas [data-flbar]'); await shot('2-ballon-gas');
await tab('weit'); await ev(() => { const S = BW.SET; S.hot = S.hot || {}; S.hot.custom = (S.hot.custom || []).concat([{ id: 'HB-TST', vol: 3000 }]); BW.saveSet(); BWSTEP.refresh() }); await step('weit', 1); await wait(300);
const wb = await ev(() => { const o = [...document.querySelectorAll('#t-weit [data-wzi="0"] select[data-ls="ball"] option')].map(x => x.value), g = (BW.SET.gas.balloons || []).map(b => b.id); return { o, gas: o.filter(x => g.includes(x)), night0: !!document.querySelector('#t-weit [data-wzi="1"] [data-fnight]'), night2: !!document.querySelector('#t-weit [data-wzi="2"] [data-fnight]') } });
ok(wb.o.length > 0 && !wb.gas.length, 'Weit: Schritt Ballon zeigt nur Heissluftballone (' + wb.o.length + ')');
ok(!wb.night0 && wb.night2, 'Weit: Nachtfahrt im Schritt Eckdaten');
await top('#t-weit [data-flbar]'); await shot('2-ballon-weit');
await tab('alpen');
for (const k of [1, 2, 3]) { await step('alpen', k); await wait(150); const v = await ev(() => { const a = document.querySelector('#a-air'); return !!(a && a.getClientRects().length) }); ok(v === (k === 3), 'Alpen: Luftraum-Einstellungen ' + (k === 3 ? 'im Schritt Eckdaten' : 'nicht im Schritt ' + ['', 'Ballon', 'Startplatz'][k])) }
/* 4. 9 Schritte vor/zurück mit erhaltenen Eingaben */
await step('alpen', 1); await wait(200);
const sel = await ev(() => { const s = document.querySelector('#t-alpen [data-wzi="0"] select[data-ls="n"]'); if (!s) return null; const v = s.options[Math.min(2, s.options.length - 1)].value; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return v });
for (const k of [2, 3, 4, 3, 0, 1]) { await step('alpen', k); await wait(200) }
ok(sel && await ev(v => { const s = document.querySelector('#t-alpen select[data-ls="n"]'); return !!s && s.value === v && !s.closest('[data-wzi]').hidden }, sel), 'vor/zurück über die Leiste (2→3→4→5→4→1→2): Eingabe bleibt (Personen ' + sel + ')');
await step('alpen', 4); await ev(() => { const S = BW.SET; Object.assign(S.A, { when: 'day', dayOff: 1, days: 2 }); S.A.sites = ['hasle', 'thun']; S.A.step = 60 });
ok(await step('alpen', 6) !== null && await stage('alpen') === 'in', 'vor dem Rechnen: «Trajektorie» antippbar, führt zum Rechnen (Schritt Zeitraum)');
const run = async (t, btn) => { await ev(b => document.querySelector(b).click(), btn); for (let i = 0; i < 600 && await stage(t) !== 'res'; i++) await wait(500); await wait(2500) };
await run('alpen', '#a-run');
ok(await stage('alpen') === 'res', 'Alpen gerechnet: Schritt 6 Trajektorie');
/* 5. Trajektorie, Wetter, Luftraum, Entscheidung – für Alpen und Gas */
async function flow(t, nm) {
  const B6 = await bar(t), rec = await ev(t => { const r = document.querySelector('#t-' + t + ' [data-flrec]'); return r ? r.innerText : '' }, t);
  ok(B6.on === 5 && /Empfehlung/.test(rec) && /prüfe Wetter und Luftraum, dann entscheidest du/.test(rec), nm + ': Trajektorie mit Systemempfehlung oben (' + rec.split('\n')[0] + ')');
  ok(/Lufträume berührt|Keine Lufträume berührt/.test(rec) && await ev(t => { const d = document.querySelector('#t-' + t + ' .fl-air'); return !!d && !d.getClientRects().length }, t), nm + ': Luftraum nur als Kurzhinweis («' + (rec.match(/[^\n]*Lufträume berührt[^\n]*/) || [''])[0] + '»), Tabelle verborgen');
  ok(await ev(t => { const s = document.querySelector('#t-' + t); return !!s.querySelector('.flmap').getClientRects().length && !!s.querySelector('.fl-list') && !!s.querySelector('.fl-list').getClientRects().length }, t), nm + ': Karte und Rangliste sichtbar');
  await top('#t-' + t + ' [data-flbar]'); await shot('6-' + nm);
  /* Schritt 7 Wetter */
  await ev(t => document.querySelector('#t-' + t + ' [data-flnav] [data-flgo="wx"]').click(), t); await wait(2000);
  const w = await ev(() => ({ on: !document.querySelector('#t-wetter').hidden, nav: (document.querySelector('#wx-flnav') || {}).innerText || '', head: document.querySelector('#wx-head').innerText }));
  const B7 = await bar('wetter');
  ok(w.on && B7.n === 9 && B7.on === 6 && /Trajektorie/.test(w.nav) && /Weiter → Luftraum/.test(w.nav), nm + ': Schritt 7 Wetter mit Leiste, «← Trajektorie» und «Weiter → Luftraum»');
  await shot('7-' + nm);
  await ev(() => document.querySelector('#wx-flnav [data-fl9="7"]').click()); await wait(1500);
  /* Schritt 8 Luftraum */
  const a = await ev(t => { const s = document.querySelector('#t-' + t), r = BWF.DETget(BWFL.CFG[t].sel), rows = [...s.querySelectorAll('.fl-air details[data-open="rdZone"] table tr')].length - 1, vis = e => !!(e && e.getClientRects().length);
    return { st: s.dataset.stage, n: r && r._air ? r._air.length : -1, rows, tab: vis(s.querySelector('.fl-air details[data-open="rdZone"]')), panel: (s.querySelector('[data-flair]') || {}).innerText || '', map: vis(s.querySelector('.flmap')), list: vis(s.querySelector('.fl-list')), hidden: s.hidden } }, t);
  ok(!a.hidden && a.st === 'air' && a.tab && a.rows === a.n && a.n >= 0, nm + ': Schritt 8 zeigt alle Lufträume der Fahrt (' + a.rows + ' von ' + a.n + ')');
  ok(/Luftraum/.test(a.panel) && /DABS/.test(a.panel) && /Lufträume (geprüft|nur|CH)/.test(a.panel) && a.map && !a.list, nm + ': Ampel, Abdeckung, DABS, Karte; Rangliste verborgen');
  await top('#t-' + t + ' [data-flbar]'); await shot('8-' + nm);
  /* Schritt 9 Entscheidung */
  await ev(t => document.querySelector('#t-' + t + ' [data-flnav] [data-fl9="8"]').click(), t); await wait(600);
  const d = await ev(t => { const s = document.querySelector('#t-' + t), tr = [...s.querySelectorAll('.fldect tr')].slice(1); return { st: s.dataset.stage, rows: tr.map(x => x.innerText.replace(/\s+/g, ' ').trim()), txt: (s.querySelector('[data-fldecbox]') || {}).innerText || '' } }, t);
  ok(d.st === 'dec' && d.rows.length === 3 && /^Trajektorie/.test(d.rows[0]) && /^Wetter/.test(d.rows[1]) && /^Luftraum/.test(d.rows[2]) && d.rows.every(r => /angesehen/.test(r)), nm + ': Entscheidung mit drei Zeilen (' + d.rows.map(r => r.slice(0, 40)).join(' | ') + ')');
  ok(/Systemempfehlung/.test(d.txt) && /Die Entscheidung liegt beim verantwortlichen Piloten\./.test(d.txt), nm + ': Systemempfehlung und Satz zur Verantwortung');
  ok(d.rows.every(r => !/nicht angesehen/.test(r)), nm + ': Trajektorie, Wetter und Luftraum als angesehen markiert');
  await ev(t => document.querySelector('#t-' + t + ' [data-fldec="go"]').click(), t); await wait(500);
  const g = await ev(t => ({ set: BW.SET.flDec, ls: (JSON.parse(localStorage.getItem('bw2set') || '{}').flDec || {}).v, acts: [...document.querySelectorAll('#t-' + t + ' .fldeca button')].map(b => b.textContent.trim()) }), t);
  ok(g.set && g.set.v === 'go' && g.ls === 'go' && g.set.k.indexOf(t + '|') === 0, nm + ': Pilotenwahl «Go» in den eigenen Einstellungen gemerkt');
  ok(g.acts.some(x => /PDF|Briefing/.test(x)) && g.acts.some(x => /GPX/.test(x)), nm + ': bei Go: ' + g.acts.join(', '));
  await top('#t-' + t + ' [data-flbar]'); await shot('9-' + nm);
  await ev(t => { BWFL.go(t, 'res'); BWFL.go9(t, 8) }, t); await wait(300);
  ok(await ev(t => document.querySelector('#t-' + t + ' [data-fldec="go"]').classList.contains('on'), t), nm + ': Wahl bleibt beim erneuten Öffnen');
  await ev(t => document.querySelector('#t-' + t + ' [data-fldec="nogo"]').click(), t); await wait(300);
  ok(await ev(() => BW.SET.flDec.v === 'nogo') && await ev(t => !!document.querySelector('#t-' + t + ' [data-flother]'), t), nm + ': No-Go → «Andere Fahrt wählen»');
  await ev(t => document.querySelector('#t-' + t + ' [data-flother]').click(), t); await wait(500);
  ok(await stage(t) === 'res', nm + ': «Andere Fahrt wählen» führt zurück zur Rangliste');
}
await flow('alpen', 'alpen');
/* 6. Gasballon durch alle Schritte */
await tab('gas'); await step('gas', 4); await ev(() => Object.assign(BW.SET.gas, { when: 'day', dayOff: 1, days: 2 }));
await run('gas', '#g-run');
ok(await stage('gas') === 'res', 'Gas gerechnet: Schritt 6 Trajektorie');
if (await stage('gas') === 'res') await flow('gas', 'gas');
/* 7. Region mit erledigter Einrichtung: lädt von selbst und springt direkt in Schritt 6 Trajektorie */
await ev(() => { BW.SET.setup = Object.assign({}, BW.SET.setup, { done: Date.now() }); BW.saveSet() }); await p.goto(H + '/#region'); await p.reload(); await wait(7000);
ok(await stage('region') === 'art' && (await bar('region')).on === 0, 'Region mit erledigter Einrichtung: Start der App bei Schritt 1 «Art» (Wunsch David 15.12., früher direkt Trajektorie)');
for (const hsh of ['#wetter', '#alpen']) { await p.goto(H + '/' + hsh); await p.reload(); await wait(5000); ok(await ev(() => !document.querySelector('#t-region').hidden) && await stage('region') === 'art', 'Neuladen mit ' + hsh + ': Startseite «Art»') }
/* Präzisierung David 08:10: «Letzte Planung fortsetzen» (letzte = Gasfahrt aus Abschnitt 6) oder neu */
const L0 = await ev(() => { const b = document.querySelector('#t-region [data-flresume]'); return b ? b.textContent : '' });
ok(/Letzte Planung fortsetzen/.test(L0) && /Gasballon · /.test(L0), 'Start: Knopf «' + L0.trim() + '»');
await ev(() => document.querySelector('#t-region [data-flresume]').click());
for (let i = 0; i < 600 && await stage('gas') !== 'res'; i++) await wait(500); await wait(1500);
ok(await ev(() => !document.querySelector('#t-gas').hidden) && await stage('gas') === 'res' && /Neu gerechnet mit denselben Eingaben/.test(await ev(() => document.querySelector('#t-gas [data-flrec]').textContent)), 'Fortsetzen: Gasballon, Ergebnis nicht im Speicher → mit denselben Eingaben neu gerechnet, kurz gesagt');
/* Region als letzte Planung: Fenster wählen, Trajektorie; Neustart → Fortsetzen öffnet denselben Schritt mit derselben Fahrt */
await ev(() => document.querySelector('#tabs button[data-tab="region"]').click()); await wait(800);
await ev(() => { const w = [...document.querySelectorAll('#t-region .win')][1]; if (w) w.click() }); await wait(500); await ev(() => BWFL.go('region', 'res')); await wait(300);
const k1 = await ev(() => BWFL.FL.region.info && BWFL.FL.region.info.key);
await ev(() => BWFL.go9('region', 7)); await wait(400);
await p.reload(); await wait(1500);
const L1 = await ev(() => { const b = document.querySelector('#t-region [data-flresume]'); return b ? b.textContent : '' });
ok(/Region · /.test(L1), 'nach neuer Planung zeigt der Knopf die neue: «' + L1.trim() + '»');
await ev(() => document.querySelector('#t-region [data-flresume]').click()); for (let i = 0; i < 30 && await stage('region') !== 'air'; i++) await wait(500);
ok(await stage('region') === 'air' && await ev(() => BWFL.FL.region.info && BWFL.FL.region.info.key) === k1, 'Fortsetzen: gleicher Schritt (Luftraum) und gleiche Fahrt (' + k1 + ')');
{ await p.reload(); await wait(6000); const b0 = await bar('region'); ok(b0.done.slice(1, 9).every(x => !x), 'App-Start (Seite neu geöffnet): keine grünen Haken bei Schritt 2–9 (David 15.12. 14:14) – ' + b0.done.join(',')) }
/* Direktwahl einer Art: neu ab Schritt 2, Zeitraum Standard, keine gewählte Fahrt, Wetter neutral */
await ev(() => { BW.SET.reg.when = 'day'; BW.SET.reg.dayOff = 2; BW.SET.flDec = { k: 'x', v: 'go' }; BW.saveSet() });
await p.reload(); await wait(6000);
await ev(() => document.querySelector('#t-region [data-flart="region"]').click()); await wait(800);
const nw = await ev(() => ({ st: document.querySelector('#t-region').dataset.stage, wzi: document.querySelector('#t-region').dataset.wzi, when: BW.SET.reg.when, off: BW.SET.reg.dayOff, cur: BWFL.cur(), dec: BW.SET.flDec || null, wx: /wxl\d/.test(document.querySelector('#tabs button[data-tab="wetter"]').className), pick: BW.ST.winPick }));
ok(nw.st === 'in' && nw.wzi === '0', 'Art direkt gewählt: Planung neu bei Schritt 2 (' + nw.st + ', ' + nw.wzi + ')');
ok(nw.when === 'days' && +nw.off === 0 && !nw.cur && !nw.dec && !nw.wx && !nw.pick, 'neu: Zeitraum Standard, keine gewählte Fahrt, kein Pilotenentscheid, Wetter-Reiter neutral');
ok(await ev(() => BW.fleet().length > 0 && BW.ST.surf && BW.ST.surf.length > 0), 'Grundeinstellungen (Ballon, Startplätze) bleiben');
{ const b1 = await bar('region'); ok(b1.done.slice(1, 9).every(x => !x), 'neue Planung: keine grünen Haken bei Schritt 2–9 (Fehler David 15.12. 08:59) – ' + b1.done.join(','));
  await ev(() => { const w = document.querySelector('#t-region [data-wz] .wzst[data-wzgo="1"]'); if (w) w.click() }); await wait(500);
  const b2 = await bar('region'); ok(b2.done[1] && !b2.done[3], 'nach Weitergehen: erledigter Schritt «Ballon» bekommt seinen Haken, spätere nicht – ' + b2.done.join(',')) }
await ev(() => BWFL.go('region', 'res')); await wait(500);
ok(await stage('region') === 'res', 'danach weiter zur Trajektorie wie gewohnt');
/* 7a. Fehler vom 15.12. (David): in der Trajektorie auf «Art» tippen – Region muss bei Schritt 1 bleiben */
await ev(() => { const b = document.querySelector('#t-region [data-fl9="0"]'); if (b) b.click() }); await wait(4000);
ok(await stage('region') === 'art', 'Region: aus der Trajektorie auf «Art» getippt – bleibt bei Schritt 1');
/* 7b. Fehler vom 15.12. (David): Klick auf «Art», solange Region noch lädt – danach darf der Ablauf NICHT von selbst in die Trajektorie springen */
await p.route(/\/api\/get\?/, async r => { await new Promise(z => setTimeout(z, 4000)); return r.fallback() });
await p.reload(); await wait(1200); await ev(() => { const b = document.querySelector('#t-region [data-fl9="0"]'); if (b) b.click() }); await wait(9000);
ok(await stage('region') === 'art', 'Region: «Art» während des Ladens gewählt – bleibt bei Schritt 1, kein Sprung in die Trajektorie');
await p.unroute(/\/api\/get\?/);
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Ablauf-Tests (9 Schritte) fehlgeschlagen' : 'alle ' + n + ' Ablauf-Tests (9 Schritte) bestanden'); process.exit(bad ? 1 : 0);
