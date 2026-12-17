<?php
/* /api/dem/<Version>/<Stufe>/<Kachel>/<Teilstück> – feines Gelände (viewfinderpanoramas.org, Jonathan de Ferranti; Nutzung mit Erlaubnis, docs/lizenzen.md).
   Gleiche Adresse wie bei Cloudflare (functions/api/dem/[[p]].js): Kopf und Teilstück per Range-Abruf aus den Anhängen der GitHub-Veröffentlichung,
   abgelegt in api/cache/dem (unveränderlich, Version im Pfad). Leere Antwort = keine Daten. */
require __DIR__ . '/lib.php';
$v = $_GET['v'] ?? ''; $l = $_GET['l'] ?? ''; $t = $_GET['t'] ?? ''; $c = $_GET['c'] ?? '';
if (!preg_match('/^gelaende-v\d{1,3}$/', $v) || !preg_match('/^[ae]$/', $l) || !preg_match('/^[NS]\d\d[EW]\d\d\d$/', $t) || !preg_match('/^\d{1,2}$/', $c)) { http_response_code(404); exit; }
$ci = (int)$c; $K = 10; $HDR = 8 + 4 * ($K * $K + 1);
$dir = CACHE_DIR . '/dem/' . $v; @mkdir($dir, 0775, true); $f = "$dir/{$l}_{$t}_$ci.gz";
function out($b) { header('Content-Type: application/octet-stream'); header('Cache-Control: public, max-age=31536000, immutable'); echo $b; exit; }
if (is_file($f)) out(file_get_contents($f));
$src = 'https://github.com/StrasiBalloon/ballon-wetter/releases/download/' . $v . '/' . $l . '_' . $t . '.bin';
function rng($u, $a, $b) { $h = curl_init($u); curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 30, CURLOPT_RANGE => "$a-$b", CURLOPT_USERAGENT => 'Balloon-Manager']);
  $r = curl_exec($h); $st = curl_getinfo($h, CURLINFO_RESPONSE_CODE); curl_close($h); if ($st === 404) return null; if ($st === 206) return $r; if ($st === 200 && is_string($r)) return substr($r, $a, $b - $a + 1); return false; }
$hf = "$dir/{$l}_{$t}_h"; $hd = is_file($hf) ? file_get_contents($hf) : rng($src, 0, $HDR - 1);
if ($hd === null) { http_response_code(404); exit; } if ($hd === false || strlen($hd) < $HDR || substr($hd, 0, 4) !== 'BMV1') { http_response_code(502); exit; }
if (!is_file($hf)) @file_put_contents($hf, $hd);
$o = unpack('V2', substr($hd, 8 + 4 * $ci, 8)); $a = $o[1]; $b = $o[2];
$body = $b > $a ? rng($src, $a, $b - 1) : '';
if ($body === false || $body === null || strlen($body) !== $b - $a) { http_response_code(502); exit; }
@file_put_contents($f, $body); out($body);
