/* Balloon Manager – Türsteher. Nur aktiv, wenn die eigene Anmeldung eingeschaltet ist (AUTH=on oder DEV-Adresse, siehe lib/auth.js);
   sonst läuft jede Anfrage unverändert durch (Hauptseite: Cloudflare Access wie bisher).
   Aktiv: Seite und Schnittstellen brauchen eine gültige Sitzung. Die E-Mail aus der Sitzung wird als cf-access-authenticated-user-email
   an die übrigen Funktionen weitergegeben; ein vom Browser oder von Access mitgeschickter Kopf gleichen Namens wird vorher entfernt. */
import { session, J, isAdmin, enabled, DB, accessEmail, accessCheck, accessMsg, planOf } from '../lib/auth.js';
import { tabOk } from '../lib/plans.js';
/* Programmteile einzelner Reiter nur für Pakete mit diesem Reiter (Planungshilfe gesperrt, nicht nur ausgeblendet) */
const TABJS = { '/alps.js': 'alpen', '/eco.js': 'eco', '/ziel.js': 'ziel' };
/* track/ingest: Geräte senden mit Geräte-Token ohne Sitzung – der Endpunkt prüft selbst (Token oder Sitzung).
   track/view: Ansichts-Link einer einzelnen Fahrt ohne Konto – nur mit gültigem Schlüssel, liefert nur Spur und Bordwerte dieser Fahrt.
   jobcam: Webcams für das Fahrt-PDF der Überwachung – nur mit einer Einmal-Marke, die die GitHub-Aktion selbst in den Speicher schreibt (functions/api/jobcam.js).
   widget: Ampeln für das Widget auf dem Startbildschirm – ohne Sitzung nur mit gültigem Widget-Schlüssel und nur lesend; mit Sitzung die eigenen Einstellungen (functions/api/widget.js).
   cron/backup: nächtliche Sicherung – nur mit dem Schlüssel BACKUP_TOKEN, sonst 404 wie ein unbekannter Pfad (functions/api/cron/backup.js).
   shared: geteilte Momentaufnahme einer geplanten Fahrt ohne Konto – nur mit gültiger Kennung, nur diese Fahrt (functions/api/shared.js); share.html und share-view.js sind statisch.
   Die Ansichtsseite track.html und ihre Skripte, Stile und Kartendaten sind statische Dateien und laufen laut _routes.json gar nicht durch diesen Türsteher. */
const OPEN = /^\/api\/(auth\/[a-z]+|me|pay\/config|pay\/ipn|pay\/hook|cron\/(remind|backup)|track\/ingest|track\/view|shared|widget|jobcam|ebt)$/;
/* ebt: Anmeldungen Ballontage – die Funktion prüft Schlüssel oder Admin selbst (ebt.html ist nicht verlinkt). */
async function inner(ctx) {
  const { request, env, next } = ctx, data = ctx.data && typeof ctx.data === 'object' ? ctx.data : null;
  if (!enabled(env, request.url)) {
    /* Hauptseite (Cloudflare Access): Identität nur aus einem geprüften Access-Nachweis – auch wenn Access den E-Mail-Kopf nicht mitschickt.
       Ein mitgeschickter Kopf cf-access-authenticated-user-email (oder x-bm-access) wird immer zuerst entfernt; Admin-Schnittstellen nur für den geprüften Betreiber. */
    const hasTok = request.headers.get('cf-access-jwt-assertion') || /(^|;\s*)CF_Authorization=/.test(request.headers.get('cookie') || '');
    const { email: em, why } = hasTok ? await accessCheck(request, env) : { email: '', why: '' };
    if (data) data.bmWho = { email: em, why };
    if (new URL(request.url).pathname.startsWith('/api/admin/') && !(em && isAdmin(env, em))) return J(why ? { error: true, code: 'access', why, reason: 'nur Admin – ' + accessMsg(why) } : { error: true, reason: 'nur Admin' }, 403);
    if (!hasTok && !request.headers.has('cf-access-authenticated-user-email') && !request.headers.has('x-bm-access')) return next();
    const h0 = new Headers(request.headers); h0.delete('cf-access-authenticated-user-email'); h0.delete('x-bm-access');
    if (em) h0.set('cf-access-authenticated-user-email', em);
    return next(new Request(request, { headers: h0 }));
  }
  const url = new URL(request.url), p = url.pathname;
  if (!DB(env)) return new Response('Anmeldung noch nicht eingerichtet (Speicher fehlt).', { status: 503 });
  const h = new Headers(request.headers);
  /* Nachweis für das Anlegen des Admin-Kontos (und den Hinweis auf der Anmeldeseite): E-Mail aus einem GEPRÜFTEN Access-Nachweis (Signatur, Team, ggf. ACCESS_AUD) –
     auf jeder Adresse, vor der Access steht (dev und am Tag X www, siehe docs/livegang.md). Ohne gültigen Nachweis bleibt der Kopf leer. */
  const acc = p === '/api/auth/register' || p === '/api/me' ? await accessEmail(request, env) : '';
  h.delete('x-bm-access'); if (acc) h.set('x-bm-access', acc);
  h.delete('cf-access-authenticated-user-email');
  const s = await session(request, env);
  if (s) h.set('cf-access-authenticated-user-email', s.email);
  if (data) data.bmWho = { email: s ? s.email : '' };
  const req = new Request(request, { headers: h });
  if (OPEN.test(p)) return next(req);
  /* ohne Sitzung: Schnittstellen 401; die Startseite zeigt die Einstiegsseite in der Sprache des Browsers (/de/, /en/, /fr/), alles andere die Anmeldung */
  /* Programmteile der App nur mit Sitzung – ohne Sitzung wie ein unbekannter Pfad */
  if (APP.test(p) && !s) return notFound(env, url);
  if ((p === '/track-admin.js' || p === '/wxarch-admin.js') && !(s && isAdmin(env, s.email))) return notFound(env, url);
  if (TABJS[p] && s && !tabOk(planOf(env, s.u, s.email), TABJS[p])) return notFound(env, url);
  if (!s) { if (p.startsWith('/api/')) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
    if (p === '/' || p === '/index.html') { const al = String(request.headers.get('accept-language') || '').toLowerCase(), m = /(?:^|,)\s*(de|en|fr)\b/.exec(al), lang = m ? m[1] : 'de'; return new Response(null, { status: 302, headers: { location: url.origin + '/' + lang + '/', 'cache-control': 'no-store', vary: 'Cookie, Accept-Language' } }) }
    return Response.redirect(url.origin + '/login.html', 302) }
  /* Konto angelegt, E-Mail aber noch nicht bestätigt: die Seite lädt (dort steht der Hinweis), die Schnittstellen bleiben zu */
  if (s.u.ver === false && !isAdmin(env, s.email) && p.startsWith('/api/')) return J({ error: true, code: 'verify', reason: 'Bitte zuerst die E-Mail-Adresse bestätigen' }, 403, { 'x-bm-code': 'verify' });
  if (p.startsWith('/api/admin/') && !isAdmin(env, s.email)) return J({ error: true, reason: 'nur Admin' }, 403);
  return next(req);
}

/* ---------- Schutz für alle Antworten (auch auf der Hauptseite mit Cloudflare Access) ----------
   DENY: Quellen, Tests, Doku, Werkzeuge und Konfiguration werden nie ausgeliefert (Antwort wie ein unbekannter Pfad).
   APP:  Programmteile der App nur mit Sitzung (wirkt, sobald die eigene Anmeldung eingeschaltet ist). Ausnahme: i18n.js und i18n.json (Übersetzung der Oberfläche)
         sind statisch und offen – Anmeldung, Anleitung und Tracking-Ansicht laden sie ohne Sitzung, sonst blieben sie für Englisch und Französisch deutsch.
   Bremse: je IP und Instanz höchstens BURST Anfragen an /api/ in 10 s (ohne Sprache/Browserkennung weniger) – drosselt statt sperrt.
   Sicherheitsköpfe: nosniff, Referrer, Rahmen, Berechtigungen, HSTS, noindex für alles ausser der Einstiegsseite, CSP zuerst nur meldend. */
const DENY = /^\/(docs|test|tools|lib|functions|server-php|\.github|\.git)(\/|$)|^\/(README\.md|CLAUDE\.md|EINRICHTUNG-BALLOONMANAGER\.md|LIESMICH\.txt|package\.json|package-lock\.json|schluessel\.js|dem-build\.html|wrangler\.toml)$/;
export const APP = /^\/(app|demv|far|farcore|alps|alpw|vprofil|strasihoehe|strasiwx-calc|strasiwx|strasi|setup|eco|nach|fog|praxis|cockpit|edit|land|step|flow|feedback|kartenwind|stdfahrt|wxsnap|modelle|spalten|gaswx|site|synop|meteo|wxmap|fahrten|live|scenes|metar|stationen|oa|net|tour|ulog|log|konto|sonde|sondeui|sync|units|sites-tpl|profil-sites|fleet-tpl|profil-balloons|profil-setup|maker-tpl|mina|layers|crew|meine|webcam|widgetsel|profil-widget|zielcore|ziel)\.js$/;
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self' https://api.open-meteo.com https://*.open-meteo.com https://api.rainviewer.com https://ballonfrieden.ch https://my.meteoblue.com https://www.paypal.com https://www.sandbox.paypal.com; media-src 'self'; worker-src 'self'; frame-src 'self' https://webcams.windy.com https://www.windy.com https://www.paypal.com https://www.sandbox.paypal.com; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://www.paypal.com https://www.sandbox.paypal.com";
export async function notFound(env, url) {
  let body = 'Not Found'; try { if (env && env.ASSETS) { const r = await env.ASSETS.fetch(new Request(new URL('/404.html', url))); if (r.ok) body = await r.text() } } catch (e) {}
  return new Response(body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
const HITS = new Map(); export const BURST = 120;
export function burst(request, now) {
  now = now || Date.now(); const ip = request.headers.get('cf-connecting-ip') || 'x', bot = !request.headers.get('accept-language') || /curl|wget|python|scrapy|httpclient|go-http|java\//i.test(request.headers.get('user-agent') || '');
  let e = HITS.get(ip); if (!e || now - e.t > 10000) { e = { t: now, n: 0 }; HITS.set(ip, e) } e.n++;
  if (HITS.size > 5000) for (const [k, v] of HITS) if (now - v.t > 10000) HITS.delete(k);
  return e.n > (bot ? 40 : BURST);
}
export function crossPost(request, url) {
  if (/^(GET|HEAD|OPTIONS)$/.test(request.method)) return false; const o = request.headers.get('origin');
  if (!o) return false; if (o === 'null') return true; try { return new URL(o).origin !== url.origin } catch (e) { return true }
}
export function secure(r, p) {
  const h = new Headers(r.headers);
  h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'strict-origin-when-cross-origin'); h.set('x-frame-options', 'SAMEORIGIN');
  h.set('permissions-policy', 'geolocation=(self), camera=(), microphone=(), usb=(), payment=(self)'); h.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  if (!/^\/(de|en|fr)\//.test(p)) h.set('x-robots-tag', 'noindex, nofollow');
  if (!h.has('content-security-policy-report-only')) h.set('content-security-policy-report-only', CSP);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
export async function onRequest(ctx) {
  const url = new URL(ctx.request.url), p = url.pathname;
  /* ebt.balloonmanager.com: alles auf die Seite auf www weiterleiten (302); der Teil hinter # bleibt im Browser erhalten */
  if (url.hostname === 'ebt.balloonmanager.com') return new Response(null, { status: 302, headers: { location: 'https://www.balloonmanager.com/ebt.html', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
  if (DENY.test(p)) return secure(await notFound(ctx.env, url), p);
  /* B-12: Schreibende Anfragen an /api/ aus dem Browser nur von dieser Seite. Das Sitzungs-Cookie (SameSite=Lax) geht auch bei Formularen anderer
     Seiten derselben Domain mit (z. B. b-dev.balloonmanager.com); der Browser schickt bei POST immer Origin mit. Ohne Origin (Geräte, PayPal, Zeitplaner) wie bisher. */
  if (p.startsWith('/api/') && crossPost(ctx.request, url)) return secure(J({ error: true, code: 'origin', reason: 'Anfrage nicht von dieser Seite' }, 403), p);
  if (p.startsWith('/api/') && burst(ctx.request)) return secure(J({ error: true, code: 'limit', reason: 'Zu viele Anfragen in kurzer Zeit – bitte einen Moment warten.' }, 429, { 'retry-after': '10' }), p);
  return secure(await inner(ctx), p);
}
