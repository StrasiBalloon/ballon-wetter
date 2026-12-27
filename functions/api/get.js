/* Cloudflare Pages Function: /api/get?url=…
   Zwischenserver für das Ballon-Wetter-Tool. Holt Wetterdaten serverseitig, speichert sie für alle Nutzer
   zwischen (KV-Namespace „CACHE“) und hängt Schlüssel aus den Umgebungsvariablen an – die Schlüssel stehen
   nie im Browser und nie im Repository.
   Erlaubte Quellen: Open-Meteo, meteoblue, ballonfrieden.ch, aviationweather.gov, MeteoSchweiz Open Data (data.geo.admin.ch). */
const ALLOW = [/^aviationweather\.gov$/, /^data\.geo\.admin\.ch$/, /^api\.open-meteo\.com$/, /^ensemble-api\.open-meteo\.com$/, /^customer-api\.open-meteo\.com$/, /^(customer-)?historical-forecast-api\.open-meteo\.com$/, /(^|\.)ballonfrieden\.ch$/, /^overpass-api\.de$/, /^overpass\.kumi\.systems$/, /^overpass\.osm\.ch$/, /^my\.meteoblue\.com$/, /^(customer-)?geocoding-api\.open-meteo\.com$/, /^www\.meteoblue\.com$/];

function ttlFor(u) {
  const h = u.hostname, p = u.pathname;
  if (h === 'data.geo.admin.ch') return /meta_stations/.test(p) ? 7 * 86400 : 5 * 60; // MeteoSchweiz: Stationsliste 1 Woche, 10-min-Werte 5 min
  if (/historical-forecast-api/.test(h)) return 30 * 86400;                // vergangene Prognosen ändern sich nicht
  if (/geocoding-api/.test(h) || (h === 'www.meteoblue.com' && /\/server\/search\//.test(p))) return 30 * 86400; // Ortssuche
  if (/overpass/.test(h)) return 7 * 86400;                                 // Landnutzung ändert sich selten
  if (/open-meteo/.test(h) && /elevation/.test(p)) return 30 * 86400;      // Gelände ändert sich nicht
  if (/open-meteo/.test(h) && !u.searchParams.get('hourly') && u.searchParams.get('daily') === 'temperature_2m_max') return 30 * 86400; // Geländeabfrage über Prognose-API
  if (/open-meteo/.test(h)) return 45 * 60;                                  // Modelle laufen alle 1–6 h
  if (/meteoblue/.test(h)) return 60 * 60;
  return 5 * 60;                                                             // Messstationen
}
/* Frist für Anbieter-Abrufe (AbortSignal.timeout gibt es in Workers und Node 18+) */
export const toSig = ms => typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {};
/* Antworten fremder Quellen laufen über die eigene Adresse: nie als Seite ausführen lassen (B-04) */
export const SANDBOX = { 'content-security-policy': "sandbox; default-src 'none'" };
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

import { whoOf, isAdmin, enabled, mbAllowed, sha as shaH } from '../../lib/auth.js';
import { pathOk, ovpBuild, omWeight } from '../../lib/getlist.js';
/* Abrufzähler je Konto im Speicher der Instanz (wird gebündelt ins KV geschrieben, siehe unten) */
const RLM = new Map(), INFLIGHT = new Map(); export const _rlReset = () => { RLM.clear(); INFLIGHT.clear() };
/* Frist (ttl), sofort-ausliefern-und-neu-holen bis (swr), Notfall-Obergrenze bei Ausfall/Kontingent (sos) und Aufbewahrung (keep), alles in Sekunden.
   Messwerte (METAR, Stationen): nie über die Frist, im Notfall höchstens 60 min. Prognosen: bis 2 × Frist, im Notfall höchstens 6 h.
   Unveränderliches (Gelände, damalige Prognosen, Ortssuche, Landnutzung; Frist ≥ 1 Tag): die Frist selbst. */
export function freshOf(u, ttl) {
  if (ttl >= 86400) return { ttl, swr: ttl, sos: ttl, keep: ttl };
  if (/(^|\.)ballonfrieden\.ch$|^aviationweather\.gov$|^data\.geo\.admin\.ch$/.test(u.hostname)) return { ttl, swr: ttl, sos: 3600, keep: 3600 };
  return { ttl, swr: 2 * ttl, sos: 6 * 3600, keep: 6 * 3600 };
}
export async function onRequest(ctx) {
  const r = await proxy(ctx), h = new Headers(r.headers); for (const [k, v] of Object.entries(SANDBOX)) h.set(k, v);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
async function proxy(ctx) {
  const { request, env } = ctx, waitUntil = typeof ctx.waitUntil === 'function' ? ctx.waitUntil : (p => p);
  const target = new URL(request.url).searchParams.get('url');
  if (!target) return J({ error: true, reason: 'Parameter url fehlt' }, 400);
  let t; try { t = new URL(target) } catch (e) { return J({ error: true, reason: 'ungültige Adresse' }, 400) }
  if (!/^https?:$/.test(t.protocol) || !ALLOW.some(r => r.test(t.hostname))) return J({ error: true, reason: 'Quelle nicht erlaubt: ' + t.hostname }, 403);
  if (t.hostname === 'www.meteoblue.com' && !/^\/[a-z]{2}\/server\/search\/query3$/.test(t.pathname)) return J({ error: true, reason: 'nur die meteoblue-Ortssuche ist erlaubt' }, 403);
  /* Pfad-Positivliste je Quelle (lib/getlist.js): nur, was die App wirklich abruft – damit hängen die Server-Schlüssel auch nur an diesen Pfaden */
  if (t.protocol !== 'https:' || t.username || t.password || t.port || !pathOk(t)) return J({ error: true, reason: 'Abruf nicht erlaubt: ' + t.hostname + t.pathname.slice(0, 60) }, 403);
  /* Overpass: nie eine fremde Abfrage weiterreichen – der Server baut sie aus Art und Ausschnitt selbst neu */
  if (/overpass/.test(t.hostname)) { const q = ovpBuild(t.searchParams.get('data')); if (!q || [...t.searchParams.keys()].some(k => k !== 'data')) return J({ error: true, reason: 'Overpass-Abfrage nicht erlaubt' }, 403); t.search = ''; t.searchParams.set('data', q) }

  const ttl = ttlFor(t);
  /* Cache-Schlüssel ohne apikey, damit ein Schlüssel nie im Cache landet */
  const ck = new URL(t.toString()); ck.searchParams.delete('apikey');
  const key = 'v1:' + await sha(ck.toString());

  /* Identität nur aus Sitzung oder geprüftem Access-Nachweis; ohne Konto kein Abruf (und nie Admin) */
  /* Ohne geprüfte Identität: mit eigener Anmeldung 401. Im Access-Modus (www, AUTH aus) schützt Access selbst die Adresse – dort gehen Abrufe auch dann weiter,
     wenn die Prüfung des Nachweises scheitert (Fehlkonfiguration oder Störung darf die App nicht lahmlegen, G-S-01): nie Admin, gezählt je Adresse, Positivliste gilt. */
  const who0 = await whoOf(ctx);
  if (!who0 && enabled(env, request.url)) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const who = who0 || 'ip:' + (await shaH('ip|' + (request.headers.get('cf-connecting-ip') || 'x'))).slice(0, 16);
  const admin = !!who0 && isAdmin(env, who0);
  /* meteoblue über den Server-Schlüssel nur für berechtigte Konten (lib/auth.js mbOf). Vor dem Zwischenspeicher: auch Treffer aus dem Speicher gibt es nur für sie.
     Mit eigenem Schlüssel des Nutzers (apikey=…) läuft der Abruf auf dessen Rechnung und bleibt erlaubt. */
  /* meteoblue nur noch für das Strasi-Modell (David 27.12.2026): Wetterdaten von meteoblue gibt es über die App für niemanden mehr – nur die Ortssuche bleibt */
  if (t.hostname === 'my.meteoblue.com') return J({ error: true, code: 'mb_paket', error_message: 'meteoblue nur für das Strasi-Modell' }, 403);
  const mbServer = /meteoblue/.test(t.hostname) && t.hostname !== 'www.meteoblue.com' && (t.searchParams.get('apikey') === '@server' || !t.searchParams.get('apikey'));
  if (mbServer && !(who0 && await mbAllowed(env, who0))) return J({ error: true, code: 'mb_paket', error_message: 'meteoblue ist nicht im Paket' }, 403);
  /* nc=1 (nicht zwischenspeichern, Massenabrufe wie das Europa-Gelände) nur für den Admin – sonst liesse sich jeder Abruf beliebig oft beim Anbieter wiederholen */
  const nc = admin && new URL(request.url).searchParams.get('nc') === '1';
  /* Frische – für ALLE gleich (früher holte nur der Admin nach der Frist neu, alle anderen bekamen bis 26 h alte Einträge; Kostenschutz aus der Zeit
     ohne Kundenschlüssel). Heute: innerhalb der Frist aus dem Speicher; Prognosen bis 2 × Frist alt sofort ausgeliefert (gekennzeichnet «swr»), während
     EIN Neuabruf im Hintergrund läuft; Messwerte (METAR, Stationen) nie über die Frist. Gleichzeitige Abrufe derselben Adresse teilen sich einen
     Anbieter-Abruf (je Instanz). Nur wenn der Anbieter nicht antwortet oder das Kontingent erschöpft ist, kommt ein älterer Eintrag – gekennzeichnet
     (x-bw-stale, x-bw-age, x-bw-t) und höchstens bis zur Obergrenze der Datenart (freshOf). Die App zeigt das an. */
  const P = freshOf(t, ttl), keep = P.keep, now0 = Date.now();
  /* Zwischenspeicher in zwei Stufen. Stufe 1: der Cloudflare-Cache des Rechenzentrums (kostenlos, ohne Tagesgrenze) – dort liegt alles.
     Stufe 2: der gemeinsame Speicher KV (weltweit gleich, für alle Nutzer) – seit dem bezahlten Workers-Tarif (8.12.2026, von David am 17.12.2026 bestätigt; 1 Mio. Schreibvorgänge
     pro Monat inbegriffen, darüber nur Kosten, kein Ausfall) landet dort wieder alles. Im Gratis-Tarif (1000 Schreibvorgänge pro Tag) sprengten die Wetterabrufe die Tagesgrenze:
     mit der Variable KV_WEATHER=off kommt nur noch ins KV, was mindestens einen Tag gilt (Gelände, Lufträume, Landnutzung). */
  const edge = typeof caches !== 'undefined' && caches.default ? caches.default : null, ereq = new Request(new URL('/__bwcache/' + key, request.url).toString());
  const kvAll = String(env.KV_WEATHER || '').toLowerCase() !== 'off', kvStore = kvAll || ttl >= 86400;
  const fresh = (body, t0) => new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=' + Math.max(0, Math.min(ttl - Math.round((now0 - t0) / 1000), 600)), 'x-bw-cache': 'HIT', 'x-bw-age': String(Math.round((now0 - t0) / 1000)), 'x-bw-t': String(t0) } });
  const staleR = (o, why) => new Response(o.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-bw-cache': 'STALE', 'x-bw-stale': why, 'x-bw-age': String(Math.round((now0 - o.t) / 1000)), 'x-bw-t': String(o.t) } });
  let old = null;
  if (edge) {
    try { const h1 = await edge.match(ereq);
      if (h1) { const t0 = +h1.headers.get('x-bw-t') || now0; if (now0 - t0 <= ttl * 1000) return fresh(h1.body, t0); if (now0 - t0 <= P.sos * 1000) old = { body: await h1.text(), t: t0 } } } catch (e) {}
  }
  if (env.CACHE) {
    try {
      const { value: hit, metadata: md } = await env.CACHE.getWithMetadata(key, { type: 'stream', cacheTtl: 60 });
      if (hit) {
        const t0 = md && md.t ? md.t : now0;
        if (now0 - t0 <= ttl * 1000) return fresh(hit, t0);
        if (now0 - t0 <= P.sos * 1000 && (!old || t0 > old.t)) old = { body: await new Response(hit).text(), t: t0 }; else { try { await hit.cancel() } catch (e) {} }
      }
    } catch (e) {}
  }
  /* Schlüssel der Server-Seite fehlt (meteoblue) */
  if (/meteoblue/.test(t.hostname) && (t.searchParams.get('apikey') === '@server' || !t.searchParams.get('apikey')) && !env.MB_KEY) return J({ error: true, error_message: 'meteoblue-Schlüssel ist auf dem Server nicht hinterlegt' }, 400);
  /* Abruf beim Anbieter (Schlüssel anhängen, Rückfälle, speichern) – je Instanz und Adresse nur einer gleichzeitig */
  const fetchStore = async () => {
    const u = new URL(t.toString());
    if (env.OM_KEY && u.hostname === 'api.open-meteo.com' && !u.pathname.startsWith('/data/')) { u.hostname = 'customer-api.open-meteo.com'; u.searchParams.set('apikey', env.OM_KEY) }
    let freeGeo = null;
    if (env.OM_KEY && u.hostname === 'geocoding-api.open-meteo.com') { freeGeo = u.toString(); u.hostname = 'customer-geocoding-api.open-meteo.com'; u.searchParams.set('apikey', env.OM_KEY) }
    if (mbServer) {
      /* Guthaben aufgebraucht (HTTP 429/402): eine Stunde lang nicht mehr anfragen (KV), ohne Fehlerflut */
      if (env.CACHE && await env.CACHE.get('mb:block').catch(() => null)) return { status: 503, ok: false, ctype: 'application/json; charset=utf-8', body: JSON.stringify({ error: true, code: 'mb_credits', error_message: 'meteoblue-Guthaben aufgebraucht – später wieder' }), t: Date.now() };
      u.searchParams.set('apikey', env.MB_KEY);
    }
    /* Zeitlimit (B-03): ohne Frist hing ein Abruf, bis Cloudflare die Anfrage abbrach – der Nutzer bekam weder Daten noch den älteren Eintrag. Overpass rechnet bis 45 s. */
    let r = await fetch(u.toString(), Object.assign({ headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0', 'Accept': 'application/json,text/html;q=0.9,*/*;q=0.8' } }, toSig(/overpass/.test(u.hostname) ? 55000 : 30000)));
    if (freeGeo && !r.ok) { try { const r2 = await fetch(freeGeo, Object.assign({ headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0' } }, toSig(15000))); if (r2.ok) r = r2 } catch (e) {} }
    if (mbServer && (r.status === 429 || r.status === 402) && env.CACHE) { try { await env.CACHE.put('mb:block', String(Date.now()), { expirationTtl: 3600 }) } catch (e) {} }
    const tF = Date.now(), body = await r.text(), ctype = r.headers.get('content-type') || 'application/json; charset=utf-8';
    if (r.ok) {
      /* Overpass meldet Zeitüberschreitung/Überlast mit Status 200 und «remark» – solche Antworten nie speichern (sonst 7 Tage lang «keine Daten») */
      const bad = /overpass/.test(t.hostname) && /"remark"\s*:\s*"[^"]*(error|timeout|timed out|rate|memory)/i.test(body.slice(-600) + body.slice(0, 600));
      /* nc=1: nicht zwischenspeichern (Massenabrufe wie das einmalige Europa-Gelände, schont das KV-Schreibkontingent) */
      if (!bad && body.length < 24e6 && !nc) {
        if (edge) waitUntil(edge.put(ereq, new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + Math.max(60, Math.round(keep)), 'x-bw-t': String(tF) } })).catch(() => {}));
        if (env.CACHE && (kvStore || !edge)) waitUntil(env.CACHE.put(key, body, { expirationTtl: Math.max(60, keep), metadata: { t: tF } }).catch(() => {}));
      }
    }
    return { status: r.status, ok: r.ok, ctype, body, t: tF };
  };
  const shared = () => { let p = INFLIGHT.get(key); if (p) return { p, lead: false }; p = fetchStore().finally(() => INFLIGHT.delete(key)); INFLIGHT.set(key, p); return { p, lead: true } };
  /* Diagnose (nur Admin sichtbar, /api/admin/omcheck): die letzten 30 Fehlschläge beim Anbieter – Host, Pfad, Länge der Adresse, Status bzw.
     Fehlertext, Zeit; ohne Abfrage-Teil (Koordinaten, Schlüssel) */
  const errLog = (st, msg) => { const ek = t.hostname + '|' + st, EL = globalThis.__omErr || (globalThis.__omErr = {}); if (!env.CACHE || Date.now() - (EL[ek] || 0) < 300000) return; EL[ek] = Date.now(); /* höchstens ein KV-Eintrag je Anbieter, Status, 5 min und Instanz (Schreibkontingent, B-05) */ try { const ent = { t: Date.now(), h: t.hostname, p: t.pathname, len: t.toString().length, st, m: String(msg || '').replace(/apikey=[^&\s]+/gi, 'apikey=…').replace(/https?:\/\/\S+/g, '[url]').slice(0, 160) };
    waitUntil(env.CACHE.get('omerr', { type: 'json' }).then(L => env.CACHE.put('omerr', JSON.stringify([ent].concat(Array.isArray(L) ? L : []).slice(0, 30)), { expirationTtl: 7 * 86400 })).catch(() => {})) } catch (e) {} };
  /* noch jung genug (Prognose bis 2 × Frist): sofort ausliefern, einmal im Hintergrund neu holen (zählt nicht ins Kontingent des Nutzers) */
  if (old && now0 - old.t <= P.swr * 1000) { if (!INFLIGHT.has(key)) waitUntil(shared().p.then(y => { if (!y.ok) errLog(y.status, 'Hintergrund: ' + String(y.body || '').slice(0, 200)) }, e => errLog(0, 'Hintergrund: ' + (e && e.name || '') + ': ' + (e && e.message || e)))); return staleR(old, 'swr') }
  /* läuft derselbe Abruf schon (anderer Nutzer): mitbenutzen, kein eigener Anbieter-Abruf, kein Kontingent */
  if (INFLIGHT.has(key)) { try { const x = await INFLIGHT.get(key); if (!x.ok) errLog(x.status, 'mitbenutzt: ' + String(x.body || '').slice(0, 200)); if (x.ok || !old) return new Response(x.body, { status: x.status, headers: { 'content-type': x.ctype, 'x-bw-cache': 'SHARED', 'x-bw-t': String(x.t), 'cache-control': x.ok ? 'private, max-age=' + Math.min(ttl, 600) : 'no-store' } }) } catch (e) {} if (old) return staleR(old, 'down') }

  /* Abrufgrenze: wer nicht Admin und nicht freigeschaltet ist (Spender, Liste in KV „cfg:frei“ bzw. Variable FREI), darf je 10 min
     höchstens LIMIT Aktionen (ausgeschaltet, solange die Variable LIMIT fehlt oder 0 ist) ausführen, die neue Daten holen müssen. Eine Aktion = ein Klick (Kennung im Kopf x-bw-act),
     egal wie viele Pakete sie lädt. Treffer aus dem gemeinsamen Speicher zählen nie. */
  let rlN = null;
  if (+env.LIMIT > 0 && !admin && env.CACHE) {
    const frei = String(env.FREI || '').toLowerCase().split(/[,;\s]+/).filter(Boolean).concat(((await env.CACHE.get('cfg:frei', { type: 'json' }).catch(() => null)) || []).map(x => String(x).toLowerCase()));
    if (!frei.includes(who)) {
      const LIM = +env.LIMIT, now = Date.now(), act = (request.headers.get('x-bw-act') || 'x').slice(0, 80), rk = 'rl:' + who;
      let rl = ((await env.CACHE.get(rk, { type: 'json' }).catch(() => null)) || []).filter(e => now - e.t < 600000);
      if (!rl.some(e => e.a === act)) {
        if (rl.length >= LIM) {
          const wait = Math.max(30, Math.ceil((Math.min(...rl.map(e => e.t)) + 600000 - now) / 1000));
          if (old) return staleR(old, 'limit');
          return J({ error: true, code: 'limit', max: LIM, wait, reason: LIM + ' Datenabrufe in 10 Minuten erreicht – bitte pausieren oder das Tool mit einer Spende unterstützen' }, 429);
        }
        rl.push({ a: act, t: now });
        waitUntil(env.CACHE.put(rk, JSON.stringify(rl), { expirationTtl: 900 }).catch(() => {}));
      }
      rlN = rl.length;
    }
  }

  /* Kontingent je Konto nach echten Anbieter-Abrufen (nicht je Klick-Kennung, die der Browser frei wählt). Treffer aus dem Speicher zählen nie.
     LIMIT_CALLS = Abrufe je 10 min (Standard 400), LIMIT_DAY = Abrufe je Tag (Standard 4000); 0 schaltet die jeweilige Grenze aus. Admin ohne Grenze.
     Gezählt wird im Speicher der Instanz und gebündelt (alle 10 Abrufe) ins KV geschrieben – schont das Schreibkontingent (KV_WEATHER=off).
     KV kennt keine atomaren Zähler: je Instanz und bei gleichzeitigen Anfragen gehen ein paar Abrufe mehr durch – die Grössenordnung der Grenze bleibt gewahrt. */
  /* Dazu nach Open-Meteo-Gewicht (omWeight, gleiche Formel wie im Browser): LIMIT_W10 je 10 min (Standard 20 000), LIMIT_WDAY je Tag (Standard 50 000).
     Bei leerem Speicher kostet eine Alpen-Sitzung ≈ 8 500, ein Planungstag Region ≈ 3 000–7 300, Alpen + Weit + Eco nacheinander ≈ 18 600 – das passt. */
  if (!admin && env.CACHE) {
    const lim = (v, d) => v == null || v === '' ? d : Math.max(0, +v || 0), L10 = lim(env.LIMIT_CALLS, 400), LD = lim(env.LIMIT_DAY, 4000), W10 = lim(env.LIMIT_W10, 20000), WD = lim(env.LIMIT_WDAY, 50000), wt = omWeight(t);
    if (L10 || LD || W10 || WD) {
      const now = Date.now(), w = Math.floor(now / 600000), day = new Date(now).toISOString().slice(0, 10), ck2 = 'rlc:' + who;
      let c = (await env.CACHE.get(ck2, { type: 'json' }).catch(() => null)) || {}; if (c.w !== w) { c.w = w; c.n = 0; c.wn = 0 } if (c.d !== day) { c.d = day; c.dn = 0; c.wd = 0 }
      let m = RLM.get(who); if (!m || m.d !== day) m = { w, d: day, n: 0, dn: 0, wn: 0, wd: 0 }; if (m.w !== w) { m.w = w; m.n = 0; m.wn = 0 } RLM.set(who, m); if (RLM.size > 5000) RLM.clear();
      const n10 = c.n + m.n, nd = c.dn + m.dn, w10 = (c.wn || 0) + m.wn, wdd = (c.wd || 0) + m.wd;
      if ((L10 && n10 >= L10) || (LD && nd >= LD) || (wt && W10 && w10 >= W10) || (wt && WD && wdd >= WD)) {
        const hit10 = (L10 && n10 >= L10) || (wt && W10 && w10 >= W10 && !(WD && wdd >= WD) && !(LD && nd >= LD)), wait = hit10 ? Math.max(30, Math.ceil(((w + 1) * 600000 - now) / 1000)) : Math.ceil((Date.parse(day + 'T00:00:00Z') + 864e5 - now) / 1000);
        if (old) return staleR(old, 'limit');
        return J({ error: true, code: 'limit', max: hit10 ? L10 : LD, wait, reason: 'Abrufgrenze für dieses Konto erreicht – bitte später nochmals' }, 429);
      }
      m.n++; m.dn++; m.wn += wt; m.wd += wt;
      if (m.n >= 10 || m.wn >= 1000) { c.n += m.n; c.dn += m.dn; c.wn = (c.wn || 0) + m.wn; c.wd = (c.wd || 0) + m.wd; m.n = 0; m.dn = 0; m.wn = 0; m.wd = 0; waitUntil(env.CACHE.put(ck2, JSON.stringify(c), { expirationTtl: 2 * 86400 }).catch(() => {})) }
    }
  }

  let x;
  try { x = await shared().p }
  catch (e) { errLog(0, (e && e.name || '') + ': ' + (e && e.message || e)); if (old) return staleR(old, 'down'); return J({ error: true, reason: 'Quelle nicht erreichbar: ' + String(e && e.message || e).slice(0, 100) }, 502) }
  /* Anbieter überlastet oder gestört: lieber der gekennzeichnete ältere Eintrag als nichts */
  /* Grund unterscheiden: 429 = Anbieter weist ab (überlastet bzw. Kontingent des Schlüssels), 5xx = Anbieter gestört */
  if (!x.ok && (x.status >= 400)) errLog(x.status, String(x.body || '').slice(0, 300));
  if (!x.ok && (x.status >= 500 || x.status === 429) && old) return staleR(old, x.status === 429 ? 'busy' : 'down');
  const headers = { 'content-type': x.ctype, 'x-bw-cache': 'MISS', 'x-bw-t': String(x.t), ...(rlN != null ? { 'x-bw-rl': String(rlN) } : {}), 'cache-control': x.ok ? 'private, max-age=' + Math.min(ttl, 600) : 'no-store' };
  return new Response(x.body, { status: x.status, headers });
}
