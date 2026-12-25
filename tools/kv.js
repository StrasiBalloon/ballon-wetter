/* Zugriff auf den Cloudflare-Speicher (KV) über die Cloudflare-Schnittstelle – für die GitHub-Aktionen «Überwachung» und «Lernen».
   Braucht CF_API_TOKEN (nur «Workers KV Storage: Edit»), CF_ACCOUNT_ID und CF_KV_ID. Zum Testen ohne Cloudflare: KV_FILE=<Datei.json>. */
const fs = require('fs');
/* Der echte Netzabruf wird beim Laden festgehalten: tools/headless.js ersetzt später das globale fetch durch eine Attrappe für die App
   (jede Netzadresse → 404). Ohne das gingen nach dem Start der Rechnung weder E-Mails hinaus noch wurden Fahrten gespeichert. */
const netFetch = globalThis.fetch;
function make(env) {
  env = env || process.env;
  if (env.KV_FILE) { const f = env.KV_FILE, rd = () => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}, wr = o => fs.writeFileSync(f, JSON.stringify(o, null, 1));
    return { ok: true, list: async p => Object.keys(rd()).filter(k => k.startsWith(p)), get: async k => { const v = rd()[k]; return v == null ? null : JSON.parse(v) }, put: async (k, v) => { const o = rd(); o[k] = JSON.stringify(v); wr(o) }, del: async k => { const o = rd(); delete o[k]; wr(o) } } }
  const ok = !!(env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_KV_ID), base = 'https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/storage/kv/namespaces/' + env.CF_KV_ID, H = { authorization: 'Bearer ' + env.CF_API_TOKEN };
  const call = async (u, o) => { const r = await netFetch(base + u, Object.assign({ headers: H }, o)); if (!r.ok && r.status !== 404) throw new Error('Cloudflare-Speicher: HTTP ' + r.status); return r };
  return { ok,
    list: async prefix => { const out = []; let cur = ''; do { const j = await (await call('/keys?limit=1000&prefix=' + encodeURIComponent(prefix) + (cur ? '&cursor=' + encodeURIComponent(cur) : ''))).json(); (j.result || []).forEach(k => out.push(k.name)); cur = j.result_info && j.result_info.cursor || '' } while (cur); return out },
    get: async k => { const r = await call('/values/' + encodeURIComponent(k)); if (r.status === 404) return null; try { return JSON.parse(await r.text()) } catch (e) { return null } },
    put: async (k, v, ttl) => { const r = await call('/values/' + encodeURIComponent(k) + (ttl ? '?expiration_ttl=' + Math.max(60, Math.round(ttl)) : ''), { method: 'PUT', headers: Object.assign({ 'content-type': 'text/plain' }, H), body: JSON.stringify(v) }); if (!r.ok) throw new Error('Cloudflare-Speicher: Schreiben HTTP ' + r.status) },
    del: async k => { await call('/values/' + encodeURIComponent(k), { method: 'DELETE' }) } };
}
/* att (optional): Anhänge [{ filename, content (base64) }] */
async function mail(to, subject, text, env, html, att) { env = env || process.env; if (env.MAIL_OUT) { fs.appendFileSync(env.MAIL_OUT, JSON.stringify({ to, subject, text, html: html || undefined, att: att ? att.map(a => ({ filename: a.filename, bytes: Buffer.from(a.content, 'base64').length, pages: /\.pdf$/.test(a.filename || '') ? (Buffer.from(a.content, 'base64').toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length : undefined })) : undefined }) + '\n'); return true } if (!env.RESEND_KEY || !env.MAIL_FROM) return false;
  try { const r = await netFetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ from: env.MAIL_FROM, to: [to], subject, text }, html ? { html } : {}, att && att.length ? { attachments: att } : {})) }); if (!r.ok) console.log('E-Mail-Dienst lehnt ab: HTTP ' + r.status + await why(r, env)); return r.ok } catch (e) { console.log('E-Mail-Dienst nicht erreichbar'); return false } }
/* Grund einer Ablehnung fürs (öffentliche) Protokoll: Fehlername und Meldung des Dienstes ohne E-Mail-Adressen, dazu Hinweise auf falsch eingetragene Secrets – nie deren Inhalt. */
async function why(r, env) { let nm = '', msg = '', js = true; try { const t = await r.text(); try { const j = JSON.parse(t); nm = String(j.name || j.error || ''); msg = String(j.message || '') } catch (e) { js = false } } catch (e) { js = false }
  const hint = [];
  if (!js) hint.push('Antwort ist kein JSON');
  if (!/^re_[A-Za-z0-9_]{8,}$/.test(String(env.RESEND_KEY).trim())) hint.push('RESEND_KEY hat nicht die Form «re_…»');
  if (String(env.RESEND_KEY) !== String(env.RESEND_KEY).trim() || String(env.MAIL_FROM) !== String(env.MAIL_FROM).trim()) hint.push('Secret mit Leerzeichen oder Zeilenumbruch am Rand');
  if (!/^([^<>@]*<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/.test(String(env.MAIL_FROM).trim())) hint.push('MAIL_FROM hat nicht die Form «Name <adresse@domain>»');
  msg = msg.replace(/[\w.+-]+@[\w.-]+/g, '…').replace(/[^\wäöüÄÖÜ .,:…-]/g, '').slice(0, 120);
  return (nm ? ' (' + nm.replace(/[^a-z_]/gi, '').slice(0, 40) + ')' : '') + (msg ? ' – ' + msg : '') + (hint.length ? ' [' + hint.join('; ') + ']' : '') }
module.exports = { make, mail };
