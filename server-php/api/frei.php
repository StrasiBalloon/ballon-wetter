<?php
/* /api/frei – Liste der Nutzer ohne Abrufgrenze. Nur der Admin darf lesen und ändern. GET → {list:[…]} · POST {add:"mail"} oder {del:"mail"} */
require __DIR__ . '/lib.php';
$who = who();
if ($who === '' || !in_array($who, lst($CFG['ADMIN']), true)) J(['error' => true, 'reason' => 'nur für den Admin'], 403);
if (!cache_ok()) J(['error' => true, 'reason' => 'kein Speicher (Ordner api/cache nicht beschreibbar)'], 500);
$list = array_map('strtolower', array_map('strval', jget('cfg_frei') ?? []));
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && !same_origin()) J(['error' => true, 'code' => 'origin', 'reason' => 'Anfrage nicht von dieser Seite'], 403);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
  $b = json_decode((string)file_get_contents('php://input'), true) ?: [];
  $m = strtolower(trim((string)($b['add'] ?? $b['del'] ?? '')));
  if (!preg_match('/^[^@\s]+@[^@\s]+\.[^@\s]+$/', $m)) J(['error' => true, 'reason' => 'ungültige E-Mail'], 400);
  $list = array_values(array_filter($list, fn($x) => $x !== $m)); if (!empty($b['add'])) $list[] = $m;
  jput('cfg_frei', $list);
}
J(['list' => $list]);
