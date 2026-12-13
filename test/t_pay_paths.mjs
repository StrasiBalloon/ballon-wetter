/* G-S-10 Capture (PayPal-Knöpfe) und IPN melden dieselbe Zahlung: nur eine Gutschrift, kein falscher Alarm «doppelter Willkommensrabatt».
   PayPal nachgestellt. Aufruf: node test/t_pay_paths.mjs */
const R = new URL('..', import.meta.url).pathname, A = await import(R + 'lib/auth.js'), ipn = await import(R + 'functions/api/pay/ipn.js'), cap = await import(R + 'functions/api/pay/capture.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const notes = []; const env = { CACHE, PAYPAL_EMAIL: 'kasse@example.org', PAYPAL_CLIENT_ID: 'x', PAYPAL_SECRET: 'y', RESEND_KEY: 't', MAIL_FROM: 'noreply@example.org' }, H = 'https://dev.balloonmanager.com';
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('ipnpb.paypal.com')) return new Response('VERIFIED'); if (u.endsWith('/v1/oauth2/token')) return new Response('{"access_token":"t"}');
  if (/\/capture$/.test(u)) return new Response(JSON.stringify({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAP77', status: 'COMPLETED', amount: { currency_code: 'CHF', value: '63.20' } }] } }] }));
  if (u.includes('resend')) { notes.push(JSON.parse(o.body).subject); return new Response('{}') } throw new Error('kein Netz: ' + u) };
store.set('u:k@example.org', JSON.stringify({ email: 'k@example.org', vorname: 'K', name: 'L', pv: 0, ver: true, plan: 'full', trial: true, until: Date.now() + 864e5, pays: [] }));
const ord = { tok: 'ORD1', email: 'k@example.org', plan: 'pro', per: 'y', cur: 'CHF', amt: 63.2, full: 79, intro: true, t: Date.now(), via: 'api' };
store.set('ord:ORD1', JSON.stringify(ord));
const ck = (await A.makeCookie(env, { email: 'k@example.org', pv: 0 })).split(';')[0];
const r = await cap.onRequestPost({ request: new Request(H + '/api/pay/capture', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ orderID: 'ORD1' }) }), env });
ok(r.status === 200, 'Capture schaltet frei');
/* IPN derselben Zahlung (txn = Capture-ID), während die Bestellung noch da ist */
store.set('ord:ORD1', JSON.stringify(ord));
await ipn.onRequestPost({ request: new Request(H + '/api/pay/ipn', { method: 'POST', body: new URLSearchParams({ txn_id: 'CAP77', custom: 'ORD1', payment_status: 'Completed', receiver_email: 'kasse@example.org', mc_currency: 'CHF', mc_gross: '63.20' }).toString() }), env });
const u = JSON.parse(store.get('u:k@example.org')); 
ok(u.pays.filter(p => +p.amt > 0).length === 1 && Math.round((u.until - Date.now()) / 864e5) === 365, 'IPN derselben Zahlung: keine zweite Gutschrift');
ok(!notes.some(s => /doppelte/i.test(s)) && !/rabatt/i.test((JSON.parse(store.get('ord:ORD1') || '{}').note) || ''), 'kein falscher Alarm «doppelter Willkommensrabatt»');
/* Härtung: Beleg auch unter der Capture-ID, vor der Gutschrift; IPN mit dieser txn_id bricht sofort ab, auch wenn custom zu einer Bestellung passen würde */
ok(!!store.get('pay:CAP77'), 'Capture legt den Beleg auch unter der Capture-ID ab');
{ store.set('ord:ab12', JSON.stringify(Object.assign({}, ord, { tok: 'ab12', via: 'link' }))); await ipn.onRequestPost({ request: new Request(H + '/api/pay/ipn', { method: 'POST', body: new URLSearchParams({ txn_id: 'CAP77', custom: 'ab12', payment_status: 'Completed', receiver_email: 'kasse@example.org', mc_currency: 'CHF', mc_gross: '63.20' }).toString() }), env });
  const v = JSON.parse(store.get('u:k@example.org')); ok(v.pays.filter(p => +p.amt > 0).length === 1 && !JSON.parse(store.get('ord:ab12')).note, 'IPN mit schon verbuchter Capture-ID: keine Gutschrift, kein Vermerk') }
console.log(bad ? bad + ' von ' + n + ' Zahlungsweg-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Zahlungsweg-Tests bestanden'); process.exit(bad ? 1 : 0);
