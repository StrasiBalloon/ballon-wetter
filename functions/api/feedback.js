import { J, DB, session, body, rnd, notify } from '../../lib/auth.js';
/* Rückmeldung an David (Wunsch 14.12.2026): kurzer Text (höchstens 2000 Zeichen) eines angemeldeten Nutzers. Automatisch dabei nur grobe Angaben
   zur Ansicht (Reiter, Schritt, App-Version, Gerätetyp, Sprache) – keine Wetterdaten, keine Orte; die aktuelle Fahrt nur mit ausdrücklichem Häkchen.
   Gespeichert als fb:<Zeit>:<Zufall> (365 Tage), Eigentümer in den Metadaten (Kontolöschung). Höchstens 10 je Konto und Tag.
   Hinweis-Mail an den Admin ohne Inhalt; schlägt sie fehl, bleibt die Rückmeldung gespeichert. Kein Protokolleintrag mit Inhalt, nur ein Tageszähler. */
export const FB_MAX = 2000, FB_DAY = 10;
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, n);
const pick = (v, L) => L.includes(v) ? v : '';
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const b = await body(request), text = clean(b.text, FB_MAX + 1).trim();
  if (text.length < 3) return J({ error: true, reason: 'Bitte ein paar Worte schreiben' }, 400);
  if (text.length > FB_MAX) return J({ error: true, reason: 'Höchstens ' + FB_MAX + ' Zeichen' }, 400);
  const kv = DB(env), day = new Date().toISOString().slice(0, 10), nk = 'fbn:' + s.email + ':' + day, cnt = +(await kv.get(nk).catch(() => 0)) || 0;
  if (cnt >= FB_DAY) return J({ error: true, code: 'limit', reason: 'Heute schon ' + FB_DAY + ' Rückmeldungen – bitte morgen wieder' }, 429);
  await kv.put(nk, String(cnt + 1), { expirationTtl: 2 * 86400 });
  const c = b.ctx && typeof b.ctx === 'object' ? b.ctx : {};
  const ctx = { tab: clean(c.tab, 20).replace(/[^a-z]/g, ''), step: clean(c.step, 30), ver: clean(c.ver, 30), dev: pick(c.dev, ['Handy', 'Tablet', 'Computer']), lang: pick(c.lang, ['de', 'en', 'fr']) };
  let trip = null;
  if (b.withTrip === true && b.trip && typeof b.trip === 'object') trip = { label: clean(b.trip.label, 120), kind: clean(b.trip.kind, 20), lv: [0, 1, 2].includes(b.trip.lv) ? b.trip.lv : null };
  const at = Date.now(), id = at.toString(36) + rnd(3), rec = { id, at, email: s.email, name: ((s.u.vorname || '') + ' ' + (s.u.name || '')).trim(), text, ctx, trip, read: false };
  await kv.put('fb:' + id, JSON.stringify(rec), { expirationTtl: 365 * 86400, metadata: { e: s.email } });
  /* Zähler für die Statistik (ohne Inhalt, ohne Person) */
  try { const ck = 'stat:fb:' + day; await kv.put(ck, String((+(await kv.get(ck)) || 0) + 1), { expirationTtl: 400 * 86400 }) } catch (e) {}
  try { await notify(env, 'Neue Rückmeldung', ['Eine neue Rückmeldung ist eingegangen.', 'Lesen in der Verwaltung unter «Rückmeldungen».']) } catch (e) {}
  return J({ ok: true, id, left: FB_DAY - cnt - 1 });
}
