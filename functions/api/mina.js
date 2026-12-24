/* Mina – Schnittstelle zum Sprachmodell (Anbieter austauschbar: MINA_PROVIDER, Standard «workers-ai» über die Bindung env.AI; Modell MINA_MODEL).
   GET  → { on, quota } (on=false: nicht eingerichtet oder Paket ohne Mina – die App blendet Mina aus)
   POST { lang, tab, msg, hist, facts, applied? } → { text } oder { calls } (geprüfte Werkzeugaufrufe, der Browser führt sie aus und fragt mit applied nach)
   Nur angemeldet, ab «Aufwind» (lib/plans.js), Reiter muss zum Paket gehören. Tages-Kontingent je Konto und gesamt (KV), Protokoll nur Zähler.
   Gespräche werden nicht gespeichert. */
import { aiLog } from '../../lib/aiuse.js';
import { J, DB, session, body, planOf } from '../../lib/auth.js';
import { tabOk, PLAN_CFG } from '../../lib/plans.js';
import { MODEL_DEFAULT, LIM, quota, toolSchema, checkCall, numbersOk, messages, parse, cleanFacts, about } from '../../lib/mina.js';
const day = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');
async function hash(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))); return [...new Uint8Array(b)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('') }
const minaOk = plan => !!(PLAN_CFG[plan] && PLAN_CFG[plan].mina);
/* Anbieter: nur hier wird das Modell angesprochen */
const PROVIDERS = {
  'workers-ai': { ready: env => !!(env.AI && typeof env.AI.run === 'function'), run: (env, msgs, tools) => env.AI.run(env.MINA_MODEL || MODEL_DEFAULT, { messages: msgs, tools: tools.length ? tools : undefined, max_tokens: LIM.maxTokens, temperature: 0.2 }) }
};
/* Hauptschalter: Mina ist AUS, solange die Variable MINA nicht «on» ist (Entscheid David 12.12.2026: vorerst abgeschaltet) */
const prov = env => env.MINA === 'on' ? PROVIDERS[env.MINA_PROVIDER || 'workers-ai'] : null;
export async function onRequestGet({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const p = prov(env), plan = planOf(env, s.u, s.email);
  return J({ on: !!(p && p.ready(env)) && minaOk(plan), plan: minaOk(plan), setup: !!(p && p.ready(env)), quota: quota(env).user }, 200, { 'cache-control': 'private, no-store' });
}
export async function onRequestPost({ request, env }) {
  const s = await session(request, env); if (!s) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const plan = planOf(env, s.u, s.email); if (!minaOk(plan)) return J({ error: true, code: 'plan', reason: 'Mina gehört zu «Aufwind» und «Höhenflug».' }, 403);
  const p = prov(env); if (!p || !p.ready(env)) return J({ error: true, code: 'off', reason: 'Mina ist noch nicht eingerichtet.' }, 503);
  if (+(request.headers.get('content-length') || 0) > 20000) return J({ error: true, code: 'big' }, 413);
  const b = await body(request), tab = String(b.tab || ''), lang = ['de', 'en', 'fr'].includes(b.lang) ? b.lang : 'de', msg = String(b.msg || '').trim().slice(0, LIM.msg);
  if (!msg) return J({ error: true, code: 'empty' }, 400);
  if (!tabOk(plan, tab)) return J({ error: true, code: 'tab', reason: 'Dieser Reiter gehört zu «Höhenflug».' }, 403);
  const fix = about(msg, lang); if (fix) return J({ text: fix });
  /* Kontingent (vor dem Aufruf zählen; KV ist nicht atomar – kleine Überschreitung bei gleichzeitigen Aufrufen möglich) */
  const kv = DB(env), d = day(), Q = quota(env), ku = 'mina:' + d + ':' + await hash(s.email), ka = 'mina:' + d + ':all';
  const nu = +(await kv.get(ku)) || 0, na = +(await kv.get(ka)) || 0;
  if (nu >= Q.user || na >= Q.all) return J({ error: true, code: 'quota', reason: 'Mina ist für heute ausgelastet.' }, 429);
  await kv.put(ku, String(nu + 1), { expirationTtl: 2 * 86400 }); await kv.put(ka, String(na + 1), { expirationTtl: 2 * 86400 });
  const facts = cleanFacts(b.facts), applied = Array.isArray(b.applied) ? b.applied.slice(0, 6) : null;
  let r; try { const raw = await p.run(env, messages(lang, tab, facts, b.hist, msg, applied), applied ? [] : toolSchema(tab, facts)); await aiLog(env, 'mina', env.MINA_MODEL || MODEL_DEFAULT, raw); r = parse(raw) } catch (e) { return J({ error: true, code: 'model', reason: 'Mina antwortet gerade nicht.' }, 502) }
  if (r.calls.length && !applied) {
    const ok = [], bad = []; for (const c of r.calls.slice(0, 4)) { const x = checkCall(c, tab, facts); if (x.ok) ok.push({ name: x.name, args: x.args }); else bad.push(x.why) }
    if (ok.length) return J({ calls: ok, rejected: bad.length });
    return J({ text: lang === 'en' ? 'I can’t make that change here.' : lang === 'fr' ? 'Je ne peux pas faire ce changement ici.' : 'Diese Änderung kann ich hier nicht vornehmen.', rejected: bad.length });
  }
  let text = r.text.slice(0, 1500);
  if (!text) text = lang === 'en' ? 'I have no answer to that.' : lang === 'fr' ? 'Je n’ai pas de réponse.' : 'Dazu habe ich keine Antwort.';
  if (!numbersOk(text, facts, msg, applied || [])) text = lang === 'en' ? 'I have no value for that from the calculation.' : lang === 'fr' ? 'Je n’ai pas de valeur calculée pour cela.' : 'Dazu habe ich keinen belegten Wert aus der Rechnung.';
  return J({ text });
}
