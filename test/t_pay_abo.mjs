/* PayPal-Abo (lib/ppsub.js, /api/pay/sub, /api/pay/hook): anlegen, freischalten, Verlängerung per Meldung, keine doppelte Gutschrift,
   Kündigung, Fehlschlag, fremdes Abo, Willkommensrabatt als erster Zeitraum. PayPal nachgestellt. Aufruf: node test/t_pay_abo.mjs */
const R = new URL('..', import.meta.url).pathname, A = await import(R + 'lib/auth.js'), S = await import(R + 'functions/api/pay/sub.js'), HK = await import(R + 'functions/api/pay/hook.js'), ME = await import(R + 'functions/api/me.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) };
const env = { CACHE, AUTH: 'on', PAYPAL_ENV: 'live', PAYPAL_CLIENT_ID: 'clientid123', PAYPAL_SECRET: 'y', RESEND_KEY: 't', MAIL_FROM: 'noreply@example.org' }, H = 'https://www.balloonmanager.com';
const PP = { subs: {}, plans: [], prods: 0, hooks: 0, cancels: 0 }, mails = [];
globalThis.fetch = async (u, o) => { u = String(u); const b = o && o.body ? (() => { try { return JSON.parse(o.body) } catch (e) { return {} } })() : {}, js = x => new Response(JSON.stringify(x));
  if (u.endsWith('/v1/oauth2/token')) return js({ access_token: 't' });
  if (!u.startsWith('https://api-m.paypal.com') && !u.includes('resend')) throw new Error('kein Netz: ' + u);
  if (u.includes('resend')) { mails.push(b.subject); return js({}) }
  if (u.endsWith('/v1/catalogs/products')) { PP.prods++; return js({ id: 'PROD-1' }) }
  if (u.endsWith('/v1/billing/plans')) { PP.plans.push(b); return js({ id: 'P-' + PP.plans.length }) }
  if (u.endsWith('/v1/notifications/webhooks')) { PP.hooks++; return js({ id: 'WH-1' }) }
  if (u.endsWith('/v1/billing/subscriptions')) { const id = 'I-ABC' + (Object.keys(PP.subs).length + 1) + 'XYZ'; PP.subs[id] = { id, plan_id: b.plan_id, custom_id: b.custom_id, status: 'APPROVAL_PENDING', billing_info: { cycle_executions: [] } }; return js({ id }) }
  let m; if ((m = /\/v1\/billing\/subscriptions\/(I-[A-Z0-9]+)\/cancel$/.exec(u))) { PP.cancels++; PP.subs[m[1]].status = 'CANCELLED'; delete PP.subs[m[1]].billing_info.next_billing_time; return new Response(null, { status: 204 }) }
  if ((m = /\/v1\/billing\/subscriptions\/(I-[A-Z0-9]+)$/.exec(u))) return PP.subs[m[1]] ? js(PP.subs[m[1]]) : new Response('{"name":"RESOURCE_NOT_FOUND"}', { status: 404 });
  throw new Error('unbekannt: ' + u) };
const mk = (e, x) => store.set('u:' + e, JSON.stringify(Object.assign({ email: e, vorname: 'K', name: 'L', pv: 0, ver: true, plan: 'full', trial: true, until: Date.now() + 5 * 864e5, pays: [], created: Date.now() }, x || {})));
mk('k@example.org'); mk('z@example.org');
const ck = async e => (await A.makeCookie(env, { email: e, pv: 0 })).split(';')[0], U = e => JSON.parse(store.get('u:' + e));
const post = async (e, b) => { const r = await S.onRequestPost({ request: new Request(H + '/api/pay/sub', { method: 'POST', headers: { cookie: await ck(e), 'content-type': 'application/json' }, body: JSON.stringify(b) }), env }); return { st: r.status, j: await r.json() } };
const hook = async ev => (await HK.onRequestPost({ request: new Request(H + '/api/pay/hook', { method: 'POST', body: JSON.stringify(ev) }), env })).status;
const days = e => Math.round((U(e).until - Date.now()) / 864e5);

/* 1 anlegen: Monat Aufwind CHF */
let r = await post('k@example.org', { act: 'create', plan: 'pro', per: 'm', cur: 'CHF' }); ok(r.st === 400, 'ohne Haken «sofortige Freischaltung» kein Abo');
r = await post('k@example.org', { act: 'create', plan: 'pro', per: 'm', cur: 'CHF', verzicht: true }); const id = r.j.id;
ok(r.st === 200 && /^I-/.test(id) && PP.prods === 1 && PP.plans.length === 1 && PP.hooks === 1, 'Abo angelegt: Produkt, Plan und Meldeadresse einmal eingerichtet');
ok(PP.plans[0].billing_cycles.length === 1 && PP.plans[0].billing_cycles[0].frequency.interval_unit === 'MONTH' && PP.plans[0].billing_cycles[0].pricing_scheme.fixed_price.value === '9.00' && PP.plans[0].billing_cycles[0].pricing_scheme.fixed_price.currency_code === 'CHF' && PP.subs[id].custom_id === 'k@example.org', 'Plan: 9.00 CHF je Monat, unbegrenzt; Konto vom Server gesetzt');
/* 2 vor der Zustimmung: nicht aktiv */
r = await post('k@example.org', { act: 'ok', subscriptionID: id }); ok(r.st === 402 && U('k@example.org').trial, 'noch nicht zugestimmt: keine Freischaltung');
/* 3 fremdes Konto */
PP.subs[id].status = 'ACTIVE'; PP.subs[id].billing_info.next_billing_time = new Date(Date.now() + 31 * 864e5).toISOString();
r = await post('z@example.org', { act: 'ok', subscriptionID: id }); ok(r.st === 403 && U('k@example.org').trial, 'fremdes Konto kann das Abo nicht für sich verbuchen und löst nichts aus');
r = await post('k@example.org', { act: 'ok', subscriptionID: id }); let u = U('k@example.org');
ok(r.st === 200 && u.plan === 'pro' && !u.trial && days('k@example.org') === 31 && u.sub.st === 'ACTIVE' && u.sub.next > Date.now() && r.j.me.sub.st === 'ACTIVE' && u.pays.filter(p => p.sub).length === 1, 'Zustimmung: Aufwind freigeschaltet (31 Tage), Abo aktiv mit nächster Abbuchung');
/* 4 Meldung der ersten Abbuchung: keine zweite Gutschrift */
PP.subs[id].billing_info.cycle_executions = [{ tenure_type: 'REGULAR', cycles_completed: 1 }];
await hook({ event_type: 'PAYMENT.SALE.COMPLETED', resource: { id: 'SALE1', billing_agreement_id: id } }); await hook({ event_type: 'PAYMENT.SALE.COMPLETED', resource: { id: 'SALE1', billing_agreement_id: id } });
ok(U('k@example.org').pays.filter(p => p.sub).length === 1 && days('k@example.org') === 31, 'erste Abbuchung gemeldet (zweimal): keine doppelte Gutschrift');
/* 5 Verlängerung im zweiten Monat */
PP.subs[id].billing_info.cycle_executions = [{ tenure_type: 'REGULAR', cycles_completed: 2 }];
ok(await hook({ event_type: 'PAYMENT.SALE.COMPLETED', resource: { id: 'SALE2', billing_agreement_id: id } }) === 200 && U('k@example.org').pays.filter(p => p.sub).length === 2 && days('k@example.org') === 62, 'zweite Abbuchung: automatisch um 31 Tage verlängert');
/* 6 gefälschte Meldung: unbekanntes Abo, falsches Konto im Inhalt – ohne Wirkung */
await hook({ event_type: 'PAYMENT.SALE.COMPLETED', resource: { id: 'X', billing_agreement_id: 'I-GIBTESNICHT', custom: 'z@example.org' } });
await hook({ event_type: 'PAYMENT.SALE.COMPLETED', resource: { id: 'SALE9', billing_agreement_id: id, amount: { total: '999' } } });
ok(U('z@example.org').trial && U('k@example.org').pays.filter(p => p.sub).length === 2, 'gefälschte Meldung: ohne Wirkung (Stand kommt nur von PayPal)');
/* 7 zweites Abo, solange eines läuft */
r = await post('k@example.org', { act: 'create', plan: 'full', per: 'm', cur: 'CHF', verzicht: true }); ok(r.st === 409, 'zweites Abo neben einem laufenden: abgelehnt');
/* 8 keine Zahlungsaufforderung bei laufendem Abo */
{ const v = U('k@example.org'); v.until = Date.now() + 864e5; store.set('u:k@example.org', JSON.stringify(v)); mails.length = 0; await A.remindDue(env, H).catch(() => 0); try { await A.remind(env, H) } catch (e) {}
  ok(!mails.some(s => /verlängern/.test(s)), 'laufendes Abo: keine Zahlungsaufforderung per Mail') }
/* 9 Meldung blieb aus: /api/me führt nach */
{ PP.subs[id].billing_info.cycle_executions = [{ tenure_type: 'REGULAR', cycles_completed: 3 }]; const v = U('k@example.org'); v.sub.sync = Date.now() - 8 * 864e5; /* Stand älter als 7 Tage */ store.set('u:k@example.org', JSON.stringify(v));
  const m = await (await ME.onRequest({ request: new Request(H + '/api/me', { headers: { cookie: await ck('k@example.org') } }), env })).json();
  ok(U('k@example.org').pays.filter(p => p.sub).length === 3 && m.plan === 'pro' && m.sub && m.sub.st === 'ACTIVE', 'Meldung ausgeblieben: beim Öffnen der App nachgeführt') }
/* 10 Fehlschlag: Mail an den Nutzer, einmal je Tag */
mails.length = 0; await hook({ event_type: 'BILLING.SUBSCRIPTION.PAYMENT.FAILED', resource: { id } }); await hook({ event_type: 'BILLING.SUBSCRIPTION.PAYMENT.FAILED', resource: { id } });
ok(mails.filter(s => /fehlgeschlagen/.test(s) && /dein Abo/.test(s)).length === 1, 'fehlgeschlagene Abbuchung: eine Mail an den Nutzer');
/* 11 kündigen: Zugang bleibt */
{ const before = U('k@example.org').until; r = await post('k@example.org', { act: 'cancel' }); u = U('k@example.org');
  ok(r.st === 200 && PP.cancels === 1 && u.sub.st === 'CANCELLED' && u.until === before && u.plan === 'pro' && r.j.me.sub.st === 'CANCELLED', 'Kündigung: PayPal bucht nicht mehr ab, die bezahlte Zeit bleibt') }
/* 12 Jahr mit Willkommensrabatt: erster Zeitraum günstiger */
r = await post('z@example.org', { act: 'create', plan: 'full', per: 'y', cur: 'EUR', verzicht: true }); const id2 = r.j.id, pl = PP.plans[PP.plans.length - 1];
ok(r.st === 200 && pl.billing_cycles.length === 2 && pl.billing_cycles[0].tenure_type === 'TRIAL' && pl.billing_cycles[0].total_cycles === 1 && pl.billing_cycles[0].pricing_scheme.fixed_price.value === '151.20' && pl.billing_cycles[1].pricing_scheme.fixed_price.value === '189.00' && pl.billing_cycles[1].frequency.interval_unit === 'YEAR' && PP.prods === 1 && PP.hooks === 1, 'Jahr mit Willkommensrabatt: erstes Jahr 151.20 EUR, danach 189.00 EUR');
PP.subs[id2].status = 'ACTIVE'; r = await post('z@example.org', { act: 'ok', subscriptionID: id2 }); u = U('z@example.org');
ok(r.st === 200 && u.plan === 'full' && days('z@example.org') === 366 && u.pays.find(p => p.sub).intro === true && u.pays.find(p => p.sub).amt === 151.2, 'Jahres-Abo freigeschaltet (366 Tage), Rabatt im Beleg');
/* 13 gleicher Plan wird wiederverwendet */
{ mk('y@example.org', { pays: [{ id: 'alt', at: 1, plan: 'pro', days: 30, base: 1, amt: 9 }], trial: false, plan: 'std', until: 0 }); const c = PP.plans.length; await post('y@example.org', { act: 'create', plan: 'pro', per: 'm', cur: 'CHF', verzicht: true }); ok(PP.plans.length === c, 'gleicher Preis: bestehender Abo-Plan wird wiederverwendet') }
console.log(bad ? bad + ' von ' + n + ' Abo-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Abo-Tests bestanden'); process.exit(bad ? 1 : 0);
