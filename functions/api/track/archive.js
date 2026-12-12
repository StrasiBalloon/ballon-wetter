import { J, DB, session, isAdmin, tooMany, sha } from '../../../lib/auth.js';
import { no, TK, rkey, bookList, pidxFind, pidxById, archRow, pidOf } from '../../../lib/track.js';
/* Archiv aller beendeten Fahrten – NUR für den Betreiber (isAdmin); für alle anderen wie ein unbekannter Pfad (404).
   Kein Durchsuchen aller Konten oder Fahrten: Index tidx:days (Tage mit Anzahl) und tidx:day:<JJJJ-MM-TT> (Kurzzeilen), siehe lib/track.js.
   GET ?days=1                       → { days: { 'JJJJ-MM-TT': n } }            (daraus Jahr → Monat → Tag)
   GET ?month=JJJJ-MM&cursor=&ty=    → { rides, next, total }                    (neueste zuerst, höchstens TK.ARCHPAGE je Abruf)
   GET ?q=<Name>                     → { hits: [{ id, name }] }                  (Namensindex pidx, höchstens 8)
   GET ?pid=<id>&cursor=&ty=         → { rides, next, total, name }              (Fahrtenbuch dieses Piloten in Seiten, zuletzt beendete zuerst; innerhalb der Seite nach Startzeit)
   Ausgeliefert werden nur Anzeigename (Vorname + Initial) und pid, nie Mailadressen. */
const okTy = t => t === 'hot' || t === 'gas' ? t : null;
/* Für alle ausser dem Betreiber gibt es diesen Pfad nicht: Antwort exakt wie bei einem unbekannten Pfad (weiter an die statischen Dateien → 404). */
const absent = (next) => typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
export async function onRequestGet({ request, env, next }) {
  const s = await session(request, env); if (!s || !isAdmin(env, s.email)) return absent(next);
  const u = new URL(request.url), q = k => u.searchParams.get(k), kv = DB(env), ty = okTy(q('ty')), lim = TK.ARCHPAGE, cur = Math.max(0, Math.floor(+q('cursor') || 0));
  const page = (L, extra) => { const M = ty ? L.filter(x => x.ty === ty) : L; return J(Object.assign({ rides: M.slice(cur, cur + lim), next: cur + lim < M.length ? cur + lim : null, total: M.length }, extra || {})) };
  if (q('days')) return J({ days: (await kv.get('tidx:days', { type: 'json' }).catch(() => null)) || {} });
  if (q('month')) {
    const m = String(q('month')); if (!/^\d{4}-\d{2}$/.test(m)) return no('action', 400);
    const D = (await kv.get('tidx:days', { type: 'json' }).catch(() => null)) || {}, days = Object.keys(D).filter(d => d.startsWith(m + '-')).sort().reverse(), L = [];
    for (const d of days) for (const x of (await kv.get('tidx:day:' + d, { type: 'json' }).catch(() => null)) || []) L.push(Object.assign({ d }, x));
    return page(L);
  }
  if (q('q') != null) { if (await tooMany(env, 'asearch:' + s.email, 240)) return no('limit', 429); return J({ hits: await pidxFind(kv, q('q'), 8, null) }) }
  if (q('pid')) {
    const p = (await pidxById(kv, [String(q('pid'))]))[0]; if (!p) return J({ rides: [], next: null, total: 0, name: '' });
    const ids = (await bookList(kv, p.e)).slice().reverse(), L = [], pid = await pidOf(sha, p.e);
    /* nur die Seite laden (höchstens TK.ARCHPAGE Fahrten je Abruf), Typ-Filter innerhalb der Seite */
    for (const id of ids.slice(cur, cur + lim)) { const r = await kv.get(rkey(id), { type: 'json' }); if (r && r.status === 'ended' && (!ty || archRow(r).ty === ty)) L.push(archRow(r, pid)) }
    L.sort((a, b) => b.t - a.t);
    return J({ rides: L, next: cur + lim < ids.length ? cur + lim : null, total: ids.length, name: p.n });
  }
  return no('action', 400);
}
