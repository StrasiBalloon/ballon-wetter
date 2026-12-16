import { J, DB, session, isAdmin, tooMany } from '../../lib/auth.js';
import { readBox, IDX, MODELS, REG, grid, KEEP_DAYS } from '../../lib/wxarch.js';
/* Wetterarchiv lesen (lib/wxarch.js, gefüllt vom GitHub-Lauf «Wetterarchiv»).
   GET ?la0=&la1=&lo0=&lo1=&t0=&t1=  (Grad, ms)  → { models: { id: { reg, pl, lats, lons, rows, runs } | { miss } } }   – angemeldet, für «Nachrechnen»
   GET ?status=1                                  → Zustand des Archivs – NUR für den Betreiber, für alle anderen wie ein unbekannter Pfad */
const absent = next => typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
const NC = { 'cache-control': 'private, no-store' };
export async function onRequestGet({ request, env, next }) {
  const u = new URL(request.url), q = k => u.searchParams.get(k), s = await session(request, env);
  if (q('status') != null) {
    if (!s || !isAdmin(env, s.email)) return absent(next);
    const idx = (await DB(env).get(IDX, { type: 'json' }).catch(() => null)) || {};
    const pts = Object.fromEntries(Object.keys(REG).map(r => { const g = grid(r); return [r, g.lats.length * g.lons.length] }));
    return J({ keep: KEEP_DAYS, models: MODELS.map(m => ({ id: m.id, name: m.name, reg: m.reg })), pts, arch: idx.arch || null, d: idx.d || {}, mb: idx.mb || {}, last: idx.last || null }, 200, NC);
  }
  if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  if (await tooMany(env, 'wxa:' + s.email, 30)) return J({ error: true, code: 'limit', reason: 'Zu viele Abrufe aus dem Wetterarchiv – bitte 15 Minuten warten.' }, 429);
  const box = { la0: +q('la0'), la1: +q('la1'), lo0: +q('lo0'), lo1: +q('lo1'), t0: +q('t0'), t1: +q('t1') };
  if (!Object.values(box).every(isFinite) || box.la1 < box.la0 || box.lo1 < box.lo0 || box.t1 < box.t0 || Math.abs(box.la0) > 90 || Math.abs(box.lo0) > 180) return J({ error: true, code: 'action', reason: 'Ungültiger Ausschnitt' }, 400);
  const idx = (await DB(env).get(IDX, { type: 'json' }).catch(() => null)) || {};
  return J({ models: await readBox(DB(env), box, Date.now(), Array.isArray(idx.arch) ? idx.arch : null) }, 200, NC);
}
