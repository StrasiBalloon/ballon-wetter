import { J, DB, body, sha, rnd, isAdmin } from '../../lib/auth.js';
import { blocked, strike } from '../../lib/track.js';
import { EBT, checkData, NATIONS, ID_OK, magicOk } from '../../lib/ebt.js';
/* Anmeldungen Emmentaler Ballontage 2027 (ebt.html). Leser: Schlüssel im Kopf «X-EBT-Key» (nie in der Adresse, damit er nicht in Logs landet).
   Admin (Sitzung, der Türsteher setzt cf-access-authenticated-user-email): sieht alles und schreibt. Falsche Schlüssel werden je IP gebremst. */
const hdr = { 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' };
const fail = (reason, status) => J({ error: true, reason }, status, hdr);
const bad = reason => J({ error: true, reason }, 400, hdr);
const isAdm = (request, env) => { const w = (request.headers.get('cf-access-authenticated-user-email') || '').toLowerCase(); return !!w && isAdmin(env, w) };

export async function onRequestGet({ request, env }) {
  const kv = DB(env); if (!kv) return fail('store', 503);
  const admin = isAdm(request, env), cfg = await kv.get(EBT.cfg, { type: 'json' }).catch(() => null);
  if (!admin) {
    const ip = request.headers.get('cf-connecting-ip') || 'x', key = String(request.headers.get('x-ebt-key') || '').trim();
    if (!key) return fail('key', 404);
    if (await blocked(kv, 'ebt', ip)) return fail('locked', 429);
    if (!cfg || !cfg.k || key.length > 200 || (await sha(key)) !== (await sha(cfg.k))) { await strike(kv, 'ebt', ip); return fail('key', 404) }
  }
  const img = new URL(request.url).searchParams.get('img');
  if (img) return serveImg(kv, img);
  const data = (await kv.get(EBT.data, { type: 'json' })) || {};
  const out = { admin, upd: data.upd || 0, pilots: data.pilots || [], helfer: data.helfer || [], meta: (await kv.get(EBT.meta, { type: 'json' })) || {}, files: (await kv.get(EBT.files, { type: 'json' })) || {} };
  if (admin) out.key = cfg && cfg.k ? cfg.k : null;
  return J(out, 200, hdr);
}

/* Datei eines Piloten (Bild oder PDF): nur wer den Schlüssel oder Admin ist, und nur, wenn die Datei zum Piloten gehört */
async function serveImg(kv, q) {
  const [pid, id] = String(q).split(':');
  if (!ID_OK.test(pid || '') || !ID_OK.test(id || '')) return fail('img', 404);
  const files = (await kv.get(EBT.files, { type: 'json' })) || {}, f = (files[pid] || []).find(x => x.id === id);
  if (!f) return fail('img', 404);
  const buf = await kv.get(EBT.img(pid, id), { type: 'arrayBuffer' });
  if (!buf) return fail('img', 404);
  return new Response(buf, { headers: Object.assign({ 'content-type': f.type, 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' }, hdr) });
}

export async function onRequestPost({ request, env }) {
  const kv = DB(env); if (!kv) return fail('store', 503);
  if (!isAdm(request, env)) return fail('admin', 403);
  if (Number(request.headers.get('content-length') || 0) > 6.5 * 1024 * 1024) return fail('size', 413);
  const b = await body(request), a = String(b.action || '');
  const data = (await kv.get(EBT.data, { type: 'json' })) || { pilots: [], helfer: [] };
  const files = (await kv.get(EBT.files, { type: 'json' })) || {}, meta = (await kv.get(EBT.meta, { type: 'json' })) || {};

  if (a === 'data') {
    const r = checkData(b); if (r.err) return bad(r.err);
    /* Dateien und Nationen von Piloten, die es nicht mehr gibt, entfernen */
    const keep = new Set(r.v.pilots.map(p => p.id));
    for (const pid of Object.keys(files)) if (!keep.has(pid)) { for (const f of files[pid]) await kv.delete(EBT.img(pid, f.id)); delete files[pid] }
    for (const pid of Object.keys(meta)) if (!keep.has(pid)) delete meta[pid];
    await kv.put(EBT.data, JSON.stringify({ pilots: r.v.pilots, helfer: r.v.helfer, upd: Date.now() }));
    await kv.put(EBT.files, JSON.stringify(files)); await kv.put(EBT.meta, JSON.stringify(meta));
    return J({ ok: true, pilots: r.v.pilots.length, helfer: r.v.helfer.length }, 200, hdr);
  }

  if (a === 'meta') {
    const pid = String(b.pid || ''), nation = String(b.nation || '');
    if (!data.pilots || !data.pilots.some(p => p.id === pid)) return bad('Pilot unbekannt');
    if (!NATIONS.includes(nation)) return bad('Nation unbekannt');
    meta[pid] = { nation }; await kv.put(EBT.meta, JSON.stringify(meta));
    return J({ ok: true }, 200, hdr);
  }

  if (a === 'img') {
    const pid = String(b.pid || ''), type = String(b.type || ''), d64 = String(b.data || '');
    const name = String(b.name || '').replace(/[\\/:*?"<>|`]/g, '_').slice(0, 120) || 'datei';
    if (!data.pilots || !data.pilots.some(p => p.id === pid)) return bad('Pilot unbekannt');
    if (!EBT.IMG[type]) return bad('Dateityp nicht erlaubt (Bild oder PDF)');
    if (d64.length > Math.ceil(EBT.MAX_IMG * 4 / 3) + 8 || !/^[A-Za-z0-9+/]*={0,2}$/.test(d64)) return bad('Datei zu gross (höchstens 4 MB)');
    const bin = Uint8Array.from(atob(d64), c => c.charCodeAt(0));
    if (bin.length > EBT.MAX_IMG) return bad('Datei zu gross (höchstens 4 MB)');
    if (!magicOk(bin, type)) return bad('Dateiinhalt passt nicht zum Typ');
    const list = files[pid] || [];
    if (list.length >= EBT.MAX_FILES) return bad('höchstens ' + EBT.MAX_FILES + ' Dateien je Pilot');
    const id = rnd(8);
    await kv.put(EBT.img(pid, id), bin.buffer);
    list.push({ id, name, type, size: bin.length, t: Date.now() }); files[pid] = list;
    await kv.put(EBT.files, JSON.stringify(files));
    return J({ ok: true, id }, 200, hdr);
  }

  if (a === 'imgdel') {
    const pid = String(b.pid || ''), id = String(b.id || '');
    const list = files[pid] || [];
    if (!list.some(f => f.id === id)) return bad('Datei unbekannt');
    await kv.delete(EBT.img(pid, id));
    files[pid] = list.filter(f => f.id !== id); if (!files[pid].length) delete files[pid];
    await kv.put(EBT.files, JSON.stringify(files));
    return J({ ok: true }, 200, hdr);
  }

  /* Neuer Schlüssel: der alte Link ist sofort ungültig */
  if (a === 'newkey') { const k = rnd(32); await kv.put(EBT.cfg, JSON.stringify({ k })); return J({ ok: true, key: k }, 200, hdr) }
  return bad('unbekannte Aktion');
}
