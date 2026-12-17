/* Frische der Wetterdaten im Zwischenserver /api/get (für alle, nicht nur den Admin):
   - innerhalb der Frist (ttlFor) aus dem Speicher; Prognosen bis 2 × Frist alt mit Kennzeichnung «swr», währenddessen einmal neu geholt;
     METAR/Messstationen nie über die Frist; danach frisch beim Anbieter.
   - gleichzeitige Abrufe derselben Adresse lösen EINEN Anbieter-Abruf aus.
   - Anbieter nicht erreichbar oder Kontingent erschöpft: alter Eintrag nur mit Kennzeichnung (x-bw-stale, x-bw-age, x-bw-t) und nur bis zur Obergrenze
     (Prognose 6 h, METAR/Stationen 60 min), danach Fehler.
   Ohne Netz (Anbieter nachgestellt). Aufruf: node test/t_fresh.mjs */
const R = new URL('..', import.meta.url).pathname, g = await import(R + 'functions/api/get.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const kv = new Map(), CACHE = { get: async (k, o) => { const v = kv.get(k); if (v == null) return null; return o && o.type === 'json' ? JSON.parse(v.v) : v.v }, getWithMetadata: async k => { const v = kv.get(k); return { value: v ? new Response(v.v).body : null, metadata: v ? v.m : null } }, put: async (k, v, o) => { kv.set(k, { v, m: o && o.metadata || null }) }, delete: async k => { kv.delete(k) } };
let calls = 0, mode = 'ok', delay = 0; globalThis.fetch = async u => { calls++; if (delay) await new Promise(r => setTimeout(r, delay)); if (mode === 'down') throw new Error('offline'); if (mode === '429') return new Response('{"error":true}', { status: 429 }); if (mode === '503') return new Response('{"error":true}', { status: 503 }); return new Response('{"neu":' + calls + '}', { headers: { 'content-type': 'application/json' } }) };
const FC = 'https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=temperature_2m', MT = 'https://aviationweather.gov/api/data/metar?bbox=46,7,47,8&format=json';
const w = []; const run = async (url, who, env) => { const r = await g.onRequest({ request: new Request('https://dev.balloonmanager.com/api/get?url=' + encodeURIComponent(url)), data: { bmWho: { email: who || 'pilot@example.org' } }, env: Object.assign({ CACHE }, env || {}), waitUntil: p => w.push(p) }); const t = await r.text(); return { r, t } };
const settle = async () => { await Promise.all(w.splice(0)) };
const key = async u => { const x = new URL(u); x.searchParams.delete('apikey'); const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x.toString())); return 'v1:' + [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('') };
const seed = async (u, ageMin, body) => kv.set(await key(u), { v: body || '{"alt":1}', m: { t: Date.now() - ageMin * 60000 } });
const reset = () => { kv.clear(); calls = 0; mode = 'ok'; delay = 0; g._rlReset && g._rlReset() };
/* 1 Frische */
reset(); await seed(FC, 20); { const { r, t } = await run(FC); ok(t === '{"alt":1}' && calls === 0 && r.headers.get('x-bw-cache') === 'HIT', 'Prognose 20 min alt (Frist 45 min): aus dem Speicher') }
reset(); await seed(FC, 20 * 60); { const { t } = await run(FC); ok(/"neu"/.test(t) && calls === 1, 'Nicht-Admin, Prognose 20 h alt: frisch beim Anbieter (früher bis 26 h aus dem Speicher)') }
reset(); await seed(FC, 60); { const { r, t } = await run(FC); await settle(); ok(t === '{"alt":1}' && r.headers.get('x-bw-stale') === 'swr' && +r.headers.get('x-bw-age') >= 3500 && calls === 1, 'Prognose 60 min alt (< 2 × Frist): alter Eintrag gekennzeichnet, im Hintergrund einmal neu geholt');
  const b = await run(FC); ok(/"neu"/.test(b.t) && calls === 1 && !b.r.headers.get('x-bw-stale'), '… nächster Abruf bekommt die frischen Daten') }
reset(); await seed(FC, 100); { const { t } = await run(FC); ok(/"neu"/.test(t) && calls === 1, 'Prognose 100 min alt (> 2 × Frist): frisch') }
reset(); await seed(MT, 7); { const { t } = await run(MT); ok(/"neu"/.test(t) && calls === 1, 'METAR 7 min alt (Frist 5 min): frisch, nie alt ausgeliefert') }
/* 2 gleichzeitige Abrufe zusammenlegen */
reset(); delay = 30; { const L = await Promise.all([run(FC, 'a@example.org'), run(FC, 'b@example.org'), run(FC, 'c@example.org')]); ok(calls === 1 && L.every(x => /"neu":1/.test(x.t)), 'drei gleichzeitige Nutzer, gleiche Adresse: ein Anbieter-Abruf (' + calls + ')') }
reset(); delay = 30; await seed(FC, 60); { await Promise.all([run(FC), run(FC), run(FC)]); await settle(); ok(calls === 1, 'alt ausgeliefert: nur ein Neuabruf im Hintergrund (' + calls + ')') }
/* 3 Notfall ehrlich */
reset(); mode = 'down'; await seed(FC, 3 * 60); { const { r, t } = await run(FC); ok(r.status === 200 && t === '{"alt":1}' && r.headers.get('x-bw-stale') === 'down' && Math.abs(+r.headers.get('x-bw-t') - (Date.now() - 3 * 3600e3)) < 5000, 'Anbieter nicht erreichbar, Prognose 3 h alt: geliefert mit Kennzeichnung «down» und Abrufzeit') }
reset(); mode = '503'; await seed(FC, 3 * 60); { const { r } = await run(FC); ok(r.status === 200 && r.headers.get('x-bw-stale') === 'down', 'Anbieter antwortet 503: ebenso') }
reset(); mode = '429'; await seed(FC, 3 * 60); { const { r } = await run(FC); ok(r.status === 200 && r.headers.get('x-bw-stale') === 'busy', 'Anbieter weist ab (429): alter Eintrag, Grund «busy» (überlastet bzw. Kontingent) statt «down»') }
reset(); mode = 'down'; await seed(FC, 7 * 60); { const { r } = await run(FC); ok(r.status >= 500 && !r.headers.get('x-bw-stale'), 'Prognose 7 h alt (> 6 h): kein alter Eintrag mehr, Fehler (Daten fehlen)') }
reset(); mode = 'down'; await seed(MT, 30); { const { r } = await run(MT); ok(r.status === 200 && r.headers.get('x-bw-stale') === 'down', 'METAR 30 min alt, Quelle weg: gekennzeichnet geliefert') }
reset(); mode = 'down'; await seed(MT, 70); { const { r } = await run(MT); ok(r.status >= 500, 'METAR 70 min alt (> 60 min): Fehler') }
reset(); await seed(FC, 2 * 60); { const env = { LIMIT_CALLS: '1' }; await run(FC + '&x=1', 'q@example.org', env); const { r, t } = await run(FC, 'q@example.org', env); ok(r.status === 200 && t === '{"alt":1}' && r.headers.get('x-bw-stale') === 'limit', 'Kontingent erschöpft, alter Eintrag vorhanden: gekennzeichnet «limit»') }
console.log(bad ? bad + ' von ' + n + ' Frische-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Frische-Tests bestanden'); process.exit(bad ? 1 : 0);
