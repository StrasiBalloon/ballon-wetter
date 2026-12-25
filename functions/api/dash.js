import { J, DB, adminOnly, planOf, PLANS, isAdmin, mailReady } from '../../lib/auth.js';
import { collect, sumRows, LABEL } from '../../lib/weekly.js';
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
  let mbBlock = 0; try { mbBlock = +(await (env.CACHE || kv).get('mb:block')) || 0 } catch (e) {}
  const status = { mb: { key: !!(env.MB_KEY || env.METEOBLUE_KEY), block: mbBlock }, at: now, kv: { ok: kvOk, ms: kvMs }, wetter: om, auth: String(env.AUTH || '') === 'on', paypal: { env: String(env.PAYPAL_ENV || ''), id: !!env.PAYPAL_CLIENT_ID, secret: !!env.PAYPAL_SECRET, abo: hook }, mail: mailReady(env), omKey: !!env.OM_KEY, widget: wg, host: new URL(request.url).host };
  /* ---- Konten, Pakete, Zahlungen, Abos ---- */
  const users = [], pays = [], subs = [], plans = {}, regDay = {}, lands = {}, soon = [], stale = [], kinds = { team: 0, trial: 0, paid: 0, std: 0, unverified: 0 };
  for (const k of await all(kv, 'u:', 20000)) { const u = await kv.get(k.name, { type: 'json' }).catch(() => null); if (!u || !u.email) continue;
    const plan = planOf(env, u, u.email), adm = isAdmin(env, u.email), trial = !u.team && !!u.trial && u.until > now;
    users.push({ email: u.email, name: [u.vorname, u.name].filter(Boolean).join(' '), land: u.land || '', created: u.created || 0, plan, team: !!u.team, trial, verify: u.ver === false, until: u.until || 0 });
    plans[plan] = (plans[plan] || 0) + 1; lands[u.land || '–'] = (lands[u.land || '–'] || 0) + 1;
    if (!u.team && !adm && plan !== 'std' && u.until > now && u.until < now + 14 * 864e5 && !(u.sub && /ACTIVE/i.test(u.sub.st || ''))) soon.push({ email: u.email, plan, until: u.until, trial });
    if (u.ver === false && u.created && u.created < now - 2 * 864e5) stale.push({ email: u.email, created: u.created }); if (u.created) { const d = day(u.created); regDay[d] = (regDay[d] || 0) + 1 }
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
  ev.sort((a, b) => b.t - a.t);
  /* Fehler einordnen (25.12.2026): app = Skriptfehler im Browser oder eigene Schnittstelle antwortet mit 5xx; ext = fremder Dienst gestört (Wetter, Karten, Overpass …);
     net = Verbindung des Nutzers. Nur «app» zählt als Fehler der App. Quittiert der Betreiber (cfg:dash:ack), erscheinen nur noch spätere Einträge. */
  const ack = +(await kv.get('cfg:dash:ack').catch(() => 0)) || 0;
  const catOf = e => { const s = e.k + ' ' + e.d; if (e.k === 'Fehler') return 'app'; if (/^Netzfehler/.test(e.k) || /offline|keine Verbindung/.test(e.d)) return 'net'; if (/→ [a-z0-9.-]+\.[a-z]{2,} →| [a-z0-9-]+\.[a-z0-9.-]+\//i.test(s)) return 'ext'; return /HTTP 5\d\d/.test(s) ? 'app' : /HTTP 4\d\d/.test(s) ? 'req' : 'app' };
  const isErr = e => e.t > ack && /fehl|error|abgelehnt|nicht erreichbar/i.test(e.k + ' ' + e.d);
  const log = { keys: keys.length, active: new Set(keys.filter(n => n.split(':').slice(-2)[0] === d0).map(n => n.split(':').slice(1, -2).join(':'))).size, ev: ev.slice(0, 150), err: ev.filter(isErr).map(e => Object.assign({ c: catOf(e) }, e)).slice(0, 80), ack };
  log.cats = { app: 0, ext: 0, net: 0, req: 0 }; for (const e of ev.filter(isErr)) log.cats[catOf(e)]++;
  /* ---- Umsatz je Monat (6 Monate), Länder, Quote ---- */
  const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() - i, 1)), m = d.toISOString().slice(0, 7), o = {}; let c = 0; for (const p of pays) if (new Date(p.at).toISOString().slice(0, 7) === m) { o[p.cur] = Math.round(((o[p.cur] || 0) + p.amt) * 100) / 100; c++ } months.push({ m, n: c, sum: o }) }
  const payers = new Set(pays.map(p => p.email)).size, real = users.filter(u => !u.team && !isAdmin(env, u.email)).length;
  /* ---- Nutzung: aktive Konten je Tag (14 Tage), Funktionen, Geräte, Sitzungen (7 Tage) – aus den Tagessätzen sd:<Tag>:<Konto>, nur Metadaten ---- */
  const act = []; for (let i = 13; i >= 0; i--) { const d = day(now - i * 864e5); let c = 0; try { c = (await all(kv, 'sd:' + d + ':', 3000)).length } catch (e) {} act.push({ d, n: c }) }
  let usage = null; try { const S = sumRows(await collect(env, now - 6 * 864e5));
    const fn = Object.entries(S.fn).map(([k, v]) => ({ k: LABEL[k] || k, tab: /^tab:/.test(k) || k === 'app', n: v.n, u: v.u.size, sec: v.sec }));
    usage = { users: Object.keys(S.users).length, sessions: S.sessions, median: S.median, total: S.total, dev: S.dev, tabs: fn.filter(f => f.tab).sort((a, b) => b.sec - a.sec).slice(0, 12), fn: fn.filter(f => !f.tab).sort((a, b) => b.n - a.n).slice(0, 12),
      top: Object.entries(S.users).map(([e, v]) => ({ email: e, sec: v.sec, n: v.n, days: v.days.size, ses: v.ses })).sort((a, b) => b.sec - a.sec).slice(0, 10) } } catch (e) {}
  /* ---- Abrufe bei den Wetterdiensten im laufenden Monat (use:<Monat>:…, Zahlen in den Metadaten) ---- */
  const api = { om: 0, omw: 0, mb: 0, x: 0, hit: 0, n: 0, by: {} }; try { const mo = new Date(now).toISOString().slice(0, 7); for (const k of await all(env.CACHE || kv, 'use:' + mo + ':', 8000)) { const m = k.metadata || {}, who = k.name.split(':').slice(2, -1).join(':'); api.n++; for (const f of ['om', 'omw', 'mb', 'x', 'hit']) api[f] += +m[f] || 0; api.by[who] = (api.by[who] || 0) + (+m.omw || +m.om || 0) }
    api.top = Object.entries(api.by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([email, n]) => ({ email, n: Math.round(n) })); delete api.by; for (const f of ['om', 'omw', 'mb', 'x', 'hit']) api[f] = Math.round(api[f]) } catch (e) {}
  /* ---- Wo wird abgefragt: Zellen von 0,5° je Reiter und Länder der Aufrufe, 30 Tage (geo:<Tag>:…, nur Metadaten, ohne Konto) ---- */
  const geo = { cells: [], lands: {}, tabs: {}, n: 0, reports: 0 }; try { const C = {}, from = day(now - 30 * 864e5);
    for (const k of await all(env.CACHE || kv, 'geo:', 20000)) { if (k.name.slice(4, 14) < from) continue; const m = k.metadata || {}; geo.reports++; if (m.c) geo.lands[m.c] = (geo.lands[m.c] || 0) + 1;
      for (const [key, v] of Object.entries(m.g || {})) { const [pos, tab] = key.split('|'), c = C[pos] = C[pos] || { n: 0, t: {} }; c.n += +v || 0; c.t[tab || '–'] = (c.t[tab || '–'] || 0) + (+v || 0); geo.tabs[tab || '–'] = (geo.tabs[tab || '–'] || 0) + (+v || 0); geo.n += +v || 0 } }
    geo.cells = Object.entries(C).map(([pos, c]) => { const [la, lo] = pos.split(',').map(Number); return { la, lo, n: c.n, t: c.t } }).sort((a, b) => b.n - a.n).slice(0, 1500) } catch (e) {}
  /* ---- Token-Verbrauch der KI-Funktionen (ai:<Tag>:…, lib/aiuse.js): je Tag (30 Tage), je Funktion und Modell, laufender Monat und gesamt ---- */
  const ai = { days: [], kinds: {}, models: {}, month: { n: 0, i: 0, o: 0 }, total: { n: 0, i: 0, o: 0 }, nousage: 0, mina: String(env.MINA || '') === 'on', bound: !!(env.AI && typeof env.AI.run === 'function') }; try { const D = {}, mo = new Date(now).toISOString().slice(0, 7);
    for (const k of await all(kv, 'ai:', 50000)) { const d = k.name.slice(3, 13), m = k.metadata || {}, i = +m.i || 0, o = +m.o || 0, x = D[d] = D[d] || { n: 0, i: 0, o: 0 }; x.n++; x.i += i; x.o += o; ai.total.n++; ai.total.i += i; ai.total.o += o; if (!m.u) ai.nousage++;
      if (d.slice(0, 7) === mo) { ai.month.n++; ai.month.i += i; ai.month.o += o } const K = ai.kinds[m.k || '?'] = ai.kinds[m.k || '?'] || { n: 0, i: 0, o: 0 }; K.n++; K.i += i; K.o += o; const M = ai.models[m.m || '?'] = ai.models[m.m || '?'] || { n: 0, i: 0, o: 0 }; M.n++; M.i += i; M.o += o }
    for (let j = 29; j >= 0; j--) { const d = day(now - j * 864e5); ai.days.push(Object.assign({ d }, D[d] || { n: 0, i: 0, o: 0 })) } } catch (e) {}
  /* ---- Bestand im Speicher: gespeicherte Fahrten, Live-Fahrten, Widgets, Mitteilungen, geteilte Fahrten, Nachrechnungen, Passwort-Anfragen ---- */
  const cnt = async pre => { try { return (await all(kv, pre, 5000)).length } catch (e) { return 0 } };
  const stock = { trips: await cnt('trip:'), rides: await cnt('trk:'), widgets: await cnt('wgc:'), push: await cnt('push:'), shares: await cnt('shrx:'), nach: await cnt('nach:'), resets: await cnt('rstq:') };
  /* ---- Fehler zusammengefasst: gleiche Meldung = eine Zeile mit Anzahl und betroffenen Konten ---- */
  const eg = {}; for (const e of ev.filter(isErr)) { const k = (e.k + ' ' + e.d).replace(/[0-9]{3,}/g, '#').slice(0, 140), g = eg[k] = eg[k] || { msg: k, c: catOf(e), n: 0, u: new Set(), last: 0 }; g.n++; g.u.add(e.email); if (e.t > g.last) g.last = e.t }
  log.groups = Object.values(eg).map(g => ({ msg: g.msg, c: g.c, n: g.n, users: g.u.size, last: g.last })).sort((a, b) => (a.c === 'app' ? 0 : 1) - (b.c === 'app' ? 0 : 1) || b.n - a.n).slice(0, 25);
  const tabsToday = {}; for (const e of ev) if (e.k === 'Reiter' && day(e.t) === d0) tabsToday[e.d] = (tabsToday[e.d] || 0) + 1; log.tabs = tabsToday;
  soon.sort((a, b) => a.until - b.until); const failed = subs.filter(s => s.fail || /SUSPEND|CANCEL|EXPIRED/i.test(s.st || ''));
  return J({ status, counts: { users: users.length, plans, kinds, week: users.filter(u => u.created > now - 7 * 864e5).length, today: regDay[d0] || 0 }, reg, last: users.slice(0, 15),
    lands, months, conv: { payers, real, pct: real ? Math.round(payers / real * 1000) / 10 : 0 }, act, usage, api, geo, ai, stock, todo: { soon: soon.slice(0, 20), stale: stale.slice(0, 20), failed },
    pay: { n: pays.length, total: sum(0), d30: sum(now - 30 * 864e5), d7: sum(now - 7 * 864e5), list: pays.slice(0, 25), mix }, subs: { n: subs.length, active: subs.filter(s => /ACTIVE/i.test(s.st || '')).length, list: subs, mix: subMix }, orders, bugs, fb, log },
    200, { 'cache-control': 'no-store' });
}
/* Fehlerliste quittieren: ab jetzt zeigt das Dashboard nur noch neue Fehler. Die Protokolle selbst bleiben (für Rückfragen der Nutzer) und laufen nach 30 Tagen von selbst ab. */
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; let b = {}; try { b = await ctx.request.json() } catch (e) {}
  if (b.act !== 'ack') return J({ error: true, reason: 'unbekannt' }, 400);
  const t = Date.now(); await DB(ctx.env).put('cfg:dash:ack', String(t)); return J({ ok: true, ack: t });
}
