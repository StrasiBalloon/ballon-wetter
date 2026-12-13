/* S-03 Wer sieht wessen Live-Fahrt und Planung (Entscheid David, 12.12.2026):
   eigene immer; Team (u.team) und Admin alle; «Meine Piloten» (eigene Favoritenliste) nur ausserhalb der Testphase;
   Testkonten und zahlende Konten ohne Beziehung sehen keine fremden Fahrten (Liste, Live-Zähler, Position, Spur, Planung ?plan=1).
   Geteilter Link: genau diese eine Fahrt, ohne Einstellungen, ohne gespeicherte Planung, ohne andere Fahrten.
   Aufruf: node test/t_visibility.mjs */
const R = new URL('..', import.meta.url).pathname;
const A = await import(R + 'lib/auth.js'), T = await import(R + 'functions/api/track/index.js'), V = await import(R + 'functions/api/track/view.js'), P = await import(R + 'functions/api/track/push.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const env = { CACHE }, H = 'https://dev.balloonmanager.com', yr = Date.now() + 300 * 864e5;
globalThis.fetch = async u => { throw new Error('kein Netz im Test: ' + u) };
const U = {
  pilot: { plan: 'full', until: yr, pays: [{ id: 'P1', amt: 169 }] },
  test: { plan: 'full', until: Date.now() + 20 * 864e5, trial: true },
  fremd: { plan: 'full', until: yr, pays: [{ id: 'P2', amt: 169 }] },
  fan: { plan: 'full', until: yr, pays: [{ id: 'P3', amt: 169 }], follow: ['pilot@example.org'] },
  testfan: { plan: 'full', until: Date.now() + 20 * 864e5, trial: true, follow: ['pilot@example.org'] },
  team: { plan: 'std', team: true }
};
const ck = {};
for (const [k, x] of Object.entries(U)) { const email = k + '@example.org'; store.set('u:' + email, JSON.stringify(Object.assign({ email, vorname: k, name: 'X', pv: 0 }, x))); ck[k] = (await A.makeCookie(env, { email, pv: 0 })).split(';')[0] }
store.set('u:david@strasmann.eu', JSON.stringify({ email: 'david@strasmann.eu', vorname: 'D', name: 'S', pv: 0 })); ck.admin = (await A.makeCookie(env, { email: 'david@strasmann.eu', pv: 0 })).split(';')[0];
const get = (who, q) => T.onRequestGet({ request: new Request(H + '/api/track' + (q || ''), { headers: { cookie: ck[who] } }), env });
const post = (who, b) => T.onRequestPost({ request: new Request(H + '/api/track', { method: 'POST', headers: { cookie: ck[who], 'content-type': 'application/json' }, body: JSON.stringify(b) }), env });
/* Pilot legt eine Fahrt an, sie sendet (letzte Position), mit zugeordneter gespeicherter Planung samt Einstellungen */
const id = (await (await post('pilot', { action: 'create', title: 'Morgenfahrt', plan: [{ lat: 47, lon: 7.6, t: Date.now() }, { lat: 47.1, lon: 7.7, t: Date.now() + 36e5 }] })).json()).id;
store.set('trip:pilot@example.org:abc1', JSON.stringify({ id: 'abc1', title: 'Plan', set: { ballon: 'M-130', geheim: 'privat' }, path: [] }));
{ const r = JSON.parse(store.get('trk:' + id)); r.status = 'live'; r.last = { t: Date.now(), la: 47.0123, lo: 7.6543, a: 900 }; r.trip = 'abc1'; store.set('trk:' + id, JSON.stringify(r)) }
const sees = async who => { const L = (await (await get(who)).json()).rides || [], c = await (await get(who, '?live=1')).json(), one = await get(who, '?ride=' + id), pl = await get(who, '?ride=' + id + '&plan=1'), pj = pl.status === 200 ? await pl.json() : null;
  return { list: L.some(r => r.id === id), live: (c.live || 0) > 0, one: one.status === 200, plan: !!(pj && pj.trip) } };
const none = x => !x.list && !x.live && !x.one && !x.plan, all = x => x.list && x.live && x.one && x.plan;
ok(all(await sees('pilot')), 'Pilot sieht die eigene Fahrt samt Planung');
ok(none(await sees('test')), 'Testkonto (Testphase) sieht keine fremde Fahrt: nicht in der Liste, nicht im Live-Zähler, keine Position, keine Planung');
ok(none(await sees('fremd')), 'zahlendes Konto ohne Beziehung sieht nichts');
ok(all(await sees('fan')), 'zahlendes Konto mit dem Piloten in «Meine Piloten» sieht Fahrt und Planung');
ok(none(await sees('testfan')), 'Testkonto mit dem Piloten in «Meine Piloten» sieht trotzdem nichts');
ok(all(await sees('team')), 'Team sieht alle Fahrten');
ok(all(await sees('admin')), 'Admin sieht alle Fahrten');
/* «Meine Piloten»: live/Fahrt nur, wo sichtbar */
{ const j = await (await P.onRequestGet({ request: new Request(H + '/api/track/push', { headers: { cookie: ck.testfan } }), env })).json(); const f = (j.favs || [])[0]; ok(!f || (!f.ride && !f.live), 'Testkonto: «Meine Piloten» verrät keine laufende Fahrt') }
{ const j = await (await P.onRequestGet({ request: new Request(H + '/api/track/push', { headers: { cookie: ck.fan } }), env })).json(); const f = (j.favs || [])[0]; ok(f && f.live && f.ride === id, 'zahlender Fan: «Meine Piloten» zeigt die laufende Fahrt') }
/* geteilter Link */
const key = (await (await post('pilot', { action: 'view', id })).json()).key;
{ const r = await V.onRequestGet({ request: new Request(H + '/api/track/view', { headers: { 'x-bm-view': key } }), env }), j = await r.json(), s = JSON.stringify(j);
  ok(r.status === 200 && j.ride.id === id && !('trip' in j.ride) && !/geheim|M-130|"set"/.test(s) && !/@example\.org/.test(s), 'geteilter Link: genau diese Fahrt, ohne gespeicherte Planung/Einstellungen und ohne Adressen');
  const r2 = await V.onRequestGet({ request: new Request(H + '/api/track/view', { headers: { 'x-bm-view': id + '.falsch' } }), env }); ok(r2.status === 404, 'falscher Schlüssel → nichts') }
console.log(bad ? bad + ' von ' + n + ' Sichtbarkeits-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Sichtbarkeits-Tests bestanden'); process.exit(bad ? 1 : 0);
