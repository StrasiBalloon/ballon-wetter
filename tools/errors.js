/* Tägliche Fehlerübersicht aus dem Nutzer-Protokoll (log:<email>:<Tag>:…) für die automatische Auswertung.
   Das Protokoll dieser Aktion ist öffentlich: ausgegeben werden nur Programmfehler, gruppiert und gezählt –
   ohne E-Mail-Adressen, ohne Koordinaten, ohne Texte aus Fehlerberichten der Nutzer. */
const scrub = s => String(s || '').split(' · ')[0].replace(/[\w.+-]+@[\w.-]+\.\w+/g, '…').replace(/-?\d{1,3}\.\d{3,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 180);
const BAD = /^(Fehler|Abruf fehlgeschlagen)$/, MSG = /^(Anzeigefehler|Display error|Erreur d'affichage)/;
async function digest(kv, hours) { hours = hours || 24; const now = Date.now(), since = now - hours * 36e5;
  const days = [new Date(since).toISOString().slice(0, 10), new Date(now).toISOString().slice(0, 10)];
  const keys = (await kv.list('log:')).filter(k => days.some(d => k.includes(':' + d + ':'))).slice(-600), G = {}; let ver = '';
  for (const k of keys) { const ev = await kv.get(k), who = k.split(':')[1]; if (!Array.isArray(ev)) continue;
    for (const e of ev) { if (!e || e.t < since) continue; if (e.k === 'App geöffnet') { const m = /v[\d.]+/.exec(e.d || ''); if (m) ver = m[0] }
      const isM = e.k === 'Meldung' && MSG.test(e.d || ''); if (!BAD.test(e.k) && !isM) continue;
      const id = (isM ? 'Anzeigefehler' : e.k) + ' | ' + scrub(isM ? String(e.d).replace(/^Display error/, 'Anzeigefehler').replace(/^Erreur d'affichage/, 'Anzeigefehler') : e.d), g = G[id] || (G[id] = { n: 0, u: new Set() }); g.n++; g.u.add(who) } }
  let bugs = 0; try { bugs = (await kv.list('bug:')).length } catch (e) {}
  const rows = Object.entries(G).map(([id, g]) => ({ id, n: g.n, users: g.u.size })).sort((a, b) => b.users - a.users || b.n - a.n).slice(0, 40);
  console.log('FEHLERÜBERSICHT ' + hours + ' h · App ' + (ver || '?') + ' · ' + keys.length + ' Protokollblöcke · ' + rows.length + ' Fehlerarten · ' + bugs + ' Fehlerberichte gespeichert');
  for (const r of rows) console.log('FEHLER| ' + r.n + '× bei ' + r.users + ' Nutzer(n) | ' + r.id);
  return rows }
module.exports = { digest, scrub };
if (require.main === module) (async () => { const kv = require('./kv.js').make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt – übersprungen.'); return } await digest(kv, +process.argv[2] || 24) })().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).slice(0, 160)); process.exit(1) });
