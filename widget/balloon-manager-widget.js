// Balloon Manager – Widget für den iPhone-Startbildschirm (App «Scriptable», gratis im App Store).
// Zeigt NUR Ampeln: grün / gelb / rot, grau = keine Daten. Zeilen = Art (R Region, A Alpen, W Weit, E Eco, G Gas), Spalten = Tag mit Morgen und Abend.
// Tippen öffnet Balloon Manager mit der Auswahl, welche Fahrt du ansehen willst.
//
// Einrichten (Anleitung auch in Balloon Manager → Mein Profil → Widget):
//   1. Dieses Skript in Scriptable als neues Skript einfügen, Name z. B. «Balloon Manager».
//   2. Widget-Schlüssel in Balloon Manager → Mein Profil → Widget erzeugen und kopieren.
//   3. Widget «Scriptable» auf den Startbildschirm legen, lange drücken → Widget bearbeiten → Script: «Balloon Manager»,
//      Parameter: den kopierten Schlüssel einfügen. (Oder das Skript einmal in Scriptable starten und den Schlüssel dort eingeben – er liegt dann im Schlüsselbund.)
// Der Schlüssel erlaubt nur das Lesen der Ampeln. Neu erzeugen oder widerrufen jederzeit im Profil. In dieser Datei steht kein Schlüssel.
// Schlüssel mit Vorsatz «dev:» (z. B. «dev:bmw_…») fragen die Testumgebung dev.balloonmanager.com ab.

const KC = 'balloon-manager-widget-key';
const HOSTS = { www: 'https://www.balloonmanager.com', dev: 'https://dev.balloonmanager.com' };
const COL = { g: new Color('#18a050'), y: new Color('#f0b400'), r: new Color('#d63031'), n: new Color('#8c96a0') };
const LANG = (Device.language && Device.language() || 'de').slice(0, 2);
const DAYN = { de: ['SO', 'MO', 'DI', 'MI', 'DO', 'FR', 'SA'], en: ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], fr: ['DI', 'LU', 'MA', 'ME', 'JE', 'VE', 'SA'] }[LANG] || ['SO', 'MO', 'DI', 'MI', 'DO', 'FR', 'SA'];
const WINN = { de: ['M', 'A'], en: ['AM', 'PM'], fr: ['M', 'S'] }[LANG] || ['M', 'A'];

// Schlüssel: Widget-Parameter vor Schlüsselbund; «dev:» wählt die Testumgebung
function parseKey(s) {
  s = String(s || '').trim(); let host = HOSTS.www;
  const m = /^(dev|www):(.*)$/.exec(s); if (m) { host = HOSTS[m[1]]; s = m[2].trim() }
  return /^bmw_[a-f0-9]{32}$/.test(s) ? { key: s, host } : null;
}
async function getKey() {
  let k = parseKey(args.widgetParameter);
  if (!k && Keychain.contains(KC)) k = parseKey(Keychain.get(KC));
  if (!k && !config.runsInWidget) {
    const a = new Alert(); a.title = 'Balloon Manager'; a.message = 'Widget-Schlüssel aus «Mein Profil → Widget» einfügen'; a.addTextField('bmw_…', ''); a.addAction('OK'); a.addCancelAction('Abbrechen');
    if (await a.present() === 0) { const v = a.textFieldValue(0); k = parseKey(v); if (k) Keychain.set(KC, v.trim()) }
  }
  return k;
}
async function load(k) {
  const r = new Request(k.host + '/api/widget'); r.headers = { 'x-bm-widget': k.key, accept: 'application/json' }; r.timeoutInterval = 20;
  const j = await r.loadJSON(); if (!j || j.error || !Array.isArray(j.rows)) throw new Error(j && j.code || 'daten'); return j;
}
function dot(st, c, d) { const s = st.addStack(); s.size = new Size(d, d); s.cornerRadius = d / 2; s.backgroundColor = COL[c] || COL.n; return s }
function build(j, k, fam) {
  const w = new ListWidget(); w.backgroundColor = Color.dynamic(new Color('#f7f9fb'), new Color('#16202a'));
  const fg = Color.dynamic(new Color('#1e2837'), new Color('#e1e8f0')), sub = Color.dynamic(new Color('#6b7785'), new Color('#93a1b0'));
  w.url = (j && j.open) || (k ? k.host : HOSTS.www) + '/login.html?r=%2F%23widget';
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000); w.setPadding(10, 10, 10, 10);
  if (!j) { const t = w.addText('BM'); t.font = Font.boldSystemFont(14); t.textColor = fg; w.addSpacer(4); const st = w.addStack(); const s = SFSymbol.named(k ? 'exclamationmark.triangle' : 'key'); const im = st.addImage(s.image); im.imageSize = new Size(18, 18); im.tintColor = sub; return w }
  const nDays = fam === 'small' ? Math.min(3, j.days.length) : j.days.length, D = fam === 'large' ? 16 : fam === 'small' ? 10 : 12, GAP = fam === 'small' ? 3 : 4, rows = fam === 'small' ? j.rows.slice(0, 5) : j.rows;
  const LW = fam === 'small' ? 12 : 16, fs = fam === 'large' ? 13 : fam === 'small' ? 9 : 11;
  // Kopf: Tag über seinen beiden Fenstern, darunter M/A
  const h = w.addStack(); h.layoutHorizontally(); h.addSpacer(LW);
  for (let i = 0; i < nDays; i++) { const c = h.addStack(); c.size = new Size(2 * D + GAP, 0); c.layoutHorizontally(); c.addSpacer(); const t = c.addText(DAYN[new Date(j.days[i] + 'T12:00:00Z').getUTCDay()]); t.font = Font.semiboldSystemFont(fs); t.textColor = fg; c.addSpacer(); if (i < nDays - 1) h.addSpacer(GAP * 2) }
  if (fam !== 'small') { const h2 = w.addStack(); h2.layoutHorizontally(); h2.addSpacer(LW);
    for (let i = 0; i < nDays; i++) { for (let x = 0; x < 2; x++) { const c = h2.addStack(); c.size = new Size(D, 0); c.layoutHorizontally(); c.addSpacer(); const t = c.addText(WINN[x]); t.font = Font.systemFont(fs - 2); t.textColor = sub; c.addSpacer(); if (x === 0) h2.addSpacer(GAP) } if (i < nDays - 1) h2.addSpacer(GAP * 2) } }
  w.addSpacer(GAP);
  for (const r of rows) { const st = w.addStack(); st.layoutHorizontally(); st.centerAlignContent();
    const lc = st.addStack(); lc.size = new Size(LW, D); const t = lc.addText(r.a); t.font = Font.boldSystemFont(fs); t.textColor = fg;
    for (let i = 0; i < nDays; i++) { dot(st, r.c[2 * i], D); st.addSpacer(GAP); dot(st, r.c[2 * i + 1], D); if (i < nDays - 1) st.addSpacer(GAP * 2) }
    w.addSpacer(GAP) }
  w.addSpacer();
  return w;
}
const fam = config.widgetFamily || 'medium';
const k = await getKey();
let j = null; if (k) { try { j = await load(k) } catch (e) { j = null } }
const widget = build(j, k, fam);
if (config.runsInWidget) Script.setWidget(widget); else if (fam === 'small') await widget.presentSmall(); else if (fam === 'large') await widget.presentLarge(); else await widget.presentMedium();
Script.complete();
