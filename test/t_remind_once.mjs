/* G-S-06 Erinnerungen in Etappen: mehrere gleichzeitige Aufrufe verschicken jede Mail höchstens einmal (Sendebeleg je Konto und Anlass, Sperre je Etappe).
   KV nachgestellt mit Verzögerung und blätternder Liste. Aufruf: node test/t_remind_once.mjs */
const R = new URL('..', import.meta.url).pathname, A = await import(R + 'lib/auth.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
const s = new Map(), sl = () => new Promise(r => setTimeout(r, 1 + Math.random() * 4));
const kv = { get: async (k, o) => { await sl(); const v = s.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v) }, put: async (k, v) => { await sl(); s.set(k, v) }, delete: async k => { s.delete(k) },
  list: async ({ prefix, cursor, limit }) => { await sl(); const L = Math.min(1000, limit || 1000), all = [...s.keys()].filter(k => k.startsWith(prefix || '')).sort(), i = +(cursor || 0), page = all.slice(i, i + L); return { keys: page.map(name => ({ name })), list_complete: i + L >= all.length, cursor: String(i + L) } } };
const sent = new Map(); globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) { const to = JSON.parse(o.body).to[0]; sent.set(to, (sent.get(to) || 0) + 1) } return new Response('{}') };
const env = { CACHE: kv, RESEND_KEY: 't', MAIL_FROM: 'noreply@example.org' }, now = Date.now();
for (let i = 0; i < 300; i++) s.set('u:m' + String(i).padStart(3, '0') + '@example.org', JSON.stringify({ email: 'm' + String(i).padStart(3, '0') + '@example.org', vorname: 'M', plan: 'pro', per: 'y', until: now + 5 * 864e5, pays: [{ amt: 79 }] }));
for (let r = 0; r < 6; r++) await Promise.all([1, 2, 3, 4].map(() => A.remindDue(env, 'https://dev.balloonmanager.com')));
const dup = [...sent.values()].filter(x => x > 1).length;
ok(sent.size === 300, 'alle 300 fälligen Konten erreicht (' + sent.size + ')');
ok(dup === 0, 'keine Mail doppelt (' + dup + ' Konten mit mehr als einer Mail)');
console.log(bad ? bad + ' von ' + n + ' Erinnerungs-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Erinnerungs-Tests bestanden'); process.exit(bad ? 1 : 0);
