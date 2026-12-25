/* Anmelden, Registrieren, Passwort und Bestätigung in der Sprache des Nutzers (David 25.12.2026: «alles muss dreisprachig sein»).
   Sprache: Link der Startseite (?lang=en) → gespeicherte Wahl → Sprache des Browsers. Die Registrierung schickt die Sprache mit (für die Mails).
   Aufruf: NODE_PATH=$(npm root -g) node test/t_login_sprache.mjs */
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url), { chromium } = require('playwright');
const PORT = 8793 + 41, H = 'http://localhost:' + PORT; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const srv = spawn('node', [R + 'test/track_srv.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => { try { srv.kill() } catch (e) {} });
await new Promise(r => srv.stdout.on('data', d => { if (/bereit/.test(String(d))) r() }));
const br = await chromium.launch(), DE = /\b(Anmelden|Registrieren|Passwort|Vorname|Wohnort|Bitte|Nutzungsbedingungen|kostenlos|vergessen|Zurück|unvollständig)\b/;
async function open(url, locale) { const ctx = await br.newContext({ locale, serviceWorkers: 'block' }), p = await ctx.newPage(); await p.goto(H + url); await p.waitForFunction(() => document.documentElement.lang && (document.documentElement.lang === 'de' || window.BWI && window.BWI.D), null, { timeout: 15000 }); await p.waitForTimeout(700); return { ctx, p } }
const vis = p => p.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.offsetParent && e.children.length === 0).map(e => e.textContent.trim()).filter(Boolean).join(' | ') + ' | ' + document.title);
{ const { ctx, p } = await open('/login.html?lang=en#registrieren', 'de-CH'), t = await vis(p);
  ok(await p.evaluate(() => document.documentElement.lang) === 'en' && /Register/.test(t) && /First name/.test(t) && /Place of residence|residence/i.test(t) && !DE.test(t), 'Registrierung über die englische Startseite: englisch, ohne deutsche Reste' + (DE.test(t) ? ' – ' + (t.match(DE) || [])[0] : ''));
  let body = null; await p.route('**/api/auth/register', async rt => { body = JSON.parse(rt.request().postData()); await rt.fulfill({ json: { error: true, reason: 'Bitte die Nutzungsbedingungen akzeptieren' } }) });
  await p.evaluate(() => { const f = document.querySelector('#f-reg'); f.querySelectorAll('[required]').forEach(e => { if (e.type === 'checkbox') e.checked = true; else if (e.tagName === 'SELECT') e.value = 'US'; else e.value = e.type === 'email' ? 'new@example.org' : e.type === 'password' ? 'sprach-pw-12345' : 'Test' }); f.requestSubmit() }); await p.waitForTimeout(1200);
  ok(body && body.lang === 'en', 'Registrierung schickt die Sprache mit (für die Mails)'); ok(/Please accept the terms of use/.test(await p.locator('#msg').textContent()), 'Meldung des Servers erscheint englisch'); await ctx.close() }
{ const { ctx, p } = await open('/login.html', 'fr-FR'), t = await vis(p); ok(/Se connecter/.test(t) && /Mot de passe/.test(t) && !DE.test(t) && await p.locator('#lang').count() === 1, 'Anmeldung mit französischem Browser: französisch, Sprachwahl vorhanden'); await ctx.close() }
{ const { ctx, p } = await open('/login.html', 'de-CH'), t = await vis(p); ok(/Anmelden/.test(t) && /Passwort vergessen/.test(t), 'deutscher Browser: deutsch wie bisher'); await ctx.close() }
{ const { ctx, p } = await open('/reset.html#abc', 'en-GB'), t = await vis(p); ok(/Set a new password|incomplete/.test(t) && !DE.test(t), 'Seite «Neues Passwort» englisch'); await ctx.close() }
{ const { ctx, p } = await open('/verify.html', 'fr-CH'), t = await vis(p); ok(/Le lien est incomplet/.test(t) && !DE.test(t), 'Seite «E-Mail bestätigen» französisch'); await ctx.close() }
{ const { ctx, p } = await open('/team.html', 'en-US'), t = await vis(p); ok(/The link is incomplete|Confirm team access/.test(t) && !DE.test(t), 'Seite «Team-Zugang» englisch'); await ctx.close() }
{ const ctx = await br.newContext({ locale: 'en-US', serviceWorkers: 'block' }), p = await ctx.newPage(); await p.goto(H + '/agb.html'); await p.waitForTimeout(600);
  const first = await p.evaluate(() => { const m = document.querySelector('main'), h = m.querySelector('h1'); return { h: h.textContent, lang: document.documentElement.lang, de: !!document.body.textContent.match(/Es gilt Schweizer Recht/) } });
  ok(first.h === 'Terms of use' && first.lang === 'en' && first.de, 'Nutzungsbedingungen: englische Fassung zuerst, deutsche (massgebende) bleibt darunter'); await p.goto(H + '/agb.html#fr'); await p.reload(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.querySelector('main h1').textContent) === 'Conditions d’utilisation', 'Nutzungsbedingungen französisch über #fr');
  await p.goto(H + '/datenschutz.html'); await p.waitForTimeout(400); ok(await p.evaluate(() => document.querySelector('main h1').textContent) === 'Privacy', 'Datenschutz: englische Fassung zuerst');
  await p.goto(H + '/impressum.html'); await p.waitForFunction(() => window.BWI && window.BWI.D, null, { timeout: 15000 }); await p.waitForTimeout(600); const t = await p.locator('main').innerText(); ok(/Legal notice/.test(t) && /Liability:/.test(t) && /planning aid/.test(t) && !/Haftung|Planungshilfe/.test(t), 'Impressum englisch'); await ctx.close() }
await br.close(); srv.kill(); console.log(bad ? bad + ' von ' + n + ' fehlgeschlagen' : 'alle ' + n + ' Anmelde-Sprach-Tests bestanden'); process.exit(bad ? 1 : 0);
