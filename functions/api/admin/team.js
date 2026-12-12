import { J, DB, body, norm, okMail, teamList, teamMatch, teamAsk, adminOnly } from '../../../lib/auth.js';
/* Nur Admin (prüft jede Funktion selbst, zusätzlich der Türsteher): Team-Liste des Blaser Ballooning Teams – je Zeile eine E-Mail-Adresse oder eine ganze Domain (@firma.ch).
   Einzelne Adresse: wer damit registriert, ist sofort im Team. Domain: Team erst, wenn die Person ihre E-Mail bestätigt hat (Link per Mail).
   Beim Speichern werden bestehende Konten angeglichen: Adresse auf der Liste → Team; Domain auf der Liste → Bestätigungs-Mail;
   über die Liste zugeteilt und nicht mehr drauf → wieder «Registriert». Von Hand zugeteilte Konten bleiben unberührt. */
const DOM = /^@?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
export async function onRequestGet(ctx) { const no = await adminOnly(ctx); if (no) return no; const { env } = ctx; return J({ list: await teamList(env) }) }
export async function onRequestPost(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { request, env } = ctx;
  const b = await body(request), all = String(b.list || '').split(/[,;\s]+/).map(norm).filter(Boolean), bad = [], ok = [];
  for (const x of all) { if (okMail(x)) ok.push(x); else if (DOM.test(x)) ok.push('@' + x.replace(/^@/, '')); else bad.push(x) }
  const list = [...new Set(ok)].slice(0, 500), origin = new URL(request.url).origin;
  await DB(env).put('cfg:team', JSON.stringify(list));
  let on = 0, off = 0, wait = 0, cur;
  do { const l = await DB(env).list({ prefix: 'u:', cursor: cur });
    for (const k of l.keys) { const u = await DB(env).get(k.name, { type: 'json' }); if (!u) continue; const m = teamMatch(list, u.email); let ch = false;
      if (m === 'mail' && !u.team) { u.team = true; u.teamBy = 'list'; u.teamWait = false; on++; ch = true }
      else if (m === 'dom' && !u.team && !u.teamWait) { u.teamWait = true; wait++; ch = true; if (wait <= 50) await teamAsk(env, u, origin) }
      else if (!m && u.team && u.teamBy === 'list') { u.team = false; off++; ch = true }
      else if (!m && u.teamWait) { u.teamWait = false; ch = true }
      if (ch) await DB(env).put(k.name, JSON.stringify(u)) }
    cur = l.list_complete ? null : l.cursor } while (cur);
  return J({ ok: true, list, bad, on, off, wait });
}
