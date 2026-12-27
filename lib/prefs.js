/* Einstellungen je Konto in der Cloud («ein Konto, jedes Gerät gleich»). Das Gerät ist nur Zwischenspeicher für offline.
   Ablage: EIN KV-Eintrag je Nutzer  pref:<email> = { schema, rev, at, f: { <feld>: { v, t } } }   (keine Voll-Scans, ein Lesen + ein Schreiben je Abgleich)
   Felder: «set.<Schlüssel>» (je oberster Schlüssel der App-Einstellungen), «lang», «lay», «base», «cockpit», «tour», … – je Feld ein Zeitstempel t (ms, vom Gerät).
   Zusammenführen je Feld: jüngster Zeitstempel gewinnt. Echter Konflikt (das Gerät überschreibt einen Serverwert, den es noch nicht kannte):
   die ältere Fassung bleibt 30 Tage unter prefold:<email>:<feld>:<t> erhalten – nichts geht still verloren.
   Grenzen: höchstens MAXBYTES je Nutzer, höchstens MAXFIELDS Felder, Feldnamen nur [a-zA-Z0-9._-], keine Schlüssel/Passwörter (Feldnamen mit key/token/secret/pass werden abgelehnt). */
export const SCHEMA = 1, MAXBYTES = 256 * 1024, MAXFIELDS = 400, OLD_TTL = 30 * 86400;
export const pkey = email => 'pref:' + email;
export const okField = k => typeof k === 'string' && k.length <= 80 && /^[a-zA-Z0-9._-]+$/.test(k) && !/(key|token|secret|passw|pwd)/i.test(k);
export const empty = () => ({ schema: SCHEMA, rev: 0, at: 0, f: {} });
/* Zusammenführen: cur = Serverstand, ch = { feld: { v, t } } vom Gerät, since = letzter Abgleich des Geräts (ms).
   → { next, applied: [feld], kept: [feld] (Server neuer), conflicts: [{ k, old }], rejected: [feld] } */
/* legacy = Gerät mit altem sync.js (meldet keine Version): sein «since» stimmt nicht – Startplätze immer vereinigen statt ersetzen */
export function merge(cur, ch, since, now, legacy) {
  const next = { schema: SCHEMA, rev: (cur.rev || 0) + 1, at: now, f: Object.assign({}, cur.f) }, out = { next, applied: [], kept: [], conflicts: [], rejected: [] };
  for (const k of Object.keys(ch || {})) {
    const c = ch[k]; if (!okField(k) || !c || typeof c !== 'object' || !isFinite(+c.t)) { out.rejected.push(k); continue }
    const t = Math.min(+c.t, now + 60000), s = cur.f[k];
    if (s && s.t > t) { out.kept.push(k); continue }
    if (s && s.t > (legacy && k === 'set.sites' ? 0 : +since || 0) && JSON.stringify(s.v) !== JSON.stringify(c.v)) { out.conflicts.push({ k, old: s });
      /* Startplätze: Plätze, die ein anderes Gerät inzwischen ergänzt hat, dürfen nicht verschwinden (David 27.12.2026: sieben Pyrenäen-Plätze weg) – fehlende Einträge des Kontos anhängen;
         das Gerät bekommt die vereinigte Liste zurück (kept). Ein gelöschter Platz kann so wieder auftauchen, ein verlorener nicht. */
      if (k === 'set.sites' && Array.isArray(s.v) && Array.isArray(c.v)) { const ids = new Set(c.v.map(x => x && x.id)), add = s.v.filter(x => x && !ids.has(x.id));
        if (add.length) { next.f[k] = { v: c.v.concat(add), t: t + 1 }; out.applied.push(k); out.kept.push(k); continue } } }
    if (c.v === null || c.v === undefined) next.f[k] = { v: null, t }; else next.f[k] = { v: c.v, t };
    out.applied.push(k) }
  if (Object.keys(next.f).length > MAXFIELDS) return Object.assign(out, { error: 'fields' });
  if (JSON.stringify(next).length > MAXBYTES) return Object.assign(out, { error: 'size' });
  return out;
}
export async function load(kv, email) { return (await kv.get(pkey(email), { type: 'json' }).catch(() => null)) || empty() }
export async function save(kv, email, P) { await kv.put(pkey(email), JSON.stringify(P)) }
export async function keepOld(kv, email, conflicts) { for (const c of conflicts) await kv.put('prefold:' + email + ':' + c.k + ':' + c.old.t, JSON.stringify(c.old), { expirationTtl: OLD_TTL }) }
