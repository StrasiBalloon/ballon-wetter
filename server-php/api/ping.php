<?php
/* /api/ping – sagt dem Tool, dass der Zwischenserver da ist, welche Schlüssel hinterlegt sind (nicht die Schlüssel selbst) und wer angemeldet ist. */
require __DIR__ . '/lib.php';
$who = who(); $admin = is_admin($CFG);
J(['ok' => true, 'cache' => cache_ok(), 'om' => $CFG['OM_KEY'] !== '', 'mb' => $CFG['MB_KEY'] !== '', 'user' => $who !== '' ? $who : null, 'admin' => $admin,
   'free' => $admin || in_array($who, frei_list($CFG), true), 'limit' => (int)$CFG['LIMIT'], 'host' => 'php']);
