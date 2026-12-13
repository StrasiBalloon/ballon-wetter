/* S-26 Das Vorlademodul test/offline.cjs sperrt fremde Hosts in Node und im Browser (Playwright), localhost bleibt erreichbar.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_offline.mjs */
import { spawnSync } from 'node:child_process'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const probe = R + 'test/.offline-probe.mjs';
fs.writeFileSync(probe, `import http from 'node:http'; import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<img src="https://tile.example.invalid/x.png"><script>fetch("https://api.example.invalid/y").catch(()=>{})</script>LOKAL') }).listen(8827);
let nodeBlocked = false; try { await fetch('https://api.example.invalid/x') } catch (e) { nodeBlocked = /offline/.test(e.message) }
const local = await (await fetch('http://localhost:8827/')).text();
const { chromium } = require('playwright'); const br = await chromium.launch(), ctx = await br.newContext(), p = await ctx.newPage(); const ext = [];
p.on('requestfailed', r => { if (!/localhost/.test(r.url())) ext.push(r.url()) }); await p.goto('http://localhost:8827/'); await p.waitForTimeout(800);
const txt = await p.textContent('body'); await br.close(); srv.close();
console.log(JSON.stringify({ nodeBlocked, local: /LOKAL/.test(local), page: /LOKAL/.test(txt), ext: ext.length }));`);
const r = spawnSync(process.execPath, ['--require', R + 'test/offline.cjs', probe], { encoding: 'utf8', env: process.env, timeout: 120000 }); fs.unlinkSync(probe);
let j = {}; try { j = JSON.parse((r.stdout || '').trim().split('\n').pop()) } catch (e) { console.log(r.stdout, r.stderr) }
ok(j.nodeBlocked && j.local, 'Node: fetch an fremden Host gesperrt, localhost erreichbar');
ok(j.page && j.ext >= 2, 'Browser: Seite von localhost lädt, fremde Bild- und fetch-Abrufe werden abgebrochen (' + j.ext + ')');
ok(/offline: .*example\.invalid/.test(r.stderr || ''), 'abgefangene Hosts werden am Ende gemeldet');
ok(/offline\.cjs/.test(fs.readFileSync(R + 'test/alle.js', 'utf8')), 'Sammellauf test/alle.js lädt das Modul für alle Tests');
console.log(bad ? bad + ' von ' + n + ' Offline-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Offline-Tests bestanden'); process.exit(bad ? 1 : 0);
