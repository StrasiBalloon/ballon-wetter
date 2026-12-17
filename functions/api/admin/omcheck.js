import { J, adminOnly } from '../../../lib/auth.js';
/* Nur Admin: Diagnose «Wetterdienst antwortet nicht». Fragt Open-Meteo einmal frisch an (ohne Zwischenspeicher) – kostenloser Zugang und
   Kundenzugang mit dem Server-Schlüssel – und meldet je Weg Status, Dauer und Fehlertext. Der Schlüssel erscheint nie in der Antwort. */
const Q = '/v1/forecast?latitude=47.03&longitude=7.65&hourly=temperature_2m,wind_speed_10m&models=icon_d2&forecast_days=1';
async function probe(url) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Blaser-Ballooning-Wetter/1.0 (Diagnose)' }, cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(25000) });
    const b = await r.text();
    let msg = ''; try { const j = JSON.parse(b); msg = j.reason || j.error_message || (j.hourly ? 'Daten ok (' + (j.hourly.time || []).length + ' Stunden)' : '') } catch (e) { msg = b.slice(0, 120) }
    return { status: r.status, ms: Date.now() - t0, msg: String(msg).replace(/apikey=[^&\s]+/gi, 'apikey=…').slice(0, 200) };
  } catch (e) { return { status: 0, ms: Date.now() - t0, err: String(e && e.name || '') + ': ' + String(e && e.message || e).replace(/apikey=[^&\s]+/gi, 'apikey=…').slice(0, 200) } }
}
export async function onRequestGet(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const env = ctx.env;
  const free = await probe('https://api.open-meteo.com' + Q);
  const cust = env.OM_KEY ? await probe('https://customer-api.open-meteo.com' + Q + '&apikey=' + encodeURIComponent(env.OM_KEY)) : { skip: 'OM_KEY nicht gesetzt' };
  const fehler = ((env.CACHE ? await env.CACHE.get('omerr', { type: 'json' }).catch(() => null) : null) || []).map(e => ({ ...e, t: new Date(e.t).toISOString() }));
  return J({ at: new Date().toISOString(), frei: free, kunde: cust, fehler }, 200);
}
