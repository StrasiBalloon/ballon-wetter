/* Nutzer-Protokoll: was als Fehler gilt (Auswertung 25.12.2026). Kein Fehler: abgelaufene Sitzung (401 eigene Schnittstelle), vom Browser/der App abgebrochene Abrufe,
   Abrufe beim Verlassen der Seite; aufgebrauchtes meteoblue-Guthaben nur einmal als Hinweis. Weiterhin Fehler: eigene Schnittstelle 5xx, fremder Dienst gestört, echte Netzfehler.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_ulogfehl.mjs */
import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const br = await chromium.launch(), ctx = await br.newContext(), p = await ctx.newPage(), H = 'https://www.balloonmanager.com';
await ctx.route('**/*', rt => { const u = new URL(rt.request().url());
  if (u.pathname === '/x.html') return rt.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><script src="/ulog.js"></script>' });
  if (u.pathname === '/ulog.js') return rt.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(R + 'ulog.js', 'utf8') });
  if (u.pathname === '/api/track') return rt.fulfill({ status: 401, body: '{}' }); if (u.pathname === '/api/trips') return rt.fulfill({ status: 500, body: '{}' });
  if (u.pathname === '/api/track/ingest') return rt.fulfill({ status: 409, body: '{"error":true,"code":"ended"}' }); if (u.pathname === '/api/share') return rt.fulfill({ status: 409, body: '{}' });
  if (u.pathname === '/api/get' && /meteoblue/.test(u.search)) return rt.fulfill({ status: 503, body: '{"code":"mb_credits"}' });
  if (u.pathname === '/api/get' && /overpass/.test(u.search)) return rt.fulfill({ status: 522, body: '' });
  if (u.pathname === '/api/slow') return new Promise(() => {}); if (u.pathname === '/api/tot') return rt.abort('connectionrefused'); return rt.fulfill({ status: 200, body: '{}' }) });
await p.goto(H + '/x.html');
const L = await p.evaluate(async () => { const g = u => fetch(u).catch(() => 0);
  await g('/api/track'); await g('/api/trips'); await fetch('/api/track/ingest', { method: 'POST', body: '{}' }).catch(() => 0); await fetch('/api/share', { method: 'POST', body: '{}' }).catch(() => 0); for (let i = 0; i < 3; i++) await g('/api/get?url=' + encodeURIComponent('https://my.meteoblue.com/packages/air-1h?x=1')); await g('/api/get?url=' + encodeURIComponent('https://overpass-api.de/api/interpreter'));
  const c = new AbortController(), q = fetch('/api/slow', { signal: c.signal }).catch(() => 0); c.abort(); await q; await g('/api/tot');
  window.dispatchEvent(new Event('pagehide')); await g('/api/tot'); window.dispatchEvent(new Event('pageshow')); return window.BWU.BUF.map(e => e.k + ' | ' + e.d) });
const has = re => L.filter(x => re.test(x)).length;
ok(has(/api\/track/) === 0, 'abgelaufene Sitzung (401) wird nicht als Fehler notiert');
ok(has(/track\/ingest/) === 0, 'Live-Senden an beendete Fahrt (409) wird nicht als Fehler notiert');
ok(has(/Abruf fehlgeschlagen \| POST \/api\/share → HTTP 409/) === 1, '409 auf anderen Schnittstellen bleibt notiert');
ok(has(/Abruf fehlgeschlagen \| GET \/api\/trips → HTTP 500/) === 1, 'eigene Schnittstelle mit 500 bleibt ein Fehler');
ok(has(/meteoblue/) === 1 && has(/^Hinweis \| meteoblue-Guthaben/) === 1, 'meteoblue-Guthaben aufgebraucht: ein Hinweis statt dreier Fehler');
ok(has(/overpass-api\.de → HTTP 522/) === 1, 'gestörter fremder Dienst wird notiert');
ok(has(/api\/slow/) === 0, 'von der App abgebrochener Abruf wird nicht notiert');
ok(has(/^Netzfehler \| GET \/api\/tot/) === 1, 'echter Netzfehler einmal notiert – der zweite beim Verlassen der Seite nicht');
await br.close(); console.log(bad ? bad + ' von ' + n + ' fehlgeschlagen' : 'alle ' + n + ' Protokoll-Fehler-Tests bestanden'); process.exit(bad ? 1 : 0);
