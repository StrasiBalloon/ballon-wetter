/* S-13 Geteiltes Gerät: A meldet sich ab, B meldet sich an → B sieht keine Einstellungen, Spuren oder zwischengespeicherten Antworten von A;
   meldet sich A wieder an, ist sein Stand wieder da (nichts verloren). Der Service Worker speichert Konto- und Verwaltungs-Antworten nie.
   Im echten Browser gegen test/track_srv.mjs. Aufruf: NODE_PATH=$(npm root -g) node test/t_switch.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8823, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
{ const sw = fs.readFileSync(R + 'sw.js', 'utf8'); ok(/\(auth\|admin\)/.test(sw), 'Service Worker: /api/auth/* und /api/admin/* nie im Gerätespeicher') }
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch(), ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH' });
await ctx.route(/open-meteo|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|\/api\/get/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss());
const ready = () => p.waitForFunction(() => window.BWSYNC && window.BWSYNC.M && !window.BWSYNC.M().first, null, { timeout: 25000 });
const ls = k => p.evaluate(k => localStorage.getItem(k), k);
/* A = thomas: eigene Einstellung, eine Spur, ein zwischengespeicherter Eintrag */
await p.goto(H + '/__login?u=thomas'); await ready();
/* Einstellung über die App setzen (BW.SET + saveSet) wie beim Bedienen: die App hält SET im Speicher und schreibt bw2set bei jedem saveSet() ganz zurück –
   ein direktes localStorage.setItem('bw2set') wurde je nach Zeitpunkt davon überschrieben (Test wacklig, ~1 von 4 Läufen) */
await p.evaluate(async () => { if (window.BW && BW.SET && BW.saveSet) { BW.SET.privatA = 'Privat-Garten A'; BW.SET.mbKey = 'eigener-schluessel-A'; BW.saveSet() } else { const s = JSON.parse(localStorage.getItem('bw2set') || '{}'); s.privatA = 'Privat-Garten A'; s.mbKey = 'eigener-schluessel-A'; localStorage.setItem('bw2set', JSON.stringify(s)) } localStorage.setItem('bwTracks', '[{"n":"Spur A"}]'); const c = await caches.open('bw-test'); await c.put('/api/me', new Response('{"email":"a"}')) });
await p.waitForTimeout(4500);
/* Abmelden über die App (sendet Offenes, leert den Speicher), dann B = fremd anmelden */
await p.evaluate(async () => { if (window.BWSYNC.logout) await window.BWSYNC.logout() });
ok((await p.evaluate(async () => (await caches.keys()).length)) === 0, 'Abmelden leert den Offline-Speicher der Schnittstellen');
await p.goto(H + '/__login?u=fremd'); await p.waitForTimeout(2500); await ready(); await p.waitForTimeout(1500);
const sB = JSON.parse(await ls('bw2set') || '{}');
ok(!sB.privatA && !sB.mbKey && !(await ls('bwTracks')), 'B sieht weder A\'s Einstellung noch A\'s eigenen Schlüssel noch A\'s Spuren');
ok(await ls('bwAcct') === 'fremd@example.org', 'Gerät ist jetzt B zugeordnet');
const srvB = await p.evaluate(async () => (await (await fetch('/api/prefs')).json()).f || {}); ok(!srvB['set.privatA'], 'A\'s Einstellung landet nicht in B\'s Konto');
/* A wieder anmelden → sein Stand ist zurück */
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(2500); await ready(); await p.waitForTimeout(1500);
const sA = JSON.parse(await ls('bw2set') || '{}');
ok(sA.privatA === 'Privat-Garten A' && sA.mbKey === 'eigener-schluessel-A' && /Spur A/.test(await ls('bwTracks') || ''), 'A meldet sich wieder an: Einstellung, eigener Schlüssel und Spuren sind wieder da');
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Kontowechsel-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Kontowechsel-Tests bestanden'); process.exit(bad ? 1 : 0);
