<?php
/* /api/dem/<Version>/<Stufe>/<Kachel>/<Teilstück> – feines Gelände (viewfinderpanoramas.org, Jonathan de Ferranti; Nutzung mit Erlaubnis, docs/lizenzen.md).
   Stufen: a = Alpen 1", e = Europa 3", m = Höchstwerte für die Fahrtsuche (ganze Kachel in Teilstück 0). Format: demv.js.
   Ablage (17.12.2026): auf diesem Server im Ordner gelaende/<Version>/<Stufe>_<Kachel>.bin (Lauf «Gelände Ablage df.eu», FTPS, nur geänderte Dateien),
   Ordner per .htaccess gesperrt – ausgeliefert wird nur über diese Datei: Kopf lesen, Teilstück per fseek herausschneiden, gzip unverändert senden (leer = keine Daten).
   Wo der Ordner liegt: config.php 'DEM_DIR' (Pfad auf dem Server), sonst <Seite>/gelaende.
   Zugang: wer angemeldet ist (eigene Anmeldung bzw. Verzeichnisschutz, wie alle /api/-Abrufe) – oder wer den Schlüssel im Kopf X-BM-Dem-Key mitschickt
   (der Cloudflare-Zwischenserver functions/api/dem/[[p]].js und die GitHub-Läufe Überwachung/Widget). Der Schlüssel steht nur auf dem Server
   (api/dem_key.php, vom Lauf «Deploy df.eu» aus dem Secret DEM_KEY geschrieben, oder config.php 'DEM_KEY'), nie im Repository.
   Rückfall, solange die Datei hier noch fehlt: Kopf und Teilstück per Range aus den Anhängen der GitHub-Veröffentlichung, abgelegt in api/cache/dem.
   Zwischenspeichern: Version im Pfad → unveränderlich (ein Jahr, ETag, 304). */
require __DIR__ . '/lib.php';
$v = $_GET['v'] ?? ''; $l = $_GET['l'] ?? ''; $t = $_GET['t'] ?? ''; $c = $_GET['c'] ?? '';
if (!preg_match('/^gelaende-v\d{1,3}$/', $v) || !preg_match('/^[aem]$/', $l) || !preg_match('/^[NS]\d\d[EW]\d\d\d$/', $t) || !preg_match('/^\d{1,2}$/', $c)) { http_response_code(404); exit; }
$ci = (int)$c; $K = 10; $HDR = 8 + 4 * ($K * $K + 1);
/* Zugang */
$key = ''; $kf = __DIR__ . '/dem_key.php'; if (is_file($kf)) { $x = include $kf; if (is_string($x)) $key = trim($x); }
if ($key === '') $key = trim((string)($CFG['DEM_KEY'] ?? ''));
$hk = (string)($_SERVER['HTTP_X_BM_DEM_KEY'] ?? '');
$byKey = strlen($key) >= 24 && $hk !== '' && hash_equals($key, $hk);
if (!$byKey) need_login($CFG);
$etag = '"' . $v . '-' . $l . '-' . $t . '-' . $ci . '"';
function out($b, $byKey, $etag) { header('Content-Type: application/octet-stream'); header('ETag: ' . $etag); header('Vary: Cookie, X-BM-Dem-Key');
  header('Cache-Control: ' . ($byKey ? 'public' : 'private') . ', max-age=31536000, immutable'); header('X-BM-Dem: lokal'); header('Content-Length: ' . strlen($b)); echo $b; exit; }
if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) { header('ETag: ' . $etag); header('Cache-Control: ' . ($byKey ? 'public' : 'private') . ', max-age=31536000, immutable'); http_response_code(304); exit; }
/* 1. eigene Ablage */
$base = rtrim((string)($CFG['DEM_DIR'] ?? ''), '/'); if ($base === '') $base = dirname(__DIR__) . '/gelaende';
$file = "$base/$v/{$l}_$t.bin";
if (is_file($file)) {
  $fh = @fopen($file, 'rb'); if (!$fh) { http_response_code(502); exit; }
  $hd = fread($fh, $HDR); if (strlen($hd) < $HDR || substr($hd, 0, 4) !== 'BMV1') { fclose($fh); http_response_code(502); exit; }
  $o = unpack('V2', substr($hd, 8 + 4 * $ci, 8)); $a = $o[1]; $b = $o[2]; $body = '';
  if ($b > $a) { fseek($fh, $a); $body = fread($fh, $b - $a); }
  fclose($fh); if (strlen($body) !== max(0, $b - $a)) { http_response_code(502); exit; }
  out($body, $byKey, $etag);
}
/* 2. Rückfall: GitHub-Veröffentlichung (bis die Ablage vollständig ist) */
$dir = CACHE_DIR . '/dem/' . $v; @mkdir($dir, 0775, true); $f = "$dir/{$l}_{$t}_$ci.gz";
if (is_file($f)) out(file_get_contents($f), $byKey, $etag);
$src = 'https://github.com/StrasiBalloon/ballon-wetter/releases/download/' . $v . '/' . $l . '_' . $t . '.bin';
function rng($u, $a, $b) { $h = curl_init($u); curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 30, CURLOPT_RANGE => "$a-$b", CURLOPT_USERAGENT => 'Balloon-Manager']);
  $r = curl_exec($h); $st = curl_getinfo($h, CURLINFO_RESPONSE_CODE); curl_close($h); if ($st === 404) return null; if ($st === 206) return $r; if ($st === 200 && is_string($r)) return substr($r, $a, $b - $a + 1); return false; }
$hf = "$dir/{$l}_{$t}_h"; $hd = is_file($hf) ? file_get_contents($hf) : rng($src, 0, $HDR - 1);
if ($hd === null) { http_response_code(404); exit; } if ($hd === false || strlen($hd) < $HDR || substr($hd, 0, 4) !== 'BMV1') { http_response_code(502); exit; }
if (!is_file($hf)) @file_put_contents($hf, $hd);
$o = unpack('V2', substr($hd, 8 + 4 * $ci, 8)); $a = $o[1]; $b = $o[2];
$body = $b > $a ? rng($src, $a, $b - 1) : '';
if ($body === false || $body === null || strlen($body) !== $b - $a) { http_response_code(502); exit; }
@file_put_contents($f, $body); out($body, $byKey, $etag);
