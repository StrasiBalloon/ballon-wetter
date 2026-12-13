/* Kontingent nach Open-Meteo-Gewicht (gleiche Formel wie omWeight im Browser): Grenzen LIMIT_W10 (Standard 20 000 je 10 min) und LIMIT_WDAY (50 000 je Tag).
   Eine Alpen-Sitzung (~8 500) und ein Planungstag Region (~3 000–7 300) passen; Dauerläufer mit schweren Abrufen werden gebremst. Admin ohne Grenze.
   Aufruf: node test/t_weight.mjs */
import vm from 'node:vm'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, g = await import(R + 'functions/api/get.js'), GL = await import(R + 'lib/getlist.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const kv = new Map(), CACHE = { get: async (k, o) => { const v = kv.get(k); if (v == null) return null; return o && o.type === 'json' ? JSON.parse(v.v) : v.v }, getWithMetadata: async k => ({ value: null, metadata: null }), put: async (k, v, o) => { kv.set(k, { v, m: o && o.metadata }) }, delete: async k => { kv.delete(k) } };
let calls = 0; globalThis.fetch = async () => { calls++; return new Response('{}', { headers: { 'content-type': 'application/json' } }) };
const run = async (url, who, env) => (await g.onRequest({ request: new Request('https://dev.balloonmanager.com/api/get?url=' + encodeURIComponent(url)), data: { bmWho: { email: who } }, env: Object.assign({ CACHE }, env || {}), waitUntil: () => {} }));
/* Formel = Browser (app.js omWeight) */
{ const src = /function omWeight\(url\)\{[\s\S]*?catch\(e\)\{return 1\}\}/.exec(fs.readFileSync(R + 'app.js', 'utf8'))[0], bw = new Function(src + ';return omWeight')();
  const U = ['https://api.open-meteo.com/v1/forecast?latitude=' + Array(60).fill(47).join(',') + '&longitude=' + Array(60).fill(7).join(',') + '&hourly=' + Array(36).fill('t').join(',') + '&forecast_days=8',
    'https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=a,b&models=icon_d2,ecmwf_ifs025&past_days=3', 'https://api.open-meteo.com/v1/elevation?latitude=47,48&longitude=7,8', 'https://aviationweather.gov/api/data/metar?bbox=1,2,3,4'];
  ok(U.every(u => Math.abs(GL.omWeight(new URL(u)) - bw(u)) < 1e-9), 'Gewicht im Server = omWeight im Browser (' + U.map(u => GL.omWeight(new URL(u))).join(', ') + ')') }
const heavy = i => 'https://api.open-meteo.com/v1/forecast?latitude=' + Array(60).fill(47 + i / 1000).join(',') + '&longitude=' + Array(60).fill(7).join(',') + '&hourly=' + Array(36).fill('t').join(',') + '&forecast_days=8'; /* je 216 */
/* normale Nutzung: Alpen-Sitzung ~8 500 + Region ~3 000 in 10 min */
{ g._rlReset(); kv.clear(); let st = []; for (let i = 0; i < 53; i++) st.push((await run(heavy(i), 'pilot@example.org')).status); ok(st.every(s => s === 200), 'Alpen-Sitzung + Region (53 schwere Abrufe ≈ 11 400) in 10 min: alles geht durch') }
/* Grenze greift */
{ g._rlReset(); kv.clear(); calls = 0; let last; for (let i = 0; i < 100; i++) last = await run(heavy(1000 + i), 'dauer@example.org'); ok(last.status === 429 && calls <= Math.ceil(20000 / 216) + 1, '10-min-Gewichtsgrenze (20 000) greift (' + calls + ' Abrufe à 216)') }
{ g._rlReset(); kv.clear(); calls = 0; let last; for (let i = 0; i < 30; i++) last = await run(heavy(2000 + i), 'w@example.org', { LIMIT_W10: '0', LIMIT_WDAY: '3000' }); ok(last.status === 429 && calls <= 15, 'Tagesgrenze nach Gewicht (LIMIT_WDAY) greift (' + calls + ')') }
{ g._rlReset(); kv.clear(); let st = []; for (let i = 0; i < 120; i++) st.push((await run(heavy(3000 + i), 'david@strasmann.eu')).status); ok(st.every(s => s === 200), 'Admin ohne Gewichtsgrenze') }
{ g._rlReset(); kv.clear(); let st = []; for (let i = 0; i < 150; i++) st.push((await run('https://aviationweather.gov/api/data/metar?bbox=' + i + ',2,3,4', 'm@example.org')).status); ok(st.every(s => s === 200), 'Abrufe ohne Open-Meteo-Gewicht (METAR) berührt die Gewichtsgrenze nicht') }
console.log(bad ? bad + ' von ' + n + ' Gewichts-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Gewichts-Tests bestanden'); process.exit(bad ? 1 : 0);
