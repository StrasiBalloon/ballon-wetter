/* S-01 Admin-Schutz unabhängig vom Türsteher und vom Kopf cf-access-authenticated-user-email.
   - Jede /api/admin/*-Funktion prüft selbst (Sitzung oder geprüfter Access-Nachweis), auch auf Adressen ohne eigene Anmeldung (pages.dev, Vorschau, www).
   - Der Kopf cf-access-authenticated-user-email zählt nie ungeprüft; ohne Nutzer ist niemand Admin (ping, get).
   - Access-Modus (www, AUTH aus): der Betreiber mit geprüftem Nachweis kommt weiter in die Verwaltung (nicht ausgesperrt).
   - Fehlen Zertifikate (kein Netz) oder passt die Zielgruppe (ACCESS_AUD) nicht: kein Admin.
   Aufruf: node test/t_admin_guard.mjs (ohne Netz: die Access-Zertifikate werden nachgestellt) */
const R = new URL('..', import.meta.url).pathname;
const mw = await import(R + 'functions/_middleware.js'), A = await import(R + 'lib/auth.js'), reg = await import(R + 'functions/api/auth/register.js');
const H = {
  users: await import(R + 'functions/api/admin/users.js'), team: await import(R + 'functions/api/admin/team.js'),
  pay: await import(R + 'functions/api/admin/pay.js'), log: await import(R + 'functions/api/admin/log.js')
};
const frei = await import(R + 'functions/api/frei.js'), ping = await import(R + 'functions/api/ping.js'), use = await import(R + 'functions/api/use.js'), get = await import(R + 'functions/api/get.js');
const store = new Map(), CACHE = {
  get: async (k, o) => { const v = store.get(k); if (v == null) return null; const s = typeof v === 'object' ? v.v : v; return o && o.type === 'json' ? JSON.parse(s) : s },
  getWithMetadata: async k => { const v = store.get(k); return { value: v == null ? null : (typeof v === 'object' ? v.v : v), metadata: v && v.m || null } },
  put: async (k, v, o) => { store.set(k, o && o.metadata ? { v, m: o.metadata } : v) }, delete: async k => { store.delete(k) },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name, metadata: (store.get(name) || {}).m })), list_complete: true })
};
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const rq = (url, o = {}) => new Request(url, { method: o.body ? 'POST' : (o.method || 'GET'), headers: Object.assign({ 'content-type': 'application/json' }, o.h || {}), body: o.body ? JSON.stringify(o.body) : undefined });
/* Netz hart sperren: nur die nachgestellten Access-Zertifikate antworten */
const TEAM = 'https://square-surf-3457.cloudflareaccess.com';
const { subtle } = globalThis.crypto, kp = await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pubJwk = Object.assign(await subtle.exportKey('jwk', kp.publicKey), { kid: 'k1' }), bu = b => Buffer.from(b).toString('base64url');
const jwt = async pl => { const a = bu(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + bu(JSON.stringify(pl)); return a + '.' + bu(await subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(a))) };
let certsUp = true, netCalls = [];
globalThis.fetch = async (u) => { u = String(u); if (u === TEAM + '/cdn-cgi/access/certs') { if (!certsUp) throw new Error('offline'); return new Response(JSON.stringify({ keys: [pubJwk] })) } if (!/open-meteo\.com/.test(u)) netCalls.push(u); return new Response('{"ok":1}', { headers: { 'content-type': 'application/json' } }) };
const exp = () => Math.floor(Date.now() / 1000) + 600;
const tokAdmin = await jwt({ iss: TEAM, email: 'david@strasmann.eu', exp: exp(), aud: ['aud-www'] });
const tokOther = await jwt({ iss: TEAM, email: 'gast@example.org', exp: exp(), aud: ['aud-www'] });

const env = { CACHE };
/* Opfer-Konto auf dev anlegen */
await reg.onRequestPost({ request: rq('https://dev.balloonmanager.com/api/auth/register', { body: { ort: 'Dorf', land: 'CH', vorname: 'Opfer', name: 'X', email: 'opfer@example.org', passwort: 'geheim-1234', agb: true, mails: true } }), env });
const pv0 = () => JSON.parse(store.get('u:opfer@example.org')).pv || 0;
/* Aufruf über den Türsteher wie in Cloudflare (ctx.data wird durchgereicht) */
const via = async (url, fn, o = {}, e = env) => { const request = rq(url, o), ctx = { request, env: e, data: {} }; let hit = false; ctx.next = async q => { hit = true; return fn({ request: q || request, env: e, data: ctx.data }) }; const r = await mw.onRequest(ctx); return { r, hit } };

/* 1 Ohne Anmeldung: Admin-Funktionen auf allen Adressen ohne eigene Anmeldung gesperrt */
for (const host of ['https://ballon-wetter.pages.dev', 'https://28a97a7b.ballon-wetter.pages.dev', 'https://www.balloonmanager.com']) {
  const { r } = await via(host + '/api/admin/users', H.users.onRequestPost, { body: { email: 'opfer@example.org', passwort: 'uebernommen-1' } });
  ok(r.status === 403 && pv0() === 0, host + ': POST /api/admin/users ohne Sitzung/Nachweis → 403, Passwort unverändert');
  const s = await via(host + '/api/admin/users', H.users.onRequestPost, { body: { email: 'opfer@example.org', passwort: 'uebernommen-2' }, h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } });
  ok(s.r.status === 403 && pv0() === 0, host + ': gefälschter E-Mail-Kopf → 403');
}
/* 2 Jede Admin-Funktion prüft selbst – auch wenn der Türsteher übergangen wird (direkter Aufruf, gefälschter Kopf) */
for (const [nm, m] of Object.entries(H)) for (const meth of ['onRequestGet', 'onRequestPost']) {
  if (!m[meth]) continue;
  for (const host of ['https://ballon-wetter.pages.dev', 'https://dev.balloonmanager.com']) {
    const r = await m[meth]({ request: rq(host + '/api/admin/' + nm, Object.assign({ h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }, meth === 'onRequestPost' ? { body: { email: 'opfer@example.org', passwort: 'uebernommen-3', list: 'x@example.org', twint: '0790000000' } } : {})), env });
    ok(r.status === 403, 'admin/' + nm + ' ' + meth.slice(9) + ' direkt auf ' + new URL(host).hostname + ' mit gefälschtem Kopf → 403');
  }
}
ok(pv0() === 0 && !store.has('cfg:pay') && !store.has('cfg:team'), 'nichts wurde geschrieben');
/* 3 frei/ping/get/use vertrauen dem Kopf nicht */
{ const { r } = await via('https://ballon-wetter.pages.dev/api/frei', frei.onRequest, { body: { add: 'gratis@example.org' }, h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } });
  ok(r.status === 403 && !store.has('cfg:frei'), '/api/frei mit gefälschtem Kopf → 403');
  const d = await frei.onRequest({ request: rq('https://ballon-wetter.pages.dev/api/frei', { body: { add: 'gratis@example.org' }, h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }), env });
  ok(d.status === 403 && !store.has('cfg:frei'), '/api/frei direkt mit gefälschtem Kopf → 403') }
{ const j = await (await ping.onRequest({ request: rq('https://ballon-wetter.pages.dev/api/ping'), env })).json(); ok(j.admin === false && !j.user, '/api/ping ohne Nutzer → admin:false') }
{ const j = await (await ping.onRequest({ request: rq('https://ballon-wetter.pages.dev/api/ping', { h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }), env })).json(); ok(j.admin === false && !j.user, '/api/ping mit gefälschtem Kopf → admin:false') }
{ const r = await use.onRequest({ request: rq('https://ballon-wetter.pages.dev/api/use', { h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }), env }); ok(r.status === 403, '/api/use Auswertung mit gefälschtem Kopf → 403') }
{ const r = await get.onRequest({ request: rq('https://ballon-wetter.pages.dev/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=temperature_2m')), env, waitUntil: () => {} });
  /* Access-Modus ohne Identität (G-S-01): Abruf geht weiter, aber nie als Admin (nc=1 wird gespeichert, also kein Admin) */
  ok(r.status === 200, '/api/get ohne Nutzer im Access-Modus: Abruf geht weiter (Access schützt die Adresse; Zählung je Adresse)');
  const d = await get.onRequest({ request: rq('https://dev.balloonmanager.com/api/get?url=' + encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7')), env, waitUntil: () => {} }); ok(d.status === 401, '/api/get ohne Sitzung mit eigener Anmeldung → 401') }

/* 4 Access-Modus (www): Betreiber mit geprüftem Nachweis kommt in die Verwaltung, andere nicht */
const W = 'https://www.balloonmanager.com';
{ const { r } = await via(W + '/api/admin/users', H.users.onRequestGet, { h: { 'cf-access-jwt-assertion': tokAdmin } }); ok(r.status === 200 && Array.isArray((await r.json()).users), 'www: Betreiber mit Access-Nachweis → Verwaltung 200') }
{ const { r } = await via(W + '/api/admin/users', H.users.onRequestGet, { h: { cookie: 'CF_Authorization=' + tokAdmin } }); ok(r.status === 200, 'www: Nachweis im Cookie CF_Authorization reicht auch') }
{ const r = await H.users.onRequestGet({ request: rq(W + '/api/admin/users', { h: { 'cf-access-jwt-assertion': tokAdmin } }), env }); ok(r.status === 200, 'www: Funktion prüft den Nachweis auch ohne Türsteher') }
{ const { r } = await via(W + '/api/admin/users', H.users.onRequestGet, { h: { 'cf-access-jwt-assertion': tokOther, 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }); ok(r.status === 403, 'www: anderer Access-Nutzer mit gefälschtem Kopf → 403') }
{ const { r } = await via(W + '/api/ping', ping.onRequest, { h: { 'cf-access-jwt-assertion': tokAdmin } }); const j = await r.json(); ok(j.admin === true && j.user === 'david@strasmann.eu', 'www: /api/ping mit Nachweis des Betreibers → admin') }
{ const { r } = await via(W + '/api/ping', ping.onRequest, { h: { 'cf-access-jwt-assertion': tokOther } }); const j = await r.json(); ok(j.admin === false && j.user === 'gast@example.org', 'www: /api/ping anderer Nutzer → kein admin') }
{ const { r } = await via(W + '/api/frei', frei.onRequest, { h: { 'cf-access-jwt-assertion': tokAdmin }, body: { add: 'spender@example.org' } }); ok(r.status === 200 && (await r.json()).list.includes('spender@example.org'), 'www: /api/frei für den Betreiber mit Nachweis') }
{ const { r, hit } = await via(W + '/api/ping', async ({ request }) => new Response(String(request.headers.get('cf-access-authenticated-user-email'))), { h: { 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }); ok(hit && await r.text() === 'null', 'www ohne Nachweis: gefälschter Kopf wird im Türsteher entfernt') }
/* 5 Zielgruppe (ACCESS_AUD): gesetzt → muss passen */
{ const e = { CACHE, ACCESS_AUD: 'aud-www' }; const r = await H.users.onRequestGet({ request: rq(W + '/api/admin/users', { h: { 'cf-access-jwt-assertion': tokAdmin } }), env: e }); ok(r.status === 200, 'ACCESS_AUD passt → Admin') }
{ const e = { CACHE, ACCESS_AUD: 'aud-andere-app' }; const r = await H.users.onRequestGet({ request: rq(W + '/api/admin/users', { h: { 'cf-access-jwt-assertion': tokAdmin } }), env: e }); ok(r.status === 403, 'ACCESS_AUD passt nicht (Nachweis einer anderen Access-Anwendung) → 403') }
/* 6 Zertifikate nicht abrufbar (kein Netz) → kein Admin */
{ A.accessReset(); store.delete('cfg:accesscerts'); certsUp = false; const r = await H.users.onRequestGet({ request: rq(W + '/api/admin/users', { h: { 'cf-access-jwt-assertion': tokAdmin } }), env }); ok(r.status === 403, 'Access-Zertifikate nicht abrufbar → kein Admin (sicher gescheitert)'); certsUp = true }
/* 7 Eigene Anmeldung (dev): Admin-Sitzung → 200, Nutzer-Sitzung → 403 – auch direkt ohne Türsteher */
{ store.set('u:david@strasmann.eu', JSON.stringify({ email: 'david@strasmann.eu', vorname: 'D', name: 'S', pv: 0 }));
  const ca = (await A.makeCookie(env, { email: 'david@strasmann.eu', pv: 0 })).split(';')[0], cu = (await A.makeCookie(env, { email: 'opfer@example.org', pv: 0 })).split(';')[0];
  const D = 'https://dev.balloonmanager.com';
  ok((await H.team.onRequestGet({ request: rq(D + '/api/admin/team', { h: { cookie: ca } }), env })).status === 200, 'dev: Admin-Sitzung → admin/team 200 (direkt)');
  ok((await H.team.onRequestGet({ request: rq(D + '/api/admin/team', { h: { cookie: cu } }), env })).status === 403, 'dev: Nutzer-Sitzung → admin/team 403 (direkt)');
  ok((await H.log.onRequestGet({ request: rq(D + '/api/admin/log', { h: { cookie: cu, 'cf-access-authenticated-user-email': 'david@strasmann.eu' } }), env })).status === 403, 'dev: Nutzer-Sitzung + gefälschter Kopf → admin/log 403');
  const { r } = await via(D + '/api/admin/pay', H.pay.onRequestGet, { h: { cookie: ca } }); ok(r.status === 200, 'dev: Admin über den Türsteher → admin/pay 200') }
/* 8 S-07 Livegang: Admin-Konto auf www mit AUTH=on anlegen, solange Access noch davor steht (docs/livegang.md) */
{ const e = { CACHE, AUTH: 'on' }, body = { ort: 'Dorf', land: 'CH', vorname: 'D', name: 'S', email: 'david@strasmann.eu', passwort: 'admin-test-pw', agb: true, mails: true };
  store.delete('u:david@strasmann.eu');
  const r0 = await via(W + '/api/auth/register', reg.onRequestPost, { body }, e); ok(r0.r.status === 403 && !store.has('u:david@strasmann.eu'), 'www, AUTH=on, ohne Access-Nachweis: Admin-Konto nicht anlegbar');
  const r1 = await via(W + '/api/auth/register', reg.onRequestPost, { body, h: { 'cf-access-jwt-assertion': tokOther } }, e); ok(r1.r.status === 403, 'www: Nachweis einer anderen Person reicht nicht');
  const r2 = await via(W + '/api/auth/register', reg.onRequestPost, { body, h: { 'cf-access-jwt-assertion': tokAdmin } }, e); ok(r2.r.status === 200 && !!store.get('u:david@strasmann.eu'), 'www, AUTH=on, mit geprüftem Access-Nachweis des Betreibers: Admin-Konto angelegt') }
ok(!netCalls.length, 'kein echter Netzabruf (' + netCalls.length + ')');
console.log(bad ? bad + ' von ' + n + ' Admin-Schutz-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Admin-Schutz-Tests bestanden'); process.exit(bad ? 1 : 0);
