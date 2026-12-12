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
/* öffentliche Fassung (Einstiegsseite, Tarifseite): Namen, Preise, Funktionen – keine Geheimnisse */
export function plansPublic(env) {
  const o = {}; for (const k of ORDER) { const c = PLAN_CFG[k]; o[k] = { name: c.name, price: k === 'std' ? { m: 0, y: 0 } : { m: priceOf(env, k, 'm'), y: priceOf(env, k, 'y') }, feat: c.feat, live: c.live, tabs: c.tabs } }
  return o;
}
