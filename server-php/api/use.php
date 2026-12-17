<?php
/* /api/use – Verbrauch je Nutzer. POST {om,omw,mb,x,hit}: das Tool meldet gebündelt, was es beim Anbieter abgerufen hat.
   GET (nur Admin) → {months:{"2026-12":{"mail":{om,omw,mb,x,hit,t}}}} für den laufenden und den letzten Monat. */
require __DIR__ . '/lib.php';
need_login($CFG);
$who = who();
if (!cache_ok()) J(['error' => true, 'reason' => 'kein Speicher (Ordner api/cache nicht beschreibbar)'], 500);
$mo = gmdate('Y-m');
$num = fn($v, $max) => (is_numeric($v) && $v > 0) ? min((float)$v, $max) : 0;
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && !same_origin()) J(['ok' => false, 'code' => 'origin'], 403);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
  if ($who === '') J(['ok' => false]);
  $b = json_decode((string)file_get_contents('php://input'), true) ?: [];
  $add = ['om' => $num($b['om'] ?? 0, 5000), 'omw' => round($num($b['omw'] ?? 0, 500000), 1), 'mb' => $num($b['mb'] ?? 0, 5000), 'x' => $num($b['x'] ?? 0, 5000), 'hit' => $num($b['hit'] ?? 0, 50000)];
  if (!array_sum($add)) J(['ok' => true]);
  /* lesen, addieren, schreiben unter Dateisperre – gleichzeitige Meldungen gehen nicht verloren */
  $fh = @fopen(CACHE_DIR . '/use_' . $mo . '.json', 'c+');
  if ($fh && flock($fh, LOCK_EX)) {
    $all = json_decode((string)stream_get_contents($fh), true); if (!is_array($all)) $all = [];
    $u = $all[$who] ?? ['om' => 0, 'omw' => 0, 'mb' => 0, 'x' => 0, 'hit' => 0, 't' => 0];
    foreach ($add as $k => $v) $u[$k] = round(($u[$k] ?? 0) + $v, 1);
    $u['t'] = (int)round(microtime(true) * 1000); $all[$who] = $u;
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($all)); fflush($fh); flock($fh, LOCK_UN);
  }
  if ($fh) fclose($fh);
  J(['ok' => true]);
}
if (!is_admin($CFG)) J(['error' => true, 'reason' => 'nur für den Admin'], 403);
$prev = gmdate('Y-m', gmmktime(0, 0, 0, (int)gmdate('n') - 1, 1, (int)gmdate('Y')));
$months = [];
foreach ([$mo, $prev] as $m) { $j = jget('use_' . $m); $months[$m] = $j ? $j : new stdClass(); }
$groups = []; foreach (kv_all('users') as $u) $groups[$u['email']] = !empty($u['team']) ? 'team' : 'reg';
J(['months' => $months, 'groups' => (object)$groups]);
