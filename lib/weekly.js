import { DB, norm, rnd, pause, sendMail, mailReady, isAdmin, planOf, PLANS } from './auth.js';
/* Nutzungsstatistik und Wochenauswertung.
   Erfassung (statMerge, von /api/use): ein Tagessatz je Konto, Schlüssel sd:<Tag UTC>:<E-Mail>, Wert '1', alle Zahlen in den Metadaten (höchstens ~1 kB):
     a = {Funktion: Anzahl}, s = {Reiter: aktive Sekunden}, x = {Sitzungskennung: aktive Sekunden gesamt}, d = Gerät (h Handy, t Tablet, d Desktop), t = letzte Meldung.
   Nur Zählwerte und Dauern – keine Orte, kein Wetter, keine Fahrdaten. 62 Tage aufbewahrt; die Wochenzusammenfassung ohne Personenbezug (wk:<Montag>) 13 Monate.
   Auswertung (weeklyRun, vom täglichen Zeitplaner /api/cron/remind): einmal je Woche, Beleg wk:<Montag> verhindert Doppelversand. */
export const STAT_TTL = 62 * 86400, SUM_TTL = 400 * 86400, DAY = 864e5;
const day = ms => new Date(ms).toISOString().slice(0, 10);
const num = (v, max) => { v = Math.round(+v); return v > 0 && isFinite(v) ? Math.min(v, max) : 0 };
const cleanMap = (o, maxKeys, maxVal) => { const r = {}; let n = 0; if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (!/^[a-z0-9:_-]{1,24}$/i.test(k) || n >= maxKeys) continue; const v = num(o[k], maxVal); if (v) { r[k] = v; n++ } } return r };
async function metaOf(kv, key) {
  if (typeof kv.getWithMetadata === 'function') { const r = await kv.getWithMetadata(key); return r && r.value != null ? r.metadata || {} : null }
  const l = await kv.list({ prefix: key }); const k = l.keys.find(x => x.name === key); return k ? k.metadata || {} : null;
}
export async function statMerge(env, who, b, nowMs) {
  const kv = DB(env), key = 'sd:' + day(nowMs) + ':' + norm(who), old = (await metaOf(kv, key).catch(() => null)) || {};
  const a = Object.assign({}, old.a), s = Object.assign({}, old.s), x = Object.assign({}, old.x);
  const na = cleanMap(b.a, 24, 5000), ns = cleanMap(b.s, 24, 3600);
  for (const k in na) a[k] = Math.min(1e6, (a[k] || 0) + na[k]);
  for (const k in ns) s[k] = Math.min(86400, (s[k] || 0) + ns[k]);
  if (b.ss && typeof b.ss === 'object' && /^[a-z0-9]{2,8}$/i.test(String(b.ss.id || ''))) { const id = String(b.ss.id), sec = num(b.ss.sec, 86400); if (sec) { x[id] = Math.max(x[id] || 0, sec); const ids = Object.keys(x); while (ids.length > 12) delete x[ids.shift()] } }
  let m = { a, s, x, d: ['h', 't', 'd'].includes(b.dv) ? b.dv : old.d || '', t: nowMs };
  /* Metadaten sind auf 1024 Byte begrenzt: im Zweifel das Seltenste weglassen */
  while (JSON.stringify(m).length > 980) { const all = [...Object.entries(m.a).map(e => ['a', e[0], e[1]]), ...Object.entries(m.s).map(e => ['s', e[0], e[1]])].sort((p, q) => p[2] - q[2]); if (!all.length) break; delete m[all[0][0]][all[0][1]] }
  await kv.put(key, '1', { expirationTtl: STAT_TTL, metadata: m });
}

/* ---------- Auswertung ---------- */
const mondayOf = ms => { const d = new Date(ms), w = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - w) };
export const lastWeek = nowMs => { const to = mondayOf(nowMs); return { from: to - 7 * DAY, to } }; /* Montag 00:00 UTC bis (ohne) nächster Montag */
async function listAll(kv, prefix, cap) { const out = []; let cur, pages = 0; do { const r = await kv.list({ prefix, cursor: cur }); out.push(...r.keys); cur = r.list_complete ? null : r.cursor } while (cur && ++pages < (cap || 30)); return out }
export async function collect(env, from) {
  const kv = DB(env), rows = [];
  for (let i = 0; i < 7; i++) { const d = day(from + i * DAY); for (const k of await listAll(kv, 'sd:' + d + ':')) rows.push({ day: d, who: k.name.slice(14), m: k.metadata || {} }) }
  return rows;
}
export function sumRows(rows) {
  const users = {}, fn = {}, dev = { h: 0, t: 0, d: 0 }, ses = []; let total = 0;
  const F = k => fn[k] = fn[k] || { n: 0, u: new Set(), sec: 0 };
  for (const r of rows) {
    const U = users[r.who] = users[r.who] || { sec: 0, n: 0, ses: 0, days: new Set() }; U.days.add(r.day);
    for (const [k, v] of Object.entries(r.m.a || {})) { const f = F(k); f.n += v; f.u.add(r.who); U.n += v }
    for (const [k, v] of Object.entries(r.m.s || {})) { const f = F(k === 'app' ? 'app' : 'tab:' + k); f.sec += v; f.u.add(r.who); U.sec += v; total += v }
    for (const v of Object.values(r.m.x || {})) { ses.push(v); U.ses++ }
    if (dev[r.m.d] != null) dev[r.m.d]++;
  }
  ses.sort((a, b) => a - b); const med = ses.length ? (ses.length % 2 ? ses[(ses.length - 1) / 2] : (ses[ses.length / 2 - 1] + ses[ses.length / 2]) / 2) : 0;
  return { users, fn, dev, sessions: ses.length, total, median: Math.round(med) };
}
export const LABEL = { 'tab:region': 'Region', 'tab:alpen': 'Alpen', 'tab:weit': 'Weitfahrt', 'tab:eco': 'Eco', 'tab:gas': 'Gas', 'tab:nach': 'Nachrechnen', 'tab:wetter': 'Wetter', 'tab:lift': 'Lift', 'tab:live': 'Live', 'tab:fahrten': 'Meine Fahrten', 'tab:setup': 'Einstellungen', webcams: 'Webcams', widget: 'Widget', cockpit: 'Cockpit', beobachten: 'Beobachten', crew: 'Crew-Link', export: 'Export', teilen: 'Teilen', app: 'ohne Reiter' };
const label = k => LABEL[k] || k;
const dur = s => { s = Math.round(s); if (s < 60) return s + ' s'; const m = Math.round(s / 60); return m < 120 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const chg = (a, b) => b ? (a >= b ? '+' : '−') + Math.round(Math.abs(a - b) / b * 100) + ' %' : a ? 'neu' : '–';
const dd = ms => new Date(ms).toISOString().slice(8, 10) + '.' + new Date(ms).toISOString().slice(5, 7) + '.';

export async function buildReport(env, nowMs) {
  const kv = DB(env), W = lastWeek(nowMs), P = { from: W.from - 7 * DAY, to: W.from };
  const cur = sumRows(await collect(env, W.from)), prev = sumRows(await collect(env, P.from));
  /* Konten: Registrierungen der Woche, Pakete */
  let reg = 0, plans = { std: 0, pro: 0, full: 0 }, trial = 0, team = 0, total = 0, capped = false; const names = {};
  { let c, seen = 0; do { const l = await kv.list({ prefix: 'u:', cursor: c }); for (const k of l.keys) { if (seen++ >= 800) { capped = true; break } const u = await kv.get(k.name, { type: 'json' }).catch(() => null); if (!u || !u.email) continue; total++;
      if (u.created >= W.from && u.created < W.to) reg++; const p = planOf(env, u, u.email); plans[p] = (plans[p] || 0) + 1; if (u.trial && !u.team) trial++; if (u.team) team++; names[norm(u.email)] = [u.vorname, u.name].filter(Boolean).join(' ') }
    c = capped || l.list_complete ? null : l.cursor } while (c) }
  /* Wetterabrufe (Zähler je Meldung, 70 Tage) im Zeitraum */
  const wx = { om: 0, mb: 0, x: 0, h: 0 };
  for (const mo of new Set([new Date(W.from).toISOString().slice(0, 7), new Date(W.to - 1).toISOString().slice(0, 7)])) for (const k of await listAll(kv, 'use:' + mo + ':')) { const m = k.metadata || {}; if (m.t >= W.from && m.t < W.to) { wx.om += +m.om || 0; wx.mb += +m.mb || 0; wx.x += +m.x || 0; wx.h += +m.h || 0 } }
  /* Wetterdaten-Notfälle (omerr: höchstens 30 Einträge, 7 Tage) */
  const oe = ((await kv.get('omerr', { type: 'json' }).catch(() => null)) || []).filter(e => e && e.t >= W.from && e.t < W.to).length;
  const act = Object.keys(cur.users).length, actP = Object.keys(prev.users).length;
  const keys = [...new Set([...Object.keys(cur.fn), ...Object.keys(prev.fn)])].sort((a, b) => (cur.fn[b] ? cur.fn[b].n + cur.fn[b].sec / 60 : 0) - (cur.fn[a] ? cur.fn[a].n + cur.fn[a].sec / 60 : 0));
  const top = Object.entries(cur.users).sort((a, b) => b[1].sec - a[1].sec).slice(0, 10).map(([e, u]) => ({ e, name: names[e] || '', sec: u.sec, n: u.n, ses: u.ses, days: u.days.size }));
  const devT = cur.dev.h + cur.dev.t + cur.dev.d;
  const data = { von: day(W.from), bis: day(W.to - DAY), aktiv: act, aktivVorwoche: actP, neu: reg, konten: total, pakete: plans, test: trial, team, sitzungen: cur.sessions, sitzungenVorwoche: prev.sessions, sekunden: cur.total, sekundenVorwoche: prev.total, median: cur.median, geraet: cur.dev, wetter: wx, notfaelle: oe,
    funktionen: Object.fromEntries(keys.map(k => [k, { n: cur.fn[k] ? cur.fn[k].n : 0, u: cur.fn[k] ? cur.fn[k].u.size : 0, sec: cur.fn[k] ? cur.fn[k].sec : 0, nV: prev.fn[k] ? prev.fn[k].n : 0, secV: prev.fn[k] ? prev.fn[k].sec : 0 }])) };
  const zr = dd(W.from) + '–' + dd(W.to - DAY) + new Date(W.to - DAY).getUTCFullYear();
  /* Text */
  const L = ['Balloon Manager – Wochenauswertung ' + zr, '(Mo–So, Zeiten UTC)', '',
    'NUTZER: ' + act + ' aktiv (Vorwoche ' + actP + ', ' + chg(act, actP) + ') · ' + reg + ' neue Registrierungen · ' + total + ' Konten' + (capped ? ' (Liste gekürzt)' : ''),
    'PAKETE: Standard ' + (plans.std || 0) + ' · Pro ' + (plans.pro || 0) + ' · Voll ' + (plans.full || 0) + ' (davon Test ' + trial + ', Team ' + team + ')',
    'SITZUNGEN: ' + cur.sessions + ' (Vorwoche ' + prev.sessions + ', ' + chg(cur.sessions, prev.sessions) + ') · aktive Zeit gesamt ' + dur(cur.total) + ' (Vorwoche ' + dur(prev.total) + ', ' + chg(cur.total, prev.total) + ') · Median je Sitzung ' + dur(cur.median), '',
    'FUNKTIONEN (Anzahl · Nutzer · aktive Zeit · Vorwoche Anzahl / Zeit):'];
  for (const k of keys) { const f = data.funktionen[k]; L.push('  ' + label(k).padEnd(15) + String(f.n).padStart(5) + ' · ' + String(f.u).padStart(3) + ' Nutzer · ' + dur(f.sec).padStart(9) + ' · ' + f.nV + ' / ' + dur(f.secV)) }
  if (!keys.length) L.push('  (keine Nutzung erfasst)');
  L.push('', 'TOP 10 NUTZER NACH ZEIT:'); top.forEach((t, i) => L.push('  ' + (i + 1) + '. ' + (t.name ? t.name + ' <' + t.e + '>' : t.e) + ' · ' + dur(t.sec) + ' · ' + t.ses + ' Sitzungen · ' + t.days + ' Tage · ' + t.n + ' Aktionen'));
  if (!top.length) L.push('  –');
  L.push('', 'GERÄTE (Nutzer-Tage): ' + (devT ? 'Handy ' + cur.dev.h + ' · Tablet ' + cur.dev.t + ' · Desktop ' + cur.dev.d : 'noch keine Angaben'),
    'WETTERABRUFE beim Anbieter: Open-Meteo ' + wx.om + ' · meteoblue ' + wx.mb + ' · übrige ' + wx.x + ' · aus Speicher ' + wx.h,
    'FEHLER: ' + oe + ' Wetterdaten-Notfälle (Open-Meteo antwortete nicht)', '', 'Verwaltung: https://' + (env.SITE_HOST || 'dev.balloonmanager.com') + '/admin.html', 'Erfasst werden nur Zählwerte und Dauern angemeldeter Nutzer (keine Orte, Wetter- oder Fahrdaten).');
  /* HTML */
  const td = 'style="padding:4px 8px;border-bottom:1px solid #ddd;', th = 'style="padding:4px 8px;text-align:left;background:#e8eef6;';
  const tbl = (head, rows) => '<table style="border-collapse:collapse;font:13px Arial,sans-serif;margin:6px 0 14px"><tr>' + head.map(h => '<th ' + th + '">' + esc(h) + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map((c, i) => '<td ' + td + (i ? 'text-align:right;' : '') + '">' + esc(c) + '</td>').join('') + '</tr>').join('') + '</table>';
  const html = '<div style="font:14px Arial,sans-serif;color:#123"><h2 style="margin:0 0 4px">Balloon Manager – Wochenauswertung</h2><div style="color:#567">' + esc(zr) + ' (Mo–So, UTC)</div>' +
    '<h3>Nutzung</h3>' + tbl(['', 'Woche', 'Vorwoche', 'Veränderung'], [['Aktive Nutzer', act, actP, chg(act, actP)], ['Sitzungen', cur.sessions, prev.sessions, chg(cur.sessions, prev.sessions)], ['Aktive Zeit gesamt', dur(cur.total), dur(prev.total), chg(cur.total, prev.total)], ['Median je Sitzung', dur(cur.median), dur(prev.median || 0), '']]) +
    '<div>Neue Registrierungen: <b>' + reg + '</b> · Konten ' + total + (capped ? ' (gekürzt)' : '') + ' · Pakete: Standard ' + (plans.std || 0) + ', Pro ' + (plans.pro || 0) + ', Voll ' + (plans.full || 0) + ' (Test ' + trial + ', Team ' + team + ')</div>' +
    '<h3>Funktionen</h3>' + tbl(['Funktion', 'Anzahl', 'Nutzer', 'Aktive Zeit', 'Vorwoche Anzahl', 'Vorwoche Zeit'], keys.map(k => { const f = data.funktionen[k]; return [label(k), f.n, f.u, dur(f.sec), f.nV, dur(f.secV)] })) +
    '<h3>Top 10 Nutzer nach Zeit</h3>' + tbl(['Nutzer', 'Zeit', 'Sitzungen', 'Tage', 'Aktionen'], top.map(t => [(t.name ? t.name + ' · ' : '') + t.e, dur(t.sec), t.ses, t.days, t.n])) +
    '<div>Geräte (Nutzer-Tage): ' + (devT ? 'Handy ' + cur.dev.h + ' · Tablet ' + cur.dev.t + ' · Desktop ' + cur.dev.d : 'noch keine Angaben') + '</div><div>Wetterabrufe beim Anbieter: Open-Meteo ' + wx.om + ' · meteoblue ' + wx.mb + ' · übrige ' + wx.x + ' · aus Speicher ' + wx.h + '</div><div>Fehler: ' + oe + ' Wetterdaten-Notfälle</div>' +
    '<p style="color:#789;font-size:12px">Nur Zählwerte und Dauern angemeldeter Nutzer, keine Orte, Wetter- oder Fahrdaten. <a href="https://' + esc(env.SITE_HOST || 'dev.balloonmanager.com') + '/admin.html">Verwaltung</a></p></div>';
  return { subject: 'Balloon Manager – Wochenauswertung ' + zr, text: L.join('\n'), html, data, week: day(W.from) };
}
export const recipient = env => norm(env.NOTIFY_TO || String(env.ADMIN || 'david@strasmann.eu').split(/[,;\s]+/).filter(Boolean)[0]);
/* force: sofort schicken ohne Beleg (Testlink). Sonst: einmal je Woche – montags (UTC) oder wenn die letzte Auswertung ≥ 6,5 Tage her ist; Beleg wk:<Montag> mit Sperre gegen Doppelversand. */
export async function weeklyRun(env, nowMs, force) {
  if (!mailReady(env)) return { sent: false, why: 'Mail nicht eingerichtet' };
  const kv = DB(env), wk = day(lastWeek(nowMs).from);
  if (force) { const r = await buildReport(env, nowMs); return { sent: await sendMail(env, recipient(env), r.subject, r.text, r.html), week: wk } }
  const last = +(await kv.get('cron:weekly').catch(() => 0)) || 0;
  if (await kv.get('wk:' + wk)) return { sent: false, why: 'diese Woche schon verschickt', week: wk };
  if (!(new Date(nowMs).getUTCDay() === 1 || !last || nowMs - last >= 6.5 * DAY)) return { sent: false, why: 'noch nicht fällig' };
  const tok = 'claim-' + rnd(6); await kv.put('wk:' + wk, tok, { expirationTtl: 3600 }); await pause(); if ((await kv.get('wk:' + wk)) !== tok) return { sent: false, why: 'läuft schon' };
  let ok = false, r = null;
  try { r = await buildReport(env, nowMs); ok = await sendMail(env, recipient(env), r.subject, r.text, r.html) } catch (e) { ok = false }
  if (!ok) { await kv.delete('wk:' + wk).catch(() => {}); return { sent: false, why: 'Versand fehlgeschlagen', week: wk } }
  /* Beleg = Wochenzusammenfassung ohne Personenbezug, 13 Monate */
  await kv.put('wk:' + wk, JSON.stringify(r.data), { expirationTtl: SUM_TTL }); await kv.put('cron:weekly', String(nowMs), { expirationTtl: SUM_TTL });
  return { sent: true, week: wk };
}
