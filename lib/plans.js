/* Balloon Manager – Pakete an EINER Stelle: Namen (de/en/fr), Preise (Monat/Jahr) in CHF, EUR und USD (feste Preise je Währung, keine Umrechnung), Reiter, Live, Funktionen für die Einstiegsseite.
   Die internen Kennungen bleiben std / pro / full (so stehen sie in den Konten) – nur Namen und Inhalt ändern sich:
   Standard → Startwiese, Pro → Aufwind, Vollversion → Höhenflug. Preise lassen sich über Umgebungsvariablen übersteuern: PRICE_PRO_M, PRICE_PRO_Y, PRICE_FULL_M, PRICE_FULL_Y gelten für CHF, dazu je Währung PRICE_PRO_Y_EUR, PRICE_FULL_M_USD usw.
   Bezahlt wird je Laufzeit einmal (PayPal an die hinterlegte Adresse oder Twint), ohne automatische Abbuchung; vor Ablauf kommt eine Zahlungsaufforderung. */
/* Mina (KI-Co-Pilotin) bewerben? EIN Schalter für Paketkarten, Paketmatrix, Einstiegsseiten (tools/landing.js), Abo-Seite, Upgrade-Mail und hilfe.html.
   Aus, solange Mina abgeschaltet ist (Entscheid David, Dezember 2026). Mina selbst schaltet der Server (MINA=on); Code, Bilder und Tests bleiben. */
export const MINA_SHOW = false;
export const PLAN_CFG = {
  std: { name: { de: 'Startwiese', en: 'Launch Field', fr: 'Aire d’envol' }, price: { CHF: { m: 0, y: 0 }, EUR: { m: 0, y: 0 }, USD: { m: 0, y: 0 } }, live: false, watch: false, mina: false,
    tabs: ['region', 'lift', 'setup', 'nach'],
    feat: { de: ['Region: Fahrfenster, Trajektorien, Messstationen', 'Tragkraft', 'Nachrechnen mit eigenem Track (GPX, KML, IGC, Cockpit)'],
      en: ['Region: flight windows, trajectories, weather stations', 'Lift calculator', 'Recalculate with your own track (GPX, KML, IGC, cockpit)'],
      fr: ['Région : créneaux de vol, trajectoires, stations météo', 'Force ascensionnelle', 'Recalcul avec ta propre trace (GPX, KML, IGC, cockpit)'] } },
  pro: { name: { de: 'Aufwind', en: 'Updraft', fr: 'Ascendance' }, price: { CHF: { m: 9, y: 79 }, EUR: { m: 10, y: 89 }, USD: { m: 12, y: 99 } }, live: false, watch: true, mina: true,
    tabs: ['region', 'lift', 'setup', 'nach', 'wetter', 'weit'],
    feat: { de: ['Alles aus Startwiese', 'Wetterkarte mit Wind in Bewegung', 'Weit- und Nachtfahrt', 'Fahrt beobachten (Mail bei Änderungen)', 'Strasi-Modell', 'Mina, KI-Co-Pilotin'],
      en: ['Everything in Launch Field', 'Weather map with wind in motion', 'Long-distance and night flights', 'Watch a flight (email on changes)', 'Strasi model', 'Mina, AI co-pilot'],
      fr: ['Tout de l’Aire d’envol', 'Carte météo avec vent en mouvement', 'Vols de distance et de nuit', 'Surveiller un vol (e-mail en cas de changement)', 'Modèle Strasi', 'Mina, copilote IA'] } },
  full: { name: { de: 'Höhenflug', en: 'High Flight', fr: 'Haut vol' }, price: { CHF: { m: 19, y: 169 }, EUR: { m: 21, y: 189 }, USD: { m: 24, y: 215 } }, live: true, watch: true, mina: true,
    tabs: null,
    feat: { de: ['Alles aus Aufwind', 'Alpen- und Gebirgsüberquerung', 'Gasballon', 'Eco Flight', 'Live-Cockpit an Bord', 'Live: Fahrt verfolgen und teilen', 'Meine Piloten mit Push'],
      en: ['Everything in Updraft', 'Alpine and mountain crossing', 'Gas balloon', 'Eco Flight', 'Live cockpit on board', 'Live: follow and share flights', 'My pilots with push'],
      fr: ['Tout d’Ascendance', 'Traversée des Alpes et des montagnes', 'Ballon à gaz', 'Eco Flight', 'Cockpit en direct à bord', 'En direct : suivre et partager les vols', 'Mes pilotes avec notifications'] } }
};
if (!MINA_SHOW) for (const k in PLAN_CFG) for (const l in PLAN_CFG[k].feat) PLAN_CFG[k].feat[l] = PLAN_CFG[k].feat[l].filter(f => !/^Mina\b/.test(f));
export const ORDER = ['std', 'pro', 'full'];
/* Reiter im Paket? (full: alle) – gilt im Browser (Anzeige) und auf dem Server (Skripte, gesicherte Fahrten) */
export const tabOk = (plan, tab) => { const c = PLAN_CFG[plan]; return !!c && (c.tabs == null || c.tabs.includes(tab)) };
export const DAYS_OF = { m: 30, y: 365 };
/* Zahlungsaufforderung vor Ablauf (Tage vorher) und kulante Frist danach */
export const REMIND = { m: [5, 1], y: [30, 7] };
export const GRACE_DAYS = 3;
/* Währungen: CHF ist die Hauptwährung; Vorschlag nach Land (CH/LI → CHF, Euro-Länder → EUR, sonst USD) */
export const CURS = ['CHF', 'EUR', 'USD'];
export const curOk = c => CURS.includes(c) ? c : null;
const EURO = ['AT', 'BE', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES', 'AD', 'MC', 'SM', 'VA', 'ME', 'XK'];
export const curForLand = land => { const l = String(land || '').toUpperCase(); return !l || l === 'CH' || l === 'LI' ? 'CHF' : EURO.includes(l) ? 'EUR' : 'USD' };
/* Währung eines Kontos: die der letzten Zahlung (Vorgabe für die Verlängerung), sonst die gewählte (u.cur), sonst nach Land; Bestandskonten ohne Angabe: CHF */
export const curOfUser = u => { const p = u && (u.pays || []).filter(x => x && curOk(x.cur)).slice(-1)[0]; return p ? p.cur : u && curOk(u.cur) ? u.cur : u && u.land ? curForLand(u.land) : 'CHF' };
export const priceOf = (env, plan, per, cur) => { cur = curOk(cur) || 'CHF'; const k = 'PRICE_' + (plan === 'full' ? 'FULL' : 'PRO') + '_' + (per === 'm' ? 'M' : 'Y') + (cur === 'CHF' ? '' : '_' + cur), v = +(env && env[k]); return v > 0 ? v : PLAN_CFG[plan].price[cur][per === 'm' ? 'm' : 'y'] };
/* Willkommensrabatt: INTRO_PCT % (Standard 20) auf das ERSTE Jahr – nur beim Jahresabschluss und nur für Konten ohne frühere bezahlte Zahlung
   (Testphase, Team, Admin-Freischaltung ohne Betrag zählen nicht). Verlängerung danach zum vollen Preis. Monatsabo ohne Rabatt. Den Betrag rechnet nur der Server. */
export const introPct = env => { const v = env && env.INTRO_PCT; if (v == null || v === '') return 20; const n = +v; return isFinite(n) ? Math.max(0, Math.min(90, n)) : 20 };
const r2 = x => Math.round(x * 100) / 100;
export const introPrice = (env, plan, cur) => r2(priceOf(env, plan, 'y', cur) * (1 - introPct(env) / 100));
export const paidBefore = u => !!(u && (u.pays || []).some(p => +p.amt > 0));
export const introOk = (env, u) => !!u && !u.team && !paidBefore(u) && introPct(env) > 0;
/* Betrag für dieses Konto: { amt, full, intro } – amt ist das, was bezahlt werden muss */
export function priceFor(env, plan, per, u, cur) { cur = curOk(cur) || 'CHF'; const full = priceOf(env, plan, per, cur), intro = per !== 'm' && introOk(env, u); return { amt: intro ? introPrice(env, plan, cur) : full, full, intro, cur } }
/* gültige Zahlung einer Bestellung: nur in der Währung der Bestellung, Betrag = der berechnete (evtl. rabattierte) oder der volle Preis dieser Währung – weniger nie */
export const amtOk = (env, ord, paid, cur) => { const v = +paid, oc = curOk(ord.cur) || 'CHF'; if (!isFinite(v) || (cur != null && cur !== oc)) return false; const full = priceOf(env, ord.plan, ord.per, oc); return Math.abs(v - ord.amt) < 0.001 || Math.abs(v - full) < 0.001 || (ord.full != null && Math.abs(v - ord.full) < 0.001) };
/* Paketmatrix der Einstiegsseite: Zeilen = Funktionen, je Paket ab wann enthalten (eine Quelle mit den Reitern oben) */
const MATRIX_ALL = [
  { k: 'region', from: 'std', de: 'Region: Fahrfenster, Trajektorien, Messstationen', en: 'Region: flight windows, trajectories, stations', fr: 'Région : créneaux, trajectoires, stations' },
  { k: 'lift', from: 'std', de: 'Tragkraft', en: 'Lift calculator', fr: 'Force ascensionnelle' },
  { k: 'nach', from: 'std', de: 'Nachrechnen mit eigenem Track', en: 'Recalculate with your own track', fr: 'Recalcul avec ta propre trace' },
  { k: 'wetter', from: 'pro', de: 'Wetterkarte mit Wind in Bewegung', en: 'Weather map with moving wind', fr: 'Carte météo avec vent animé' },
  { k: 'weit', from: 'pro', de: 'Weit- und Nachtfahrt', en: 'Long-distance and night flights', fr: 'Vols de distance et de nuit' },
  { k: 'watch', from: 'pro', de: 'Fahrt beobachten (Mail bei Änderungen)', en: 'Watch a flight (email on changes)', fr: 'Surveiller un vol (e-mail)' },
  { k: 'mina', from: 'pro', de: 'Mina, KI-Co-Pilotin', en: 'Mina, AI co-pilot', fr: 'Mina, copilote IA' },
  { k: 'strasi', from: 'pro', de: 'Strasi-Modell', en: 'Strasi model', fr: 'Modèle Strasi' },
  { k: 'alpen', from: 'full', de: 'Alpen- und Gebirgsüberquerung', en: 'Alpine and mountain crossing', fr: 'Traversée des Alpes et des montagnes' },
  { k: 'gas', from: 'full', de: 'Gasballon', en: 'Gas balloon', fr: 'Ballon à gaz' },
  { k: 'eco', from: 'full', de: 'Eco Flight', en: 'Eco Flight', fr: 'Eco Flight' },
  { k: 'cockpit', from: 'full', de: 'Live-Cockpit an Bord', en: 'Live cockpit on board', fr: 'Cockpit en direct à bord' },
  { k: 'live', from: 'full', de: 'Live: Fahrt verfolgen und teilen', en: 'Live: follow and share flights', fr: 'En direct : suivre et partager' },
  { k: 'piloten', from: 'full', de: 'Meine Piloten mit Push', en: 'My pilots with push', fr: 'Mes pilotes avec notifications' }
];
export const MATRIX = MATRIX_ALL.filter(r => MINA_SHOW || r.k !== 'mina');
export const hasFeat = (plan, row) => ORDER.indexOf(plan) >= ORDER.indexOf(row.from);
/* öffentliche Fassung (Einstiegsseite, Tarifseite): Namen, Preise, Rabatt, Funktionen – keine Geheimnisse */
export function plansPublic(env) {
  const o = {}; for (const k of ORDER) { const c = PLAN_CFG[k]; const pr = cur => k === 'std' ? { m: 0, y: 0 } : { m: priceOf(env, k, 'm', cur), y: priceOf(env, k, 'y', cur) };
    /* price = CHF (wie bisher), prices = alle Währungen; intro.y = CHF, intro.cur = je Währung */
    o[k] = { name: c.name, price: pr('CHF'), prices: Object.fromEntries(CURS.map(x => [x, pr(x)])), intro: k === 'std' || !introPct(env) ? null : { pct: introPct(env), y: introPrice(env, k, 'CHF'), cur: Object.fromEntries(CURS.map(x => [x, introPrice(env, k, x)])) }, feat: c.feat, live: c.live, tabs: c.tabs } }
  return o;
}
/* Testphase: Hinweis «Noch X Tage alles frei» ab TRIAL_HINT Tagen vor Ende; Erinnerungsmails 3 Tage vor Ende und am Tag danach */
export const TRIAL_HINT = 5, TRIAL_MAIL = { before: 3, after: 1 };
