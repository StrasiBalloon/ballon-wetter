import { archDrop, bookList, actList } from './track.js';
import { showOf, displayName, incomplete } from './profile.js';
import { PLAN_CFG, DAYS_OF as PDAYS, priceOf, GRACE_DAYS, REMIND, plansPublic, priceFor, amtOk, introOk, introPct, introPrice, paidBefore, TRIAL_MAIL, CURS, curOk, curOfUser, curForLand } from './plans.js';
export { priceFor, amtOk, introOk, introPct, introPrice, paidBefore, CURS, curOk, curOfUser, curForLand };
/* Balloon Manager – Konto: Registrierung, Anmeldung, Sitzung, Tarife (Cloudflare Pages Functions).
   Nutzer liegen im KV (USERS, sonst CACHE) unter u:<email>. Passwörter: PBKDF2-SHA256 mit eigenem Salz – nie im Klartext gespeichert.
   Sitzung: signiertes Cookie (HMAC-SHA256). Der Signierschlüssel kommt aus SESSION_SECRET oder wird einmal zufällig erzeugt und im KV abgelegt.
   Die Anmeldung ist nur aktiv, wenn AUTH=on gesetzt ist oder die Seite unter einer DEV-Adresse läuft – sonst bleibt alles wie bisher (Cloudflare Access). */
/* Frist für Abrufe bei Anbietern (B-03): Resend, PayPal – ohne Frist hängt die Anfrage bis zum Abbruch durch Cloudflare */
export const tSig = ms => typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {};
export const J = (o, s, h) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, h || {}) });
export const DB = env => env.USERS || env.CACHE;
export const norm = m => String(m || '').trim().toLowerCase();
export const okMail = m => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(m) && m.length < 200;
export const isAdmin = (env, m) => String(env.ADMIN || 'david@strasmann.eu').toLowerCase().split(/[,;\s]+/).filter(Boolean).includes(norm(m));
/* meteoblue-Berechtigung (Credits kosten Geld, Stand 16.12.2026: nur der Admin). Das Konto trägt das Feld mb:true, oder das Paket hat in lib/plans.js mb:true
   (heute bei keinem gesetzt – das Abo-Modell schaltet es später dort oder am Konto). Alle anderen: 0 meteoblue-Abrufe über den Server-Schlüssel. */
export const mbOf = (env, u, email) => !!email && (isAdmin(env, email) || !!(u && u.mb === true) || !!(PLAN_CFG[planOf(env, u, email)] && PLAN_CFG[planOf(env, u, email)].mb === true));
export async function mbAllowed(env, email) { if (!email) return false; if (isAdmin(env, email)) return true; const u = await getUser(env, email).catch(() => null); return mbOf(env, u, email) }
export const enabled = (env, url) => { const a = String(env.AUTH || '').toLowerCase(); if (a === 'off') return false; if (a === 'on') return true; const h = new URL(url).hostname; return /^dev\.balloonmanager\.com$|^dev\.ballon-wetter\.pages\.dev$|^localhost$/.test(h) };

/* Pakete: Startwiese (std, gratis), Aufwind (pro), Höhenflug (full) – Namen, Preise und Reiter stehen in lib/plans.js (eine Stelle).
   Monat (30 Tage) oder Jahr (365 Tage), feste Preise je Währung (CHF, EUR, USD). Nach der Registrierung läuft Höhenflug TRIAL_DAYS Tage gratis. */
export const PLANS = { std: { name: PLAN_CFG.std.name.de, tabs: PLAN_CFG.std.tabs }, pro: { name: PLAN_CFG.pro.name.de, tabs: PLAN_CFG.pro.tabs }, full: { name: PLAN_CFG.full.name.de, tabs: null } };
export const prices = (env, cur) => ({ pro: { m: priceOf(env, 'pro', 'm', cur), y: priceOf(env, 'pro', 'y', cur) }, full: { m: priceOf(env, 'full', 'm', cur), y: priceOf(env, 'full', 'y', cur) } });
export const pricesAll = env => Object.fromEntries(CURS.map(c => [c, prices(env, c)]));
export const DAYS_OF = PDAYS;
export { plansPublic };
export const trialDays = env => env.TRIAL_DAYS != null && env.TRIAL_DAYS !== '' ? Math.max(0, +env.TRIAL_DAYS || 0) : 30;
export const payEmail = env => String(env.PAYPAL_EMAIL || 'david@strasmann.eu').toLowerCase();
/* Zwei Kreise: «Team» (Blaser Ballooning Team: eigenes Konto, immer alles, kostenlos, ohne Ablauf) und «Registriert» (Testphase, danach Tarifwahl).
   Team wird, wer mit einer Adresse aus der Team-Liste (cfg:team, pflegt der Admin) registriert – oder wen der Admin in der Verwaltung von Hand zuteilt. */
export const teamList = async env => ((await DB(env).get('cfg:team', { type: 'json' }).catch(() => null)) || []).map(norm);
/* Team-Liste: einzelne Adressen («mail») oder ganze Domains als @firma.ch («dom»). Bei einer Domain zählt die Zuteilung erst,
   wenn die Person den Link aus der Bestätigungs-Mail geöffnet hat UND dabei mit diesem Konto angemeldet ist – sonst könnte sich jeder mit einer erfundenen Adresse der Domain eintragen. */
export const teamMatch = (list, email) => list.includes(email) ? 'mail' : list.includes('@' + String(email).split('@')[1]) ? 'dom' : '';
export async function teamAsk(env, u, origin) {
  const tok = rnd(32); await DB(env).put('tc:' + await sha(tok), JSON.stringify({ email: u.email, t: Date.now() }), { expirationTtl: 7 * 86400 });
  return await sendMail(env, u.email, 'Balloon Manager – Team-Zugang bestätigen', 'Hallo ' + (u.vorname || '') + '\n\ndeine E-Mail-Adresse gehört zu einer Domain des Blaser Ballooning Teams. Bestätige sie, dann ist für dich alles frei – kostenlos und ohne Ablauf.\n\n1. Bei Balloon Manager anmelden (falls du es nicht schon bist)\n2. Diesen Link öffnen (7 Tage gültig):\n\n' + origin + '/team.html#' + tok + '\n\nWenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren.\n\nBalloon Manager');
}
/* Live-Tracking («Fahrt verfolgen»): Zugang gibt der Haken in der Verwaltung (u.track). Ein ausdrücklich gesetztes u.track === false gilt zuerst;
   ohne Haken zählt die Startliste TRACK_USERS (kommagetrennt, Standard nur der Betreiber – so sperrt er sich nicht aus). Admin oder Team allein geben keinen Zugang.
   Wer nicht angemeldet ist, sieht eine Fahrt nur über ihren Ansichts-Link (functions/api/track/view.js). */
/* Live-Tracking: der Betreiber (ADMIN) hat immer Zugang – auch wenn TRACK_USERS in Cloudflare nur andere Adressen nennt oder sein eigener Haken fehlt.
   TRACK_USERS ergänzt die Startliste (ersetzt sie nicht). Sonst entscheidet der Haken im Admin-Bereich (u.track). */
export const trackUsers = env => [...new Set(String(env.ADMIN || 'david@strasmann.eu').split(/[,;\s]+/).concat(String(env.TRACK_USERS || '').split(/[,;\s]+/)).map(norm).filter(Boolean))];
export const trackOf = (env, email, u) => { if (!email) return false; if (isAdmin(env, email)) return true; if (u && u.track === false) return false; if (u && u.track === true) return true; if (trackUsers(env).includes(norm(email))) return true; return !!u && planOf(env, u, email) === 'full' }
/* Wer sieht wessen Live-Fahrt und Planung (S-03, Entscheid David 12.12.2026): die eigenen immer; Admin und Team (u.team) alle;
   sonst nur Piloten aus «Meine Piloten» (u.follow) – und das nur ausserhalb der Testphase (Testkonten sehen keine fremden Fahrten).
   Ohne Konto: eine einzelne Fahrt über ihren Ansichts-Link (view.js). → Funktion owner => true/false */
export const trialOnly = (env, email, u) => !!u && !!u.trial && !u.team && !isAdmin(env, email) && u.track !== true && !trackUsers(env).includes(norm(email));
export function seeOf(env, email, u) {
  const every = isAdmin(env, email) || !!(u && u.team), fol = new Set(trialOnly(env, email, u) ? [] : ((u && u.follow) || []).map(norm));
  return owner => owner === email || every || fol.has(owner);
}
export async function trackOk(env, email, u) { if (!email) return false; if (u === undefined) u = await getUser(env, email).catch(() => null); return trackOf(env, email, u) }
/* Paket jetzt: bezahlt bis u.until, danach noch GRACE_DAYS Tage kulant (nicht in der Testphase), dann automatisch Startwiese – Daten und Fahrten bleiben */
export const planOf = (env, u, email) => isAdmin(env, email) || (u && u.team) ? 'full' : (u && PLANS[u.plan] && u.until > Date.now() - (u.trial ? 0 : GRACE_DAYS * 864e5) ? u.plan : 'std');
/* Verlängerung fällig? → { left (Tage, negativ = in der Frist), grace, per } oder null */
export function renewOf(env, u, email) { if (!u || isAdmin(env, email) || u.team || u.trial || u.plan === 'std' || !PLANS[u.plan] || !u.until) return null; const left = Math.ceil((u.until - Date.now()) / 864e5), per = u.per === 'm' ? 'm' : 'y', first = REMIND[per][0];
  if (left > first || left < -GRACE_DAYS) return null; return { left, grace: left <= 0, per, until: u.until } }
export const pub = (env, u, email) => { const plan = planOf(env, u, email); return { email, vorname: u ? u.vorname : '', name: u ? u.name : '', tel: u ? u.tel || '' : '', ort: u ? u.ort || '' : '', plz: u ? u.plz || '' : '', land: u ? u.land || '' : '', strasse: u ? u.strasse || '' : '', uname: u ? u.unameDisp || u.uname || '' : '', unameAt: u ? u.unameAt || 0 : 0, show: u ? showOf(u) : 'name', shown: u ? displayName(u) : '', incomplete: incomplete(u), renew: renewOf(env, u, email), plans: { std: { name: PLANS.std.name, tabs: PLANS.std.tabs }, pro: { name: PLANS.pro.name, tabs: PLANS.pro.tabs }, full: { name: PLANS.full.name, tabs: null } }, per: u && u.per === 'm' ? 'm' : 'y', mails: !(u && u.mails === false), plan, planName: PLANS[plan].name, tabs: PLANS[plan].tabs, until: u ? u.until || 0 : 0, verify: !!(u && u.ver === false), team: !!(u && u.team), teamWait: !!(u && u.teamWait && !u.team), trial: !!(u && !u.team && u.trial && plan !== 'std'), admin: isAdmin(env, email), cur: curOfUser(u), curs: CURS, prices: prices(env, curOfUser(u)), pricesAll: pricesAll(env),
  /* Willkommensrabatt fürs erste Jahr (nur ohne frühere Zahlung) und ob je bezahlt wurde – für Upgrade-Frage und Tarifseite */
  intro: u && !isAdmin(env, email) && introOk(env, u) ? Object.assign({ pct: introPct(env), pro: introPrice(env, 'pro', curOfUser(u)), full: introPrice(env, 'full', curOfUser(u)) }, { cur: Object.fromEntries(CURS.map(c => [c, { pro: introPrice(env, 'pro', c), full: introPrice(env, 'full', c) }])) }) : null, paid: paidBefore(u), trialUntil: u && u.trial && !u.team ? u.until || 0 : 0,
  /* PayPal-Abo (lib/ppsub.js): Status, Paket, Laufzeit und nächste Abbuchung – für die Tarifseite */
  sub: u && u.sub && u.sub.id ? { st: u.sub.st, plan: u.sub.plan, per: u.sub.per, cur: u.sub.cur, amt: u.sub.amt, next: u.sub.next || 0 } : null } };
/* Tarif buchen: gleicher bezahlter Tarif verlängert, sonst (Wechsel oder Testphase) läuft die Zeit ab heute */
export function grant(u, plan, days, rec) {
  const now = rec && +rec.at > 0 ? +rec.at : Date.now(); if (rec && (rec.per === 'm' || rec.per === 'y')) u.per = rec.per; else if (days) u.per = days < 100 ? 'm' : 'y'; delete u.rem;
  const base = u.plan === plan && !u.trial ? Math.max(now, u.until || 0) : now;
  u.until = base + days * 864e5; u.plan = plan; u.trial = false;
  /* base = Stand, auf den die Tage gerechnet wurden – damit lässt sich die Laufzeit aus allen Belegen nachrechnen (payChain) */
  (u.pays = u.pays || []).push(Object.assign({ at: now, plan, days }, rec || {}, { base }));
  return u;
}
/* Laufzeit aus der Kette aller Belege (G-S-05): je Beleg zählen seine Tage ab max(eigener Ausgangsstand, Ende des vorigen Belegs gleichen Pakets).
   Zwei gleichzeitige Zahlungen haben denselben Ausgangsstand – die Kette zählt trotzdem beide. Ein Paketwechsel beginnt neu (wie grant),
   eine Rücksetzung auf Startwiese (plan 'std') beendet die Kette. Ältere Belege ohne base sind schon im base der späteren enthalten. */
/* G2-15: dieselbe PayPal-Zahlung kommt über Capture (Beleg = Bestellnummer) und IPN (Beleg = Capture-ID) – Dublette über die Capture-ID erkennen */
export const capOf = p => p && p.cap ? String(p.cap).replace(/[^A-Z0-9]/gi, '').toUpperCase() : '';
export function payChain(pays) {
  const seen = new Set(), L = (pays || []).filter(p => p && p.base != null && isFinite(+p.base) && +p.days >= 0).filter(p => { const k = capOf(p) ? 'cap:' + capOf(p) : ikey(p); if (seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => (a.at - b.at) || String(a.id).localeCompare(String(b.id)));
  let cur = null, plan = null; for (const e of L) { if (e.plan === 'std') { cur = 0; plan = 'std'; continue } const start = cur != null && e.plan === plan ? Math.max(+e.base, cur) : +e.base; cur = start + e.days * 864e5; plan = e.plan }
  return plan ? { until: cur, plan } : null;
}
/* nur verlängern, nie kürzen: ergibt die Kette eine spätere Laufzeit als gespeichert, gilt die Kette → true, wenn geändert */
export function fixUntil(u) { const c = payChain(u && u.pays); if (!c || c.plan === 'std' || !PLANS[c.plan] || !(c.until > (u.until || 0))) return false; u.until = c.until; u.plan = c.plan; u.trial = false; return true }
/* Admin setzt auf Startwiese zurück – mit Beleg, damit die Nachrechnung die Rücksetzung respektiert */
export function resetStd(u) { const now = Date.now(); u.plan = 'std'; u.until = 0; u.trial = false; (u.pays = u.pays || []).push({ at: now, plan: 'std', days: 0, base: 0, id: 'reset-' + now }); return u }
/* Gutschrift einer Zahlung (PayPal, Twint/Admin): zuerst ein eigener Beleg je Konto (paid:<email>:<Vorgang>, ohne Ablauf), dann ins Konto.
   Geht die Gutschrift im Konto durch gleichzeitiges Schreiben doch verloren, trägt payFix sie aus dem Beleg nach (idempotent über die Vorgangsnummer). */
export async function credit(env, email, plan, days, rec) {
  email = norm(email); const at = Date.now(), r = Object.assign({ at }, rec || {}), id = String(r.id || at);
  await DB(env).put('paid:' + email + ':' + id, JSON.stringify({ plan, days, rec: r }));
  const u = await getUser(env, email); if (!u) return null;
  if (!(u.pays || []).some(p => p && (String(p.id) === id || (capOf(r) && capOf(p) === capOf(r))))) { grant(u, plan, days, r); await putUser(env, u) }
  return u;
}
export async function payFix(env, u) {
  if (!u || !u.email) return u; let cur, todo = [];
  const have = new Set((u.pays || []).map(p => p && String(p.id)));
  do { const l = await DB(env).list({ prefix: 'paid:' + u.email + ':', cursor: cur }); for (const k of l.keys) { const id = k.name.slice(('paid:' + u.email + ':').length); if (!have.has(id)) { const x = await DB(env).get(k.name, { type: 'json' }).catch(() => null); if (x && x.plan) todo.push(x) } } cur = l.list_complete ? null : l.cursor } while (cur);
  todo.sort((a, b) => a.rec.at - b.rec.at); const caps = new Set((u.pays || []).map(capOf).filter(Boolean)); todo = todo.filter(x => { const c = capOf(x.rec); if (!c) return true; if (caps.has(c)) return false; caps.add(c); return true }); for (const x of todo) grant(u, x.plan, x.days, x.rec);
  const fixed = fixUntil(u); if (!todo.length && !fixed) return u;
  await putUser(env, u); await logEv(env, u.email, todo.length ? 'Zahlung nachgetragen' : 'Laufzeit aus Belegen nachgerechnet', todo.map(x => x.rec.id).join(', ')); return u;
}

const enc = new TextEncoder();
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
const hex = a => [...new Uint8Array(a)].map(x => x.toString(16).padStart(2, '0')).join('');
export const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n || 32)));
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const ITER = 20000;
export async function hashPw(pw, salt, iter) {
  salt = salt ? ub64(salt) : crypto.getRandomValues(new Uint8Array(16)); iter = iter || ITER;
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256);
  return { s: b64(salt), h: b64(bits), i: iter };
}
export async function checkPw(pw, rec) { if (!rec || !rec.s) return false; const x = await hashPw(pw, rec.s, rec.i); return x.h === rec.h }
export const pwOk = pw => typeof pw === 'string' && pw.length >= 8 && pw.length <= 200;

let SEC = null;
async function secret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (SEC) return SEC;
  let s = await DB(env).get('cfg:secret');
  if (!s) { s = rnd(48); await DB(env).put('cfg:secret', s) }
  return SEC = s;
}
async function hmac(env, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(await secret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(msg))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const DAYS = 30;
/* Im Cookie steht zusätzlich der Passwort-Stand (pv): nach einem Passwortwechsel gelten alte Sitzungen nicht mehr. */
export async function makeCookie(env, u) {
  const exp = Date.now() + DAYS * 864e5, body = b64u(u.email) + '.' + exp + '.' + (u.pv || 0);
  return 'bm_s=' + body + '.' + await hmac(env, body) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + DAYS * 86400;
}
export const clearCookie = 'bm_s=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
/* → { email, u } oder null */
export async function session(request, env) {
  if (!DB(env)) return null;
  const c = (request.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith('bm_s='));
  if (!c) return null;
  const v = c.slice(5), i = v.lastIndexOf('.'), body = v.slice(0, i), sig = v.slice(i + 1), p = body.split('.');
  if (p.length !== 3 || !(+p[1] > Date.now())) return null;
  if (await hmac(env, body) !== sig) return null;
  let email; try { email = norm(ub64u(p[0])) } catch (e) { return null }
  const u = await getUser(env, email);
  if (!u || String(u.pv || 0) !== p[2]) return null;
  return { email, u };
}
/* Konto lesen und schreiben, ohne gleichzeitige Änderungen zu verlieren (S-04). KV kennt keine Transaktionen, darum:
   getUser merkt sich den gelesenen Stand (unsichtbar, wird nicht gespeichert). putUser liest vor dem Schreiben neu und mischt nur ein,
   was dieser Schreiber gegenüber seinem gelesenen Stand geändert hat (Dreiweg-Mischen): Felder, die er nicht angefasst hat, kommen aus dem neuen Stand;
   Listen werden um seine Zu- und Abgänge ergänzt (Favoriten), Zahlungen (pays) zusammengeführt. Dann Schreiben mit Schreibmarke (_w),
   Nachlesen, und wenn inzwischen jemand anders geschrieben hat: nochmals mischen (höchstens 4 Versuche).
   Ein inzwischen gelöschtes Konto wird nicht wiederbelebt. Neue Konten (ohne gelesenen Stand) werden direkt angelegt.
   Restrisiko: Schreiben aus zwei Rechenzentren innerhalb des KV-Kantencaches (bis ~60 s) kann ein Nachlesen täuschen. */
export async function getUser(env, email) { const u = await DB(env).get('u:' + norm(email), { type: 'json' }); if (u && typeof u === 'object') Object.defineProperty(u, '__base', { value: JSON.stringify(u), writable: true, configurable: true, enumerable: false }); return u }
const jeq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const pause = () => new Promise(r => setTimeout(r, 15 + Math.floor(Math.random() * 35)));
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
/* Zahlungen mit Vorgangsnummer zählen je Nummer einmal (dieselbe Zahlung von zwei Wegen gemeldet); Gutschriften von Hand («manuell») je Zeitpunkt */
const ikey = x => isObj(x) ? (x.id && x.id !== 'manuell' ? JSON.stringify(['id', x.id]) : JSON.stringify([x.id, x.at, x.plan])) : JSON.stringify(x);
export function merge3(base, mine, fresh) {
  if (jeq(mine, base)) return fresh;
  if (jeq(fresh, base) || fresh === undefined && base === undefined) return mine;
  if (isObj(mine) && isObj(fresh) && (base === undefined || isObj(base))) {
    const b = base || {}, out = {};
    for (const k of new Set([...Object.keys(fresh), ...Object.keys(mine), ...Object.keys(b)])) { const v = merge3(b[k], mine[k], fresh[k]); if (v !== undefined) out[k] = v }
    return out }
  if (Array.isArray(mine) && Array.isArray(fresh) && (base === undefined || Array.isArray(base))) {
    const B = new Set((base || []).map(ikey)), M = new Set(mine.map(ikey)), gone = new Set([...B].filter(k => !M.has(k)));
    const out = fresh.filter(x => !gone.has(ikey(x))), have = new Set(out.map(ikey));
    for (const x of mine) if (!B.has(ikey(x)) && !have.has(ikey(x))) { out.push(x); have.add(ikey(x)) }
    return out }
  return mine;
}
export async function putUser(env, u) {
  const kv = DB(env), key = 'u:' + norm(u.email), strip = o => { const x = Object.assign({}, o); delete x._w; return x };
  if (!u.__base) { await kv.put(key, JSON.stringify(u)); return u }
  const base = strip(JSON.parse(u.__base)), mine = strip(JSON.parse(JSON.stringify(u)));
  let m = null, seen = 0;
  for (let i = 0; i < 8; i++) {
    const fresh = await kv.get(key, { type: 'json' }); if (!fresh) return null;
    m = JSON.parse(JSON.stringify(merge3(base, mine, strip(fresh)))); fixUntil(m);
    /* eigene Änderungen schon im gespeicherten Stand? Dann nach kurzer, zufälliger Pause ein zweites Mal prüfen (ein anderer Schreiber könnte gerade einen älteren Stand zurückschreiben) */
    if (jeq(m, strip(fresh))) { m = fresh; if (++seen >= 2) break; await pause(); continue }
    seen = 0; m._w = rnd(6); await kv.put(key, JSON.stringify(m));
  }
  for (const k of Object.keys(u)) if (!(k in m)) delete u[k]; Object.assign(u, m); u.__base = JSON.stringify(m); return u;
}
export async function body(request) { try { return await request.json() } catch (e) { return {} } }

/* E-Mail-Bestätigung: Konten mit ver === false sind angelegt, aber gesperrt, bis der Link aus der Mail geöffnet wurde (3 Tage gültig).
   Ältere Konten ohne das Feld und Konten aus Zeiten ohne E-Mail-Versand gelten als bestätigt. */
export async function verAsk(env, u, origin) {
  const tok = rnd(32); await DB(env).put('ev:' + await sha(tok), JSON.stringify({ email: u.email, t: Date.now() }), { expirationTtl: 3 * 86400 });
  return await sendMail(env, u.email, 'Balloon Manager – E-Mail-Adresse bestätigen', 'Hallo ' + (u.vorname || '') + '\n\nwillkommen bei Balloon Manager. Bestätige bitte deine E-Mail-Adresse, dann ist dein Konto freigeschaltet (Link 3 Tage gültig):\n\n' + origin + '/verify.html#' + tok + '\n\nWenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren – das Konto bleibt gesperrt.\n\nBalloon Manager');
}
/* Konto mit allem, was dazugehört, löschen: Konto, gespeicherte Fahrten, Live-Tracking-Fahrten, Nachrechnungen, Protokoll, Fehlerberichte, offene Bestellungen und Links.
   Bestätigte Zahlungen (pay:<Vorgang>) bleiben als Beleg. */
export async function wipeUser(env, email) {
  email = norm(email); const kv = DB(env); let n = 0;
  await kv.delete('pref:' + email); n++;
  /* Widget (lib/widget.js): Einstellungen, Schlüssel-Hash und vorberechnete Ampeln */
  { const w = await kv.get('wgc:' + email, { type: 'json' }).catch(() => null); if (w) for (const h of new Set([w.kh].concat((w.khs || []).map(x => x && x.h)).filter(Boolean))) await kv.delete('wgk:' + h); await kv.delete('wgc:' + email); await kv.delete('wgd:' + email); n++ }
  /* geteilte Fahrten: Index shrx:<E-Mail>:<Kennung> → Momentaufnahme shr:<Kennung> mitlöschen */
  { let cur; do { const l = await kv.list({ prefix: 'shrx:' + email + ':', cursor: cur }); for (const k of l.keys) { await kv.delete('shr:' + k.name.split(':').pop()); await kv.delete(k.name); n += 2 } cur = l.list_complete ? null : l.cursor } while (cur) }
  for (const p of ['trip:' + email + ':', 'tripk:' + email + ':', 'wxs:' + email + ':', 'nach:' + email + ':', 'log:' + email + ':', 'prefold:' + email + ':', 'paid:' + email + ':', 'fbn:' + email + ':']) { let cur; do { const l = await kv.list({ prefix: p, cursor: cur }); for (const k of l.keys) { await kv.delete(k.name); n++ } cur = l.list_complete ? null : l.cursor } while (cur) }
  /* Fehlerberichte, Bestellungen und Live-Fahrten ohne Voll-Scan (S-10): der Eigentümer steht in den Metadaten (e bzw. o), die Liste liefert sie blätternd mit.
     Nur ältere Einträge ohne Metadaten werden einzeln gelesen – höchstens LEGACY Stück je Aufruf (Grenze ~1000 KV-Zugriffe); eigene Fahrten
     findet die Löschung zuerst direkt über Fahrtenbuch und Aktiv-Index. Nicht archivierte Fahrten laufen ohnehin 30 Tage nach der Landung ab. */
  let legacy = 300; const own = async (k, key) => { if (k.metadata && (k.metadata.e || k.metadata.o)) return (k.metadata.e || k.metadata.o) === email; if (legacy <= 0) return false; legacy--; const r = await kv.get(k.name, { type: 'json' }).catch(() => null); return !!r && (r[key] || r.email) === email };
  for (const p of ['bug:', 'ord:', 'fb:']) { let cur; do { const l = await kv.list({ prefix: p, cursor: cur }); for (const k of l.keys) if (await own(k, 'email')) { await kv.delete(k.name); n++ } cur = l.list_complete ? null : l.cursor } while (cur) }
  const dropRide = async id => { const r = await kv.get('trk:' + id, { type: 'json' }).catch(() => null); if (!r || r.owner !== email) return; await archDrop(kv, r); let c2; do { const b = await kv.list({ prefix: 'trkb:' + id + ':', cursor: c2 }); for (const x of b.keys) { await kv.delete(x.name); n++ } c2 = b.list_complete ? null : b.cursor } while (c2); await kv.delete('trka:' + id); await kv.delete('trk:' + id); n++ };
  for (const id of new Set([...(await bookList(kv, email)), ...(await actList(kv)).filter(x => x.o === email).map(x => x.id)])) await dropRide(id);
  { let cur; do { const l = await kv.list({ prefix: 'trk:', cursor: cur }); for (const k of l.keys) if (await own(k, 'owner')) await dropRide(k.name.slice(4)); cur = l.list_complete ? null : l.cursor } while (cur) }
  /* Indizes des Live-Trackings: Namensindex, Favoriten (fol:), Fahrtenbuch, aktive Fahrten */
  { const u = await kv.get('u:' + email, { type: 'json' }).catch(() => null), px = await kv.get('pidx', { type: 'json' }).catch(() => null);
    if (px) await kv.put('pidx', JSON.stringify(px.filter(x => x.e !== email)));
    for (const p of (u && u.follow) || []) { const L = await kv.get('fol:' + p, { type: 'json' }).catch(() => null); if (L) await kv.put('fol:' + p, JSON.stringify(L.filter(e => e !== email))) }
    const act = await kv.get('tidx:act', { type: 'json' }).catch(() => null); if (act) await kv.put('tidx:act', JSON.stringify(act.filter(x => x.o !== email)));
    await kv.delete('fol:' + email); await kv.delete('tidx:book:' + email) }
  { const u0 = await kv.get('u:' + email, { type: 'json' }).catch(() => null); if (u0 && u0.uname && (await kv.get('uname:' + u0.uname)) === email) await kv.delete('uname:' + u0.uname) }
  /* Nutzungszähler (use:<Monat>:<E-Mail>:…, 70 Tage), Abrufzähler (rl:, rlc:), Mail-Belege (rmail:) und Tageszähler (nachday:) tragen die Adresse im Schlüssel (B-08) */
  { const m0 = new Date(), mons = [0, 1, 2, 3].map(i => new Date(Date.UTC(m0.getUTCFullYear(), m0.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
    for (const p of mons.map(m => 'use:' + m + ':' + email + ':').concat(['rmail:' + email + ':', 'nachday:' + email + ':'])) { let cur; do { const l = await kv.list({ prefix: p, cursor: cur }); for (const k of l.keys) { await kv.delete(k.name); n++ } cur = l.list_complete ? null : l.cursor } while (cur) } }
  /* Nutzungsstatistik: Tagessätze sd:<Tag>:<E-Mail> (62 Tage) */
  for (let i = 0; i < 63; i++) await kv.delete('sd:' + new Date(Date.now() - i * 864e5).toISOString().slice(0, 10) + ':' + email);
  for (const k of ['rl:' + email, 'rlc:' + email]) await kv.delete(k);
  for (const k of ['u:' + email, 'push:' + email, 'pushstale:' + email, 'rstq:' + email, 'try:in:' + email, 'try:fg:' + email, 'try:tc:' + email, 'try:bug:' + email, 'try:ev:' + email, 'try:del:' + email]) await kv.delete(k);
  return n;
}

/* Nutzer-Protokoll: jeder Eintrag ein eigener kleiner Schlüssel (log:<email>:<Tag>:<Zeit>), 30 Tage aufbewahrt. logEv = einzelner Eintrag vom Server. */
export async function logPut(env, email, ev) { try { const now = Date.now(); await DB(env).put('log:' + norm(email) + ':' + new Date(now).toISOString().slice(0, 10) + ':' + now.toString(36) + rnd(2), JSON.stringify(ev), { expirationTtl: 30 * 86400 }) } catch (e) {} }
export const logEv = (env, email, k, d) => logPut(env, email, [{ t: Date.now(), k: String(k).slice(0, 40), d: String(d || '').slice(0, 240), s: 1 }]);

/* Fehlversuche bremsen: höchstens 8 je Schlüssel in 15 Minuten */
export async function tooMany(env, key, max) {
  const k = 'try:' + key, now = Date.now(); let a = ((await DB(env).get(k, { type: 'json' }).catch(() => null)) || []).filter(t => now - t < 900000);
  if (a.length >= (max || 8)) return true;
  a.push(now); await DB(env).put(k, JSON.stringify(a), { expirationTtl: 900 }).catch(() => {}); return false;
}

/* E-Mail-Versand (Passwort zurücksetzen) über Resend, sobald RESEND_KEY und MAIL_FROM hinterlegt sind */
export const mailReady = env => !!(env.RESEND_KEY && env.MAIL_FROM);
export async function sendMail(env, to, subject, text, html) {
  if (!mailReady(env)) return false;
  try { const r = await fetch('https://api.resend.com/emails', Object.assign({ method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ from: env.MAIL_FROM, to: [to], subject, text }, html ? { html } : {})) }, tSig(10000))); return r.ok } catch (e) { return false }
}

/* Hinweis an den Betreiber (neue Registrierung, ausgelöste Bestellung, bestätigte Zahlung). Geht an NOTIFY_TO, sonst an die erste Admin-Adresse.
   Schlägt der Versand fehl oder ist er nicht eingerichtet, läuft alles normal weiter. */
export async function notify(env, subject, lines) {
  try { const to = norm(env.NOTIFY_TO || String(env.ADMIN || 'david@strasmann.eu').split(/[,;\s]+/).filter(Boolean)[0]); return await sendMail(env, to, 'Balloon Manager – ' + subject, lines.filter(Boolean).join('\n') + '\n\nVerwaltung: https://' + (env.SITE_HOST || 'dev.balloonmanager.com') + '/admin.html') } catch (e) { return false }
}

/* PayPal REST (Orders v2). PAYPAL_ENV=sandbox für Tests, sonst live. */
export const ppReady = env => !!(env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET);
export const ppBase = env => env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
export async function ppToken(env) {
  if (!ppReady(env)) throw new Error('PayPal ist auf dem Server noch nicht eingerichtet');
  const r = await fetch(ppBase(env) + '/v1/oauth2/token', { method: 'POST', headers: { authorization: 'Basic ' + btoa(env.PAYPAL_CLIENT_ID + ':' + env.PAYPAL_SECRET), 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials', ...tSig(15000) });
  const j = await r.json(); if (!j.access_token) throw new Error('PayPal-Anmeldung fehlgeschlagen'); return j.access_token;
}

/* Cloudflare Access: E-Mail des angemeldeten Nutzers aus dem von Access signierten Nachweis (Kopf Cf-Access-Jwt-Assertion oder Cookie CF_Authorization).
   Die Signatur wird mit den öffentlichen Schlüsseln des eigenen Access-Teams geprüft – ein selbst gebastelter Nachweis zählt nicht.
   Nötig, weil Access auf eigenen Adressen (www/dev.balloonmanager.com) den Kopf mit der E-Mail nicht immer mitschickt.
   Einstellungen (Cloudflare Pages → Variablen): ACCESS_TEAM = Team-Domain (Standard square-surf-3457.cloudflareaccess.com),
   ACCESS_AUD = «Application Audience (AUD) Tag» der Access-Anwendung (mehrere mit Komma). Ist ACCESS_AUD gesetzt, zählt nur ein Nachweis dieser Anwendung(en).
   Die Zertifikate holt accessCerts() übers Netz (5 s Zeitlimit, 1 h im Speicher). Kommen sie nicht, gilt der Nachweis nicht – niemand wird so Admin. */
const TEAM = env => String(env.ACCESS_TEAM || 'square-surf-3457.cloudflareaccess.com').toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
let CERTS = null, CERTS_T = 0, CERTS_TEAM = '', CERTS_TRY = 0;
const CERT_OLD = 7 * 864e5;
export const accessReset = () => { CERTS = null; CERTS_T = 0; CERTS_TEAM = ''; CERTS_TRY = 0 };
export const accessAge = ms => { CERTS_T = Date.now() - ms; CERTS_TRY = 0 }; /* nur für Tests */
/* Zertifikate: 1 h im Speicher; unbekannter Schlüssel (kid) → Neuabruf höchstens alle 60 s. Scheitert der Abruf, gelten die zuletzt geladenen
   (Speicher, sonst KV cfg:accesscerts) bis 7 Tage weiter (G-S-01). Erfolgreich geladene werden höchstens einmal am Tag ins KV geschrieben. */
async function accessCerts(env, kid) {
  const team = TEAM(env), now = Date.now(), mine = CERTS && CERTS_TEAM === team;
  if (mine && now - CERTS_T < 3600000 && (CERTS.some(k => k.kid === kid) || now - CERTS_TRY < 60000)) return CERTS;
  if (mine && now - CERTS_TRY < 60000 && now - CERTS_T < CERT_OLD) return CERTS;
  CERTS_TRY = now;
  try {
    const o = {}; if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) o.signal = AbortSignal.timeout(5000);
    const r = await fetch('https://' + team + '/cdn-cgi/access/certs', o); if (!r.ok) throw new Error('certs ' + r.status);
    const keys = (await r.json()).keys || []; if (!keys.length) throw new Error('certs leer');
    CERTS = keys; CERTS_T = now; CERTS_TEAM = team;
    try { const kv = DB(env), old = kv && await kv.get('cfg:accesscerts', { type: 'json' }); if (kv && (!old || old.team !== team || now - old.t > 864e5 || JSON.stringify(old.keys) !== JSON.stringify(keys))) await kv.put('cfg:accesscerts', JSON.stringify({ team, t: now, keys })) } catch (e) {}
    return CERTS;
  } catch (e) {
    if (mine && now - CERTS_T < CERT_OLD) return CERTS;
    try { const kv = DB(env), old = kv && await kv.get('cfg:accesscerts', { type: 'json' }); if (old && old.team === team && now - old.t < CERT_OLD && Array.isArray(old.keys)) { CERTS = old.keys; CERTS_T = old.t; CERTS_TEAM = team; return CERTS } } catch (e2) {}
    const err = new Error('certs'); err.why = 'certs'; throw err;
  }
}
const ub64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
/* Gründe, warum ein vorhandener Access-Nachweis nicht gilt – für die Meldung an den Betreiber (G-S-01) */
export const ACCESS_WHY = { certs: 'Zertifikate von Cloudflare Access nicht abrufbar', aud: 'Zielgruppe passt nicht (ACCESS_AUD prüfen)', team: 'Team passt nicht (ACCESS_TEAM prüfen)', kid: 'Schlüssel des Nachweises unbekannt', sig: 'Signatur ungültig', exp: 'Nachweis abgelaufen', form: 'Nachweis unlesbar' };
export const accessMsg = why => why ? 'Access-Prüfung nicht möglich: ' + (ACCESS_WHY[why] || why) : '';
/* → { email, why } – why nur, wenn ein Nachweis da war und nicht gilt */
export async function accessCheck(request, env) {
  const tok = request.headers.get('cf-access-jwt-assertion') || ((request.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith('CF_Authorization=')) || '').slice(17);
  if (!tok) return { email: '', why: '' };
  try {
    const p = tok.split('.'); if (p.length !== 3) return { email: '', why: 'form' };
    let hd, pl; try { hd = JSON.parse(new TextDecoder().decode(ub64url(p[0]))); pl = JSON.parse(new TextDecoder().decode(ub64url(p[1]))) } catch (e) { return { email: '', why: 'form' } }
    const now = Date.now() / 1000;
    if (hd.alg !== 'RS256' || !pl.email) return { email: '', why: 'form' };
    if (String(pl.iss || '').toLowerCase() !== 'https://' + TEAM(env)) return { email: '', why: 'team' };
    if (!(pl.exp > now) || (pl.nbf && pl.nbf > now + 60)) return { email: '', why: 'exp' };
    const auds = String(env.ACCESS_AUD || '').split(/[,;\s]+/).filter(Boolean);
    if (auds.length) { const a = Array.isArray(pl.aud) ? pl.aud : [pl.aud]; if (!a.some(x => auds.includes(String(x)))) return { email: '', why: 'aud' } }
    let certs; try { certs = await accessCerts(env, hd.kid) } catch (e) { return { email: '', why: 'certs' } }
    const jwk = certs.find(k => k.kid === hd.kid); if (!jwk) return { email: '', why: 'kid' };
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const good = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, ub64url(p[2]), new TextEncoder().encode(p[0] + '.' + p[1]));
    return good ? { email: norm(pl.email), why: '' } : { email: '', why: 'sig' };
  } catch (e) { return { email: '', why: 'form' } }
}
export async function accessEmail(request, env) { return (await accessCheck(request, env)).email }
/* Wer fragt? Nie aus dem Kopf cf-access-authenticated-user-email (den kann jeder mitschicken).
   Eigene Anmeldung an: gültige Sitzung. Sonst (Hauptseite hinter Cloudflare Access): nur ein geprüfter Access-Nachweis.
   Der Türsteher legt das Ergebnis in ctx.data ab (das kann kein Browser setzen); fehlt es, prüft die Funktion selbst. */
export async function whoOf(ctx) {
  const d = ctx && ctx.data; if (d && d.bmWho && typeof d.bmWho.email === 'string') return d.bmWho.email;
  const { request, env } = ctx; let email = '', why = '';
  try { if (enabled(env, request.url)) { const s = await session(request, env); email = s ? s.email : '' } else ({ email, why } = await accessCheck(request, env)) } catch (e) { email = '' }
  if (d && typeof d === 'object') d.bmWho = { email, why }; return email;
}
/* Grund, warum ein vorhandener Access-Nachweis nicht galt (nach whoOf) – '' wenn keiner da war oder er galt */
export const whyOf = ctx => (ctx && ctx.data && ctx.data.bmWho && ctx.data.bmWho.why) || '';
/* Nur Admin: null = weiter, sonst die 403-Antwort. Jede Admin-Funktion ruft das selbst auf – nicht nur der Türsteher. */
export async function adminOnly(ctx) { const e = await whoOf(ctx); if (e && isAdmin(ctx.env, e)) return null; const w = whyOf(ctx); return J(w ? { error: true, code: 'access', why: w, reason: 'nur Admin – ' + accessMsg(w) } : { error: true, reason: 'nur Admin' }, 403) }

/* Erinnerung zur Verlängerung: 30 Tage vor Ablauf bekommt der Nutzer einmal eine E-Mail (je Laufzeit nur einmal; nicht in der Testphase).
   Es gibt hier keinen Zeitplaner – der Lauf startet höchstens einmal am Tag, sobald jemand die App öffnet. Wer an einem Tag verpasst wird, kommt am nächsten dran. */
export const REMIND_DAYS = 30;
/* Texte der Testphasen-Mails (Deutsch; die Verlängerung nach dem ersten Jahr kostet den vollen Preis) */
const trialSubj = (k, left) => k === 'b' ? 'Balloon Manager – noch ' + left + (left === 1 ? ' Tag' : ' Tage') + ' alles frei' : 'Balloon Manager – deine Testphase ist vorbei';
export function trialText(env, u, k, left, origin) {
  const pc = introPct(env), cur = curOfUser(u), ip = p => introPrice(env, p, cur).toFixed(2), fp = (p, per) => cur + ' ' + priceOf(env, p, per, cur);
  return 'Hallo ' + (u.vorname || '') + '\n\n' + (k === 'b' ? 'deine 30 Tage mit allem (Höhenflug) enden in ' + left + (left === 1 ? ' Tag' : ' Tagen') + '. Danach bleibt «' + PLANS.std.name + '» kostenlos – oder du wählst ein Paket.' : 'deine Testphase ist vorbei. Dein Konto läuft jetzt kostenlos mit «' + PLANS.std.name + '» weiter – deine Daten und Fahrten bleiben.') + '\n\n' +
    '· ' + PLANS.std.name + ' – kostenlos: Region, Tragkraft, Nachrechnen\n' +
    '· ' + PLANS.pro.name + ' – ' + fp('pro', 'm') + ' im Monat oder ' + fp('pro', 'y') + ' im Jahr: dazu ' + PLAN_CFG.pro.feat.de.slice(1).join(', ') + '\n' +
    '· ' + PLANS.full.name + ' – ' + fp('full', 'm') + ' im Monat oder ' + fp('full', 'y') + ' im Jahr: dazu ' + PLAN_CFG.full.feat.de.slice(1).join(', ') + '\n\n' +
    (pc > 0 ? 'Willkommensrabatt: Wählst du jetzt ein Jahr, kostet das erste Jahr ' + pc + ' % weniger – ' + PLANS.pro.name + ' ' + cur + ' ' + ip('pro') + ' statt ' + priceOf(env, 'pro', 'y', cur) + ', ' + PLANS.full.name + ' ' + cur + ' ' + ip('full') + ' statt ' + priceOf(env, 'full', 'y', cur) + ' (Preise auch in ' + CURS.filter(c => c !== cur).join(' und ') + '). Danach verlängerst du zum vollen Preis; nichts wird automatisch abgebucht.\n\n' : '') +
    origin + '/abo.html\n\nGut Land!\nBalloon Manager' }
/* Sendebeleg je Konto und Anlass (G-S-06): vor dem Versand setzen und nachlesen – nur wer seinen eigenen Beleg wiederfindet, verschickt.
   Scheitert der Versand, wird der Beleg wieder entfernt (nächster Lauf versucht es erneut). */
async function mailOnceKey(env, key) { const kv = DB(env); if (await kv.get(key)) return null; const t = rnd(6); await kv.put(key, t, { expirationTtl: 45 * 86400 }); await pause(); return (await kv.get(key)) === t ? t : null }
export async function remindDue(env, origin, force) {
  if (!mailReady(env)) return 0;
  /* In Etappen (S-10): je Lauf höchstens BATCH Konten (Grenze ~1000 KV-Zugriffe je Aufruf); die Position steht unter cron:remind:cur.
     Der Tag gilt erst als erledigt, wenn alle Konten durch sind – der nächste Aufruf (App-Start oder Zeitplaner) macht weiter. */
  const day = new Date().toISOString().slice(0, 10), BATCH = 120;
  const st = (await DB(env).get('cron:remind:cur', { type: 'json' }).catch(() => null)) || {};
  if (!force && await DB(env).get('cron:remind') === day && st.day !== day) return 0;
  if (!force && await DB(env).get('cron:remind') === day && st.done) return 0;
  let n = 0, cur = st.day === day && !st.done ? st.cur || undefined : undefined, seen = 0; const now = Date.now();
  /* Sperre je Etappe: läuft schon eine (jünger als 90 s), nichts tun */
  { const lk = await DB(env).get('cron:remind:lock', { type: 'json' }).catch(() => null); if (lk && Date.now() - lk.t < 90000 && !force) return 0;
    const t = rnd(6); await DB(env).put('cron:remind:lock', JSON.stringify({ t: Date.now(), k: t }), { expirationTtl: 120 }); await pause();
    const lk2 = await DB(env).get('cron:remind:lock', { type: 'json' }).catch(() => null); if (lk2 && lk2.k !== t && !force) return 0 }
  await DB(env).put('cron:remind', day);
  do {
    const l = await DB(env).list({ prefix: 'u:', cursor: cur, limit: BATCH });
    for (const k of l.keys) { seen++;
      const u = await getUser(env, k.name.slice(2));
      /* Ende der Testphase: je eine Mail 3 Tage vorher und am Tag danach (Merker u.tmail je Testphase), mit Paketen und Willkommensrabatt.
         Nur für Konten, die nie bezahlt haben, und nur wenn Benachrichtigungen nicht abgeschaltet sind. */
      if (u && u.trial && !u.team && u.until && !isAdmin(env, u.email) && !paidBefore(u) && u.mails !== false && u.remDay !== day) {
        const left = Math.ceil((u.until - now) / 864e5), tm = u.tmail && u.tmail.until === u.until ? u.tmail : { until: u.until }, kind = left > 0 && left <= TRIAL_MAIL.before && !tm.b ? 'b' : now >= u.until + TRIAL_MAIL.after * 864e5 && now < u.until + 10 * 864e5 && !tm.a ? 'a' : null;
        if (kind) { const mk = 'rmail:' + u.email + ':t' + kind + ':' + u.until; if (await mailOnceKey(env, mk)) { const ok = await sendMail(env, u.email, trialSubj(kind, left), trialText(env, u, kind, left, origin)); if (ok) { tm[kind] = now; u.tmail = tm; u.remDay = day; await putUser(env, u); n++ } else await DB(env).delete(mk) } }
        continue }
      /* Zahlungsaufforderung (Servicemail, unabhängig von der Einstellung für Benachrichtigungen): Monat 5 und 1 Tag vorher, Jahr 30 und 7 Tage vorher; höchstens eine je Tag */
      if (!u || u.team || u.trial || !PLANS[u.plan] || u.plan === 'std' || !(u.until > now) || isAdmin(env, u.email)) continue;
      if (u.sub && u.sub.st === 'ACTIVE') continue; /* laufendes PayPal-Abo: verlängert sich selbst, keine Zahlungsaufforderung */
      const per = u.per === 'm' ? 'm' : 'y', left = Math.ceil((u.until - now) / 864e5), step = REMIND[per].filter(d => left <= d).sort((a, b) => a - b)[0];
      if (step == null) continue; const rem = u.rem && u.rem.until === u.until ? u.rem : { until: u.until, done: [] };
      if (rem.done.includes(step) || u.remDay === day) continue;
      const mk = 'rmail:' + u.email + ':r' + step + ':' + u.until; if (!(await mailOnceKey(env, mk))) continue;
      const bis = new Date(u.until).toLocaleDateString('de-CH'), cur = curOfUser(u), amt = priceOf(env, u.plan, per, cur);
      const ok = await sendMail(env, u.email, 'Balloon Manager – bitte «' + PLANS[u.plan].name + '» verlängern (läuft am ' + bis + ' ab)',
        'Hallo ' + (u.vorname || '') + '\n\ndein Paket «' + PLANS[u.plan].name + '» (' + (per === 'm' ? 'Monat' : 'Jahr') + ') läuft in ' + left + (left === 1 ? ' Tag' : ' Tagen') + ' ab, am ' + bis + '. Es verlängert sich nicht von selbst – es wird nichts abgebucht.\n\n' +
        'Weiterfahren: ' + cur + ' ' + amt + ' für ' + (per === 'm' ? 'einen weiteren Monat' : 'ein weiteres Jahr') + ', bezahlt mit PayPal' + (cur === 'CHF' ? ' oder Twint' : '') + ' (andere Währung beim Bezahlen wählbar).' + ((u.pays || []).slice(-1)[0] && (u.pays || []).slice(-1)[0].intro ? ' Der Willkommensrabatt galt nur für das erste Jahr – die Verlängerung kostet den vollen Preis.' : '') + ' Die neue Laufzeit schliesst nahtlos an:\n\n' + origin + '/abo.html\n\n' +
        'Ohne Verlängerung hast du noch ' + GRACE_DAYS + ' Tage Zeit, danach fällt dein Konto auf «' + PLANS.std.name + '» zurück (Region, Tragkraft, Nachrechnen). Deine Daten und Fahrten bleiben.\n\nGut Land!\nBalloon Manager');
      if (ok) { rem.done.push(step); u.rem = rem; u.remDay = day; await putUser(env, u); n++ } else await DB(env).delete(mk)
    }
    cur = l.list_complete ? null : l.cursor;
    if (cur && seen >= BATCH) { await DB(env).put('cron:remind:cur', JSON.stringify({ day, cur, done: false }), { expirationTtl: 3 * 86400 }); await DB(env).delete('cron:remind:lock').catch(() => {}); return n }
  } while (cur);
  await DB(env).put('cron:remind:cur', JSON.stringify({ day, done: true }), { expirationTtl: 3 * 86400 });
  await DB(env).delete('cron:remind:lock').catch(() => {});
  return n;
}
