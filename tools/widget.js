/* Widget-Ampeln vorberechnen (GitHub-Aktion «Widget», .github/workflows/widget.yml). Für jedes Konto mit aktivem Widget-Schlüssel (wgc:<email> mit kh)
   rechnet die App ohne Browser (tools/headless.js – derselbe Code wie im Browser) die eingestellten Arten für die eingestellten Tage und legt die Ampeln
   unter wgd:<email> ab (lib/widget.js). /api/widget liest nur.
   - Region: Bodenwetter aller Startplätze des Kontos, Ampel je Fenster mit B.evalWin und den Grenzwerten des Kontos (SET.th) – wie die Fensterliste.
     Ohne Strasi-Bodenkorrektur (die lädt nur die App im Browser) und ohne Webcam-Prüfung des heutigen Fensters.
   - Alpen, Weit, Eco, Gas: die Rechnung des Reiters mit den Einstellungen des Kontos über «die nächsten N Tage», Ampel je Fenster = beste Startzeit (tools/widgetcalc.js).
   - Arten ausserhalb des Pakets: grau mit Grund «nicht im Paket». Fehler: grau mit Grund. Nie eine erfundene Ampel.
   Das Protokoll ist öffentlich – darum nur Zahlen, nie E-Mail-Adressen, Orte oder Schlüssel. */
const { make } = require('./kv.js'), { boot } = require('./headless.js'), { regionCells, resCells, regSitesN, mapOf } = require('./widgetcalc.js');
const DAY = 864e5, clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
const km = (a, b) => { const R = Math.PI / 180, x = (b.lon - a.lon) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371 };
const KINDS = ['region', 'alpen', 'weit', 'eco', 'gas'];
/* Fehlerklasse fürs Protokoll: nur Name bzw. Code, nie der Text (der kann Orte enthalten) */
const errClass = e => String(e && (e.code || (e.constructor && e.constructor.name)) || typeof e).replace(/[^\w]/g, '').slice(0, 40);
(async () => {
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt (CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID) – übersprungen.'); return }
  const { tabOk, GRACE_DAYS } = await import('../lib/plans.js'), now = Date.now();
  const ADM = String(process.env.ADMIN || 'david@strasmann.eu').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  const planOfU = (u, e) => ADM.includes(e) || (u && u.team) ? 'full' : u && u.plan && u.until > now - (u.trial ? 0 : GRACE_DAYS * DAY) ? u.plan : 'std';
  const todo = []; for (const k of await kv.list('wgc:')) { const c = await kv.get(k); if (c && c.kh) todo.push([k.slice(4), c]) }
  console.log('Widgets aktiv: ' + todo.length);
  const H = await boot({ wait: 4000 }), { W, B, A } = H, BWF = globalThis.BWF, BWE = globalThis.BWE;
  const OBJ = { A: W.SET.A, far: W.SET.far, eco: W.SET.eco, gas: W.SET.gas || (W.SET.gas = {}) }, DEF = {}; for (const k in OBJ) DEF[k] = clone(OBJ[k]);
  const BASE = clone(W.SET); for (const k in OBJ) delete BASE[k];
  let n = 0, fail = 0;
  /* Auskunft (27.12.2026): «Warum geht ab … nichts?» – rechnet die Bergüberquerung mit den Einstellungen des Admin-Kontos für die Varianten aus diag:req = { v: [ {sites, maxH, ceil, …} ] }
     und legt alle Starts samt Grund in diag:res ab (nur im eigenen Speicher, 1 Tag). Ins Protokoll kommt nur die Anzahl. */
  const DQ = process.env.NUR === 'auskunft' ? await kv.get('diag:req') : null;
  if (process.env.NUR === 'auskunft') { const P = await kv.get('pref:' + ADM[0]), fs = (P && P.f) || {}, sv = k => fs['set.' + k] && fs['set.' + k].v, R = [];
    for (const k of Object.keys(fs)) if (k.startsWith('set.') && !(k.slice(4) in OBJ) && fs[k] && fs[k].v != null) W.SET[k.slice(4)] = clone(fs[k].v);
    W.SET.th = Object.assign({}, B.TH0, sv('th') || {}); const CL = clone(W.SET.cloud);
    for (const x of (DQ && Array.isArray(DQ.v) ? DQ.v : []).slice(0, 6)) { const o = OBJ.A; for (const k of Object.keys(o)) delete o[k]; Object.assign(o, clone(DEF.A), clone(sv('A')), { geb: 'alpen', when: 'days', days: 5, daysN: 5, dayOff: 0, tStart: '' }, clone(x)); W.SET.cloud = x.cloud ? Object.assign({}, CL, x.cloud) : clone(CL); A.A.busy = false; await A.run();
      R.push({ x, err: A.A.err || '', res: (A.A.res || []).map(r => ({ s: r.site && r.site.id, t0: r.t0, ok: !!r.ok, lv: r.lv, why: r.why || '', notes: r.notes, end: r.end && [+r.end.lat.toFixed(3), +r.end.lon.toFixed(3)], dur: r.dur, km: Math.round(r.dflown || 0), need: Math.round(r.needMax || 0), max: Math.round(r.maxAlt || 0), alt: r.alt && r.alt.ceil, end0: r.path && r.path.length ? [+r.path[r.path.length - 1].lat.toFixed(2), +r.path[r.path.length - 1].lon.toFixed(2)] : null })) }) }
    await kv.put('diag:res', { at: Date.now(), R }, 86400); console.log('Auskunft: ' + R.length + ' Varianten, ' + R.reduce((a, r) => a + r.res.length, 0) + ' Starts, ' + R.filter(r => r.err).length + ' Fehler'); process.exit(0) }
  for (const [email, c] of todo) { n++;
    const want = Object.keys(c.want && typeof c.want === 'object' ? c.want : {}).filter(k => +c.want[k] > Date.now() - 14 * 864e5); /* vom Widget verlangte Arten (G, «G K»), 14 Tage */
    const kinds = [...new Set((c.kinds || ['region']).concat(want).filter(k => KINDS.includes(k)))], N = Math.max(1, Math.min(5, Math.round(+c.days || 3)));
    let u = null, P = null; try { u = await kv.get('u:' + email) } catch (e) {} try { P = await kv.get('pref:' + email) } catch (e) {}
    const plan = planOfU(u, email), f = (P && P.f) || {}, us = {}; for (const k in f) if (k.startsWith('set.') && f[k] && f[k].v != null) us[k.slice(4)] = f[k].v;
    /* Einstellungen des Kontos: Objekte der Reiter an Ort und Stelle (die Reiter halten Verweise darauf), übrige Felder ersetzen */
    for (const k of Object.keys(W.SET)) if (!(k in OBJ)) delete W.SET[k]; Object.assign(W.SET, clone(BASE), clone(Object.fromEntries(Object.entries(us).filter(([k]) => !(k in OBJ)))));
    W.SET.th = Object.assign({}, B.TH0, us.th || BASE.th || {});
    const setObj = (k, extra) => { const o = OBJ[k]; for (const x of Object.keys(o)) delete o[x]; Object.assign(o, clone(DEF[k]), clone(us[k]), extra) };
    W.ST.surf = null; /* Startplätze sind je Konto verschieden: Bodenwetter je Konto neu laden */
    const out = { at: Date.now(), kinds: {} }, span = { when: 'days', days: N, daysN: N, dayOff: 0, tStart: '' };
    for (const k of kinds) {
      const at = Date.now();
      if (!tabOk(plan, k)) { out.kinds[k] = { at, cells: [], err: 'nicht im Paket' }; continue }
      /* Rechnung einer Art; ein Fehler (meist Netz) wird einmal nach einer Minute wiederholt, erst dann gilt die Art als fehlgeschlagen */
      /* Startplätze je Art fest im Widget (Wunsch David 20.12.2026): sel[k] = eine bis drei Kennungen, jede eine eigene Zeile; leer = wie bisher */
      const sel = (c.sel && Array.isArray(c.sel[k]) ? c.sel[k] : []).slice(0, 3).length ? c.sel[k].slice(0, 3)
        : k === 'region' ? (c.site === 'here' ? ['here'] : Array.isArray(c.sites) && c.sites.length ? c.sites.slice(0, 3) : c.site ? [c.site] : [])
        : k === 'alpen' ? (Array.isArray(c.asites) && c.asites.length ? c.asites.slice(0, 3) : c.asite ? [c.asite] : []) : [];
      const nm = S => String(S && S.n || '').split(' (')[0];
      /* Rechnung einer Art für einen Startplatz (id) oder wie im Reiter (id = ''); ein Fehler (meist Netz) wird einmal nach einer Minute wiederholt */
      const calc = async id => {
        if (k === 'region') {
          const all = W.sites();
          if (id === 'here') {
            if (!c.here || !isFinite(c.here.lat)) return { at, cells: [], note: 'Standort noch nicht gemeldet – das Widget meldet ihn beim nächsten Aktualisieren', lab: { m: 'here' } };
            const near = all.map(s => ({ s, d: km(s, c.here) })).sort((a, b) => a.d - b.d)[0];
            let n = near && near.d < 4 ? 'bei ' + nm(near.s) : '';
            if (!n) try { n = BWF && BWF.placeAt ? BWF.placeAt(c.here.lat, c.here.lon) : '' } catch (e) { n = '' }
            if (!n || /°/.test(n)) n = c.here.lat.toFixed(2) + '° ' + c.here.lon.toFixed(2) + '°';
            const S0 = { id: 'here', n, lat: c.here.lat, lon: c.here.lon, g: 'Eig' }, P = B.parseOM(await W.om(B.urlSurface([S0])));
            if (!P.length) throw new Error('Antwort unvollständig');
            const surf = [Object.assign(P[0], S0, { elev: P[0].elev != null ? P[0].elev : 500 })];
            return { at, cells: regionCells(B, surf, W.SET.th, N), note: 'ohne Strasi-Bodenkorrektur', lab: { m: 'here', n } } }
          if (!W.ST.surf) await W.loadSurface(); const surf = W.ST.surf || [];
          if (id) { const one = surf.filter(S => S.id === id); if (!one.length) throw new Error('Startplatz nicht mehr in der Liste'); return { at, cells: regionCells(B, one, W.SET.th, N), note: 'ohne Strasi-Bodenkorrektur', lab: { m: 'site', n: nm(one[0]) } } }
          const cells = regionCells(B, surf, W.SET.th, N), names = [...new Set(cells.map(x => x.site).filter(Boolean))];
          return { at, cells, note: 'ohne Strasi-Bodenkorrektur', lab: names.length === 1 ? { m: 'site', n: names[0] } : { m: 'all', c: regSitesN(surf) } } }
        let st;
        const usr = id && (k === 'weit' || k === 'eco') ? W.sites().find(x => x.id === id) : null;
        if ((k === 'weit' || k === 'eco') && id && !usr) throw new Error('Startplatz nicht mehr in der Liste');
        const elevOf = S => { const e = B.elev ? B.elev(S.lat, S.lon) : null; return Math.round(e != null ? e : S.elev != null ? S.elev : 500) };
        if (k === 'alpen') { if (id && !(A.allS ? A.allS() : []).some(x => x.id === id)) throw new Error('Startort nicht mehr vorhanden');
          setObj('A', Object.assign({}, span, { geb: 'alpen' }, id ? { sites: [id] } : {})); st = A.A; st.busy = false; await A.run() }
        else if (k === 'weit') { setObj('far', Object.assign({}, span, { mode: 'weit' }, usr ? { cust: { n: nm(usr), lat: usr.lat, lon: usr.lon }, nSites: ['cust'] } : {})); st = BWF.weitSt(); st.busy = false; await BWF.runWeit() }
        else if (k === 'eco') { setObj('eco', Object.assign({}, span, { mode: 'days' }, usr ? { cust: { n: nm(usr), lat: usr.lat, lon: usr.lon }, name: nm(usr), lat: usr.lat, lon: usr.lon, elev: elevOf(usr) } : {})); st = BWE.ST; st.busy = false; await BWE.run() }
        else if (k === 'gas') { if (id && !(globalThis.GAS_STARTS || []).some(x => x.id === id)) throw new Error('Startort nicht mehr vorhanden'); setObj('gas', Object.assign({}, span, id ? { sites: [id] } : {})); st = BWF.FG.gas; st.busy = false; await BWF.runGas() }
        if (st.err) throw new Error(st.err);
        const cells = resCells(B, st.res, N), names = [...new Set(cells.map(x => x.site).filter(Boolean))], map = mapOf(B, st.res, cells);
        const lab = usr ? { m: 'site', n: nm(usr) } : names.length === 1 ? { m: 'site', n: names[0] } : names.length > 1 ? { m: 'multi', c: names.length } : null;
        return Object.assign({ at, cells }, map ? { map } : {}, lab ? { lab } : {}) };
      const once = async id => { for (let t = 0; ; t++) {
        try { return await calc(id) }
        catch (e) {
          if (t < 1) { await new Promise(z => setTimeout(z, +process.env.RETRY_MS || 60000)); continue }
          fail++; return { at, cells: [], err: 'Rechnung fehlgeschlagen: ' + String(e && e.message || e).replace(/[\w.+-]+@[\w.-]+/g, '…').slice(0, 120), cls: errClass(e) } } } };
      if (sel.length <= 1) out.kinds[k] = await once(sel[0] || '');
      else { const sub = []; for (const id of sel) { const r = await once(id); sub.push(Object.assign({ id, n: r.lab && r.lab.n || id }, r)) }
        const ok = sub.filter(x => !x.err), M = sub.filter(x => x.map).map(x => x.map);
        out.kinds[k] = Object.assign({ at, cells: (ok[0] || sub[0]).cells, sub: sub.map(x => ({ id: x.id, n: x.n, cells: x.cells, lab: x.lab, err: x.err, cls: x.cls })) },
          ok.length ? {} : { err: sub[0].err, cls: sub[0].cls }, M.length ? { map: { s: M[0].s, ss: M.map(m => m.s).filter(Boolean), p: [].concat(...M.map(m => m.p)) } } : {}) }
    }
    await kv.put('wgd:' + email, out, 3 * 86400);
    console.log('Widget ' + n + ': ' + kinds.length + ' Art(en), ' + Object.values(out.kinds).reduce((a, x) => a + x.cells.length, 0) + ' Fenster' + Object.entries(out.kinds).map(([kk, x]) => ' [' + kk + ' ' + ['g', 'y', 'r', 'n'].map(c => c + (x.cells || []).filter(z => z.c === c).length).join(' ') + (x.cls ? ' Fehler ' + x.cls : x.err ? ' nicht im Paket' : '') + ']').join(''));
  }
  console.log('Fertig: ' + n + ' Widgets, ' + fail + ' Fehler, ' + H.calls.length + ' Wetterabrufe, ' + ((globalThis.__netErr || []).length) + ' Netz-Wiederholungen.');
  process.exit(0);
})().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).slice(0, 200)); process.exit(1) });
