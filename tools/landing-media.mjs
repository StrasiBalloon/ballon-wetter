/* Bewegte Bilder für die Einstiegsseite aus der echten App – mit ERFUNDENEN Wetterdaten (test/mock.js) und erfundenen Namen.
   Startet test/track_srv.mjs, öffnet die App in Playwright, nimmt je Szene eine Bildfolge eines Ausschnitts auf und baut daraus WebM, MP4 und ein WebP-Standbild.
   Aufruf: NODE_PATH=$(npm root -g) node tools/landing-media.mjs [szene …]   (braucht ffmpeg und Python mit PIL) */
import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js');
const PORT = 8798, H = 'http://localhost:' + PORT, OUT = R + 'landing/', TMP = '/tmp/bm-media/';
/* erfundenes Wetter: dreht mit der Höhe, ändert sich über den Tag – genug Bewegung für die Trajektorien */
const wx = (la, lo, z, k) => ({ sp: z < 1200 ? 8 + 3 * Math.sin(k / 6) : z < 3000 ? 28 + 6 * Math.sin(k / 9) : 55, dir: ((z < 1200 ? 250 : z < 3000 ? 300 : 330) + 25 * Math.sin((k || 0) / 7) + (lo - 8) * 4 + 360) % 360 });
const M = mock.make(wx, { elev: (x, y) => globalThis.B.elev(x, y, false) || 500 });
function omJson(url) { const j = M(url), now = Date.now(), t0 = Date.UTC(2026, 10, 30), d = Math.floor((now - t0) / 864e5) * 864e5;
  const sh = o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) { o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)); if (o.daily.sunrise) { o.daily.sunrise = o.daily.time.map(x => x + 'T07:52'); o.daily.sunset = o.daily.time.map(x => x + 'T16:43') } } };
  (Array.isArray(j) ? j : [j]).forEach(sh); return j }
/* erfundene Namen statt echter Personen und Orte */
const FAKE = [[/David S\./g, 'Lena K.'], [/Thomas B\./g, 'Marco R.'], [/David|Strasmann/g, 'Lena'], [/Thomas|Burkhalter/g, 'Marco'], [/Hasle/g, 'Talwiese'], [/Münster/g, 'Nordfeld'], [/Emmental/g, 'Hügelland'], [/Rüegsau/g, 'Waldrand'], [/Gladbeck/g, 'Westfeld']];
const fake = s => FAKE.reduce((a, [r, v]) => a.replace(r, v), s);
async function ctxOf(br, vp) {
  const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'de-CH', timezoneId: 'Europe/Zurich' });
  await ctx.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}'); localStorage.setItem('bwBase', 'vec') } catch (e) {}
    /* Bedienelemente der Karte und Hinweise ausblenden – im Film zählt nur die Karte */
    addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.vm-base,.vm-terr,.vm-ctl,.vm-stat,.vm-hint,.vm-layb,.vm-more{display:none!important}'; document.head.appendChild(st) }) });
  await ctx.route(/api\.open-meteo\.com|customer-api\.open-meteo\.com|historical-forecast-api/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(omJson(r.request().url())) }));
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(omJson(u)) }); return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":true}' }) });
  await ctx.route(/\/api\/ping/, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  await ctx.route(/\/api\/track(\?|$)/, async r => { const res = await r.fetch(); r.fulfill({ response: res, body: fake(await res.text()) }) });
  await ctx.route(/tile\.|opentopomap|rainviewer|overpass|ballonfrieden|meteoblue/, r => r.abort());
  return ctx }
/* Bildfolge eines Ausschnitts → WebM (VP9), MP4 (H.264), WebP-Standbild (erstes Bild) */
async function shoot(name, page, sel, steps, fps, w, crf) {
  fs.rmSync(TMP + name, { recursive: true, force: true }); fs.mkdirSync(TMP + name, { recursive: true });
  const el = sel ? page.locator(sel).first() : page; let i = 0;
  for (const st of steps) { if (st.act) await st.act(page); await page.waitForTimeout(st.wait || 120); for (let k = 0; k < (st.n || 1); k++) { await el.screenshot({ path: TMP + name + '/' + String(i++).padStart(4, '0') + '.png', animations: 'allow' }); if (st.gap) await page.waitForTimeout(st.gap) } }
  /* alle Bilder auf die Grösse des ersten (Ausschnitt kann sich minimal ändern) */
  execFileSync('python3', ['-c', 'import sys,glob;from PIL import Image\nfs=sorted(glob.glob(sys.argv[1]+"/*.png"));W,H=Image.open(fs[0]).size\nfor f in fs:\n  im=Image.open(f).convert("RGB")\n  if im.size!=(W,H):\n    c=Image.new("RGB",(W,H),"white");c.paste(im.crop((0,0,min(W,im.width),min(H,im.height))),(0,0));c.save(f)', TMP + name]);
  const vf = 'scale=' + w + ':-2:flags=lanczos';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', TMP + name + '/%04d.png', '-vf', vf, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crf || 48), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-an', OUT + name + '.webm']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', TMP + name + '/%04d.png', '-vf', vf + ',format=yuv420p', '-c:v', 'libx264', '-crf', '33', '-preset', 'veryslow', '-movflags', '+faststart', '-an', OUT + name + '.mp4']);
  execFileSync('python3', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");im=im.resize((int(sys.argv[3]),round(im.height*int(sys.argv[3])/im.width)),Image.LANCZOS);im.save(sys.argv[2],"WEBP",quality=62,method=6)', TMP + name + '/0000.png', OUT + name + '.webp', String(w)]);
  const sz = ['webm', 'mp4', 'webp'].map(x => x + ' ' + Math.round(fs.statSync(OUT + name + '.' + x).size / 1024) + ' KB'); console.log(name + ': ' + i + ' Bilder · ' + sz.join(' · '));
}
const SCN = {
  /* Alpenüberquerung: die besten Fenster nacheinander – Vertikalprofil mit Gelände, Wolken und Wind */
  async alpen(br) { const ctx = await ctxOf(br, { width: 1100, height: 900 }), p = await ctx.newPage();
    await p.goto(H + '/__login?u=thomas'); await p.waitForFunction(() => document.querySelector('#r-wins .win'), null, { timeout: 60000 });
    await p.click('#tabs button[data-tab="alpen"]'); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector('#a-run').click());
    const prof = () => p.waitForFunction(() => document.querySelector('#a-detail svg[aria-label="Vertikalprofil der Fahrt"]'), null, { timeout: 150000 });
    await prof(); await p.waitForTimeout(2500);
    const rows = await p.$$eval('#a-main tr[data-ai], #t-alpen table tr.clk', a => a.length).catch(() => 0); console.log('Fenster:', rows);
    const steps = []; for (let k = 0; k < Math.min(Math.max(rows, 1), 5); k++) steps.push({ act: async q => { await q.evaluate(k => { const r = document.querySelectorAll('#t-alpen table tr.clk')[k]; if (r) r.click() }, k); await q.waitForTimeout(2500); await prof() }, wait: 600, n: 3, gap: 120 });
    const sel = '#a-detail svg[aria-label="Vertikalprofil der Fahrt"]'; await shoot('alpen', p, sel, steps, 2, 640); await ctx.close() },
  /* Fahrt verfolgen: eine erfundene Live-Fahrt bekommt laufend neue Punkte (alle 4 s eine Sendung, wie das Cockpit) */
  async live(br) { const ctx = await ctxOf(br, { width: 400, height: 720 }), p = await ctx.newPage(), cs = await ctxOf(br, { width: 400, height: 400 }), q = await cs.newPage();
    await q.goto(H + '/__login?u=david'); const id = await (await fetch(H + '/__live')).text();
    await p.goto(H + '/__login?u=thomas&to=track.html%23ride%3D' + id); await p.waitForTimeout(6000);
    const last = await q.evaluate(async id => { const j = await (await fetch('/api/track?ride=' + id)).json(); return j.pts[j.pts.length - 1] }, id);
    let la = last.la != null ? last.la : last.lat, lo = last.lo != null ? last.lo : last.lon, a = last.a != null ? last.a : (last.alt || 1200), sq = 100000;
    const send = async () => { const pts = []; for (let i = 0; i < 4; i++) { la += 0.00005; lo += 0.00011; a += 3; pts.push({ seq: ++sq, t: Date.now() - (3 - i) * 1000, lat: +la.toFixed(6), lon: +lo.toFixed(6), alt: Math.round(a) }) }
      await q.evaluate(async b => fetch('/api/track/ingest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }), { ride: id, points: pts }) };
    /* Maus aus dem Bild (sonst steht ein Hinweisfenster auf der Karte) */
    await send(); await p.waitForTimeout(4300); const mb = await p.evaluate(() => { const m = document.querySelector('canvas'); const r = m && m.getBoundingClientRect(); return r ? { x: r.x + r.width * 0.85, y: r.y + r.height * 0.25 } : null });
    await p.mouse.move(5, 700); void mb;
    const steps = []; for (let k = 0; k < 9; k++) steps.push({ act: async () => { await send(); await p.waitForTimeout(4200) }, wait: 200, n: 1 });
    await shoot('live', p, null, steps, 3, 400); await ctx.close(); await cs.close() },
  async region(br) { const ctx = await ctxOf(br, { width: 1100, height: 760 }), p = await ctx.newPage();
    await p.goto(H + '/__login?u=thomas'); await p.waitForFunction(() => document.querySelector('#r-wins .win'), null, { timeout: 60000 });
    /* erfundener Startplatz statt des echten */
    await p.evaluate(() => { const B = window.BW; if (B && B.PK && B.PK.reg) B.pkApply('reg', 47.019, 7.656, 'Talwiese') }); await p.waitForTimeout(1500); await p.waitForFunction(() => document.querySelectorAll('#r-wins .win').length > 1, null, { timeout: 60000 }); await p.waitForTimeout(2500);
    console.log('Kopf:', (await p.$eval('#r-head', e => e.textContent)).slice(0, 120));
    const n = await p.$$eval('#r-wins .win', a => a.length), steps = [];
    for (let k = 0; k < Math.min(n, 6); k++) steps.push({ act: q => q.evaluate(k => { const w = document.querySelectorAll('#r-wins .win')[k]; if (w) w.click() }, k), wait: 900, n: 4, gap: 90 });
    await shoot('region', p, '#r-map', steps, 4, 640); await ctx.close() },
};
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch(); const want = process.argv.slice(2); for (const k of Object.keys(SCN)) if (!want.length || want.includes(k)) await SCN[k](br);
await br.close(); srv.kill();
