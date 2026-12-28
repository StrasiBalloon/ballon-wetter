/* Abgleich der Einstellungen über alle Geräte (sync.js + /api/prefs) im echten Browser gegen test/track_srv.mjs:
   Gerät A lädt seinen Stand ins leere Konto (Migration), Gerät B übernimmt ihn, Änderung auf B kommt auf A an, offline geändert wird nachgereicht,
   ein Gerät mit abweichendem Stand wird gefragt. Wetterdaten sind nicht beteiligt. Aufruf: NODE_PATH=$(npm root -g) node test/t_sync.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8795, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch();
async function dev(init, dialog, noRl, cut) { const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH' }); await ctx.route(/open-meteo|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|\/api\/get/, r => r.abort());
  await ctx.addInitScript(o => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', 1); localStorage.setItem('bwTour', '{"off":1}'); for (const k in o) localStorage.setItem(k, o[k]) } }, init || {});
  if (cut) { ctx.__cut = true; await ctx.route('**/api/prefs', r => ctx.__cut && r.request().method() === 'POST' ? r.abort() : r.fallback()) }
  if (noRl) await ctx.addInitScript(() => { try { sessionStorage.setItem('bwSyncRl', '1') } catch (e) {} });
  const p = await ctx.newPage(); p.on('dialog', d => { p.asked = (p.asked || 0) + 1; dialog ? d.accept() : d.dismiss() }); await p.goto(H + '/__login?u=thomas'); return { ctx, p } }
const set = p => p.evaluate(() => JSON.parse(localStorage.getItem('bw2set') || '{}'));
const srvP = p => p.evaluate(async () => (await (await fetch('/api/prefs')).json()).f);
const waitSync = p => p.waitForFunction(() => window.BWSYNC && window.BWSYNC.M && !window.BWSYNC.M().first, null, { timeout: 20000 });
/* Gerät A: lokaler Stand, Konto leer → Upload */
const A = await dev({ bw2set: JSON.stringify({ units: { alt: 'ft' }, th: { wind: 14 }, fcKey: 'geheim-lokal' }), bwLang: 'fr' });
await waitSync(A.p); await A.p.waitForTimeout(1500); let f = await srvP(A.p);
ok(f['set.units'] && f['set.units'].v.alt === 'ft' && f['set.th'].v.wind === 14 && f.lang.v === 'fr' && !f['set.fcKey'], 'Gerät A: Stand ins leere Konto hochgeladen (ohne Schlüssel)');
/* Gerät B: leer → übernimmt Kontostand (und lädt einmal neu) */
const B = await dev({}); await B.p.waitForTimeout(6000); await waitSync(B.p);
const sb = await set(B.p); ok(sb.units && sb.units.alt === 'ft' && sb.th && sb.th.wind === 14 && await B.p.evaluate(() => localStorage.getItem('bwLang')) === 'fr' && !B.p.asked, 'Gerät B: Einstellungen aus dem Konto übernommen, ohne Rückfrage');
/* Änderung auf B → Konto → A */
await B.p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bw2set')); s.units.alt = 'm'; s.units.wind = 'kt'; localStorage.setItem('bw2set', JSON.stringify(s)) });
await B.p.waitForTimeout(4500); f = await srvP(B.p); ok(f['set.units'].v.wind === 'kt', 'Änderung auf B nach dem Bündeln (3 s) im Konto');
await A.p.evaluate(() => sessionStorage.removeItem('bwSyncRl')); await A.p.reload(); await A.p.waitForTimeout(5000); await waitSync(A.p);
const sa = await set(A.p); ok(sa.units.wind === 'kt' && sa.units.alt === 'm' && sa.fcKey === 'geheim-lokal', 'Gerät A sieht die Änderung von B; sein lokaler Schlüssel bleibt auf dem Gerät');
/* offline auf A ändern, später nachreichen */
await A.ctx.setOffline(true); await A.p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bw2set')); s.th.wind = 18; localStorage.setItem('bw2set', JSON.stringify(s)) }); await A.p.waitForTimeout(4000);
await A.ctx.setOffline(false); await A.p.evaluate(() => window.dispatchEvent(new Event('online'))); await A.p.waitForTimeout(2500); f = await srvP(A.p);
ok(f['set.th'].v.wind === 18, 'offline geändert, beim Zurückkehren ins Netz nachgereicht');
/* Gerät C mit abweichendem Stand: Rückfrage; «ja» übernimmt die Abweichung ins Konto */
const C = await dev({ bw2set: JSON.stringify({ th: { wind: 22 } }) }, true); await C.p.waitForTimeout(4000); await waitSync(C.p); await C.p.waitForTimeout(2500); f = await srvP(C.p);
ok(C.p.asked === 1 && f['set.th'].v.wind === 22 && f['set.units'].v.wind === 'kt', 'Gerät mit abweichendem Stand: Rückfrage, «übernehmen» schreibt nur die Abweichung ins Konto');
const D = await dev({ bw2set: JSON.stringify({ th: { wind: 30 } }) }, false); await D.p.waitForTimeout(6000); await waitSync(D.p); f = await srvP(D.p);
ok(D.p.asked === 1 && f['set.th'].v.wind === 22 && (await set(D.p)).th.wind === 22, '«Abbrechen»: das Konto gilt, das Gerät übernimmt den Kontostand');
/* Einheiten in der App: Anzeige umgerechnet, Eingabefelder und gespeicherte Grenzwerte unverändert */
{ const E = await dev({ bw2set: JSON.stringify({ units: { alt: 'ft', wind: 'kt' }, th: { wind: 15 } }), bwSync: JSON.stringify({ since: Date.now() + 864e5, t: {}, snap: {}, first: false }) }); await E.p.waitForTimeout(7000);
  await E.p.evaluate(() => { const d = document.createElement('div'); d.id = 'utest'; d.innerHTML = '<span>Fahrt auf 1500 m mit 26 km/h</span><input value="15">'; document.body.appendChild(d) }); await E.p.waitForTimeout(200);
  const r = await E.p.evaluate(() => { const t = document.body.innerText; return { cv: !!CanvasRenderingContext2D.prototype.__u, s: document.getElementById('utest').textContent, iv: document.querySelector('#utest input').value, ft: /\d ft\b/.test(t), kmh: /\d\s?km\/h/.test(t), th: JSON.parse(localStorage.getItem('bw2set')).th.wind, act: window.U && window.U.active() } });
  ok(r.act && r.cv && /4'921 ft/.test(r.s) && /14 kt/.test(r.s) && r.iv === '15' && !r.kmh && r.th === 15, 'App mit ft/kt: Anzeigen (DOM, SVG, Canvas-Beschriftungen) in ft und kt, keine km/h-Werte mehr; Grenzwert bleibt 15 (SI) gespeichert'); await E.ctx.close() }
/* Neu laden wird aufgeschoben, solange live gesendet wird */
{ const G = await dev({}); await G.p.waitForTimeout(5000); await waitSync(G.p);
  await G.p.evaluate(() => { window.BWC = window.BWC || {}; window.BWC.LV = Object.assign(window.BWC.LV || {}, { on: true }); window.__mark = 1; sessionStorage.removeItem('bwSyncRl') });
  const gPre = await G.p.evaluate(() => localStorage.getItem('bw2set'));
  await B.p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bw2set')); s.units = { alt: 'ft' }; localStorage.setItem('bw2set', JSON.stringify(s)) }); await B.p.waitForTimeout(4500);
  await G.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await G.p.waitForTimeout(3000);
  const still = await G.p.evaluate(() => window.__mark === 1), safeNow = await G.p.evaluate(() => window.BWSYNC.safe());
  ok(still && !safeNow && (await G.p.evaluate(() => JSON.parse(localStorage.getItem('bw2set')).units.alt)) === 'ft', 'Änderung von einem anderen Gerät während einer Live-Fahrt: Werte übernommen, aber kein Neuladen (aufgeschoben)');
  /* Bis zum Neuladen kennt die App die übernommenen Werte nicht: speichert sie jetzt ihren alten Stand (saveSet) mit einer eigenen Änderung,
     darf das die Kontowerte nicht zurückdrehen – die eigene Änderung gilt (in der Gesamtlauf-Last war das zeitabhängig rot) */
  await G.p.evaluate(pre => { const s = JSON.parse(pre); s.th = Object.assign({}, s.th, { wind: 25 }); localStorage.setItem('bw2set', JSON.stringify(s)) }, gPre); await G.p.waitForTimeout(4500);
  { const g = await set(G.p); f = await srvP(G.p);
    ok(JSON.parse(gPre).units?.alt !== 'ft' && g.units && g.units.alt === 'ft' && f['set.units'].v.alt === 'ft' && g.th.wind === 25 && f['set.th'].v.wind === 25, 'alter App-Stand nach übernommenen Kontowerten gespeichert: Kontowerte bleiben (Gerät und Konto), eigene Änderung kommt ins Konto') }
  await G.ctx.close() }
/* Startplätze: ein Gerät mit alter Liste ändert sie, bevor es den Kontostand kennt – die Plätze aus dem Konto bleiben (Meldung David 27.12.2026) */
{ const P = i => ({ id: i, n: 'Platz ' + i, lat: 47 + i.length / 10, lon: 7.6, elev: 500 }), now = Date.now();
  const X = await dev({}); await X.p.waitForTimeout(5000); await waitSync(X.p); /* über die App speichern und gleich melden: ein Schreiben am Speicher vorbei wurde auf langsamen Rechnern (GitHub) vom nächsten Speichern der App überschrieben, bevor es ins Konto ging */
  await X.p.evaluate(async L => { if (window.BW && BW.SET && BW.saveSet) { BW.SET.sites = L; BW.saveSet() } else { const s = JSON.parse(localStorage.getItem('bw2set')); s.sites = L; localStorage.setItem('bw2set', JSON.stringify(s)) } BWSYNC.mark(); await BWSYNC.push() }, [P('a'), P('bb'), P('pyr1'), P('pyr22')]); await X.p.waitForTimeout(1500);
  /* auf langsamen Rechnern (GitHub) war die Liste des ersten Geräts nach 4.5 s noch nicht im Konto – darauf warten statt raten */
  for (let i = 0; i < 40; i++) { const q = await srvP(X.p); if (q['set.sites'] && (q['set.sites'].v || []).some(x => x.id === 'pyr22')) break; await X.p.waitForTimeout(500) }
  ok(((await srvP(X.p))['set.sites'] || { v: [] }).v.some(x => x.id === 'pyr22'), 'Vorbereitung: die Liste des ersten Geräts steht im Konto');
  const alt = [P('a'), P('bb')], Y = await dev({ bw2set: JSON.stringify({ sites: alt.concat([P('neu')]) }), bwSync: JSON.stringify({ since: now - 864e5, t: { 'set.sites': now - 864e5 }, snap: { 'set.sites': alt }, first: false }) }); await Y.p.waitForTimeout(8000);
  f = await srvP(Y.p); const ids = f['set.sites'].v.map(x => x.id).sort().join(), dev1 = (await set(Y.p)).sites.map(x => x.id).sort().join();
  ok(ids === 'a,bb,neu,pyr1,pyr22', 'Startplätze: alte Liste mit eigener Änderung ersetzt die Plätze im Konto nicht, beides vereinigt (' + ids + ')'); ok(dev1 === ids, 'das Gerät bekommt die vereinigte Liste (' + dev1 + ')');
  /* dasselbe, aber die App speichert ihre alte Liste verändert zurück, bevor neu geladen wird (langsames Gerät; so war der GitHub-Lauf am 28.12.2026 rot):
     das Neuladen ist hier gesperrt, die App kennt nur a, bb, neu2 */
  { const Z = await dev({ bw2set: JSON.stringify({ sites: alt.concat([P('neu2')]) }), bwSync: JSON.stringify({ since: now - 864e5, t: { 'set.sites': now - 864e5 }, snap: { 'set.sites': alt }, first: false }) }, false, true);
    await Z.p.waitForTimeout(8000); const mem = await Z.p.evaluate(async () => { const m = BW.SET.sites.map(x => x.id).sort().join(); BW.SET.sites[0].n = 'Platz a umbenannt'; BW.saveSet(); BWSYNC.mark(); await BWSYNC.push(); return m }); await Z.p.waitForTimeout(2500);
    const g = (await srvP(Z.p))['set.sites'].v, gi = g.map(x => x.id).sort().join();
    ok(gi === 'a,bb,neu,neu2,pyr1,pyr22' && g.find(x => x.id === 'a').n === 'Platz a umbenannt', 'Startplätze: App speichert vor dem Neuladen ihre alte Liste verändert zurück (kannte ' + mem + ') – die Plätze aus dem Konto bleiben, die Änderung gilt (' + gi + ')'); await Z.ctx.close() }
  ok(await Y.p.evaluate(() => typeof window.BWSYNC.settled === 'function'), 'einmalige Übernahmen der App warten auf den Kontostand'); await X.ctx.close();
  /* Senden unterbrochen (Neuladen, Netz weg), danach neu geladen: die Änderung geht später hinaus und darf die Plätze im Konto trotzdem nicht ersetzen */
  { const W = await dev({ bw2set: JSON.stringify({ sites: alt.concat([P('neu3')]) }), bwSync: JSON.stringify({ since: now - 864e5, t: { 'set.sites': now - 864e5 }, snap: { 'set.sites': alt }, first: false }) }, false, false, true);
    await W.p.waitForTimeout(7000); const mid = (await srvP(W.p))['set.sites'].v.map(x => x.id).sort().join(); W.ctx.__cut = false; await W.p.reload(); await W.p.waitForTimeout(8000);
    const gi = (await srvP(W.p))['set.sites'].v.map(x => x.id).sort().join();
    ok(!/neu3/.test(mid) && gi === 'a,bb,neu,neu2,neu3,pyr1,pyr22', 'Startplätze: Senden unterbrochen, nach dem Neuladen nachgereicht – vereinigt statt ersetzt (vorher ' + mid + ', danach ' + gi + ')'); await W.ctx.close() }
  /* altes Programm (ohne Version, «since» schon auf dem Kontostand): darf keine Plätze entfernen; das neue Programm darf löschen */
  const alt2 = await Y.p.evaluate(async L => { const now = Date.now(), r = await fetch('/api/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ since: now, ch: { 'set.sites': { v: L, t: now } } }) }); const j = await r.json(); return (j.f && j.f['set.sites'].v || []).map(x => x.id).sort().join() }, alt); await Y.p.waitForTimeout(2600);
  const neu2 = await Y.p.evaluate(async L => { const now = Date.now(), r = await fetch('/api/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v: 2, since: now, ch: { 'set.sites': { v: L, t: now } } }) }); const j = await r.json(); return (j.f && j.f['set.sites'].v || []).map(x => x.id).sort().join() }, alt);
  ok(alt2 === 'a,bb,neu,neu2,neu3,pyr1,pyr22' && neu2 === 'a,bb', 'altes Programm kann keine Plätze verschwinden lassen (' + alt2 + '), Löschen mit dem neuen geht (' + neu2 + ')'); await Y.ctx.close() }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Abgleich-Tests fehlgeschlagen' : 'alle ' + n + ' Abgleich-Tests bestanden'); process.exit(bad ? 1 : 0);
