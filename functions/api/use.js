/* Cloudflare Pages Function: /api/use – Verbrauch je Nutzer.
   POST { om, omw, mb, x, hit } – das Tool meldet gebündelt (einmal je Klick), was es wirklich beim Anbieter abgerufen hat:
     om = Open-Meteo-Abrufe, omw = dieselben nach Open-Meteo-Zählweise gewichtet, mb = meteoblue, x = übrige Quellen, hit = aus dem gemeinsamen Speicher.
     Jede Meldung wird als eigener kleiner Eintrag abgelegt (Zahlen in den Metadaten) – so geht bei gleichzeitigen Meldungen nichts verloren.
     Ein KV-Schreibvorgang je Meldung: im bezahlten Workers-Tarif (seit 8.12.2026, bestätigt von David 17.12.2026: 1 Mio. Schreibvorgänge im Monat inbegriffen,
     darüber nur Kosten, kein Ausfall) bewusst so belassen. Im Gratis-Tarif (1000 pro Tag) wäre das die grösste Quelle – dann bündeln.
   Nutzungsstatistik (zusätzlich, nur angemeldet): { a: {Funktion: Anzahl}, s: {Reiter: Sekunden aktiv}, ss: {id, sec}, dv: h|t|d } – gebündelt (alle 5 min und beim Verlassen).
     Ein Tagessatz je Konto (sd:<Tag>:<E-Mail>, 62 Tage, Zahlen nur in den Metadaten): keine Orte, kein Wetter, keine Fahrdaten. Auswertung: lib/weekly.js.
   GET – nur für den Admin: { months: { "2026-12": { "mail": { om, omw, mb, x, hit, t } } } } für den laufenden und den letzten Monat. */
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const num = (v, max) => { v = +v; return v > 0 && isFinite(v) ? Math.min(v, max) : 0 };
const mon = d => d.toISOString().slice(0, 7);

import { whoOf, isAdmin } from '../../lib/auth.js';
import { statMerge } from '../../lib/weekly.js';
export async function onRequest(ctx) {
  const { request, env, waitUntil } = ctx, who = await whoOf(ctx);
  if (!env.CACHE) return J({ error: true, reason: 'kein Speicher (KV CACHE) verbunden' }, 500);
  const now = new Date();
  if (request.method === 'POST') {
    if (!who) return J({ ok: false });
    let b = {}; try { b = await request.json() } catch (e) {}
    const m = { om: num(b.om, 5000), w: Math.round(num(b.omw, 500000) * 10) / 10, mb: num(b.mb, 5000), x: num(b.x, 5000), h: num(b.hit, 50000), t: now.getTime() };
    if ((b.a && typeof b.a === 'object') || (b.s && typeof b.s === 'object')) { const w0 = statMerge(env, who, b, now.getTime()).catch(() => {}); if (typeof waitUntil === 'function') waitUntil(w0); else await w0 }
    /* Orte der Abfragen fürs Admin-Dashboard: grobe Zellen (0,5°) je Reiter und das Land des Aufrufs (Cloudflare) – eigener Schlüssel geo:<Tag>:<Zufall>, bewusst OHNE Konto, 90 Tage */
    if (b.p && typeof b.p === 'object') { const g = {}; let n = 0; for (const k of Object.keys(b.p)) { if (n >= 40) break; const mm = /^(-?\d{1,2}(?:\.5)?),(-?\d{1,3}(?:\.5)?)\|([a-z]{0,10})$/.exec(k); if (!mm || Math.abs(+mm[1]) > 90 || Math.abs(+mm[2]) > 180) continue; g[k] = num(b.p[k], 500); n++ }
      if (n) { const c = String((request.cf && request.cf.country) || '').replace(/[^A-Z]/g, '').slice(0, 2), w2 = env.CACHE.put('geo:' + now.toISOString().slice(0, 10) + ':' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6), '1', { expirationTtl: 90 * 86400, metadata: { g, c } }).catch(() => {}); if (typeof waitUntil === 'function') waitUntil(w2); else await w2 } }
    if (!(m.om + m.mb + m.x + m.h)) return J({ ok: true });
    const key = 'use:' + mon(now) + ':' + who + ':' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6);
    /* sofort antworten; das Schreiben läuft im Hintergrund (ein eigener kleiner Schlüssel je Meldung, keine Sperre) */
    const w = env.CACHE.put(key, '1', { expirationTtl: 70 * 86400, metadata: m }).catch(() => {}); if (typeof waitUntil === 'function') waitUntil(w); else await w;
    return J({ ok: true });
  }
  if (!who || !isAdmin(env, who)) return J({ error: true, reason: 'nur für den Admin' }, 403);
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const months = {};
  for (const mo of [mon(now), mon(prev)]) {
    const out = months[mo] = {}; let cursor, pages = 0;
    do {
      const r = await env.CACHE.list({ prefix: 'use:' + mo + ':', cursor });
      for (const k of r.keys) {
        const p = k.name.split(':'), u = p.slice(2, -1).join(':'), md = k.metadata || {};
        const o = out[u] = out[u] || { om: 0, omw: 0, mb: 0, x: 0, hit: 0, t: 0 };
        o.om += +md.om || 0; o.omw += +md.w || 0; o.mb += +md.mb || 0; o.x += +md.x || 0; o.hit += +md.h || 0; o.t = Math.max(o.t, +md.t || 0);
      }
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor && ++pages < 30);
    if (cursor) months[mo]['…'] = { om: 0, omw: 0, mb: 0, x: 0, hit: 0, t: 0 };
  }
  /* Kreis je Konto (nur wo es eigene Konten gibt): team | reg */
  const groups = {}; try { let c2; do { const r = await env.CACHE.list({ prefix: 'u:', cursor: c2 }); for (const k of r.keys) { const u = await env.CACHE.get(k.name, { type: 'json' }); if (u) groups[u.email] = u.team ? 'team' : 'reg' } c2 = r.list_complete ? null : r.cursor } while (c2) } catch (e) {}
  return J({ months, groups });
}
