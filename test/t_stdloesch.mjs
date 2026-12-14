/* Standardfahrt: die gelernten Kennwerte (Einstellung set.stdRuns im Konto) sind im Datenexport-Speicher pref:<E-Mail> und werden mit dem Konto gelöscht (wipeUser).
   Aufruf: node test/t_stdloesch.mjs */
const R = new URL('..', import.meta.url).pathname;
const P = await import(R + 'lib/prefs.js'), A = await import(R + 'lib/auth.js');
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const env = { CACHE }; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const em = 'pilot@example.org', pre = await P.load(CACHE, em); pre.f = pre.f || {}; pre.f['set.stdRuns'] = { v: [{ at: 1, d: 45, lowMin: 20, lowAgl: 120, top: 2400, holdMin: 8, climb: 4, sink: 5 }], t: Date.now() }; pre.f['set.stdMode'] = { v: 'learn', t: Date.now() };
await P.save(CACHE, em, pre);
ok([...store.keys()].some(k => k.includes(em)) && /stdRuns/.test([...store.values()].join('')), 'gelernte Kennwerte liegen im Konto (Einstellungen)');
ok(!/"lat"|"lon"|"pts"/.test([...store.values()].join('')), 'ohne Spur und ohne Ort');
await A.wipeUser(env, em);
ok(![...store.values()].some(v => /stdRuns/.test(v)), 'Kontolöschung löscht die gelernten Kennwerte mit');
console.log(bad ? bad + ' von ' + n + ' Lösch-Tests fehlgeschlagen' : 'alle ' + n + ' Lösch-Tests bestanden'); process.exit(bad ? 1 : 0);
