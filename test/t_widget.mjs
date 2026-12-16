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
  ok(!/Hasle|Rüegsau|Böen|example\.org/.test(s) && /\/login\.html\?r=%2F%23widget$/.test(r.j.open), 'Antwort nur Ampeln und Kürzel – keine Orte, Gründe oder E-Mail; Tippen öffnet Anmeldung → #widget');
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
{ const src = fs.readFileSync(R + 'functions/api/widget.js', 'utf8'); ok(!/console\./.test(src) && !/console\./.test(fs.readFileSync(R + 'tools/widget.js', 'utf8').replace(/console\.log\('(Widgets aktiv|Widget |Fertig|Zugang|Abbruch)[^;]*/g, '')), 'Schlüssel wird nie protokolliert (Schnittstelle schreibt kein Protokoll, Vorberechnung nur Zählungen)') }
{ await P({ act: 'key' }, { cookie: ck }); await A.wipeUser(env, E); ok(![...store.keys()].some(k => /^wg[ckd]:/.test(k)), 'Konto löschen entfernt Widget-Einstellungen, Schlüssel und Ampeln') }

/* ---------- 2 Vorberechnung ohne Netz (gleiche Rechnung wie die App) ---------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bmwg-')), KV = path.join(dir, 'kv.json'), pre = path.join(dir, 'pre.js');
const WX = '(la,lo,z)=>({sp:z<1200?9:z<3000?28:45,dir:z<1500?300:340})';
fs.writeFileSync(pre, `const mock=require(${JSON.stringify(R + 'test/mock.js')});const wx=${WX};
globalThis.__fetchText=async url=>{if(/overpass|ballonfrieden|ensemble-api|past_days=3/.test(url))throw new Error('im Test nicht verfügbar');
  const M=mock.make(wx,{elev:()=>500}),j=M(url),d=Math.floor((Date.now()-Date.UTC(2026,10,30))/864e5)*864e5;
  (Array.isArray(j)?j:[j]).forEach(o=>{if(o.hourly)o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.sunrise.map(s=>new Date(Date.parse(s+'Z')+d).toISOString().slice(0,16));o.daily.sunset=o.daily.sunset.map(s=>new Date(Date.parse(s+'Z')+d).toISOString().slice(0,16))}});return JSON.stringify(j)};`);
fs.writeFileSync(KV, JSON.stringify({ 'wgc:a@example.org': JSON.stringify({ kinds: ['region', 'weit'], days: 3, kh: 'h1' }), 'u:a@example.org': JSON.stringify({ team: true }),
  'wgc:s@example.org': JSON.stringify({ kinds: ['region', 'alpen'], days: 2, kh: 'h2' }), 'u:s@example.org': JSON.stringify({ plan: 'std' }), 'wgc:off@example.org': JSON.stringify({ kinds: ['region'], days: 2, kh: null }) }));
let out = ''; try { out = execFileSync('node', ['-r', pre, R + 'tools/widget.js'], { env: Object.assign({}, process.env, { KV_FILE: KV }), encoding: 'utf8', timeout: 300000 }) } catch (e) { out = (e.stdout || '') + (e.stderr || '') }
console.log(out.trim().split('\n').map(l => '    | ' + l).join('\n'));
const K = JSON.parse(fs.readFileSync(KV, 'utf8')), DA = K['wgd:a@example.org'] && JSON.parse(K['wgd:a@example.org']), DS = K['wgd:s@example.org'] && JSON.parse(K['wgd:s@example.org']);
ok(/Widgets aktiv: 2/.test(out) && !K['wgd:off@example.org'] && !/example\.org|bmw_/.test(out), 'nur Konten mit Schlüssel gerechnet; Protokoll ohne Adressen und Schlüssel');
ok(DA && DA.kinds.region.cells.length >= 3 && DA.kinds.region.cells.every(c => 'gyrn'.includes(c.c) && /^\d{4}-\d\d-\d\d$/.test(c.d) && ['am', 'pm'].includes(c.w)) && DA.kinds.region.note === 'ohne Strasi-Bodenkorrektur', 'Region: ' + (DA ? DA.kinds.region.cells.map(c => c.d.slice(5) + c.w + ':' + c.c).join(' ') : '–'));
ok(DA && DA.kinds.weit && (DA.kinds.weit.cells.length > 0 || DA.kinds.weit.err), 'Weitfahrt gerechnet: ' + (DA && DA.kinds.weit ? (DA.kinds.weit.err || DA.kinds.weit.cells.map(c => c.d.slice(5) + c.w + ':' + c.c).join(' ')) : '–'));
ok(DS && DS.kinds.alpen.err === 'nicht im Paket' && !DS.kinds.alpen.cells.length && DS.kinds.region.cells.length > 0, 'Startwiese: Alpen grau «nicht im Paket», keine erfundene Ampel; Region gerechnet');
/* gleiche Ampel wie die App: dieselbe Bodenwetter-Attrappe, Fensterliste der App (B.evalWin + lamp-Regel) gegen die Zellen */
{ globalThis.window = globalThis; require(R + 'core.js'); const B = globalThis.B, mock = require(R + 'test/mock.js'), wc = require(R + 'tools/widgetcalc.js'), { SITES_TPL_BLASER } = (() => { const w = {}; vm.runInNewContext(fs.readFileSync(R + 'sites-tpl.js', 'utf8'), { window: w, globalThis: w }); return w })();
  const ss = (SITES_TPL_BLASER || []).filter(s => s.g === 'Tal').slice(0, 3), M = mock.make(eval(WX), { elev: () => 500 }), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5;
  const j = M(B.urlSurface(ss)); (Array.isArray(j) ? j : [j]).forEach(o => { o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) });
  const surf = ss.map((s, i) => Object.assign(B.parseOM(j)[i], s, { elev: 500 })), th = Object.assign({}, B.TH0, { wGo: 3 }), cells = wc.regionCells(B, surf, th, 3);
  const isNd = (lv, nd) => !!(nd && nd.length && lv < 2), appCls = e => isNd(e.lv, e.nd) ? 'nd' : String(e.lv), wCls = c => ({ g: '0', y: '1', r: '2', n: 'nd' })[c];
  let same = 0, diff = 0; for (const c of cells) { const S = surf.find(s => s.id === c.sid), dI = S.daily.time.indexOf(c.d), e = B.evalWin(S, dI, c.w, th); if (e && appCls(e) === wCls(c.c)) same++; else diff++ }
  ok(ss.length && cells.length && !diff && cells.some(c => c.c !== 'g'), 'Ampel = Fensterliste der App (B.evalWin, gleiche Grenzwerte, Regel für «Daten fehlen»): ' + same + ' Fenster gleich, ' + diff + ' anders') }

/* ---------- 3 Scriptable-Skript mit Attrappe ---------- */
const SRC = fs.readFileSync(R + 'widget/balloon-manager-widget.js', 'utf8');
ok(!/bmw_[a-f0-9]{32}/.test(SRC) && (() => { try { new vm.Script('(async()=>{' + SRC + '\n})()'); return true } catch (e) { console.log(e.message); return false } })(), 'Scriptable-Skript: gültiges JavaScript, kein Schlüssel in der Datei');
async function scriptable(o) {
  const texts = [], dots = [], req = [], set = []; let alert = null;
  class Stack { constructor() { this.kids = [] } addStack() { const s = new Stack(); this.kids.push(s); s.isDot = false; return new Proxy(s, { set(t, k, v) { t[k] = v; if (k === 'backgroundColor' && t.cornerRadius) dots.push(v.hex); return true } }) } addText(t) { texts.push(t); return {} } addImage(i) { return { img: i } } addSpacer() {} layoutHorizontally() {} layoutVertically() {} centerAlignContent() {} setPadding() {} }
  class ListWidget extends Stack { async presentMedium() { set.push(this) } async presentSmall() { set.push(this) } async presentLarge() { set.push(this) } }
  class Color { constructor(h) { this.hex = h } static dynamic(a, b) { return b } }
  const G = { ListWidget, Color, Size: class { constructor(w, h) { this.w = w; this.h = h } }, Font: { boldSystemFont: () => ({}), semiboldSystemFont: () => ({}), systemFont: () => ({}) },
    SFSymbol: { named: n => ({ image: { sym: n } }) }, Device: { language: () => o.lang || 'de' }, args: { widgetParameter: o.param },
    config: { runsInWidget: o.inWidget !== false, widgetFamily: o.fam || 'medium' }, Script: { setWidget: w => set.push(w), complete: () => {} },
    Keychain: { contains: () => !!o.kc, get: () => o.kc, set: (k, v) => { o.kcSet = v } },
    Alert: class { constructor() { alert = this } addTextField() {} addAction() {} addCancelAction() {} async present() { return 0 } textFieldValue() { return o.typed || '' } },
    Request: class { constructor(u) { this.url = u; req.push(this) } async loadJSON() { if (o.fail) throw new Error('x'); return o.data } } };
  await vm.runInNewContext('(async()=>{' + SRC + '\n})()', G);
  return { texts, dots, req, w: set[0], alert };
}
const DATA = WL.compact({ kinds: ['region', 'alpen', 'gas'], days: 5 }, { at: 1, kinds: { region: { cells: [{ d: today, w: 'am', c: 'g' }, { d: today, w: 'pm', c: 'y' }] }, gas: { cells: [{ d: tom, w: 'pm', c: 'r' }] } } }, Date.now(), 'https://dev.balloonmanager.com');
const KEY = 'bmw_' + 'c'.repeat(32), OKT = /^(R|A|W|E|G|BM|SO|MO|DI|MI|DO|FR|SA|SU|TU|WE|TH|LU|MA|ME|JE|VE|M|S|AM|PM)$/;
{ const s = await scriptable({ param: 'dev:' + KEY, data: DATA, fam: 'medium' });
  ok(s.req[0].url === 'https://dev.balloonmanager.com/api/widget' && s.req[0].headers['x-bm-widget'] === KEY && !/bmw_/.test(s.req[0].url), 'Skript: «dev:» wählt die Testumgebung, Schlüssel im Kopf, nicht in der Adresse');
  ok(s.w && s.w.url === DATA.open && s.dots.length === 3 * 10 && s.dots.filter(x => x === '#18a050').length === 1 && s.dots.filter(x => x === '#f0b400').length === 1 && s.dots.filter(x => x === '#d63031').length === 1 && s.dots.filter(x => x === '#8c96a0').length === 27, 'mittel: 3 Arten × 5 Tage × Morgen/Abend als Ampelpunkte, Tippen → Auswahl in der App');
  ok(s.texts.every(t => OKT.test(t)), 'nur Kürzel als Text (Art, Tag, Fenster): ' + [...new Set(s.texts)].join(' ')) }
{ const s = await scriptable({ param: KEY, data: DATA, fam: 'small', lang: 'fr' }); ok(s.req[0].url === 'https://www.balloonmanager.com/api/widget' && s.dots.length === 3 * 6 && s.texts.every(t => OKT.test(t)) && s.texts.includes('R'), 'klein (französisch): höchstens 3 Tage, ohne Fenster-Kopf') }
{ const s = await scriptable({ param: KEY, data: DATA, fam: 'large' }); ok(s.dots.length === 30, 'gross: ganzes Raster') }
{ const s = await scriptable({ param: '', data: DATA }); ok(!s.req.length && s.dots.length === 0 && s.texts.join() === 'BM', 'ohne Schlüssel: kein Abruf, nur Schlüssel-Symbol') }
{ const o = { param: '', inWidget: false, typed: KEY, data: DATA }; const s = await scriptable(o); ok(s.alert && o.kcSet === KEY && s.req.length === 1, 'erster Start in Scriptable: Schlüssel eingeben, im Schlüsselbund ablegen') }
{ const s = await scriptable({ param: KEY, fail: true }); ok(s.dots.length === 0 && s.w.url, 'Server nicht erreichbar: Warnsymbol, Tippen öffnet trotzdem die App') }

/* ---------- 4 Browser: Einstellungen und Auswahl #widget ---------- */
const { chromium } = require('playwright'), mock = require(R + 'test/mock.js'), M2 = mock.make(eval(WX), { elev: () => 500 });
const om = u => { const j = M2(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const PORT = 8000 + Math.floor(Math.random() * 800), HB = 'http://localhost:' + PORT;
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich', viewport: { width: 420, height: 860 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) { try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) {} } return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
  const p = await ctx.newPage(), ERR = []; p.on('pageerror', e => ERR.push(String(e))); p.on('dialog', d => d.accept());
  await p.goto(HB + '/__login?u=fremd&to=profil.html%23widget'); await p.waitForSelector('#wg-ed [data-wgk]', { timeout: 15000 });
  ok(await p.locator('#widget h2').textContent() === 'Widget' && await p.locator('#wg-ed [data-wgk]').count() === 5 && await p.locator('#wg-days option').count() === 5, 'Mein Profil → Widget: 5 Arten, 1–5 Tage');
  await p.check('[data-wgk="weit"]'); await p.selectOption('#wg-days', '2'); await p.click('#wg-save'); await p.waitForFunction(() => /Gespeichert/.test(document.querySelector('#wg-m').textContent));
  await p.click('#wg-new'); await p.waitForSelector('#wg-key'); const par = await p.inputValue('#wg-key'), png = await p.inputValue('#wg-png');
  ok(/^bmw_[a-f0-9]{32}$/.test(par) && png.includes('k=' + par) && /fmt=png/.test(png) && await p.locator('[data-wgcopy=key]').count() === 1 && await p.locator('#wg-rev').count() === 1, 'Schlüssel erzeugt, Parameter und Bild-Adresse mit Kopieren-Knopf, Widerrufen sichtbar');
  ok(await p.locator('#wg-ios li').count() === 5 && await p.locator('#wg-and li').count() === 5 && await p.locator('#wg-script').count() === 1, 'Anleitung iPhone (Scriptable) und Android (KWGT) Schritt für Schritt');
  const viaKey = await p.evaluate(async k => { const r = await fetch('/api/widget', { headers: { 'x-bm-widget': k } }); return [r.status, await r.json()] }, par);
  ok(viaKey[0] === 200 && viaKey[1].rows.map(r => r.a).join() === 'R,W' && viaKey[1].days.length === 2, 'Widget-Abruf mit dem neuen Schlüssel: Region und Weit, 2 Tage');
  /* Vorberechnete Region-Ampeln (aus Teil 2, gleiche Wetter-Attrappe) für dieses Konto ablegen, dann #widget öffnen */
  const cells = DA.kinds.region.cells; await p.evaluate(async d => { await fetch('/__kv?k=' + encodeURIComponent('wgd:fremd@example.org'), { method: 'POST', body: JSON.stringify(d) }) }, { at: Date.now(), kinds: { region: { at: Date.now(), cells, note: 'ohne Strasi-Bodenkorrektur' } } });
  await p.goto(HB + '/#widget'); await p.waitForSelector('#wsel .wsi', { timeout: 20000 });
  const items = await p.locator('#wsel .wsi').count(), stand = await p.locator('[data-wsstand]').textContent();
  ok(items === 2 * 2 * 2 && /Stand \d\d:\d\d/.test(stand) && /ohne Strasi-Bodenkorrektur/.test(stand), 'Auswahl #widget: ' + items + ' Fenster (Region und Weit × 2 Tage × Morgen/Abend), «Stand hh:mm, ohne Strasi-Bodenkorrektur»');
  const L = await p.evaluate(() => window.BWWSEL.data.list), i = L.findIndex(x => x.k === 'region' && x.sid && x.c !== 'n' && Date.parse(x.d + 'T23:00:00') > Date.now());
  ok(i >= 0, 'mindestens ein gerechnetes Region-Fenster in der Auswahl');
  if (i >= 0) { const x = L[i]; await p.locator('#wsel .wsi').nth(i).click(); await p.waitForTimeout(400);
    await p.waitForFunction(x => { const W = window.BW; return W && W.Q.site === x.sid && W.Q.win === x.w && document.querySelector('#r-wins .win.sel') }, x, { timeout: 25000 }).catch(() => {});
    const st = await p.evaluate(() => { const W = window.BW, S = W.S1(W.Q.site), e = document.querySelector('#r-wins .win.sel .lamp'); return { site: W.Q.site, win: W.Q.win, date: S && S.daily.time[W.Q.day], cls: e ? e.className : '', tab: document.querySelector('#tabs button.on') && document.querySelector('#tabs button.on').dataset.tab, sheet: !!document.querySelector('#wsel') } });
    const want = 'lamp l' + ({ g: '0', y: '1', r: '2', n: 'nd' })[x.c];
    ok(st.tab === 'region' && !st.sheet && st.site === x.sid && st.date === x.d && st.win === x.w, 'Tipp → Reiter Region mit Startplatz, Tag und Fenster der Wahl (' + x.site + ', ' + x.d + ' ' + x.w + ')');
    ok(st.cls === want, 'gleiche Ampel wie in der App: Widget «' + x.c + '», Fensterliste «' + st.cls + '»') }
  /* ohne Anmeldung: Tippen aufs Widget führt über die Anmeldung zurück zur Auswahl */
  const c2 = await br.newContext({ serviceWorkers: 'block' }), p2 = await c2.newPage(); await p2.goto(HB + '/login.html?r=%2F%23widget'); await p2.waitForTimeout(800);
  ok(/login\.html/.test(p2.url()) && await p2.evaluate(() => back()) === '/#widget', 'ohne Anmeldung: Anmeldeseite, danach zurück zu /#widget');
  ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
} finally { await br.close() }
console.log(n - bad + '/' + n + ' Widget-Tests bestanden'); process.exit(bad ? 1 : 0);
