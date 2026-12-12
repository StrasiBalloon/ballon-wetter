/* Sprachen ohne Gemisch: in en und fr darf kein sichtbarer Text des Konto-Menüs und der Einführung deutsche Wörter enthalten, und kein Textstück der
   Hauptansicht darf deutsche und fremdsprachige Wörter mischen (i18n.js übersetzt ganze Texte oder lässt sie ganz deutsch). Alle Schlüssel haben en und fr.
   Im echten Browser gegen test/track_srv.mjs, Wetter erfunden (test/mock.js). Aufruf: NODE_PATH=$(npm root -g) node test/t_i18n_mix.mjs [--list] */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
globalThis.window = globalThis; require(R + 'core.js'); const mock = require(R + 'test/mock.js'), M = mock.make((la, lo, z, k) => ({ sp: z < 1200 ? 9 : 30, dir: 280 }), { elev: () => 500 });
const om = u => { const j = M(u), d = Math.floor((Date.now() - Date.UTC(2026, 10, 30)) / 864e5) * 864e5; (Array.isArray(j) ? j : [j]).forEach(o => { if (o.hourly) o.hourly.time = o.hourly.time.map(s => new Date(Date.parse(s + ':00Z') + d).toISOString().slice(0, 16)); if (o.daily) o.daily.time = o.daily.time.map(s => new Date(Date.parse(s + 'T00:00Z') + d).toISOString().slice(0, 10)) }); return j };
const PORT = 8794, H = 'http://localhost:' + PORT, LIST = process.argv.includes('--list'); let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const D = JSON.parse(fs.readFileSync(R + 'i18n.json', 'utf8'));
ok(Object.values(D).every(v => Array.isArray(v) && v.length >= 2 && v[0] && v[1]), 'alle ' + Object.keys(D).length + ' Schlüssel haben en und fr');
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch(); const all = {};
/* deutsch: typische Funktionswörter, Umlaute oder typische deutsche Wörter der Oberfläche */
const isGerman = s => /\b(und|mit|der|die|das|deine?|deinem|mein|meine|nicht|für|über|nach|ab|bis|oder|wird|ist|sind|noch|zu|diesem|Fahrt|Fahrten|Reiter|Anleitung|Startplatz|Einführung|Weiter|Zurück)\b|[äöüßÄÖÜ]/.test(s);
for (const lang of ['en', 'fr']) {
  const ctx = await br.newContext({ serviceWorkers: 'block', locale: lang === 'en' ? 'en-US' : 'fr-FR', viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(l => { try { localStorage.setItem('bwLang', l); localStorage.setItem('bwBase', 'vec'); if (!sessionStorage.getItem('__t')) { sessionStorage.setItem('__t', 1); localStorage.removeItem('bwTour') } } catch (e) {} }, lang);
  await ctx.route(/api\.open-meteo\.com|historical-forecast/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(r.request().url())) }));
  await ctx.route(/\/api\/get\?/, r => { const u = new URL(r.request().url()).searchParams.get('url') || ''; if (/open-meteo/.test(u) && !/ensemble|geocoding/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(om(u)) }); return r.fulfill({ status: 404, body: '{}' }) });
  await ctx.route(/tile\.|opentopomap|overpass|ballonfrieden|meteoblue|rainviewer/, r => r.abort());
  const p = await ctx.newPage(); await p.goto(H + '/__login?u=thomas'); await p.waitForTimeout(9000);
  const grab = sel => p.evaluate(sel => { const I = window.BWI, out = []; const root = document.querySelector(sel); if (!root) return out; const w = document.createTreeWalker(root, 4); let x;
    while ((x = w.nextNode())) { const el = x.parentElement; if (!el || el.closest('script,style,[data-noi18n],#lang') || !x.nodeValue.trim()) continue; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (!r.width || cs.visibility === 'hidden' || cs.display === 'none') continue; out.push(x.nodeValue.trim()) } return out }, sel);
  const isDe = await p.evaluate(() => (s => window.BWI.mixed(s)).toString());
  const de = arr => p.evaluate(a => a.filter(s => window.BWI.mixed(s.replace(/[A-ZÄÖÜ][a-zäöüß]+(?:\s[A-ZÄÖÜ][a-zäöüß]+)*/g, m => /[äöüß]/.test(m) ? m : ''))), arr);
  /* Einrichtungs-Angebot (neues Konto) übersetzt, dann «Später» */
  if (await p.$('#ein-ask')) { const ea = await grab('#ein-ask'), de2 = ea.filter(isGerman); ok(ea.length >= 4 && !de2.length, lang + ': Einrichtungs-Angebot übersetzt (' + ea.join(' | ') + ')' + (de2.length ? ' – DEUTSCH: ' + de2.join(' | ') : '')); await p.click('#ein-ask [data-einx="later"]') }
  /* Konto-Menü mit «Hilfe & Tutorial» */
  await p.click('#acct-ic'); await p.click('#acct .acct-help>summary'); const menu = await grab('#acct-menu'); const dm = menu.filter(isGerman);
  ok(menu.length >= 6 && !dm.length, lang + ': Konto-Menü vollständig übersetzt (' + menu.join(' | ') + ')' + (dm.length ? ' – DEUTSCH: ' + dm.join(' | ') : ''));
  await p.keyboard.press('Escape'); await p.evaluate(() => { const m = document.getElementById('acct-menu'); if (m) m.hidden = true });
  /* Einführung «Erste Fahrt»: Angebot und erste Schritte */
  await p.evaluate(() => { const b = document.querySelector('[data-tour="start"]'); if (b) b.click() }); await p.waitForTimeout(800); let tour = [];
  for (let i = 0; i < 4; i++) { tour = tour.concat(await grab('.tour-box'), await grab('.tour-offer')); const nx = await p.$('.tour-box [data-tnext], .tour-box .tour-next, .tour-box button.pri'); if (!nx) break; await nx.click().catch(() => {}); await p.waitForTimeout(500) }
  const dt = tour.filter(isGerman);
  ok(tour.length >= 3 && !dt.length, lang + ': Einführung übersetzt (' + tour.length + ' Texte)' + (dt.length ? ' – DEUTSCH: ' + dt.slice(0, 8).join(' | ') : ''));
  await p.evaluate(() => { document.querySelectorAll('.tour-ov,.tour-box,.tour-hl,.tour-offer').forEach(e => e.remove()) });
  /* Hauptansicht: kein Gemisch innerhalb eines Textstücks */
  const main = await grab('body'), mixedPieces = await p.evaluate(a => { const DW = /\b(und|mit|der|die|das|deine?|deinem|mein|meine|nicht|für|über|nach|ab|bis|oder|wird|ist|sind|noch)\b|[äöüß]/i, DE = s => DW.test(s.replace(/\b[A-ZÄÖÜ][a-zäöüß]+\b/g, '')); const fw = /\b(the|with|from|and|of|to|your|flight|wind|launch|avec|de|du|vol|vent|pour|ton|ta|les|des)\b/i; return a.filter(s => DE(s) && fw.test(s) && s.split(/\s+/).length > 2) }, main);
  const miss = await p.evaluate(() => [...window.BWI.miss]); all[lang] = { miss, mixedPieces };
  ok(!mixedPieces.length, lang + ': Hauptansicht ohne Gemisch in einem Textstück (' + main.length + ' Texte geprüft)' + (mixedPieces.length ? ' – GEMISCHT: ' + mixedPieces.slice(0, 6).join(' | ') : ''));
  if (LIST) console.log(lang + ' fehlende Übersetzungen (' + miss.length + '):\n' + miss.join('\n'));
  /* Mein Profil und Einrichtung: ein neuer Nutzer im Ausland landet hier */
  p.on('dialog', d => d.dismiss()); await p.goto(H + '/profil.html'); await p.waitForTimeout(1500); let pf = [];
  const step = async s => { const e = await p.$(s); if (e) { await e.click().catch(() => {}); await p.waitForTimeout(400) } pf = pf.concat(await grab('main'), await grab('header')) };
  await step('#ps-add'); await step('#ps-x'); await step('[data-pbadd="hot"]'); await step('#pb-x'); await step('[data-ein="start"]'); for (let i = 0; i < 6; i++) await step('[data-ein="next"]');
  const ctry = new Set(await p.evaluate(() => BMForm.names('de').map(x => x[1]))), DI = JSON.parse(fs.readFileSync(R + 'i18n.json', 'utf8')), KEYS = new Set(Object.keys(DI).filter(k => DI[k][lang === 'fr' ? 1 : 0] !== k)), core = x => x.replace(/^[\s·:;,–\-()\d/.]+|[\s·:;,–\-()\d/.…!?]+$/g, ''),
    dp = [...new Set(pf)].filter(x => (isGerman(x) || KEYS.has(core(x))) && !ctry.has(x) && !/@/.test(x));
  ok(pf.length > 40 && !dp.length, lang + ': Mein Profil und Einrichtung übersetzt (' + new Set(pf).size + ' Texte)' + (dp.length ? ' – DEUTSCH: ' + dp.slice(0, 10).join(' | ') : ''));
  ok(!(await p.$('header #lang')) && (await p.$eval('#p-lang', e => e.value)) === lang, lang + ': im Profil nur eine Sprachauswahl (die des Kontos)');
  await ctx.close() }
await br.close(); srv.kill();
console.log(bad ? bad + ' von ' + n + ' Sprach-Tests fehlgeschlagen' : 'alle ' + n + ' Sprach-Tests bestanden'); process.exit(bad ? 1 : 0);
