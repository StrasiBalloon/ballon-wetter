/* Nutzungsstatistik und Wochenmail: Herzschlag bündelt, Zahlen stimmen, Woche wird einmal verschickt, nur Admin sieht /api/admin/weekly.
   Attrappen-KV und Attrappen-Mail. Aufruf: node test/t_wochenstat.mjs */
import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname;
const W = await import(R + 'lib/weekly.js'), use = await import(R + 'functions/api/use.js'), wk = await import(R + 'functions/api/admin/weekly.js'), rem = await import(R + 'functions/api/cron/remind.js'), A = await import(R + 'lib/auth.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(); let puts = 0;
const CACHE = { get: async (k, o) => { const v = store.get(k); if (!v) return null; return o && o.type === 'json' ? JSON.parse(v.v) : v.v }, getWithMetadata: async k => { const v = store.get(k); return { value: v ? v.v : null, metadata: v ? v.m : null } },
  put: async (k, v, o) => { puts++; store.set(k, { v, m: o && o.metadata }) }, delete: async k => { store.delete(k) },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).sort().map(name => ({ name, metadata: store.get(name).m })), list_complete: true }) };
const mails = []; globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) mails.push(JSON.parse(o.body)); return new Response('{}') };
const env = { CACHE, RESEND_KEY: 'x', MAIL_FROM: 'a@example.org', NOTIFY_TO: 'david@strasmann.eu', ADMIN: 'david@strasmann.eu' };
const MON = Date.UTC(2026, 11, 21, 6, 17); /* Montag 21.12.2026 → Woche 14.–20.12., Vorwoche 7.–13.12. */
const D = (m, i) => new Date(Date.UTC(2026, 11, m, 12) ).toISOString().slice(0, 10);
const put = (day, who, m) => store.set('sd:' + day + ':' + who, { v: '1', m });
put('2026-12-15', 'a@example.org', { a: { 'tab:region': 6, cockpit: 1 }, s: { region: 600, gas: 300 }, x: { s1: 900, s2: 300 }, d: 'h', t: 1 });
put('2026-12-16', 'a@example.org', { a: { 'tab:gas': 2, export: 1 }, s: { gas: 100 }, x: { s3: 100 }, d: 'd', t: 1 });
put('2026-12-16', 'b@example.org', { a: { 'tab:region': 4 }, s: { region: 200 }, x: { s4: 200 }, d: 'h', t: 1 });
put('2026-12-09', 'a@example.org', { a: { 'tab:region': 2 }, s: { region: 100 }, x: { s5: 100 }, d: 'h', t: 1 });
put('2026-12-21', 'c@example.org', { a: { 'tab:region': 99 }, s: { region: 999 }, x: { s6: 999 }, d: 'h', t: 1 }); /* gehört schon zur neuen Woche */
store.set('u:a@example.org', { v: JSON.stringify({ email: 'a@example.org', vorname: 'Anna', name: 'Alt', created: Date.UTC(2026, 11, 1), plan: 'pro', until: MON + 864e6 }) });
store.set('u:b@example.org', { v: JSON.stringify({ email: 'b@example.org', vorname: 'Bert', name: 'Neu', created: Date.UTC(2026, 11, 16), plan: 'std', until: 0 }) });
store.set('omerr', { v: JSON.stringify([{ t: Date.UTC(2026, 11, 17) }, { t: Date.UTC(2026, 11, 3) }]) });

const rep = await W.buildReport(env, MON), d = rep.data;
ok(d.von === '2026-12-14' && d.bis === '2026-12-20', 'Zeitraum Mo–So der letzten vollen Woche (' + d.von + ' bis ' + d.bis + ')');
ok(d.aktiv === 2 && d.aktivVorwoche === 1, 'aktive Nutzer 2 (Vorwoche 1)');
ok(d.sitzungen === 4 && d.sitzungenVorwoche === 1, 'Sitzungen 4 (Vorwoche 1)');
ok(d.sekunden === 1200 && d.median === 250, 'aktive Zeit 1200 s, Median 250 s (' + d.sekunden + '/' + d.median + ')');
ok(d.funktionen['tab:region'].n === 10 && d.funktionen['tab:region'].u === 2 && d.funktionen['tab:region'].sec === 800 && d.funktionen['tab:region'].nV === 2, 'Region: 10 Aktionen, 2 Nutzer, 800 s, Vorwoche 2');
ok(d.funktionen['tab:gas'].sec === 400 && d.funktionen.export.n === 1 && d.funktionen.cockpit.n === 1, 'Gas 400 s, Export 1, Cockpit 1');
ok(d.neu === 1 && d.pakete.pro === 1 && d.pakete.std === 1 && d.notfaelle === 1, 'neue Registrierungen 1, Pakete, Notfälle 1');
ok(d.geraet.h === 2 && d.geraet.d === 1, 'Geräte Handy 2, Desktop 1');
ok(/Anna Alt <a@example\.org> · 17 min/.test(rep.text) && /Top 10/.test(rep.html), 'Top-10 mit Name und E-Mail');
/* Versand: einmal je Woche */
mails.length = 0;
const r1 = await W.weeklyRun(env, MON, false), r2 = await W.weeklyRun(env, MON + 3600e3, false), r3 = await W.weeklyRun(env, MON + 864e5, false);
ok(r1.sent && !r2.sent && !r3.sent && mails.length === 1, 'Woche wird einmal verschickt, nicht doppelt (' + mails.length + ' Mail)');
ok(mails[0].to[0] === 'david@strasmann.eu' && mails[0].text && mails[0].html, 'Mail an NOTIFY_TO mit Text und HTML');
ok(JSON.parse(store.get('wk:2026-12-14').v).aktiv === 2 && !/@/.test(store.get('wk:2026-12-14').v), 'Beleg: Wochensumme ohne E-Mail-Adressen');
ok(!(await W.weeklyRun(env, MON + 5 * 864e5, false)).sent, 'Samstag derselben Woche: nichts');
const r4 = await W.weeklyRun(env, MON + 7 * 864e5, false); ok(r4.sent && mails.length === 2, 'nächster Montag: wieder eine Mail');
/* Parallel: nur eine Mail */
store.delete('wk:2026-12-14'); store.delete('cron:weekly'); mails.length = 0;
await Promise.all([1, 2, 3].map(() => W.weeklyRun(env, MON, false))); ok(mails.length === 1, 'gleichzeitige Läufe: eine Mail (' + mails.length + ')');
/* ≥ 6,5 Tage, nicht Montag */
store.delete('wk:2026-12-14'); store.set('cron:weekly', { v: String(MON - 7 * 864e5) }); mails.length = 0;
ok((await W.weeklyRun(env, MON + 864e5, false)).sent, 'Dienstag, letzte Auswertung vor 8 Tagen: wird nachgeholt');
/* Zeitplaner-Aufruf */
store.delete('wk:2026-12-14'); store.delete('cron:weekly'); mails.length = 0;
const cr = await rem.onRequest({ request: new Request('https://dev.balloonmanager.com/api/cron/remind'), env }); const cj = await cr.json();
ok(cj.ok && 'weekly' in cj, 'Zeitplaner /api/cron/remind liefert den Stand der Wochenauswertung (' + cj.weekly + ')');
/* Herzschlag bündelt: viele Meldungen, ein Tagessatz; Zahlen addiert, Sitzungsdauer = Höchstwert */
store.clear(); puts = 0;
const now = new Date(), today = now.toISOString().slice(0, 10);
const post = (who, body) => use.onRequest({ request: new Request('https://dev.balloonmanager.com/api/use', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env, data: { bmWho: { email: who } } });
for (let i = 1; i <= 5; i++) await post('h@example.org', { a: { 'tab:region': 2, evil: 1, 'x y': 9 }, s: { region: 300 }, ss: { id: 'ab12', sec: 300 * i }, dv: 'h' });
const keys = [...store.keys()].filter(k => k.startsWith('sd:'));
const m = store.get('sd:' + today + ':h@example.org').m;
ok(keys.length === 1 && puts === 5, 'fünf Herzschläge: ein Tagessatz je Konto (' + keys.length + ' Schlüssel)');
ok(m.a['tab:region'] === 10 && m.s.region === 1500 && m.x.ab12 === 1500 && m.a.evil === 5 && !m.a['x y'], 'Zahlen addiert, Sitzung = Höchstwert, ungültige Namen verworfen');
const hr = await post('', { a: { 'tab:gas': 1 } }); ok(!(await hr.json()).ok && ![...store.keys()].some(k => k.includes('::')), 'ohne Anmeldung nichts gespeichert');
/* Metadaten bleiben unter 1 kB */
const big = {}; for (let i = 0; i < 24; i++) big['fn' + i] = 4000; await post('h@example.org', { a: big, s: big }); ok(JSON.stringify(store.get('sd:' + today + ':h@example.org').m).length <= 1000, 'Metadaten unter 1 kB');
/* Client: nie je Klick senden, 5 min, sendBeacon beim Verlassen, nur angemeldet */
const ul = fs.readFileSync(R + 'ulog.js', 'utf8');
ok(/setInterval\(\(\)=>statFlush\(false\),300000\)/.test(ul) && /statFlush\(true\)/.test(ul) && /sendBeacon\('\/api\/use'/.test(ul) && /Date\.now\(\)-lastI<60000/.test(ul) && /visibilityState==='visible'/.test(ul), 'Client: aktive Zeit nur sichtbar und bedient, Versand alle 5 min und per sendBeacon beim Verlassen');
ok(!/click[^\n]*statFlush/.test(ul.split('\n').filter(l => /addEventListener\('click',e=>\{lastI/.test(l)).join('')), 'Client: kein Versand je Klick');
/* Admin-Seite */
const g = (who, q) => wk.onRequestGet({ request: new Request('https://dev.balloonmanager.com/api/admin/weekly' + q), env, data: { bmWho: { email: who } } });
ok((await g('gast@example.org', '')).status === 403 && (await g('', '')).status === 403, '/api/admin/weekly: Nicht-Admin und Anonym bekommen 403');
const pg = await g('david@strasmann.eu', '?send=0'); ok(pg.status === 200 && /Wochenauswertung/.test(await pg.text()), 'Admin sieht die Auswertung als Seite');
mails.length = 0; const sd = await g('david@strasmann.eu', '?send=1'); ok(sd.status === 200 && mails.length === 1, 'send=1 schickt sofort');
mails.length = 0; ok((await g('gast@example.org', '?send=1')).status === 403 && !mails.length, 'send=1 nur für Admin');
/* Konto löschen entfernt Tagessätze */
store.set('sd:' + today + ':del@example.org', { v: '1', m: {} }); store.set('u:del@example.org', { v: JSON.stringify({ email: 'del@example.org' }) });
await A.wipeUser(env, 'del@example.org'); ok(!store.has('sd:' + today + ':del@example.org') && store.has('sd:' + today + ':h@example.org'), 'Konto löschen entfernt die Tagessätze, fremde bleiben');
console.log(bad ? bad + ' von ' + n + ' Statistik-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Statistik-Tests bestanden'); process.exit(bad ? 1 : 0);
