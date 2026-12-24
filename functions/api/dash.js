import { J, DB, adminOnly, planOf, PLANS, isAdmin, mailReady } from '../../lib/auth.js';
/* Liegt bewusst NICHT unter /api/admin/ (dort steht auf www zusätzlich Cloudflare Access davor): David will das Dashboard nur mit der eigenen Anmeldung (24.12.2026).
   Geschützt durch Sitzung des Admin-Kontos (adminOnly) – ohne Sitzung 401 vom Türsteher, ohne Admin-Recht 403.
   Nur Admin: alle Zahlen für das Admin-Dashboard (dashboard.html) in einer Antwort – nur lesend.
   Zustand der App (Speicher, Wetterdienst, Zahlung, Mail, Widget-Vorberechnung), Konten und Registrierungen, Pakete, Zahlungen, Abos,
   offene Bestellungen, Problemberichte, Rückmeldungen und die neuesten Einträge des Nutzer-Protokolls (mit Fehlern der Browser).
   Schlüssel und Passwörter erscheinen nie in der Antwort – nur «hinterlegt ja/nein». Hinweis Skalierung: liest alle Konten (wie die Verwaltung). */
const day = t => new Date(t).toISOString().slice(0, 10);
async function all(kv, prefix, max) { const K = []; let cur; do { const l = await kv.list({ prefix, cursor: cur }); K.push(...l.keys); cur = l.list_complete ? null : l.cursor } while (cur && K.length < (max || 5000)); return K }
async function probe(url, ms) { const t0 = Date.now(); try { const r = await fetch(url, { signal: AbortSignal.timeout(ms || 6000), cf: { cacheTtl: 0 } }); return { ok: r.ok, status: r.status, ms: Date.now() - t0 } } catch (e) { return { ok: false, status: 0, ms: Date.now() - t0, err: String(e && e.name || 'Fehler') } } }
export async function onRequestGet(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { env, request } = ctx, kv = DB(env), now = Date.now(), q = new URL(request.url).searchParams;
  /* ---- Zustand ---- */
  const t0 = Date.now(); let kvOk = true; try { await kv.get('cfg:pay') } catch (e) { kvOk = false } const kvMs = Date.now() - t0;
  const om = q.get('fast') ? null : await probe('https://api.open-meteo.com/v1/forecast?latitude=47.03&longitude=7.65&hourly=temperature_2m&forecast_days=1');
  let wg = { n: 0, at: 0 }; try { const K = await all(kv, 'wgd:', 200); wg.n = K.length; for (const k of K.slice(0, 5)) { const d = await kv.get(k.name, { type: 'json' }).catch(() => null); if (d && d.at > wg.at) wg.at = d.at } } catch (e) {}
  let hook = false; try { hook = (await kv.list({ prefix: 'cfg:ppsub:', limit: 1 })).keys.length > 0 } catch (e) {}
  const status = { at: now, kv: { ok: kvOk, ms: kvMs }, wetter: om, auth: String(env.AUTH || '') === 'on', paypal: { env: String(env.PAYPAL_ENV || ''), id: !!env.PAYPAL_CLIENT_ID, secret: !!env.PAYPAL_SECRET, abo: hook }, mail: mailReady(env), omKey: !!env.OM_KEY, widget: wg, host: new URL(request.url).host };
  /* ---- Konten, Pakete, Zahlungen, Abos ---- */
  const users = [], pays = [], subs = [], plans = {}, regDay = {}, kinds = { team: 0, trial: 0, paid: 0, std: 0, unverified: 0 };
  for (const k of await all(kv, 'u:', 20000)) { const u = await kv.get(k.name, { type: 'json' }).catch(() => null); if (!u || !u.email) continue;
    const plan = planOf(env, u, u.email), adm = isAdmin(env, u.email), trial = !u.team && !!u.trial && u.until > now;
    users.push({ email: u.email, name: [u.vorname, u.name].filter(Boolean).join(' '), land: u.land || '', created: u.created || 0, plan, team: !!u.team, trial, verify: u.ver === false, until: u.until || 0 });
    plans[plan] = (plans[plan] || 0) + 1; if (u.created) { const d = day(u.created); regDay[d] = (regDay[d] || 0) + 1 }
    if (u.ver === false) kinds.unverified++; if (u.team || adm) kinds.team++; else if (trial) kinds.trial++; else if (plan !== 'std') kinds.paid++; else kinds.std++;
    for (const p of u.pays || []) if (p && +p.amt > 0) pays.push({ at: p.at || 0, email: u.email, plan: p.plan, days: p.days || 0, amt: +p.amt, cur: p.cur || 'CHF', id: String(p.id || '').slice(0, 40), via: p.sub ? 'Abo' : (p.via || (/^I-/.test(String(p.id || '')) ? 'Abo' : 'Einmalig')) });
    if (u.sub && u.sub.id) subs.push({ email: u.email, plan: u.sub.plan, per: u.sub.per, amt: u.sub.amt, cur: u.sub.cur, st: u.sub.st, next: u.sub.next || 0, fail: u.sub.fail || 0 }) }
  pays.sort((a, b) => b.at - a.at); users.sort((a, b) => b.created - a.created);
  const sum = since => pays.filter(p => p.at >= since).reduce((o, p) => { o[p.cur] = Math.round(((o[p.cur] || 0) + p.amt) * 100) / 100; return o }, {});
  const mix = {}; for (const p of pays) { const k = (PLANS[p.plan] ? PLANS[p.plan].name : p.plan) + ' · ' + (p.via === 'Abo' ? 'Abo' : 'Einmalig') + ' · ' + (p.days >= 300 ? 'Jahr' : 'Monat'); mix[k] = (mix[k] || 0) + 1 }
  const subMix = {}; for (const s of subs) { const k = (PLANS[s.plan] ? PLANS[s.plan].name : s.plan) + ' · ' + (s.per === 'y' ? 'Jahr' : 'Monat') + ' · ' + (s.st || '?'); subMix[k] = (subMix[k] || 0) + 1 }
  const reg = []; for (let i = 13; i >= 0; i--) { const d = day(now - i * 864e5); reg.push({ d, n: regDay[d] || 0 }) }
  /* ---- Bestellungen, Berichte, Rückmeldungen ---- */
  const load = async (pre, max) => { const L = []; for (const k of (await all(kv, pre, 2000)).slice(0, max || 300)) { const r = await kv.get(k.name, { type: 'json' }).catch(() => null); if (r) L.push(r) } return L };
  const orders = (await load('ord:', 100)).map(o => ({ t: o.t || 0, email: o.email, plan: o.plan, per: o.per, amt: o.amt, cur: o.cur, via: o.via, note: o.note || '' })).sort((a, b) => b.t - a.t);
  const bugsAll = (await load('bug:')).sort((a, b) => (b.at || 0) - (a.at || 0)), fbAll = (await load('fb:')).sort((a, b) => (b.at || 0) - (a.at || 0));
  const cut = (s, n) => String(s == null ? '' : s).slice(0, n);
  const bugs = { open: bugsAll.filter(b => !b.done).length, n: bugsAll.length, list: bugsAll.slice(0, 12).map(b => ({ id: b.id, at: b.at, email: b.email, done: !!b.done, txt: cut(b.text, 200), err: cut(b.info && b.info.lastErr, 160), tab: cut(b.info && b.info.tab, 20), ver: cut(b.info && b.info.ver, 12) })) };
  const fb = { unread: fbAll.filter(f => !f.read).length, n: fbAll.length, list: fbAll.slice(0, 12).map(f => ({ id: f.id, at: f.at, email: f.email, read: !!f.read, txt: cut(f.text, 240) })) };
  /* ---- Protokoll: neueste Einträge von heute und gestern, Fehler getrennt ---- */
  const d0 = day(now), d1 = day(now - 864e5), keys = (await all(kv, 'log:', 6000)).map(k => k.name).filter(n => { const p = n.split(':'); return p[p.length - 2] === d0 || p[p.length - 2] === d1 });
  const key = n => { const p = n.split(':'); return p[p.length - 2] + ':' + p[p.length - 1].slice(0, -2).padStart(9, '0') }; keys.sort((a, b) => key(a) < key(b) ? 1 : -1);
  const ev = []; for (const n of keys.slice(0, 120)) { const r = await kv.get(n, { type: 'json' }).catch(() => null), em = n.split(':').slice(1, -2).join(':'); if (Array.isArray(r)) for (const e of r) ev.push({ t: e.t, email: em, k: cut(e.k, 40), d: cut(e.d, 240), s: e.s ? 1 : 0 }) }
  ev.sort((a, b) => b.t - a.t); const isErr = e => /fehl|error|abgelehnt|nicht erreichbar/i.test(e.k + ' ' + e.d);
  const log = { keys: keys.length, active: new Set(keys.filter(n => n.split(':').slice(-2)[0] === d0).map(n => n.split(':').slice(1, -2).join(':'))).size, ev: ev.slice(0, 150), err: ev.filter(isErr).slice(0, 60) };
  return J({ status, counts: { users: users.length, plans, kinds, week: users.filter(u => u.created > now - 7 * 864e5).length, today: regDay[d0] || 0 }, reg, last: users.slice(0, 15),
    pay: { n: pays.length, total: sum(0), d30: sum(now - 30 * 864e5), d7: sum(now - 7 * 864e5), list: pays.slice(0, 25), mix }, subs: { n: subs.length, active: subs.filter(s => /ACTIVE/i.test(s.st || '')).length, list: subs, mix: subMix }, orders, bugs, fb, log },
    200, { 'cache-control': 'no-store' });
}
