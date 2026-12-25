/* Cloudflare Pages Function: /api/jobcam?lat=&lon=&r=&n= – Webcams für das Fahrt-PDF der Überwachung (tools/fahrtpdf.js, GitHub-Aktion).
   Die Aktion hat keine Sitzung und kennt den Windy-Schlüssel nicht. Sie weist sich mit einer Einmal-Marke aus, die sie selbst kurz vorher in den
   Cloudflare-Speicher schreibt (job:tok:<40 Hex>, Ablauf 2 Minuten) – das kann nur, wer den Speicher-Zugang der Aktion hat. Die Marke gilt genau einmal.
   Ohne gültige Marke: 401. Die Antwort ist dieselbe wie /api/webcams (ohne Nebel-KI), der Schlüssel bleibt im Server. */
import { J, DB } from '../../lib/auth.js';
import { onRequestGet as cams } from './webcams.js';
export async function onRequestGet(ctx) {
  const tok = String(ctx.request.headers.get('x-bm-job') || ''); if (!/^[a-f0-9]{40}$/.test(tok)) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  const kv = DB(ctx.env), key = 'job:tok:' + tok; let hit = null; try { hit = await kv.get(key) } catch (e) {}
  if (!hit) return J({ error: true, code: 'login', reason: 'Bitte anmelden' }, 401);
  try { await kv.delete(key) } catch (e) {}
  const u = new URL(ctx.request.url); u.searchParams.delete('fog');
  return cams(Object.assign({}, ctx, { request: new Request(u.toString(), { headers: { accept: 'application/json' } }), data: Object.assign({}, ctx.data, { bmWho: { email: 'job@balloonmanager.invalid' } }) }));
}
