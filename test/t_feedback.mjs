/* Rückmeldung an David (functions/api/feedback.js, functions/api/admin/feedback.js, admin.html, feedback.js):
   senden, Admin sieht, Fremder nicht, Drosselung 10/Tag, Länge, nur erlaubte Angaben, Fahrt nur mit Häkchen, Text bleibt Text (XSS),
   Hinweis-Mail ohne Inhalt und Versandfehler verhindern das Speichern nicht, Kontolöschung löscht eigene Rückmeldungen. Aufruf: node test/t_feedback.mjs */
const R = new URL('..', import.meta.url).pathname;
const reg = await import(R + 'functions/api/auth/register.js'), fb = await import(R + 'functions/api/feedback.js'), adm = await import(R + 'functions/api/admin/feedback.js'), A = await import(R + 'lib/auth.js');
const store = new Map(), meta = new Map(), puts = [];
const CACHE = { get: async (k, o) => { const v = store.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v, o) => { store.set(k, v); puts.push(k); if (o && o.metadata) meta.set(k, o.metadata) }, delete: async k => { store.delete(k); meta.delete(k) },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: meta.get(name) })), list_complete: true }) };
const mails = [], F0 = globalThis.fetch; let mailFail = false;
globalThis.fetch = async (u, o) => { if (String(u).includes('api.resend.com')) { if (mailFail) throw new Error('Versand gestört'); mails.push(JSON.parse(o.body)); return new Response('{}') } return F0(u, o) };
const env = { CACHE, RESEND_KEY: 'k', MAIL_FROM: 'BM <x@example.org>' }; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const H = 'https://dev.balloonmanager.com', rq = (path, o = {}) => new Request(H + path, { method: o.body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}), body: o.body ? JSON.stringify(o.body) : undefined });
const ck = r => (r.headers.get('set-cookie') || '').split(';')[0];
const mk = async (e, v) => ck(await reg.onRequestPost({ request: rq('/api/auth/register', { body: { ort: 'Testdorf', land: 'CH', vorname: v, name: 'Pilot', email: e, passwort: 'geheim-1234', agb: true, mails: true } }), env }));
const cA = await mk('anna@example.org', 'Anna'), cB = await mk('bert@example.org', 'Bert');
const send = (c, body) => fb.onRequestPost({ request: rq('/api/feedback', { cookie: c, body }), env });
const ADM = { data: { bmWho: { email: 'david@strasmann.eu' } } }, FREMD = { data: { bmWho: { email: 'bert@example.org' } } };
const list = async who => adm.onRequestGet(Object.assign({ request: rq('/api/admin/feedback', { cookie: who === FREMD ? cB : undefined }), env }, who));
// ohne Anmeldung
ok((await send('', { text: 'Hallo' })).status === 401, 'ohne Anmeldung: 401');
// senden
mails.length = 0;
const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script> Rangliste top, Wetter-Reiter super';
let r = await send(cA, { text: XSS, ctx: { tab: 'alpen', step: 'Ergebnis', ver: '2.9.1', dev: 'Handy', lang: 'de', lat: 46.9, wx: { wind: 12 }, ort: 'Rüegsau' }, trip: { label: 'Hasle, Di. 09:00', lv: 1, path: [[46.9, 7.6]] } });
let j = await r.json(); ok(r.status === 200 && j.ok && j.id, 'Rückmeldung gespeichert');
const key = 'fb:' + j.id, rec = JSON.parse(store.get(key));
ok(rec.text === XSS, 'Text unverändert als Text gespeichert (keine Umwandlung)');
ok(JSON.stringify(Object.keys(rec.ctx).sort()) === JSON.stringify(['dev', 'lang', 'step', 'tab', 'ver']) && !/46\.9|Rüegsau|wind/.test(JSON.stringify(rec.ctx) + JSON.stringify(rec.trip)), 'nur Reiter, Schritt, Version, Gerätetyp, Sprache – keine Orte, keine Wetterdaten');
ok(rec.trip === null, 'Fahrt ohne Häkchen nicht gespeichert');
ok(meta.get(key) && meta.get(key).e === 'anna@example.org', 'Eigentümer in den Metadaten (für die Kontolöschung)');
ok(mails.length === 1 && !mails[0].subject.includes('Rangliste') && !mails[0].text.includes('Rangliste') && !/onerror/.test(mails[0].subject + mails[0].text), 'Hinweis-Mail an den Admin ohne Inhalt');
r = await send(cA, { text: 'Mit Fahrt bitte', withTrip: true, trip: { label: 'Hasle, Di. 09:00', kind: 'alpen', lv: 1, path: [[46.9, 7.6]], wx: 3 } }); j = await r.json();
{ const t = JSON.parse(store.get('fb:' + j.id)).trip; ok(t && t.label === 'Hasle, Di. 09:00' && t.lv === 1 && !('path' in t) && !('wx' in t), 'mit Häkchen: nur Bezeichnung, Art und Ampel der Fahrt') }
// Länge
ok((await send(cA, { text: 'x'.repeat(2001) })).status === 400, 'mehr als 2000 Zeichen abgelehnt');
ok((await send(cA, { text: ' a ' })).status === 400, 'leere Rückmeldung abgelehnt');
// Mail gestört: Speichern klappt trotzdem
mailFail = true; r = await send(cA, { text: 'Versand gestört, trotzdem speichern' }); j = await r.json(); mailFail = false;
ok(j.ok && store.has('fb:' + j.id), 'Fehler beim Mailversand verhindert das Speichern nicht');
// Admin sieht, Fremder nicht
j = await (await list(ADM)).json(); ok(j.fb.length === 3 && j.unread === 3 && j.fb[0].at >= j.fb[2].at, 'Admin sieht alle Rückmeldungen, neueste zuerst');
r = await list(FREMD); ok(r.status === 403 && !/Rangliste/.test(await r.text()), 'anderer Nutzer sieht die Liste nicht (403)');
r = await adm.onRequestPost(Object.assign({ request: rq('/api/admin/feedback', { cookie: cB, body: { id: rec.id, del: true } }), env }, FREMD)); ok(r.status === 403 && store.has(key), 'anderer Nutzer kann nicht löschen');
// gelesen, löschen
await adm.onRequestPost(Object.assign({ request: rq('/api/admin/feedback', { body: { id: rec.id, read: true } }), env }, ADM)); j = await (await list(ADM)).json();
ok(j.unread === 2 && j.fb.find(x => x.id === rec.id).read === true, 'als gelesen markiert');
await adm.onRequestPost(Object.assign({ request: rq('/api/admin/feedback', { body: { id: rec.id, del: true } }), env }, ADM)); ok(!store.has(key), 'Admin löscht eine Rückmeldung');
// Drosselung
let last = null; for (let i = 0; i < 12; i++) last = await send(cB, { text: 'Nummer ' + i });
j = await (await list(ADM)).json(); ok(last.status === 429 && j.fb.filter(x => x.email === 'bert@example.org').length === 10, 'höchstens 10 Rückmeldungen je Konto und Tag');
// keine Protokolleinträge mit Inhalt
ok(![...store.keys()].some(k => k.startsWith('log:') && /Rangliste|Nummer|Versand gestört/.test(store.get(k))), 'kein Protokolleintrag mit Inhalt');
ok([...store.keys()].some(k => /^stat:fb:\d{4}-\d\d-\d\d$/.test(k) && +store.get(k) >= 10), 'Tageszähler ohne Inhalt');
// Kontolöschung
const nA = [...store.keys()].filter(k => k.startsWith('fb:') && JSON.parse(store.get(k)).email === 'anna@example.org').length;
await A.wipeUser(env, 'anna@example.org');
ok(nA >= 2 && ![...store.keys()].some(k => k.startsWith('fb:') && JSON.parse(store.get(k)).email === 'anna@example.org') && ![...store.keys()].some(k => k.startsWith('fbn:anna')), 'Kontolöschung löscht eigene Rückmeldungen und Zähler');
ok([...store.keys()].filter(k => k.startsWith('fb:')).length === 10, 'Rückmeldungen anderer bleiben');
// Darstellung in der Verwaltung: immer über esc() (Text als Text)
{ const fs = await import('node:fs'), h = fs.readFileSync(R + 'admin.html', 'utf8'), m = h.match(/async function fbs\(\)[\s\S]*?\nfbs\(\);/), src = m ? m[0] : '';
  ok(/esc\(f\.text\)/.test(src) && /esc\(f\.name\)/.test(src) && /esc\(f\.trip\.label\)/.test(src) && !/\+f\.text\+|\+f\.name\+/.test(src), 'Verwaltung gibt Text, Name und Fahrt nur maskiert aus');
  const esc = (h.match(/esc=s=>String\(.*?\[c\]\)\)/) || [''])[0] + ';'; const E = esc ? new Function('const ' + esc + 'return esc')() : null; ok(E && E(XSS).indexOf('<') < 0, 'Maskierung der Verwaltung entschärft <img>/<script>') }
console.log(bad ? bad + ' von ' + n + ' Rückmelde-Tests fehlgeschlagen' : 'alle ' + n + ' Rückmelde-Tests bestanden'); process.exit(bad ? 1 : 0);
