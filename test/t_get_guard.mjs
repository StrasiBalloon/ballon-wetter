/* S-02 Zwischenserver /api/get: Pfad-Positivliste je Quelle, Schlüssel nur dort, Zählung je Konto nach echten Anbieter-Abrufen,
   nc=1 nur Admin, Overpass nur mit Abfragen, die der Server selbst baut. Und: jeder Abruf, den die App macht, geht weiter.
   Ohne Netz: fetch ist nachgestellt. Aufruf: node test/t_get_guard.mjs */
import fs from 'node:fs'; import vm from 'node:vm';
const R = new URL('..', import.meta.url).pathname;
const g = await import(R + 'functions/api/get.js'), GL = await import(R + 'lib/getlist.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const kv = new Map(), CACHE = {
  get: async (k, o) => { const v = kv.get(k); if (v == null) return null; const s = typeof v === 'object' ? v.v : v; return o && o.type === 'json' ? JSON.parse(s) : s },
  getWithMetadata: async k => { const v = kv.get(k); return { value: v == null ? null : new Response(typeof v === 'object' ? v.v : v).body, metadata: v && v.m || null } },
  put: async (k, v, o) => { kv.set(k, o && o.metadata ? { v, m: o.metadata } : v) }, delete: async k => { kv.delete(k) }
};
let calls = []; globalThis.fetch = async u => { calls.push(String(u)); return new Response('{"ok":1,"elements":[]}', { headers: { 'content-type': 'application/json' } }) };
const run = async (url, o = {}) => { const w = []; const r = await g.onRequest({ request: new Request('https://dev.balloonmanager.com/api/get?' + (o.nc ? 'nc=1&' : '') + 'url=' + encodeURIComponent(url), { headers: { 'x-bw-act': o.act || 'p1' } }), data: { bmWho: { email: o.who || 'pilot@example.org' } }, env: Object.assign({ CACHE, OM_KEY: 'om-test', MB_KEY: 'mb-test' }, o.env || {}), waitUntil: p => w.push(p) }); const t = await r.text(); await Promise.all(w); return { r, t } };
const reset = () => { kv.clear(); calls = []; g._rlReset() };

/* ---------- 1 Alles, was die App abruft, ist erlaubt ---------- */
const c = {}; c.globalThis = c; vm.createContext(c); vm.runInContext(fs.readFileSync(R + 'core.js', 'utf8'), c); const B = c.B;
const landSrc = fs.readFileSync(R + 'land.js', 'utf8'), lq = /function query\(bb\)\{[\s\S]*?out geom qt;'\}/.exec(landSrc)[0], landQuery = new Function(lq + ';return query')();
const OVP = /const OVP=\[([^\]]+)\]/.exec(landSrc)[1].match(/https:[^']+/g);
const sites = [{ lat: 47.02, lon: 7.65 }], pts = [[47.02, 7.65], [47.1, 7.7]];
const appUrls = [
  B.urlSurface(sites), B.urlProfile(sites[0]), B.urlField(pts, 'icon_d2', B.PL_REG, 2), B.urlLanding(pts),
  B.mbUrl(47, 7.6, '@server'), B.mbAirUrl(47, 7.6, '@server'), B.osmUrl('mid', 470, 50), B.osmUrl('near', 1566, 170), B.osmUrl('mid', 470, 50) + '%0A',
  'https://api.open-meteo.com/v1/elevation?latitude=47,47.1&longitude=7.6,7.7', 'https://api.open-meteo.com/data/dwd_icon_d2/static/meta.json',
  'https://ensemble-api.open-meteo.com/v1/ensemble?latitude=47&longitude=7.6&hourly=wind_speed_10m', 'https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=47&longitude=7&start_date=2026-12-01&end_date=2026-12-02&hourly=temperature_2m',
  'https://geocoding-api.open-meteo.com/v1/search?name=Hasle&count=8&language=de&format=json', 'https://www.meteoblue.com/de/server/search/query3?query=Hasle&itemsPerPage=10&apikey=@server',
  'https://ballonfrieden.ch/wetterstationen/api.php?a=latest', 'https://ballonfrieden.ch/wetterstationen/api.php?a=series&s=BER&from=1',
  'https://aviationweather.gov/api/data/metar?bbox=46,7,47,8&format=json', 'https://aviationweather.gov/api/data/taf?bbox=46,7,47,8&format=json',
  'https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv', 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ber/ogd-smn_ber_t_now.csv',
  'https://customer-api.open-meteo.com/v1/forecast?latitude=47&longitude=7&apikey=eigener'
].concat(OVP.map(u => u + '?data=' + encodeURIComponent(landQuery([46.95, 7.55, 47.05, 7.7]))));
/* jede Adresse im Browser-Code, die über den Zwischenserver gehen kann, muss in der Positivliste stehen (Pfad ohne Abfrage) */
const SRC = fs.readdirSync(R).filter(f => /\.js$/.test(f) && f !== 'sw.js').map(f => [f, fs.readFileSync(R + f, 'utf8')]);
const HOSTS = /https:\/\/((customer-)?(api|ensemble-api|historical-forecast-api|geocoding-api)\.open-meteo\.com|my\.meteoblue\.com|www\.meteoblue\.com\/[a-z]{2}\/server|ballonfrieden\.ch\/wetterstationen\/api|aviationweather\.gov\/api\/data\/|data\.geo\.admin\.ch\/ch\.meteoschweiz\.ogd-smn\/|overpass[a-z.-]*\/api)[^'"`?\s+]*/g;
const lits = new Set(); for (const [f, s] of SRC) for (const m of s.matchAll(HOSTS)) lits.add(m[0]);
const litFix = u => u.endsWith('ogd-smn/') ? u + 'ogd-smn_meta_stations.csv' : u.endsWith('/api/data/') ? u + 'metar' : u.endsWith('/data/') ? u + 'dwd_icon_d2/static/meta.json' : u;
const notOk = [...lits].map(litFix).filter(u => !GL.pathOk(new URL(u)));
ok(lits.size >= 10 && !notOk.length, 'alle ' + lits.size + ' Abruf-Adressen im Browser-Code stehen in der Positivliste' + (notOk.length ? ': fehlt ' + notOk.join(' ') : ''));
reset(); let allOk = true;
for (const u of appUrls) { const { r, t } = await run(u, { who: /my\.meteoblue\.com/.test(u) ? 'david@strasmann.eu' : 'pilot@example.org' }); if (r.status !== 200) { allOk = false; console.log('   ', r.status, u.slice(0, 120), t.slice(0, 120)) } }
ok(allOk, 'alle ' + appUrls.length + ' typischen App-Abrufe (Rechenkern, Overpass, meteoblue, METAR, Stationen, Ortssuche) gehen durch');
ok(calls.some(u => /customer-api\.open-meteo\.com\/v1\/forecast.*apikey=om-test/.test(u)) && calls.some(u => /my\.meteoblue\.com\/packages\/air-1h.*apikey=mb-test/.test(u)), 'Server-Schlüssel werden bei den erlaubten Pfaden weiter angehängt');
ok(!calls.some(u => /\/data\/.*apikey/.test(u)) && !calls.some(u => /historical.*apikey=om-test/.test(u)), 'Statusdateien und historische Prognosen ohne Schlüssel');
/* Overpass-Vorlagen auf dem Server = Vorlagen im Browser */
ok(JSON.stringify(Object.fromEntries(Object.entries(B.OSM_LV).map(([k, v]) => [k, { dlat: v.dlat, dlon: v.dlon, groups: v.groups }]))) === JSON.stringify(GL.OSM_LV), 'Overpass-Kachelabfragen: Server-Vorlage gleich core.js OSM_LV');
ok(GL.landQ('1,2,3,4') === landQuery([1, 2, 3, 4]), 'Overpass-Landeraum: Server-Vorlage gleich land.js query()');

/* ---------- 2 Pfad-Positivliste und Schlüssel ---------- */
reset();
{ const { r } = await run('https://my.meteoblue.com/packages/basic-1h?lat=47&lon=7&apikey=@server'); ok(r.status === 403 && !calls.length, 'meteoblue-Paket, das die App nicht nutzt → 403, kein Abruf mit Server-Schlüssel') }
{ const { r } = await run('https://api.open-meteo.com/v1/archive?latitude=47&longitude=7'); ok(r.status === 403 && !calls.length, 'Open-Meteo-Pfad ausserhalb der Liste → 403') }
{ const { r } = await run('https://aviationweather.gov/cgi-bin/x'); ok(r.status === 403 && !calls.length, 'aviationweather ausserhalb /api/data/metar|taf → 403') }
{ const { r } = await run('https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ber/ogd-smn_ber_t_historical_2020-2029.csv'); ok(r.status === 403 && !calls.length, 'MeteoSchweiz: nur Stationsliste und «t_now»-Dateien, grosse Archivdateien → 403') }
{ const { r } = await run('https://data.geo.admin.ch/ch.swisstopo.irgendwas/x.csv'); ok(r.status === 403 && !calls.length, 'data.geo.admin.ch ausserhalb MeteoSchweiz-Stationen → 403') }
/* ---------- 3 Overpass nur serverseitig gebaut ---------- */
{ const { r } = await run('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent('[out:json];node(1,2,3,4);out;')); ok(r.status === 403 && !calls.length, 'freie Overpass-Abfrage → 403') }
{ const big = landQuery([40, 0, 50, 10]); const { r } = await run('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(big)); ok(r.status === 403 && !calls.length, 'Overpass-Landeraum mit riesigem Ausschnitt → 403') }
{ const q = landQuery([46.95, 7.55, 47.05, 7.7]).replace('out geom qt;', 'out geom qt;node(1,2,3,4);out;'); const { r } = await run('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)); ok(r.status === 403 && !calls.length, 'Overpass-Vorlage mit angehängter Zusatzabfrage → 403') }
{ reset(); const q = landQuery([46.95, 7.55, 47.05, 7.7]); await run('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)); ok(calls.length === 1 && new URL(calls[0]).searchParams.get('data') === GL.landQ('46.95,7.55,47.05,7.7'), 'Overpass: weitergereicht wird die vom Server gebaute Abfrage') }

/* ---------- 4 Zählung je Konto nach echten Anbieter-Abrufen (nicht je Kennung) ---------- */
reset();
{ let last; for (let i = 0; i < 8; i++) last = await run('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=t' + i, { act: 'gleich', env: { LIMIT_CALLS: '5' } });
  ok(last.r.status === 429 && /"code":"limit"/.test(last.t) && calls.length === 5, 'gleiche Kennung: nach 5 Anbieter-Abrufen ist Schluss (429), 5 Abrufe beim Anbieter (' + calls.length + ')');
  const h = await run('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=t0', { act: 'gleich', env: { LIMIT_CALLS: '5' } }); ok(h.r.status === 200 && h.r.headers.get('x-bw-cache') === 'HIT', 'Treffer aus dem Speicher zählen nicht (weiter 200)');
  const o = await run('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=anders', { who: 'zwei@example.org', env: { LIMIT_CALLS: '5' } }); ok(o.r.status === 200, 'anderes Konto hat sein eigenes Kontingent');
  const a = await run('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=admin', { who: 'david@strasmann.eu', env: { LIMIT_CALLS: '5' } }); ok(a.r.status === 200, 'Admin ohne Grenze') }
reset();
{ let last; for (let i = 0; i < 4; i++) last = await run('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=d' + i, { env: { LIMIT_CALLS: '100', LIMIT_DAY: '3' } }); ok(last.r.status === 429 && calls.length === 3, 'Tagesgrenze je Konto (LIMIT_DAY)') }
reset();
{ let st = []; for (let i = 0; i < 30; i++) st.push((await run('https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7&hourly=s' + i)).r.status); ok(st.every(s => s === 200), 'Standardgrenze lässt normale Nutzung (30 Abrufe am Stück) durch') }

/* ---------- 5 nc=1 nur für den Admin ---------- */
reset();
{ const u = 'https://api.open-meteo.com/v1/elevation?latitude=47&longitude=7';
  await run(u, { nc: 1 }); await run(u, { nc: 1 }); ok(calls.length === 1, 'nc=1 ohne Admin: wird trotzdem gespeichert, zweiter Abruf aus dem Speicher (' + calls.length + ' Abruf)');
  reset(); await run(u, { nc: 1, who: 'david@strasmann.eu' }); await run(u, { nc: 1, who: 'david@strasmann.eu' }); ok(calls.length === 2, 'nc=1 für den Admin: nicht gespeichert (Massenabruf Gelände)') }


/* ---------- meteoblue nur für berechtigte Konten (Stand 16.12.2026: Admin), 0 Abrufe für alle anderen ---------- */
{ const MBU = B.mbUrl(47, 7.6, '@server'), AIR = B.mbAirUrl(47, 7.6, '@server');
  reset(); const a = await run(MBU, { who: 'pilot@example.org' }), b = await run(AIR, { who: 'pilot@example.org' });
  ok(a.r.status === 403 && /mb_paket/.test(a.t) && b.r.status === 403 && !calls.some(u => /meteoblue/.test(u)), 'meteoblue: Konto ohne Berechtigung → 403 «nicht im Paket», 0 Abrufe beim Anbieter');
  reset(); const c1 = await run(MBU, { who: 'david@strasmann.eu' }); ok(c1.r.status === 200 && calls.filter(u => /my\.meteoblue\.com/.test(u)).length === 1 && /apikey=mb-test/.test(calls.find(u => /meteoblue/.test(u))), 'meteoblue: Admin darf, Server-Schlüssel wird angehängt');
  reset(); kv.set('u:mb@example.org', JSON.stringify({ email: 'mb@example.org', mb: true })); const c2 = await run(MBU, { who: 'mb@example.org' }); ok(c2.r.status === 200, 'meteoblue: Konto mit Feld mb:true darf (Schalter für das Abo-Modell)');
  reset(); const own = await run(B.mbUrl(47, 7.6, 'eigener-schluessel'), { who: 'pilot@example.org' }); ok(own.r.status === 200 && calls.some(u => /apikey=eigener-schluessel/.test(u)) && !calls.some(u => /mb-test/.test(u)), 'meteoblue: eigener Schlüssel des Nutzers läuft auf dessen Rechnung und bleibt erlaubt');
  reset(); const anon = await g.onRequest({ request: new Request('https://dev.balloonmanager.com/api/get?url=' + encodeURIComponent(MBU)), data: {}, env: { CACHE, MB_KEY: 'mb-test' }, waitUntil: p => p }); ok(anon.status !== 200 && !calls.some(u => /meteoblue/.test(u)), 'meteoblue: ohne Konto kein Abruf');
  /* gespeicherte Antwort wird nicht an Unberechtigte ausgeliefert */
  reset(); await run(MBU, { who: 'david@strasmann.eu' }); const calls0 = calls.length; const leak = await run(MBU, { who: 'pilot@example.org' }); ok(leak.r.status === 403 && calls.length === calls0, 'meteoblue: auch ein Treffer im Zwischenspeicher geht nur an Berechtigte');
  /* 429: eine Stunde sperren */
  reset(); const f0 = globalThis.fetch; globalThis.fetch = async u => { calls.push(String(u)); return new Response('{"error_message":"credits"}', { status: 429 }) };
  const r1 = await run(MBU, { who: 'david@strasmann.eu' }); const nBefore = calls.length; const r2 = await run(B.mbUrl(47.5, 7.9, '@server'), { who: 'david@strasmann.eu' }); globalThis.fetch = f0;
  ok(r1.r.status === 429 && kv.has('mb:block') && r2.r.status === 503 && /mb_credits/.test(r2.t) && calls.length === nBefore, 'meteoblue: HTTP 429 → Sperre für eine Stunde (KV), danach kein Abruf mehr, saubere Meldung «Guthaben aufgebraucht»') }
console.log(bad ? bad + ' von ' + n + ' Zwischenserver-Schutz-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Zwischenserver-Schutz-Tests bestanden'); process.exit(bad ? 1 : 0);
