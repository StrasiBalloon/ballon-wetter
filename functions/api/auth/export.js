import { J, DB, session, getUser } from '../../../lib/auth.js';
import { bookList, actList, rkey, pointsSince, pubRide } from '../../../lib/track.js';
/* Meine Daten herunterladen (Recht auf Herausgabe): Konto, Einstellungen (Cloud je Konto, mit bewahrten älteren Fassungen), gespeicherte Fahrten, Nachrechnungen, eigene Live-Fahrten mit allen Punkten,
   Protokoll der letzten 30 Tage. Ohne Passwort-Hash, Sitzungs-Version und interne Kennungen anderer Konten. Nur das eigene Konto. */
const DROP = ['pw', 'pv', 'rem', 'remDay', 'remFor'];
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const kv = DB(env), u = Object.assign({}, await getUser(env, s.email)); for (const k of DROP) delete u[k];
  const list = async pre => { const out = []; let cur; do { const l = await kv.list({ prefix: pre, cursor: cur }); for (const k of l.keys) { const v = await kv.get(k.name, { type: 'json' }).catch(() => null); if (v) out.push(v) } cur = l.list_complete ? null : l.cursor } while (cur); return out };
  const ids = new Set(await bookList(kv, s.email)); for (const x of await actList(kv)) if (x.o === s.email) ids.add(x.id);
  const rides = []; for (const id of ids) { const r = await kv.get(rkey(id), { type: 'json' }); if (!r || r.owner !== s.email) continue; const p = pubRide(r, s.email); delete p.pid; p.points = await pointsSince(kv, r, 0); rides.push(p) }
  const out = { exportiert: new Date().toISOString(), konto: u, gespeicherteFahrten: await list('trip:' + s.email + ':'), nachrechnungen: await list('nach:' + s.email + ':'), liveFahrten: rides, protokoll: await list('log:' + s.email + ':'),
    einstellungen: (await kv.get('pref:' + s.email, { type: 'json' }).catch(() => null)) || null, einstellungenFrueher: await list('prefold:' + s.email + ':'), pushAbos: ((await kv.get('push:' + s.email, { type: 'json' }).catch(() => null)) || []).length, hinweis: 'Positionen der Live-Fahrten: s=Laufnummer, t=Zeit (ms), la/lo=Breite/Länge, a=Höhe m – alle Felder wie gesendet.' };
  return new Response(JSON.stringify(out, null, 1), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="balloon-manager-meine-daten.json"' } });
}
