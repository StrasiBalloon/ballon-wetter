/* Zwischenserver /api/get: was darf abgerufen werden? (S-02)
   PATHS: je Quelle nur die Pfade, die die App wirklich abruft (test/t_get_guard.mjs prüft jede Stelle im Browser-Code dagegen).
   Overpass: der Server nimmt nie eine fremde Abfrage. Er erkennt aus der Anfrage nur Art und Ausschnitt und baut die Abfrage selbst neu
   (gleiche Vorlagen wie im Browser: land.js query(), core.js OSM_LV/osmUrl – der Test vergleicht beide). Zu grosse Ausschnitte werden abgelehnt. */
export const PATHS = [
  [/^(customer-)?api\.open-meteo\.com$/, /^\/v1\/(forecast|elevation)$|^\/data\/[a-z0-9_]{2,40}\/static\/meta\.json$/],
  [/^ensemble-api\.open-meteo\.com$/, /^\/v1\/ensemble$/],
  [/^(customer-)?historical-forecast-api\.open-meteo\.com$/, /^\/v1\/forecast$/],
  [/^(customer-)?geocoding-api\.open-meteo\.com$/, /^\/v1\/search$/],
  [/^my\.meteoblue\.com$/, /^\/packages\/(profilewind-1h_profileheight-1h|air-1h)$/],
  [/^www\.meteoblue\.com$/, /^\/[a-z]{2}\/server\/search\/query3$/],
  [/^ballonfrieden\.ch$/, /^\/wetterstationen\/api\.php$/],
  [/^aviationweather\.gov$/, /^\/api\/data\/(metar|taf)$/],
  [/^data\.geo\.admin\.ch$/, /^\/ch\.meteoschweiz\.ogd-smn\/(ogd-smn_meta_stations\.csv|[a-z]{3}\/ogd-smn_[a-z]{3}_t_now\.csv)$/],
  [/^(overpass-api\.de|overpass\.kumi\.systems|overpass\.osm\.ch)$/, /^\/api\/interpreter$/]
];
export const pathOk = u => PATHS.some(([h, p]) => h.test(u.hostname) && p.test(u.pathname));

/* Vorlagen – identisch mit land.js query() und core.js OSM_LV (Gruppen, Kachelgrösse) */
export const landQ = b => '[out:json][timeout:45];(' +
  'way["landuse"](' + b + ');relation["landuse"](' + b + ');way["natural"~"^(wood|water|wetland|scrub|grassland|heath|bare_rock|scree|glacier)$"](' + b + ');relation["natural"~"^(wood|water)$"](' + b + ');' +
  'way["power"~"^(line|minor_line)$"](' + b + ');way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|track|service)$"](' + b + ');' +
  'way["boundary"="protected_area"](' + b + ');relation["boundary"="protected_area"](' + b + ');way["leisure"="nature_reserve"](' + b + ');relation["leisure"="nature_reserve"](' + b + ');' +
  ');out geom qt;';
export const OSM_LV = {
  mid: { dlat: 0.1, dlon: 0.15, groups: [['road2', 'way["highway"~"^(secondary|tertiary|unclassified)$"]'], ['rail', 'way["railway"~"^(rail|narrow_gauge|light_rail)$"]'], ['stream', 'way["waterway"~"^(stream|canal)$"]'], ['powmin', 'way["power"="minor_line"]'], ['forest', 'way["landuse"="forest"];way["natural"="wood"]'], ['resid', 'way["landuse"~"^(residential|industrial|commercial)$"]'], ['water', 'way["natural"="water"]'], ['pl', 'node["place"~"^(village|hamlet|suburb)$"]'], ['peak', 'node["natural"="peak"]']] },
  near: { dlat: 0.03, dlon: 0.045, groups: [['road3', 'way["highway"~"^(residential|living_street|service|road)$"]'], ['track', 'way["highway"~"^(track|path|footway|cycleway|bridleway)$"]'], ['bld', 'way["building"]'], ['pow', 'way["power"="line"]'], ['powmin', 'way["power"="minor_line"]'], ['ditch', 'way["waterway"~"^(ditch|drain)$"]'], ['pl', 'node["place"~"^(hamlet|isolated_dwelling|farm|locality|neighbourhood)$"]']] }
};
export const osmQ = (lv, b) => { const c = OSM_LV[lv]; let q = '[out:json][timeout:25];'; for (const g of c.groups) { const node = /^node/.test(g[1]); q += '(' + g[1].split(';').map(s => s + '(' + b + ');').join('') + ');' + (node ? 'out;' : 'out ids geom qt;') + 'out count;' } return q };
/* Ausschnitt prüfen: s,w,n,e – Zahlen, gültig, nicht grösser als die App je abfragt */
function box(b, maxLat, maxLon) {
  if (!/^-?\d{1,3}(\.\d{1,6})?(,-?\d{1,3}(\.\d{1,6})?){3}$/.test(b)) return null;
  const [s, w, n, e] = b.split(',').map(Number);
  if (!(s >= -90 && n <= 90 && w >= -180 && e <= 180 && n > s && e > w)) return null;
  if (n - s > maxLat || e - w > maxLon) return null; return [s, w, n, e];
}
/* → die vom Server gebaute Abfrage (mit angehängtem Zeilenumbruch, falls die App einen neuen Versuch ohne Zwischenspeicher wollte) oder null */
export function ovpBuild(data) {
  let q = String(data || ''); const nl = /\n$/.test(q); q = q.replace(/\n+$/, '');
  const m = /\((-?[\d.]+,-?[\d.]+,-?[\d.]+,-?[\d.]+)\);/.exec(q); if (!m) return null;
  if (/^\[out:json\]\[timeout:45\];/.test(q)) return box(m[1], 0.35, 0.6) && landQ(m[1]) === q ? landQ(m[1]) + (nl ? '\n' : '') : null;
  for (const lv of Object.keys(OSM_LV)) { const c = OSM_LV[lv]; if (box(m[1], c.dlat + 1e-3, c.dlon + 1e-3) && osmQ(lv, m[1]) === q) return osmQ(lv, m[1]) + (nl ? '\n' : '') }
  return null;
}
/* Open-Meteo-Gewicht eines Abrufs – dieselbe Formel wie omWeight im Browser (app.js): Orte × max(1, Variablen × Modelle / 10) × max(1, Tage / 14).
   Andere Quellen: 0. Grundlage der Gewichtsgrenze je Konto in get.js (LIMIT_W10, LIMIT_WDAY). */
export function omWeight(u) {
  if (!/open-meteo\.com$/.test(u.hostname)) return 0; const p = u.searchParams;
  const nl = (p.get('latitude') || '').split(',').length, nv = ['hourly', 'daily', 'current', 'minutely_15'].reduce((a, k) => a + ((p.get(k) || '').split(',').filter(Boolean).length), 0) * Math.max(1, (p.get('models') || '').split(',').filter(Boolean).length);
  const nd = (+p.get('forecast_days') || 7) + (+p.get('past_days') || 0);
  return nl * Math.max(1, nv / 10) * Math.max(1, nd / 14);
}
