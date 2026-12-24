/* PayPal-Abo (Subscriptions API): verlängert sich selbst, bis der Nutzer kündigt (David 24.12.2026). Die Einmalzahlung bleibt daneben bestehen.
   - Produkt und Abo-Pläne legt der Server bei Bedarf selbst an (je Paket, Laufzeit, Währung, Preis) und merkt sie in cfg:ppsub.
   - Gutschrift: je bezahltem Abrechnungszeitraum genau ein Beleg «<Abo-Nr>-<n>» (n = Anzahl abgeschlossener Zeiträume laut PayPal). Der Stand kommt
     immer direkt von PayPal (subSync) – eine Meldung (Webhook) stösst nur den Abgleich an, ihrem Inhalt wird nicht vertraut.
   - Ein Monat im Abo schreibt 31 Tage gut, ein Jahr 366 (PayPal bucht nach Kalender; so entsteht keine Lücke am Abbuchungstag). */
import { tSig, DB, ppBase, ppToken, credit, getUser, putUser, PLANS, priceFor, notify, sendMail, mailReady, logEv } from './auth.js';
export const SUB_DAYS = { m: 31, y: 366 };
const EVENTS = ['PAYMENT.SALE.COMPLETED', 'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.SUSPENDED', 'BILLING.SUBSCRIPTION.EXPIRED', 'BILLING.SUBSCRIPTION.PAYMENT.FAILED'];
export const subIdOk = s => { s = String(s || ''); return /^I-[A-Z0-9]{6,40}$/.test(s) ? s : '' };
async function pp(env, tok, method, path, body) {
  const r = await fetch(ppBase(env) + path, { method, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, ...tSig(20000) });
  let j = null; try { j = await r.json() } catch (e) {} return { ok: r.ok, status: r.status, j: j || {} };
}
const cfgKey = env => 'cfg:ppsub:' + (env.PAYPAL_ENV === 'live' ? 'live' : 'sb') + ':' + String(env.PAYPAL_CLIENT_ID || '').slice(0, 10);
/* Abo-Plan zu Paket, Laufzeit, Währung und Preis (mit Willkommensrabatt: erster Zeitraum günstiger) – anlegen, falls noch nicht da */
export async function ensurePlan(env, tok, plan, per, cur, P, origin) {
  const K = cfgKey(env), C = (await DB(env).get(K, { type: 'json' }).catch(() => null)) || { plans: {} }; let ch = false;
  if (!C.prod) { const r = await pp(env, tok, 'POST', '/v1/catalogs/products', { name: 'Balloon Manager', type: 'SERVICE', category: 'SOFTWARE' }); if (!r.j.id) throw new Error('PayPal: Produkt nicht angelegt (' + (r.j.message || r.j.name || r.status) + ')'); C.prod = r.j.id; ch = true }
  const key = [plan, per, cur, P.full, P.intro ? P.amt : ''].join('|');
  if (!C.plans[key]) {
    const freq = { interval_unit: per === 'm' ? 'MONTH' : 'YEAR', interval_count: 1 }, price = v => ({ fixed_price: { value: (+v).toFixed(2), currency_code: cur } }), cyc = [];
    if (P.intro) cyc.push({ frequency: freq, tenure_type: 'TRIAL', sequence: 1, total_cycles: 1, pricing_scheme: price(P.amt) });
    cyc.push({ frequency: freq, tenure_type: 'REGULAR', sequence: cyc.length + 1, total_cycles: 0, pricing_scheme: price(P.full) });
    const r = await pp(env, tok, 'POST', '/v1/billing/plans', { product_id: C.prod, name: 'Balloon Manager ' + PLANS[plan].name + ' – ' + (per === 'm' ? 'Monat' : 'Jahr') + ' (' + cur + ')', status: 'ACTIVE', billing_cycles: cyc, payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 2 } });
    if (!r.j.id) throw new Error('PayPal: Abo-Plan nicht angelegt (' + (r.j.message || r.j.name || r.status) + ')'); C.plans[key] = r.j.id; ch = true;
  }
  /* Meldungen von PayPal (Abbuchung, Kündigung, Fehlschlag) an /api/pay/hook – einmal je Adresse anmelden; scheitert das, gleicht /api/me trotzdem ab */
  if (origin && /^https:\/\//.test(origin) && !(C.hooks || {})[origin]) { C.hooks = C.hooks || {}; try { const r = await pp(env, tok, 'POST', '/v1/notifications/webhooks', { url: origin + '/api/pay/hook', event_types: EVENTS.map(name => ({ name })) }); C.hooks[origin] = r.j.id || (r.j.name === 'WEBHOOK_URL_ALREADY_EXISTS' ? 'da' : ''); if (C.hooks[origin]) ch = true; else delete C.hooks[origin] } catch (e) { delete C.hooks[origin] } }
  if (ch) await DB(env).put(K, JSON.stringify(C));
  return C.plans[key];
}
/* Abo anlegen (noch nicht bezahlt): Betrag, Plan und Konto bestimmt nur der Server */
export async function subCreate(env, u, email, plan, per, cur, origin) {
  const P = priceFor(env, plan, per, u, cur), tok = await ppToken(env), planId = await ensurePlan(env, tok, plan, per, cur, P, origin);
  const r = await pp(env, tok, 'POST', '/v1/billing/subscriptions', { plan_id: planId, custom_id: email, application_context: { brand_name: 'Balloon Manager', shipping_preference: 'NO_SHIPPING', user_action: 'SUBSCRIBE_NOW', return_url: origin + '/abo.html?abo=1', cancel_url: origin + '/abo.html' } });
  const id = subIdOk(r.j.id); if (!id) throw new Error('PayPal: Abo nicht angelegt (' + (r.j.message || r.j.name || r.status) + ')');
  await DB(env).put('sub:' + id, JSON.stringify({ id, email, plan, per, cur, amt: P.amt, full: P.full, intro: !!P.intro, planId, t: Date.now(), verzicht: Date.now() }), { metadata: { e: email } });
  return { id, planId };
}
/* Stand bei PayPal holen und nachführen: fehlende Zeiträume gutschreiben, Status und nächste Abbuchung im Konto merken.
   first = direkt nach der Zustimmung: ist das Abo aktiv, zählt der erste Zeitraum auch, wenn PayPal die Abbuchung noch nicht als abgeschlossen führt. */
export async function subSync(env, id, first) {
  id = subIdOk(id); if (!id) return null; const rec = await DB(env).get('sub:' + id, { type: 'json' }).catch(() => null); if (!rec || !rec.email) return null;
  const tok = await ppToken(env), r = await pp(env, tok, 'GET', '/v1/billing/subscriptions/' + id); const S = r.j; if (!S || S.id !== id) return null;
  if (S.plan_id !== rec.planId || (S.custom_id && String(S.custom_id).toLowerCase() !== rec.email)) return null;
  const bi = S.billing_info || {}; let n = (bi.cycle_executions || []).reduce((a, c) => a + (+c.cycles_completed || 0), 0);
  if (first && S.status === 'ACTIVE' && n < 1) n = 1; if (n > 60) n = 60;
  let u = await getUser(env, rec.email); if (!u) return null; const have = new Set((u.pays || []).map(p => p && String(p.id))); let neu = 0;
  for (let k = 1; k <= n; k++) { const pid = id + '-' + k; if (have.has(pid)) continue; const intro = rec.intro && k === 1;
    u = await credit(env, rec.email, rec.plan, SUB_DAYS[rec.per] || 31, { id: pid, sub: id, amt: intro ? rec.amt : rec.full, cur: rec.cur, per: rec.per, intro }) || u; neu++ }
  u = await getUser(env, rec.email) || u;
  const next = bi.next_billing_time ? Date.parse(bi.next_billing_time) || 0 : 0, was = u.sub && u.sub.id === id ? u.sub.st : '';
  if (!u.sub || u.sub.id === id || S.status === 'ACTIVE') { u.sub = { id, plan: rec.plan, per: rec.per, cur: rec.cur, amt: rec.full, st: S.status, next, sync: Date.now(), fail: +bi.failed_payments_count || 0 }; await putUser(env, u) }
  return { u, rec, st: S.status, was, neu, n, next };
}
/* Kündigen: PayPal bucht nicht mehr ab; die bezahlte Zeit bleibt */
export async function subCancel(env, u, email) {
  const id = subIdOk(u && u.sub && u.sub.id); if (!id) throw new Error('Kein Abo vorhanden');
  const tok = await ppToken(env), r = await pp(env, tok, 'POST', '/v1/billing/subscriptions/' + id + '/cancel', { reason: 'Kündigung durch den Nutzer in Balloon Manager' });
  if (!r.ok && r.status !== 422) throw new Error('PayPal: Kündigung nicht möglich (' + (r.j.message || r.j.name || r.status) + ')');
  const x = await subSync(env, id); const v = (x && x.u) || await getUser(env, email);
  if (v && v.sub && v.sub.id === id && v.sub.st === 'ACTIVE') { v.sub.st = 'CANCELLED'; v.sub.next = 0; await putUser(env, v) }
  await logEv(env, email, 'Abo gekündigt', id); await notify(env, 'Abo gekündigt (PayPal)', [email, id, 'Zugang bleibt bis ' + new Date((v && v.until) || 0).toLocaleDateString('de-CH') + '.']);
  return v;
}
/* Meldung von PayPal: nur die Abo-Nummer wird genommen, der Stand kommt aus subSync */
export async function subHook(env, ev) {
  const t = String(ev && ev.event_type || ''), R = (ev && ev.resource) || {}, id = subIdOk(R.billing_agreement_id) || (/^BILLING\.SUBSCRIPTION\./.test(t) ? subIdOk(R.id) : ''); if (!id) return null;
  const x = await subSync(env, id); if (!x) return null;
  if (x.neu) await notify(env, 'Abo-Zahlung bestätigt (PayPal)', [x.rec.email, x.rec.plan + ' · ' + (x.rec.per === 'm' ? 'Monat' : 'Jahr') + ' · ' + x.rec.full + ' ' + x.rec.cur, 'Abo ' + id + ', Zeitraum ' + x.n + '. Automatisch verlängert.']);
  if (t === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') { const k = 'rmail:' + x.rec.email + ':subfail:' + id + ':' + new Date().toISOString().slice(0, 10);
    if (!(await DB(env).get(k))) { await DB(env).put(k, '1', { expirationTtl: 3 * 86400 }); await notify(env, 'Abo-Zahlung fehlgeschlagen (PayPal)', [x.rec.email, id]);
      if (mailReady(env)) await sendMail(env, x.rec.email, 'Balloon Manager – Abbuchung für dein Abo ist fehlgeschlagen', 'Hallo ' + (x.u.vorname || '') + '\n\nPayPal konnte den Betrag für dein Abo «' + PLANS[x.rec.plan].name + '» nicht abbuchen. PayPal versucht es in den nächsten Tagen noch einmal. Bitte prüfe in deinem PayPal-Konto die Zahlungsquelle.\n\nKlappt die Abbuchung nicht, endet das Abo und dein Konto fällt nach Ablauf der bezahlten Zeit auf «' + PLANS.std.name + '» zurück. Deine Daten und Fahrten bleiben.\n\nGut Land!\nBalloon Manager') } }
  if (x.was === 'ACTIVE' && x.st !== 'ACTIVE' && t !== 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') await notify(env, 'Abo beendet (PayPal: ' + x.st + ')', [x.rec.email, id]);
  return x;
}
/* beim Öffnen der App nachführen, wenn ein aktives Abo bald abläuft oder der Stand alt ist (höchstens alle 6 h) */
export async function subDue(env, u) {
  const s = u && u.sub; if (!s || s.st !== 'ACTIVE' || !subIdOk(s.id)) return null; const now = Date.now();
  if (now - (s.sync || 0) < 6 * 3600e3) return null; if ((u.until || 0) - now > 2 * 864e5 && now - (s.sync || 0) < 7 * 864e5) return null;
  const x = await subSync(env, s.id).catch(() => null); return x ? x.u : null;
}
