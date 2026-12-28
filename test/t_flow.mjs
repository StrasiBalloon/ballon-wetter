/* Geführter Ablauf (flow.js) im echten Browser, Handy 390 px: Schritte vor/zurück erhalten Eingaben, «Rechnen» führt zum Ergebnis,
   Rangliste ohne Wetterwerte, Auswahl ändert Karte und Luftraum, «Weiter → Wetter» öffnet Wetter mit derselben Fahrt, Reiter-Knopf eingefärbt,
   ohne Ergebnis neutral, kein Zusatzabruf beim Wechsel. Wetter erfunden (test/mock.js), Kartenkacheln gesperrt.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_flow.mjs [--shots] [--dark] [--tabs=alpen,weit]   Bilder: /tmp/umbau-*.png */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z) => ({ sp: z < 1200 ? 9 : z < 3000 ? 28 : 45, dir: z < 1500 ? 300 : 340 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily && o.daily.sunrise) { o.daily.sunrise = o.daily.sunrise.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)); o.daily.sunset = o.daily.sunset.map(s => new Date(Date.parse(s + 'Z') + d).toISOString().slice(0, 16)) } }); return j };
const ARG = process.argv.slice(2), HILFE = ARG.includes('--hilfe'), SHOTS = ARG.includes('--shots') || HILFE, DARK = ARG.includes('--dark'), TABS = ((ARG.find(a => a.startsWith('--tabs=')) || '').slice(7) || 'alpen,weit,eco,gas,region').split(',');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: HILFE ? 3 : 2 });
await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {} });
const CALLS = [];
await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => { const u = r.request().url(); CALLS.push(u); if (/meta\.json/.test(u)) return r.fulfill({ json: { last_run_initialisation_time: Math.floor(Date.now() / 864e5) * 86400 } }); try { return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }) } catch (e) { return r.fulfill({ status: 404, body: '{}' }) } });
await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; CALLS.push(u); if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
/* Zwischenserver «da» (sonst bremst das eigene Open-Meteo-Minutenbudget die grossen Windfelder minutenlang) */
await ctx.route(/\/api\/ping/, r => r.fulfill({ json: { ok: true } }));
await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer|google|gstatic|aviationweather/, r => r.abort());
const p = await ctx.newPage(); p.on('dialog', d => d.dismiss()); const PEND = new Map(); if (ARG.includes('--net')) { p.on('request', q => PEND.set(q, q.url())); p.on('requestfinished', q => PEND.delete(q)); p.on('requestfailed', q => { console.log('   x', q.url().slice(0, 140), q.failure() && q.failure().errorText); PEND.delete(q) }) } const ERR = []; p.on('pageerror', e => ERR.push(String(e)));
const shot = async nm => { if (SHOTS) await p.screenshot({ path: '/tmp/umbau-' + nm + (DARK ? '-dunkel' : '-hell') + '.png' }) };
const ev = (f, a) => p.evaluate(f, a);
/* --hilfe: Bilder für die Anleitung (hilfe/*.jpg, 1170 px breit, JPEG ohne Metadaten), Ausschnitt ab dem gegebenen Element */
const hshot = async (nm, sel, h) => { if (!HILFE || DARK) return; const top = await ev(([sel]) => { const e = document.querySelector(sel); if (!e) return null; window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - 58)); return e.getBoundingClientRect().top }, [sel]); if (top == null) return; await p.waitForTimeout(400);
  const t = await ev(([sel]) => document.querySelector(sel).getBoundingClientRect().top, [sel]); await p.screenshot({ path: R + 'hilfe/' + nm + '.jpg', type: 'jpeg', quality: 80, clip: { x: 0, y: Math.max(0, t - 4), width: 390, height: h || 300 } }) };
await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(8000);
await ev(() => { const b = document.querySelector('#ein-ask [data-einx="later"]'); if (b) b.click() });
/* Startplätze (öffentliche Orte) per Import wie t_dark – ohne Startplätze hat die Region keine Daten */
await p.goto(H + '/profil.html#startplaetze'); await p.waitForTimeout(1200);
await p.setInputFiles('#ps-imp', { name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('name;lat;lon;elev_m;gruppe;favorit;berg\nTestwiese;46.9585;7.4650;560;;0;0\nTestberg;46.7000;7.9000;1900;;0;1\n') }); await p.waitForTimeout(1200);
await p.goto(H + '/#region'); await p.waitForTimeout(6000);
const tab = async t => { await ev(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); if (b) { b.hidden = false; b.click() } }, t); await p.waitForTimeout(900) };
/* ohne Ergebnis: Wetter-Knopf neutral */
ok(await ev(() => !/wxl\d/.test(document.querySelector('#tabs button[data-tab="wetter"]').className)), 'ohne gewählte Fahrt: Reiter Wetter neutral');
await tab('wetter'); ok(await ev(() => /Noch keine Fahrt gewählt/.test(document.querySelector('#wx-head').textContent) && document.querySelector('#t-wetter').dataset.wxr === 'karte'), 'Wetter ohne Fahrt: Hinweis, Register Karte'); await shot('wetter-leer');
const RUN = { alpen: '#a-run', weit: '#w-run', eco: '#e-run', gas: '#g-run' }, DET = { alpen: '#a-detail', weit: '#w-detail', eco: '#e-detail2', gas: '#g-detail' };
const ROW = { alpen: 'data-i', weit: 'data-wi', eco: 'data-ei', gas: 'data-gi', region: 'data-d' };
for (const t of TABS) {
  await tab(t); const S = '#t-' + t;
  if (t !== 'region') {
    ok(await ev(S => document.querySelector(S).dataset.stage === 'in', S), t + ': ohne Ergebnis Stufe Eingaben');
    /* Schritt 1, Eingabe ändern, vor und zurück: bleibt erhalten */
    await ev(S => { const b = document.querySelector(S + ' [data-wz] .wzst[data-wzgo="0"]'); if (b) b.click() }, S); await p.waitForTimeout(200); await shot(t + '-schritt1');
    const sel = await ev(S => { const s = document.querySelector(S + ' [data-wzi="0"] select[data-ls="n"],' + S + ' [data-wzi="0"] select[data-ls="crew"]'); if (!s) return null; const o = [...s.options].map(x => x.value), v = o[Math.min(1, o.length - 1)]; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return { k: s.dataset.ls, v } }, S);
    await p.waitForTimeout(300);
    for (const i of [1, 2, 3, 2, 0]) { await ev(([S, i]) => { const b = document.querySelector(S + ' [data-wz] [data-wzi]:not([hidden]) .wznav [data-wzgo="' + i + '"]') || document.querySelector(S + ' [data-wz] .wzst[data-wzgo="' + i + '"]'); if (b) b.click() }, [S, i]); await p.waitForTimeout(150) }
    if (sel) ok(await ev(([S, k, v]) => { const s = document.querySelector(S + ' select[data-ls="' + k + '"]'); return !!s && s.value === v && !s.closest('[data-wzi]').hidden }, [S, sel.k, sel.v]), t + ': Eingabe bleibt beim Vor- und Zurückspringen erhalten (' + sel.k + '=' + sel.v + ')');
    ok(await ev(S => [...document.querySelectorAll(S + ' [data-wz] .wzst[data-flgo]')].every(b => b.disabled), S), t + ': «Ergebnis»/«Wetter» vor dem Rechnen gesperrt');
    await ev(S => { const b = document.querySelector(S + ' [data-wz] .wzst[data-wzgo="3"]'); if (b) b.click() }, S); await p.waitForTimeout(200);
    /* Rechenmenge klein halten: ein Tag (morgen), wenige Startplätze */
    await ev(t => { const S = BW.SET, d = o => Object.assign(o, { when: 'day', dayOff: 1, days: 2 }); if (t === 'alpen') { d(S.A); S.A.sites = ['hasle', 'thun']; S.A.step = 60 } if (t === 'weit') { d(S.far); S.far.mode = 'weit'; BW.pkApply('far', 46.9585, 7.4650, 'Testwiese') } if (t === 'eco') { d(S.eco); S.eco.step = 60 } if (t === 'gas') d(S.gas) }, t);
    await ev(R => { const b = document.querySelector(R); if (b) b.click() }, RUN[t]);
    for (let i = 0; i < 600 && !(await ev(S => document.querySelector(S).dataset.stage === 'res', S)); i++) { await p.waitForTimeout(500); if (i % 40 === 39) console.log('   …', t, CALLS.length, [...PEND.values()].map(u => u.slice(0, 100)).join(' | '), await ev(() => { const x = document.querySelector('section:not([hidden]) .bflight,section:not([hidden]) .box.l2'); return (window.BW.A && window.BW.A.msg) || (x && x.textContent.slice(0, 120)) || '' })) }
  } else { for (let i = 0; i < 120 && !(await ev(() => document.querySelector('#t-region').dataset.stage === 'res')); i++) await p.waitForTimeout(500) }
  if (!(await ev(S => document.querySelector(S).dataset.stage === 'res', S))) { ok(false, t + ': nach dem Rechnen Stufe Ergebnis – ' + (await ev(S => (document.querySelector(S + ' .box.l2') || {}).textContent || '', S))); await shot(t + '-fehler'); continue }
  ok(true, t + ': nach dem Rechnen Stufe Ergebnis');
  await p.waitForTimeout(2500);
  const info = await ev(([S, rowA]) => { const s = document.querySelector(S), vis = e => !!(e && e.getClientRects().length && getComputedStyle(e).display !== 'none');
    const list = s.querySelector('.fl-list'), rows = [...s.querySelectorAll('[' + rowA + ']')].filter(vis);
    return { bar: vis(s.querySelector('[data-flbar] .wzsteps')), nav: vis(s.querySelector('[data-flnav] [data-flgo="wx"]')), wizard: vis(s.querySelector('[data-wz]')), list: list ? list.innerText : '', rows: rows.length, map: vis(s.querySelector('.flmap')) } }, [S, ROW[t]]);
  ok(info.bar && info.nav && !info.wizard && info.map && info.rows > 0, t + ': Ergebnis mit Fortschrittsleiste, Karte, Liste (' + info.rows + ' Einträge), «Weiter → Wetter», Assistent verborgen');
  ok(!/km\/h|°C|hPa|Böen|Wolken \d|Thermik/.test(info.list), t + ': Rangliste ohne Wetterwerte [' + ((info.list.match(/.{40}(Böen|Wolken \d|Thermik).{20}/) || [''])[0]) + ']' + (/km\/h|°C|hPa/.test(info.list) ? ' – ' + (info.list.match(/.{30}(km\/h|°C|hPa).{10}/) || [''])[0] : ''));
  await shot(t + '-ergebnis');
  /* zweiten Eintrag wählen: Karte/Luftraum folgen */
  const before = await ev(t => { const m = ({ alpen: BW.mapA, weit: BW.mapW, eco: BW.mapE, gas: BW.mapG, region: BW.mapR })[t]; return (m && m.ov ? JSON.stringify((m.ov.lines || []).map(l => (l.pts || []).length + ':' + JSON.stringify((l.pts || []).slice(-1)))) + JSON.stringify((m.ov.marks || []).map(k => k.label)) : '') + (t === 'region' ? (document.querySelector('#r-traj h2') || {}).textContent : '') }, t);
  const picked = await ev(([S, rowA]) => { const rows = [...document.querySelectorAll(S + ' tr[' + rowA + '],' + S + ' button.win[' + rowA + ']')].filter(e => e.getClientRects().length && !e.classList.contains('sel')); if (!rows.length) return false; (rows.find(e => e.dataset.d && e.dataset.d !== String(BW.Q.day)) || rows[0]).click(); return true }, [S, ROW[t]]);/* Region: anderer Tag (ein vergangenes Fenster von heute ist nicht wählbar) */
  await p.waitForTimeout(3000);
  const after = await ev(t => { const m = ({ alpen: BW.mapA, weit: BW.mapW, eco: BW.mapE, gas: BW.mapG, region: BW.mapR })[t]; return (m && m.ov ? JSON.stringify((m.ov.lines || []).map(l => (l.pts || []).length + ':' + JSON.stringify((l.pts || []).slice(-1)))) + JSON.stringify((m.ov.marks || []).map(k => k.label)) : '') + (t === 'region' ? (document.querySelector('#r-traj h2') || {}).textContent : '') }, t);
  if (picked) ok(before !== after && await ev(S => document.querySelector(S).dataset.stage === 'res', S), t + ': Auswahl in der Rangliste ändert die Karte' + (t === 'region' ? ' (Region: Fenster und Trajektorien)' : ''));
  if (t !== 'region') ok(await ev(d => { const e = document.querySelector(d); return !!e && /Luftr(ä|a)ume|Luftraum/.test(e.textContent) && /Sicherheit|Daten fehlen/.test(e.textContent) && !/Steuerplan|Wetter unterwegs/.test(e.textContent) }, DET[t]), t + ': gewählte Fahrt mit Sicherheit und Luftraum, ohne Wetterteile');
  await shot(t + '-auswahl');
  /* D-10: Ranglisten-Zeilen und die Karte «Bestes Fenster» sind per Tastatur wählbar (tabindex, Rolle, Enter/Leertaste) */
  if (t !== 'region') {
    const kb = await ev(([S, rowA]) => { const rows = [...document.querySelectorAll(S + ' tr.clk[' + rowA + ']')].filter(e => e.getClientRects().length), heroes = [...document.querySelectorAll(S + ' .hero.clk')].filter(e => e.getClientRects().length);
      const all = rows.concat(heroes), good = all.every(e => e.getAttribute('tabindex') === '0' && e.getAttribute('role') === 'button'), cand = rows.find(e => !e.classList.contains('sel'));
      if (cand) cand.setAttribute('data-kbt', '1'); return { n: all.length, good, rows: rows.length, heroes: heroes.length, has: !!cand } }, [S, ROW[t]]);
    ok(kb.rows > 0 && kb.heroes > 0 && kb.good, t + ': alle ' + kb.n + ' Ranglisten-Zeilen und «Beste Fahrt»-Karten mit tabindex=0 und role=button');
    if (kb.has) { const sig = () => ev(t => { const m = ({ alpen: BW.mapA, weit: BW.mapW, eco: BW.mapE, gas: BW.mapG })[t]; return m && m.ov ? JSON.stringify((m.ov.lines || []).map(l => (l.pts || []).length + ':' + JSON.stringify((l.pts || []).slice(-1)))) + JSON.stringify((m.ov.marks || []).map(k => k.label)) : '' }, t);
      const s0 = await sig(); await p.focus('[data-kbt]'); const fz = await ev(() => { const e = document.activeElement; return e && e.hasAttribute('data-kbt') ? getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth : '' });
      await p.keyboard.press('Enter'); await p.waitForTimeout(2500); const s1 = await sig();
      ok(s0 !== s1 && await ev(S => document.querySelector(S).dataset.stage === 'res', S), t + ': Enter auf der fokussierten Zeile wählt die Fahrt (Karte wechselt)');
      ok(/solid\s+2px/.test(fz), t + ': fokussierte Zeile hat sichtbaren Fokusrahmen (' + fz + ')');
      await ev(() => document.querySelectorAll('[data-kbt]').forEach(e => e.removeAttribute('data-kbt'))) }
    const hero = await ev(S => { const h = [...document.querySelectorAll(S + ' .hero.clk')].find(e => e.getClientRects().length); if (h) h.setAttribute('data-kbh', '1'); return !!h }, S);
    if (hero) { await p.focus('[data-kbh]'); await p.keyboard.press('Space'); await p.waitForTimeout(1500); ok(await ev(S => document.querySelector(S).dataset.stage === 'res', S), t + ': Leertaste auf der «Beste Fahrt»-Karte löst die Auswahl aus, ohne Fehler'); await ev(() => document.querySelectorAll('[data-kbh]').forEach(e => e.removeAttribute('data-kbh'))) }
  }
  await hshot(t, S + ' [data-flbar]', t === 'region' ? 330 : 300);
  /* Weiter → Wetter */
  const lv = await ev(() => window.BWFL.cur() && window.BWFL.cur().lv), n0 = CALLS.length;
  await ev(S => document.querySelector(S + ' [data-flnav] [data-flgo="wx"]').click(), S); await p.waitForTimeout(2500);
  const wx = await ev(() => ({ on: !document.querySelector('#t-wetter').hidden, head: document.querySelector('#wx-head').textContent, cls: document.querySelector('#tabs button[data-tab="wetter"]').className, reg: document.querySelector('#t-wetter').dataset.wxr, src: (window.BWFL.cur() || {}).tab }));
  ok(wx.on && /Wetter für:/.test(wx.head) && wx.src === t, t + ': «Weiter → Wetter» öffnet Wetter mit derselben Fahrt (' + wx.head.slice(0, 60) + ')');
  ok(new RegExp('wxl' + lv).test(wx.cls), t + ': Reiter-Knopf Wetter in der Ampelfarbe (' + lv + ')');
  ok(await ev(t => { const b = document.querySelector('#wx-body'), c = [...b.querySelectorAll('[data-wxsrc="' + t + '"] [data-wxp]')].filter(e => e.textContent.trim()); return c.length > 0 }, t), t + ': Wetterdetails der Fahrt im Reiter Wetter');
  { const nw = CALLS.slice(n0), old = new Set(CALLS.slice(0, n0)), dup = nw.filter(u => old.has(u)), rt = nw.filter(u => /geopotential_height_1000hPa/.test(u));
    ok(!dup.length && !rt.length, t + ': Wechsel zum Wetter ohne Zusatzabruf der Fahrt (' + nw.length + ' neue Abrufe für Wetterkarte/Stationen, keiner doppelt, kein Wetter entlang der Fahrt)' + (dup.length + rt.length ? ' – ' + dup.concat(rt).map(u => u.slice(0, 120)).join(' | ') : '')) }
  await shot(t + '-wetter');
  if (t === 'alpen') await hshot('wetter', '#t-wetter #wx-head', 330);
  for (const r of ['fahrt', 'hoehe', 'karte']) { const has = await ev(r => { const b = document.querySelector('#wx-reg [data-wxr="' + r + '"]'); if (b) b.click(); return !!b }, r); if (has) { await p.waitForTimeout(600); if (t === 'alpen') await shot(t + '-wetter-' + r) } }
  /* C-12: geometrische Höhen im Steuerplan/Profil heissen «ft MSL», nicht «FL» (echte Flugflächen nur bei Luftraumgrenzen) */
  { const fl = await ev(() => { const x = document.body.innerText; return { fl: (x.match(/\(FL \d{3}\)/g) || []).length, sp: /Wind dort|Wind there/.test(x), msl: (x.match(/≈ \d+ ft MSL/g) || []).length } });
    ok(fl.fl === 0 && (!fl.sp || fl.msl > 0), t + ': Steuerplan nennt geometrische Höhen «≈ … ft MSL», nie «(FL …)» (Flugflächen-Klammern: ' + fl.fl + ', ft-MSL-Angaben: ' + fl.msl + ', Steuerplan sichtbar: ' + fl.sp + ')') }
  /* zurück zur Rangliste */
  await ev(() => document.querySelector('[data-flback]').click()); await p.waitForTimeout(800);
  ok(await ev(S => !document.querySelector(S).hidden && document.querySelector(S).dataset.stage === 'res', S), t + ': «← zurück zur Rangliste» führt zum Ergebnis');
}
/* Rückmeldung: Menü, Häkchen «aktuelle Fahrt», Senden; Admin (David) sieht sie als Text, ein anderer Nutzer nicht */
if (!ARG.includes('--nofb')) {
  await tab('region'); await ev(() => document.querySelector('#acct-ic').click()); await p.waitForTimeout(300);
  ok(await ev(() => !!document.querySelector('#acct-menu [data-fb]')), 'Konto-Menü: Eintrag «Rückmeldung»');
  if (HILFE) await p.locator('#acct-menu').screenshot({ path: R + 'hilfe/menu.jpg', type: 'jpeg', quality: 80 });
  await ev(() => document.querySelector('#acct-menu [data-fb]').click()); await p.waitForTimeout(400);
  const XSS = '<img src=x onerror="window.__xss=1">Rangliste ist super – Test ' + Date.now();
  await p.fill('#fb-txt', XSS); await ev(() => { const c = document.querySelector('#fb-trip'); if (c && !c.closest('[hidden]')) c.checked = true });
  await shot('rueckmeldung');
  await ev(() => document.querySelector('#fb-send').click()); await p.waitForTimeout(1200);
  ok(/Danke/.test(await ev(() => document.querySelector('#fb-msg').textContent)), 'Rückmeldung gesendet');
  const p3 = await (await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', colorScheme: DARK ? 'dark' : 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  await p3.goto(H + '/__login?u=fremd&to=admin.html'); await p3.waitForTimeout(1500);
  ok(!(await p3.content()).includes('Rangliste ist super'), 'anderer Nutzer sieht die Rückmeldung nicht');
  await p3.goto(H + '/__login?u=david&to=admin.html'); await p3.waitForTimeout(2500);
  const ad = await p3.evaluate(() => ({ txt: (document.querySelector('#fb') || {}).textContent || '', xss: window.__xss, img: !!document.querySelector('#fb img') }));
  ok(/Rangliste ist super/.test(ad.txt) && /onerror/.test(ad.txt) && !ad.xss && !ad.img, 'Admin sieht die Rückmeldung als Text (kein HTML ausgeführt)');
  ok(/alpen|weit|eco|gas|region/.test(ad.txt), 'Admin sieht Reiter/Schritt und die mitgesendete Fahrt');
  if (SHOTS) { await p3.evaluate(() => { const c = document.querySelector('#fbcard'); if (c) c.scrollIntoView() }); await p3.waitForTimeout(300); await p3.screenshot({ path: '/tmp/umbau-admin-rueckmeldungen' + (DARK ? '-dunkel' : '-hell') + '.png' }) }
}
ok(!ERR.length, 'keine Skriptfehler' + (ERR.length ? ': ' + ERR.slice(0, 3).join(' | ') : ''));
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Ablauf-Tests fehlgeschlagen' : 'alle ' + n + ' Ablauf-Tests bestanden'); process.exit(bad ? 1 : 0);
