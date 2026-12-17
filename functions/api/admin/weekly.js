import { J, adminOnly } from '../../../lib/auth.js';
import { buildReport, weeklyRun } from '../../../lib/weekly.js';
/* Nur Admin: Wochenauswertung der Nutzungsstatistik. ?send=0 (Standard) zeigt sie als Seite, ?send=1 schickt sie sofort an den Admin (ohne den Wochenbeleg zu setzen). */
export async function onRequestGet(ctx) {
  const no = await adminOnly(ctx); if (no) return no; const { env, request } = ctx, q = new URL(request.url).searchParams;
  if (q.get('send') === '1') { const r = await weeklyRun(env, Date.now(), true); return J({ ok: r.sent, sent: r.sent, why: r.why || '' }, r.sent ? 200 : 502) }
  const r = await buildReport(env, Date.now());
  return new Response('<!DOCTYPE html><meta charset="utf-8"><title>Wochenauswertung</title><body style="margin:16px;max-width:900px">' + r.html + '<p><a href="?send=1">Jetzt per Mail schicken</a></p>', { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
