import { J, DB, session, body, rnd, notify, tooMany, logEv } from '../../lib/auth.js';
/* Fehlerbericht eines Nutzers: Beschreibung + letzte Schritte + Angaben zu Version, Gerät, Einstellungen (ohne Schlüssel). Ein Jahr aufbewahrt; der Admin bekommt eine E-Mail. */
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const b = await body(request), text = String(b.text || '').trim().slice(0, 4000); if (text.length < 5) return J({ error: true, reason: 'Bitte kurz beschreiben, was passiert ist' }, 400);
  if (await tooMany(env, 'bug:' + s.email, 6)) return J({ error: true, reason: 'Zu viele Berichte in kurzer Zeit – bitte in 15 Minuten nochmals' }, 429);
  const info = {}; if (b.info && typeof b.info === 'object') for (const k of Object.keys(b.info).slice(0, 40)) { if (/key|token|secret|pass/i.test(k)) continue; const v = b.info[k]; info[k] = typeof v === 'string' ? v.slice(0, k === 'set' ? 30000 : 400) : typeof v === 'number' || typeof v === 'boolean' ? v : null }
  const ev = (Array.isArray(b.ev) ? b.ev : []).slice(-200).map(e => ({ t: +e.t || 0, k: String(e.k || '').slice(0, 40), d: String(e.d || '').slice(0, 240) }));
  const id = rnd(4), rec = { id, at: Date.now(), email: s.email, name: ((s.u.vorname || '') + ' ' + (s.u.name || '')).trim(), text, info, ev, done: false };
  await DB(env).put('bug:' + id, JSON.stringify(rec), { expirationTtl: 365 * 86400, metadata: { e: rec.email } });
  await logEv(env, s.email, 'Problem gemeldet', 'Nr. ' + id);
  await notify(env, 'Fehlerbericht Nr. ' + id, [rec.name + ' <' + s.email + '>', '', text, '', 'Version ' + (info.ver || '?') + ' · Reiter ' + (info.tab || '?') + ' · ' + (info.view || '') + ' · ' + String(info.ua || '').slice(0, 140), info.lastErr ? 'Letzter Fehler: ' + info.lastErr : '', 'Alle Angaben und die letzten Schritte stehen in der Verwaltung unter «Fehlerberichte».']);
  return J({ ok: true, id });
}
