/* G-S-01 www (AUTH aus, hinter Access): scheitert die Access-Prüfung (Zertifikate nicht ladbar, ACCESS_AUD falsch, ACCESS_TEAM falsch),
   - laufen Wetterabrufe weiter (Positivliste, Zählung je Adresse, nie Admin),
   - gibt es keine Admin-Rechte, und der Grund steht in der Antwort und in /api/ping,
   - gelten zuletzt geladene Zertifikate (Speicher bzw. KV) bei Abrufausfall bis 7 Tage weiter.
   Ohne Netz: Zertifikate und Wetterquelle nachgestellt. Aufruf: node test/t_access_fail.mjs */
const R = new URL('..', import.meta.url).pathname;
const mw = await import(R + 'functions/_middleware.js'), A = await import(R + 'lib/auth.js'), users = await import(R + 'functions/api/admin/users.js'), ping = await import(R + 'functions/api/ping.js'), get = await import(R + 'functions/api/get.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); if (v == null) return null; const s = typeof v === 'object' ? v.v : v; return o && o.type === 'json' ? JSON.parse(s) : s }, getWithMetadata: async k => ({ value: null, metadata: null }), put: async (k, v, o) => { store.set(k, o && o.metadata ? { v, m: o.metadata } : v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const TEAM = 'https://square-surf-3457.cloudflareaccess.com', { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pubJwk = Object.assign(await subtle.exportKey('jwk', kp.publicKey), { kid: 'k1' }), bu = b => Buffer.from(b).toString('base64url');
const jwt = async pl => { const a = bu(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + bu(JSON.stringify(pl)); return a + '.' + bu(await subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(a))) };
let certsUp = true, certCalls = 0, wx = 0;
globalThis.fetch = async u => { u = String(u); if (u.endsWith('/cdn-cgi/access/certs')) { certCalls++; if (!certsUp) throw new Error('offline'); return new Response(JSON.stringify({ keys: [pubJwk] })) } if (/open-meteo/.test(u)) { wx++; return new Response('{"hourly":{}}', { headers: { 'content-type': 'application/json' } }) } throw new Error('kein Netz: ' + u) };
const tok = await jwt({ iss: TEAM, email: 'david@strasmann.eu', exp: Math.floor(Date.now() / 1000) + 600, aud: ['aud-www'] });
const W = 'https://www.balloonmanager.com', WX = W + '/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=t');
const via = async (url, fn, env, h) => { const request = new Request(url, { headers: Object.assign({ 'cf-access-jwt-assertion': tok, 'cf-connecting-ip': '10.2.2.2' }, h || {}) }), ctx = { request, env, data: {}, waitUntil: () => {} }; ctx.next = async q => fn({ request: q || request, env, data: ctx.data, waitUntil: () => {} }); return mw.onRequest(ctx) };
async function check(label, env, word) {
  const g = await via(WX, get.onRequest, env); ok(g.status === 200, label + ': Wetterabruf geht weiter (' + g.status + ')');
  const a = await via(W + '/api/admin/users', users.onRequestGet, env), aj = await a.json(); ok(a.status === 403 && /Access-Prüfung/.test(aj.reason) && word.test(aj.reason), label + ': kein Admin, Grund genannt («' + aj.reason + '»)');
  const p = await (await via(W + '/api/ping', ping.onRequest, env)).json(); ok(p.admin === false && p.access && p.access.ok === false && word.test(p.access.msg), label + ': /api/ping meldet «' + (p.access && p.access.msg) + '»');
}
/* 1 Zertifikate nicht ladbar, nichts gespeichert */
A.accessReset(); store.clear(); certsUp = false; await check('Zertifikate nicht ladbar', { CACHE }, /Zertifikat/);
/* 2 falsche Zielgruppe / falsches Team */
certsUp = true; A.accessReset(); await check('ACCESS_AUD falsch', { CACHE, ACCESS_AUD: 'andere-app' }, /ACCESS_AUD/);
A.accessReset(); await check('ACCESS_TEAM falsch', { CACHE, ACCESS_TEAM: 'falsch.cloudflareaccess.com' }, /ACCESS_TEAM/);
/* 3 Wetterabrufe ohne Identität bleiben begrenzt: Positivliste und Zählung je Adresse */
{ A.accessReset(); certsUp = false; const env = { CACHE, LIMIT_CALLS: '3' }; get._rlReset && get._rlReset(); let last; for (let i = 0; i < 5; i++) last = await via(W + '/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=x' + i), get.onRequest, env);
  ok(last.status === 429, 'ohne Identität: Kontingent je Adresse greift');
  const bad2 = await via(W + '/api/get?url=' + encodeURIComponent('https://my.meteoblue.com/packages/basic-1h?apikey=@server'), get.onRequest, env); ok(bad2.status === 403, 'ohne Identität: Positivliste gilt');
  const nc = await via(W + '/api/get?nc=1&url=' + encodeURIComponent('https://api.open-meteo.com/v1/elevation?latitude=47&longitude=7'), get.onRequest, { CACHE }); ok(nc.status === 200, 'ohne Identität: Abruf geht, nc=1 bleibt wirkungslos (kein Admin)') }
/* 4 zuletzt geladene Zertifikate gelten bei Abrufausfall weiter (Speicher, KV), nicht aber älter als 7 Tage */
{ A.accessReset(); store.clear(); certsUp = true; let a = await via(W + '/api/admin/users', users.onRequestGet, { CACHE }); ok(a.status === 200, 'Zertifikate geladen → Admin');
  certsUp = false; A.accessAge(2 * 3600000); a = await via(W + '/api/admin/users', users.onRequestGet, { CACHE }); ok(a.status === 200, 'Abruf fällt aus, Zertifikate im Speicher (2 h alt) gelten weiter');
  A.accessReset(); a = await via(W + '/api/admin/users', users.onRequestGet, { CACHE }); ok(a.status === 200, 'neue Instanz, Abruf fällt aus: Zertifikate aus dem KV gelten weiter');
  const k = JSON.parse(store.get('cfg:accesscerts')); k.t = Date.now() - 8 * 864e5; store.set('cfg:accesscerts', JSON.stringify(k)); A.accessReset();
  a = await via(W + '/api/admin/users', users.onRequestGet, { CACHE }); ok(a.status === 403, 'gespeicherte Zertifikate älter als 7 Tage: nicht mehr verwendet') }
/* 5 unbekannter Schlüssel (kid) löst höchstens alle 60 s einen Neuabruf aus */
{ A.accessReset(); certsUp = true; const env = { CACHE }; await via(W + '/api/ping', ping.onRequest, env); const before = certCalls;
  const bogus = bu(JSON.stringify({ alg: 'RS256', kid: 'fremd' })) + '.' + bu(JSON.stringify({ iss: TEAM, email: 'x@example.org', exp: Math.floor(Date.now() / 1000) + 600 })) + '.AAAA';
  for (let i = 0; i < 5; i++) await via(W + '/api/ping', ping.onRequest, env, { 'cf-access-jwt-assertion': bogus }); ok(certCalls - before <= 1, 'unbekannter Schlüssel: höchstens ein Neuabruf je Minute (' + (certCalls - before) + ')') }
/* 6 eigene Anmeldung (AUTH an): ohne Sitzung weiterhin 401 */
{ const r = await get.onRequest({ request: new Request('https://dev.balloonmanager.com/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7')), env: { CACHE }, waitUntil: () => {} }); ok(r.status === 401, 'eigene Anmeldung: ohne Sitzung 401') }
console.log(bad ? bad + ' von ' + n + ' Access-Ausfall-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Access-Ausfall-Tests bestanden'); process.exit(bad ? 1 : 0);
