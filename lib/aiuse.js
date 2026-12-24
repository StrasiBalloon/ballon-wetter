/* Token-Verbrauch der KI-Funktionen (Mina, Webcam-Nebel) fürs Admin-Dashboard (Wunsch David 24.12.2026).
   Je Aufruf ein kleiner Schlüssel ai:<Tag>:<Zeit+Zufall>, Zahlen nur in den Metadaten, OHNE Konto und ohne Inhalt der Anfrage, 400 Tage.
   Liefert das Modell keine Zahlen (usage fehlt), wird nur der Aufruf gezählt (i = o = 0, u = 0). Fehler beim Schreiben bleiben still – nie die Antwort aufhalten. */
const n = v => { v = Math.round(+v); return v > 0 && isFinite(v) ? Math.min(v, 5e6) : 0 };
export function usageOf(r) { const u = (r && (r.usage || (r.result && r.result.usage))) || null; if (!u) return { i: 0, o: 0, u: 0 };
  return { i: n(u.prompt_tokens != null ? u.prompt_tokens : u.input_tokens), o: n(u.completion_tokens != null ? u.completion_tokens : u.output_tokens), u: 1 } }
export async function aiLog(env, kind, model, r) {
  try { const kv = env && (env.USERS || env.CACHE); if (!kv) return; const now = Date.now(), t = usageOf(r);
    await kv.put('ai:' + new Date(now).toISOString().slice(0, 10) + ':' + now.toString(36) + Math.random().toString(36).slice(2, 6), '1', { expirationTtl: 400 * 86400, metadata: { k: String(kind).slice(0, 12), m: String(model || '').split('/').pop().slice(0, 40), i: t.i, o: t.o, u: t.u } }) } catch (e) {}
}
