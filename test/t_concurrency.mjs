/* S-04/S-05 Gleichzeitiges Schreiben verliert nichts.
   KV ist nachgestellt mit Verzögerung je Zugriff, damit sich Lesen und Schreiben zweier Anfragen überschneiden.
   - Konto (u:<email>): PayPal-Gutschrift (IPN) und Profil-Speichern gleichzeitig → Gutschrift und Profiländerung bleiben.
   - Zwei Favoriten von zwei Geräten gleichzeitig → beide bleiben.
   - Einstellungen (/api/prefs): zwei Geräte senden gleichzeitig verschiedene Felder → beide bleiben.
   - Rückwärtsverträglich: Konten und Einstellungen im alten Format werden gelesen und weitergeschrieben.
   Aufruf: node test/t_concurrency.mjs */
const R = new URL('..', import.meta.url).pathname;
const reg = await import(R + 'functions/api/auth/register.js'), link = await import(R + 'functions/api/pay/link.js'), ipn = await import(R + 'functions/api/pay/ipn.js'), prof = await import(R + 'functions/api/auth/profile.js');
const prefs = await import(R + 'functions/api/prefs.js'), A = await import(R + 'lib/auth.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
function mkKV(delay) { const store = new Map(), w = () => new Promise(r => setTimeout(r, delay)); return { store,
  get: async (k, o) => { await w(); const v = store.get(k); if (v == null) return null; return o && o.type === 'json' ? JSON.parse(v) : v },
  put: async (k, v) => { await w(); store.set(k, v) }, delete: async k => { await w(); store.delete(k) },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) } }
const H = 'https://dev.balloonmanager.com', rq = (p, o = {}) => new Request(H + p, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}), body: o.body ? JSON.stringify(o.body) : undefined });
const ck = r => (r.headers.get('set-cookie') || '').split(';')[0];
globalThis.fetch = async u => String(u).includes('ipnpb.paypal.com') ? new Response('VERIFIED') : new Response('{}');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* 1 IPN + Profil gleichzeitig, verschiedene Versätze */
let lost = 0, plost = 0; const runs = [0, 3, 6, 9, 12, 18, 25];
for (const off of runs) {
  const CACHE = mkKV(4), env = { CACHE, PAYPAL_EMAIL: 'kasse@example.org' };
  const c = ck(await reg.onRequestPost({ request: rq('/api/auth/register', { body: { ort: 'Dorf', land: 'CH', vorname: 'K', name: 'Kunde', email: 'k2@example.org', passwort: 'geheim-1234', agb: true, mails: true } }), env }));
  const o = await (await link.onRequestPost({ request: rq('/api/pay/link', { cookie: c, body: { plan: 'full', per: 'y', verzicht: true, cur: 'CHF' } }), env })).json();
  const b = new URLSearchParams({ txn_id: 'TXN' + off, custom: o.tok, payment_status: 'Completed', receiver_email: 'kasse@example.org', mc_currency: 'CHF', mc_gross: String(o.amt) }).toString();
  await Promise.all([ipn.onRequestPost({ request: new Request(H + '/api/pay/ipn', { method: 'POST', body: b }), env }),
    sleep(off).then(() => prof.onRequestPost({ request: rq('/api/auth/profile', { cookie: c, body: { vorname: 'K', name: 'Kunde', tel: '079 1' } }), env }))]);
  const u = JSON.parse(CACHE.store.get('u:k2@example.org'));
  if (!(u.pays || []).some(p => p.id === 'TXN' + off) || u.plan !== 'full' || u.trial) lost++;
  if (u.tel !== '079 1') plost++;
}
ok(!lost, 'PayPal-Gutschrift und gleichzeitiges Profil-Speichern: Gutschrift bleibt (' + (runs.length - lost) + '/' + runs.length + ')');
ok(!plost, '… und die Profiländerung bleibt auch (' + (runs.length - plost) + '/' + runs.length + ')');

/* 2 Zwei Schreiber ändern verschiedene Teile desselben Kontos (u.follow, u.fpush, u.tel) */
{ const CACHE = mkKV(3), env = { CACHE };
  CACHE.store.set('u:f@example.org', JSON.stringify({ email: 'f@example.org', vorname: 'F', name: 'G', pv: 0, follow: ['a@example.org'], fpush: {} }));
  const w = async fn => { const u = await A.getUser(env, 'f@example.org'); await sleep(5); fn(u); await A.putUser(env, u) };
  await Promise.all([w(u => u.follow.push('b@example.org')), w(u => u.follow.push('c@example.org')), w(u => { u.follow = u.follow.filter(e => e !== 'a@example.org') }), w(u => { u.fpush.b = false }), w(u => { u.tel = '1' })]);
  const u = JSON.parse(CACHE.store.get('u:f@example.org'));
  ok(JSON.stringify([...u.follow].sort()) === '["b@example.org","c@example.org"]' && u.fpush.b === false && u.tel === '1', 'fünf gleichzeitige Schreiber am selben Konto: alle Änderungen bleiben (' + JSON.stringify(u.follow) + ')') }
/* 3 Konto im alten Format (ohne Schreibmarke) wird normal gelesen und geschrieben; gelöschtes Konto wird nicht wiederbelebt */
{ const CACHE = mkKV(0), env = { CACHE }; CACHE.store.set('u:alt@example.org', JSON.stringify({ email: 'alt@example.org', vorname: 'A', name: 'B', pv: 0, plan: 'pro', until: 5 }));
  const u = await A.getUser(env, 'alt@example.org'); u.tel = '2'; await A.putUser(env, u); const v = JSON.parse(CACHE.store.get('u:alt@example.org'));
  ok(v.tel === '2' && v.plan === 'pro' && v.until === 5, 'Konto im alten Format: gelesen, geändert, weitere Felder unverändert');
  const u2 = await A.getUser(env, 'alt@example.org'); CACHE.store.delete('u:alt@example.org'); u2.tel = '3'; await A.putUser(env, u2);
  ok(!CACHE.store.has('u:alt@example.org'), 'inzwischen gelöschtes Konto wird durch ein spätes Speichern nicht wiederbelebt');
  await A.putUser(env, { email: 'neu@example.org', vorname: 'N', name: 'N', pv: 0 }); ok(!!CACHE.store.get('u:neu@example.org'), 'neues Konto (Registrierung) wird angelegt') }

/* 4 /api/prefs: zwei Geräte gleichzeitig */
{ let lostP = 0; const tries = [0, 2, 5, 9, 14];
  for (const off of tries) {
    const CACHE = mkKV(5), env = { CACHE };
    const c = ck(await reg.onRequestPost({ request: rq('/api/auth/register', { body: { ort: 'Dorf', land: 'CH', vorname: 'A', name: 'B', email: 'zwei@example.org', passwort: 'geheim-1234', agb: true, mails: true } }), env }));
    const t = Date.now();
    const [a, b] = await Promise.all([prefs.onRequestPost({ request: rq('/api/prefs', { cookie: c, body: { since: 0, ch: { 'set.hot': { v: { ballon: 'M-130' }, t } } } }), env }),
      sleep(off).then(() => prefs.onRequestPost({ request: rq('/api/prefs', { cookie: c, body: { since: 0, ch: { 'set.th': { v: { wind: 15 }, t } } } }), env }))]);
    const ja = await a.json(), jb = await b.json(), P = JSON.parse(CACHE.store.get('pref:zwei@example.org'));
    /* jedes Gerät bekommt entweder «übernommen» (und das Feld ist gespeichert) oder eine Bitte um neuen Versuch – nie «übernommen» ohne Speicherung */
    const fine = (j, k) => j.applied ? (j.applied.includes(k) ? !!P.f[k] : true) : (j.code === 'rate' || j.code === 'busy');
    if (!fine(ja, 'set.hot') || !fine(jb, 'set.th')) lostP++;
  }
  ok(!lostP, 'zwei Geräte gleichzeitig: kein Feld als «übernommen» gemeldet und doch verloren (' + (tries.length - lostP) + '/' + tries.length + ')') }
{ const CACHE = mkKV(5), env = { CACHE };
  const c = ck(await reg.onRequestPost({ request: rq('/api/auth/register', { body: { ort: 'Dorf', land: 'CH', vorname: 'A', name: 'B', email: 'drei@example.org', passwort: 'geheim-1234', agb: true, mails: true } }), env }));
  const t = Date.now(); const [a, b] = await Promise.all([prefs.onRequestPost({ request: rq('/api/prefs', { cookie: c, body: { since: 0, ch: { 'set.hot': { v: 1, t } } } }), env }), prefs.onRequestPost({ request: rq('/api/prefs', { cookie: c, body: { since: 0, ch: { 'set.th': { v: 2, t } } } }), env })]);
  const P = JSON.parse(CACHE.store.get('pref:drei@example.org')); ok(P.f['set.hot'] && P.f['set.th'], 'gleichzeitig gesendet: beide Felder gespeichert (' + Object.keys(P.f).join(',') + ')') }
{ const CACHE = mkKV(0), env = { CACHE }; CACHE.store.set('u:p@example.org', JSON.stringify({ email: 'p@example.org', pv: 0, vorname: 'P', name: 'Q' }));
  CACHE.store.set('pref:p@example.org', JSON.stringify({ schema: 1, rev: 3, at: 1, f: { lang: { v: 'fr', t: 5 } } }));
  const c = (await A.makeCookie(env, { email: 'p@example.org', pv: 0 })).split(';')[0];
  const r = await prefs.onRequestPost({ request: rq('/api/prefs', { cookie: c, body: { since: 0, ch: { 'set.x': { v: 1, t: Date.now() } } } }), env }), j = await r.json(), P = JSON.parse(CACHE.store.get('pref:p@example.org'));
  ok(j.applied.includes('set.x') && P.f.lang.v === 'fr' && P.f['set.x'].v === 1 && P.rev === 4, 'Einstellungen im alten Format: weitergeführt, nichts verloren') }

/* 5 Gutschrift trotz allem verloren (z. B. veralteter Stand aus einem anderen Rechenzentrum): Beleg paid:<email>:<Vorgang> → /api/me trägt sie nach, genau einmal */
{ const me = await import(R + 'functions/api/me.js'), CACHE = mkKV(0), env = { CACHE };
  const c = ck(await reg.onRequestPost({ request: rq('/api/auth/register', { body: { ort: 'Dorf', land: 'CH', vorname: 'L', name: 'M', email: 'nach@example.org', passwort: 'geheim-1234', agb: true, mails: true } }), env }));
  const at = Date.now() - 5000; CACHE.store.set('paid:nach@example.org:TXL', JSON.stringify({ plan: 'pro', days: 365, rec: { id: 'TXL', at, amt: 79, cur: 'CHF', per: 'y' } }));
  let j = await (await me.onRequest({ request: rq('/api/me', { cookie: c }), env })).json();
  const u = JSON.parse(CACHE.store.get('u:nach@example.org'));
  ok(j.plan === 'pro' && !j.trial && u.pays.filter(p => p.id === 'TXL').length === 1 && Math.abs(u.until - (at + 365 * 864e5)) < 1000, 'verlorene Gutschrift wird aus dem Beleg nachgetragen (Laufzeit ab Zahlung)');
  const ipnU = await A.credit(env, 'nach@example.org', 'pro', 365, { id: 'TXL', amt: 79, cur: 'CHF', per: 'y' }); ok(ipnU.pays.filter(p => p.id === 'TXL').length === 1, 'dieselbe Zahlung nochmals gemeldet: keine zweite Gutschrift') }

console.log(bad ? bad + ' von ' + n + ' Gleichzeitigkeits-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Gleichzeitigkeits-Tests bestanden'); process.exit(bad ? 1 : 0);
