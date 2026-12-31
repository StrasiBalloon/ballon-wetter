/* Wetter-Speicher im Browser (IndexedDB «bwom», grosse Antworten wie Windfelder) – Aufräumen ohne Wiedereinlesen (31.12.2026, Rechenzeit).
   Vorher las jedes Speichern alle abgelegten Antworten wieder ein, um Alter, Grösse und Konto zu erfahren. Jetzt führt ein Verzeichnis-Eintrag diese Angaben.
   Geprüft im echten Chrome: Regeln unverändert (fremdes Konto weg, älter als die Notfall-Obergrenze weg, danach die ältesten, bis die Summe unter der Grenze liegt) –
   Schritt für Schritt gegen ein Modell der alten Regel; Bestand ohne Verzeichnis (von früher) wird einmal übernommen; Lesen liefert nur Antworten des eigenen Kontos.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_wxspeicher.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}') } catch (e) {} });
await ctx.route(/api\.open-meteo\.com|\/api\/get\?/, r => r.fulfill({ status: 404, body: '{}' })); await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(u => !/\/api\//.test(u.pathname) && /tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/.test(u.href), r => r.abort());
const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.dismiss());
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(4000); await p.goto(H + '/#region'); await p.waitForTimeout(2500);
ok(await p.evaluate(() => !!(window.BW && BW.omStore && BW.omStore.set && BW.omStore.OMDB.ix)), 'Seite geladen, Wetter-Speicher erreichbar');
const res = await p.evaluate(async () => {
  const S = BW.omStore, O = S.OMDB, IX = O.ix, out = [], max0 = O.max, keep0 = O.keep, me = localStorage.getItem('bwAcct') || '';
  /* leeren über eine Transaktion (die Seite hält die Datenbank offen – Löschen der ganzen Datenbank würde warten) */
  const wipe = () => new Promise(z => { const q = indexedDB.open('bwom', 1); q.onupgradeneeded = () => q.result.createObjectStore('c'); q.onsuccess = () => { const db = q.result, tx = db.transaction('c', 'readwrite'); tx.objectStore('c').clear(); tx.oncomplete = () => { db.close(); z() } }; q.onerror = () => z() });
  const dump = () => new Promise(z => { const q = indexedDB.open('bwom', 1); q.onupgradeneeded = () => q.result.createObjectStore('c'); q.onsuccess = () => { const db = q.result, os = db.transaction('c').objectStore('c'), keys = [], vals = {}; const c = os.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) { db.close(); return z({ keys, vals }) } keys.push(x.key); vals[x.key] = x.key === IX ? x.value : { t: x.value.t, n: (x.value.txt || '').length, a: x.value.a }; x.continue() } } });
  const raw = recs => new Promise(z => { const q = indexedDB.open('bwom', 1); q.onupgradeneeded = () => q.result.createObjectStore('c'); q.onsuccess = () => { const db = q.result, tx = db.transaction('c', 'readwrite'), os = tx.objectStore('c'); for (const [k, v] of recs) os.put(v, k); tx.oncomplete = () => { db.close(); z() } } });
  const set = async (k, v) => { await S.set(k, v); await new Promise(r => setTimeout(r, 30)) };
  /* Modell der alten Regel: nach dem Speichern alle durchgehen */
  const model = (M, k, v, now) => { M.set(k, { t: v.t, n: v.txt.length, a: me }); for (const [q, x] of [...M]) if (x.a !== me || now - x.t > O.keep) M.delete(q); const L = [...M].map(([q, x]) => ({ k: q, t: x.t, n: x.n })); let sum = L.reduce((a, x) => a + x.n, 0); for (const x of L.sort((a, b) => a.t - b.t)) { if (sum <= O.max) break; M.delete(x.k); sum -= x.n } };
  const same = (d, M) => { const k1 = d.keys.filter(k => k !== IX).sort().join('|'), k2 = [...M.keys()].sort().join('|'), ix = d.vals[IX] && d.vals[IX].i || {}; const k3 = Object.keys(ix).sort().join('|'); let meta = true; for (const k of M.keys()) { const a = ix[k], b = M.get(k), c = d.vals[k]; if (!a || !c || a.t !== b.t || a.n !== b.n || a.a !== b.a || c.t !== b.t || c.n !== b.n) meta = false } return k1 === k2 && k2 === k3 && meta };
  try {
    await wipe(); const now = Date.now();
    /* 1) leer anfangen, drei Antworten */
    { const M = new Map(); let good = true; for (const [k, age, len] of [['u1', 1000, 1200], ['u2', 5000, 800], ['u3', 0, 2000]]) { const v = { t: now - age, s: null, txt: 'x'.repeat(len) }; await set(k, v); model(M, k, v, Date.now()); if (!same(await dump(), M)) good = false } const d = await dump(); out.push(['drei Antworten gespeichert, Verzeichnis führt Alter, Grösse und Konto', good && d.keys.length === 4 && d.vals[IX].i.u3.n === 2000]) }
    /* 2) Lesen: eigenes Konto ja, fremdes nein */
    { const a = await S.get('u1'); await raw([['fremd', { t: now, s: null, txt: 'geheim', a: 'anderes-konto' }]]); const b = await S.get('fremd'); out.push(['Lesen liefert die eigene Antwort, nicht die eines anderen Kontos', !!a && a.txt.length === 1200 && b === null]) }
    /* 3) zufällige Folge gegen das Modell der alten Regel, mit kleiner Grössengrenze und Alterungen */
    { await wipe(); O.max = 6000; const M = new Map(); let seed = 9, good = true, steps = 0, dropped = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 40; i++) { const k = 'k' + Math.floor(rnd() * 9), old = rnd() < 0.15, v = { t: Date.now() - (old ? O.keep + 60000 : Math.floor(rnd() * 3600000)), s: null, txt: 'y'.repeat(300 + Math.floor(rnd() * 2500)) }; const before = M.size; await set(k, v); model(M, k, v, Date.now()); steps++; if (M.size <= before && !M.has(k)) dropped++; if (!same(await dump(), M)) { good = false; break } }
      out.push(['40 Speicherungen mit Grössengrenze und veralteten Antworten: Bestand und Verzeichnis jedes Mal wie nach der alten Regel (' + M.size + ' bleiben)', good && steps === 40 && M.size >= 2 && M.size <= 8]); O.max = max0 }
    /* 4) Bestand von früher ohne Verzeichnis: wird einmal übernommen, fremdes Konto und Veraltetes fallen weg */
    { await wipe(); await raw([['alt1', { t: now - 1000, s: null, txt: 'a'.repeat(500), a: me }], ['alt2', { t: now - O.keep - 5000, s: null, txt: 'b'.repeat(500), a: me }], ['alt3', { t: now, s: null, txt: 'c'.repeat(500), a: 'anderes-konto' }]]);
      const v = { t: Date.now(), s: null, txt: 'd'.repeat(700) }; await set('neu', v); const d = await dump(), ix = d.vals[IX] && d.vals[IX].i || {};
      out.push(['Bestand von früher (ohne Verzeichnis) übernommen: eigenes bleibt, fremdes Konto und Veraltetes weg', d.keys.filter(k => k !== IX).sort().join() === 'alt1,neu' && Object.keys(ix).sort().join() === 'alt1,neu' && ix.alt1.n === 500]) }
    /* 5) dieselbe Adresse erneut: ersetzt, Verzeichnis nennt die neue Grösse; gleichzeitige Speicherungen gehen nicht verloren */
    { await set('neu', { t: Date.now(), s: null, txt: 'e'.repeat(900) }); await Promise.all([1, 2, 3, 4, 5].map(i => S.set('p' + i, { t: Date.now(), s: null, txt: 'f'.repeat(100 * i) }))); await new Promise(r => setTimeout(r, 200)); const d = await dump(), ix = d.vals[IX].i;
      out.push(['erneutes Speichern ersetzt; fünf gleichzeitige Speicherungen stehen alle im Bestand und im Verzeichnis', ix.neu.n === 900 && [1, 2, 3, 4, 5].every(i => ix['p' + i] && ix['p' + i].n === 100 * i && d.vals['p' + i])]) }
    /* 6) Rechenzeit: 8 grosse Antworten (je 2 MB) – das achte Speichern darf nicht alle davor wieder einlesen */
    { await wipe(); const big = 'z'.repeat(2e6); for (let i = 0; i < 7; i++) await S.set('g' + i, { t: Date.now(), s: null, txt: big + i }); await new Promise(r => setTimeout(r, 300)); const t0 = performance.now(); await S.set('g7', { t: Date.now(), s: null, txt: big + 7 }); const dt = performance.now() - t0; const d = await dump();
      out.push(['8 Antworten zu je 2 MB: das achte Speichern dauert ' + Math.round(dt) + ' ms (Grenze 400 ms; vorher las es die sieben anderen wieder ein)', dt < 400 && d.keys.length === 9]) }
  } catch (e) { out.push(['Fehler: ' + (e && e.message || e), false]) } finally { O.max = max0; O.keep = keep0; await wipe() }
  return out });
for (const [t, c] of res) ok(c, t);
ok(!ERR.length, 'keine Seitenfehler' + (ERR.length ? ': ' + ERR[0].slice(0, 200) : ''));
await br.close(); console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Tests bestanden (Wetter-Speicher räumt auf, ohne alles wieder einzulesen)'); process.exit(bad ? 1 : 0);
