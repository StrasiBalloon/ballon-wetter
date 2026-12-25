/* E-Mails in der Sprache des Nutzers (David 25.12.2026): Sprache der Registrierung (u.lang), ausdrücklich gewählte Sprache aus den Einstellungen (pref … lang) geht vor,
   ohne Angabe Deutsch. Geprüft: Bestätigung, schon registriert, Passwort vergessen, Testphase, Verlängerung, Abo-Abbuchung, Überwachung (Änderung, Erinnerung),
   Fahrt-Zusammenfassung, /api/me merkt sich die Sprache des Geräts. Versand und Speicher nachgestellt. Aufruf: node test/t_maillang.mjs */
import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url).pathname, require = createRequire(import.meta.url);
const reg = await import(R + 'functions/api/auth/register.js'), forgot = await import(R + 'functions/api/auth/forgot.js'), me = await import(R + 'functions/api/me.js'), A = await import(R + 'lib/auth.js'), MT = await import(R + 'lib/mailtext.js'), TP = await import(R + 'lib/trackpost.js'), WS = require(R + 'tools/watchsum.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const store = new Map(), CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { store.set(k, v) }, delete: async k => { store.delete(k) }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
const env = { CACHE, AUTH: 'on', RESEND_KEY: 'k', MAIL_FROM: 'BM <x@example.org>' }, H = 'https://www.balloonmanager.com', sent = [];
globalThis.fetch = async (u, o) => { if (String(u).includes('api.resend.com')) { sent.push(JSON.parse(o.body)); return new Response('{}') } throw new Error('kein Netz') };
const rq = (path, o = {}) => new Request(H + path, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}), body: o.body ? JSON.stringify(o.body) : undefined }), ck = r => (r.headers.get('set-cookie') || '').split(';')[0];
const last = to => sent.filter(m => m.to[0] === to).slice(-1)[0] || { subject: '', text: '' }, base = { ort: 'Testdorf', land: 'US', name: 'T', passwort: 'sprach-pw-12345', agb: true, mails: true };
/* 1 Registrierung: Sprache der Seite */
let r = await reg.onRequestPost({ request: rq('/api/auth/register', { body: Object.assign({ vorname: 'Emma', email: 'emma@example.org', lang: 'en' }, base) }), env }); const cEmma = ck(r);
ok(/confirm your email address/.test(last('emma@example.org').subject) && /^Hello Emma/.test(last('emma@example.org').text) && /verify\.html#/.test(last('emma@example.org').text) && (await A.getUser(env, 'emma@example.org')).lang === 'en', 'Registrierung auf Englisch: Bestätigungs-Mail englisch, Sprache am Konto gespeichert');
await reg.onRequestPost({ request: rq('/api/auth/register', { body: Object.assign({ vorname: 'Luc', email: 'luc@example.org', lang: 'fr' }, base) }), env });
ok(/confirme ton adresse e-mail/.test(last('luc@example.org').subject) && /^Bonjour Luc/.test(last('luc@example.org').text), 'Registrierung auf Französisch: Mail französisch');
await reg.onRequestPost({ request: rq('/api/auth/register', { body: Object.assign({ vorname: 'Hans', email: 'hans@example.org' }, base) }), env });
ok(/E-Mail-Adresse bestätigen/.test(last('hans@example.org').subject) && /^Hallo Hans/.test(last('hans@example.org').text), 'ohne Sprachangabe: deutsch wie bisher');
await reg.onRequestPost({ request: rq('/api/auth/register', { body: Object.assign({ vorname: 'X', email: 'zz@example.org', lang: '<script>' }, base) }), env });
ok(!(await A.getUser(env, 'zz@example.org')).lang && /bestätigen/.test(last('zz@example.org').subject), 'unbekannte Sprachangabe wird verworfen (deutsch)');
/* 2 schon registriert */
await reg.onRequestPost({ request: rq('/api/auth/register', { body: Object.assign({ vorname: 'Emma', email: 'emma@example.org', lang: 'de' }, base) }), env });
ok(/registration with your address/.test(last('emma@example.org').subject), 'Hinweis «schon registriert» in der Sprache des bestehenden Kontos (englisch), nicht der neuen Anfrage');
/* 3 Passwort vergessen; ausdrücklich gewählte Sprache geht vor */
await forgot.onRequestPost({ request: rq('/api/auth/forgot', { body: { email: 'emma@example.org' } }), env });
ok(/set a new password/.test(last('emma@example.org').subject) && /reset\.html#/.test(last('emma@example.org').text), 'Passwort vergessen: englisch');
store.set('pref:emma@example.org', JSON.stringify({ f: { lang: { v: 'fr', t: 1 } } })); store.delete([...store.keys()].find(k => k.startsWith('rl:') || k.startsWith('tm:')) || 'x');
ok(await A.userLang(env, await A.getUser(env, 'emma@example.org')) === 'fr', 'in der App gewählte Sprache (Einstellungen) geht der Registrierung vor');
store.set('pref:emma@example.org', JSON.stringify({ f: { lang: { v: 'auto', t: 2 } } })); ok(await A.userLang(env, await A.getUser(env, 'emma@example.org')) === 'en', '«automatisch» in den Einstellungen: Sprache der Registrierung gilt');
/* 4 /api/me merkt sich die Sprache des Geräts */
{ const u = await A.getUser(env, 'hans@example.org'); u.ver = true; await A.putUser(env, u); const lg = await import(R + 'functions/api/auth/login.js'), a = await lg.onRequestPost({ request: rq('/api/auth/login', { body: { email: 'hans@example.org', passwort: 'sprach-pw-12345' } }), env }), c = ck(a);
  await me.onRequest({ request: rq('/api/me?l=en', { cookie: c }), env }); ok((await A.getUser(env, 'hans@example.org')).lang === 'en', '/api/me?l=en: Sprache des Geräts am Konto gemerkt');
  await me.onRequest({ request: rq('/api/me?l=xx', { cookie: c }), env }); ok((await A.getUser(env, 'hans@example.org')).lang === 'en', 'unbekannte Sprache ändert nichts') }
/* 5 Testphase und Verlängerung */
{ const u = { vorname: 'Emma', email: 'emma@example.org', land: 'US' }, t = A.trialText(env, u, 'b', 3, H, 'en'), d = A.trialText(env, u, 'b', 3, H);
  ok(/^Hello Emma/.test(t) && /end in 3 days/.test(t) && /Launch Field – free/.test(t) && /abo\.html/.test(t) && /Happy landings/.test(t) && !/Tagen|kostenlos|Startwiese/.test(t), 'Testphase englisch, mit englischen Paketnamen, ohne deutsche Reste');
  ok(/^Hallo Emma/.test(d) && /enden in 3 Tagen/.test(d) && /Startwiese – kostenlos/.test(d), 'Testphase ohne Sprachangabe: deutsch');
  const rn = MT.renewMail(u, 'fr', { plan: 'pro', per: 'y', left: 7, until: Date.UTC(2027, 0, 5, 12), cur: 'EUR', amt: 89, intro: true, grace: 3, link: H + '/abo.html' });
  ok(/merci de renouveler «Ascendance» \(expire le 5 janvier 2027\)/.test(rn.subject) && /dans 7 jours/.test(rn.text) && /EUR 89/.test(rn.text) && !/Twint/.test(rn.text), 'Verlängerung französisch mit Datum, Betrag und Paketname');
  const sf = MT.subFailMail(u, 'en', 'full'); ok(/payment for your subscription failed/.test(sf.subject) && /«High Flight»/.test(sf.text), 'Abo-Abbuchung fehlgeschlagen: englisch');
  let all = true; for (const l of MT.MLANGS) for (const m of [MT.verifyMail(u, l, 'L'), MT.teamMail(u, l, 'L'), MT.regExistsMail(u, l, 'L'), MT.forgotMail(u, l, 'L'), MT.subFailMail(u, l, 'pro'), MT.followMail(l, 'T', 'L')]) if (!m || !m.subject || !m.text || /undefined/.test(m.subject + m.text)) all = false; ok(all, 'alle Mail-Vorlagen in de, en und fr vollständig (kein «undefined»)') }
/* 6 Überwachung */
{ const B = { dist: () => 42 }, a = { ok: true, lv: 0, end: { lat: 47, lon: 7.5 }, dist: 20, maxAlt: 1500, warns: [] }, b = { ok: true, lv: 1, end: { lat: 47.3, lon: 7.9 }, dist: 35, maxAlt: 1800, maxFt: 5900, warns: [], notes: [] }, t = { title: 'Hasle', id: 'x1', watch: 1, t0: Date.UTC(2026, 11, 26, 7), site: { n: 'Hasle' }, sum: b };
  const en = WS.changeMail(t, WS.diff(a, b, B, 'region', 'ft', 'en'), b, 'ft', H, 'en'), de = WS.changeMail(t, WS.diff(a, b, B, 'region', 'm'), b, 'm', H);
  ok(en.subj === 'Balloon Manager – your flight has changed' && /Landing site moved by 42 km/.test(en.text) && /Traffic light now yellow/.test(en.text) && /New status: flyable with reservations · 35 km · up to 5900 ft/.test(en.text) && /#trip=x1/.test(en.text), 'Überwachung: Änderungs-Mail englisch');
  ok(de.subj === 'Balloon Manager – deine Fahrt hat sich geändert' && /Landeort um 42 km verschoben/.test(de.text) && /Neuer Stand: fahrbar mit Vorbehalt · 35 km · bis 1800 m/.test(de.text), 'Überwachung ohne Sprachangabe: deutsch wie bisher');
  const rm = WS.remindOf(t, Date.UTC(2026, 11, 25, 18), H, null, 'm', 'fr'); ok(rm && /^Balloon Manager – Demain 08:00 depuis Hasle : ton vol$/.test(rm.subj) && /État : réalisable avec réserve/.test(rm.lines.join('\n')), 'Erinnerung am Vorabend französisch');
  ok(WS.langOfUser({ lang: 'en' }, null) === 'en' && WS.langOfUser({ lang: 'en' }, { f: { lang: { v: 'fr' } } }) === 'fr' && WS.langOfUser(null, null) === 'de', 'Überwachung liest die Sprache wie der Server') }
/* 6b Hinweise aus der Rechnung werden mit dem Wörterbuch der App übersetzt; Unübersetzbares bleibt deutsch (kein Gemisch) */
{ const tr = WS.makeTr(R), B = { dist: () => 5 }, a = { ok: true, lv: 0, end: { lat: 47, lon: 7.5 }, dist: 20, maxAlt: 1500, warns: [] }, b = { ok: false, lv: 2, end: null, dist: 0, maxAlt: 0, warns: ['zu dieser Startzeit ist kein Start mehr möglich'], nd: [] };
  const en = WS.diff(a, b, B, 'region', 'm', 'en', tr), fr = WS.diff(a, b, B, 'region', 'm', 'fr', tr), de = WS.diff(a, b, B, 'region', 'm', 'de', tr);
  ok(en[0] === 'No longer flyable (no launch is possible any more at this launch time)' && /^Plus réalisable \(aucun décollage/.test(fr[0]) && de[0] === 'Nicht mehr fahrbar (zu dieser Startzeit ist kein Start mehr möglich)', 'Grund «nicht mehr fahrbar» in der Sprache des Nutzers');
  ok(tr('Bodenwind', 'en') === 'Surface wind' && tr('Nebel am Landeort', 'fr') === 'Brouillard au lieu d’atterrissage' && tr('Xyzzy Quarkwort frobnicieren', 'en') === 'Xyzzy Quarkwort frobnicieren' && tr('Bodenwind', 'de') === 'Bodenwind', 'Übersetzer: Wörterbuch der App; Unbekanntes bleibt unverändert');
  ok(/Data missing \(Surface wind, Fog at the landing site\)/.test(WS.standTxt({ ok: true, lv: 0, dist: 1, nd: ['Bodenwind', 'Nebel am Landeort'] }, 'm', 'en', tr)), 'fehlende Werte übersetzt') }
/* 6c Mitteilung «Pilot ist live» in der Sprache des Empfängers */
{ const TK = await import(R + 'lib/track.js'), kv = CACHE, got = []; store.set('fol:pilot@example.org', JSON.stringify(['emma@example.org', 'hans@example.org'])); store.set('pref:emma@example.org', JSON.stringify({ f: { lang: { v: 'fr' } } }));
  for (const e of ['emma@example.org', 'hans@example.org']) { const u = await A.getUser(env, e); u.follow = ['pilot@example.org']; if (e === 'hans@example.org') u.lang = 'de'; await A.putUser(env, u) }
  await TK.notifyLive(env, kv, { id: 'r1', owner: 'pilot@example.org', pilot: 'Max M.', title: 'Abendfahrt', type: 'hot' }, { trackOf: () => true, seeOf: () => () => true, pushUser: async (e2, k2, email, msg) => { got.push([email, msg.title, msg.body]); return 1 }, mailReady: () => true, sendMail: async () => true, origin: H });
  const g = Object.fromEntries(got.map(x => [x[0], x])); ok(g['emma@example.org'] && g['emma@example.org'][1] === 'Max M. est en direct (air chaud)' && / – touche pour suivre$/.test(g['emma@example.org'][2]) && g['hans@example.org'][1] === 'Max M. ist live (Heissluft)', 'Mitteilung aufs Gerät: französisch für Emma, deutsch für Hans') }
/* 7 Fahrt-Zusammenfassung */
{ const o = { ride: { title: 'X', type: 'hot', t0: 1798000000000 }, stats: null, post: { n: 12, mods: { icon_seamless: { n: 12, ve: 3, dd: 4, k: 1.1, hit: .8 } } }, link: H + '/track#ride=1', vorname: 'Emma' }, e = TP.buildMail(Object.assign({ lang: 'en' }, o)), d = TP.buildMail(o);
  ok(/^Your flight on .* – summary$/.test(e.subject) && /Measured wind versus model/.test(e.text) && /lang="en"/.test(e.html) && /^Deine Fahrt vom .* – Zusammenfassung$/.test(d.subject) && /lang="de"/.test(d.html), 'Fahrt-Zusammenfassung englisch bzw. deutsch') }
/* 8 Meldungen des Servers an Nutzer (reason: '…') stehen im Wörterbuch der App – sonst sähe ein englischer oder französischer Nutzer deutschen Text.
   Ausgenommen: Meldungen nur für den Betreiber, technische Meldungen und Satzanfänge, an die der Server noch etwas anhängt. */
{ const fs = await import('node:fs'), pth = await import('node:path'), D = JSON.parse(fs.readFileSync(R + 'i18n.json', 'utf8')), miss = [];
  const INTERN = /^(nur Admin|nur für den Admin|unbekannt|unbekannte |kein Speicher|Parameter url fehlt|Overpass-Abfrage|nur die meteoblue|Lauf fehlgeschlagen|Stand fehlt|Stand zu gross|Ungültige Momentaufnahme|Ungültiger Ausschnitt|Kündigung durch den Nutzer)/;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'admin' || e.name === 'cron' ? [] : walk(pth.join(d, e.name))) : /\.js$/.test(e.name) ? [pth.join(d, e.name)] : []);
  for (const f of walk(R + 'functions').concat(walk(R + 'lib'))) { if (/dash\.js$|weekly\.js$/.test(f)) continue; const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/reason: '((?:[^'\\]|\\.)*)'(?!\s*\+)/g)) { const t = m[1]; if (t.length < 8 || INTERN.test(t) || /[(:] ?$/.test(t) || /^(Heute schon|Höchstens|Archiv voll)/.test(t)) continue; if (!D[t] && !D[t.replace(/\.$/, '')]) miss.push(t) } }
  ok(miss.length === 0, 'alle Meldungen des Servers an Nutzer sind übersetzt' + (miss.length ? ' – fehlt: ' + [...new Set(miss)].slice(0, 6).join(' | ') : '')) }
console.log(bad ? bad + ' von ' + n + ' Mail-Sprach-Tests fehlgeschlagen' : 'alle ' + n + ' Mail-Sprach-Tests bestanden'); process.exit(bad ? 1 : 0);
