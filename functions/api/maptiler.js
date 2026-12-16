/* Cloudflare Pages Function: /api/maptiler – Schlüssel für die MapTiler-Kartenkacheln (map.js).
   Der Schlüssel liegt nur als Cloudflare-Pages-Secret MAPTILER_KEY vor (nie im Repository). Er geht nur an Angemeldete:
   eigene Anmeldung → gültige Sitzung (der Türsteher lässt /api/ ohne Sitzung gar nicht durch), Hauptseite mit Cloudflare Access → geprüfter Access-Nachweis (whoOf).
   Der Browser braucht ihn in den Kachel-Adressen; geschützt ist er dort durch die Einschränkung auf die eigenen Domains im MapTiler-Konto.
   Ohne Secret: { key: null } – die App bleibt bei OpenTopoMap. Antwort nie zwischenspeichern (private, no-store; sw.js legt sie nicht ab). */
import { J, whoOf } from '../../lib/auth.js';
const NS = { 'cache-control': 'private, no-store', vary: 'Cookie' };
export async function onRequestGet(ctx) {
  const who = await whoOf(ctx);
  if (!who) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401, NS);
  const k = String((ctx.env && ctx.env.MAPTILER_KEY) || '').trim();
  return J({ key: /^[A-Za-z0-9_-]{8,128}$/.test(k) ? k : null }, 200, NS);
}
