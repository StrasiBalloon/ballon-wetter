/* Cloudflare Pages Function: /api/frei – Liste der Nutzer ohne Abrufgrenze (z. B. nach einer PayPal-Spende). Nur der Admin darf lesen und ändern.
   GET → { list: [...] } · POST { add: "mail" } oder { del: "mail" } */
import { whoOf, isAdmin } from '../../lib/auth.js';
/* Identität nur aus Sitzung oder geprüftem Access-Nachweis (lib/auth.js whoOf), nie aus einem mitgeschickten Kopf */
export async function onRequest(ctx) {
  const { request, env } = ctx;
  const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  const who = await whoOf(ctx);
  if (!who || !isAdmin(env, who)) return J({ error: true, reason: 'nur für den Admin' }, 403);
  if (!env.CACHE) return J({ error: true, reason: 'kein Speicher (KV CACHE) verbunden' }, 500);
  let list = ((await env.CACHE.get('cfg:frei', { type: 'json' }).catch(() => null)) || []).map(x => String(x).toLowerCase());
  if (request.method === 'POST') {
    let b = {}; try { b = await request.json() } catch (e) {}
    const m = String(b.add || b.del || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return J({ error: true, reason: 'ungültige E-Mail' }, 400);
    list = list.filter(x => x !== m); if (b.add) list.push(m);
    await env.CACHE.put('cfg:frei', JSON.stringify(list));
  }
  return J({ list });
}
