/* App ohne Browser starten (wie test/t_page.js): DOM-Attrappe + echter Netzabruf. Damit rechnet die GitHub-Aktion «Überwachung»
   gespeicherte Fahrten mit genau demselben Code neu, der auch im Browser läuft.
   opts.fetchText(url) → Text der Antwort (Standard: direkter Abruf; mit OM_KEY über den Kundenzugang von Open-Meteo). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ALLOW = [/^api\.open-meteo\.com$/, /^(customer-)?historical-forecast-api\.open-meteo\.com$/, /^ensemble-api\.open-meteo\.com$/, /(^|\.)ballonfrieden\.ch$/, /^overpass-api\.de$/, /^overpass\.kumi\.systems$/, /^overpass\.osm\.ch$/];
const realFetch = globalThis.fetch;
async function direct(url) {
  const u = new URL(url); if (!ALLOW.some(r => r.test(u.hostname))) throw new Error('Quelle nicht erlaubt: ' + u.hostname);
  if (process.env.OM_KEY && u.hostname === 'api.open-meteo.com') { u.hostname = 'customer-api.open-meteo.com'; u.searchParams.set('apikey', process.env.OM_KEY) }
  /* Netzfehler («fetch failed», UND_ERR_CONNECT_TIMEOUT, ECONNREFUSED, Zeitüberschreitung) bis 5× mit wachsender Pause wiederholen: im GitHub-Runner brechen einzelne Verbindungen ab, ohne Frist hing ein
     Abruf bis zu 5 Minuten (undici) und die ganze Art fiel aus (Widget 16.12.2026) */
  for (let i = 0; ; i++) { let r = null, ne = null;
    try { r = await realFetch(u, { headers: { 'user-agent': 'BalloonManager-Watch' }, signal: AbortSignal.timeout(+process.env.FETCH_MS || 90000) }) } catch (e) { ne = e }
    if (r && r.ok) { try { return await r.text() } catch (e) { ne = e } }
    const retry = ne ? true : [429, 500, 502, 503, 504].includes(r.status);
    if (ne) (globalThis.__netErr = globalThis.__netErr || []).push(String((ne.cause && ne.cause.code) || ne.name || '?'));
    if (i >= (ne ? 5 : 3) || !retry) throw new Error(ne ? 'Netzfehler ' + u.hostname + ' (' + String(ne.name === 'TimeoutError' ? 'Zeitüberschreitung' : (ne.cause && ne.cause.code) || ne.message || ne).slice(0, 60) + ')' : 'HTTP ' + r.status + ' ' + u.hostname);
    await new Promise(z => setTimeout(z, (ne ? 10000 : 4000) * (i + 1))) }
}
async function boot(opts) {
  opts = opts || {}; const fetchText = opts.fetchText || globalThis.__fetchText || direct, calls = [];
  if (!globalThis.navigator) globalThis.navigator = { userAgent: 'node' };
  const ctx = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? (s => ({ width: String(s).length * 6 })) : k === 'createImageData' ? ((w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })) : (() => {}), set: (t, k, v) => { t[k] = v; return true } });
  function El(id) { const e = { id, _h: {}, dataset: {}, style: {}, hidden: false, _html: '', textContent: '', files: [], value: '', classList: { add() {}, toggle() {}, remove() {}, contains() { return false } },
    set innerHTML(v) { e._html = v }, get innerHTML() { return e._html }, setAttribute() {}, getAttribute() { return null }, appendChild() {}, remove() {}, insertAdjacentHTML() {}, focus() {},
    addEventListener(t, f) { (e._h[t] = e._h[t] || []).push(f) }, querySelector(s) { return s === 'canvas' ? (e._cv = e._cv || Object.assign(El('canvas'), { getContext: () => e._ctx || (e._ctx = ctx()), width: 0, height: 0, setPointerCapture() {} })) : (e._sub = e._sub || {})[s] || (e._sub[s] = El(s)) },
    querySelectorAll() { return [] }, getBoundingClientRect: () => ({ width: 900, height: 560, left: 0, top: 0 }), after() {}, scrollIntoView() {}, closest() { return null }, offsetParent: {} }; return e }
  const els = {}, tabs = ['region', 'wetter', 'alpen', 'setup'].map(t => Object.assign(El('tab'), { dataset: { tab: t } }));
  globalThis.window = globalThis;
  globalThis.document = { readyState: 'complete', body: El('body'), head: El('head'), querySelector: s => els[s] || (els[s] = El(s)), querySelectorAll: s => s === '#tabs button' ? tabs : [], createElement: t => t === 'canvas' ? Object.assign(El('c'), { getContext: () => ctx(), width: 0, height: 0 }) : El(t), addEventListener() {} };
  globalThis.requestAnimationFrame = f => setTimeout(f, 0); globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.devicePixelRatio = 1;
  const store = new Map([['bw2set', JSON.stringify(Object.assign({ src: 'firecrawl', srcV: 2 }, opts.set || {}))]]);
  globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i], get length() { return store.size } };
  globalThis.location = { hash: '', protocol: 'node:', origin: '', pathname: '/' }; globalThis.addEventListener = () => {};
  /* Dateien der App von der Platte; eigene Server-Adressen (/api/…) gibt es hier nicht */
  /* feines Gelände (/api/dem/<Version>/<Stufe>/<Kachel>/<Teilstück>): Zwischenspeicher-Ordner → Ballonmanager-Server (DEM_SRV, DEM_KEY) → GitHub-Veröffentlichung (tools/dem-node.js).
     Nur mit DEM=an (Läufe «Überwachung», «Widget»); sonst – z. B. in den Tests – rechnet alles wie vor dem feinen Gelände. */
  const demNode = require('./dem-node.js');
  globalThis.BM_DEM_OFF = process.env.DEM !== 'an';
  globalThis.fetch = async f => { f = String(f && f.url || f); { const q = /^\/?api\/dem\/(gelaende-v\d+)\/([aem])\/([NS]\d\d[EW]\d\d\d)\/(\d{1,2})(?:\?r=[0-9a-f]{8})?$/.exec(f); if (q) { if (process.env.DEM !== 'an') return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      const b = await demNode.chunk(q[1], q[2], q[3], +q[4]).catch(() => null); if (!b) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }; const u = new Uint8Array(b); return { ok: true, status: 200, arrayBuffer: async () => u.buffer.slice(u.byteOffset, u.byteOffset + u.length) } } }
    if (/^\/?api\//.test(f) || /^https?:/.test(f)) return { ok: false, status: 404, json: async () => ({}), text: async () => '' }; const p = path.join(ROOT, f.split('?')[0]); if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => ({}), text: async () => '' }; const txt = fs.readFileSync(p, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(txt), text: async () => txt } };
  /* Netzabrufe laufen über denselben Weg wie im Claude-Artefakt (Connector) – hier direkt ins Netz */
  globalThis.claude = { use: async n => n === 'mcp' ? { callTool: async (srv, tool, a) => { const url = a.url || (a.urls && a.urls[0]); calls.push(url); const t = await fetchText(url); return { payload: { rawHtml: t } } } } : { save: async () => {} } };
  globalThis.OA = require(path.join(ROOT, 'oa.js'));
  for (const f of ['i18n.js', 'net.js', 'core.js', 'demv.js', 'map.js', 'strasi.js', 'farcore.js', 'sites-tpl.js', 'fleet-tpl.js', 'app.js', 'far.js', 'alps.js', 'setup.js', 'eco.js', 'nach.js', 'fog.js', 'praxis.js', 'land.js', 'log.js', 'step.js', 'site.js', 'synop.js', 'meteo.js', 'wxmap.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
  await new Promise(r => setTimeout(r, opts.wait || 2500));
  return { W: globalThis.BW, B: globalThis.B, A: globalThis.BWA, P: globalThis.BWP, calls };
}
module.exports = { boot, direct };
