/* Prüfung B (17.12.2026): Server, Sicherheit, Datenschutz, Anbindungen – Nachweise für die Korrekturen B-03 … B-12.
   Ohne Netz (fetch nachgestellt), PHP-Teile nur, wenn «php» installiert ist. Aufruf: node test/t_server_b.mjs */
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const R = new URL('..', import.meta.url).pathname;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(); let writes = 0;
const KV = { get: async (k, o) => { const v = store.get(k); if (v == null) return null; const s = typeof v === 'object' ? v.v : v; return o && o.type === 'json' ? JSON.parse(s) : s },
  getWithMetadata: async k => { const v = store.get(k); return { value: v == null ? null : new Response(typeof v === 'object' ? v.v : v).body, metadata: v && v.m || null } },
  put: async (k, v, o) => { writes++; store.set(k, o && o.metadata ? { v, m: o.metadata } : v) }, delete: async k => { store.delete(k) },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const env = { CACHE: KV, AUTH: 'on' }, H = 'https://dev.balloonmanager.com';
const A = await import(R + 'lib/auth.js'), g = await import(R + 'functions/api/get.js'), mw = await import(R + 'functions/_middleware.js');

/* B-03/B-04 Zwischenserver: Frist beim Anbieter, Antwort nie als Seite ausführbar */
{ let sig = null; globalThis.fetch = async (u, o) => { sig = o && o.signal; return new Response('<html>x</html>', { headers: { 'content-type': 'text/html' } }) };
  const r = await g.onRequest({ request: new Request(H + '/api/get?url=' + encodeURIComponent('https://ballonfrieden.ch/wetterstationen/api.php?a=list')), data: { bmWho: { email: 'p@example.org' } }, env: { CACHE: KV } });
  ok(r.status === 200 && /sandbox/.test(r.headers.get('content-security-policy') || '') && /default-src 'none'/.test(r.headers.get('content-security-policy')), 'Zwischenserver: Antwort fremder Quellen mit CSP «sandbox» (nie als Seite der eigenen Adresse ausführbar)');
  ok(sig && typeof sig.aborted === 'boolean', 'Zwischenserver: Abruf beim Anbieter mit Zeitlimit (AbortSignal)');
  const r2 = await g.onRequest({ request: new Request(H + '/api/get?url=x'), data: { bmWho: { email: 'p@example.org' } }, env: { CACHE: KV } });
  ok(r2.status === 400 && /sandbox/.test(r2.headers.get('content-security-policy') || ''), 'Zwischenserver: auch Fehlerantworten mit CSP «sandbox»') }
{ const src = fs.readFileSync(R + 'functions/api/get.js', 'utf8'); ok(/< 300000\) return; EL\[ek\]/.test(src), 'Fehlerprotokoll omerr: höchstens ein KV-Schreiben je Anbieter, Status und 5 min (Schreibkontingent)') }
/* Zeitlimit auch bei Windy, Gelände, Resend, PayPal */
{ const F = { 'functions/api/webcams.js': /AbortSignal\.timeout\(10000\)/, 'functions/api/dem/[[p]].js': /AbortSignal\.timeout\(20000\)[\s\S]*AbortSignal\.timeout\(8000\)/, 'lib/auth.js': /resend\.com[\s\S]{0,400}tSig\(10000\)/, 'functions/api/pay/capture.js': /tSig\(25000\)/, 'functions/api/pay/create.js': /tSig\(20000\)/, 'functions/api/pay/ipn.js': /tSig\(15000\)/ };
  ok(Object.entries(F).every(([f, re]) => re.test(fs.readFileSync(R + f, 'utf8'))), 'Zeitlimit bei Windy, Gelände (df.eu und GitHub), Resend und PayPal') }

/* B-06 Username-Prüfung: kein KV-Schreiben je Tastendruck, trotzdem gebremst */
{ const UN = await import(R + 'functions/api/auth/uname.js'); UN._unqReset(); writes = 0; let last = null;
  for (let i = 0; i < UN.LIM + 2; i++) last = await UN.onRequestGet({ request: new Request(H + '/api/auth/uname?n=pilot' + i, { headers: { 'cf-connecting-ip': '10.7.7.7' } }), env });
  ok(writes === 0 && last.status === 429, 'Username-Prüfung: ' + (UN.LIM + 2) + ' Abfragen ohne KV-Schreiben, danach 429') }

/* B-07 Passwort vergessen: je Adresse gebremst, auch mit immer neuen E-Mail-Adressen */
{ const FG = await import(R + 'functions/api/auth/forgot.js'); store.clear(); writes = 0;
  const fg = i => FG.onRequestPost({ request: new Request(H + '/api/auth/forgot', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.8.8.8' }, body: JSON.stringify({ email: 'x' + i + '@example.org' }) }), env });
  for (let i = 0; i < 12; i++) await fg(i); const w12 = writes; for (let i = 12; i < 200; i++) await fg(i);
  ok(w12 <= 24 && writes === w12, 'Passwort vergessen mit 200 erfundenen Adressen von einer IP: nach 12 Anfragen keine KV-Schreibvorgänge mehr (' + writes + ' statt 200)') }

/* B-08 Konto löschen: auch Nutzungszähler, Abrufzähler, Mail-Belege */
{ store.clear(); const e = 'del@example.org', mon = new Date().toISOString().slice(0, 7);
  for (const k of ['u:' + e, 'use:' + mon + ':' + e + ':abc1', 'rmail:' + e + ':r30:123', 'nachday:' + e + ':2026-12-17', 'rl:' + e, 'rlc:' + e, 'use:' + mon + ':other@example.org:x']) store.set(k, k.startsWith('u:') ? JSON.stringify({ email: e }) : '1');
  await A.wipeUser(env, e); const left = [...store.keys()];
  ok(left.length === 1 && left[0] === 'use:' + mon + ':other@example.org:x', 'Konto löschen entfernt Nutzungszähler (use:), Abrufzähler (rl:, rlc:), Mail-Belege (rmail:) und Tageszähler (nachday:) – fremde bleiben') }

/* B-09 Widget: Zähler je Schlüssel im Zwischenspeicher, nicht im KV */
{ const api = await import(R + 'functions/api/widget.js'), WL = await import(R + 'lib/widget.js'); store.clear();
  const C = new Map(); globalThis.caches = { default: { match: async q => C.has(q.url) ? new Response(C.get(q.url)) : undefined, put: async (q, r) => { C.set(q.url, await r.text()) } } };
  const E = 'w@example.org', key = 'bmw_' + 'a'.repeat(32), h = await A.sha(key);
  store.set('u:' + E, JSON.stringify({ email: E, pv: 0, ver: true })); store.set(WL.keyKey(h), JSON.stringify({ email: E, at: Date.now() })); store.set(WL.cfgKey(E), JSON.stringify({ kh: h, kinds: ['region'], days: 2 }));
  writes = 0; let st = []; for (let i = 0; i < api.RATE + 2; i++) st.push((await api.onRequestGet({ request: new Request(H + '/api/widget?k=' + key, { headers: { 'cf-connecting-ip': '10.1.1.1' } }), env })).status);
  delete globalThis.caches;
  ok(writes === 0 && st.slice(0, api.RATE).every(s => s === 200) && st.slice(api.RATE).every(s => s === 429), 'Widget: ' + api.RATE + ' Abrufe je Schlüssel ohne KV-Schreiben, danach gebremst') }

/* B-12 Türsteher: schreibende Anfragen aus fremden Seiten (Origin) abgewiesen */
{ const run = (m, o) => mw.onRequest({ request: new Request(H + '/api/prefs', { method: m, headers: Object.assign({ 'content-type': 'application/json' }, o ? { origin: o } : {}), body: m === 'POST' ? '{}' : undefined }), env, next: async () => new Response('{}', { status: 200 }), data: {} });
  ok((await run('POST', 'https://b-dev.balloonmanager.com')).status === 403 && (await run('POST', 'null')).status === 403, 'POST mit fremder Origin (auch Nachbar-Subdomain, «null») → 403');
  ok((await run('POST', H)).status !== 403 || (await (await run('POST', H)).json()).code !== 'origin', 'POST von der eigenen Seite → nicht wegen Origin abgewiesen');
  ok(mw.crossPost(new Request(H + '/api/pay/ipn', { method: 'POST' }), new URL(H)) === false && mw.crossPost(new Request(H + '/api/x', { method: 'GET', headers: { origin: 'https://evil.example' } }), new URL(H)) === false, 'ohne Origin (PayPal, Geräte) und bei GET wie bisher') }

/* CSP: Middleware und _headers gleich (Windy-Player, PDF-Bibliotheken) */
{ const m = fs.readFileSync(R + 'functions/_middleware.js', 'utf8'), hd = fs.readFileSync(R + '_headers', 'utf8'), a = /const CSP = "([^"]+)"/.exec(m)[1], b = /Content-Security-Policy-Report-Only: (.+)/.exec(hd)[1].trim();
  ok(a === b, 'CSP der Functions und der statischen Dateien gleich') }

/* Datenschutz: alle Anbieter genannt (de, en, fr) */
{ const d = fs.readFileSync(R + 'datenschutz.html', 'utf8');
  ok(['Open-Meteo', 'meteoblue', 'ballonfrieden', 'MapTiler', 'swisstopo', 'Windy', 'Workers AI', 'Resend', 'PayPal', 'Twint', 'GitHub', 'OpenStreetMap', 'Overpass', 'aviationweather.gov', 'data.geo.admin.ch', 'RainViewer', 'openAIP', 'cdnjs'].every(x => d.split(x).length >= 3), 'Datenschutz nennt alle Anbieter (mindestens zweisprachig)') }

/* B-10/B-11 PHP-Server: gleiche Positivliste und Overpass-Neubau wie bei Cloudflare; Formulare nur von der eigenen Seite */
let php = true; try { execFileSync('php', ['-v'], { stdio: 'ignore' }) } catch (e) { php = false }
if (!php) console.log('—    php fehlt: PHP-Teile übersprungen');
else {
  const GL = await import(R + 'lib/getlist.js'), b = '46.9,7.5,47.1,7.8', nb = '47.01,7.6,47.03,7.64';
  const cases = [['api.open-meteo.com', '/v1/forecast'], ['api.open-meteo.com', '/v1/archive'], ['my.meteoblue.com', '/packages/air-1h'], ['my.meteoblue.com', '/packages/basic-1h'], ['ballonfrieden.ch', '/wetterstationen/api.php'], ['x.ballonfrieden.ch', '/wetterstationen/api.php'], ['overpass-api.de', '/api/interpreter'], ['overpass-api.de', '/api/status'], ['data.geo.admin.ch', '/ch.meteoschweiz.ogd-smn/ber/ogd-smn_ber_t_now.csv']];
  const qs = [GL.landQ(b), GL.landQ(b) + '\n', GL.osmQ('mid', '47,7.5,47.1,7.65'), GL.osmQ('near', nb), GL.landQ('40,0,48,10'), '[out:json];node(1);out;', GL.landQ(b).replace('wood', 'woodx')];
  const p = JSON.parse(execFileSync('php', ['-r', 'require "' + R + 'server-php/api/getlist.php"; $in = json_decode(stream_get_contents(STDIN), true); echo json_encode(["p" => array_map(fn($c) => gl_path_ok($c[0], $c[1]), $in["c"]), "q" => array_map(fn($q) => gl_ovp_build($q), $in["q"])]);'], { input: JSON.stringify({ c: cases, q: qs }) }).toString());
  ok(JSON.stringify(p.p) === JSON.stringify(cases.map(([h, pa]) => GL.pathOk(new URL('https://' + h + pa)))), 'PHP-Zwischenserver: Pfad-Positivliste wie bei Cloudflare');
  ok(JSON.stringify(p.q) === JSON.stringify(qs.map(q => GL.ovpBuild(q))), 'PHP-Zwischenserver: Overpass-Abfragen wie bei Cloudflare neu gebaut (fremde und zu grosse abgelehnt)');
  const so = (host, o, ref) => execFileSync('php', ['-r', '$_SERVER["HTTP_HOST"]=' + JSON.stringify(host) + ';' + (o ? '$_SERVER["HTTP_ORIGIN"]=' + JSON.stringify(o) + ';' : '') + (ref ? '$_SERVER["HTTP_REFERER"]=' + JSON.stringify(ref) + ';' : '') + 'require "' + R + 'server-php/api/lib.php"; echo same_origin() ? "1" : "0";']).toString();
  ok(so('b-dev.balloonmanager.com', 'https://b-dev.balloonmanager.com') === '1' && so('b-dev.balloonmanager.com', '', 'https://b-dev.balloonmanager.com/api/schutz.php') === '1' && so('b-dev.balloonmanager.com', 'https://evil.example') === '0' && so('b-dev.balloonmanager.com', '') === '0' && so('b-dev.balloonmanager.com', 'null') === '0', 'PHP: Formulare und POST nur von der eigenen Seite (Origin/Referer)');
  const sz = fs.readFileSync(R + 'server-php/api/schutz.php', 'utf8'), gp = fs.readFileSync(R + 'server-php/api/get.php', 'utf8'), ht = fs.readFileSync(R + 'server-php/htaccess.txt', 'utf8');
  ok(/same_origin\(\)/.test(sz) && /gl_path_ok/.test(gp) && /mb_paket/.test(gp) && /getlist\\\.php/.test(ht), 'PHP: Schutz-Seite prüft die Herkunft, Zwischenserver nutzt Positivliste, meteoblue-Schlüssel nur Admin, getlist.php nie ausgeliefert');
}
/* O-9 (Entscheid David 17.12.2026): auf df.eu keine Konten mehr – nur Gelände und Zwischenserver */
{ const ht = fs.readFileSync(R + 'server-php/htaccess.txt', 'utf8'), dp = fs.readFileSync(R + '.github/workflows/deploy-df.yml', 'utf8'), lb = fs.readFileSync(R + 'server-php/api/lib.php', 'utf8');
  ok(!fs.existsSync(R + 'server-php/api/konto.php') && !/konto\.php\?r=/.test(ht) && /\^api\/\(trips\|nach\|learn\|log\|bug\|auth\/\[a-z\]\+\|admin\/\[a-z\]\+\|pay\/\[a-z\]\+\|cron\/remind\)\$ - \[G,L\]/.test(ht) && /\^api\/konto\\\.php\$ - \[G,L\]/.test(ht) && /rm -f out\/api\/konto\.php/.test(dp), 'df.eu: Konto-, Tarif- und Verwaltungsadressen weg (410), konto.php nicht mehr im Repository und nicht im Deploy');
  ok(/RewriteRule \^api\/me\$ api\/me\.php/.test(ht) && /function auth_on\(array \$CFG\): bool \{ return false; \}/.test(lb) && /RewriteRule \^api\/dem\//.test(ht) && /RewriteRule \^api\/\(get\|ping\|frei\|use\)\$/.test(ht), 'df.eu: /api/me meldet «keine Anmeldung», Gelände und Zwischenserver bleiben');
  if (php) ok(execFileSync('php', [R + 'server-php/api/me.php']).toString() === '{"auth":false}', 'df.eu: api/me.php liefert {auth:false}') }
/* Überwachungs-Mail: Höhe in der Einheit des Nutzers, ft glatt und nicht aus gerundeten Metern */
{ const { createRequire } = await import('node:module'), req = createRequire(import.meta.url), W = req(R + 'tools/watchsum.js');
  const s = W.sumOf({ ok: true, lv: 0, end: { lat: 45, lon: 8 }, dist: 100, maxFt: 12480, warns: [], notes: [] }), s2 = W.sumOf({ ok: true, lv: 0, end: { lat: 45, lon: 8 }, dist: 100, maxAlt: 1500.4 });
  ok(/bis 12500 ft$/.test(W.standTxt(s, 'ft')) && /bis 3804 m$/.test(W.standTxt(s, 'm')) && /bis 4900 ft$/.test(W.standTxt(s2, 'ft')), 'Überwachung: «bis 12500 ft» aus dem ft-Wert der Rechnung, Meter-Nutzer weiter in m, ft auf 100 gerundet');
  ok(W.altUnitOf({ f: { 'set.units': { v: { alt: 'ft' } } } }) === 'ft' && W.altUnitOf(null) === 'm' && W.diff({ ok: false }, s, { dist: () => 0 }, 'alpen', 'ft').some(x => /12500 ft/.test(x)), 'Einheit aus pref:<E-Mail> (set.units.alt), «Wieder fahrbar» ebenfalls in ft');
  const w = fs.readFileSync(R + 'tools/watch.js', 'utf8'), na = fs.readFileSync(R + 'functions/api/nach.js', 'utf8');
  ok(/kv\.get\('pref:' \+ e\)/.test(w) && /changeMail\(t, ch, cur, au, SITE, ul, TR\)/.test(w) && /B\.zoneOf\(t\) : null, au, ul, TR\)/.test(w) && /hb\(x\.b\[0\], x\.b\[1\]\)/.test(na), 'Überwachung, Erinnerung und Nachrechnungs-Mail nutzen die Einheit des Kontos') }
console.log(bad ? bad + ' von ' + n + ' Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Server-B-Tests bestanden'); process.exit(bad ? 1 : 0);
