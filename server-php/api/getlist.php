<?php
/* Zwischenserver (PHP) – was darf abgerufen werden? Gleiche Regeln wie lib/getlist.js bei Cloudflare (S-02, B-10):
   je Quelle nur die Pfade, die die App wirklich abruft (damit hängen die Server-Schlüssel nur dort), und Overpass nur mit Abfragen,
   die der Server aus Art und Ausschnitt selbst neu baut. test/t_server_b.mjs vergleicht diese Datei mit lib/getlist.js. Wird nie direkt ausgeliefert (.htaccess). */
const GL_PATHS = [
  ['/^(customer-)?api\.open-meteo\.com$/', '#^/v1/(forecast|elevation)$|^/data/[a-z0-9_]{2,40}/static/meta\.json$#'],
  ['/^ensemble-api\.open-meteo\.com$/', '#^/v1/ensemble$#'],
  ['/^(customer-)?historical-forecast-api\.open-meteo\.com$/', '#^/v1/forecast$#'],
  ['/^(customer-)?geocoding-api\.open-meteo\.com$/', '#^/v1/search$#'],
  ['/^my\.meteoblue\.com$/', '#^/packages/(profilewind-1h_profileheight-1h|air-1h)$#'],
  ['/^www\.meteoblue\.com$/', '#^/[a-z]{2}/server/search/query3$#'],
  ['/^ballonfrieden\.ch$/', '#^/wetterstationen/api\.php$#'],
  ['/^aviationweather\.gov$/', '#^/api/data/(metar|taf)$#'],
  ['/^data\.geo\.admin\.ch$/', '#^/ch\.meteoschweiz\.ogd-smn/(ogd-smn_meta_stations\.csv|[a-z]{3}/ogd-smn_[a-z]{3}_t_now\.csv)$#'],
  ['/^(overpass-api\.de|overpass\.kumi\.systems|overpass\.osm\.ch)$/', '#^/api/interpreter$#'],
];
function gl_path_ok(string $host, string $path): bool { foreach (GL_PATHS as [$h, $p]) if (preg_match($h, $host) && preg_match($p, $path)) return true; return false; }
function gl_land_q(string $b): string {
  return '[out:json][timeout:45];(' .
    'way["landuse"](' . $b . ');relation["landuse"](' . $b . ');way["natural"~"^(wood|water|wetland|scrub|grassland|heath|bare_rock|scree|glacier)$"](' . $b . ');relation["natural"~"^(wood|water)$"](' . $b . ');' .
    'way["power"~"^(line|minor_line)$"](' . $b . ');way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|track|service)$"](' . $b . ');' .
    'way["boundary"="protected_area"](' . $b . ');relation["boundary"="protected_area"](' . $b . ');way["leisure"="nature_reserve"](' . $b . ');relation["leisure"="nature_reserve"](' . $b . ');' .
    ');out geom qt;';
}
const GL_OSM = [
  'mid' => ['dlat' => 0.1, 'dlon' => 0.15, 'groups' => [['road2', 'way["highway"~"^(secondary|tertiary|unclassified)$"]'], ['rail', 'way["railway"~"^(rail|narrow_gauge|light_rail)$"]'], ['stream', 'way["waterway"~"^(stream|canal)$"]'], ['powmin', 'way["power"="minor_line"]'], ['forest', 'way["landuse"="forest"];way["natural"="wood"]'], ['resid', 'way["landuse"~"^(residential|industrial|commercial)$"]'], ['water', 'way["natural"="water"]'], ['pl', 'node["place"~"^(village|hamlet|suburb)$"]'], ['peak', 'node["natural"="peak"]']]],
  'near' => ['dlat' => 0.03, 'dlon' => 0.045, 'groups' => [['road3', 'way["highway"~"^(residential|living_street|service|road)$"]'], ['track', 'way["highway"~"^(track|path|footway|cycleway|bridleway)$"]'], ['bld', 'way["building"]'], ['pow', 'way["power"="line"]'], ['powmin', 'way["power"="minor_line"]'], ['ditch', 'way["waterway"~"^(ditch|drain)$"]'], ['pl', 'node["place"~"^(hamlet|isolated_dwelling|farm|locality|neighbourhood)$"]']]],
];
function gl_osm_q(string $lv, string $b): string { $q = '[out:json][timeout:25];';
  foreach (GL_OSM[$lv]['groups'] as $g) { $node = (bool)preg_match('/^node/', $g[1]); $q .= '(' . implode('', array_map(fn($s) => $s . '(' . $b . ');', explode(';', $g[1]))) . ');' . ($node ? 'out;' : 'out ids geom qt;') . 'out count;'; }
  return $q; }
function gl_box(string $b, float $maxLat, float $maxLon): bool {
  if (!preg_match('/^-?\d{1,3}(\.\d{1,6})?(,-?\d{1,3}(\.\d{1,6})?){3}$/', $b)) return false;
  [$s, $w, $n, $e] = array_map('floatval', explode(',', $b));
  if (!($s >= -90 && $n <= 90 && $w >= -180 && $e <= 180 && $n > $s && $e > $w)) return false;
  return !($n - $s > $maxLat || $e - $w > $maxLon);
}
/* → die vom Server gebaute Abfrage oder null */
function gl_ovp_build($data): ?string {
  $q = (string)$data; $nl = (bool)preg_match('/\n$/', $q); $q = preg_replace('/\n+$/', '', $q);
  if (!preg_match('/\((-?[\d.]+,-?[\d.]+,-?[\d.]+,-?[\d.]+)\);/', $q, $m)) return null;
  if (strpos($q, '[out:json][timeout:45];') === 0) return gl_box($m[1], 0.35, 0.6) && gl_land_q($m[1]) === $q ? gl_land_q($m[1]) . ($nl ? "\n" : '') : null;
  foreach (GL_OSM as $lv => $c) if (gl_box($m[1], $c['dlat'] + 1e-3, $c['dlon'] + 1e-3) && gl_osm_q($lv, $m[1]) === $q) return gl_osm_q($lv, $m[1]) . ($nl ? "\n" : '');
  return null;
}
