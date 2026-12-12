/* Balloon Manager – Pakete an EINER Stelle: Namen (de/en/fr), Preise (Monat/Jahr, CHF = EUR), Reiter, Live, Funktionen für die Einstiegsseite.
   Die internen Kennungen bleiben std / pro / full (so stehen sie in den Konten) – nur Namen und Inhalt ändern sich:
   Standard → Startwiese, Pro → Aufwind, Vollversion → Höhenflug. Preise lassen sich über Umgebungsvariablen übersteuern (PRICE_PRO_M, PRICE_PRO_Y, PRICE_FULL_M, PRICE_FULL_Y).
   Bezahlt wird je Laufzeit einmal (PayPal an die hinterlegte Adresse oder Twint), ohne automatische Abbuchung; vor Ablauf kommt eine Zahlungsaufforderung. */
export const PLAN_CFG = {
  std: { name: { de: 'Startwiese', en: 'Launch Field', fr: 'Aire d’envol' }, price: { m: 0, y: 0 }, live: false, watch: false,
    tabs: ['region', 'lift', 'setup', 'nach'],
    feat: { de: ['Region: Fahrfenster, Trajektorien, Messstationen', 'Tragkraft', 'Nachrechnen mit eigenem Track (GPX, KML, IGC, Cockpit)'],
      en: ['Region: flight windows, trajectories, weather stations', 'Lift calculator', 'Recalculate with your own track (GPX, KML, IGC, cockpit)'],
      fr: ['Région : créneaux de vol, trajectoires, stations météo', 'Force ascensionnelle', 'Recalcul avec ta propre trace (GPX, KML, IGC, cockpit)'] } },
  pro: { name: { de: 'Aufwind', en: 'Updraft', fr: 'Ascendance' }, price: { m: 9, y: 79 }, live: false, watch: true,
    tabs: ['region', 'lift', 'setup', 'nach', 'wetter', 'alpen', 'weit', 'gas', 'eco'],
    feat: { de: ['Alles aus Startwiese', 'Wetterkarte mit Wind in Bewegung', 'Alpenüberquerung', 'Weit- und Nachtfahrt', 'Gasballon', 'Eco Flight', 'Fahrt beobachten (Mail bei Änderungen)', 'Strasi-Modell'],
      en: ['Everything in Launch Field', 'Weather map with wind in motion', 'Alpine crossing', 'Long-distance and night flights', 'Gas balloon', 'Eco Flight', 'Watch a flight (email on changes)', 'Strasi model'],
      fr: ['Tout de l’Aire d’envol', 'Carte météo avec vent en mouvement', 'Traversée des Alpes', 'Vols de distance et de nuit', 'Ballon à gaz', 'Eco Flight', 'Surveiller un vol (e-mail en cas de changement)', 'Modèle Strasi'] } },
  full: { name: { de: 'Höhenflug', en: 'High Flight', fr: 'Haut vol' }, price: { m: 19, y: 169 }, live: true, watch: true,
    tabs: null,
    feat: { de: ['Alles aus Aufwind', 'Live-Cockpit an Bord', 'Live: Fahrt verfolgen und teilen', 'Meine Piloten mit Push'],
      en: ['Everything in Updraft', 'Live cockpit on board', 'Live: follow and share flights', 'My pilots with push'],
      fr: ['Tout d’Ascendance', 'Cockpit en direct à bord', 'En direct : suivre et partager les vols', 'Mes pilotes avec notifications'] } }
};
export const ORDER = ['std', 'pro', 'full'];
export const DAYS_OF = { m: 30, y: 365 };
/* Zahlungsaufforderung vor Ablauf (Tage vorher) und kulante Frist danach */
export const REMIND = { m: [5, 1], y: [30, 7] };
export const GRACE_DAYS = 3;
export const priceOf = (env, plan, per) => { const k = 'PRICE_' + (plan === 'full' ? 'FULL' : 'PRO') + '_' + (per === 'm' ? 'M' : 'Y'), v = +(env && env[k]); return v > 0 ? v : PLAN_CFG[plan].price[per === 'm' ? 'm' : 'y'] };
/* Willkommensrabatt: INTRO_PCT % (Standard 20) auf das ERSTE Jahr – nur beim Jahresabschluss und nur für Konten ohne frühere bezahlte Zahlung
   (Testphase, Team, Admin-Freischaltung ohne Betrag zählen nicht). Verlängerung danach zum vollen Preis. Monatsabo ohne Rabatt. Den Betrag rechnet nur der Server. */
export const introPct = env => { const v = env && env.INTRO_PCT; if (v == null || v === '') return 20; const n = +v; return isFinite(n) ? Math.max(0, Math.min(90, n)) : 20 };
const r2 = x => Math.round(x * 100) / 100;
export const introPrice = (env, plan) => r2(priceOf(env, plan, 'y') * (1 - introPct(env) / 100));
export const paidBefore = u => !!(u && (u.pays || []).some(p => +p.amt > 0));
export const introOk = (env, u) => !!u && !u.team && !paidBefore(u) && introPct(env) > 0;
/* Betrag für dieses Konto: { amt, full, intro } – amt ist das, was bezahlt werden muss */
export function priceFor(env, plan, per, u) { const full = priceOf(env, plan, per), intro = per !== 'm' && introOk(env, u); return { amt: intro ? introPrice(env, plan) : full, full, intro } }
/* gültige Beträge einer Bestellung: der berechnete (evtl. rabattierte) oder der volle Preis – weniger nie */
export const amtOk = (env, ord, paid) => { const v = +paid; if (!isFinite(v)) return false; const full = priceOf(env, ord.plan, ord.per); return Math.abs(v - ord.amt) < 0.001 || Math.abs(v - full) < 0.001 || (ord.full != null && Math.abs(v - ord.full) < 0.001) };
/* Paketmatrix der Einstiegsseite: Zeilen = Funktionen, je Paket ab wann enthalten (eine Quelle mit den Reitern oben) */
export const MATRIX = [
  { k: 'region', from: 'std', de: 'Region: Fahrfenster, Trajektorien, Messstationen', en: 'Region: flight windows, trajectories, stations', fr: 'Région : créneaux, trajectoires, stations' },
  { k: 'lift', from: 'std', de: 'Tragkraft', en: 'Lift calculator', fr: 'Force ascensionnelle' },
  { k: 'nach', from: 'std', de: 'Nachrechnen mit eigenem Track', en: 'Recalculate with your own track', fr: 'Recalcul avec ta propre trace' },
  { k: 'wetter', from: 'pro', de: 'Wetterkarte mit Wind in Bewegung', en: 'Weather map with moving wind', fr: 'Carte météo avec vent animé' },
  { k: 'alpen', from: 'pro', de: 'Alpenüberquerung', en: 'Alpine crossing', fr: 'Traversée des Alpes' },
  { k: 'weit', from: 'pro', de: 'Weit- und Nachtfahrt', en: 'Long-distance and night flights', fr: 'Vols de distance et de nuit' },
  { k: 'gas', from: 'pro', de: 'Gasballon', en: 'Gas balloon', fr: 'Ballon à gaz' },
  { k: 'eco', from: 'pro', de: 'Eco Flight', en: 'Eco Flight', fr: 'Eco Flight' },
  { k: 'watch', from: 'pro', de: 'Fahrt beobachten (Mail bei Änderungen)', en: 'Watch a flight (email on changes)', fr: 'Surveiller un vol (e-mail)' },
  { k: 'strasi', from: 'pro', de: 'Strasi-Modell', en: 'Strasi model', fr: 'Modèle Strasi' },
  { k: 'cockpit', from: 'full', de: 'Live-Cockpit an Bord', en: 'Live cockpit on board', fr: 'Cockpit en direct à bord' },
  { k: 'live', from: 'full', de: 'Live: Fahrt verfolgen und teilen', en: 'Live: follow and share flights', fr: 'En direct : suivre et partager' },
  { k: 'piloten', from: 'full', de: 'Meine Piloten mit Push', en: 'My pilots with push', fr: 'Mes pilotes avec notifications' }
];
export const hasFeat = (plan, row) => ORDER.indexOf(plan) >= ORDER.indexOf(row.from);
/* öffentliche Fassung (Einstiegsseite, Tarifseite): Namen, Preise, Rabatt, Funktionen – keine Geheimnisse */
export function plansPublic(env) {
  const o = {}; for (const k of ORDER) { const c = PLAN_CFG[k]; o[k] = { name: c.name, price: k === 'std' ? { m: 0, y: 0 } : { m: priceOf(env, k, 'm'), y: priceOf(env, k, 'y') }, intro: k === 'std' || !introPct(env) ? null : { pct: introPct(env), y: introPrice(env, k) }, feat: c.feat, live: c.live, tabs: c.tabs } }
  return o;
}
/* Testphase: Hinweis «Noch X Tage alles frei» ab TRIAL_HINT Tagen vor Ende; Erinnerungsmails 3 Tage vor Ende und am Tag danach */
export const TRIAL_HINT = 5, TRIAL_MAIL = { before: 3, after: 1 };
