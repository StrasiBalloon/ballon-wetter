/* G-S-05 Zwei verschiedene Zahlungen desselben Kontos gleichzeitig: beide Laufzeiten zählen (aus allen Belegen nachgerechnet),
   dieselbe Zahlung doppelt gemeldet zählt einmal, payFix repariert eine verlorene Laufzeit aus den Belegen.
   Übernommen aus der Gegenprüfung (s04_pay.mjs): Speicher im Arbeitsspeicher mit zufälliger Verzögerung. Aufruf: node test/t_pay_chain.mjs */
const R = new URL('..', import.meta.url).pathname, A = await import(R + 'lib/auth.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), sl = () => new Promise(r => setTimeout(r, 5 + Math.random() * 20));
const kv = { async get(k, o) { await sl(); const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, async put(k, v) { await sl(); store.set(k, v) }, async delete(k) { store.delete(k) }, async list({ prefix }) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true } } };
const env = { USERS: kv }, D = 864e5, T0 = Date.now() + 10 * D, N = 40; let lost = 0, dup = 0;
const fresh = () => { store.clear(); store.set('u:a@example.org', JSON.stringify({ email: 'a@example.org', plan: 'pro', until: T0, trial: false, pays: [] })) };
for (let i = 0; i < N; i++) { fresh(); await Promise.all([A.credit(env, 'a@example.org', 'pro', 30, { id: 'PAY1' }), A.credit(env, 'a@example.org', 'pro', 30, { id: 'PAY2' })]);
  const u = JSON.parse(store.get('u:a@example.org')); if (Math.round((u.until - T0) / D) < 60) lost++ }
ok(!lost, 'zwei verschiedene Zahlungen gleichzeitig: beide gutgeschrieben (' + (N - lost) + '/' + N + ')');
for (let i = 0; i < N; i++) { fresh(); await Promise.all([A.credit(env, 'a@example.org', 'pro', 30, { id: 'PAY1' }), A.credit(env, 'a@example.org', 'pro', 30, { id: 'PAY1' })]);
  const u = JSON.parse(store.get('u:a@example.org')); if (u.pays.length > 1 || Math.round((u.until - T0) / D) !== 30) dup++ }
ok(!dup, 'dieselbe Zahlung doppelt gemeldet: einmal gutgeschrieben (' + (N - dup) + '/' + N + ')');
/* payFix: Laufzeit im Konto zu kurz, obwohl beide Belege in pays stehen (z. B. alter Stand aus einem anderen Rechenzentrum) */
{ fresh(); await A.credit(env, 'a@example.org', 'pro', 30, { id: 'P1' }); await A.credit(env, 'a@example.org', 'pro', 30, { id: 'P2' });
  const u0 = JSON.parse(store.get('u:a@example.org')); u0.until = T0 + 30 * D; store.set('u:a@example.org', JSON.stringify(u0));
  const u = await A.payFix(env, await A.getUser(env, 'a@example.org')); ok(Math.round((u.until - T0) / D) === 60 && Math.round((JSON.parse(store.get('u:a@example.org')).until - T0) / D) === 60, 'payFix rechnet die Laufzeit aus allen Belegen nach') }
/* Admin setzt zurück auf Startwiese: wird nicht durch die Nachrechnung rückgängig gemacht */
{ fresh(); await A.credit(env, 'a@example.org', 'pro', 30, { id: 'P1' }); const u = await A.getUser(env, 'a@example.org'); A.resetStd(u); await A.putUser(env, u);
  const v = await A.payFix(env, await A.getUser(env, 'a@example.org')); ok(v.plan === 'std' && !v.until, 'Rücksetzung durch den Admin bleibt (Nachrechnung verlängert nur)') }
/* Paketwechsel: Laufzeit ab Zahlung (wie bisher, S-08 unverändert) */
{ fresh(); await A.credit(env, 'a@example.org', 'full', 365, { id: 'F1' }); const u = JSON.parse(store.get('u:a@example.org')); ok(u.plan === 'full' && Math.abs(u.until - (Date.now() + 365 * D)) < 60000, 'Wechsel auf ein anderes Paket: 365 Tage ab Zahlung') }
/* G2-15: dieselbe PayPal-Zahlung über Capture (Beleg = Bestellnummer, cap = Capture-ID) und IPN (Beleg = Capture-ID) – gleichzeitig oder nacheinander: einmal gutgeschrieben, auch nach payFix */
{ let dd = 0; for (let i = 0; i < N; i++) { fresh(); await Promise.all([A.credit(env, 'a@example.org', 'pro', 30, { id: 'ORD1', cap: 'CAP-1' }), A.credit(env, 'a@example.org', 'pro', 30, { id: 'CAP1', cap: 'CAP1' })]);
    const v = await A.payFix(env, await A.getUser(env, 'a@example.org')), u = JSON.parse(store.get('u:a@example.org')); if (Math.round((u.until - T0) / D) !== 30 || Math.round((v.until - T0) / D) !== 30 || Math.round((A.payChain(u.pays).until - T0) / D) !== 30) dd++ }
  ok(!dd, 'Capture und IPN derselben Zahlung gleichzeitig: einmal gutgeschrieben (' + (N - dd) + '/' + N + ')');
  fresh(); await A.credit(env, 'a@example.org', 'pro', 30, { id: 'ORD1', cap: 'CAP1' }); await A.credit(env, 'a@example.org', 'pro', 30, { id: 'CAP1', cap: 'CAP1' }); await A.payFix(env, await A.getUser(env, 'a@example.org'));
  ok(Math.round((JSON.parse(store.get('u:a@example.org')).until - T0) / D) === 30, 'Capture, danach IPN derselben Zahlung: einmal gutgeschrieben') }
console.log(bad ? bad + ' von ' + n + ' Zahlungsketten-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Zahlungsketten-Tests bestanden'); process.exit(bad ? 1 : 0);
