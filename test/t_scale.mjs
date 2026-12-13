/* S-10 Viele Einträge: Kontolöschung, Erinnerungs-Mails und Fahrt-Mail bleiben unter der Grenze von ~1000 KV-Zugriffen je Aufruf.
   KV ist nachgestellt (Listen blättern zu 1000, Metadaten), jeder Zugriff wird gezählt. Aufruf: node test/t_scale.mjs */
const R = new URL('..', import.meta.url).pathname;
const A = await import(R + 'lib/auth.js'), T = await import(R + 'lib/track.js'), D = await import(R + 'lib/trackdone.js');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
function mkKV() { const s = new Map(); let ops = 0; return { s, ops: () => ops, reset: () => { ops = 0 },
  get: async (k, o) => { ops++; const v = s.get(k); if (v == null) return null; return o && o.type === 'json' ? JSON.parse(v.v) : v.v },
  put: async (k, v, o) => { ops++; s.set(k, { v, m: o && o.metadata || null }) }, delete: async k => { ops++; s.delete(k) },
  list: async ({ prefix, cursor, limit }) => { ops++; const L = Math.min(1000, limit || 1000), all = [...s.keys()].filter(k => k.startsWith(prefix || '')).sort(), i = +(cursor || 0), page = all.slice(i, i + L); return { keys: page.map(name => ({ name, metadata: s.get(name).m })), list_complete: i + L >= all.length, cursor: String(i + L) } } } }
globalThis.fetch = async () => new Response('{}');
/* 1 Kontolöschung mit 2500 fremden Fahrten (neues Format), 300 alten Fahrten ohne Metadaten, 1500 Fehlerberichten anderer */
{ const kv = mkKV(), env = { CACHE: kv }, now = Date.now(), me = 'weg@example.org';
  await kv.put('u:' + me, JSON.stringify({ email: me, vorname: 'W', name: 'X', pv: 0 }));
  for (let i = 0; i < 2500; i++) await T.putRide(kv, { id: 'f' + i.toString(16).padStart(15, '0'), owner: 'o' + (i % 50) + '@example.org', t0: now, arch: true }, now);
  for (let i = 0; i < 300; i++) kv.s.set('trk:a' + i.toString(16).padStart(15, '0'), { v: JSON.stringify({ id: 'a' + i, owner: 'alt@example.org' }), m: null });
  const mine = []; for (let i = 0; i < 6; i++) { const id = 'e' + i.toString(16).padStart(15, '0'); mine.push(id); await T.putRide(kv, { id, owner: me, t0: now, arch: true, status: 'ended' }, now); await T.bookAdd(kv, me, id); await kv.put('trkb:' + id + ':0', '[]') }
  for (let i = 0; i < 1500; i++) await kv.put('bug:b' + i, JSON.stringify({ id: 'b' + i, email: 'x' + i + '@example.org', text: '' }), { metadata: { e: 'x' + i + '@example.org' } });
  await kv.put('bug:mine', JSON.stringify({ id: 'mine', email: me, text: '' }), { metadata: { e: me } });
  kv.reset(); let err = null; try { await A.wipeUser(env, me) } catch (e) { err = e }
  ok(!err && kv.ops() < 1000, 'Kontolöschung bei ~4300 fremden Einträgen: ' + kv.ops() + ' KV-Zugriffe (< 1000)');
  ok(!kv.s.has('u:' + me) && mine.every(id => !kv.s.has('trk:' + id) && !kv.s.has('trkb:' + id + ':0')) && !kv.s.has('bug:mine'), 'eigene Fahrten, Punktblöcke und Fehlerberichte gelöscht');
  ok(kv.s.has('trk:f' + '0'.repeat(15)) && kv.s.has('bug:b1'), 'fremde Einträge bleiben') }
/* 2 Erinnerungs-Mails bei 2500 Konten: jeder Lauf < 1000 Zugriffe, nach einigen Läufen sind alle Fälligen erreicht */
{ const kv = mkKV(), sent = new Set(); globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) sent.add(JSON.parse(o.body).to[0]); return new Response('{}') };
  const env = { CACHE: kv, RESEND_KEY: 'test', MAIL_FROM: 'noreply@example.org' }, now = Date.now();
  for (let i = 0; i < 2500; i++) await kv.put('u:r' + String(i).padStart(4, '0') + '@example.org', JSON.stringify({ email: 'r' + String(i).padStart(4, '0') + '@example.org', vorname: 'R', plan: 'pro', per: 'y', until: now + 5 * 864e5, pays: [{ amt: 79 }] }));
  let runs = 0, maxOps = 0; for (; runs < 30 && sent.size < 2500; runs++) { kv.reset(); await A.remindDue(env, 'https://dev.balloonmanager.com', true); maxOps = Math.max(maxOps, kv.ops()) }
  ok(sent.size === 2500 && maxOps < 1000, 'Erinnerungen an 2500 Konten in ' + runs + ' Läufen, höchstens ' + maxOps + ' KV-Zugriffe je Lauf');
  kv.reset(); const before = sent.size; await A.remindDue(env, 'https://dev.balloonmanager.com'); ok(sent.size === before, 'am selben Tag kein zweiter Durchlauf mehr') }
/* 3 Mail nach einer Live-Fahrt bei 3000 Lerneinträgen anderer */
{ const kv = mkKV(), env = { CACHE: kv, RESEND_KEY: 'test', MAIL_FROM: 'noreply@example.org' }; let mailed = 0; globalThis.fetch = async u => { if (String(u).includes('resend')) mailed++; return new Response('{}') };
  for (let i = 0; i < 3000; i++) kv.s.set('nach:z' + i + '@example.org:' + i, { v: JSON.stringify({ id: String(i), tracks: [{ seg: [[500, 1, 10, 10, 90, 90]] }] }), m: null });
  await kv.put('u:p@example.org', JSON.stringify({ email: 'p@example.org', vorname: 'P' }));
  const r = { id: 'r1', owner: 'p@example.org', title: 'T', status: 'ended', blk: [], tail: [], plan: [] };
  await kv.put(T.akey('r1'), JSON.stringify({ post: { ver: 1, by: 'x' } }));
  kv.reset(); let err = null; try { await D.finishRide(env, kv, r, null, { getUser: A.getUser, sendMail: A.sendMail, mailReady: A.mailReady, payEmail: A.payEmail, tooMany: A.tooMany, origin: 'https://dev.balloonmanager.com' }) } catch (e) { err = e }
  ok(!err && kv.ops() < 1000 && mailed === 1, 'Fahrt-Mail bei 3000 Lerneinträgen: ' + kv.ops() + ' KV-Zugriffe, Mail verschickt (' + mailed + ')' + (err ? ' ' + err.message : '')) }
console.log(bad ? bad + ' von ' + n + ' Skalierungs-Tests FEHLGESCHLAGEN' : 'alle ' + n + ' Skalierungs-Tests bestanden'); process.exit(bad ? 1 : 0);
