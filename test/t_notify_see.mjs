/* G-S-07 «… ist live» (Push oder Mail) nur an Konten, die die Fahrt nach seeOf() sehen dürfen: Testkonto mit Favorit bekommt nichts,
   zahlender Fan und Team bekommen die Meldung; Abos bleiben gespeichert. Ohne Netz (Versand nachgestellt). Aufruf: node test/t_notify_see.mjs */
const R = new URL('..', import.meta.url).pathname, A = await import(R + 'lib/auth.js'), T = await import(R + 'lib/track.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), kv = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) } };
const env = { CACHE: kv, RESEND_KEY: 't', MAIL_FROM: 'noreply@example.org' }, yr = Date.now() + 300 * 864e5, P = 'pilot@example.org';
const U = { fan: { plan: 'full', until: yr, pays: [{ amt: 1 }], follow: [P] }, testfan: { plan: 'full', until: Date.now() + 9 * 864e5, trial: true, follow: [P], pushMail: true }, team: { team: true, follow: [P] } };
for (const [k, x] of Object.entries(U)) { const e = k + '@example.org'; store.set('u:' + e, JSON.stringify(Object.assign({ email: e, pv: 0 }, x))); store.set('push:' + e, JSON.stringify([{ endpoint: 'https://push.example.org/' + k }])) }
store.set('fol:' + P, JSON.stringify(Object.keys(U).map(k => k + '@example.org')));
const pushed = [], mailed = [];
const deps = { trackOf: A.trackOf, seeOf: A.seeOf, pushUser: async (e, k, em) => { pushed.push(em); return em.startsWith('testfan') ? 0 : 1 }, mailReady: () => true, sendMail: async (e, to) => { mailed.push(to); return true }, origin: 'https://dev.balloonmanager.com/api/track/ingest' };
await T.notifyLive(env, kv, { id: 'r1', owner: P, pilot: 'Pilot P.', title: 'Morgenfahrt', type: 'hot' }, deps);
ok(pushed.includes('fan@example.org') && pushed.includes('team@example.org'), 'zahlender Fan und Team bekommen «ist live»');
ok(!pushed.includes('testfan@example.org') && !mailed.includes('testfan@example.org'), 'Testkonto mit Favorit: weder Push noch Mail');
ok(!!store.get('push:testfan@example.org'), 'Abo des Testkontos bleibt gespeichert');
pushed.length = 0; await T.notifyLive(env, kv, { id: 'r2', owner: P, title: 'x', type: 'hot' }, Object.assign({}, deps, { seeOf: undefined })); ok(!pushed.length, 'ohne Sichtbarkeitsprüfung keine Meldung (sicher bei Fehler)');
console.log(bad ? bad + ' von ' + n + ' Benachrichtigungs-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Benachrichtigungs-Tests bestanden'); process.exit(bad ? 1 : 0);
