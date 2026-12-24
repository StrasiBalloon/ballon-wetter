import { J, ppReady } from '../../../lib/auth.js';
import { subHook } from '../../../lib/ppsub.js';
/* Meldungen von PayPal zum Abo (Abbuchung, Kündigung, Fehlschlag). Dem Inhalt wird nicht vertraut: genommen wird nur die Abo-Nummer,
   der Stand kommt danach direkt von PayPal (lib/ppsub.js subSync). Antwort immer 200, damit PayPal nicht endlos wiederholt. */
export async function onRequestPost({ request, env }) {
  if (!ppReady(env)) return J({ ok: true });
  try { const t = await request.text(); if (t.length < 20000) await subHook(env, JSON.parse(t)) } catch (e) {}
  return J({ ok: true });
}
