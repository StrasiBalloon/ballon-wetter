/* Admin-Dashboard (David 24.12.2026): /api/dash nur für den Admin, Zahlen stimmen, keine Schlüssel in der Antwort;
   dashboard.html zeigt Zustand, Kennzahlen, Zahlungen, Abos, Nachrichten, Fehler und Protokoll. Speicher und Netz nachgestellt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_dash.mjs [--shot] */
import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, A = await import(R + 'lib/auth.js'), DS = await import(R + 'functions/api/dash.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const env = { CACHE, AUTH: 'on', ADMIN: 'chef@example.org', PAYPAL_ENV: 'live', PAYPAL_CLIENT_ID: 'GEHEIM-ID-123', PAYPAL_SECRET: 'GEHEIM-SECRET-456', RESEND_KEY: 'GEHEIM-MAIL-789', MAIL_FROM: 'noreply@example.org', OM_KEY: 'GEHEIM-OM-000' };
globalThis.fetch = async u => { if (/open-meteo/.test(String(u))) return new Response('{}'); throw new Error('kein Netz') };
const now = Date.now(), put = (k, v) => store.set(k, JSON.stringify(v)), day = t => new Date(t).toISOString().slice(0, 10);
put('u:chef@example.org', { email: 'chef@example.org', created: now - 40 * 864e5, plan: 'full' });
put('u:anna@example.org', { email: 'anna@example.org', vorname: 'Anna', name: 'Muster', land: 'CH', created: now - 3600e3, plan: 'pro', until: now + 20 * 864e5, pays: [{ at: now - 3000e3, plan: 'pro', days: 31, amt: 9, cur: 'CHF', id: 'CAP1' }] });
put('u:ben@example.org', { email: 'ben@example.org', created: now - 2 * 864e5, plan: 'full', until: now + 300 * 864e5, pays: [{ at: now - 2 * 864e5, plan: 'full', days: 366, amt: 190, cur: 'EUR', id: 'I-ABC-1' }], sub: { id: 'I-ABC', plan: 'full', per: 'y', amt: 190, cur: 'EUR', st: 'ACTIVE', next: now + 364 * 864e5 } });
put('u:cleo@example.org', { email: 'cleo@example.org', created: now - 10 * 864e5, plan: 'std', ver: false });
put('u:team@example.org', { email: 'team@example.org', created: now - 100 * 864e5, team: true });
put('ord:T1', { tok: 'T1', email: 'cleo@example.org', plan: 'pro', per: 'm', amt: 9, cur: 'CHF', via: 'twint', t: now - 5000 });
put('bug:ab12', { id: 'ab12', at: now - 9000, email: 'anna@example.org', text: 'Karte bleibt leer', info: { lastErr: 'TypeError x @ app.js:1', tab: 'region', paypalSecret: 'nie' }, done: false });
put('fb:f1', { id: 'f1', at: now - 8000, email: 'ben@example.org', text: 'Tolle App', read: false });
put('log:anna@example.org:' + day(now) + ':' + now.toString(36) + 'aa', [{ t: now - 100, k: 'Fehler', d: 'x is not defined @ app.js:5' }, { t: now - 200, k: 'Reiter', d: 'wetter' }]);
put('log:ben@example.org:' + day(now - 9 * 864e5) + ':' + (now - 9 * 864e5).toString(36) + 'bb', [{ t: now - 9 * 864e5, k: 'alt', d: '' }]);
put('wgd:anna@example.org', { at: now - 3600e3, kinds: {} }); put('cfg:ppsub:live:GEHEIM', { product: 'P' });
const meta = new Map(), putM = (k, m) => { store.set(k, '1'); meta.set(k, m) }; CACHE.put = async (k, v, o) => { store.set(k, v); if (o && o.metadata) meta.set(k, o.metadata) }; CACHE.list = async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name, metadata: meta.get(name) })), list_complete: true });
putM('sd:' + day(now) + ':anna@example.org', { a: { webcams: 3, cockpit: 1 }, s: { region: 600, wetter: 120 }, x: { ab12: 700 }, d: 'h' }); putM('sd:' + day(now - 864e5) + ':ben@example.org', { a: { webcams: 1 }, s: { gas: 300 }, x: { cd34: 300 }, d: 'd' });
putM('use:' + new Date(now).toISOString().slice(0, 7) + ':anna@example.org:abc1', { om: 10, omw: 25, mb: 1, hit: 30 });
putM('geo:' + day(now) + ':a1', { g: { '47,7.5|region': 5, '47,7.5|wetter': 2, '40.5,-74|gas': 1 }, c: 'CH' }); putM('geo:' + day(now - 3 * 864e5) + ':a2', { g: { '47,7.5|region': 1 }, c: 'US' }); putM('geo:' + day(now - 40 * 864e5) + ':a3', { g: { '10,10|region': 9 }, c: 'DE' });
putM('ai:' + day(now) + ':x1', { k: 'webcam', m: 'llava', i: 900, o: 20, u: 1 }); putM('ai:' + day(now) + ':x2', { k: 'mina', m: 'llama', i: 1500, o: 300, u: 1 }); putM('ai:' + day(now - 2 * 864e5) + ':x3', { k: 'webcam', m: 'llava', i: 0, o: 0, u: 0 });
put('trip:anna@example.org:1', {}); put('trip:ben@example.org:2', {}); put('wgc:anna@example.org', {}); put('rstq:cleo@example.org', {});
put('u:dora@example.org', { email: 'dora@example.org', land: 'DE', created: now - 20 * 864e5, plan: 'pro', trial: true, until: now + 3 * 864e5 });
const H = 'https://www.balloonmanager.com', call = email => DS.onRequestGet({ request: new Request(H + '/api/dash'), env, data: { bmWho: { email } } });
ok((await call('anna@example.org')).status === 403 && (await call('')).status === 403, 'nur Admin: Nutzerin und Unangemeldete bekommen 403');
const r = await call('chef@example.org'), raw = await r.text(), j = JSON.parse(raw);
ok(r.status === 200 && /no-store/.test(r.headers.get('cache-control')), 'Admin bekommt die Daten, nicht zwischengespeichert');
ok(!/GEHEIM|nie"/.test(raw), 'keine Schlüssel in der Antwort (nur hinterlegt ja/nein)');
ok(j.status.kv.ok && j.status.wetter.ok && j.status.auth && j.status.paypal.env === 'live' && j.status.paypal.id === true && j.status.paypal.abo && j.status.mail && j.status.widget.n === 1, 'Zustand: Speicher, Wetterdienst, Anmeldung, PayPal live mit Abo, Mail, Widget');
ok(j.counts.users === 6 && j.counts.today === 1 && j.counts.week === 2 && j.counts.kinds.paid === 2 && j.counts.kinds.team === 2 && j.counts.kinds.unverified === 1 && j.counts.plans.pro === 2 && j.counts.plans.full === 3, 'Konten: 6, heute 1, Woche 2, zahlend 2, Team/Admin 2, unbestätigt 1, Pakete');
ok(j.reg.length === 14 && j.reg[13].n === 1 && j.last[0].email === 'anna@example.org', 'Registrierungen: 14 Tage, neuestes Konto zuerst');
ok(j.pay.n === 2 && j.pay.total.CHF === 9 && j.pay.total.EUR === 190 && j.pay.d7.EUR === 190 && j.pay.list[0].id === 'CAP1' && j.pay.list[1].via === 'Abo' && j.pay.mix['Höhenflug · Abo · Jahr'] === 1 && j.pay.mix['Aufwind · Einmalig · Monat'] === 1, 'Zahlungen: Summen je Währung, Art (Abo/Einmalig), Modelle');
ok(j.subs.n === 1 && j.subs.active === 1 && j.subs.mix['Höhenflug · Jahr · ACTIVE'] === 1 && j.orders.length === 1 && j.orders[0].via === 'twint', 'Abos und offene Bestellungen');
ok(j.bugs.open === 1 && /Karte bleibt leer/.test(j.bugs.list[0].txt) && /TypeError/.test(j.bugs.list[0].err) && j.fb.unread === 1 && j.fb.list[0].txt === 'Tolle App', 'Nachrichten: Problembericht und Rückmeldung');
ok(j.log.ev.length === 2 && j.log.err.length === 1 && j.log.err[0].email === 'anna@example.org' && j.log.active === 1, 'Protokoll: nur heute/gestern, Fehler getrennt, 1 aktives Konto');
ok(j.act.length === 14 && j.act[13].n === 1 && j.act[12].n === 1 && j.usage.users === 2 && j.usage.sessions === 2 && j.usage.dev.h === 1 && j.usage.tabs[0].k === 'Region' && j.usage.tabs[0].sec === 600 && j.usage.fn[0].k === 'Webcams' && j.usage.fn[0].n === 4 && j.usage.top[0].email === 'anna@example.org', 'Nutzung: aktive Konten je Tag, Reiter nach Zeit, Funktionen, Geräte, aktivste Konten');
ok(j.api.om === 10 && j.api.omw === 25 && j.api.hit === 30 && j.api.top[0].email === 'anna@example.org' && j.stock.trips === 2 && j.stock.widgets === 1 && j.stock.resets === 1 && j.lands.CH === 1 && j.lands.DE === 1, 'Wetterdienst-Abrufe, Bestand, Länder');
ok(j.months.length === 6 && j.months[5].n === 2 && j.conv.payers === 2 && j.conv.real === 4 && j.conv.pct === 50, 'Umsatz je Monat (6) und Quote zahlender Konten');
ok(j.todo.soon.length === 1 && j.todo.soon[0].email === 'dora@example.org' && j.todo.soon[0].trial && j.todo.stale[0].email === 'cleo@example.org' && j.log.groups[0].n === 1 && j.log.tabs.wetter === 1, 'Zu erledigen: Probezeit endet, unbestätigt; Fehler zusammengefasst');
ok(j.geo.n === 9 && j.geo.cells.length === 2 && j.geo.cells[0].la === 47 && j.geo.cells[0].lo === 7.5 && j.geo.cells[0].n === 8 && j.geo.cells[0].t.region === 6 && j.geo.tabs.gas === 1 && j.geo.lands.CH === 1 && j.geo.lands.US === 1 && !j.geo.lands.DE && !/example\.org/.test(JSON.stringify(j.geo)), 'Orte der Abfragen: Zellen 0,5°, je Reiter, Länder, nur 30 Tage, ohne Konto');
/* Erfassung: /api/use legt die Orte ohne Konto ab und verwirft Unsinn */
{ const US = await import(R + 'functions/api/use.js'), before = [...store.keys()].filter(k => k.startsWith('geo:')).length;
  const rq = new Request(H + '/api/use', { method: 'POST', body: JSON.stringify({ om: 1, p: { '46.5,8|alpen': 3, 'x<script>|a': 1, '99,8|region': 1, '46.512,8.1|eco': 1 } }) }); Object.defineProperty(rq, 'cf', { value: { country: 'CH' } });
  await US.onRequest({ request: rq, env, data: { bmWho: { email: 'anna@example.org' } } });
  const nk = [...store.keys()].filter(k => k.startsWith('geo:')), last = nk[nk.length - 1], m = meta.get(last) || {};
  ok(nk.length === before + 1 && JSON.stringify(m.g) === '{"46.5,8|alpen":3}' && m.c === 'CH' && !/anna/.test(last + JSON.stringify(m)), 'Erfassung: grobe Zelle und Land gespeichert, ohne Konto; ungültige Angaben verworfen') }
ok(j.ai.total.n === 3 && j.ai.total.i === 2400 && j.ai.total.o === 320 && j.ai.kinds.mina.i === 1500 && j.ai.kinds.webcam.n === 2 && j.ai.days.length === 30 && j.ai.days[29].n === 2 && j.ai.nousage === 1 && j.ai.models.llava.n === 2, 'KI-Tokens: gesamt, je Funktion und Modell, je Tag, Aufrufe ohne Zahl');
{ const AU = await import(R + 'lib/aiuse.js'), b4 = [...store.keys()].filter(k => k.startsWith('ai:')).length; await AU.aiLog(env, 'mina', '@cf/meta/llama-x', { response: 'hi', usage: { prompt_tokens: 120, completion_tokens: 30 } }); await AU.aiLog(env, 'webcam', 'm', { response: 'x' });
  const ks = [...store.keys()].filter(k => k.startsWith('ai:')).slice(-2), m1 = meta.get(ks[0]), m2 = meta.get(ks[1]); ok(ks.length === 2 && [...store.keys()].filter(k => k.startsWith('ai:')).length === b4 + 2 && [m1, m2].some(m => m.i === 120 && m.o === 30 && m.m === 'llama-x' && m.u === 1) && [m1, m2].some(m => m.u === 0 && m.i === 0) && !/example|hi/.test(JSON.stringify([m1, m2])), 'Token-Zählung je KI-Aufruf: Zahlen aus der Antwort, ohne Konto und ohne Inhalt') }
/* Seite im Browser */
const require = createRequire(import.meta.url), { chromium } = require('playwright'), html = fs.readFileSync(R + 'dashboard.html', 'utf8');
const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-CH' }), p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
let mode = 'ok'; await ctx.route('**/*', rt => { const u = new URL(rt.request().url()).pathname;
  if (u === '/dashboard.html') return rt.fulfill({ contentType: 'text/html', body: html });
  if (u === '/api/dash') return mode === 'ok' ? rt.fulfill({ json: j }) : rt.fulfill({ status: mode === '401' ? 401 : 403, json: { error: true, reason: 'nur Admin' } });
  if (u === '/changelog.json') return rt.fulfill({ json: [{ t: '2026-12-24T12:41', m: 'Testeintrag Änderung' }, { t: '2026-12-24T12:40', m: 'Changelog' }] }); if (u === '/dashorte.js') return rt.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(R + 'dashorte.js', 'utf8') }); if (u === '/dashwelt.js') return rt.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(R + 'dashwelt.js', 'utf8') }); if (u === '/sw.js') return rt.fulfill({ body: "const C='bw-3.0.0';" }); if (u === '/de/' || u === '/api/pay/config') return rt.fulfill({ body: '{}' }); return rt.fulfill({ status: 404, body: '' }) });
await p.goto(H + '/dashboard.html'); await p.waitForSelector('#kpis .kpi');
const T = await p.locator('main').innerText(), big = await p.locator('#big').innerText();
ok(/^Online/.test(big) && /v3\.0\.0/.test(T), 'Seite: «Online» und Version'); ok(/anna@example\.org/.test(T) && /190\.00 EUR/.test(T) && /Höhenflug · Abo · Jahr/.test(T) && /Karte bleibt leer/.test(T) && /Tolle App/.test(T) && /x is not defined/.test(T) && /twint/.test(T) && /Probezeit endet: dora@example\.org/.test(T) && /Webcams/.test(T) && /Testeintrag Änderung/.test(T) && /2 von 4 Konten/.test(T), 'Seite: Konten, Zahlungen, Modelle, Nachrichten, Fehler, Bestellung');
ok(await p.locator('#map path.land').count() === 1 && await p.locator('#map circle.cell').count() === 2 && /9 Abfragen in 2 Gebieten/.test(await p.locator('#mapnote').innerText()) && /Gasballon/.test(await p.locator('#geolist').innerText()), 'Weltkarte: Land und 2 Gebiete, Liste je Reiter');
{ const gl = await p.locator('#geolist').innerText(), names = await p.evaluate(() => ({ hasle: ort(47, 7.5), zh: ort(47.5, 8.5), ny: ort(40.5, -74), paris: ort(49, 2.5), sea: ort(45, -40) })); console.log('     ', JSON.stringify(names));
  ok(/Raum Bern · CH/.test(gl) && /New York · US/.test(gl) && !/47° \/ 7\.5°/.test(gl) && /Zürich/.test(names.zh) && /Paris/.test(names.paris) && /^bei .* km\)|abgelegen/.test(names.sea) && /Raum Bern/.test(await p.locator('#map circle.cell title').first().textContent()), 'Gebiete als Stadtnamen statt Koordinaten (Liste und Karte)') }
await p.locator('#mapsel [data-gt=gas]').click(); ok(await p.locator('#map circle.cell').count() === 1, 'Karte nach Reiter filtern'); await p.locator('#mapsel [data-gt=""]').click();
ok(/2[’'\u2019\s]?720/.test(await p.locator('#tok').innerText()) && /Mina \(KI-Co-Pilotin\)/.test(await p.locator('#toklist').innerText()) && await p.locator('#tokbars svg.chart').count() === 1 && await p.locator('#plans svg.donut').count() === 1 && await p.locator('#regbars svg.chart rect.bar').count() === 14, 'Seite: Token-Kachel, Diagramme und Donut gezeichnet');
await p.locator('#lq').fill('wetter'); ok(await p.locator('#log tr').count() === 2, 'Protokoll filtern');
if (process.argv.includes('--shot')) { await p.locator('#lq').fill(''); await p.setViewportSize({ width: 1440, height: 2700 }); await p.screenshot({ path: '/tmp/dashboard.png' }); await p.setViewportSize({ width: 1440, height: 1000 }) };
mode = '403'; await p.reload(); await p.waitForSelector('#gate:not([hidden])'); ok(/nur für den Betreiber/.test(await p.locator('#gate').innerText()) && await p.locator('main').isHidden(), 'ohne Admin-Recht: kein Inhalt, Hinweis');
mode = '401'; await p.reload(); await p.waitForSelector('#gate:not([hidden])'); ok(/anmelden/i.test(await p.locator('#gate').innerText()), 'ohne Anmeldung: Hinweis und Knopf «Anmelden»');
ok(!errs.length, 'keine Skriptfehler ' + errs.join(' | '));
await br.close(); console.log(bad ? bad + ' von ' + n + ' Dashboard-Tests fehlgeschlagen' : 'alle ' + n + ' Dashboard-Tests bestanden'); process.exit(bad ? 1 : 0);
