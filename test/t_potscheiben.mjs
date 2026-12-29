/* Vorausschau in Scheiben (29.12.2026, «Seite reagiert nicht» bei der Gasfahrt über 7 Tage): B.potential blockierte den Bildschirm bis 13 s am Stück (gemessen in Davids Chrome).
   potentialA rechnet dasselbe mit Pausen. Geprüft: bitgleiches Ergebnis, keine Scheibe länger als ~0,25 s, enter/leave umrahmen jede Scheibe, stop() bricht ab;
   die Gas-Suche (far.js) nutzt die Scheiben-Fassung.
   Aufruf: node test/t_potscheiben.mjs */
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url), fs = require('fs'), R = new URL('..', import.meta.url).pathname;
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
require(R + 'core.js'); const B = globalThis.B, mock = require(R + 'test/mock.js');
const lats = [], lons = [], PL = [925, 850, 700, 500]; for (let a = 44; a <= 54; a += 1) lats.push(a); for (let o = 2; o <= 16; o += 1) lons.push(o);
const src = fs.readFileSync(R + 'core.js', 'utf8'), far = fs.readFileSync(R + 'far.js', 'utf8'), fc = fs.readFileSync(R + 'farcore.js', 'utf8');
ok(/function potential\(F,o\)\{const g=potGen\(F,o\);let r=g\.next\(\);while\(!r\.done\)r=g\.next\(\);return r\.value\}/.test(src) && /async function potentialA\(F,o,hooks\)/.test(src), 'ein Rechenweg (potGen) für beide Gangarten');
ok(/POT\[j\.s\.id\]=await FAR\.gasPotA\(/.test(far) && /POT\[pk\]=await FAR\.gasPotA\(/.test(far) && !/POT\[[^\]]+\]=FAR\.gasPot\(/.test(far) && /function gasPotA\(/.test(fc), 'Gas-Suche und Umfahrungs-Taktiken rechnen die Vorausschau in Scheiben');
/* künstliches Windfeld über buildField, falls verfügbar; sonst genügt die Quelltext-Prüfung oben */
let F = null; try { const pts = []; for (const la of lats) for (const lo of lons) pts.push({ lat: la, lon: lo }); const om = mock.make((la, lo, z, t) => ({ sp: 20 + z / 400 + 6 * Math.sin(la + t / 18e6), dir: 250 + 30 * Math.sin(lo / 3 + t / 25e6) }), {}), S = B.parseOM(om(B.urlField(pts, 'icon_d2', B.PL_REG))), rows = []; for (let y = 0; y < lats.length; y++) rows.push(S.slice(y * lons.length, (y + 1) * lons.length)); F = B.buildField(rows, lats, lons, B.PL_REG) } catch (e) { console.log('   (kein künstliches Feld: ' + String(e.stack).slice(0, 300) + ')') }
if (F && F.lats) { const t0 = F.tv0 != null ? F.tv0 : Date.UTC(2026, 11, 29, 6), O = () => ({ t0, t1: t0 + 24 * 36e5, dtH: 1, res: 0.25, levels: [800, 1500, 2500, 3500, 5000], ground: () => 300, term: (a, b) => B.dist(49, 8, a, b) });
  const A = B.potential(F, O()); const sl = []; let inS = 0, t = 0, okHook = true; const Bp = await B.potentialA(F, O(), { enter() { inS++; t = Date.now(); if (inS !== 1) okHook = false }, leave() { inS--; sl.push(Date.now() - t) } });
  const same = A.Q.V.length === Bp.Q.V.length && A.Q.V.every((v, k) => v.length === Bp.Q.V[k].length && v.every((x, i) => Object.is(x, Bp.Q.V[k][i])));
  ok(same, 'Ergebnis bitgleich (' + A.Q.V.length + ' Zeitschritte × ' + A.Q.N + ' Zellen)');
  ok(sl.length >= 2 && Math.max(...sl) < 250 && okHook && inS === 0, 'in ' + sl.length + ' Scheiben, längste ' + Math.max(...sl) + ' ms; enter/leave sauber gepaart');
  let thrown = false, k = 0; try { await B.potentialA(F, O(), { stop() { if (++k > 1) throw new Error('abgebrochen') } }) } catch (e) { thrown = /abgebrochen/.test(e.message) } ok(thrown, 'stop() bricht die Rechnung ab') }
else ok(false, 'künstliches Windfeld liess sich nicht bauen – Test anpassen');
console.log(bad ? bad + ' von ' + n + ' Tests fehlgeschlagen' : 'alle ' + n + ' Vorausschau-Scheiben-Tests bestanden'); process.exit(bad ? 1 : 0);
