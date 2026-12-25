/* Strasi-Wetter: Abgleich der Modelle mit den Wetterstationen in Europa (GitHub-Aktion «Strasi-Wetter», alle 3 Stunden – David 25.12.2026).
   1. Messungen: METAR aller Flugplätze in Europa (aviationweather.gov, JSON je Ausschnitt).
   2. Auswahl: höchstens eine Station je 1°-Feld (bestehende Auswahl bleibt, damit der Lernstand weiterläuft), höchstens MAXST.
   3. Prognose der Modelle für diese Stationen (Open-Meteo, mehrere Orte je Abruf): jetzt und für +3 … +24 h. Die Prognose wird abgelegt,
      damit ein späterer Lauf sie mit der Messung vergleichen kann (Vorlauf 6–24 h, am liebsten 12 h – so weit im Voraus wird geplant).
   4. Lernen: je Station Prognose gegen Messung (strasiwx-calc.js learn) – Wind, Böen, Niederschlag, Sicht, Nebel/tiefe Wolken.
   5. Ablage im Cloudflare-Speicher je 5°-Kachel: sw:t:<Breite>:<Länge> (3 Tage), Übersicht cfg:strasiwx.
   Braucht CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID; OM_KEY (Open-Meteo-Kundenschlüssel) wenn vorhanden. Zum Testen: KV_FILE, SWX_METAR (Datei), SWX_FC (Datei), FORCE=1.
   Öffentliches Protokoll: nur Zahlen – keine Nutzer, keine Orte von Nutzern. */
const fs = require('fs'), C = require('../strasiwx-calc.js'), { make } = require('./kv.js');
const netFetch = globalThis.fetch, H = 3600000, MAXST = +(process.env.SWX_MAX || 450), TTL = 3 * 86400;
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
/* Prognose für eine Liste von Stationen → Map id → { t:[ms], w,g,p,vis,sp,cl je Stunde } */
async function forecasts(L) { if (process.env.SWX_FC) return new Map(Object.entries(JSON.parse(fs.readFileSync(process.env.SWX_FC, 'utf8'))));
  const key = process.env.OM_KEY, base = (key ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com') + '/v1/forecast?' + (key ? 'apikey=' + encodeURIComponent(key) + '&' : ''), out = new Map(); let calls = 0, fail = 0;
  for (let i = 0; i < L.length; i += 60) { const part = L.slice(i, i + 60); calls++;
    try { let j = await getJson(base + 'latitude=' + part.map(s => s.la.toFixed(3)).join(',') + '&longitude=' + part.map(s => s.lo.toFixed(3)).join(',') + '&hourly=' + VARS + '&past_hours=3&forecast_hours=27&timeformat=unixtime&timezone=GMT'); if (!Array.isArray(j)) j = [j];
      j.forEach((x, k) => { const h = x && x.hourly, s = part[k]; if (!h || !s || !Array.isArray(h.time)) return; out.set(s.id, { t: h.time.map(v => v * 1000), w: h.wind_speed_10m || [], g: h.wind_gusts_10m || [], p: h.precipitation || [], vis: h.visibility || [], sp: (h.temperature_2m || []).map((v, n) => v == null || (h.dew_point_2m || [])[n] == null ? null : v - h.dew_point_2m[n]), cl: h.cloud_cover_low || [] }) }) } catch (e) { fail++ }
    await sleep(key ? 300 : 1500) }
  console.log('Prognose: ' + calls + ' Abrufe, ' + fail + ' fehlgeschlagen, ' + out.size + ' Stationen' + (key ? '' : ' (ohne Kundenschlüssel)'));
  return out }
/* Prognosewerte für die Stunde T: Niederschlag als Maximum der Stunde und der Stunde davor (eine Meldung «Regen» gilt für die letzte halbe bis ganze Stunde) */
function fcAt(F, T) { if (!F) return null; const i = F.t.indexOf(T); if (i < 0) return null; const p = Math.max(F.p[i] == null ? 0 : F.p[i], i > 0 && F.p[i - 1] != null ? F.p[i - 1] : 0);
  return { w: r1(F.w[i]), g: r1(F.g[i]), p: r1(p), vis: F.vis[i] == null ? null : Math.round(F.vis[i]), sp: r1(F.sp[i]), cl: F.cl[i] == null ? null : Math.round(F.cl[i]) } }
async function main() { const now = +process.env.SWX_NOW || Date.now(); if (!due(now)) { console.log('Nicht fällig (nur zu den vollen 3 Stunden Schweizer Zeit).'); return }
  const kv = make(); if (!kv.ok) { console.log('Speicher nicht eingerichtet (CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID) – nichts zu tun.'); process.exitCode = 1; return }
  const T0 = Math.round(now / H) * H, M = (await metars()).filter(x => C.inEU(+x.lat, +x.lon));
  if (M.length < 20) { console.log('Zu wenige Messungen (' + M.length + ') – Lauf abgebrochen, der bisherige Stand bleibt.'); process.exitCode = 1; return }
  /* bisherigen Stand laden */
  const tiles = {}, keys = await kv.list('sw:t:'); for (const k of keys) { const t = await kv.get(k); if (t && t.st) tiles[k.slice(5)] = t }
  const have = new Map(); for (const tk in tiles) for (const id in tiles[tk].st) have.set(id, tk);
  /* Auswahl: bestehende Stationen zuerst, dann je freies 1°-Feld eine neue */
  const byId = new Map(M.map(x => [x.icaoId, x])), cell = x => Math.floor(+x.lat) + ':' + Math.floor(+x.lon), used = new Set(), pick = [];
  for (const id of have.keys()) { const x = byId.get(id); if (x && pick.length < MAXST) { pick.push(x); used.add(cell(x)) } }
  for (const x of M.slice().sort((a, b) => a.icaoId < b.icaoId ? -1 : 1)) { if (pick.length >= MAXST) break; if (have.has(x.icaoId) || used.has(cell(x))) continue; pick.push(x); used.add(cell(x)) }
  const L = pick.map(x => ({ id: x.icaoId, la: +x.lat, lo: +x.lon })), F = await forecasts(L);
  if (F.size < Math.min(20, L.length / 4)) { console.log('Zu wenige Prognosen (' + F.size + ') – Lauf abgebrochen, der bisherige Stand bleibt.'); process.exitCode = 1; return }
  let pairs = 0, fresh = 0, neu = 0; const next = {};
  for (const x of pick) { const id = x.icaoId, tk = C.tileOf(+x.lat, +x.lon), old = (tiles[have.get(id)] || { st: {} }).st[id] || null, o = C.obsOf(x), f = F.get(id);
    const st = old ? Object.assign({}, old) : { S: C.S0(), fc: [], lt: 0 }; if (!old) neu++;
    st.n = String(x.name || id).replace(/ Arpt.*| Airport.*| Intl.*|,.*$/, '').slice(0, 40); st.la = +(+x.lat).toFixed(3); st.lo = +(+x.lon).toFixed(3);
    if (o && now - o.t < 100 * 60000 && o.t - now < 20 * 60000) { fresh++; const To = Math.round(o.t / H) * H; st.o = { t: o.t, w: r1(o.w), g: r1(o.g), vis: o.vis, rain: o.rain, fog: o.fog, low: o.low, sp: r1(o.sp) }; st.now = fcAt(f, To);
      /* lernen: abgelegte Prognose für diese Stunde mit 6–24 h Vorlauf, am nächsten an 12 h; jede Stunde nur einmal */
      if (st.lt !== To) { let best = null, bd = 1e9; for (const is of st.fc || []) { const lead = (To - is.i) / H; if (lead < 6 || lead > 24) continue; const g = (is.g || []).find(v => v[0] === To); if (g && Math.abs(lead - 12) < bd) { bd = Math.abs(lead - 12); best = g } }
        if (best) { st.S = C.learn(st.S, { w: best[1], g: best[2], p: best[3], vis: best[4], sp: best[5], cl: best[6] }, o); st.lt = To; pairs++ } } }
    else if (st.o && now - st.o.t > 3 * H) { st.o = null; st.now = null }
    /* Prognose dieses Laufs für +3 … +24 h ablegen (höchstens 8 Läufe = 24 h) */
    if (f) { const g = []; for (let h = 3; h <= 24; h += 3) { const v = fcAt(f, T0 + h * H); if (v) g.push([T0 + h * H, v.w, v.g, v.p, v.vis, v.sp, v.cl]) } if (g.length) st.fc = (st.fc || []).filter(is => is.i !== T0 && T0 - is.i < 24 * H).concat([{ i: T0, g }]).slice(-8) }
    for (const k of ['n', 'lw', 'nw', 'lg', 'ng', 'lv', 'nv', 'ds', 'ns']) st.S[k] = Math.round(st.S[k] * 1000) / 1000; for (const k of ['r', 'v', 'f']) st.S[k] = st.S[k].map(v => Math.round(v * 1000) / 1000);
    (next[tk] = next[tk] || { at: now, st: {} }).st[id] = st }
  let wr = 0; for (const tk in next) { await kv.put('sw:t:' + tk, next[tk], TTL); wr++ }
  for (const tk in tiles) if (!next[tk]) { /* Kachel ohne Stationen in diesem Lauf: bleibt bis zum Ablauf stehen */ }
  await kv.put('cfg:strasiwx', { at: now, t0: T0, st: pick.length, fresh, pairs, tiles: wr, neu });
  console.log('Strasi-Wetter: ' + pick.length + ' Stationen (' + neu + ' neu), ' + fresh + ' mit frischer Messung, ' + pairs + ' Vergleiche gelernt, ' + wr + ' Kacheln gespeichert.') }
if (require.main === module) main().catch(e => { console.log('Lauf fehlgeschlagen: ' + String(e && e.message || e).slice(0, 160)); process.exit(1) });
module.exports = { main, fcAt, due };
