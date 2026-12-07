import { J, DB, body, norm, okMail, teamList } from '../../../lib/auth.js';
/* Nur Admin (der Türsteher prüft): Team-Liste = E-Mail-Adressen des Blaser Ballooning Teams. Wer mit einer dieser Adressen registriert, kommt in den Kreis «Team».
   Beim Speichern werden bestehende Konten angeglichen: Adresse auf der Liste → Team; über die Liste zugeteilt und nicht mehr drauf → wieder «Registriert».
   Von Hand in der Verwaltung zugeteilte Konten bleiben unberührt. */
export async function onRequestGet({ env }) { return J({ list: await teamList(env) }) }
export async function onRequestPost({ request, env }) {
  const b = await body(request), all = String(b.list || '').split(/[,;\s]+/).map(norm).filter(Boolean), bad = all.filter(m => !okMail(m)), list = [...new Set(all.filter(okMail))].slice(0, 500);
  await DB(env).put('cfg:team', JSON.stringify(list));
  let on = 0, off = 0, cur;
  do { const l = await DB(env).list({ prefix: 'u:', cursor: cur });
    for (const k of l.keys) { const u = await DB(env).get(k.name, { type: 'json' }); if (!u) continue; const want = list.includes(u.email);
      if (want && !u.team) { u.team = true; u.teamBy = 'list'; on++; await DB(env).put(k.name, JSON.stringify(u)) }
      else if (!want && u.team && u.teamBy === 'list') { u.team = false; off++; await DB(env).put(k.name, JSON.stringify(u)) } }
    cur = l.list_complete ? null : l.cursor } while (cur);
  return J({ ok: true, list, bad, on, off });
}
