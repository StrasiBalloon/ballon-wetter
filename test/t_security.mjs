/* Sicherheit: Köpfe, einheitliche 404, nichts aus test/docs/tools/lib ausgeliefert, App-Dateien nur mit Sitzung, Bremse,
   Konto-Abfragen ohne Rückschluss, Honigtopf, überall abmelden, Datenexport, Wasserzeichen, Geheimnis-Scan.
   Aufruf: node test/t_security.mjs */
import fs from 'node:fs'; import { execSync } from 'node:child_process';
const R = new URL('..', import.meta.url).pathname;
const mw = await import(R + 'functions/_middleware.js'), A = await import(R + 'lib/auth.js'), reg = await import(R + 'functions/api/auth/register.js'), login = await import(R + 'functions/api/auth/login.js'), out = await import(R + 'functions/api/auth/logout.js'), exp = await import(R + 'functions/api/auth/export.js'), learn = await import(R + 'functions/api/learn.js');
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const NF = '<!DOCTYPE html><title>Nicht gefunden</title>', ASSETS = { fetch: async q => new URL(q.url).pathname === '/404.html' ? new Response(NF) : new Response('STATISCH') };
const env = { CACHE, AUTH: 'on', ASSETS }; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const H = 'https://dev.balloonmanager.com', rq = (p, o = {}) => new Request(H + p, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json', 'accept-language': 'de-CH', 'cf-connecting-ip': o.ip || '10.0.0.1' }, o.cookie ? { cookie: o.cookie } : {}, o.h || {}), body: o.body ? JSON.stringify(o.body) : undefined });
const run = (p, o, e) => mw.onRequest({ request: rq(p, o), env: e || env, next: async () => new Response('APP', { headers: { 'content-type': 'text/plain' } }) });
await CACHE.put('u:p@example.org', JSON.stringify({ email: 'p@example.org', vorname: 'P', name: 'Q', pv: 0, ver: true, pw: await A.hashPw('geheim-12345') }));
const ck = (await A.makeCookie(env, { email: 'p@example.org', pv: 0 })).split(';')[0];
/* 1 Köpfe */
{ const r = await run('/api/me', { cookie: ck }); ok(r.headers.get('x-content-type-options') === 'nosniff' && r.headers.get('referrer-policy') && r.headers.get('x-frame-options') === 'SAMEORIGIN' && /geolocation=\(self\)/.test(r.headers.get('permissions-policy')) && /max-age=31536000/.test(r.headers.get('strict-transport-security')) && r.headers.get('x-robots-tag') === 'noindex, nofollow' && /frame-ancestors 'self'/.test(r.headers.get('content-security-policy-report-only')), 'Sicherheitsköpfe auf Antworten der Functions (nosniff, Referrer, Rahmen, Berechtigungen, HSTS, noindex, CSP meldend)') }
{ const h = fs.readFileSync(R + '_headers', 'utf8'); ok(/X-Content-Type-Options: nosniff/.test(h) && /X-Robots-Tag: noindex/.test(h) && /\/de\/\*\n  ! X-Robots-Tag/.test(h) && /Content-Security-Policy-Report-Only/.test(h), '_headers: dieselben Köpfe für statische Dateien, Einstiegsseite indexierbar') }
{ const rb = fs.readFileSync(R + 'robots.txt', 'utf8'); ok(/Allow: \/de\//.test(rb) && /Disallow: \/\n/.test(rb) && /GPTBot/.test(rb) && /ClaudeBot/.test(rb), 'robots.txt: nur Einstiegsseite, KI-Crawler ausgeschlossen') }
/* Jede Programmdatei der App (von index.html geladen) steht in der Schutzliste APP und in _routes.json – ausser den bewusst freien der Ansichtsseite track.html */
{ const FREE = ['core.js', 'map.js', 'track.js'], h = fs.readFileSync(R + 'index.html', 'utf8'), L = [...h.matchAll(/<script src="([^"]+\.js)"/g)].map(m => m[1].replace(/^\//, '')), rt = JSON.parse(fs.readFileSync(R + '_routes.json', 'utf8')).include;
  const miss = L.filter(x => !FREE.includes(x) && !(mw.APP.test('/' + x) && rt.includes('/' + x))); ok(L.length > 20 && !miss.length && FREE.every(x => L.includes(x)), 'alle ' + L.length + ' Programmdateien der App geschützt (APP + _routes.json), frei nur ' + FREE.join(', ') + (miss.length ? ' – FEHLEN: ' + miss.join(', ') : '')) }
/* 2 nichts ausliefern aus Quellen/Tests/Doku – Antwort wie ein unbekannter Pfad */
for (const p of ['/test/t_auth.mjs', '/docs/sicherheit.md', '/tools/learn.js', '/lib/auth.js', '/functions/_middleware.js', '/.github/workflows/tests.yml', '/README.md', '/CLAUDE.md', '/schluessel.js', '/server-php/api/index.php']) {
  const r = await run(p, { cookie: ck }), t = await r.text(); ok(r.status === 404 && t === NF, p + ' → 404 wie ein unbekannter Pfad (auch angemeldet)') }
{ const r1 = await run('/docs/x', {}, { CACHE, ASSETS }); ok(r1.status === 404, 'auch auf der Hauptseite (Cloudflare Access, eigene Anmeldung aus) nie ausgeliefert') }
{ const rt = JSON.parse(fs.readFileSync(R + '_routes.json', 'utf8')).include; ok(['/docs/*', '/test/*', '/tools/*', '/lib/*', '/app.js', '/i18n.json', '/track-admin.js'].every(x => rt.includes(x)) && rt.length <= 100, '_routes.json leitet diese Pfade über den Türsteher (' + rt.length + ' Regeln, höchstens 100)') }
/* 3 App-Dateien nur mit Sitzung */
{ const a = await run('/app.js'), b = await run('/app.js', { cookie: ck }), c = await run('/track-admin.js', { cookie: ck }), rt = JSON.parse(fs.readFileSync(R + '_routes.json', 'utf8')).include; ok(a.status === 404 && await a.text() === NF && await b.text() === 'APP' && c.status === 404 && !['/core.js', '/map.js', '/track.js', '/konto-form.js'].some(x => rt.includes(x)), 'Programmteile der App ohne Sitzung 404, mit Sitzung geliefert; track-admin.js nur für den Betreiber; Kartenansicht (core.js) frei für Ansichts-Links') }
/* 4 Bremse */
{ let last; for (let i = 0; i < mw.BURST + 1; i++) last = await mw.onRequest({ request: rq('/api/me', { ip: '10.7.7.7', cookie: ck }), env, next: async () => new Response('{}') }); ok(last.status === 429 && last.headers.get('retry-after') === '10' && /einen Moment warten/.test(await last.text()), 'mehr als ' + mw.BURST + ' Anfragen in 10 s je IP → 429 mit klarem Text (drosseln statt sperren)');
  let b2; for (let i = 0; i < 41; i++) b2 = mw.burst(new Request(H + '/api/x', { headers: { 'cf-connecting-ip': '10.8.8.8', 'user-agent': 'python-requests/2.31' } })); ok(b2 === true, 'Programme ohne Sprache/mit Skript-Kennung: tiefere Grenze (40)') }
/* 5 Anmeldung ohne Rückschluss */
{ const L = async b => { const r = await login.onRequestPost({ request: rq('/api/auth/login', { body: b, ip: '10.1.1.' + Math.floor(Math.random() * 200) }), env }); return { st: r.status, j: await r.json() } };
  const a = await L({ email: 'p@example.org', passwort: 'falsch-0000' }), b = await L({ email: 'gibtsnicht@example.org', passwort: 'falsch-0000' }), c = await L({ email: 'p@example.org', passwort: 'geheim-12345', website: 'x' });
  ok(a.st === 401 && b.st === 401 && a.j.reason === b.j.reason && c.st === 401, 'Anmeldung: gleiche Antwort für falsches Passwort und unbekanntes Konto; Honigtopf-Feld → abgelehnt');
  const src = fs.readFileSync(R + 'functions/api/auth/login.js', 'utf8'); ok(/checkPw\(String\(b\.passwort \|\| ''\), u \? u\.pw : DUMMY\)/.test(src) && /'try:inip:'/.test(src) && /'try:inp:'/.test(src), 'gleiche Rechenzeit auch ohne Konto (Passwort-Prüfung gegen Platzhalter), Bremse je Konto+IP, je IP und je Konto (nur Fehlschläge)') }
{ const G = b => reg.onRequestPost({ request: rq('/api/auth/register', { body: Object.assign({ vorname: 'A', name: 'B', passwort: 'geheim-12345', agb: true, mails: true, ort: 'Testdorf', land: 'CH' }, b), ip: '10.2.2.' + Math.floor(Math.random() * 200) }), env });
  const a = await G({ email: 'p@example.org' }), ja = await a.json(), h = await G({ email: 'neu9@example.org', website: 'spam' }), jh = await h.json();
  ok(a.status === 200 && ja.ok && ja.check && !a.headers.get('set-cookie') && jh.ok && jh.check && !store.has('u:neu9@example.org'), 'Registrierung mit vorhandener Adresse: gleiche Antwort wie neu (Hinweis an den Inhaber per Mail); Honigtopf: nichts angelegt') }
/* 6 überall abmelden */
{ await out.onRequest({ request: rq('/api/auth/logout', { body: { all: true }, cookie: ck }), env }); const s = await A.session(rq('/api/me', { cookie: ck }), env); ok(!s && JSON.parse(store.get('u:p@example.org')).pv === 1, '«Auf allen Geräten abmelden»: alte Sitzungen ungültig') }
/* 7 Datenexport */
{ await CACHE.put('trip:p@example.org:t1', JSON.stringify({ id: 't1', title: 'Testfahrt' })); await CACHE.put('nach:p@example.org:n1', JSON.stringify({ id: 'n1', tracks: [] }));
  const c2 = (await A.makeCookie(env, { email: 'p@example.org', pv: 1 })).split(';')[0], r = await exp.onRequestGet({ request: rq('/api/auth/export', { cookie: c2 }), env }), t = await r.text(), j = JSON.parse(t);
  ok(r.status === 200 && /attachment/.test(r.headers.get('content-disposition')) && j.konto.email === 'p@example.org' && !('pw' in j.konto) && !('pv' in j.konto) && j.gespeicherteFahrten.length === 1 && j.nachrechnungen.length === 1 && Array.isArray(j.liveFahrten), 'Meine Daten herunterladen: Konto ohne Passwort, Fahrten, Nachrechnungen, Live-Fahrten');
  const r2 = await exp.onRequestGet({ request: rq('/api/auth/export'), env }); ok(r2.status === 401, 'Export nur angemeldet, nur eigenes Konto') }
/* 8 Wasserzeichen im Lernmodell */
{ await CACHE.put('cfg:learn', JSON.stringify({ w: 1 })); await CACHE.put('u:q@example.org', JSON.stringify({ email: 'q@example.org', pv: 0, ver: true }));
  const c1 = (await A.makeCookie(env, { email: 'p@example.org', pv: 1 })).split(';')[0], c3 = (await A.makeCookie(env, { email: 'q@example.org', pv: 0 })).split(';')[0];
  const a = await (await learn.onRequestGet({ request: rq('/api/learn', { cookie: c1 }), env })).json(), b = await (await learn.onRequestGet({ request: rq('/api/learn', { cookie: c3 }), env })).json();
  ok(/^[0-9a-f]{12}$/.test(a.wm) && a.wm !== b.wm && a.exp > Date.now() && !/@/.test(JSON.stringify(a)), 'Lernmodell: Kennung je Konto (unauffällig, ohne Adresse) und Ablaufdatum') }
/* 9 Geheimnis-Scan (aktueller Stand): keine Schlüssel, keine fremden Mailadressen */
{ const files = execSync('git ls-files', { cwd: R }).toString().split('\n').filter(f => f && !/\.(png|jpg|jpeg|webp|webm|mp4|ico|gif)$/i.test(f) && fs.existsSync(R + f));
  const KEY = /re_[A-Za-z0-9]{20,}|fc-[a-f0-9]{24,}|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|sk_(live|test)_[A-Za-z0-9]{10,}|xox[bp]-[A-Za-z0-9-]{10,}|ghp_[A-Za-z0-9]{30,}|VAPID_PRIVATE\s*[=:]\s*['"]?[A-Za-z0-9_-]{40,}|apikey=[A-Za-z0-9]{16,}/;
  const OKMAIL = /^(david@strasmann\.eu|noreply@balloonmanager\.com|[^@]+@[a-z0-9.-]*example(\.(org|com))?|[^@]+@users\.noreply\.github\.com|vorname\.name@beispiel\.ch)$/i;
  let keys = [], mails = new Set(); for (const f of files) { if (f === 'test/t_security.mjs') continue; const t = fs.readFileSync(R + f, 'utf8'); if (KEY.test(t)) keys.push(f); for (const m of t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[a-z]{2,}/g) || []) if (!OKMAIL.test(m) && !/\.(png|svg|js|css)$/.test(m)) mails.add(m) }
  ok(!keys.length, 'keine Schlüssel im Repository (' + files.length + ' Dateien geprüft)' + (keys.length ? ': ' + keys.join(', ') : ''));
  ok(!mails.size, 'keine Mailadressen ausser Betreiber und Testadressen (@example.org)' + (mails.size ? ': ' + mails.size + ' gefunden' : '')) }
{ const t = fs.readFileSync(R + 'LICENSE', 'utf8'); ok(/Alle Rechte vorbehalten/.test(t) && /OpenStreetMap/.test(t), 'LICENSE: alle Rechte vorbehalten, Drittdaten mit eigenen Lizenzen genannt') }
console.log(bad ? bad + ' FEHLER' : 'alle ' + n + ' Sicherheits-Tests bestanden'); process.exit(bad ? 1 : 0);
