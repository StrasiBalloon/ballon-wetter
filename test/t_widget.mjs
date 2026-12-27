/* Widget für den Startbildschirm (Auftrag David 16.12.2026): Schnittstelle /api/widget (Schlüssel gültig, falsch, widerrufen, erneuert, Bremse, Bild),
   Türsteher, Vorberechnung tools/widget.js ohne Netz (Wetter erfunden, test/mock.js, Speicher als Datei), Scriptable-Skript mit einer Attrappe der
   Scriptable-Schnittstelle (ListWidget usw.), und im Browser: Einstellungen (Mein Profil → Widget) und die Auswahl #widget mit Sprung in den Reiter –
   dort muss die Ampel des gewählten Fensters dieselbe sein wie die vorberechnete. Echte iPhones und Android-Geräte prüft dieser Test NICHT.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_widget.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const A = await import(R + 'lib/auth.js'), api = await import(R + 'functions/api/widget.js'), mw = await import(R + 'functions/_middleware.js'), WL = await import(R + 'lib/widget.js');

/* ---------- 1 Schnittstelle ---------- */
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const env = { CACHE, AUTH: 'on' }, H = 'https://dev.balloonmanager.com', E = 'w@example.org';
await CACHE.put('u:' + E, JSON.stringify({ email: E, vorname: 'W', name: 'X', pv: 0, ver: true, plan: 'full', until: Date.now() + 864e5 }));
const ck = (await A.makeCookie(env, { email: E, pv: 0 })).split(';')[0];
const rq = (p, o = {}) => new Request(H + p, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json', 'cf-connecting-ip': o.ip || '10.0.0.9' }, o.cookie ? { cookie: o.cookie } : {}, o.h || {}), body: o.body ? JSON.stringify(o.body) : undefined });
const G = async (p, o) => { const r = await api.onRequestGet({ request: rq(p, o), env }); return { st: r.status, h: r.headers, j: /json/.test(r.headers.get('content-type') || '') ? await r.json() : new Uint8Array(await r.arrayBuffer()) } };
const P = async (b, o) => { const r = await api.onRequestPost({ request: rq('/api/widget', Object.assign({ body: b }, o)), env }); return { st: r.status, j: await r.json() } };
ok((await G('/api/widget')).st === 401 && (await P({ act: 'key' }, {})).st === 401, 'ohne Sitzung und ohne Schlüssel: 401');
{ const r = await G('/api/widget', { cookie: ck }); ok(r.st === 200 && r.j.cfg.days === 3 && r.j.cfg.kinds.join() === 'region' && r.j.on === false && /no-store/.test(r.h.get('cache-control')), 'mit Sitzung: Grundeinstellung Region, 3 Tage, kein Schlüssel') }
{ const r = await P({ act: 'cfg', kinds: ['region', 'alpen', 'boese'], days: 9 }, { cookie: ck }); ok(r.st === 200 && r.j.cfg.kinds.join() === 'region,alpen' && r.j.cfg.days === 5, 'Einstellungen gespeichert und geprüft (unbekannte Art weg, höchstens 5 Tage)') }
const k1 = (await P({ act: 'key' }, { cookie: ck })).j.key;
ok(WL.KEY_RE.test(k1) && ![...store.values()].some(v => String(v).includes(k1)) && store.has('wgk:' + await A.sha(k1)), 'Schlüssel: zufällig (bmw_ + 32 Hex), im Speicher nur sein Hash');
/* Ampeln ablegen (wie die Vorberechnung) */
const today = WL.zday(Date.now()), tom = WL.zday(Date.now() + 864e5);
await CACHE.put('wgd:' + E, JSON.stringify({ at: Date.now() - 6e5, kinds: { region: { at: Date.now(), cells: [{ d: today, w: 'pm', c: 'g', site: 'Hasle' }, { d: tom, w: 'am', c: 'y', site: 'Rüegsau', why: 'Böen' }] }, alpen: { at: Date.now(), cells: [{ d: tom, w: 'am', c: 'r' }] } } }));
{ const r = await G('/api/widget?k=' + k1, { ip: '10.1.1.1' }), s = JSON.stringify(r.j);
  ok(r.st === 200 && r.j.rows.length === 2 && r.j.rows[0].a === 'R' && r.j.rows[0].c.length === 10 && r.j.rows[0].c[1] === 'g' && r.j.rows[0].c[2] === 'y' && r.j.rows[1].c[2] === 'r' && r.j.rows[0].c[0] === 'n', 'gültiger Schlüssel: Raster Art × 5 Tage × Morgen/Abend, fehlende Zellen grau');
  ok(!/Hasle|Rüegsau|Böen|example\.org/.test(s) && r.j.open === 'https://www.balloonmanager.com/login.html?r=%2F%23widget', 'Antwort nur Ampeln und Kürzel – keine Orte, Gründe oder E-Mail; Tippen öffnet die Live-App (auch bei Abruf über dev) → Anmeldung → #widget');
  ok(/private/.test(r.h.get('cache-control')) && /max-age=\d+/.test(r.h.get('cache-control')), 'Cache-Control privat und kurz') }
ok((await G('/api/widget', { ip: '10.1.1.1', h: { 'x-bm-widget': k1 } })).st === 200, 'Schlüssel auch im Kopf X-BM-Widget (Scriptable, nicht in der Adresse)');
{ const r = await G('/api/widget?k=' + k1 + '&fmt=png&l=fr&t=light', { ip: '10.1.1.1' }), b = r.j, dv = new DataView(b.buffer);
  ok(r.st === 200 && r.h.get('content-type') === 'image/png' && b[0] === 137 && b[1] === 80 && dv.getUint32(16) > 100 && dv.getUint32(20) > 40, 'Bild für Android: PNG ' + dv.getUint32(16) + '×' + dv.getUint32(20)) }
ok((await G('/api/widget?k=bmw_' + '0'.repeat(32), { ip: '10.2.2.2' })).st === 401 && (await G('/api/widget?k=quatsch', { ip: '10.2.2.2' })).st === 401, 'falscher Schlüssel: 401');
{ let last; for (let i = 0; i < 21; i++) last = await G('/api/widget?k=bmw_' + String(i).padStart(32, 'a'), { ip: '10.3.3.3' }); ok(last.st === 429 && (await G('/api/widget?k=' + k1, { ip: '10.3.3.3' })).st === 429, 'falsche Schlüssel je Adresse gebremst (nach 20 Fehlversuchen gesperrt)') }
{ let st = []; for (let i = 0; i < api.RATE + 2; i++) st.push((await G('/api/widget?k=' + k1, { ip: '10.4.4.' + (i % 200) })).st); ok(st.filter(x => x === 429).length >= 2 && st.indexOf(429) >= api.RATE - 5, 'gültiger Schlüssel: höchstens ' + api.RATE + ' Abrufe in 15 min (Bremse je Schlüssel)') }
store.delete('try:wgk:' + await A.sha(k1));
const k2 = (await P({ act: 'key' }, { cookie: ck })).j.key;
ok(k2 !== k1 && (await G('/api/widget?k=' + k1, { ip: '10.5.5.5' })).st === 401 && (await G('/api/widget?k=' + k2, { ip: '10.5.5.5' })).st === 200, 'neu erzeugt: alter Schlüssel sofort ungültig, neuer gilt');
{ const r = await P({ act: 'revoke' }, { cookie: ck }); ok(r.j.on === false && (await G('/api/widget?k=' + k2, { ip: '10.6.6.6' })).st === 401 && ![...store.keys()].some(x => x.startsWith('wgk:')), 'widerrufen: Schlüssel ungültig, Eintrag gelöscht') }
{ const r = await G('/api/widget', { cookie: ck }); ok(r.j.list.length === 20 && r.j.list.find(x => x.k === 'region' && x.d === tom && x.w === 'am').site === 'Rüegsau' && r.j.list.find(x => x.k === 'alpen' && x.d === today).why, 'Auswahl für #widget (nur mit Sitzung): Art × Tag × Fenster mit Startplatz und Grund') }
{ const run = (p, o) => mw.onRequest({ request: rq(p, o), env, next: async () => new Response('APP') });
  const a = await run('/api/widget?k=x'), b = await run('/api/widgetx'), c = await run('/widgetsel.js'), d = await run('/profil-widget.js', { cookie: ck });
  ok(await a.text() === 'APP' && b.status === 401 && c.status === 404 && await d.text() === 'APP', 'Türsteher: /api/widget ohne Sitzung erreichbar (prüft selbst), Nachbarpfade zu, App-Teile nur mit Sitzung');
  const rt = JSON.parse(fs.readFileSync(R + '_routes.json', 'utf8')).include; ok(rt.includes('/widgetsel.js') && rt.includes('/profil-widget.js') && !rt.some(x => /^\/widget\//.test(x)), '_routes.json: App-Teile geschützt, Scriptable-Skript statisch') }
{ const src = fs.readFileSync(R + 'functions/api/widget.js', 'utf8'); ok(!/console\./.test(src) && !/console\./.test(fs.readFileSync(R + 'tools/widget.js', 'utf8').replace(/console\.log\('(Widgets aktiv|Widget |Fertig|Zugang|Abbruch|Auskunft)[^;]*/g, '')), 'Schlüssel wird nie protokolliert (Schnittstelle schreibt kein Protokoll, Vorberechnung nur Zählungen)') }
{ await P({ act: 'key' }, { cookie: ck }); await A.wipeUser(env, E); ok(![...store.keys()].some(k => /^wg[ckd]:/.test(k)), 'Konto löschen entfernt Widget-Einstellungen, Schlüssel und Ampeln') }

/* ---------- 2 Vorberechnung ohne Netz (gleiche Rechnung wie die App) ---------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bmwg-')), KV = path.join(dir, 'kv.json'), pre = path.join(dir, 'pre.js');
const WX = '(la,lo,z)=>({sp:z<1200?9:z<3000?28:45,dir:z<1500?300:340})';
fs.writeFileSync(pre, `const mock=require(${JSON.stringify(R + 'test/mock.js')});const wx=${WX};
globalThis.__fetchText=async url=>{if(/overpass|ballonfrieden|ensemble-api|past_days=3/.test(url))throw new Error('im Test nicht verfügbar');
  const M=mock.make(wx,{elev:()=>500}),j=M(url),d=Math.floor((Date.now()-Date.UTC(2026,10,30))/864e5)*864e5;
  (Array.isArray(j)?j:[j]).forEach(o=>{if(o.hourly)o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.sunrise.map(s=>new Date(Date.parse(s+'Z')+d).toISOString().slice(0,16));o.daily.sunset=o.daily.sunset.map(s=>new Date(Date.parse(s+'Z')+d).toISOString().slice(0,16))}});return JSON.stringify(j)};`);
fs.writeFileSync(KV, JSON.stringify({ 'wgc:a@example.org': JSON.stringify({ kinds: ['region', 'weit', 'eco'], days: 3, kh: 'h1' }), 'u:a@example.org': JSON.stringify({ team: true }),
  'wgc:s@example.org': JSON.stringify({ kinds: ['region', 'alpen'], days: 2, kh: 'h2' }), 'u:s@example.org': JSON.stringify({ plan: 'std' }), 'wgc:off@example.org': JSON.stringify({ kinds: ['region'], days: 2, kh: null }) }));
let out = ''; try { out = execFileSync('node', ['-r', pre, R + 'tools/widget.js'], { env: Object.assign({}, process.env, { KV_FILE: KV }), encoding: 'utf8', timeout: 300000 }) } catch (e) { out = (e.stdout || '') + (e.stderr || '') }
console.log(out.trim().split('\n').map(l => '    | ' + l).join('\n'));
const K = JSON.parse(fs.readFileSync(KV, 'utf8')), DA = K['wgd:a@example.org'] && JSON.parse(K['wgd:a@example.org']), DS = K['wgd:s@example.org'] && JSON.parse(K['wgd:s@example.org']);
ok(/Widgets aktiv: 2/.test(out) && !K['wgd:off@example.org'] && !/example\.org|bmw_/.test(out), 'nur Konten mit Schlüssel gerechnet; Protokoll ohne Adressen und Schlüssel');
ok(DA && DA.kinds.region.cells.length >= 3 && DA.kinds.region.cells.every(c => 'gyrn'.includes(c.c) && /^\d{4}-\d\d-\d\d$/.test(c.d) && ['am', 'pm'].includes(c.w)) && DA.kinds.region.note === 'ohne Strasi-Bodenkorrektur', 'Region: ' + (DA ? DA.kinds.region.cells.map(c => c.d.slice(5) + c.w + ':' + c.c).join(' ') : '–'));
ok(DA && DA.kinds.weit && (DA.kinds.weit.cells.length > 0 || DA.kinds.weit.err), 'Weitfahrt gerechnet: ' + (DA && DA.kinds.weit ? (DA.kinds.weit.err || DA.kinds.weit.cells.map(c => c.d.slice(5) + c.w + ':' + c.c).join(' ')) : '–'));
ok(DA && DA.kinds.eco && !DA.kinds.eco.err && DA.kinds.eco.cells.length > 0 && DA.kinds.eco.cells.some(c => c.c === 'g' || c.c === 'y'), 'Eco: Fahrten ohne eigene Stufe lv wie im Reiter gewertet (spWarn → gelb, sonst grün), nicht alle rot: ' + (DA && DA.kinds.eco ? (DA.kinds.eco.err || DA.kinds.eco.cells.map(c => c.d.slice(5) + c.w + ':' + c.c).join(' ')) : '–'));
{ const wc = require(R + 'tools/widgetcalc.js'), t = Date.now() + 864e5, P2 = [{ lat: 47, lon: 7.7 }, { lat: 47.1, lon: 7.8 }], site = { n: 'X', tz: 'Europe/Zurich' };
  const col = r => (wc.resCells({}, [Object.assign({ t0: t, site, path: P2 }, r)], 3)[0] || {}).c;
  ok(col({ ok: true }) === 'g' && col({ ok: true, spWarn: true }) === 'y' && col({ ok: true, lv: 2 }) === 'r' && col({ ok: false, why: 'x' }) === 'r' && col({ ok: true, lv: 0, sv: { nd: ['wind'] } }) === 'n', 'Ampel aus Ergebnissen: ohne lv wie eco.js (spWarn ? gelb : grün), lv 2 oder keine Fahrt rot, fehlende Werte grau') }
ok(DS && DS.kinds.alpen.err === 'nicht im Paket' && !DS.kinds.alpen.cells.length && DS.kinds.region.cells.length > 0, 'Startwiese: Alpen grau «nicht im Paket», keine erfundene Ampel; Region gerechnet');
/* gleiche Ampel wie die App: dieselbe Bodenwetter-Attrappe, Fensterliste der App (B.evalWin + lamp-Regel) gegen die Zellen */
{ globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B, mock = require(R + 'test/mock.js'), wc = require(R + 'tools/widgetcalc.js'), { SITES_TPL_BLASER } = (() => { const w = {}; vm.runInNewContext(fs.readFileSync(R + 'sites-tpl.js', 'utf8'), { window: w, globalThis: w }); return w })();
  const ss = (SITES_TPL_BLASER || []).filter(s => s.g === 'Tal').slice(0, 3), M = mock.make(eval(WX), { elev: () => 500 }), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5;
  const j = M(B.urlSurface(ss)); (Array.isArray(j) ? j : [j]).forEach(o => { o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) });
  const surf = ss.map((s, i) => Object.assign(B.parseOM(j)[i], s, { elev: 500 })), th = Object.assign({}, B.TH0, { wGo: 3 }), cells = wc.regionCells(B, surf, th, 3);
  const isNd = (lv, nd) => !!(nd && nd.length && lv < 2), appCls = e => isNd(e.lv, e.nd) ? 'nd' : String(e.lv), wCls = c => ({ g: '0', y: '1', r: '2', n: 'nd' })[c];
  let same = 0, diff = 0; for (const c of cells) { const S = surf.find(s => s.id === c.sid), dI = S.daily.time.indexOf(c.d), e = B.evalWin(S, dI, c.w, th); if (e && appCls(e) === wCls(c.c)) same++; else diff++ }
  ok(ss.length && cells.length && !diff && cells.some(c => c.c !== 'g'), 'Ampel = Fensterliste der App (B.evalWin, gleiche Grenzwerte, Regel für «Daten fehlen»): ' + same + ' Fenster gleich, ' + diff + ' anders') }

/* ---------- 3 Scriptable-Skript mit Attrappe (test/scriptable_dom.js: Stacks, Spacer, Texte, Bilder wie SwiftUI, in Chrome gesetzt) ---------- */
const SRC = fs.readFileSync(R + 'widget/balloon-manager-widget.js', 'utf8'), { render } = require(R + 'test/scriptable_dom.js'), { chromium } = require('playwright');
ok(!/bmw_[a-f0-9]{32}/.test(SRC) && (SRC.match(/^const KEY = '';$/mg) || []).length === 1 && (SRC.match(/^const SPRACHE = '';$/mg) || []).length === 1 && (() => { try { new vm.Script('(async()=>{' + SRC + '\n})()'); return true } catch (e) { console.log(e.message); return false } })(), 'Scriptable-Skript: gültiges JavaScript, kein Schlüssel in der Datei, Zeilen KEY und SPRACHE leer');
ok(JSON.stringify(eval('(' + /const LAMP = (\{[^\n]*\});/.exec(SRC)[1] + ')')) === JSON.stringify(WL.COL), 'iPhone und Android: dieselben Ampelfarben');
const DATA = WL.compact({ kinds: ['region', 'alpen', 'gas'], days: 5 }, { at: Date.now() - 3600e3, kinds: { region: { cells: [{ d: tom, w: 'am', c: 'g' }, { d: tom, w: 'pm', c: 'y' }] }, gas: { cells: [{ d: tom, w: 'pm', c: 'r' }] } } }, Date.now(), 'https://dev.balloonmanager.com');
const KEY = 'bmw_' + 'c'.repeat(32), DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], FR = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];
const dayTxt = (s, L) => DATA.days.map(d => L[new Date(d + 'T12:00:00Z').getUTCDay()]).every(t => s.allTexts.includes(t));
const noNum = s => s.allTexts.every(t => !/\d/.test(t) || /^(Stand|As of|État) \d\d:\d\d$/.test(t));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const wp = await (await br.newContext({ deviceScaleFactor: 1, timezoneId: 'Europe/Zurich' })).newPage(), S = o => render(wp, Object.assign({ src: SRC, data: DATA }, o));
  /* die Attrappe ist nicht gutmütig: ein Kürzel in zu schmaler Spalte bricht wie auf dem iPhone um, und Device.language() meldet «en» */
  { const r = await render(wp, { src: "const w = new ListWidget(); const s = w.addStack(); s.size = new Size(9, 0); s.addText('WE'); Script.setWidget(w)", fam: 'medium' });
    const r2 = await render(wp, { src: "const w = new ListWidget(); const t = w.addText(Device.language()); Script.setWidget(w)", fam: 'small' });
    ok(r.issues.some(x => /umgebrochen/.test(x)) && r2.allTexts[0] === 'en', 'Attrappe zeigt den Fehler vom iPhone: «WE» in zu schmaler Spalte bricht um; Device.language() = «en»') }
  { const s = await S({ param: 'dev:' + KEY, fam: 'medium' });
    ok(s.req[0].url === 'https://dev.balloonmanager.com/api/widget' && s.req[0].headers['x-bm-widget'] === KEY && !/bmw_/.test(s.req[0].url), 'Skript: «dev:» wählt die Testumgebung, Schlüssel im Kopf, nicht in der Adresse');
    const cnt = c => s.lampColors.filter(x => WL.COL[c].slice(0, 2).includes(x)).length; /* erste Füllung: Schein (Farbe) oder, ohne Schein, der Rand des Lichts */
    ok(s.url === DATA.open && s.lamps === 3 * 10 && cnt('g') === 1 && cnt('y') === 1 && cnt('r') === 1 && cnt('n') === 27, 'mittel: 3 Arten × 5 Tage × Morgen/Abend als leuchtende Ampeln (1 grün, 1 gelb, 1 rot, 27 grau), Tippen → Auswahl in der App');
    ok(s.allTexts.includes('Balloon Manager') && s.allTexts.some(t => /^Stand \d\d:\d\d$/.test(t)) && s.syms.includes('sunrise.fill') && s.syms.includes('sunset.fill') && ['R', 'A', 'G'].every(t => s.allTexts.includes(t)), 'mittel: Kopf «Balloon Manager» mit «Stand hh:mm», Morgen/Abend als Sonnenauf-/untergang, Art-Kürzel');
    ok(dayTxt(s, DE) && !s.allTexts.some(t => ['We', 'Th', 'Su', 'WE', 'TH'].includes(t)), 'Sprache: deutsches iPhone (bevorzugt de-CH) → Mi, Do …, obwohl Device.language() «en» meldet');
    ok(noNum(s) && !s.issues.length, 'keine Zahlen ausser «Stand hh:mm»; nichts umgebrochen, gekürzt oder über dem Rand' + (s.issues.length ? ': ' + s.issues.join('; ') : '')) }
  { const s = await S({ param: KEY, fam: 'medium', prefLangs: ['en-GB'], locale: 'en_GB' }), f = await S({ param: KEY + ' fr', fam: 'medium' });
    ok(s.req[0].url === 'https://www.balloonmanager.com/api/widget' && dayTxt(s, EN) && dayTxt(f, FR) && f.allTexts.some(t => /^État/.test(t)), 'Sprache: englisches iPhone → englisch; Parameter «fr» → französisch') }
  { const s = await S({ param: KEY, fam: 'small' });
    ok(s.allTexts.includes('Beste Chance') && s.allTexts.includes('Region') && s.allTexts.some(t => / Morgen$/.test(t)) && s.lamps === 1 + Math.min(4, DATA.days.length) && s.lampColors[0] === WL.COL.g[0] && !s.issues.length && noNum(s), 'klein: grosses Licht «Beste Chance · Region · <Tag> Morgen», darunter die nächsten Tage') }
  { const s = await S({ param: KEY, fam: 'large' });
    ok(['Beste Chance', 'Gut', 'Knapp', 'Nein', 'Keine Daten', 'Morgen', 'Abend', 'Region', 'Alpen', 'Gas'].every(t => s.allTexts.includes(t)) && s.lamps === 1 + 30 + 4 && s.lampColors[0] === WL.COL.g[0] && !s.issues.length && noNum(s), 'gross: beste Chance hervorgehoben, ganzes Raster mit Namen, Legende') }
  /* Tippen auf die beste Chance öffnet genau diese Fahrt (Wunsch David 27.12.2026) */
  { const one = WL.compact({ kinds: ['alpen'], days: 5 }, { at: Date.now(), kinds: { alpen: { cells: [{ d: tom, w: 'am', c: 'y' }] } } }, Date.now(), 'https://www.balloonmanager.com');
    const s = await S({ param: KEY, fam: 'small' }), l = await S({ param: KEY, fam: 'large' }), m1 = await S({ param: KEY, fam: 'medium', data: one }), k = await S({ param: KEY + ' A K', fam: 'large', data: one, mapImg: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }), e = '/login.html?r=%2F%23widget';
    ok(s.url.endsWith(e + '%3DR') && l.url.endsWith(e) && l.urls.length === 1 && l.urls[0].endsWith(e + '%3DR') && m1.url === 'https://www.balloonmanager.com' + e + '%3DA' && k.mapReq && k.url.endsWith(e + '%3DA'), 'Tippen: klein, Karte und «Beste Chance» → diese Fahrt (#widget=R bzw. =A), sonst Auswahl') }
  { const E0 = WL.compact({ kinds: ['region', 'alpen'], days: 5 }, null, Date.now()), r = [];
    for (const fam of ['small', 'medium', 'large']) r.push(await S({ param: KEY, fam, data: E0 }));
    ok(r.every(s => s.allTexts.includes('Noch keine Ampeln') && s.allTexts.includes('Ampeln folgen nach der ersten Vorberechnung.') && s.lamps === 0 && !s.issues.length), 'alle Ampeln grau (noch keine Vorberechnung): schöner Leerzustand statt grauem Raster, in allen Grössen') }
  { const F0 = WL.compact({ kinds: ['alpen'], days: 3 }, { at: Date.now(), kinds: { alpen: { at: Date.now(), cells: [], err: 'Rechnung fehlgeschlagen: Hasle 47.1' } } }, Date.now()), P0 = WL.compact({ kinds: ['alpen'], days: 3 }, { at: Date.now(), kinds: { alpen: { cells: [], err: 'nicht im Paket' } } }, Date.now()), r = [];
    for (const fam of ['small', 'medium', 'large']) r.push(await S({ param: KEY, fam, data: F0 }));
    const p = await S({ param: KEY, fam: 'medium', data: P0 });
    ok(F0.rows[0].f === 1 && !P0.rows[0].f && !/Hasle|47|fehlgeschlagen/.test(JSON.stringify(F0.rows)) && r.every(s => s.allTexts.includes('Ampeln konnten nicht berechnet werden') && s.allTexts.some(t => /In der App öffnen/.test(t)) && !s.allTexts.includes('Noch keine Ampeln') && s.lamps === 0 && !s.issues.length) && p.allTexts.includes('Noch keine Ampeln'),
      'Art fehlgeschlagen: «Ampeln konnten nicht berechnet werden – in der App öffnen» statt «Noch keine Ampeln» (Schnittstelle nur Kennzeichen, kein Grund); «nicht im Paket» bleibt Leerzustand') }
  { const r = []; for (const fam of ['small', 'medium', 'large']) r.push(await S({ param: '', fam, data: null }));
    ok(r.every(s => !s.req.length && s.allTexts.includes('Widget einrichten') && s.allTexts.some(t => /Skript mit Schlüssel kopieren/.test(t)) && !s.issues.length), 'ohne Schlüssel: kein Abruf, Hinweis «Widget einrichten … Skript mit Schlüssel kopieren»') }
  { const o = { param: '', inWidget: false, typed: KEY }; const s = await S(o); ok(s.alert && s.kcSet === KEY && s.req.length === 1, 'erster Start in Scriptable ohne Schlüssel: Schlüssel eingeben, im Schlüsselbund ablegen') }
  { const s = await S({ param: KEY, fail: true }), c = await S({ param: KEY, fail: true, cache: JSON.stringify(DATA) }), b = await S({ param: KEY, data: { error: true, code: 'key' } });
    ok(s.allTexts.includes('Keine Verbindung') && s.url && c.lamps === 30 && c.syms.includes('wifi.slash') && b.allTexts.includes('Schlüssel gilt nicht mehr') && (await S({ param: KEY })).cacheW, 'Funkloch: letzte Ampeln aus dem Zwischenspeicher mit Offline-Zeichen, sonst «Keine Verbindung»; widerrufener Schlüssel: Hinweis') }
  { const ALL = WL.compact({ kinds: WL.KINDS, days: 5 }, { at: Date.now(), kinds: Object.fromEntries(WL.KINDS.map(k => [k, { cells: [0, 1, 2, 3, 4].flatMap(i => ['am', 'pm'].map((w, x) => ({ d: WL.zday(Date.now() + i * 864e5), w, c: 'gyrn'[(i + x) % 4] }))) }])) }, Date.now()), bad = [];
    for (const font of ['Inter', 'DejaVu Sans']) for (const screen of [430, 375]) for (const lang of ['de', 'en', 'fr']) for (const fam of ['small', 'medium', 'large']) {
      const s = await S({ param: KEY + ' ' + lang, fam, screen, font, data: ALL }); if (s.issues.length || !noNum(s)) bad.push(font + '/' + screen + '/' + lang + '/' + fam + ': ' + s.issues.join('; ')) }
    ok(!bad.length, '5 Arten × 5 Tage, alle Grössen, de/en/fr, iPhone 430 und 375 pt, Schrift Inter und breitere DejaVu: nichts umgebrochen, gekürzt oder über dem Rand' + (bad.length ? ': ' + bad.slice(0, 4).join(' | ') : '')) }
  /* Android-Bild */
  for (const [g, w, h] of [['s', 340, 340], ['m', 728, 340], ['l', 728, 764]]) { const b = await WL.png(DATA, { size: g, theme: g === 'm' ? 'light' : 'dark', lang: 'fr' }), dv = new DataView(b.buffer);
    ok(b[0] === 137 && b[1] === 80 && dv.getUint32(16) === w && dv.getUint32(20) === h && b.length > 5000, 'Android-Bild ' + g + ': gültiges PNG ' + w + '×' + h + ' (@2x), ' + Math.round(b.length / 1024) + ' kB') }
  { const k1 = WL.pngKey(DATA, { size: 'm' }, Date.now()); ok(k1 === WL.pngKey(DATA, { size: 'm' }, Date.now()) && k1 !== WL.pngKey(DATA, { size: 'l' }, Date.now()) && !/bmw_|@/.test(k1), 'Bild-Zwischenspeicher: Schlüssel aus Inhalt und Einstellungen, ohne Widget-Schlüssel und Konto') }
} finally { await br.close() }

/* ---------- 4 Browser: Einstellungen und Auswahl #widget ---------- */
const mock = require(R + 'test/mock.js'), M2 = mock.make(eval(WX), { elev: () => 500 });
const om = u => { const j = M2(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const PORT = 8000 + Math.floor(Math.random() * 800), HB = 'http://localhost:' + PORT;
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br2 = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await br2.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 420, height: 860 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) { try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) {} } return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.accept());
  await p.goto(HB + '/__login?u=fremd&to=profil.html%23widget'); await p.waitForSelector('#wg-ed [data-wgk]', { timeout: 15000 });
  ok(await p.locator('#widget h2').textContent() === 'Widget' && await p.locator('#wg-ed [data-wgk]').count() === 5 && await p.locator('#wg-days option').count() === 5, 'Mein Profil → Widget: 5 Arten, 1–5 Tage');
  await p.check('[data-wgk="weit"]'); await p.selectOption('#wg-days', '2'); await p.click('#wg-save'); await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('#wg-m').textContent));
  /* Hauptknopf «Skript mit Schlüssel kopieren»: erzeugt den Schlüssel und kopiert das ganze Skript mit Schlüssel und Sprache */
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: HB });
  const clipOk = () => p.waitForFunction(() => /Skript mit Schlüssel kopiert/.test(document.querySelector('#wg-m').textContent), null, { timeout: 15000 });
  await p.click('#wg-copyscript'); await clipOk(); const clip = await p.evaluate(() => navigator.clipboard.readText());
  const par = await p.inputValue('#wg-key'), png = await p.inputValue('#wg-png');
  ok(/^bmw_[a-f0-9]{32}$/.test(par) && png.includes('k=' + par) && /fmt=png/.test(png) && /g=m/.test(png) && await p.locator('[data-wgcopy=key]').count() === 1 && await p.locator('#wg-rev').count() === 1, 'Schlüssel erzeugt; Parameter (Fortgeschritten) und Bild-Adresse mit Kopieren-Knopf, Widerrufen sichtbar');
  ok(clip.includes("\nconst KEY = '" + par + "';\n") && clip.includes("\nconst SPRACHE = 'de';\n") && clip.replace("const KEY = '" + par + "';", "const KEY = '';").replace("const SPRACHE = 'de';", "const SPRACHE = '';") === SRC, 'Zwischenablage: das ganze Skript, nur Schlüssel und Sprache eingetragen (Repository-Datei bleibt ohne Schlüssel)');
  { const wp2 = await br2.newPage(), s = await render(wp2, { src: clip, param: null, data: DATA, fam: 'medium', prefLangs: ['en-US'] }); await wp2.close();
    ok(s.req.length === 1 && s.req[0].headers['x-bm-widget'] === par && !s.alert && s.lamps === 30 && dayTxt(s, DE), 'kopiertes Skript läuft ohne Parameter: Abruf mit dem eingetragenen Schlüssel, Sprache der App (de) vor der Sprache des iPhones') }
  ok(/const param=\(\)=>KEY\|\|'';/.test(fs.readFileSync(R + 'profil-widget.js', 'utf8')), 'der Schlüssel fürs Widget bekommt keinen Vorsatz «dev:» mehr – Widgets laufen gegen die Live-App');
  await p.click('#wg-copyscript'); await clipOk(); ok(await p.evaluate(() => navigator.clipboard.readText()) === clip, 'zweiter Tipp: gleiches Skript, kein neuer Schlüssel');
  ok(await p.locator('#wg-ios li').count() === 4 && /nicht nur den Schlüssel/.test(await p.locator('#wg-ios').textContent()) && await p.locator('#wg-adv #wg-script').count() === 1 && await p.locator('#wg-and li').count() === 5, 'Anleitung iPhone in 4 Schritten («das ganze Skript, nicht nur den Schlüssel»), Parameter-Weg unter «Fortgeschritten», Android (KWGT)');
  const viaKey = await p.evaluate(async k => { const r = await fetch('/api/widget', { headers: { 'x-bm-widget': k } }); return [r.status, await r.json()] }, par);
  ok(viaKey[0] === 200 && viaKey[1].rows.map(r => r.a).join() === 'R,W' && viaKey[1].days.length === 2, 'Widget-Abruf mit dem neuen Schlüssel: Region und Weit, 2 Tage');
  /* Vorberechnete Region-Ampeln (aus Teil 2, gleiche Wetter-Attrappe) für dieses Konto ablegen, dann #widget öffnen */
  const cells = DA.kinds.region.cells; await p.evaluate(async d => { await fetch('/__kv?k=' + encodeURIComponent('wgd:fremd@example.org'), { method: 'POST', body: JSON.stringify(d) }) }, { at: Date.now(), kinds: { region: { at: Date.now(), cells, note: 'ohne Strasi-Bodenkorrektur' }, weit: { at: Date.now(), cells: [], err: 'Rechnung fehlgeschlagen: Windfeld fehlt' } } });
  /* seit 24.12.2026 starten auch Team-Konten ohne Startplätze: die bisherigen Plätze als eigene Liste anlegen (wie bei bestehenden Konten) */
  await p.goto(HB + '/'); await p.waitForFunction(() => window.BW && window.BW.SET && Array.isArray(window.BW.SET.sites), null, { timeout: 20000 });
  await p.evaluate(() => { const W = window.BW; W.SET.sites = (window.SITES_TPL_BLASER || []).map(x => ({ id: x.id, n: x.n, lat: x.lat, lon: x.lon, elev: x.elev0 != null ? x.elev0 : null, berg: x.g === 'Berg', fav: x.id === 'hasle' })); W.saveSet() }); await p.waitForTimeout(2500);
  await p.goto(HB + '/#widget'); await p.waitForSelector('#wsel .wsb > .wsi', { timeout: 20000 });
  const items = await p.locator('#wsel .wsb > .wsi').count(), stand = await p.locator('[data-wsstand]').textContent();
  ok(items === 2 * 2 * 2 && /Stand \d\d:\d\d/.test(stand) && /ohne Strasi-Bodenkorrektur/.test(stand), 'Auswahl #widget: ' + items + ' Fenster (Region und Weit × 2 Tage × Morgen/Abend), «Stand hh:mm, ohne Strasi-Bodenkorrektur»');
  ok(await p.locator('#wsel [data-wserr="weit"]').textContent() === 'Rechnung fehlgeschlagen: Windfeld fehlt' && !(await p.locator('#wsel [data-wserr="region"]').count()), 'Auswahl #widget: fehlgeschlagene Art zeigt den Grund unter ihrem Namen');
  const L = await p.evaluate(() => window.BWWSEL.data.list), i = L.findIndex(x => x.k === 'region' && x.sid && x.c !== 'n' && Date.parse(x.d + 'T23:00:00') > Date.now());
  ok(i >= 0, 'mindestens ein gerechnetes Region-Fenster in der Auswahl');
  if (i >= 0) { const x = L[i]; await p.locator('#wsel .wsb > .wsi').nth(i).click(); await p.waitForTimeout(400);
    await p.waitForFunction(x => { const W = window.BW; return W && W.Q.site === x.sid && W.Q.win === x.w && document.querySelector('#r-wins .win.sel') }, x, { timeout: 25000 }).catch(() => {});
    const st = await p.evaluate(() => { const W = window.BW, S = W.S1(W.Q.site), e = document.querySelector('#r-wins .win.sel .lamp'); return { site: W.Q.site, win: W.Q.win, date: S && S.daily.time[W.Q.day], cls: e ? e.className : '', tab: document.querySelector('#tabs button.on') && document.querySelector('#tabs button.on').dataset.tab, sheet: !!document.querySelector('#wsel') } });
    const want = 'lamp l' + ({ g: '0', y: '1', r: '2', n: 'nd' })[x.c];
    ok(st.tab === 'region' && !st.sheet && st.site === x.sid && st.date === x.d && st.win === x.w, 'Tipp → Reiter Region mit Startplatz, Tag und Fenster der Wahl (' + x.site + ', ' + x.d + ' ' + x.w + ')');
    ok(st.cls === want, 'gleiche Ampel wie in der App: Widget «' + x.c + '», Fensterliste «' + st.cls + '»') }
  /* fest gewählte Startplätze (sub) mit «aktueller Ort»: je Startplatz eine Gruppe; Tipp auf «bei X» springt zum Startplatz X (Fehler 20.12.2026: Tipp blieb ohne Wirkung) */
  { const c0 = cells.find(c => c.sid && c.c !== 'n' && Date.parse(c.d + 'T23:00:00') > Date.now()), hc = cells.map(c => Object.assign({}, c, { site: 'bei ' + c.site, sid: 'here' }));
    await p.evaluate(async d => { await fetch('/__kv?k=' + encodeURIComponent('wgd:fremd@example.org'), { method: 'POST', body: JSON.stringify(d) }) }, { at: Date.now(), kinds: { region: { at: Date.now(), cells: hc, sub: [{ id: 'here', n: 'bei ' + c0.site, cells: hc, lab: { m: 'here', n: 'bei ' + c0.site } }, { id: c0.sid, n: c0.site, cells, lab: { m: 'site', n: c0.site } }] } } });
    await p.evaluate(() => { location.hash = '#region' }); await p.waitForTimeout(300); await p.evaluate(() => { location.hash = '#widget' }); await p.waitForSelector('#wsel .wsb > .wsi', { timeout: 20000 });
    const H = await p.locator('#wsel .wsk').allTextContents(), L2 = await p.evaluate(() => window.BWWSEL.data.list), j = L2.findIndex(x => x.gid === 'here' && x.d === c0.d && x.w === c0.w);
    ok(H.filter(t => /^Region · /.test(t)).length === 2 && H.some(t => t === 'Region · bei ' + c0.site) && j >= 0, 'Auswahl #widget: je fest gewählten Startplatz eine Gruppe (' + H.join(' | ') + ')');
    await p.evaluate(() => { const W = window.BW; W.Q.site = ''; W.Q.win = '' });
    await p.locator('#wsel .wsb > .wsi').nth(j).click();
    const ok2 = await p.waitForFunction(x => { const W = window.BW; return W && W.Q.site === x.sid && W.Q.win === x.w && !document.querySelector('#wsel') }, c0, { timeout: 25000 }).then(() => true).catch(() => false);
    ok(ok2, 'Tipp auf «bei ' + c0.site + '» (aktueller Ort) → Reiter Region mit Startplatz ' + c0.site + ', Tag und Fenster') }
  /* ohne Anmeldung: Tippen aufs Widget führt über die Anmeldung zurück zur Auswahl */
  const c2 = await br2.newContext({ serviceWorkers: 'block' }), p2 = await c2.newPage(); await p2.goto(HB + '/login.html?r=%2F%23widget'); await p2.waitForTimeout(800);
  ok(/login\.html/.test(p2.url()) && await p2.evaluate(() => back()) === '/#widget', 'ohne Anmeldung: Anmeldeseite, danach zurück zu /#widget');
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
} finally { await br2.close() }
console.log(n - bad + '/' + n + ' Widget-Tests bestanden'); process.exit(bad ? 1 : 0);
