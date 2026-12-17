/* Widget-Ampeln vorberechnen (GitHub-Aktion «Widget», .github/workflows/widget.yml). Für jedes Konto mit aktivem Widget-Schlüssel (wgc:<email> mit kh)
   rechnet die App ohne Browser (tools/headless.js – derselbe Code wie im Browser) die eingestellten Arten für die eingestellten Tage und legt die Ampeln
   unter wgd:<email> ab (lib/widget.js). /api/widget liest nur.
   - Region: Bodenwetter aller Startplätze des Kontos, Ampel je Fenster mit B.evalWin und den Grenzwerten des Kontos (SET.th) – wie die Fensterliste.
     Ohne Strasi-Bodenkorrektur (die lädt nur die App im Browser) und ohne Webcam-Prüfung des heutigen Fensters.
   - Alpen, Weit, Eco, Gas: die Rechnung des Reiters mit den Einstellungen des Kontos über «die nächsten N Tage», Ampel je Fenster = beste Startzeit (tools/widgetcalc.js).
   - Arten ausserhalb des Pakets: grau mit Grund «nicht im Paket». Fehler: grau mit Grund. Nie eine erfundene Ampel.
   Das Protokoll ist öffentlich – darum nur Zahlen, nie E-Mail-Adressen, Orte oder Schlüssel. */
const { make } = require('./kv.js'), { boot } = require('./headless.js'), { regionCells, resCells } = require('./widgetcalc.js');
const DAY = 864e5, clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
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
  for (const [email, c] of todo) { n++;
    const kinds = [...new Set((c.kinds || ['region']).filter(k => KINDS.includes(k)))], N = Math.max(1, Math.min(5, Math.round(+c.days || 3)));
    let u = null, P = null; try { u = await kv.get('u:' + email) } catch (e) {} try { P = await kv.get('pref:' + email) } catch (e) {}
    const plan = planOfU(u, email), f = (P && P.f) || {}, us = {}; for (const k in f) if (k.startsWith('set.') && f[k] && f[k].v != null) us[k.slice(4)] = f[k].v;
    /* Einstellungen des Kontos: Objekte der Reiter an Ort und Stelle (die Reiter halten Verweise darauf), übrige Felder ersetzen */
    for (const k of Object.keys(W.SET)) if (!(k in OBJ)) delete W.SET[k]; Object.assign(W.SET, clone(BASE), clone(Object.fromEntries(Object.entries(us).filter(([k]) => !(k in OBJ)))));
    W.SET.th = Object.assign({}, B.TH0, us.th || BASE.th || {});
    const setObj = (k, extra) => { const o = OBJ[k]; for (const x of Object.keys(o)) delete o[x]; Object.assign(o, clone(DEF[k]), clone(us[k]), extra) };
    const out = { at: Date.now(), kinds: {} }, span = { when: 'days', days: N, daysN: N, dayOff: 0, tStart: '' };
    for (const k of kinds) {
      const at = Date.now();
      if (!tabOk(plan, k)) { out.kinds[k] = { at, cells: [], err: 'nicht im Paket' }; continue }
      /* Rechnung einer Art; ein Fehler (meist Netz) wird einmal nach einer Minute wiederholt, erst dann gilt die Art als fehlgeschlagen */
      const calc = async () => {
        if (k === 'region') { W.ST.surf = null; await W.loadSurface(); const cells = regionCells(B, W.ST.surf || [], W.SET.th, N);
          return { at, cells, note: 'ohne Strasi-Bodenkorrektur' } }
        let st;
        if (k === 'alpen') { setObj('A', span); st = A.A; st.busy = false; await A.run() }
        else if (k === 'weit') { setObj('far', Object.assign({}, span, { mode: 'weit' })); st = BWF.weitSt(); st.busy = false; await BWF.runWeit() }
        else if (k === 'eco') { setObj('eco', Object.assign({}, span, { mode: 'days' })); st = BWE.ST; st.busy = false; await BWE.run() }
        else if (k === 'gas') { setObj('gas', span); st = BWF.FG.gas; st.busy = false; await BWF.runGas() }
        if (st.err) throw new Error(st.err);
        return { at, cells: resCells(B, st.res, N) } };
      for (let t = 0; ; t++) {
        try { out.kinds[k] = await calc(); break }
        catch (e) {
          if (t < 1) { await new Promise(z => setTimeout(z, +process.env.RETRY_MS || 60000)); continue }
          fail++; out.kinds[k] = { at, cells: [], err: 'Rechnung fehlgeschlagen: ' + String(e && e.message || e).replace(/[\w.+-]+@[\w.-]+/g, '…').slice(0, 120), cls: errClass(e) }; break } }
    }
    await kv.put('wgd:' + email, out, 3 * 86400);
    console.log('Widget ' + n + ': ' + kinds.length + ' Art(en), ' + Object.values(out.kinds).reduce((a, x) => a + x.cells.length, 0) + ' Fenster' + Object.entries(out.kinds).map(([kk, x]) => ' [' + kk + ' ' + ['g', 'y', 'r', 'n'].map(c => c + (x.cells || []).filter(z => z.c === c).length).join(' ') + (x.cls ? ' Fehler ' + x.cls : x.err ? ' nicht im Paket' : '') + ']').join(''));
  }
  console.log('Fertig: ' + n + ' Widgets, ' + fail + ' Fehler, ' + H.calls.length + ' Wetterabrufe, ' + ((globalThis.__netErr || []).length) + ' Netz-Wiederholungen.');
  process.exit(0);
})().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).slice(0, 200)); process.exit(1) });
