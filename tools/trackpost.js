/* Live-Fahrten nachholen (GitHub-Lauf «Überwachung», zweimal am Tag): Fahrten, deren Handy ausgefallen ist oder die nie nachgerechnet wurden.
   1. Fahrt ohne Punkte seit 6 h und nicht beendet → beenden und ins Fahrtenbuch des Senders legen (ohne Ablauf, höchstens 200 je Konto).
   2. Beendete Fahrt ohne Nachrechnung → echte Spur gegen ICON/ECMWF/GFS (Open-Meteo, damalige Prognose am Ort der Fahrt) wie im Reiter «Nachrechnen»,
      Landeort gegen die Modellbahnen der letzten Analyse; einmal je Fahrt (Marker analysed + Version).
   3. Danach genau eine Zusammenfassungs-Mail an den Sender (lib/trackdone.js, respektiert u.mails).
   Öffentliches Protokoll: nur Zähler – nie Adressen, Orte, Positionen oder Fahrtnamen. */
const fs = require('fs'), path = require('path'), { make, mail } = require('./kv.js');
const R = path.join(__dirname, '..'), STALE = 6 * 36e5, PL = [1000, 950, 925, 900, 850, 800, 700, 600, 500];
/* KV der Aktion → Schnittstelle wie in den Functions (get(k,{type:'json'}), put(k,v,{expirationTtl}), list({prefix}), delete) */
function adapt(kv) { return { get: async k => kv.get(k), put: async (k, v, o) => kv.put(k, typeof v === 'string' ? JSON.parse(v) : v, o && o.expirationTtl), list: async ({ prefix }) => ({ keys: (await kv.list(prefix)).map(name => ({ name })), list_complete: true }), delete: async k => kv.del(k) } }
function bwc() { const g = { window: {} }; g.window = g; new Function('window', 'globalThis', fs.readFileSync(path.join(R, 'cockpit.js'), 'utf8'))(g, g); return g.BWC }
/* Modellwind je Modell am Ort der Fahrt (Mitte der Spur), stündlich auf Druckflächen; fn(z,t) → [u,v] m/s (wohin) */
async function modelFns(pts, fetcher) {
  const mid = pts[Math.floor(pts.length / 2)], d0 = new Date(pts[0].t).toISOString().slice(0, 10), d1 = new Date(pts[pts.length - 1].t).toISOString().slice(0, 10), out = {};
  const vars = PL.map(p => ['wind_speed_' + p + 'hPa', 'wind_direction_' + p + 'hPa', 'geopotential_height_' + p + 'hPa']).flat().join(',');
  for (const m of ['icon_seamless', 'ecmwf_ifs025', 'gfs_seamless']) {
    try { const u = 'https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=' + mid.la.toFixed(2) + '&longitude=' + mid.lo.toFixed(2) + '&start_date=' + d0 + '&end_date=' + d1 + '&hourly=' + vars + '&models=' + m + '&wind_speed_unit=ms&timezone=GMT';
      const r = await (fetcher || fetch)(u); if (!r.ok) continue; const j = await r.json(), H = j.hourly; if (!H || !H.time) continue; const T = H.time.map(s => Date.parse(s + ':00Z'));
      out[m] = (z, t) => { let i = 0, bd = 1e18; for (let k = 0; k < T.length; k++) { const d = Math.abs(T[k] - t); if (d < bd) { bd = d; i = k } } if (bd > 2 * 36e5) return null;
        const L = PL.map(p => ({ z: H['geopotential_height_' + p + 'hPa'][i], s: H['wind_speed_' + p + 'hPa'][i], d: H['wind_direction_' + p + 'hPa'][i] })).filter(x => x.z != null && x.s != null && x.d != null).sort((a, b) => a.z - b.z); if (L.length < 2) return null;
        const uv = x => { const r = x.d * Math.PI / 180; return [-x.s * Math.sin(r), -x.s * Math.cos(r)] }; let a = L[0], b = L[1]; for (let k = 1; k < L.length; k++) { b = L[k]; a = L[k - 1]; if (L[k].z >= z) break }
        const f = Math.max(0, Math.min(1, (z - a.z) / ((b.z - a.z) || 1))), A = uv(a), Bv = uv(b); return [A[0] + f * (Bv[0] - A[0]), A[1] + f * (Bv[1] - A[1])] } } catch (e) {} }
  return out;
}
async function run(o) {
  o = o || {}; const env = o.env || process.env, kv = o.kv || adapt(make(env)), now = o.now || Date.now();
  const T = await import(path.join(R, 'lib/track.js')), D = await import(path.join(R, 'lib/trackdone.js')), P = await import(path.join(R, 'lib/trackpost.js')), C = bwc();
  const cnt = { fahrten: 0, beendet: 0, nachgerechnet: 0, mails: 0, fehler: 0 }, keys = (await kv.list({ prefix: 'trk:' })).keys;
  const book = {}; for (const k of keys) { const r = await kv.get(k.name, { type: 'json' }); if (r && r.arch) book[r.owner] = (book[r.owner] || 0) + 1 }
  for (const k of keys) {
    try { const r = await kv.get(k.name, { type: 'json' }); if (!r) continue; cnt.fahrten++; let A = (await kv.get(T.akey(r.id), { type: 'json' })) || {};
      if (r.status !== 'ended' && r.last && now - r.last.t > STALE) { r.status = 'ended'; r.ended = now; r.dev = null; if (!r.landed) r.landed = { t: r.last.t, la: r.last.la, lo: r.last.lo, a: r.last.a, how: 'beendet' };
        if (r.n && !r.arch && (book[r.owner] || 0) < T.TK.MAXBOOK) { r.arch = true; book[r.owner] = (book[r.owner] || 0) + 1; for (const [n] of r.blk || []) { const pts = await kv.get(T.bkey(r.id, n), { type: 'json' }); if (pts) await T.putBlock(kv, r, { n, pts }, now) } if (A.at) await T.putAna(kv, r, A, now) }
        await T.putRide(kv, r, now); cnt.beendet++ }
      if (r.status !== 'ended' || !(r.n > 10)) continue;
      let post = null;
      if (!A.post) { const pts = await T.pointsSince(kv, r, 0), fns = await modelFns(pts, o.fetch), res = Object.keys(fns).length ? P.compare(pts, fns, C, 'icon_seamless') : null;
        const lp = r.landed ? { la: r.landed.la, lo: r.landed.lo } : pts.length ? pts[pts.length - 1] : null;
        post = { ver: 1, by: 'lauf', n: res ? res.n : 0, mods: res ? res.mods : {}, best: res ? res.best : null, bands: res ? res.bands : [], land: P.landDev(A.ana, lp) } }
      if (!post && A.mailed) continue;
      const st = await D.finishRide(env, kv, r, post, { getUser: async (e, em) => kv.get('u:' + em, { type: 'json' }), sendMail: (e, to, s, t, h) => (o.mail || mail)(to, s, t, env, h), mailReady: () => !!(env.MAIL_OUT || (env.RESEND_KEY && env.MAIL_FROM)) || !!o.mail, payEmail: () => String(env.PAYPAL_EMAIL || 'david@strasmann.eu'), origin: env.SITE_URL || 'https://dev.balloonmanager.com' });
      if (st.stored) cnt.nachgerechnet++; if (st.mail === 'gesendet') cnt.mails++; if (st.mail === 'fehlgeschlagen') cnt.fehler++ }
    catch (e) { cnt.fehler++ } }
  return cnt;
}
module.exports = { run, modelFns, adapt };
if (require.main === module) (async () => {
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt – übersprungen.'); return }
  const c = await run({ kv: adapt(kv) }); console.log('Live-Fahrten: ' + c.fahrten + ' · beendet: ' + c.beendet + ' · nachgerechnet: ' + c.nachgerechnet + ' · Mails: ' + c.mails + ' · Fehler: ' + c.fehler);
})().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).replace(/[\w.+-]+@[\w.-]+/g, '…').slice(0, 160)); process.exit(1) });
