<?php
/* /api/get?url=… – erlaubte Quellen: Open-Meteo, meteoblue, ballonfrieden.ch, Overpass. */
require __DIR__ . '/lib.php';
$ALLOW = ['/^aviationweather\.gov$/', '/^api\.open-meteo\.com$/', '/^customer-api\.open-meteo\.com$/', '/^(customer-)?historical-forecast-api\.open-meteo\.com$/', '/(^|\.)ballonfrieden\.ch$/', '/^overpass-api\.de$/', '/^overpass\.kumi\.systems$/', '/^overpass\.osm\.ch$/', '/^my\.meteoblue\.com$/', '/^(customer-)?geocoding-api\.open-meteo\.com$/', '/^www\.meteoblue\.com$/'];

need_login($CFG);
$target = (string)($_GET['url'] ?? '');
if ($target === '') J(['error' => true, 'reason' => 'Parameter url fehlt'], 400);
$t = parse_url($target);
if (!$t || empty($t['host']) || empty($t['scheme'])) J(['error' => true, 'reason' => 'ungültige Adresse'], 400);
$host = strtolower($t['host']); $path = $t['path'] ?? '/'; parse_str($t['query'] ?? '', $q);
$okHost = false; foreach ($ALLOW as $r) if (preg_match($r, $host)) { $okHost = true; break; }
if (!preg_match('/^https?$/', strtolower($t['scheme'])) || !$okHost || isset($t['user']) || isset($t['port'])) J(['error' => true, 'reason' => 'Quelle nicht erlaubt: ' . $host], 403);
if ($host === 'www.meteoblue.com' && !preg_match('#^/[a-z]{2}/server/search/query3$#', $path)) J(['error' => true, 'reason' => 'nur die meteoblue-Ortssuche ist erlaubt'], 403);
/* Pfad-Positivliste und Overpass nur mit selbst gebauter Abfrage – wie bei Cloudflare (lib/getlist.js, B-10) */
require __DIR__ . '/getlist.php';
if (strtolower($t['scheme']) !== 'https' || !gl_path_ok($host, $path)) J(['error' => true, 'reason' => 'Abruf nicht erlaubt: ' . $host . substr($path, 0, 60)], 403);
if (preg_match('/overpass/', $host)) { $ovq = []; foreach (explode('&', (string)($t['query'] ?? '')) as $kv) { if ($kv === '') continue; $pp = explode('=', $kv, 2); $ovq[] = [urldecode($pp[0]), urldecode($pp[1] ?? '')]; }
  $oq = (count($ovq) === 1 && $ovq[0][0] === 'data') ? gl_ovp_build($ovq[0][1]) : null; if ($oq === null) J(['error' => true, 'reason' => 'Overpass-Abfrage nicht erlaubt'], 403);
  $t['query'] = 'data=' . rawurlencode($oq); $q = ['data' => $oq]; }
/* meteoblue über den Server-Schlüssel (Credits kosten Geld) nur für den Admin – wie bei Cloudflare (mbOf); mit eigenem Schlüssel des Nutzers bleibt es erlaubt */
if ($host === 'my.meteoblue.com' && (($q['apikey'] ?? '') === '@server' || empty($q['apikey'])) && !is_admin($CFG)) J(['error' => true, 'code' => 'mb_paket', 'error_message' => 'meteoblue ist nicht im Paket'], 403);

function ttl_for(string $h, string $p, array $q): int {
  if (preg_match('/historical-forecast-api/', $h)) return 30 * 86400;
  if (preg_match('/geocoding-api/', $h) || ($h === 'www.meteoblue.com' && preg_match('#/server/search/#', $p))) return 30 * 86400;
  if (preg_match('/overpass/', $h)) return 7 * 86400;
  if (preg_match('/open-meteo/', $h) && preg_match('/elevation/', $p)) return 30 * 86400;
  if (preg_match('/open-meteo/', $h) && empty($q['hourly']) && ($q['daily'] ?? '') === 'temperature_2m_max') return 30 * 86400;
  if (preg_match('/open-meteo/', $h)) return 45 * 60;
  if (preg_match('/meteoblue/', $h)) return 60 * 60;
  return 5 * 60;
}
/* Adresse aus den Teilen neu bauen; die ursprüngliche Zeichenfolge der Abfrage bleibt erhalten (Kommas in Listen) */
function build(string $scheme, string $host, string $path, string $query): string { return $scheme . '://' . $host . $path . ($query !== '' ? '?' . $query : ''); }
function q_del(string $query, string $name): string { return implode('&', array_filter(explode('&', $query), fn($kv) => $kv !== '' && strtolower(explode('=', $kv, 2)[0]) !== $name)); }
function q_set(string $query, string $name, string $val): string { $x = q_del($query, $name); return ($x !== '' ? $x . '&' : '') . $name . '=' . rawurlencode($val); }

$scheme = 'https'; $query = str_replace(' ', '%20', $t['query'] ?? '');
$ttl = ttl_for($host, $path, $q);
$key = hash('sha256', build($scheme, $host, $path, q_del($query, 'apikey')));
$who = who(); $admin = is_admin($CFG);
$keep = $ttl >= 86400 ? $ttl : max($ttl, 26 * 3600);
$hasCache = cache_ok();
$file = CACHE_DIR . '/' . substr($key, 0, 2) . '/' . $key;

if ($hasCache && is_file($file . '.gz')) {
  $age = time() - (int)filemtime($file . '.gz');
  if ($age <= $keep && (!$admin || $age <= $ttl)) {
    $ct = (string)@file_get_contents($file . '.ct');
    header('content-type: ' . ($ct !== '' ? $ct : 'application/json; charset=utf-8'));
    header('cache-control: private, max-age=' . min($ttl, 600));
    header('x-bw-cache: HIT'); header('x-bw-age: ' . $age); header("content-security-policy: sandbox; default-src 'none'");
    $raw = @file_get_contents($file . '.gz');
    if ($raw !== false) { $accept = $_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''; if (strpos($accept, 'gzip') !== false && !ini_get('zlib.output_compression')) { header('content-encoding: gzip'); header('vary: accept-encoding'); echo $raw; } else echo gzdecode($raw); exit; }
  }
}

/* Abrufgrenze je 10 Minuten (aus, solange LIMIT 0 ist). Treffer aus dem Speicher zählen nie. */
$rlN = null; $LIM = (int)$CFG['LIMIT'];
if ($LIM > 0 && !$admin && $hasCache && !in_array($who, frei_list($CFG), true)) {
  $now = time(); $act = substr((string)($_SERVER['HTTP_X_BW_ACT'] ?? 'x'), 0, 80); $rk = 'rl_' . hash('sha256', $who);
  $rl = array_values(array_filter(jget($rk) ?? [], fn($e) => $now - (int)$e['t'] < 600));
  $known = false; foreach ($rl as $e) if ($e['a'] === $act) $known = true;
  if (!$known) {
    if (count($rl) >= $LIM) { $wait = max(30, min(array_column($rl, 't')) + 600 - $now); J(['error' => true, 'code' => 'limit', 'max' => $LIM, 'wait' => $wait, 'reason' => $LIM . ' Datenabrufe in 10 Minuten erreicht – bitte pausieren oder das Tool mit einer Spende unterstützen'], 429); }
    $rl[] = ['a' => $act, 't' => $now]; jput($rk, $rl);
  }
  $rlN = count($rl);
}

/* Schlüssel nur serverseitig anhängen */
$fHost = $host; $fQuery = $query; $freeGeo = null;
if ($CFG['OM_KEY'] !== '' && $host === 'api.open-meteo.com' && strpos($path, '/data/') !== 0) { $fHost = 'customer-api.open-meteo.com'; $fQuery = q_set($query, 'apikey', $CFG['OM_KEY']); }
if ($CFG['OM_KEY'] !== '' && $host === 'geocoding-api.open-meteo.com') { $freeGeo = build($scheme, $host, $path, $query); $fHost = 'customer-geocoding-api.open-meteo.com'; $fQuery = q_set($query, 'apikey', $CFG['OM_KEY']); }
if (preg_match('/meteoblue/', $host) && (($q['apikey'] ?? '') === '@server' || empty($q['apikey']))) {
  if ($CFG['MB_KEY'] === '') J(['error' => true, 'error_message' => 'meteoblue-Schlüssel ist auf dem Server nicht hinterlegt'], 400);
  $fQuery = q_set($query, 'apikey', $CFG['MB_KEY']);
}

function fetch_url(string $url): array {
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 90, CURLOPT_CONNECTTIMEOUT => 15, CURLOPT_ENCODING => '',
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP, CURLOPT_HTTPHEADER => ['User-Agent: Blaser-Ballooning-Wetter/1.0', 'Accept: application/json,text/html;q=0.9,*/*;q=0.8']]);
  $body = curl_exec($ch); $err = curl_error($ch);
  $res = ['status' => (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE), 'ct' => (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE), 'body' => $body === false ? null : $body, 'err' => $err];
  curl_close($ch); return $res;
}
if (!function_exists('curl_init')) J(['error' => true, 'reason' => 'PHP-Erweiterung curl fehlt auf dem Server'], 500);
@set_time_limit(120);
$r = fetch_url(build($scheme, $fHost, $path, $fQuery));
if ($r['body'] === null) J(['error' => true, 'reason' => 'Quelle nicht erreichbar: ' . substr($r['err'], 0, 100)], 502);
$ok = $r['status'] >= 200 && $r['status'] < 300;
if ($freeGeo && !$ok) { $r2 = fetch_url($freeGeo); if ($r2['body'] !== null && $r2['status'] >= 200 && $r2['status'] < 300) { $r = $r2; $ok = true; } }

http_response_code($r['status'] ?: 502);
$ct = $r['ct'] !== '' ? $r['ct'] : 'application/json; charset=utf-8';
header('content-type: ' . $ct); header('x-bw-cache: MISS'); header("content-security-policy: sandbox; default-src 'none'");
if ($rlN !== null) header('x-bw-rl: ' . $rlN);
header('cache-control: ' . ($ok ? 'private, max-age=' . min($ttl, 600) : 'no-store'));
/* nc=1: nicht zwischenspeichern (einmalige Massenabrufe) */
/* Overpass meldet Zeitüberschreitung/Überlast mit Status 200 und «remark» – solche Antworten nie speichern */
$badOv = preg_match('/overpass/', (string)parse_url($target, PHP_URL_HOST)) && preg_match('/"remark"\s*:\s*"[^"]*(error|timeout|timed out|rate|memory)/i', substr($r['body'], -600) . substr($r['body'], 0, 600));
if ($ok && !$badOv && $hasCache && strlen($r['body']) < 24e6 && ($_GET['nc'] ?? '') !== '1') {
  @mkdir(dirname($file), 0700, true);
  $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
  if (@file_put_contents($tmp, gzencode($r['body'], 5)) !== false) { @rename($tmp, $file . '.gz'); @file_put_contents($file . '.ct', $ct); }
  /* gelegentlich aufräumen: alles, was älter als 31 Tage ist */
  if (random_int(1, 200) === 1) foreach (glob(CACHE_DIR . '/*/*') ?: [] as $f) if (time() - (int)@filemtime($f) > 31 * 86400) @unlink($f);
}
echo $r['body'];
