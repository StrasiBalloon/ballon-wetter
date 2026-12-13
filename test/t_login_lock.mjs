/* S-12 Anmelde-Bremse: Fremde dürfen ein Konto nicht aussperren, Brute-Force bleibt gebremst.
   Nur Fehlschläge zählen; Sperre je Konto+Adresse (8/15 min), je Adresse über alle Konten (30/15 min), je Konto über alle Adressen (50/15 min).
   Aufruf: node test/t_login_lock.mjs */
const R = new URL('..', import.meta.url).pathname;
const A = await import(R + 'lib/auth.js'), L = await import(R + 'functions/api/auth/login.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const env = { CACHE };
store.set('u:opfer@example.org', JSON.stringify({ email: 'opfer@example.org', vorname: 'O', name: 'P', pv: 0, pw: await A.hashPw('richtig-123') }));
const login = (pw, ip, em) => L.onRequestPost({ request: new Request('https://dev.balloonmanager.com/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ email: em || 'opfer@example.org', passwort: pw }) }), env });
let st = []; for (let i = 0; i < 10; i++) st.push((await login('falsch', '10.0.0.66')).status);
ok(st.slice(0, 8).every(s => s === 401) && st[8] === 429 && st[9] === 429, 'Angreifer-Adresse nach 8 Fehlversuchen gesperrt');
ok((await login('richtig-123', '10.0.0.66')).status === 429, '… auch mit richtigem Passwort von dieser Adresse (kein Durchprobieren)');
ok((await login('richtig-123', '10.0.0.7')).status === 200, 'Inhaber von einer anderen Adresse kann sich trotzdem anmelden (kein Aussperren durch Fremde)');
st = []; for (let i = 0; i < 12; i++) st.push((await login('richtig-123', '10.0.0.8')).status); ok(st.every(s => s === 200), 'erfolgreiche Anmeldungen zählen nicht (12 Geräte nacheinander)');
for (let i = 0; i < 5; i++) await login('falsch', '10.0.0.9'); ok((await login('richtig-123', '10.0.0.9')).status === 200 && (await login('falsch', '10.0.0.9')).status === 401, 'nach Erfolg beginnt die Zählung für Konto+Adresse neu');
/* eine Adresse probiert viele Konten durch */
st = []; for (let i = 0; i < 31; i++) st.push((await login('falsch', '10.0.0.99', 'k' + i + '@example.org')).status); ok(st[29] === 401 && st[30] === 429, 'eine Adresse: nach 30 Fehlversuchen über alle Konten gesperrt');
/* viele Adressen gegen ein Konto (verteiltes Durchprobieren) */
store.set('u:ziel@example.org', JSON.stringify({ email: 'ziel@example.org', pv: 0, pw: await A.hashPw('richtig-123') }));
st = []; for (let i = 0; i < 51; i++) st.push((await login('falsch', '10.1.' + i + '.1', 'ziel@example.org')).status); ok(st[49] === 401 && st[50] === 429, 'viele Adressen gegen ein Konto: nach 50 Fehlversuchen gebremst');
console.log(bad ? bad + ' von ' + n + ' Anmelde-Bremse-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Anmelde-Bremse-Tests bestanden'); process.exit(bad ? 1 : 0);
