import { J, DB } from '../../../lib/auth.js';
/* Nächtliche Sicherung der Nutzerdaten (Entscheid David 17.12.2026: Daten auch auf dem eigenen Server).
   Aufruf nur mit dem Schlüssel BACKUP_TOKEN (Cloudflare-Variable, Typ Geheimnis) im Kopf «authorization: Bearer …».
   Ohne gesetzten Schlüssel oder mit falschem antwortet die Adresse wie ein unbekannter Pfad (404).
   Liefert je Aufruf eine Seite einer Gruppe: ?p=<Präfix>&c=<Fortsetzung>. Höchstens SEITE Werte je Aufruf (Grenze ~1000 KV-Zugriffe).
   Der GitHub-Lauf «Sicherung» verschlüsselt das Ganze, bevor es auf df.eu geht; im Protokoll stehen nur Zahlen.
   Gesichert werden nur Nutzerdaten. Nicht gesichert: Wetter-Zwischenspeicher, Fehlerprotokolle, Passwort-Links (rst/rstq),
   Bremsen und Tageszähler (rl, nachday, mina, fbn …), der Signierschlüssel der Sitzungen (cfg:secret – nach einer Wiederherstellung meldet man sich einfach neu an) und die Access-Zertifikate. */
export const GRUPPEN = ['u:', 'uname:', 'trip:', 'tripk:', 'tidx:', 'wxs:', 'log:', 'nach:', 'pref:', 'prefold:', 'pay:', 'paid:', 'ord:', 'fol:', 'shr:', 'shrx:', 'trk:', 'trka:', 'trkb:', 'tc:', 'use:', 'lrn:',
  'push:', 'bug:', 'fb:', 'sd:', 'wk:', 'wgk:', 'wgd:', 'wgc:', 'ev:', 'try:', 'cfg:frei', 'cfg:learn', 'cfg:pay', 'cfg:team', 'cfg:vapid', 'cfg:wa'];
const SEITE = 400;
/* Vergleich in gleichbleibender Zeit, damit die Antwortzeit nichts über den Schlüssel verrät */
function gleich(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }
const nf = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
export async function onRequest({ request, env }) {
  const tok = env.BACKUP_TOKEN, h = request.headers.get('authorization') || '';
  if (!tok || tok.length < 24 || !gleich(h, 'Bearer ' + tok)) return nf();
  const kv = DB(env); if (!kv) return J({ ok: false, reason: 'kein Speicher' }, 503);
  const u = new URL(request.url), p = u.searchParams.get('p') || '';
  if (!p) return J({ ok: true, gruppen: GRUPPEN });
  if (!GRUPPEN.includes(p)) return J({ ok: false, reason: 'unbekannte Gruppe' }, 400);
  /* cfg:… sind einzelne Schlüssel, keine Präfixe: genau diesen Schlüssel sichern */
  if (p.startsWith('cfg:')) { const v = await kv.get(p); return J({ ok: true, eintraege: v == null ? [] : [{ k: p, v }], weiter: null }) }
  const l = await kv.list({ prefix: p, cursor: u.searchParams.get('c') || undefined, limit: SEITE });
  const eintraege = [];
  for (const k of l.keys) {
    const r = await kv.getWithMetadata(k.name);
    if (r.value == null) continue;
    const e = { k: k.name, v: r.value }; if (r.metadata != null) e.m = r.metadata; if (k.expiration) e.x = k.expiration;
    eintraege.push(e);
  }
  return J({ ok: true, eintraege, weiter: l.list_complete ? null : l.cursor });
}
