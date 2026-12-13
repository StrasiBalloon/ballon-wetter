/* Cloudflare Pages Function: /api/get?url=…
   Zwischenserver für das Ballon-Wetter-Tool. Holt Wetterdaten serverseitig, speichert sie für alle Nutzer
   zwischen (KV-Namespace „CACHE“) und hängt Schlüssel aus den Umgebungsvariablen an – die Schlüssel stehen
   nie im Browser und nie im Repository.
   Erlaubte Quellen: Open-Meteo, meteoblue, ballonfrieden.ch. */
const ALLOW = [/^aviationweather\.gov$/, /^api\.open-meteo\.com$/, /^ensemble-api\.open-meteo\.com$/, /^customer-api\.open-meteo\.com$/, /^(customer-)?historical-forecast-api\.open-meteo\.com$/, /(^|\.)ballonfrieden\.ch$/, /^overpass-api\.de$/, /^overpass\.kumi\.systems$/, /^overpass\.osm\.ch$/, /^my\.meteoblue\.com$/, /^(customer-)?geocoding-api\.open-meteo\.com$/, /^www\.meteoblue\.com$/];

function ttlFor(u) {
  const h = u.hostname, p = u.pathname;
  if (/historical-forecast-api/.test(h)) return 30 * 86400;                // vergangene Prognosen ändern sich nicht
  if (/geocoding-api/.test(h) || (h === 'www.meteoblue.com' && /\/server\/search\//.test(p))) return 30 * 86400; // Ortssuche
  if (/overpass/.test(h)) return 7 * 86400;                                 // Landnutzung ändert sich selten
  if (/open-meteo/.test(h) && /elevation/.test(p)) return 30 * 86400;      // Gelände ändert sich nicht
  if (/open-meteo/.test(h) && !u.searchParams.get('hourly') && u.searchParams.get('daily') === 'temperature_2m_max') return 30 * 86400; // Geländeabfrage über Prognose-API
  if (/open-meteo/.test(h)) return 45 * 60;                                  // Modelle laufen alle 1–6 h
  if (/meteoblue/.test(h)) return 60 * 60;
  return 5 * 60;                                                             // Messstationen
}
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

import { whoOf, isAdmin, enabled, sha as shaH } from '../../lib/auth.js';
import { pathOk, ovpBuild } from '../../lib/getlist.js';
/* Abrufzähler je Konto im Speicher der Instanz (wird gebündelt ins KV geschrieben, siehe unten) */
const RLM = new Map(); export const _rlReset = () => RLM.clear();
export async function onRequest(ctx) {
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

  /* Wer darf neu abrufen? Nur der Admin (Standard david@strasmann.eu, änderbar über die Umgebungsvariable ADMIN) holt nach Ablauf
     der normalen Frist frische Daten. Alle anderen bekommen, was im gemeinsamen Speicher liegt (bis 26 h alt) – fehlt etwas, wird es
     einmal abgerufen und gespeichert. So kostet ein weiterer Nutzer keine weiteren Abrufe. */
  /* Identität nur aus Sitzung oder geprüftem Access-Nachweis; ohne Konto kein Abruf (und nie Admin) */
  /* Ohne geprüfte Identität: mit eigener Anmeldung 401. Im Access-Modus (www, AUTH aus) schützt Access selbst die Adresse – dort gehen Abrufe auch dann weiter,
     wenn die Prüfung des Nachweises scheitert (Fehlkonfiguration oder Störung darf die App nicht lahmlegen, G-S-01): nie Admin, gezählt je Adresse, Positivliste gilt. */
  const who0 = await whoOf(ctx);
  if (!who0 && enabled(env, request.url)) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const who = who0 || 'ip:' + (await shaH('ip|' + (request.headers.get('cf-connecting-ip') || 'x'))).slice(0, 16);
  const admin = !!who0 && isAdmin(env, who0);
  /* nc=1 (nicht zwischenspeichern, Massenabrufe wie das Europa-Gelände) nur für den Admin – sonst liesse sich jeder Abruf beliebig oft beim Anbieter wiederholen */
  const nc = admin && new URL(request.url).searchParams.get('nc') === '1';
  const keep = ttl >= 86400 ? ttl : Math.max(ttl, 26 * 3600);
  /* Zwischenspeicher in zwei Stufen. Stufe 1: der Cloudflare-Cache des Rechenzentrums (kostenlos, ohne Tagesgrenze) – dort liegt alles.
     Stufe 2: der gemeinsame Speicher KV (weltweit gleich, für alle Nutzer) – seit dem bezahlten Workers-Tarif (8.12.2026, 1 Mio. Schreibvorgänge
     pro Monat) landet dort wieder alles. Im Gratis-Tarif (1000 Schreibvorgänge pro Tag) sprengten die Wetterabrufe die Tagesgrenze:
     mit der Variable KV_WEATHER=off kommt nur noch ins KV, was mindestens einen Tag gilt (Gelände, Lufträume, Landnutzung). */
  const edge = typeof caches !== 'undefined' && caches.default ? caches.default : null, ereq = new Request(new URL('/__bwcache/' + key, request.url).toString());
  const kvAll = String(env.KV_WEATHER || '').toLowerCase() !== 'off', kvStore = kvAll || ttl >= 86400;
  if (edge) {
    try { const h1 = await edge.match(ereq);
      if (h1) { const age = (Date.now() - (+h1.headers.get('x-bw-t') || Date.now())) / 1000;
        if (!admin || age <= ttl) return new Response(h1.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=' + Math.min(ttl, 600), 'x-bw-cache': 'HIT', 'x-bw-age': String(Math.round(age)) } }) } } catch (e) {}
  }
  if (env.CACHE) {
    try {
      const { value: hit, metadata: md } = await env.CACHE.getWithMetadata(key, { type: 'stream', cacheTtl: 60 });
      if (hit) {
        const age = md && md.t ? (Date.now() - md.t) / 1000 : 0;
        if (!admin || age <= ttl) return new Response(hit, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=' + Math.min(ttl, 600), 'x-bw-cache': 'HIT', 'x-bw-age': String(Math.round(age)) } });
        try { await hit.cancel() } catch (e) {}
      }
    } catch (e) {}
  }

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
  if (!admin && env.CACHE) {
    const lim = (v, d) => v == null || v === '' ? d : Math.max(0, +v || 0), L10 = lim(env.LIMIT_CALLS, 400), LD = lim(env.LIMIT_DAY, 4000);
    if (L10 || LD) {
      const now = Date.now(), w = Math.floor(now / 600000), day = new Date(now).toISOString().slice(0, 10), ck2 = 'rlc:' + who;
      let c = (await env.CACHE.get(ck2, { type: 'json' }).catch(() => null)) || {}; if (c.w !== w) { c.w = w; c.n = 0 } if (c.d !== day) { c.d = day; c.dn = 0 }
      let m = RLM.get(who); if (!m || m.d !== day) m = { w, d: day, n: 0, dn: 0 }; if (m.w !== w) { m.w = w; m.n = 0 } RLM.set(who, m); if (RLM.size > 5000) RLM.clear();
      const n10 = c.n + m.n, nd = c.dn + m.dn;
      if ((L10 && n10 >= L10) || (LD && nd >= LD)) {
        const hit10 = L10 && n10 >= L10, wait = hit10 ? Math.max(30, Math.ceil(((w + 1) * 600000 - now) / 1000)) : Math.ceil((Date.parse(day + 'T00:00:00Z') + 864e5 - now) / 1000);
        return J({ error: true, code: 'limit', max: hit10 ? L10 : LD, wait, reason: 'Abrufgrenze für dieses Konto erreicht – bitte später nochmals' }, 429);
      }
      m.n++; m.dn++;
      if (m.n + m.dn >= 20 || m.n >= 10) { c.n += m.n; c.dn += m.dn; m.n = 0; m.dn = 0; waitUntil(env.CACHE.put(ck2, JSON.stringify(c), { expirationTtl: 2 * 86400 }).catch(() => {})) }
    }
  }

  /* Schlüssel nur serverseitig anhängen */
  if (env.OM_KEY && t.hostname === 'api.open-meteo.com' && !t.pathname.startsWith('/data/')) { t.hostname = 'customer-api.open-meteo.com'; t.searchParams.set('apikey', env.OM_KEY) }
  let freeGeo = null;
  if (env.OM_KEY && t.hostname === 'geocoding-api.open-meteo.com') { freeGeo = t.toString(); t.hostname = 'customer-geocoding-api.open-meteo.com'; t.searchParams.set('apikey', env.OM_KEY) }
  let freeHist = null;
  /* Historische Prognosen: im Kunden-Abo erst ab Professional-Plan – darum immer über den freien Zugang (kein Schlüssel) */
  if (/meteoblue/.test(t.hostname) && (t.searchParams.get('apikey') === '@server' || !t.searchParams.get('apikey'))) {
    if (!env.MB_KEY) return J({ error: true, error_message: 'meteoblue-Schlüssel ist auf dem Server nicht hinterlegt' }, 400);
    t.searchParams.set('apikey', env.MB_KEY);
  }

  let r;
  try { r = await fetch(t.toString(), { headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0', 'Accept': 'application/json,text/html;q=0.9,*/*;q=0.8' } }) }
  catch (e) { return J({ error: true, reason: 'Quelle nicht erreichbar: ' + String(e && e.message || e).slice(0, 100) }, 502) }
  /* Historical Forecast mit Kundenschlüssel nicht verfügbar? Dann über den freien Zugang */
  if (freeGeo && !r.ok) { try { const r2 = await fetch(freeGeo, { headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0' } }); if (r2.ok) r = r2 } catch (e) {} }
  if (freeHist && !r.ok) { try { const r2 = await fetch(freeHist, { headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0' } }); if (r2.ok) r = r2 } catch (e) {} }

  const headers = { 'content-type': r.headers.get('content-type') || 'application/json; charset=utf-8', 'x-bw-cache': 'MISS', ...(rlN != null ? { 'x-bw-rl': String(rlN) } : {}), 'cache-control': r.ok ? 'private, max-age=' + Math.min(ttl, 600) : 'no-store' };
  if (!r.ok || (!env.CACHE && !edge)) return new Response(r.body, { status: r.status, headers });
  /* KV braucht einen Text bzw. Stream mit bekannter Länge – darum einmal ganz lesen */
  const body = await r.text();
  /* nc=1: nicht zwischenspeichern (Massenabrufe wie das einmalige Europa-Gelände, schont das KV-Schreibkontingent) */
  /* Overpass meldet Zeitüberschreitung/Überlast mit Status 200 und «remark» – solche Antworten nie speichern (sonst 7 Tage lang «keine Daten») */
  const bad = /overpass/.test(new URL(target).hostname) && /"remark"\s*:\s*"[^"]*(error|timeout|timed out|rate|memory)/i.test(body.slice(-600) + body.slice(0, 600));
  if (!bad && body.length < 24e6 && !nc) {
    if (edge) waitUntil(edge.put(ereq, new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + Math.max(60, Math.round(keep)), 'x-bw-t': String(Date.now()) } })).catch(() => {}));
    if (env.CACHE && (kvStore || !edge)) waitUntil(env.CACHE.put(key, body, { expirationTtl: Math.max(60, keep), metadata: { t: Date.now() } }).catch(() => {}));
  }
  return new Response(body, { status: r.status, headers });
}
