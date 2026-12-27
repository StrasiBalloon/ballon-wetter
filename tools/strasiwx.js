/* Strasi-Wetter: Abgleich der Modelle mit den Wetterstationen in Europa (GitHub-Aktion «Strasi-Wetter», alle 3 Stunden – David 25.12.2026).
   1. Messungen: METAR aller Flugplätze in Europa (aviationweather.gov, JSON je Ausschnitt).
   1b. Messungen MeteoSchweiz SwissMetNet (Open Data, 10-min-Werte aller automatischen Stationen in einer Datei): Wind, Böen, Niederschlag, Taupunkt.
       Diese Stationen messen keine Sicht und keinen Nebel – dafür zählen sie nicht.
   2. Auswahl: höchstens eine Station je 1°-Feld (bestehende Auswahl bleibt, damit der Lernstand weiterläuft), höchstens MAXST.
   3. Prognose JEDES Modells (ICON, ECMWF, GFS, AROME/ARPEGE) für diese Stationen (Open-Meteo, mehrere Orte je Abruf).
      Abgelegt wird sie für die Vorläufe um 12, 36 und 60 Stunden (Tag 1, 2, 3), damit ein späterer Lauf sie mit der Messung vergleichen kann.
   4. Lernen: je Station, je Modell und je Vorlauf Prognose gegen Messung (strasiwx-calc.js learn) – Wind, Böen, Niederschlag, Sicht, Nebel/tiefe Wolken.
   5. Ablage im Cloudflare-Speicher: Lernstand je 5°-Kachel sw:t:<Breite>:<Länge> (liest die App), abgelegte Prognosen je Breitenband sw:f:<Breite>
      (nur für diesen Lauf), Übersicht cfg:strasiwx. Alles läuft nach 4 Tagen ab.
   Braucht CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID; OM_KEY (Open-Meteo-Kundenschlüssel) wenn vorhanden – ohne ihn weniger Stationen und langsamer (freies Kontingent).
   Zum Testen: KV_FILE, SWX_METAR (Datei), SWX_FC (Datei), SWX_NOW, FORCE=1.
   Öffentliches Protokoll: nur Zahlen – keine Nutzer, keine Orte von Nutzern. */
const fs = require('fs'), C = require('../strasiwx-calc.js'), { make } = require('./kv.js');
const netFetch = globalThis.fetch, H = 3600000, KEY = process.env.OM_KEY || '', MAXST = +(process.env.SWX_MAX || (KEY ? 450 : 360)), TTL = 4 * 86400, MID = C.MODELS.map(x => x[0]);
const VARS = 'wind_speed_10m,wind_gusts_10m,precipitation,visibility,temperature_2m,dew_point_2m,cloud_cover_low';
const sleep = ms => new Promise(r => setTimeout(r, ms)), r1 = v => v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
/* Lauf nur zu den vollen 3 Stunden Schweizer Zeit (03, 06, … 24 Uhr); die Aktion startet öfter, weil GitHub nur UTC kennt (Sommer-/Winterzeit) */
function due(now) { if (process.env.FORCE) return true; const h = +new Date(now).toLocaleString('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hour12: false }); return h % 3 === 0 }
async function getJson(u, tries) { let last = ''; for (let i = 0; i < (tries || 3); i++) { try { const r = await netFetch(u, { headers: { 'user-agent': 'Balloon-Manager-Strasi/1.0' } }); if (r.status === 204) return []; if (r.ok) return await r.json(); last = 'HTTP ' + r.status; if (r.status === 429) await sleep(20000) } catch (e) { last = String(e && e.name || 'Netz') } await sleep(1500 * (i + 1)) } throw new Error(last) }
async function metars() { if (process.env.SWX_METAR) return JSON.parse(fs.readFileSync(process.env.SWX_METAR, 'utf8'));
  const out = new Map(); let calls = 0, fail = 0, cap = 0;
  for (let la = C.EU.la0; la < C.EU.la1; la += 6) for (let lo = C.EU.lo0; lo < C.EU.lo1; lo += 8) { calls++;
    try { const L = await getJson('https://aviationweather.gov/api/data/metar?bbox=' + [la, lo, Math.min(la + 6, C.EU.la1), Math.min(lo + 8, C.EU.lo1)].join(',') + '&format=json'); if (Array.isArray(L)) { if (L.length >= 395) cap++; for (const x of L) if (x && x.icaoId && x.lat != null && x.lon != null) { const p = out.get(x.icaoId); if (!p || +x.obsTime > +p.obsTime) out.set(x.icaoId, x) } } } catch (e) { fail++ }
    await sleep(700) }
  console.log('METAR: ' + calls + ' Ausschnitte, ' + fail + ' fehlgeschlagen, ' + cap + ' evtl. gekappt, ' + out.size + ' Stationen');
  return [...out.values()] }
/* MeteoSchweiz: Stationsliste (Koordinaten) + aktuelle Werte aller Stationen. → Liste wie METAR, mit fertiger Messung in _o */
const csv = t => { const L = String(t || '').replace(/\r/g, '').split('\n').filter(x => x.trim()); if (L.length < 2) return []; const Hd = L[0].split(';').map(x => x.trim().replace(/^"|"$/g, '').toLowerCase()); return L.slice(1).map(l => { const c = l.split(';'), o = {}; Hd.forEach((h, i) => o[h] = (c[i] || '').trim().replace(/^"|"$/g, '')); return o }) };
const nv = v => { if (v == null || v === '' || v === '-') return null; const x = +String(v).replace(',', '.'); return isFinite(x) ? x : null };
function smnParse(metaCsv, dataCsv) { const pos = {}; for (const o of csv(metaCsv)) { const id = String(o.station_abbr || '').toUpperCase(), k = Object.keys(o), la = nv(o[k.find(x => /wgs84_lat/.test(x))]), lo = nv(o[k.find(x => /wgs84_lon/.test(x))]); if (/^[A-Z0-9]{3}$/.test(id) && la != null && lo != null) pos[id] = { la, lo, n: o.station_name || id } }
  const out = []; for (const o of csv(dataCsv)) { const id = String(o['station/location'] || o.station || '').toUpperCase(), P = pos[id], d = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(o.date || ''); if (!P || !d) continue;
    const t = Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5]), w = nv(o.fu3010z0), g = nv(o.fu3010z1), rr = nv(o.rre150z0), T2 = nv(o.tre200s0), TD = nv(o.tde200s0); if (w == null) continue;
    out.push({ icaoId: 'CH-' + id, lat: P.la, lon: P.lo, name: P.n, smn: 1, _o: { t, w, g, vis: null, rain: rr == null ? null : rr > 0 ? 1 : 0, fog: null, low: null, sp: T2 != null && TD != null ? T2 - TD : null } }) }
  return out }
async function smn() { if (process.env.SWX_SMN) return JSON.parse(fs.readFileSync(process.env.SWX_SMN, 'utf8')); if (process.env.SWX_METAR) return [];
  try { const get = async u => { const r = await netFetch(u, { headers: { 'user-agent': 'Balloon-Manager-Strasi/1.0' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r };
    /* Stationsliste ist Windows-1252 (Umlaute), nicht UTF-8 */ const txt = async r => { const b = await r.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch (e) { return new TextDecoder('windows-1252').decode(b) } };
    const L = smnParse(await txt(await get('https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv')), await txt(await get('https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv')));
    console.log('MeteoSchweiz: ' + L.length + ' Stationen mit Windmessung'); return L } catch (e) { console.log('MeteoSchweiz: nicht erreichbar (' + String(e && e.message || e).slice(0, 40) + ') – Lauf nur mit Flugplätzen'); return [] } }
/* Prognose aller Modelle für eine Liste von Stationen → Map id → { t:[ms], M:{ modell:{ w,g,p,vis,sp,cl je Stunde } } } */
async function forecasts(L) { if (process.env.SWX_FC) return new Map(Object.entries(JSON.parse(fs.readFileSync(process.env.SWX_FC, 'utf8'))));
  const base = (KEY ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com') + '/v1/forecast?' + (KEY ? 'apikey=' + encodeURIComponent(KEY) + '&' : ''), out = new Map(), N = KEY ? 60 : 50; let calls = 0, fail = 0;
  for (let i = 0; i < L.length; i += N) { const part = L.slice(i, i + N); calls++;
    try { let j = await getJson(base + 'latitude=' + part.map(s => s.la.toFixed(3)).join(',') + '&longitude=' + part.map(s => s.lo.toFixed(3)).join(',') + '&hourly=' + VARS + '&models=' + MID.join(',') + '&past_hours=3&forecast_hours=66&timeformat=unixtime&timezone=GMT'); if (!Array.isArray(j)) j = [j];
      j.forEach((x, k) => { const h = x && x.hourly, s = part[k]; if (!h || !s || !Array.isArray(h.time)) return; const M = {};
        for (const id of MID) { const a = v => h[v + '_' + id] || [], T2 = a('temperature_2m'), TD = a('dew_point_2m'); if (!a('wind_speed_10m').some(v => v != null)) continue;
          M[id] = { w: a('wind_speed_10m'), g: a('wind_gusts_10m'), p: a('precipitation'), vis: a('visibility'), sp: T2.map((v, n) => v == null || TD[n] == null ? null : v - TD[n]), cl: a('cloud_cover_low') } }
        if (Object.keys(M).length) out.set(s.id, { t: h.time.map(v => v * 1000), M }) }) } catch (e) { fail++ }
    /* freies Kontingent: höchstens rund 500 gewichtete Abrufe je Minute */
    if (i + N < L.length) await sleep(KEY ? 400 : 17000) }
  console.log('Prognose: ' + calls + ' Abrufe, ' + fail + ' fehlgeschlagen, ' + out.size + ' Stationen, ' + MID.length + ' Modelle' + (KEY ? '' : ' (ohne Kundenschlüssel)'));
  return out }
/* Prognosewerte eines Modells für die Stunde T: Niederschlag als Maximum der Stunde und der Stunde davor (eine Meldung «Regen» gilt für die letzte halbe bis ganze Stunde) */
function fcAt(F, id, T) { const X = F && F.M && F.M[id]; if (!X) return null; const i = F.t.indexOf(T); if (i < 0 || X.w[i] == null) return null; const p = X.p[i] == null ? null : Math.max(X.p[i], i > 0 && X.p[i - 1] != null ? X.p[i - 1] : 0);
  return { w: r1(X.w[i]), g: r1(X.g[i]), p: r1(p), vis: X.vis[i] == null ? null : Math.round(X.vis[i]), sp: r1(X.sp[i]), cl: X.cl[i] == null ? null : Math.round(X.cl[i]) } }
/* «die Modelle jetzt»: Median über die Modelle je Wert */
function median(L) { const o = {}; for (const k of ['w', 'g', 'p', 'vis', 'sp', 'cl']) { const a = L.map(x => x[k]).filter(v => v != null && isFinite(v)).sort((x, y) => x - y); o[k] = a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null } return o }
const roundS = S => { for (const k of ['n', 'aw', 'lw', 'nw', 'lg', 'ng', 'lv', 'nv', 'ds', 'ns']) S[k] = Math.round((S[k] || 0) * 1000) / 1000; for (const k of ['r', 'v', 'f']) S[k] = S[k].map(v => Math.round(v * 1000) / 1000); return S };
const band = la => Math.floor(la / 5) * 5;
async function main() { const now = +process.env.SWX_NOW || Date.now(); if (!due(now)) { console.log('Nicht fällig (nur zu den vollen 3 Stunden Schweizer Zeit).'); return }
  const kv = make(); if (!kv.ok) { console.log('Speicher nicht eingerichtet (CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID) – nichts zu tun.'); process.exitCode = 1; return }
  /* volle Stunde VOR dem Lauf: startet GitHub mehr als 30 min verspätet, darf die Ablage nicht auf die nächste Stunde rutschen – sonst passen Prognose und spätere Messung nie zusammen (26.12.2026) */
  const T0 = Math.floor(now / H) * H, M = (await metars()).filter(x => C.inEU(+x.lat, +x.lon)), SM = await smn();
  if (M.length < 20) { console.log('Zu wenige Messungen (' + M.length + ') – Lauf abgebrochen, der bisherige Stand bleibt.'); process.exitCode = 1; return }
  /* bisherigen Stand laden: Lernstand (Kacheln) und abgelegte Prognosen (Breitenbänder) */
  const tiles = {}, arch = {}; for (const k of await kv.list('sw:t:')) { const t = await kv.get(k); if (t && t.st) tiles[k.slice(5)] = t }
  for (const k of await kv.list('sw:f:')) { const a = await kv.get(k); if (a && typeof a === 'object') Object.assign(arch, a) }
  const have = new Map(); for (const tk in tiles) for (const id in tiles[tk].st) have.set(id, tk);
  /* Auswahl: bestehende Stationen zuerst, dann je freies 1°-Feld eine neue */
  const byId = new Map(M.map(x => [x.icaoId, x])), cell = x => Math.floor(+x.lat) + ':' + Math.floor(+x.lon), used = new Set(), pick = [];
  for (const id of have.keys()) { const x = byId.get(id); if (x && pick.length < MAXST) { pick.push(x); used.add(cell(x)) } }
  for (const x of M.slice().sort((a, b) => a.icaoId < b.icaoId ? -1 : 1)) { if (pick.length >= MAXST) break; if (have.has(x.icaoId) || used.has(cell(x))) continue; pick.push(x); used.add(cell(x)) }
  /* MeteoSchweiz dazu: dichter (je 0,25°-Feld eine Station, ohne Kundenschlüssel je 0,5°), bestehende zuerst */
  { const cs = KEY ? 4 : 2, c2 = x => Math.floor(+x.lat * cs) + ':' + Math.floor(+x.lon * cs), u2 = new Set(), max = KEY ? 110 : 40; let n = 0;
    for (const pass of [1, 0]) for (const x of SM.slice().sort((a, b) => a.icaoId < b.icaoId ? -1 : 1)) { if (n >= max || !!have.has(x.icaoId) !== !!pass || u2.has(c2(x))) continue; pick.push(x); u2.add(c2(x)); n++ } }
  const L = pick.map(x => ({ id: x.icaoId, la: +x.lat, lo: +x.lon })), F = await forecasts(L);
  if (F.size < Math.min(20, L.length / 4)) { console.log('Zu wenige Prognosen (' + F.size + ') – Lauf abgebrochen, der bisherige Stand bleibt.'); process.exitCode = 1; return }
  let fresh = 0, neu = 0; const pairs = [0, 0, 0], next = {}, nextA = {};
  for (const x of pick) { const id = x.icaoId, tk = C.tileOf(+x.lat, +x.lon), old = (tiles[have.get(id)] || { st: {} }).st[id] || null, o = x._o || C.obsOf(x), f = F.get(id);
    const st = { n: String(x.name || id).replace(/ Arpt.*| Airport.*| Intl.*|,.*$/, '').slice(0, 40), la: +(+x.lat).toFixed(3), lo: +(+x.lon).toFixed(3), M: old && old.M || {}, lt: old && Array.isArray(old.lt) ? old.lt : [0, 0, 0], o: old && old.o || null, now: old && old.now || null, nm: old && old.nm || null };
    if (!old || !old.M) neu++; let A = (arch[id] || []).filter(is => is && T0 - is.i < 66 * H && is.i !== T0);
    if (o && now - o.t < 100 * 60000 && o.t - now < 20 * 60000) { fresh++; const To = Math.abs(o.t - T0) <= H ? T0 : Math.round(o.t / H) * H; st.o = { t: o.t, w: r1(o.w), g: r1(o.g), vis: o.vis, rain: o.rain, fog: o.fog, low: o.low, sp: r1(o.sp) }; if (x.smn) st.q = 'smn';
      /* «jetzt» je Modell und als Median */
      const nm = {}; for (const m of MID) { const v = fcAt(f, m, To); if (v) nm[m] = v } st.nm = Object.keys(nm).length ? nm : null; st.now = st.nm ? median(Object.values(nm)) : null;
      /* lernen: je Vorlauf-Klasse die abgelegte Prognose für diese Stunde, am nächsten an der Mitte der Klasse; jede Stunde je Klasse nur einmal */
      C.LEADS.forEach(([lo, hi, mid], b) => { if (st.lt[b] === To) return; let best = null, bd = 1e9; for (const is of A) { const lead = (To - is.i) / H; if (lead < lo || lead >= hi || !is.g || !is.g[To]) continue; if (Math.abs(lead - mid) < bd) { bd = Math.abs(lead - mid); best = is.g[To] } }
        if (!best) return; let any = false;
        /* Strasi selbst mitprüfen: was hätte die Strasi-Prognose mit dem BISHERIGEN Lernstand dieser Station gesagt? (für den Bericht «Strasi gegen die Modelle») */
        { const mods = MID.filter(m => best[m]).map(m => ({ id: m, name: m, win: { wind: best[m][0], gust: best[m][1], precip: best[m][2], vis: best[m][3], spread: best[m][4], cl: best[m][5] }, K: C.combine([{ id, name: id, km: 0, S: st.M[m] && st.M[m][b] || null }], now) })), Bl = C.blend(mods);
          if (Bl.learned && Bl.n >= 2 && Bl.v.wind != null) { const B = st.M.strasi = st.M.strasi || [null, null, null]; B[b] = roundS(C.learn(B[b] || C.S0(), { w: Bl.v.wind, g: Bl.v.gust, p: Bl.v.precip, vis: Bl.v.vis, sp: Bl.v.spread, cl: Bl.v.cl }, o));
            const Fp = { strasi: { w: Bl.v.wind, p: Bl.v.precip, sp: Bl.v.spread, cl: Bl.v.cl } }; for (const m of mods) Fp[m.id] = { w: m.win.wind, p: m.win.precip, sp: m.win.spread, cl: m.win.cl }; if (mods.length === MID.length) B[b].pm = C.paired(B[b].pm, Fp, o) } }
        for (const m of MID) { const v = best[m]; if (!v) continue; const B = st.M[m] = st.M[m] || [null, null, null]; B[b] = roundS(C.learn(B[b] || C.S0(), { w: v[0], g: v[1], p: v[2], vis: v[3], sp: v[4], cl: v[5] }, o)); any = true }
        if (any) { st.lt[b] = To; pairs[b]++ } }) }
    else if (st.o && now - st.o.t > 3 * H) { st.o = null; st.now = null; st.nm = null }
    /* Prognose dieses Laufs ablegen: je Vorlauf-Klasse drei Zielstunden um die Mitte (so fällt ein ausgefallener Lauf nicht ins Gewicht) */
    if (f) { const g = {}; for (const [, , mid] of C.LEADS) for (const d of [-3, 0, 3]) { const T = T0 + (mid + d) * H, e = {}; for (const m of MID) { const v = fcAt(f, m, T); if (v) e[m] = [v.w, v.g, v.p, v.vis, v.sp, v.cl] } if (Object.keys(e).length) g[T] = e } if (Object.keys(g).length) A = A.concat([{ i: T0, g }]) }
    (next[tk] = next[tk] || { at: now, st: {} }).st[id] = st; const bk = band(+x.lat); (nextA[bk] = nextA[bk] || {})[id] = A }
  let wr = 0; for (const tk in next) { await kv.put('sw:t:' + tk, next[tk], TTL); wr++ } for (const bk in nextA) { await kv.put('sw:f:' + bk, nextA[bk], TTL); wr++ }
  await kv.put('cfg:strasiwx', { at: now, t0: T0, st: pick.length, fresh, pairs, tiles: Object.keys(next).length, neu, models: MID.length });
  console.log('Strasi-Wetter: ' + pick.length + ' Stationen (' + neu + ' neu), ' + fresh + ' mit frischer Messung, gelernt Tag 1/2/3: ' + pairs.join('/') + ' Stationen × ' + MID.length + ' Modelle, ' + wr + ' Einträge gespeichert.') }
if (require.main === module) main().catch(e => { console.log('Lauf fehlgeschlagen: ' + String(e && e.message || e).slice(0, 160)); process.exit(1) });
module.exports = { main, fcAt, due, smnParse };
