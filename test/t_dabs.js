/* DABS: Leser (tools/dabs.js) und Abgleich mit den Lufträumen in allen Reitern. Die Meldungen sind erfunden, das Zeilenformat entspricht dem Bulletin. */
const { lesen } = require('../tools/dabs.js'), H = require('../tools/headless.js'); let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++ };
const KOPF = `Firings / AIP-Areas / Warnings:
   Firing-Nr      Validity        Lower Limit      Upper Limit      Center Point        Covering Radius                                NOTAM Item E
    AIP-Area        UTC
   NOTAM-Nr
`, A = `     LSR15        0700 - 0900   1500m / 4950ft      FL100        465900N 0080500E    9.0KM / 4.9NM       R-AREA LSR15 ENTLEBUCH ACT.
   W9001/26       1200 - 1400

     LSD5         0600 - 1500   900m / 2950ft    1500m / 4950ft  470500N 0075500E    9.0KM / 4.9NM       D-AREA LSD5 ERISWIL ACT.
   W9002/26

   W9003/26       0700 - 2000       GND          2300m / 7550ft  470457N 0075533E    7KM / 3.8NM         TEMPO R-AREA TESTWIL ESTABLISHED DUE TO TEST, WI AREA: 470308N0075043E
                                                                                                          470448N0075043E 470818N0075805E 470558N0080023E 470308N0075043E.
! W9004/26        0000 - 2359      FL130            FL150        464500N 0080800E    181.5KM / 98.1NM    MIL ON: UPPER LIMIT AIRSPACE.
`, Z = s => Date.parse('2026-12-28T' + s + ':00Z');
(async () => {
  let r = lesen(KOPF + A, '2026-12-28'); const w = a => r.items.filter(i => i.a === a).map(i => i.from.slice(11, 16) + '-' + i.to.slice(11, 16)).join(' ');
  ok(r.voll && r.offen === 0 && w('LSR15') === '07:00-09:00 12:00-14:00' && w('LSD5') === '06:00-15:00', 'Leser: Gebiete mit Namen und mehreren Zeitfenstern (' + w('LSR15') + ')');
  ok(r.items.length === 5 && r.items.find(i => i.id === 'W9003/26').p.length === 5 && !r.items.find(i => i.id === 'W9004/26').a, 'Leser: zeitweiliges Gebiet mit Umriss, landesweite Meldung ohne Gebiet');
  ok(!lesen(KOPF + A + '\n     LSR8         0700 - 1100   SIEHE BEMERKUNG\n   W9009/26\n', '2026-12-28').voll && !lesen('irgendetwas', '2026-12-28').voll, 'Leser: unlesbare Zeile oder fremdes Blatt → Tag gilt als unvollständig');
  ok(lesen(KOPF + '\n                    None\n', '2026-12-28').voll, 'Leser: leeres Bulletin («None») ist vollständig');
  await H.boot({ wait: 3000 }); const B = globalThis.B, MD = globalThis.MapData, zn = n => MD.zonesAll.find(z => z.n.startsWith(n)), cat = { R: 'warn', Q: 'off', TMA: 'off', CTR: 'off' };
  const LA = 46.98, LO = 8.08, z15 = zn('LSR15'), P = z15.pts, c = [P.reduce((a, p) => a + p[1], 0) / P.length, P.reduce((a, p) => a + p[0], 0) / P.length], pt = B.pip(P, c[0], c[1]) ? c : [LA, LO], alt = 2300;
  B.dabsSet([]); const idx0 = B.buildIndex(B.prepZones(MD._ch0, cat, 0, 7000)), hit = (ix, t, z) => B.zoneHit(ix, pt[0], pt[1], z || alt, z || alt, 900, 0, null, t).warn.map(x => x.n);
  ok(hit(idx0, Z('08:00')).some(n => /^LSR15/.test(n)), 'ohne Bulletin: LSR15 bleibt wie bisher in der Prüfung');
  const F = i => [{ f: 2, voll: true, date: '2026-12-28', version: 2, stand: 'x', items: i }]; B.dabsSet(F(r.items));
  ok(hit(idx0, Z('08:00')).some(n => /^LSR15/.test(n)) && hit(idx0, Z('13:00')).some(n => /^LSR15/.test(n)), 'aktiv laut DABS (beide Zeitfenster): LSR15 trifft – auch in der vorher gebauten Zonenliste');
  ok(!hit(idx0, Z('10:30')).some(n => /^LSR15/.test(n)) && !hit(idx0, Z('08:00')).some(n => /^LSR40/.test(n)), 'ausserhalb der Zeit und nicht genannte Gebiete: kein Treffer');
  ok(hit(idx0, Z('08:00') + 2 * 864e5).some(n => /^LSR15/.test(n)), 'späterer Tag ohne Bulletin: Gebiet bleibt in der Prüfung');
  { const z5 = zn('LSD5'), q = z5.pts.reduce((a, p) => [a[0] + p[1] / z5.pts.length, a[1] + p[0] / z5.pts.length], [0, 0]), h = t => B.zoneHit(idx0, q[0], q[1], 1200, 1200, 700, 0, null, t).warn.some(x => /^LSD5/.test(x.n)); ok(h(Z('08:00')) && !h(Z('16:00')) && !h(Z('08:00') + 2 * 864e5), 'Gefahrengebiet LSD5: nur wenn laut DABS aktiv, obwohl die Kategorie ausgeschaltet ist') }
  const i2 = B.buildIndex(structuredClone(B.prepZones(MD._ch0, cat, 0, 7000))); ok(hit(i2, Z('08:00')).some(n => /^LSR15/.test(n)) && !hit(i2, Z('10:30')).some(n => /^LSR15/.test(n)), 'Kopie für die Rechen-Helfer rechnet gleich');
  const t3 = MD.zonesAll.find(z => /TESTWIL/.test(z.n)); ok(t3 && t3.k === 'R' && B.dabsState(t3, Z('08:00')) === true && B.dabsState(t3, Z('21:00')) === false, 'zeitweiliges Gebiet steht in den Lufträumen der Karte (' + (t3 && t3.n) + ')');
  /* Anzeige: Liste der Luftraumtreffer der Fahrt (Alpen, Weit, Eco, Gas) und Region */
  const track = t => ({ path: [0, 10, 20].map(m => ({ lat: pt[0], lon: pt[1], ft: alt / 0.3048, t: t + m * 6e4 })) }); globalThis.BWF; await globalThis.BWF.airAlong; { const al = t => globalThis.BWF.airAlong(track(t), undefined); let n = 0; while (!al(Z('08:00')).length && n++ < 1) { try { await globalThis.BWF.loadAirEU?.() } catch (e) {} } }
  const nt = B.dabsNote(z15, Z('08:00'), Z('08:20')); ok(nt.on && /aktiv laut DABS 08:00–10:00/.test(nt.txt), 'Hinweistext in Ortszeit: ' + nt.txt);
  const no = B.dabsNote(z15, Z('08:00') + 2 * 864e5); ok(no.on === null && /noch offen/.test(no.txt), 'späterer Tag: ' + no.txt);
  B.dabsSet([Object.assign(F(r.items)[0], { voll: false })]); ok(hit(idx0, Z('10:30')).some(n => /^LSR15/.test(n)), 'unvollständig gelesenes Bulletin blendet nichts aus');
  B.dabsSet([{ date: '2026-12-28', version: 3, stand: 'x', items: [] }]); ok(hit(idx0, Z('10:30')).some(n => /^LSR15/.test(n)), 'altes Dateiformat blendet nichts aus');
  const D = B.DABS; B.dabsSet(F([])); const gs = zn('LSRGS2'); ok(B.dabsState(gs, Z('10:00')) === null, 'Segelflugzone LSRGS2 verschwindet ohne Nennung nicht');
  /* Quelltext: jede Stelle, die Lufträume entlang einer Fahrt sucht, fragt den Abgleich */
  const fs = require('fs'), src = f => fs.readFileSync(__dirname + '/../' + f, 'utf8'); ok(/regAirWarn[\s\S]{0,400}dabsOff/.test(src('app.js')) && /function regionAir[\s\S]{0,1200}dabsOff/.test(src('app.js')) && /function airAlong[\s\S]{0,400}dabsOff/.test(src('far.js')) && /dabsOff/.test(src('tools/fahrtpdf.js')) && /zOff\(z,n\.t\)/.test(src('alps.js')), 'Region, Alpen, Weit, Eco, Gas, Beobachten und PDF nutzen denselben Abgleich');
  console.log(bad ? bad + ' fehlgeschlagen' : 'alle bestanden'); process.exit(bad ? 1 : 0) })();
