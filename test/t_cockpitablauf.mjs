/* Cockpit-Ablauf ohne Browser (Auftrag David 16.12.2026): Abheben/Landen erkennen mit erfundenen GPS-Spuren, Hinweis nach Hintergrund,
   Crew-Links (WhatsApp/SMS/Mail korrekt kodiert), Stufen in «Meine Fahrten», Erinnerung am Vorabend/Fahrtag, Server-Aktionen «absagen» und «gefahren»,
   und dass die Planung kein Cockpit mehr enthält. Alles mit Attrappen (Server test/track_srv.mjs mit KV im Speicher).
   Aufruf: node test/t_cockpitablauf.mjs */
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
globalThis.window = globalThis; eval(fs.readFileSync(R + 'core.js', 'utf8')); eval(fs.readFileSync(R + 'cockpit.js', 'utf8')); eval(fs.readFileSync(R + 'crew.js', 'utf8')); eval(fs.readFileSync(R + 'meine.js', 'utf8'));
const C = globalThis.BWC, CR = globalThis.BWCREW, MF = globalThis.BWMF; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 };
/* Spur: Abschnitte [Sekunden, m/s Ost, m/s Nord, m/s Steigen], 1 Punkt je s, GPS-Rauschen ±noise m horizontal und ±znoise m in der Höhe */
function trackOf(parts, o) { o = Object.assign({ lat: 46.996, lon: 7.66, alt: 580, t0: Date.UTC(2026, 11, 17, 7), noise: 3, znoise: 6, acc: 6 }, o); const fx = []; let la = o.lat, lo = o.lon, z = o.alt, t = o.t0;
  for (const [sec, u, v, w] of parts) for (let i = 0; i < sec; i++) { la += v / 111320; lo += u / (111320 * Math.cos(la * Math.PI / 180)); z += w; t += 1000;
    fx.push({ lat: la + rnd() * 2 * o.noise / 111320, lon: lo + rnd() * 2 * o.noise / 76000, alt: o.noAlt ? null : z + rnd() * 2 * o.znoise, t, acc: o.acc }) } return fx }
/* wie im Cockpit: Bodenhöhe laufend nachführen, beim ersten Abheben anhalten */
function run(fx, kind) { const c = C.airCfg(kind); let base = null; for (let i = 0; i < fx.length; i++) { const w = fx.slice(Math.max(0, i - 300), i + 1); base = C.groundOf(w, base, c); const L = C.liftoff(w, base, c); if (L) return Object.assign(L, { i, at: fx[i].t, base }) } return { none: true, base } }

/* ---------- Abheben ---------- */
{ const H = C.AIR0.hot, G = C.AIR0.gas; ok(H.dz === 25 && H.vz === 0.5 && H.land.t === 180 && H.land.d === 100 && H.land.dz === 15 && G.dz === 40 && G.land.t === 300 && G.land.d === 150 && G.land.dz === 20, 'Schwellen: Heissluft 25 m/0.5 m/s, Landung 3 min/100 m/15 m; Gas 40 m/0.4 m/s, 5 min/150 m/20 m (wie Tracking)');
  const c = C.airCfg('hot', { dz: '30', land: { t: 240 } }); ok(c.dz === 30 && c.vz === 0.5 && c.land.t === 240 && c.land.d === 100 && C.airCfg('hot', { dz: '', vz: -1 }).dz === 25 && C.airCfg('hot', { vz: -1 }).vz === 0.5, 'Schwellen änderbar, leere oder unsinnige Werte → Standard') }
{ const r = run(trackOf([[600, 0, 0, 0]]), 'hot'); ok(r.none && Math.abs(r.base - 580) < 6, 'Heissluft: 10 min Stillstand mit GPS-Rauschen (±6 m Höhe) → keine Aufzeichnung, Boden ' + Math.round(r.base) + ' m') }
{ const r = run(trackOf([[600, 0, 0, 0]], { znoise: 12 }), 'hot'); ok(r.none, 'Heissluft: Stillstand mit starkem Höhenrauschen (±12 m) → keine Aufzeichnung') }
{ const r = run(trackOf([[300, 1.4, 0, 0]]), 'hot'); ok(r.none, 'Heissluft: Gehen mit dem Korb (5 km/h, gleiche Höhe) → keine Aufzeichnung') }
{ const r = run(trackOf([[300, 8, 0, 0]]), 'hot'); ok(r.none, 'Heissluft: Auto auf flacher Strasse (29 km/h) → keine Aufzeichnung') }
{ const fx = trackOf([[120, 0, 0, 0], [90, 1, 0.5, 2]]), r = run(fx, 'hot'), tUp = fx[119].t; ok(!r.none && r.why === 'steigen' && (r.at - tUp) / 1000 < 25 && r.t0 >= tUp - 15000 && r.t0 <= tUp + 6000, 'Heissluft: Abheben mit 2 m/s erkannt nach ' + Math.round((r.at - tUp) / 1000) + ' s («' + r.why + '»), Aufzeichnung ab ' + Math.round((r.t0 - tUp) / 1000) + ' s um den Start') }
{ const fx = trackOf([[120, 0, 0, 0], [240, 0.3, 0.2, 0.25]]), r = run(fx, 'hot'); ok(!r.none && (r.at - fx[119].t) / 1000 < 150, 'Heissluft: sehr langsamer Start (0.25 m/s) wird erkannt («' + r.why + '», nach ' + Math.round((r.at - fx[119].t) / 1000) + ' s)') }
{ const fx = trackOf([[120, 0, 0, 0], [120, 3, 1, 0.4]]), r = run(fx, 'hot'); ok(!r.none && r.why === 'fahrt', 'Heissluft: flaches Abheben mit Wind (11 km/h, 0.4 m/s) über die Fahrt erkannt') }
{ const fx = trackOf([[120, 0, 0, 0], [90, 2, 1, 2]], { noAlt: true }), r = run(fx, 'hot'), w = run(trackOf([[300, 1, 0, 0]], { noAlt: true }), 'hot'); ok(!r.none && r.why === 'fahrt' && w.none, 'ohne GPS-Höhe: Abheben nur über die Fahrt (≥ 5 km/h über 60 s); Gehen mit 3.6 km/h nicht') }
{ const fx = trackOf([[120, 0, 0, 0], [90, 1, 0.5, 2]], { acc: 120 }), r = run(fx, 'hot'); ok(r.none, 'ungenaue Punkte (± 120 m) zählen nicht') }
{ const fx = trackOf([[120, 0, 0, 0], [60, 1, 0.5, 0.5]]), r = run(fx, 'gas'); ok(r.none, 'Gas: 30 m in 60 s langsam gestiegen → noch nicht (Gas braucht 40 m)') }
{ const fx = trackOf([[120, 0, 0, 0], [120, 1, 0.5, 1]]), r = run(fx, 'gas'); ok(!r.none, 'Gas: Abheben mit 1 m/s erkannt («' + r.why + '»)') }

/* ---------- Landung ---------- */
{ const c = C.airCfg('hot'), still = trackOf([[200, 0, 0, 0]]), short = trackOf([[150, 0, 0, 0]]), drift = trackOf([[200, 0.25, 0, 0]]), slow = trackOf([[200, 0.9, 0, 0]]), fly = trackOf([[200, 4, 0, 0]]);
  ok(C.landed(still, c) && !C.landed(short, c), 'Heissluft: 3 min still → «Fahrt beenden?», 2.5 min noch nicht');
  ok(C.landed(drift, c) && !C.landed(slow, c) && !C.landed(fly, c), 'Ballon wird am Boden ein paar Meter gezogen (0.9 km/h) → gelandet; 3 km/h oder Fahrt → nicht');
  const hover = trackOf([[200, 0, 0, 0]]).map((p, i) => Object.assign({}, p, { alt: 900 + Math.sin(i / 20) * 15 })); ok(!C.landed(hover, c), 'Schweben über einem Punkt mit ±15 m Höhe → keine Landung');
  ok(!C.landed(trackOf([[250, 0, 0, 0]]), C.airCfg('gas')) && C.landed(trackOf([[310, 0, 0, 0]]), C.airCfg('gas')), 'Gas: erst nach 5 min still') }

/* ---------- Hintergrund ---------- */
{ const now = Date.now(); ok(C.gapTxt(now - 10000, now, now - 5000) === '', 'kurz im Hintergrund (10 s): kein Hinweis');
  const t = C.gapTxt(now - 7 * 60000, now, now - 7 * 60000); ok(/7 min im Hintergrund/.test(t) && /letzter GPS-Punkt vor 7 min/.test(t) && /Lücke/.test(t), 'Hintergrund 7 min: Hinweis mit Dauer und letztem GPS-Punkt');
  ok(typeof C.onGap === 'undefined' && /BWC\.onGap/.test(fs.readFileSync(R + 'cockpit.js', 'utf8')), 'Phase 2 vorbereitet: Haken BWC.onGap für den Server-Push bei abgebrochener Positionsmeldung') }

/* ---------- Crew-Links ---------- */
ok(CR.norm('+41 00 000 00 00') === '41000000000' && CR.norm('0041 00 000 00 00') === '41000000000' && CR.norm('044 000 00 01') === '41440000001' && CR.norm('+49 (0) 000-0000') === '4900000000' && CR.norm('') === '', 'Telefonnummer für wa.me: +41 …, 0041 … und 0… → 41…, nur Ziffern');
{ const m = CR.msg({ name: 'Anna Beispiel', title: 'Weitfahrt ab Hasle', site: 'Hasle', hm: '07:30', link: 'https://example.org/track.html#v=ab_c', live: true });
  ok(m === 'Hallo Anna! Wir starten jetzt: «Weitfahrt ab Hasle» – Start 07:30 ab Hasle. Live verfolgen: https://example.org/track.html#v=ab_c', 'Nachricht: Anrede mit Vorname, Fahrt, Start, Startplatz, Live-Link');
  const w = CR.wa('+41 00 000 00 00', m), g = CR.wa('', m);
  ok(w === 'https://wa.me/41000000000?text=' + encodeURIComponent(m) && decodeURIComponent(w.split('?text=')[1]) === m && !/[\s«»#&]/.test(w.split('?text=')[1]), 'WhatsApp: wa.me/41000000000?text=… vollständig kodiert (Leerzeichen, «», #, & ), zurück gleich');
  ok(g === 'https://wa.me/?text=' + encodeURIComponent(m), 'WhatsApp ohne Nummer (Gruppe): wa.me/?text=…');
  ok(CR.sms('+41 00 000 00 00', 'a b&c') === 'sms:+41000000000?&body=a%20b%26c' && CR.mail('anna@example.org', 'Fahrt heute', 'x y') === 'mailto:anna@example.org?subject=Fahrt%20heute&body=x%20y', 'SMS (sms:+41…?&body=) und Mail (mailto:…?subject=&body=)');
  ok(CR.msg({}) === 'Hallo! Wir starten jetzt: Ballonfahrt.' && /Geplante Fahrt: https/.test(CR.msg({ link: 'https://example.org/#crew=x', live: false })), 'ohne Angaben kurze Nachricht; Plan-Link als «Geplante Fahrt»');
  const L = CR.clean([{ n: ' Anna ', tel: '+41 00 000 00 00', mail: 'kein-mail' }, { n: '', tel: '1' }, null].concat(Array.from({ length: 30 }, (_, i) => ({ n: 'P' + i, tel: '0' }))));
  ok(L.length === CR.MAX && L[0].n === 'Anna' && L[0].mail === '' && L.every(x => x.n), 'Crew-Liste: ohne Namen weg, falsche E-Mail leer, höchstens ' + CR.MAX) }
{ const src = fs.readFileSync(R + 'crew.js', 'utf8') + fs.readFileSync(R + 'cockpit.js', 'utf8'); ok(!/console\.(log|info|warn)\([^)]*(crew|tel|mail)/i.test(src) && !/BWU\.add\([^)]*(crew|tel)/i.test(src) && !/crew/.test(fs.readFileSync(R + 'tools/watch.js', 'utf8')), 'Crew-Daten werden nirgends protokolliert (kein console/Nutzerprotokoll, nicht in der Überwachung)');
  ok(!/crew/.test(src.slice(src.indexOf('function save(){'), src.indexOf('function save(){') + 400)), 'Cockpit speichert keine Crew im Gerätezustand') }

/* ---------- Stufen in «Meine Fahrten» ---------- */
{ const now = Date.UTC(2026, 11, 17, 6), site = { n: 'Hasle', lat: 46.996, lon: 7.66 }, T = (id, o) => Object.assign({ id, title: id, kind: 'weit', site, t0: now + 3 * 36e5, t1: now + 6 * 36e5, sum: { ok: true, lv: 0 } }, o);
  const trips = [T('heute'), T('beob', { t0: now + 2 * 864e5 }), T('abg', { cancel: true }), T('arch', { arch: true, t0: now - 5 * 864e5 }), T('vorbei', { t0: now - 2 * 864e5 }), T('gef', { flown: { t0: now - 36e5, t1: now, dist: 12 } }), T('lauf'), T('spur')];
  const G = MF.groups(trips, [{ id: 't1', trip: 'spur', t0: now - 2 * 36e5, t1: now - 36e5, dist: 10, pts: [] }, { id: 't2', trip: null, t0: now - 36e5, t1: now - 30 * 60000, dist: 4, pts: [], title: 'Spontanfahrt' }, { id: 't3', trip: null, t0: now - 3 * 864e5, t1: now - 3 * 864e5 + 36e5, dist: 8, pts: [] }], { rec: true, trip: 'lauf', t0: now - 600000 }, now);
  const ids = k => G[k].map(x => x.id || (x.tr && x.tr.id) || (x.run ? 'run' : '?')).join(',');
  ok(ids('heute') === 'heute' && ids('lauf') === 'lauf' && ids('beob') === 'beob' && ids('arch') === 'arch,abg,vorbei' || ids('arch').split(',').sort().join() === 'abg,arch,vorbei', 'Stufen: heute, läuft, beobachtet, abgesagt/archiv/vorbei (' + ['heute', 'lauf', 'beob', 'arch'].map(k => k + ':' + ids(k)).join(' ') + ')');
  ok(ids('gef').split(',').sort().join() === 'gef,spur,t3' && ids('spontan') === 't2', 'Gefahren: gemeldete und auf dem Gerät aufgezeichnete Fahrten, Spur ohne Plan von früher; heutige Spur ohne Plan → Spontanfahrt (' + ids('gef') + ' / ' + ids('spontan') + ')');
  ok(MF.count(G) === 2, 'Zahl am Reiter: 1 heute + 1 läuft = ' + MF.count(G));
  const G2 = MF.groups([T('heute')], [], { arm: true, trip: null }, now); ok(G2.spontan.length === 1 && G2.spontan[0].run && MF.count(G2) === 2, 'Cockpit ohne Plan bereit → Spontanfahrt unter Heute, zählt mit');
  ok(MF.stageOf(T('x', { t0: Date.UTC(2026, 11, 17, 22, 30) }), now, {}) === 'heute' && MF.stageOf(T('x', { t0: Date.UTC(2026, 11, 17, 23, 30) }), now, {}) === 'beob', 'Fahrtag in der Zeit des Startplatzes: 22:30 UTC = 23:30 in Hasle (heute), 23:30 UTC = 00:30 am nächsten Tag (nicht heute)') }

/* ---------- meteoblue-Momentaufnahme beim Beobachten und Cockpit-Start (wxsnap.js) ---------- */
{ const calls = []; globalThis.BWSNAP = { save: (id, o) => { calls.push([id, o]); return Promise.resolve(true) } };
  const rows = [[{ run: 'x' }]], t = { site: { lat: 46.996, lon: 7.66 }, t0: 1000, t1: 5000 };
  globalThis.BW = { ST: { fields: { a: { m: {} }, b: { mbRows: { lats: [52], lons: [9], rows } }, c: { mbRows: { lats: [46.7, 47, 47.3], lons: [7.2, 7.65, 8.1], rows } } } } };
  const r1 = MF.mbSnap('abc', t); ok(r1 && calls.length === 1 && calls[0][0] === 'abc' && calls[0][1].lats[1] === 47 && calls[0][1].t0 === 1000 && calls[0][1].t1 === 5000 && calls[0][1].rows === rows, 'Momentaufnahme: mbRows der nächsten Fahrtgruppe mit Start/Ende an BWSNAP.save');
  globalThis.BW = { ST: { fields: { a: { m: {} }, b: { mbRows: { lats: [52], lons: [9], rows } } } } };
  const r2 = MF.mbSnap('abc', t); globalThis.BW = { ST: { fields: {} } }; const r3 = MF.mbSnap('abc', t);
  ok(!r2 && !r3 && calls.length === 1, 'ohne mbRows (oder nur weit weg) passiert nichts');
  ok(/BWMF\.mbSnap\(j\.id,trip\)/.test(fs.readFileSync(R + 'fahrten.js', 'utf8')) && /mbSnap\(t\.id,t\);c\.start/.test(fs.readFileSync(R + 'meine.js', 'utf8')), 'eingehängt beim «Fahrt beobachten» (fahrten.js) und beim Cockpit-Start (meine.js)');
  delete globalThis.BWSNAP; delete globalThis.BW }
/* ---------- Erinnerung am Vorabend / Fahrtag ---------- */
{ const { remindOf } = require(R + 'tools/watchsum.js'), t0 = Date.UTC(2026, 11, 18, 7), t = { watch: true, t0, title: 'Weitfahrt ab Hasle', site: { n: 'Hasle' }, sum: { ok: true, lv: 0, dist: 60, maxAlt: 1500 } };
  const eve = remindOf(t, Date.UTC(2026, 11, 17, 17, 23), 'https://example.org'), mor = remindOf(t, Date.UTC(2026, 11, 17, 5, 23), 'https://example.org');
  ok(eve && eve.k === 'eve' && /Morgen 08:00 ab Hasle/.test(eve.subj) && eve.lines.some(l => l === 'https://example.org/#fahrten&mail') && !mor, 'Abendlauf vor dem Fahrtag → Erinnerung «Morgen 08:00 ab Hasle» mit Link; Morgenlauf am Vortag → keine');
  ok(!remindOf(Object.assign({}, t, { rem: { eve: 1 } }), Date.UTC(2026, 11, 17, 17, 23)) && !remindOf(Object.assign({}, t, { cancel: true }), Date.UTC(2026, 11, 17, 17, 23)) && !remindOf(Object.assign({}, t, { watch: false }), Date.UTC(2026, 11, 17, 17, 23)), 'je Fahrt nur einmal; nicht bei abgesagten oder nicht beobachteten Fahrten');
  const te = Object.assign({}, t, { t0: Date.UTC(2026, 11, 18, 15) }); const d = remindOf(te, Date.UTC(2026, 11, 18, 5, 23)); ok(d && d.k === 'day' && /Heute 16:00/.test(d.subj) && !remindOf(Object.assign({}, t, { t0: Date.UTC(2026, 11, 18, 6) }), Date.UTC(2026, 11, 18, 5, 23)), 'Morgenlauf am Fahrtag → Erinnerung für eine Abendfahrt; nicht, wenn der Start keine Stunde mehr entfernt ist');
  const w = fs.readFileSync(R + 'tools/watch.js', 'utf8'), blk = w.slice(w.indexOf('Erinnerung am Vorabend'), w.indexOf('/* Testversand von Hand', w.indexOf('Erinnerung am Vorabend'))), pt = w.slice(w.indexOf('/* Testversand von Hand'), w.indexOf('await kv.put(k, t, ttl(t));', w.indexOf('/* Testversand von Hand')));
  ok(blk.length > 100 && pt.length > 100 && (pt.match(/console\.log\([^;]*/g) || []).every(x => !/email|title|\bsite\b/.test(x)) && !/console\.log/.test(blk) && /rems \+ ' Erinnerungen/.test(w), 'Protokoll der Überwachung: nur die Zahl der Erinnerungen, keine Adressen oder Fahrten') }

/* ---------- Planung: kein Cockpit mehr ---------- */
{ const far = fs.readFileSync(R + 'far.js', 'utf8'), ix = fs.readFileSync(R + 'index.html', 'utf8'), pr = fs.readFileSync(R + 'praxis.js', 'utf8'), fl = fs.readFileSync(R + 'flow.js', 'utf8');
  ok(!/data-cockpit=|data-livestart=/.test(far + pr) && !/id="(w|e|g)-replan"/.test(ix) && !/rpHtml|rpMount|data-rpgo/.test(pr), 'Planung: keine Knöpfe «Cockpit», «▶ Fahrt starten», kein Abschnitt «Neu planen in der Luft»');
  ok(/rpCalc/.test(pr) && /rpCalc/.test(fs.readFileSync(R + 'cockpit.js', 'utf8')) && /Crew\|anpassen\|beobachten/.test(fl) && !/GPX\|Cockpit/.test(fl), 'Rechnung «Neu planen» bleibt (rpCalc) und wird im Cockpit genutzt; Schritt Entscheidung zeigt PDF/GPX/Crew/Teilen/Beobachten, kein Cockpit') }

/* ---------- Server: absagen und gefahren ---------- */
{ const PORT = 9000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT, srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
  const lg = await fetch(H + '/__login?u=thomas', { redirect: 'manual' }), ck = (lg.headers.get('set-cookie') || '').split(';')[0], P = (b) => fetch(H + '/api/trips', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const now = Date.now(), base = { kind: 'weit', title: 'Test', t0: now + 36e5, t1: now + 4 * 36e5, site: { id: 'hasle', n: 'Hasle', lat: 46.996, lon: 7.66 }, set: {}, sum: { ok: true, lv: 0 }, path: '' };
  const a = await P({ action: 'save', trip: base }), b = await P({ action: 'cancel', id: a.id, on: true });
  let L = (await (await fetch(H + '/api/trips', { headers: { cookie: ck } })).json()).trips, t = L.find(x => x.id === a.id);
  ok(b.ok && t.cancel === true && t.watch === false, 'absagen: Fahrt abgesagt, Überwachung aus');
  const f = await P({ action: 'flown', id: a.id, fl: { t0: now, t1: now + 2 * 36e5, dist: 23.4, maxAlt: 1800, n: 900, dev: 4.2, end: { lat: 47.12345678, lon: 7.9 }, pts: [[1, 2]], tel: '+41 00 000 00 00' } });
  L = (await (await fetch(H + '/api/trips', { headers: { cookie: ck } })).json()).trips; t = L.find(x => x.id === a.id);
  ok(f.ok && t.flown && t.flown.dist === 23.4 && t.flown.dev === 4.2 && t.flown.end.lat === 47.1235 && !t.flown.pts && !t.flown.tel && !t.cancel && !t.watch, 'gefahren: nur Kurzwerte (Strecke, Höhe, Landung gerundet, Abstand zum Plan), keine Spur, keine fremden Felder');
  { const pts = Array.from({ length: 2000 }, (_, i) => ({ lat: 46.99612 + i * 1e-4, lon: 7.66 + i * 2e-4, t: now + i * 3000, alt: 600 + (i % 50) })), e = C.encTrk(pts), d = C.decTrk(e);
    ok(d.length === 800 && Math.abs(d[0].lat - 46.99612) < 1e-6 && d[799].t === Math.round(pts[1999].t / 1000) * 1000 && e.length < 24000 && C.decTrk('1,2;x').length === 0, 'Spur kompakt: höchstens 800 Punkte, verlustarm (1e-5°, s, m), ' + e.length + ' Zeichen; kaputte Eingabe → leer');
    const f2 = await P({ action: 'flown', id: a.id, trk: e, fl: { t0: now, t1: now + 36e5, dist: 5 } }), g = await (await fetch(H + '/api/trips?trk=' + a.id, { headers: { cookie: ck } })).json();
    ok(f2.ok && f2.flown.trk === true && g.trk === e && (await P({ action: 'flown', id: a.id, trk: 'x;y', fl: { t0: now, t1: now + 36e5 } })).error, 'gefahren mit Spur: im Konto abgelegt (eigener Eintrag), abrufbar; ungültige Spur abgelehnt') }
  ok((await P({ action: 'flown', id: a.id, fl: { t0: now - 9 * 864e5 } })).error && (await P({ action: 'flown', id: a.id, fl: {} })).error, 'gefahren: unsinnige Zeiten abgelehnt');
  srv.kill() }
console.log(bad ? bad + ' von ' + n + ' Cockpit-Ablauf-Tests fehlgeschlagen' : 'alle ' + n + ' Cockpit-Ablauf-Tests bestanden'); process.exit(bad ? 1 : 0);
