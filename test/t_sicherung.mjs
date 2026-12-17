/* Nächtliche Sicherung: Schnittstelle /api/cron/backup (nur mit Schlüssel, sonst 404), Seitenweise, nur Nutzerdaten,
   Türsteher lässt sie ohne Sitzung durch, Werkzeug tools/sicherung.js, Verschlüsselung wie im Workflow, Workflow ohne Inhalte im Protokoll.
   Alles mit Attrappen-Speicher (keine echten Daten). Aufruf: node test/t_sicherung.mjs */
import fs from 'node:fs'; import { execSync } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
const B = await import(R + 'functions/api/cron/backup.js'), mw = await import(R + 'functions/_middleware.js'), T = require(R + 'tools/sicherung.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
/* Attrappe KV mit list/getWithMetadata und Seiten */
const st = new Map(), meta = new Map();
const KV = { get: async k => st.has(k) ? st.get(k) : null, put: async (k, v, o) => { st.set(k, v); if (o && o.metadata) meta.set(k, o.metadata) }, delete: async k => st.delete(k),
  getWithMetadata: async k => ({ value: st.has(k) ? st.get(k) : null, metadata: meta.get(k) ?? null }),
  list: async ({ prefix, cursor, limit }) => { const all = [...st.keys()].filter(k => k.startsWith(prefix)).sort(), i = cursor ? +cursor : 0, s = all.slice(i, i + limit);
    return { keys: s.map(name => ({ name })), list_complete: i + limit >= all.length, cursor: String(i + limit) } } };
for (let i = 0; i < 950; i++) await KV.put('u:p' + i + '@example.org', JSON.stringify({ email: 'p' + i + '@example.org' }));
for (let i = 0; i < 30; i++) await KV.put('trip:p1@example.org:' + i, JSON.stringify({ id: i }), { metadata: { t: i } });
await KV.put('cfg:secret', 'SIGNIER'); await KV.put('rst:abc', 'x'); await KV.put('wx:cache1', 'gross'); await KV.put('omerr', '[]'); await KV.put('cfg:team', '{"d":1}');
const TOK = 'a'.repeat(32), env = { CACHE: KV, BACKUP_TOKEN: TOK };
const call = (q, h, e) => B.onRequest({ request: new Request('https://dev.balloonmanager.com/api/cron/backup' + q, { headers: h || {} }), env: e || env });
const auth = { authorization: 'Bearer ' + TOK };
ok((await call('', {})).status === 404, 'ohne Schlüssel → 404');
ok((await call('', { authorization: 'Bearer ' + 'b'.repeat(32) })).status === 404, 'falscher Schlüssel → 404');
ok((await call('', auth, { CACHE: KV })).status === 404, 'BACKUP_TOKEN nicht gesetzt → 404');
ok((await call('', { authorization: 'Bearer kurz' }, { CACHE: KV, BACKUP_TOKEN: 'kurz' })).status === 404, 'zu kurzer Schlüssel gilt nicht');
const g = await (await call('', auth)).json(); ok(g.ok && g.gruppen.includes('u:') && g.gruppen.includes('trip:'), 'Gruppenliste');
ok(!g.gruppen.some(x => x === 'cfg:secret' || x.startsWith('rst') || x === 'wx:' || x === 'omerr' || x === 'rl:' || x === 'mina:'), 'Signierschlüssel, Passwort-Links, Wetter-Zwischenspeicher, Bremsen, Fehlerprotokoll nicht gesichert (wxs: = Wetter einer Fahrt ist Nutzerdaten)');
ok((await call('?p=wx:', auth)).status === 400, 'unbekannte Gruppe abgelehnt');
/* alles holen wie der Workflow */
const lines = []; let seiten = 0;
for (const p of g.gruppen) { let c = ''; for (;;) { const j = await (await call('?p=' + encodeURIComponent(p) + (c ? '&c=' + encodeURIComponent(c) : ''), auth)).json(); seiten++;
  j.eintraege.forEach(e => lines.push(JSON.stringify(e))); if (!j.weiter) break; c = j.weiter } }
ok(lines.length === 950 + 30 + 1, 'alle Konten, Fahrten und cfg:team gesichert (' + lines.length + ')');
ok(seiten >= g.gruppen.length + 2, 'Konten über mehrere Seiten (höchstens 400 je Aufruf)');
const E = lines.map(l => JSON.parse(l)); ok(E.find(e => e.k === 'trip:p1@example.org:3').m.t === 3, 'Metadaten mitgesichert');
ok(!E.some(e => e.k === 'cfg:secret' || e.k === 'rst:abc'), 'nichts Ausgeschlossenes in den Daten');
/* Türsteher */
{ const r = await mw.onRequest({ request: new Request('https://dev.balloonmanager.com/api/cron/backup'), env: { CACHE: KV, AUTH: 'on', ASSETS: { fetch: async () => new Response('x') } }, next: async () => new Response('DURCH') });
  ok((await r.text()) === 'DURCH', 'Türsteher lässt /api/cron/backup ohne Sitzung zur Schnittstelle (die prüft den Schlüssel selbst)') }
{ const r = await mw.onRequest({ request: new Request('https://dev.balloonmanager.com/api/cron/backupx'), env: { CACHE: KV, AUTH: 'on', ASSETS: { fetch: async () => new Response('x') } }, next: async () => new Response('DURCH') });
  ok((await r.text()) !== 'DURCH', 'ähnliche Pfade bleiben gesperrt') }
/* Werkzeug + Verschlüsselung wie im Workflow */
const tmp = fs.mkdtempSync('/tmp/sich-'); fs.writeFileSync(tmp + '/d.ndjson', lines.join('\n') + '\n');
const p = T.pruefen(T.lies(tmp + '/d.ndjson')); ok(p.konten === 950 && p.fahrten === 30 && p.doppelt === 0, 'tools/sicherung.js pruefen zählt richtig');
const w = T.wrangler(T.lies(tmp + '/d.ndjson')); ok(w.length === lines.length && w[0].key && typeof w[0].value === 'string', 'Ausgabe für wrangler kv bulk put');
const KEYENV = { ...process.env, BACKUP_KEY: 'test-schluessel-nur-fuer-den-test' };
execSync(`gzip -9 -c d.ndjson | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_KEY -out s.enc`, { cwd: tmp, env: KEYENV });
const enc = fs.readFileSync(tmp + '/s.enc'); ok(!enc.includes('example.org') && enc.slice(0, 8).toString() === 'Salted__', 'verschlüsselt: keine Adresse im Klartext');
const back = execSync(`openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_KEY -in s.enc | gunzip`, { cwd: tmp, env: KEYENV }).toString();
ok(back === lines.join('\n') + '\n', 'mit dem Schlüssel wieder lesbar, inhaltsgleich');
let falsch = false; try { execSync(`openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass pass:falsch -in s.enc | gunzip`, { cwd: tmp, stdio: 'pipe' }) } catch (e) { falsch = true }
ok(falsch, 'mit falschem Schlüssel nicht lesbar'); fs.rmSync(tmp, { recursive: true });
/* Workflow: nur Zahlen im Protokoll, Schlüssel nur aus Geheimnissen */
const y = fs.readFileSync(R + '.github/workflows/sicherung.yml', 'utf8');
ok(!/cat daten|jq \. |echo "\$\(cat|set -x/.test(y) && /seite\.json/.test(y), 'Workflow gibt keine Inhalte aus');
ok(/secrets\.BACKUP_KEY/.test(y) && /secrets\.BACKUP_TOKEN/.test(y) && !/BACKUP_KEY: ['"][^$]/.test(y), 'Schlüssel nur aus Geheimnissen');
ok(/Require all denied/.test(y) && /--ssl-reqd/.test(y), 'Ablage gesperrt per .htaccess, Übertragung nur verschlüsselt (FTPS)');
console.log(bad ? bad + ' von ' + n + ' fehlgeschlagen' : 'alle ' + n + ' Sicherungs-Tests bestanden'); process.exit(bad ? 1 : 0);
