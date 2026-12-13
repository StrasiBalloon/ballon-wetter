/* S-06 Willkommensrabatt nur einmal: zwei offene Rabatt-Bestellungen, beide bezahlt → nur die erste wird freigeschaltet,
   die zweite bleibt offen mit Vermerk für den Admin. API-Zahlung (capture): Prüfung vor dem Abbuchen. Ohne Netz (PayPal nachgestellt).
   Aufruf: node test/t_intro_once.mjs */
const R = new URL('..', import.meta.url).pathname;
const reg = await import(R + 'functions/api/auth/register.js'), link = await import(R + 'functions/api/pay/link.js'), ipn = await import(R + 'functions/api/pay/ipn.js'), cap = await import(R + 'functions/api/pay/capture.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const env = { CACHE, PAYPAL_EMAIL: 'kasse@example.org', PAYPAL_CLIENT_ID: 'x', PAYPAL_SECRET: 'y' }, H = 'https://dev.balloonmanager.com';
const rq = (p, o = {}) => new Request(H + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}), body: JSON.stringify(o.body || {}) });
let ppCaptured = 0; globalThis.fetch = async (u) => { u = String(u); if (u.includes('ipnpb.paypal.com')) return new Response('VERIFIED'); if (u.endsWith('/v1/oauth2/token')) return new Response('{"access_token":"t"}'); if (/\/capture$/.test(u)) { ppCaptured++; return new Response(JSON.stringify({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'C1', status: 'COMPLETED', amount: { currency_code: 'CHF', value: '63.20' } }] } }] })) } throw new Error('kein Netz im Test: ' + u) };
const c = (await reg.onRequestPost({ request: rq('/api/auth/register', { body: { ort: 'Dorf', land: 'CH', vorname: 'K', name: 'Kunde', email: 'kunde@example.org', passwort: 'geheim-1234', agb: true, mails: true } }), env })).headers.get('set-cookie').split(';')[0];
const o1 = await (await link.onRequestPost({ request: rq('/api/pay/link', { cookie: c, body: { plan: 'pro', per: 'y', verzicht: true, cur: 'CHF' } }), env })).json();
const o2 = await (await link.onRequestPost({ request: rq('/api/pay/link', { cookie: c, body: { plan: 'pro', per: 'y', verzicht: true, cur: 'CHF' } }), env })).json();
ok(o1.intro && o2.intro, 'zwei offene Jahresbestellungen mit Rabatt (' + o1.amt + ' CHF)');
const ib = (tok, txn, amt) => new URLSearchParams({ txn_id: txn, custom: tok, payment_status: 'Completed', receiver_email: 'kasse@example.org', mc_currency: 'CHF', mc_gross: String(amt) }).toString();
const ip = b => ipn.onRequestPost({ request: new Request(H + '/api/pay/ipn', { method: 'POST', body: b }), env });
await ip(ib(o1.tok, 'TXN1', o1.amt)); await ip(ib(o2.tok, 'TXN2', o2.amt));
const u = JSON.parse(store.get('u:kunde@example.org')), ord2 = JSON.parse(store.get('ord:' + o2.tok) || 'null');
ok(u.pays.filter(p => +p.amt > 0).length === 1 && Math.round((u.until - Date.now()) / 864e5) === 365, 'nur die erste Rabatt-Zahlung schaltet frei (365 Tage)');
ok(ord2 && /rabatt/i.test(ord2.note || ''), 'zweite Rabatt-Zahlung: Bestellung bleibt offen mit Vermerk für den Admin');
/* API-Weg: Rabatt-Bestellung nach einer Zahlung → vor dem Abbuchen abgelehnt */
store.set('ord:APIX', JSON.stringify({ tok: 'APIX', email: 'kunde@example.org', plan: 'pro', per: 'y', cur: 'CHF', amt: 63.2, full: 79, intro: true, t: Date.now(), via: 'api' }));
const r = await cap.onRequestPost({ request: rq('/api/pay/capture', { cookie: c, body: { orderID: 'APIX' } }), env });
ok(r.status === 409 && ppCaptured === 0, 'Capture einer Rabatt-Bestellung nach erster Zahlung: abgelehnt, bevor PayPal abbucht');
const o3 = await (await link.onRequestPost({ request: rq('/api/pay/link', { cookie: c, body: { plan: 'pro', per: 'y', verzicht: true, cur: 'CHF' } }), env })).json();
ok(!o3.intro && o3.amt === 79, 'neue Bestellung nach Zahlung: voller Preis');
console.log(bad ? bad + ' von ' + n + ' Rabatt-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Rabatt-Tests bestanden'); process.exit(bad ? 1 : 0);
