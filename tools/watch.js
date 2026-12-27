/* Überwachung gespeicherter Fahrten (GitHub-Aktion, alle 12 Stunden): jede überwachte Fahrt mit dem neusten Wetter neu rechnen,
   mit dem zuletzt gemeldeten Stand vergleichen und bei wesentlicher Änderung eine E-Mail mit Link schicken.
   Wesentlich: fahrbar ↔ nicht fahrbar · Landeort um mehr als 30 km verschoben · neue Luftraumwarnung.
   Region (Standardfahrt ab Startplatz im gewählten Fenster): zusätzlich Ampel gelb ↔ grün, Landeort schon ab 10 km (tools/watchsum.js).
   Das Protokoll dieser Aktion ist öffentlich – darum stehen hier nur Zahlen, nie E-Mail-Adressen, Orte oder Fahrtdaten. */
const { make, mail } = require('./kv.js'), { boot } = require('./headless.js');
const SITE = process.env.SITE_URL || 'https://dev.balloonmanager.com', DAY = 864e5;
const { good, sumOf, diff, standTxt, remindOf, dayOff, altUnitOf, changeMail, langOfUser, makeTr } = require('./watchsum.js');
const TR = makeTr(require('path').join(__dirname, '..'));
/* Fahrt-PDF im Anhang der E-Mails (tools/fahrtpdf.js): Karte, Höhenprofil, Lufträume, Wetter, Grosswetterlage. PDF_AUS=1 schaltet es ab. */
const FP = require('./fahrtpdf.js'), PDFTXT = { de: 'Im Anhang: das Fahrtbriefing als PDF mit Karte, Höhenprofil, Lufträumen und Wetter.', en: 'Attached: the flight briefing as a PDF with map, altitude profile, airspaces and weather.', fr: 'En pièce jointe : le briefing de vol en PDF avec carte, profil d’altitude, espaces aériens et météo.' };
const ttl = t => Math.max(3600, Math.round((t.t1 + 36 * 36e5 - Date.now()) / 1000));
(async () => {
  const kv = make(); if (!kv.ok) { console.log('Zugang zum Cloudflare-Speicher nicht hinterlegt (CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID) – übersprungen.'); return }
  /* einmal täglich (Morgenlauf): Programmfehler der letzten 24 h zusammenfassen – Grundlage der automatischen Auswertung */
  if (new Date().getUTCHours() < 12 || process.env.ERR_DIGEST) try { await require('./errors.js').digest(kv, 24) } catch (e) { console.log('Fehlerübersicht nicht möglich') }
  const keys = await kv.list('trip:'), now = Date.now(), todo = [];
  /* Paket des Kontos (gleiche Regel wie lib/auth.js planOf): Reiter ausserhalb des Pakets werden nicht neu gerechnet (Fahrt bleibt lesbar) */
  const { tabOk, GRACE_DAYS, PLAN_CFG } = await import('../lib/plans.js'), PU = {}, planOfU = u => u && u.team ? 'full' : u && u.plan && u.until > now - (u.trial ? 0 : GRACE_DAYS * DAY) ? u.plan : 'std';
  const ADM = String(process.env.ADMIN || 'david@strasmann.eu').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  let locked = 0;
  for (const k of keys) { const t = await kv.get(k); if (!(t && t.watch && !t.arch && !t.cancel && !t.flown && ['alpen', 'weit', 'eco', 'gas', 'region'].includes(t.kind) && t.t0 > now + 30 * 60000)) continue;
    if (!(t.email in PU)) { let u = null; try { u = await kv.get('u:' + t.email) } catch (e) {} PU[t.email] = ADM.includes(String(t.email).toLowerCase()) ? 'full' : u ? planOfU(u) : 'full' }
    /* Region gehört zu jedem Paket – Beobachten aber nur mit «watch» (Aufwind, Höhenflug), wie das Speichern in functions/api/trips.js */
    if (!tabOk(PU[t.email], t.kind) || (t.kind === 'region' && !(PLAN_CFG[PU[t.email]] && PLAN_CFG[PU[t.email]].watch))) { locked++; continue } todo.push([k, t]) }
  /* Testversand ohne eigene beobachtete Fahrt: Beispielfahrt ab Grünenmatt am nächsten Morgen, mit echten Daten; nichts davon wird als Fahrt gespeichert */
  if (process.env.PDF_TEST && !todo.some(x => ADM.includes(String(x[1].email || '').toLowerCase()))) { const d = new Date(now + DAY); d.setUTCHours(7, 0, 0, 0); todo.push([null, { bsp: 1, email: ADM[0], kind: 'region', title: 'Standardfahrt ab Grünenmatt, Morgen (Beispiel)', created: now, t0: d.getTime(), t1: d.getTime() + 90 * 60000, site: { id: 'gruenenmatt', n: 'Grünenmatt', lat: 47.009, lon: 7.725, elev0: 640, g: 'Tal' }, set: { reg: { win: 'am', dur: 90 }, std: { lowMin: 22, lowAgl: 120, top: 2750, holdMin: 8, climb: 4.5, sink: 5.5 } }, sum: { ok: false, lv: 2, warns: [] } }]) }
  if (locked) console.log('Ausserhalb des Pakets, nicht gerechnet: ' + locked);
  console.log('Gespeicherte Fahrten: ' + keys.length + ', davon zu rechnen: ' + todo.length); if (!todo.length) return;
  const H = await boot({ wait: 4000 }), { W, B, A, P } = H, PA = W.SET.A, DEF = JSON.parse(JSON.stringify(PA)), PF = W.SET.far, DEFF = JSON.parse(JSON.stringify(PF)), BWF = globalThis.BWF, BWE = globalThis.BWE, PE = W.SET.eco, DEFE = JSON.parse(JSON.stringify(PE)), PG = W.SET.gas, DEFG = JSON.parse(JSON.stringify(PG || {}));
  try { const L = await kv.get('cfg:learn'); if (L && L.use && isFinite(L.kEff) && isFinite(L.ddEff)) { B.CORR.k = L.kEff; B.CORR.dd = L.ddEff; B.CORR.on = true; console.log('Strasi-Lernmodell aktiv') } } catch (e) {}
  let n = 0, sent = 0, fail = 0, rems = 0, pdfs = 0;
  /* PDF zur Fahrt bauen (höchstens einmal je Fahrt und Lauf); geht es nicht, geht die Mail ohne Anhang raus */
  const pdfFor = async (t, r, cur, ch, au, ul, memo) => { if (process.env.PDF_AUS) return null; if (memo.a !== undefined) return memo.a; let a = null; try { a = await FP.attach(H, t, r || { path: [], ok: false, lv: 2 }, { lang: ul, unit: au, cur, ch, tr: TR, tz: B.zoneOf ? B.zoneOf(t) : null, kv, site: SITE, vorschau: !!t.bsp }) } catch (e) {} memo.a = a; if (a) pdfs++; return a };
  const withPdf = (text, a, l) => a ? text + '\n\n' + (PDFTXT[l] || PDFTXT.de) : text, attOf = a => a ? [{ filename: a.filename, content: a.content }] : undefined;
  /* Höheneinheit je Konto aus den gespeicherten Einstellungen (m oder ft) */
  /* Einheit und Sprache des Nutzers aus seinen gespeicherten Einstellungen (Sprache sonst vom Konto, sonst Deutsch) */
  const UNIT = {}, LANG = {}, unitOf = async e => { e = String(e || '').toLowerCase(); if (!(e in UNIT)) { let P = null, U0 = null; try { P = await kv.get('pref:' + e) } catch (x) {} try { U0 = await kv.get('u:' + e) } catch (x) {} UNIT[e] = altUnitOf(P); LANG[e] = langOfUser(U0, P) } return UNIT[e] }, langFor = e => LANG[String(e || '').toLowerCase()] || 'de';
  for (const [k, t] of todo) { n++;
    try {
      /* Schangnau = Räbloch (David 16.12.2026): alter Startplatz der Vorlage → Räbloch */
      if (t.site && t.site.id === 'schangnau') { Object.assign(t.site, { id: 'raebloch', n: 'Räbloch', lat: 46.82093, lon: 7.84607 }); if (/Schangnau/.test(t.title || '')) t.title = t.title.replace(/Schangnau/g, 'Räbloch') }
      const d = dayOff(t.t0, now, B.zoneOf ? B.zoneOf(t) : null);
      if (d > 7) { t.note = 'Start liegt noch ausserhalb der Prognose (über 7 Tage)'; t.last = now; await kv.put(k, t, ttl(t)); console.log('Fahrt ' + n + ': noch ausserhalb der Prognose'); continue }
      const day = { when: 'day', dayOff: d, days: d + 1 }, isW = t.kind === 'weit';
      for (const key of Object.keys(PA)) delete PA[key]; Object.assign(PA, JSON.parse(JSON.stringify(DEF)), JSON.parse(JSON.stringify(t.set.A || {})), isW ? {} : day, isW ? {} : { sites: [t.site.id], psites: [t.site.id] });
      for (const key of Object.keys(PF)) delete PF[key]; Object.assign(PF, JSON.parse(JSON.stringify(DEFF)), JSON.parse(JSON.stringify(t.set.far || {})), isW ? day : {}, isW ? { mode: 'weit' } : {});
      if (t.site.id === 'cust') { if (isW) PF.cust = { n: t.site.n, lat: t.site.lat, lon: t.site.lon }; else PA.cust = PA.pcust = { n: t.site.n, lat: t.site.lat, lon: t.site.lon } } else if (isW) delete PF.cust;
      for (const key of ['th', 'hot', 'std', 'cloud', 'lift']) if (t.set[key]) W.SET[key] = JSON.parse(JSON.stringify(t.set[key]));
      let res, step; const memo = {};
      for (const key of Object.keys(PE)) delete PE[key]; Object.assign(PE, JSON.parse(JSON.stringify(DEFE)), t.kind === 'eco' ? Object.assign(JSON.parse(JSON.stringify(t.set.eco || {})), day, { mode: 'days', lat: t.site.lat, lon: t.site.lon, name: t.site.n }) : {});
      if (t.kind === 'region') { const rr = await W.regionTrip(Object.assign({}, t.set.reg || {}, { site: t.site, t0: t.t0, std: t.set.std })); res = [rr]; step = 3600000 }
      else if (t.kind === 'gas') { for (const key of Object.keys(PG)) delete PG[key]; Object.assign(PG, JSON.parse(JSON.stringify(DEFG)), JSON.parse(JSON.stringify(t.set.gas || {})), day, { sites: [t.site.id] }); const st = BWF.FG.gas; st.busy = false; await BWF.runGas(); if (st.err) throw new Error(st.err); res = (st.res || []).filter(r => r.site && r.site.id === t.site.id); step = 6 * 3600000 }
      else if (t.kind === 'eco') { const st = BWE.ST; st.busy = false; await BWE.run(); if (st.err) throw new Error(st.err); res = st.res || []; step = (+PE.step || 60) * 60000 }
      else if (isW) { const st = BWF.weitSt(); st.busy = false; await BWF.runWeit(); if (st.err) throw new Error(st.err); res = st.res || []; step = (+PF.step || 60) * 60000 }
      else { A.A.busy = false; await A.run(); if (A.A.err) throw new Error(A.A.err); res = (A.A.res || []).filter(r => r.site && r.site.id === t.site.id); step = (+PA.step || 60) * 60000 }
      let r = res.filter(x => Math.abs(x.t0 - t.t0) <= step / 2).sort((x, y) => Math.abs(x.t0 - t.t0) - Math.abs(y.t0 - t.t0))[0];
      const cur = r ? sumOf(r) : { ok: false, lv: 2, end: null, dist: 0, dur: 0, maxAlt: 0, warns: ['zu dieser Startzeit ist kein Start mehr möglich'] };
      const base = t.base || t.sum, au = await unitOf(t.email), ul = langFor(t.email), ch = t.bsp ? [] : diff(base, cur, B, t.kind, au, ul, TR);
      t.sum = cur; t.last = now; t.runs = (t.runs || 0) + 1; t.note = ''; let np = '';
      if (r && !r.ok && r.why) cur.warns = [String(r.why).slice(0, 160)];
      if (r && r.ok && r.path && r.path.length > 1) { try { np = P.enc(r).slice(0, 20000); t.path = np; t.t1 = r.path[r.path.length - 1].t } catch (e) {} }
      /* jede Neuberechnung als Fassung ablegen (erste + letzte fünf) – daraus entsteht in der App der Vergleich alt/neu auf der Karte */
      { const vs = (t.vers && t.vers.length ? t.vers : [{ at: t.created, sum: base, path: '', by: 'save' }]).concat([{ at: now, sum: cur, path: np.slice(0, 8000), by: 'auto' }]); t.vers = vs.length > 6 ? [vs[0]].concat(vs.slice(-5)) : vs }
      /* eine Meldung, die beim letzten Lauf nicht verschickt werden konnte, wird jetzt nachgeholt */
      if (!ch.length && t.pend && t.pend.length) ch.push(...t.pend);
      if (ch.length) { t.base = cur; t.hist = (t.hist || []).concat([{ at: now, ch }]).slice(-20);
        let U = null; try { U = await kv.get('u:' + String(t.email || '').toLowerCase()) } catch (e) {}
        const off = !!(U && U.mails === false);
        const CM = changeMail(t, ch, cur, au, SITE, ul, TR), pa = off ? null : await pdfFor(t, r, cur, ch, au, ul, memo), ok = off ? false : await mail(t.email, CM.subj, withPdf(CM.text, pa, ul), undefined, undefined, attOf(pa));
        t.pend = ok || off ? null : ch.slice(0, 6);
        if (ok) sent++; console.log('Fahrt ' + n + ': ' + ch.length + ' wesentliche Änderung(en), E-Mail ' + (off ? 'abbestellt' : ok ? 'verschickt' : 'NICHT verschickt')) }
      else console.log('Fahrt ' + n + ': keine wesentliche Änderung');
      /* Erinnerung am Vorabend bzw. am Morgen des Fahrtags (nur Zähler im Protokoll) */
      { const rm = process.env.REMIND === 'aus' || t.bsp ? null : remindOf(t, now, SITE, B.zoneOf ? B.zoneOf(t) : null, au, ul, TR); if (rm) { let U2 = null; try { U2 = await kv.get('u:' + String(t.email || '').toLowerCase()) } catch (e) {}
          const pa2 = U2 && U2.mails === false ? null : await pdfFor(t, r, cur, [], au, ul, memo);
          if (!(U2 && U2.mails === false) && await mail(t.email, rm.subj, withPdf(rm.lines.join('\n'), pa2, ul), undefined, undefined, attOf(pa2))) { t.rem = Object.assign({}, t.rem, { [rm.k]: now }); rems++ } } }
      /* Testversand von Hand (PDF_TEST=1): das PDF jeder beobachteten Fahrt des Betreibers geht als eigene Mail an den Betreiber – unabhängig von Änderung und Erinnerung */
      if (process.env.PDF_TEST && ADM.includes(String(t.email || '').toLowerCase())) { const pt = await pdfFor(t, r, cur, [], au, ul, memo); if (pt) try { await kv.put('test:pdf', { at: now, name: pt.filename, content: pt.content }, 3600) } catch (e) {} if (pt && await mail(t.email, 'Balloon Manager – ' + (PDFTXT[ul] ? { de: 'Fahrtbriefing (Testversand)', en: 'Flight briefing (test)', fr: 'Briefing de vol (test)' }[ul] : 'Fahrtbriefing (Testversand)') + ': ' + t.title, withPdf('«' + t.title + '»', pt, ul), undefined, undefined, attOf(pt))) console.log('Fahrt ' + n + ': Test-PDF verschickt (' + Math.round(pt.bytes / 1024) + ' kB, ' + pt.pages + ' Seiten, Sparstufe ' + pt.lite + ')'); else console.log('Fahrt ' + n + ': Test-PDF NICHT verschickt') }
      if (k) await kv.put(k, t, ttl(t));
    } catch (e) { fail++; console.log('Fahrt ' + n + ': Rechnung fehlgeschlagen (' + String(e && e.message || e).replace(/[\w.+-]+@[\w.-]+/g, '…').slice(0, 160) + ')') }
  }
  console.log('Fertig: ' + n + ' gerechnet, ' + sent + ' E-Mails, ' + rems + ' Erinnerungen, ' + pdfs + ' PDF, ' + fail + ' Fehler, ' + H.calls.length + ' Wetterabrufe.');
  process.exit(fail && fail === n ? 1 : 0);
})().catch(e => { console.log('Abbruch: ' + String(e && e.message || e).slice(0, 200)); process.exit(1) });
