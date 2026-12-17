/* Alter der Wetterdaten im Browser: net.js wertet x-bw-t / x-bw-stale des Zwischenservers aus (eine Stelle), app.js zeigt
   – bei Notfall-Daten den Hinweis «Wetterdaten von HH:MM (x h alt) – Quelle nicht erreichbar», bei normalen Daten keinen;
   – beim Lauf «abgerufen vor x min» und «älter als …», wenn die Daten vor dem gemeldeten Lauf abgerufen wurden.
   Seite nachgestellt (kein Browser, kein Netz). Aufruf: node test/t_wxage.mjs */
import fs from 'node:fs'; import vm from 'node:vm';
const R = new URL('..', import.meta.url).pathname; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const els = {}, mk = id => ({ id, hidden: false, innerHTML: '', parentNode: { insertBefore: (e) => { els[e.id] = e } } });
els.stat = mk('stat');
const H = h => ({ get: k => h[k.toLowerCase()] ?? null });
let next = {}; const win = { fetch: async u => ({ ok: true, headers: H(next) }) };
const ctx = { window: win, document: { createElement: () => mk(''), querySelector: () => null }, setTimeout, clearTimeout, URL, Date, Math, console };
ctx.window.window = ctx.window; vm.createContext(ctx); vm.runInContext(fs.readFileSync(R + 'net.js', 'utf8'), ctx);
const NET = ctx.window.BWNET, f = ctx.window.fetch, now = Date.now();
/* Seit net.js nur Wetter-Abrufe zählt (Gelände, Archiv, Ortssuche nicht), braucht jeder Abruf eine Wetter-Adresse; Gegenprobe unten */
const WXU = '/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=46');
NET.mark(); next = { 'x-bw-t': String(now - 20 * 60000) }; await f('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47'));
ok(Math.abs(NET.wx().t - (now - 20 * 60000)) < 5 && !NET.wx().stale, 'net.js: Abrufzeit aus x-bw-t, normale Daten ohne Notfall-Kennzeichen');
next = { 'x-bw-t': String(now - 3 * 3600e3), 'x-bw-stale': 'down' }; await f('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=48'));
ok(NET.wx().stale && NET.wx().stale.why === 'down' && NET.wx().t === now - 3 * 3600e3, 'net.js: Notfall-Eintrag (down) gemerkt, ältester Abruf zählt');
next = { 'x-bw-t': String(now - 50 * 60000), 'x-bw-stale': 'swr' }; NET.mark(); await f(WXU); ok(!NET.wx().stale, 'swr (wird gerade erneuert) gilt nicht als Notfall');
NET.mark(); next = { 'x-bw-t': String(now - 5 * 3600e3), 'x-bw-stale': 'down' }; await f('/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/elevation?latitude=46')); ok(!NET.wx().t && !NET.wx().stale, 'Gelände-Abruf (kein Wetter) zählt nicht');
/* app.js: Hinweis und Laufanzeige */
const src = fs.readFileSync(R + 'app.js', 'utf8'), grab = re => re.exec(src)[0];
const code = grab(/const wxAgo=[^\n]*\n/) + grab(/function wxBox\(\)\{[\s\S]*?\n  const T=window\.BWT[^\n]*\n/) + grab(/function runTxt\(id\)\{[\s\S]*?wxAgo\(t\):''\)\}/);
const app = { BWNET: NET, window: { BWNET: NET, BWT: x => x }, $: s => els[s.slice(1)] || null, document: ctx.document, fHM: t => new Date(t).toISOString().slice(11, 16), Date, Math, String,
  RUNID: { icon_d2: 'dwd_icon_d2' }, RUNS: {}, dsGet: async () => null, renderTraj: () => {} };
vm.createContext(app); vm.runInContext(code + ';this.wxBox=wxBox;this.runTxt=runTxt;', app);
NET.mark(); next = { 'x-bw-t': String(now - 3 * 3600e3), 'x-bw-stale': 'down' }; await f(WXU); app.wxBox();
ok(els.wxstale && !els.wxstale.hidden && /Wetterdaten von \d\d:\d\d \(3\.0 h alt\) – Wetterdienst antwortet nicht oder ist gestört/.test(els.wxstale.innerHTML), 'Hinweis «Wetterdaten von HH:MM (3.0 h alt) – Quelle nicht erreichbar» erscheint');
NET.mark(); next = { 'x-bw-t': String(now - 2 * 60000) }; await f(WXU); app.wxBox(); ok(els.wxstale.hidden, 'neue Rechnung mit frischen Daten: Hinweis verschwindet');
app.RUNS.dwd_icon_d2 = { s: '13.12. 06Z', av: now - 60 * 60000 }; ok(/^13\.12\. 06Z · abgerufen vor 2 min$/.test(app.runTxt('icon_d2')), 'Lauf mit Alter: «' + app.runTxt('icon_d2') + '»');
app.RUNS.dwd_icon_d2 = { s: '13.12. 09Z', av: now - 1 * 60000 }; ok(/^älter als 13\.12\. 09Z/.test(app.runTxt('icon_d2')), 'Daten vor dem gemeldeten Lauf abgerufen: «' + app.runTxt('icon_d2') + '»');
const d = JSON.parse(fs.readFileSync(R + 'i18n.json', 'utf8')); ok(['Wetterdaten von', 'Wetterdienst antwortet nicht oder ist gestört', 'Wetterdienst weist Abrufe ab (überlastet oder Kontingent erreicht)', 'Abrufgrenze erreicht', 'abgerufen vor', 'älter als', 'Die Rechnung nutzt ältere Daten – bitte später neu rechnen.'].every(k => d[k] && d[k][0] && d[k][1]), 'Texte de/en/fr vorhanden');
/* G2-13/G2-14: Antworten aus dem Browser-Speicher (app.js om) tragen die Abrufzeit des Servers mit; Frist nie länger als auf dem Server; ohne Netz Obergrenze */
NET.mark(); next = { 'x-bw-t': String(now - 2 * 3600e3), 'x-bw-sw': 'cache' }; await f(WXU);
ok(NET.wx().stale && NET.wx().stale.why === 'offline' && NET.wx().t === now - 2 * 3600e3, 'net.js: Service-Worker-Antwort ohne Netz gilt als Notfall («offline») mit Abrufzeit');
{ const omSrc = grab(/const mem=new Map\(\),TTL=[\s\S]*?\n  if\(!noStore\)\{mem\.set[^\n]*\n\}/);
  const LSm = new Map(), served = [];
  let resp = null; const A = { BWNET: NET, window: { BWNET: NET }, navigator: { onLine: true }, localStorage: { getItem: () => 'a@b' }, URL, Date, Math, JSON, String, Promise, Map,
    LS: { get: k => LSm.get(k) ?? null, set: (k, v) => LSm.set(k, v) }, B: { extractJSON: r => { try { return JSON.parse(r.rawHtml) } catch (e) { return null } } },
    omUrl: u => u, omBudget: async () => {}, qGen: f => f(), stat: () => {}, sleep: async () => {}, $: () => null, ST: {}, fDH: String, fDay: String,
    scrape: async u => { served.push(u); if (resp instanceof Error) throw resp; return resp } };
  vm.createContext(A); vm.runInContext(omSrc + ';this.om=om;this.mem=mem;', A);
  const today = new Date(now).toISOString().slice(0, 10), body = JSON.stringify({ hourly: { time: [today + 'T00:00'], x: [1] } }), U = 'https://api.open-meteo.com/v1/forecast?latitude=46&hourly=x';
  resp = { rawHtml: body, bwT: now - 30 * 60000, bwS: null }; NET.mark(); await A.om(U); const s0 = LSm.get('bw2c|' + U);
  ok(s0 && +s0.split('|')[0] === now - 30 * 60000, 'Speicher trägt die Abrufzeit des Servers (x-bw-t), nicht die Browserzeit');
  A.mem.clear(); NET.mark(); const n0 = served.length; await A.om(U);
  ok(served.length === n0 && NET.wx().t === now - 30 * 60000, 'wiederverwendete Antwort (localStorage) zählt mit echtem Alter (30 min) in BWNET.wx()');
  NET.mark(); await A.om(U); ok(served.length === n0 && NET.wx().t === now - 30 * 60000, 'wiederverwendete Antwort (Arbeitsspeicher) zählt mit echtem Alter');
  LSm.set('bw2c|' + U, (now - 46 * 60000) + '|' + body); A.mem.clear(); resp = { rawHtml: body, bwT: now - 60000 }; await A.om(U, 3600e3);
  ok(served.length === n0 + 1, 'Frist im Browser höchstens 45 min ab Abruf beim Anbieter (auch wenn der Aufrufer 60 min erlaubt)');
  const n1 = served.length; await A.om(U + '&z=1', 0); await A.om(U + '&z=1', 0); ok(served.length === n1 + 2 && !LSm.has('bw2c|' + U + '&z=1'), 'ttl 0: nicht gespeichert, jedes Mal neu geholt');
  /* ohne Netz: Service Worker liefert alte Antwort (in scrapeOutside als bwS «offline» gekennzeichnet) */
  NET.mark(); resp = { rawHtml: body, bwT: now - 3 * 3600e3, bwS: 'offline' }; await A.om(U + '&o=1');
  ok(NET.wx().stale && NET.wx().stale.why === 'offline' && !LSm.has('bw2c|' + U + '&o=1'), 'ohne Netz, 3 h alt: Antwort mit Notfall-Hinweis, nicht gespeichert');
  resp = { rawHtml: body, bwT: now - 7 * 3600e3, bwS: 'offline' }; let e7 = null; try { await A.om(U + '&o=2') } catch (e) { e7 = e }
  ok(e7 && e7.code === 'offline', 'ohne Netz, 7 h alt (über 6 h): gilt als fehlend («Daten fehlen»), kein Ergebnis');
  /* Quelle weg, gespeicherte Antwort 7 h alt: nicht mehr verwendet (früher bis 12 h) */
  LSm.set('bw2c|' + U + '&o=3', (now - 7 * 3600e3) + '|' + body); resp = new Error('weg'); let e8 = null; try { await A.om(U + '&o=3') } catch (e) { e8 = e }
  ok(e8, 'Quelle nicht erreichbar, Speicher 7 h alt: keine Daten (Obergrenze 6 h)');
  LSm.set('bw2c|' + U + '&o=4', (now - 2 * 3600e3) + '|' + body); NET.mark(); const j4 = await A.om(U + '&o=4');
  ok(j4 && NET.wx().stale && NET.wx().stale.why === 'offline' && NET.wx().t === now - 2 * 3600e3, 'Quelle nicht erreichbar, Speicher 2 h alt: verwendet, mit Hinweis und echtem Alter');
  const sc = grab(/async function scrapeOutside[\s\S]*?\n  \}\n/); ok(/swr==='cache'&&navigator\.onLine===false\)\{const bt=\+r\.headers\.get\('x-bw-t'\)/.test(sc) && /throw\{code:'offline'/.test(sc), 'scrapeOutside: Service-Worker-Antwort nur mit Abrufzeit und unter der Obergrenze');
}
console.log(bad ? bad + ' von ' + n + ' Datenalter-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Datenalter-Tests bestanden'); process.exit(bad ? 1 : 0);
