/* Rückmeldung per WhatsApp (Wunsch David 18.12.2026): Admin trägt die Nummer in der Verwaltung ein (functions/api/admin/wa.js),
   angemeldete Nutzer bekommen über /api/me einen Chat-Link wa.me/<Nummer>; Knopf im Rückmeldungs-Fenster und im Konto-Menü (feedback.js, konto.js).
   Nummer nie im öffentlichen Code. Teil 1 ohne Browser (Speicher-Attrappe), Teil 2 im Browser mit test/track_srv.mjs. Testnummer erfunden.
   Aufruf: NODE_PATH=$(npm root -g) node test/t_whatsapp.mjs */
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
const W = await import(R + 'functions/api/admin/wa.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), KV = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => store.delete(k) };
const env = { CACHE: KV }, ADM = { data: { bmWho: { email: 'david@strasmann.eu' } } }, FREMD = { data: { bmWho: { email: 'fremd@example.org' } } };
const post = (who, num) => W.onRequestPost(Object.assign({ request: new Request('https://x/api/admin/wa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ num }) }), env }, who));
ok((await post(FREMD, '+41 79 000 00 01')).status === 403, 'nur Admin darf die Nummer setzen');
ok((await post(ADM, '079 000 00 01')).status === 400, 'ohne Ländervorwahl abgelehnt');
ok((await post(ADM, '+41 79')).status === 400, 'zu kurz abgelehnt');
let r = await post(ADM, '+41 79 000 00 01'), j = await r.json(); ok(j.ok && j.wa.num === '41790000001', 'Nummer gespeichert, nur Ziffern (' + j.wa.num + ')');
ok(await W.waLink(env) === 'https://wa.me/41790000001', 'Chat-Link wa.me/<Nummer>');
ok(JSON.parse(store.get('cfg:wa')).num === '41790000001', 'im Speicher cfg:wa');
r = await post(ADM, '0041 79 000 00 02'); j = await r.json(); ok(j.ok && j.wa.num === '41790000002', '0041 wird wie +41 gelesen');
r = await post(ADM, ''); j = await r.json(); ok(j.ok && !j.wa.num && (await W.waLink(env)) === '', 'leer schaltet den Knopf aus');
ok((await import(R + 'functions/api/cron/backup.js')).GRUPPEN.includes('cfg:wa'), 'Nummer ist in der nächtlichen Sicherung');
/* Beta-Gruppe (erfundener Einladungslink) */
const G = 'https://chat.whatsapp.com/TestGruppe0123456789';
const postG = (body) => W.onRequestPost(Object.assign({ request: new Request('https://x/api/admin/wa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env }, ADM));
ok((await postG({ group: 'https://evil.example.org/chat' })).status === 400, 'Gruppe: fremder Link abgelehnt');
r = await postG({ num: '+41790000001', group: G + '?s=sh&p=i&iam=2' }); j = await r.json(); ok(j.ok && j.wa.group === G && !j.wa.bis, 'Gruppe: Link gespeichert, Anhängsel (?s=…) entfernt');
ok(await W.waGroup(env, { created: Date.UTC(2027, 5, 1) }) === G, 'ohne Stichtag: alle Konten sehen die Gruppe');
r = await postG({ num: '+41790000001', group: G, bis: '2026-12-18' }); j = await r.json(); ok(j.ok && j.wa.bis === Date.UTC(2026, 11, 18, 23, 59, 59), 'Stichtag gespeichert (Ende des Tages)');
ok(await W.waGroup(env, { created: Date.UTC(2026, 11, 18, 15) }) === G, 'Konto bis zum Stichtag: sieht die Gruppe');
ok(await W.waGroup(env, { created: Date.UTC(2026, 11, 19, 8) }) === '', 'Konto nach dem Stichtag: keine Gruppe');
ok(await W.waGroup(env, {}) === '', 'Konto ohne Anlagedatum bei Stichtag: keine Gruppe');
ok((await postG({ group: G, bis: 'gestern' })).status === 400, 'unlesbarer Stichtag abgelehnt');
r = await postG({ num: '', group: '' }); j = await r.json(); ok(j.ok && (await W.waGroup(env, { created: 1 })) === '', 'leer schaltet die Gruppe aus');
const src = ['feedback.js', 'konto.js', 'index.html', 'admin.html'].map(f => fs.readFileSync(R + f, 'utf8')).join('\n');
ok(!/wa\.me\/\d/.test(src) && !/chat\.whatsapp\.com\/[A-Za-z0-9]{10}/.test(src), 'keine Nummer und kein Einladungslink im öffentlichen Code');
/* Teil 2: Browser */
const { chromium } = require('playwright');
const PORT = 8000 + Math.floor(Math.random() * 800), H = 'http://localhost:' + PORT;
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(q => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) q() }));
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const mkp = async u => { const c = await br.newContext({ serviceWorkers: 'block', locale: 'de-CH', viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => { try { localStorage.setItem('bwTour', '{"off":1}') } catch (e) {} });
  await c.route(/open-meteo|tile\.|opentopomap|overpass|meteoblue|rainviewer|google|gstatic|aviationweather|maptiler/, q => q.abort());
  const p = await c.newPage(); p.on('dialog', d => d.dismiss()); await p.goto(H + '/__login?u=' + u); await p.waitForTimeout(4000); return p };
const pa = await mkp('david');
const set = async (num, group) => pa.evaluate(async ([num, group]) => (await (await fetch('/api/admin/wa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ num, group }) })).json()), [num, group || '']);
/* ohne Nummer: kein Knopf */
await set('');
let pt = await mkp('thomas');
let s = await pt.evaluate(() => { window.BWFB.open(); const a = document.querySelector('#fb-wa'), m = document.querySelector('[data-wa]'); return { dlg: !!a && a.hidden, menu: !m || m.hidden } });
ok(s.dlg && s.menu && await pt.evaluate(() => document.querySelector('#fb-wg').hidden), 'ohne Nummer und Gruppe: keine WhatsApp-Knöpfe (Fenster und Menü)');
/* mit Nummer */
ok((await set('+41 79 000 00 01', 'https://chat.whatsapp.com/TestGruppe0123456789')).ok, 'Admin speichert Nummer und Gruppe (Browser)');
pt = await mkp('thomas');
s = await pt.evaluate(async () => { const me = await (await fetch('/api/me')).json(); window.BWFB.open(); const a = document.querySelector('#fb-wal'), m = document.querySelector('[data-wa]');
  const g = document.querySelector('#fb-wgl'), gm = document.querySelector('#acct .acct-wg[data-wg]'), gr = gm && gm.getBoundingClientRect();
  return { grp: !document.querySelector('#fb-wg').hidden && g.href, grpm: gm && !gm.hidden && gr.width > 20 && !!gm.querySelector('svg') && /Beta-Gruppe/.test(gm.title) && gm.href, me: me.wa, vis: !document.querySelector('#fb-wa').hidden, href: a && a.href, tgt: a && a.target, rel: a && a.rel, menu: m && !m.hidden && m.href } });
ok(s.me === 'https://wa.me/41790000001', '/api/me liefert den Chat-Link für angemeldete Nutzer');
ok(s.vis && /^https:\/\/wa\.me\/41790000001\?text=Balloon%20Manager/.test(s.href) && s.tgt === '_blank' && /noopener/.test(s.rel), 'Rückmeldungs-Fenster: Knopf «Per WhatsApp schreiben» mit vorbereitetem Text');
/* Seit dem 1.1.2027 hat das Konto-Menü keinen eigenen WhatsApp-Eintrag mehr (ein Weg je Thema): der Chat steht im Rückmelde-Fenster und im Hilfe-Fenster */
ok(!s.menu && !(await pt.evaluate(() => !!document.querySelector('#acct-menu [data-wa]'))), 'Konto-Menü: kein eigener WhatsApp-Eintrag mehr');
{ const hp = await pt.evaluate(() => { window.BWFB.close(); window.BWHELP.open(); const a = document.querySelector('#help-pan [data-wa]'); const r = { vis: !!a && !a.hidden, href: a && a.href }; window.BWHELP.close(); return r });
  ok(hp.vis && /^https:\/\/wa\.me\/41790000001\?text=/.test(hp.href || ''), 'Hilfe-Fenster: «Per WhatsApp schreiben» sichtbar') }
ok(s.grp === 'https://chat.whatsapp.com/TestGruppe0123456789' && s.grpm === s.grp, 'Rückmeldungs-Fenster: «Beta-Gruppe auf WhatsApp»; Kopfzeile: WhatsApp-Zeichen neben dem Konto');
const anon = await (await br.newContext()).newPage(); await anon.goto(H + '/index.html'); await anon.waitForTimeout(1500);
const am = await anon.evaluate(async () => (await (await fetch('/api/me')).json()).wa); ok(!am, 'ohne Anmeldung kein Link');
await set('');
await br.close();
console.log(bad ? bad + ' von ' + n + ' fehlgeschlagen' : 'alle ' + n + ' WhatsApp-Tests bestanden'); process.exit(bad ? 1 : 0);
