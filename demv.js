/* Feines Gelände (Höhendaten: viewfinderpanoramas.org, Jonathan de Ferranti – Nutzung in Balloon Manager mit Erlaubnis, siehe docs/lizenzen.md).
   Alpen 1" (~30 m), Europa 3" (~90 m). Erzeugt von tools/dem-vfp.js (Lauf «Gelände viewfinderpanoramas»): je 1°-Kachel eine Paketdatei
   «<Stufe>_N46E007.bin» mit 10×10 Teilstücken zu 0,1°×0,1° (Kopf «BMV1», n = Punkte je Seite, Teilstücke einzeln gzip-gepackt, Vorhersage-Rest wie PNG «Paeth»-artig: links + oben − links-oben).
   Ablage: Anhänge der GitHub-Veröffentlichung «gelaende-v1» (keine Kosten, kein Schlüssel); die App holt einzelne Teilstücke über /api/dem/… (functions/api/dem/[[p]].js, Range-Abruf, Cloudflare-Zwischenspeicher)
   und legt sie im Service Worker ab (unveränderlich, Pfad mit Version). Fehlt ein Teilstück (offline, Fehler, ausserhalb), rechnet alles wie bisher mit dem eingebauten Gelände.
   Teilstück: Zeile 0 = Nordrand, Spalte 0 = Westrand, Rand gemeinsam mit dem Nachbarn (n = 121 bei 3", 361 bei 1"); −32768 = keine Daten. */
(function (G) {
  const K = 10, HDR = 8 + 4 * (K * K + 1), NODATA = -32768;
  const tileName = (la, lo) => (la >= 0 ? 'N' : 'S') + String(Math.abs(la)).padStart(2, '0') + (lo >= 0 ? 'E' : 'W') + String(Math.abs(lo)).padStart(3, '0');
  /* Rest = Wert − (links + oben − links-oben), alles modulo 2^16 (Lücken −32768 bleiben verlustfrei) */
  function encode(z, n) { const r = new Uint16Array(n * n), u = new Uint16Array(z.buffer, z.byteOffset, n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; let p = 0;
      if (y && x) p = u[i - 1] + u[i - n] - u[i - n - 1]; else if (x) p = u[i - 1]; else if (y) p = u[i - n];
      r[i] = (u[i] - p) & 0xffff }
    return new Uint8Array(r.buffer) }
  function decode(bytes, n) { if (bytes.length !== n * n * 2) throw new Error('Teilstück: falsche Länge');
    const r = new Uint16Array(n * n), dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length); for (let i = 0; i < n * n; i++) r[i] = dv.getUint16(2 * i, true);
    const u = new Uint16Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; let p = 0;
      if (y && x) p = u[i - 1] + u[i - n] - u[i - n - 1]; else if (x) p = u[i - 1]; else if (y) p = u[i - n];
      u[i] = (r[i] + p) & 0xffff }
    return new Int16Array(u.buffer) }
  /* Kopf einer Paketdatei: n, Versatz je Teilstück (Länge 0 = kein Teilstück) */
  function header(buf) { const dv = new DataView(buf.buffer || buf, buf.byteOffset || 0, HDR);
    if (dv.getUint32(0, false) !== 0x424d5631) throw new Error('kein BMV1-Paket'); const n = dv.getUint16(4, true), k = dv.getUint8(6), off = [];
    if (k !== K) throw new Error('Paket: unerwartete Teilung'); for (let i = 0; i <= K * K; i++) off.push(dv.getUint32(8 + 4 * i, true)); return { n, off } }
  /* Teilstück ci (Reihe von Süden i, Spalte von Westen j: ci = i*10+j) einer Kachel (Südwestecke la, lo) – Lage für core.js */
  function chunkGeo(la, lo, ci, n) { const i = Math.floor(ci / K), j = ci % K; return { la1: la + (i + 1) / K, lo0: lo + j / K, d: 1 / K / (n - 1), n } }
  const api = { K, HDR, NODATA, tileName, encode, decode, header, chunkGeo };

  /* ---------- Laden im Browser ---------- */
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    const S = { idx: null, idxP: null, busy: new Map(), fail: new Set(), q: [], run: 0, cbs: [], ts: [], tm: 0 }, MAXC = 3, RATE = 40;
    const B = () => window.B;
    /* Verzeichnis (dem_vfp/index.json, vom Lauf erzeugt): Version und vorhandene Kacheln je Stufe */
    api.index = () => { if (!S.idxP) S.idxP = fetch('dem_vfp/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => {
      if (!j || !j.ver || !j.a || !j.e) return null; S.idx = j; const b = B(); if (b && b.DEM) { b.DEM.vfIdx = { a: new Set(j.a.tiles || []), e: new Set(j.e.tiles || []), na: j.a.n, ne: j.e.n }; b.DEM.ver++ } return j }).catch(() => null); return S.idxP };
    const gunzip = async u8 => { if (typeof DecompressionStream === 'undefined') throw new Error('kein DecompressionStream');
      const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()) };
    /* Abrufe schonend: höchstens 3 gleichzeitig und 40 je 10 s (der Türsteher drosselt /api/ ab 120 Anfragen je 10 s – Wetterabrufe sollen Vorrang haben); 429 → später nochmals */
    async function one(e) { const I = S.idx, n = I[e.L].n, b = B();
      try { const r = await fetch('/api/dem/' + I.ver + '/' + e.L + '/' + e.t + '/' + e.ci, { credentials: 'same-origin' }); if (r.status === 429 && (e.tr = (e.tr || 0) + 1) < 4) return 'again'; if (!r.ok) throw new Error('HTTP ' + r.status);
        const raw = new Uint8Array(await r.arrayBuffer()), z = raw.length ? decode(await gunzip(raw), n) : null;
        const la = (e.t[0] === 'S' ? -1 : 1) * +e.t.slice(1, 3), lo = (e.t[3] === 'W' ? -1 : 1) * +e.t.slice(4, 7);
        if (z) { b.DEM.vf.set(e.k, Object.assign(chunkGeo(la, lo, e.ci, n), { z })); b.DEM.ver++ } else S.fail.add(e.k) } catch (x) { S.fail.add(e.k) } }
    function pump() { const now = Date.now(); S.ts = S.ts.filter(x => now - x < 10000);
      while (S.run < MAXC && S.q.length) { if (S.ts.length >= RATE) { if (!S.tm) S.tm = setTimeout(() => { S.tm = 0; pump() }, 10000 - (now - S.ts[0]) + 20); return }
        const e = S.q.shift(); S.run++; S.ts.push(now); one(e).then(v => { S.run--; if (v === 'again') { S.q.push(e); setTimeout(pump, 10000); return } S.busy.delete(e.k); e.res(); pump(); if (!S.run && !S.q.length) done() }) } }
    let tmr = 0; function done() { clearTimeout(tmr); tmr = setTimeout(() => { try { window.dispatchEvent(new Event('bm-dem')) } catch (e) {} }, 50) }
    /* Teilstücke für ein Rechteck anfordern (höchstens max neue); Rückgabe: Anzahl neu angeforderter, erfüllt, wenn alle da oder gescheitert sind */
    api.box = async (a, b, c, d, max) => { const I = await api.index(), bb = B(); if (!I || !bb || !bb.DEM || !bb.DEM.vf || !bb.DEM.vfIdx) return 0; let m = 0; const P = [];
      for (let y = Math.floor(a * K); y / K < b; y++) for (let x = Math.floor(c * K); x / K < d; x++) {
        const tl = Math.floor(y / K), tn = Math.floor(x / K), t = tileName(tl, tn), L = bb.DEM.vfIdx.a.has(t) ? 'a' : bb.DEM.vfIdx.e.has(t) ? 'e' : null; if (!L) continue;
        const ci = (y - tl * K) * K + (x - tn * K), k = L + t + '/' + ci;
        if (bb.DEM.vf.has(k) || S.fail.has(k)) continue; if (S.busy.has(k)) { P.push(S.busy.get(k)); continue } if (max && m >= max) continue; m++;
        let res; const p = new Promise(r => { res = r }); S.busy.set(k, p); S.q.push({ L, t, ci, k, res }); P.push(p) }
      pump(); await Promise.all(P); return m };
    /* Teilstücke entlang eines Fahrwegs (±rm Meter quer), höchstens 160 je Aufruf */
    api.along = async (path, rm) => { if (!path || path.length < 1) return 0; const I = await api.index(); if (!I) return 0; const m = (rm || 600) / 111320, set = new Map();
      for (let i = 0; i < path.length; i++) { const p = path[i], q = path[Math.min(path.length - 1, i + 1)], n = Math.max(1, Math.ceil(Math.hypot(q.lat - p.lat, q.lon - p.lon) / 0.03));
        for (let s = 0; s < n; s++) { const la = p.lat + (q.lat - p.lat) * s / n, lo = p.lon + (q.lon - p.lon) * s / n, mo = m / Math.max(0.2, Math.cos(la * Math.PI / 180));
          for (const y of [la - m, la + m]) for (const x of [lo - mo, lo + mo]) { const k = Math.floor(y * K) + '|' + Math.floor(x * K); if (!set.has(k)) set.set(k, [Math.floor(y * K) / K, Math.floor(x * K) / K]) } } }
      const R = await Promise.all([...set.values()].slice(0, 160).map(v => api.box(v[0] + 1e-6, v[0] + 1 / K - 1e-6, v[1] + 1e-6, v[1] + 1 / K - 1e-6, 1))); return R.reduce((x, y) => x + y, 0) };
    /* Fahrweg vollständig fein abgedeckt? (alle nötigen Teilstücke geladen) */
    api.want = path => { const b = B(); if (!b || !b.terrSafe || !path || !path.length) return; const k = path.length + '|' + path[0].lat + '|' + path[path.length - 1].lon; if (S.cbs.includes(k)) return; S.cbs.push(k); if (S.cbs.length > 50) S.cbs.shift();
      api.along(path, 600).catch(() => {}) };
    api.around = (lat, lon, r) => api.box(lat - r, lat + r, lon - r * 1.5, lon + r * 1.5, 40);
    api.state = () => ({ idx: S.idx ? S.idx.ver : null, loaded: B() && B().DEM && B().DEM.vf ? B().DEM.vf.size : 0, fail: S.fail.size });
    setTimeout(() => api.index(), 0);
    api.SRC = 'Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti)'; api.URL = 'https://viewfinderpanoramas.org/dem3.html';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.BWDEM = api;
})(typeof window !== 'undefined' ? window : this);
