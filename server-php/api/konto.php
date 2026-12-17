<?php
/* Balloon Manager – Konto auf klassischem Webhosting (PHP): Registrierung, Anmeldung, Passwort vergessen, zwei Kreise (Team / Registriert),
   Tarife, Bestellungen (PayPal-Link, Twint), Verwaltung. Gleiche Adressen und Antworten wie die Cloudflare-Funktionen (/functions/api/…),
   damit login.html, abo.html, admin.html und konto.js unverändert laufen. Aufruf über .htaccess: /api/<r> → konto.php?r=<r>.
   Ablage: JSON-Dateien in api/cache (nie ausgeliefert). Passwörter nur als bcrypt-Hash. */
require __DIR__ . '/lib.php';
$r = preg_replace('/[^a-z\/]/', '', (string)($_GET['r'] ?? ''));
$POST = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
$now = (int)round(microtime(true) * 1000);
if (!auth_on($CFG)) { if ($r === 'me') J(['auth' => false]); J(['error' => true, 'reason' => 'Anmeldung ist hier nicht eingeschaltet'], 404); }
if (!cache_ok()) J(['error' => true, 'reason' => 'kein Speicher (Ordner api/cache nicht beschreibbar)'], 503);
/* POST nur von dieser Seite (B-11) – ausser der Zahlungsmeldung von PayPal und dem Zeitplaner */
if ($POST && $r !== 'pay/ipn' && $r !== 'cron/remind' && !same_origin()) J(['error' => true, 'code' => 'origin', 'reason' => 'Anfrage nicht von dieser Seite'], 403);
$B = []; if ($POST && $r !== 'pay/ipn') { $B = json_decode((string)file_get_contents('php://input'), true); if (!is_array($B)) $B = []; }

const BASE_TABS = ['region', 'lift', 'setup', 'annahmen'];
$PLANS = ['std' => ['name' => 'Standard', 'tabs' => BASE_TABS], 'pro' => ['name' => 'Pro', 'tabs' => array_merge(BASE_TABS, ['wetter', 'weit', 'nach'])], 'full' => ['name' => 'Vollversion', 'tabs' => null]];
$PRICES = ['pro' => ['y' => (float)($CFG['PRICE_PRO_Y'] ?? 0) ?: 79], 'full' => ['y' => (float)($CFG['PRICE_FULL_Y'] ?? 0) ?: 169]];
$TRIAL = isset($CFG['TRIAL_DAYS']) && $CFG['TRIAL_DAYS'] !== '' ? max(0, (int)$CFG['TRIAL_DAYS']) : 30;
$PAYTO = strtolower((string)($CFG['PAYPAL_EMAIL'] ?? 'david@strasmann.eu'));
$adm = fn($m) => in_array(norm_mail($m), lst($CFG['ADMIN']), true);
$okMail = fn($m) => (bool)preg_match('/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/', $m) && strlen($m) < 200;
$pwOk = fn($p) => is_string($p) && strlen($p) >= 8 && strlen($p) <= 200;
$origin = 'https://' . ($_SERVER['HTTP_HOST'] ?? '');
$planOf = fn($u) => ($adm($u['email']) || !empty($u['team'])) ? 'full' : ((($u['until'] ?? 0) > $now && isset($PLANS[$u['plan'] ?? ''])) ? $u['plan'] : 'std');
$pub = function ($u) use ($planOf, $PLANS, $PRICES, $adm) { $p = $planOf($u);
  return ['email' => $u['email'], 'vorname' => $u['vorname'] ?? '', 'name' => $u['name'] ?? '', 'tel' => $u['tel'] ?? '', 'ort' => $u['ort'] ?? '', 'mails' => ($u['mails'] ?? true) !== false, 'plan' => $p, 'planName' => $PLANS[$p]['name'], 'tabs' => $PLANS[$p]['tabs'], 'until' => $u['until'] ?? 0,
    'team' => !empty($u['team']), 'teamWait' => !empty($u['teamWait']) && empty($u['team']), 'trial' => empty($u['team']) && !empty($u['trial']) && $p !== 'std', 'admin' => $adm($u['email']), 'prices' => $PRICES]; };
/* Tarif buchen: gleicher bezahlter Tarif verlängert, sonst läuft die Zeit ab heute */
$grant = function (&$u, $plan, $days, $rec = []) use ($now) { $u['until'] = ((($u['plan'] ?? '') === $plan && empty($u['trial'])) ? max($now, $u['until'] ?? 0) : $now) + $days * 864e5; $u['plan'] = $plan; $u['trial'] = false; $u['pays'][] = array_merge(['at' => $now, 'plan' => $plan, 'days' => $days], $rec); };
$mailReady = !empty($CFG['RESEND_KEY']) && !empty($CFG['MAIL_FROM']);
$sendMail = function ($to, $subject, $text) use ($CFG, $mailReady) { if (!$mailReady || !function_exists('curl_init')) return false;
  $c = curl_init('https://api.resend.com/emails'); curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10,
    CURLOPT_HTTPHEADER => ['authorization: Bearer ' . $CFG['RESEND_KEY'], 'content-type: application/json'], CURLOPT_POSTFIELDS => json_encode(['from' => $CFG['MAIL_FROM'], 'to' => [$to], 'subject' => $subject, 'text' => $text])]);
  curl_exec($c); $ok = (int)curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c); return $ok >= 200 && $ok < 300; };
$notify = function ($subject, $lines) use ($CFG, $sendMail, $origin) { $to = norm_mail($CFG['NOTIFY_TO'] ?? (lst($CFG['ADMIN'])[0] ?? '')); if ($to === '') return false;
  return $sendMail($to, 'Balloon Manager – ' . $subject, implode("\n", array_filter($lines)) . "\n\nVerwaltung: " . $origin . '/admin.html'); };
/* Fehlversuche bremsen: höchstens $max je Schlüssel in 15 Minuten */
$tooMany = function ($key, $max = 8) use ($now) { return (bool)kv_update('tries', function (&$a) use ($key, $max, $now) {
  foreach ($a as $k => $l) { $a[$k] = array_values(array_filter($l, fn($t) => $now - $t < 900000)); if (!$a[$k]) unset($a[$k]); }
  if (count($a[$key] ?? []) >= $max) return true; $a[$key][] = $now; return false; }); };
$teamList = fn() => array_map('norm_mail', kv_all('cfg_team')['list'] ?? []);
/* Team-Liste: einzelne Adressen («mail») oder ganze Domains als @firma.ch («dom»). Bei einer Domain zählt die Zuteilung erst nach Bestätigung der E-Mail (Link + Sitzung dieses Kontos). */
$teamMatch = fn($list, $email) => in_array($email, $list, true) ? 'mail' : (in_array('@' . (explode('@', $email)[1] ?? ''), $list, true) ? 'dom' : '');
$teamAsk = function ($u) use ($sendMail, $origin, $now) { $tok = bin2hex(random_bytes(32));
  kv_update('confirms', function (&$a) use ($tok, $u, $now) { foreach ($a as $k => $x) if ($now - ($x['t'] ?? 0) > 7 * 864e5) unset($a[$k]); $a[hash('sha256', $tok)] = ['email' => $u['email'], 't' => $now]; });
  return $sendMail($u['email'], 'Balloon Manager – Team-Zugang bestätigen', 'Hallo ' . ($u['vorname'] ?? '') . "\n\ndeine E-Mail-Adresse gehört zu einer Domain des Blaser Ballooning Teams. Bestätige sie, dann ist für dich alles frei – kostenlos und ohne Ablauf.\n\n1. Bei Balloon Manager anmelden (falls du es nicht schon bist)\n2. Diesen Link öffnen (7 Tage gültig):\n\n" . $origin . '/team.html#' . $tok . "\n\nWenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren.\n\nBalloon Manager"); };
$orders = function () use ($now) { return array_filter(kv_all('orders'), fn($o) => $now - ($o['t'] ?? 0) < 14 * 864e5); };
/* Nutzer-Protokoll: eine Datei je Nutzer und Tag (log_<Fingerabdruck>_<Tag>.json), 30 Tage aufbewahrt */
$logFile = fn($email, $day) => 'log_' . substr(hash('sha256', norm_mail($email)), 0, 24) . '_' . $day;
$logPut = function ($email, $ev) use ($logFile, $now) { try { kv_update($logFile($email, gmdate('Y-m-d')), function (&$a) use ($ev) { foreach ($ev as $e) $a[] = $e; if (count($a) > 5000) $a = array_slice($a, -5000); });
    if (random_int(0, 40) === 0) foreach ((array)glob(CACHE_DIR . '/log_*.json') as $f) if (@filemtime($f) < time() - 31 * 86400) @unlink($f); } catch (Throwable $e) {} };
$logEv = fn($email, $k, $d = '') => $logPut($email, [['t' => $now, 'k' => mb_substr((string)$k, 0, 40), 'd' => mb_substr((string)$d, 0, 240), 's' => 1]]);
/* Konto mit allem löschen: Konto, Fahrten, Nachrechnungen, Protokoll, Fehlerberichte, offene Bestellungen (Belege über Zahlungen bleiben) */
$wipe = function ($email) use ($logFile) { $email = norm_mail($email);
  kv_update('users', function (&$a) use ($email) { unset($a[$email]); });
  foreach (['trips', 'nach', 'bugs', 'orders', 'resets'] as $n) kv_update($n, function (&$a) use ($email) { foreach ($a as $k => $x) if (is_array($x) && ($x['email'] ?? '') === $email) unset($a[$k]); });
  kv_update('tries', function (&$a) use ($email) { foreach (array_keys($a) as $k) if (substr($k, -strlen($email) - 1) === ':' . $email) unset($a[$k]); });
  foreach ((array)glob(CACHE_DIR . '/' . $logFile($email, '') . '*.json') as $f) @unlink($f); };
$me = sess();
$needMe = function () use ($me) { if (!$me) J(['error' => true, 'code' => 'login', 'reason' => 'Bitte anmelden'], 401); };
/* Erinnerung zur Verlängerung: 30 Tage vor Ablauf einmal je Laufzeit; höchstens ein Lauf am Tag (nicht in der Testphase, nicht fürs Team) */
$remind = function ($force = false) use ($mailReady, $sendMail, $PLANS, $adm, $now, $origin) { if (!$mailReady) return 0; $day = gmdate('Y-m-d'); $c = kv_all('cfg_cron');
  if (!$force && ($c['remind'] ?? '') === $day) return 0; kv_update('cfg_cron', function (&$a) use ($day) { $a['remind'] = $day; }); $n = 0;
  foreach (kv_all('users') as $u) { $un = $u['until'] ?? 0;
    if (($u['mails'] ?? true) === false || !empty($u['team']) || !empty($u['trial']) || !isset($PLANS[$u['plan'] ?? '']) || $u['plan'] === 'std' || !($un > $now) || $un - $now > 30 * 864e5 || ($u['remFor'] ?? 0) === $un || $adm($u['email'])) continue;
    $bis = date('d.m.Y', (int)($un / 1000)); $left = (int)ceil(($un - $now) / 864e5);
    if ($sendMail($u['email'], 'Balloon Manager – dein Zugang läuft am ' . $bis . ' ab', 'Hallo ' . ($u['vorname'] ?? '') . "\n\ndein Tarif «" . $PLANS[$u['plan']]['name'] . '» bei Balloon Manager läuft in ' . $left . ($left === 1 ? ' Tag' : ' Tagen') . ' ab, am ' . $bis . ".\n\nEr verlängert sich nicht von selbst. Wenn du weiterfahren willst, verlängerst du hier um ein Jahr – die neue Laufzeit schliesst nahtlos an:\n\n" . $origin . "/abo.html\n\nOhne Verlängerung bleibt dein Konto bestehen und fällt auf die kostenlose Standard-Version (Region, Tragkraft) zurück.\n\nGut Land!\nBalloon Manager")) { $u['remFor'] = $un; user_put($u); $n++; } }
  return $n; };

switch ($r) {
case 'me':
  if (!$me) J(['auth' => true, 'login' => false, 'access' => null]);
  try { $remind(); } catch (Throwable $e) {}
  J(array_merge(['auth' => true, 'login' => true, 'feat' => true, 'mail' => $mailReady, 'pay' => false], $pub($me)));

case 'auth/register':
  $email = norm_mail($B['email'] ?? ''); $vor = mb_substr(trim((string)($B['vorname'] ?? '')), 0, 80); $name = mb_substr(trim((string)($B['name'] ?? '')), 0, 80); $pw = $B['passwort'] ?? null;
  if ($vor === '' || $name === '') J(['error' => true, 'reason' => 'Bitte Vorname und Name angeben'], 400);
  if (!$okMail($email)) J(['error' => true, 'reason' => 'Bitte eine gültige E-Mail-Adresse angeben'], 400);
  if (!$pwOk($pw)) J(['error' => true, 'reason' => 'Passwort mindestens 8 Zeichen'], 400);
  if (empty($B['agb'])) J(['error' => true, 'reason' => 'Bitte die Nutzungsbedingungen akzeptieren'], 400);
  if (empty($B['mails'])) J(['error' => true, 'reason' => 'Bitte dem Empfang der System-E-Mails zustimmen'], 400);
  if ($tooMany('reg:' . ($_SERVER['REMOTE_ADDR'] ?? 'x'), 10)) J(['error' => true, 'reason' => 'Zu viele Versuche – bitte in 15 Minuten nochmals'], 429);
  /* Das Admin-Konto kann nur anlegen, wer das Passwort kennt, das bei der Einrichtung des Verzeichnisschutzes (api/schutz.php) für diese Adresse gesetzt wurde. */
  if ($adm($email)) { $h = '';
    foreach ((array)@file(CACHE_DIR . '/.htpasswd', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $l) { $p = explode(':', $l, 2); if (count($p) === 2 && strtolower($p[0]) === $email) $h = $p[1]; }
    if ($h === '' || !password_verify($pw, $h)) J(['error' => true, 'reason' => 'Dieses Konto kann hier nur mit dem Passwort angelegt werden, das du auf der Einrichtungsseite (Verzeichnisschutz) gesetzt hast'], 403); }
  if (user_get($email)) J(['error' => true, 'reason' => 'Diese E-Mail ist schon registriert – bitte anmelden oder Passwort zurücksetzen'], 409);
  $tm = $teamMatch($teamList(), $email); $team = $tm === 'mail'; $td = $team ? 0 : $TRIAL;
  $u = ['email' => $email, 'vorname' => $vor, 'name' => $name, 'pw' => password_hash($pw, PASSWORD_DEFAULT), 'pv' => 0, 'created' => $now, 'plan' => $td ? 'full' : 'std', 'until' => $td ? $now + $td * 864e5 : 0, 'trial' => $td > 0, 'pays' => [], 'agb' => $now, 'mails' => true, 'mailsAt' => $now];
  if ($team) { $u['team'] = true; $u['teamBy'] = 'list'; }
  if ($tm === 'dom') $u['teamWait'] = true;
  user_put($u); if ($tm === 'dom') $teamAsk($u);
  $notify('Neue Registrierung', [$vor . ' ' . $name . ' <' . $email . '>', $team ? 'Kreis: Blaser Ballooning Team (alles frei)' : ($tm === 'dom' ? 'Kreis: Team-Domain – wartet auf Bestätigung der E-Mail' . ($mailReady ? '' : ' (E-Mail-Versand fehlt: in der Verwaltung von Hand zuteilen)') : 'Kreis: Registriert'), $team ? '' : ($td ? 'Testphase Vollversion: ' . $td . ' Tage' : 'Tarif: Standard'), 'Adresse der Seite: ' . ($_SERVER['HTTP_HOST'] ?? '')]);
  $logEv($email, 'Registriert', $team ? 'Team' : ($tm === 'dom' ? 'Team-Domain, wartet auf Bestätigung' : 'Registriert'));
  sess_set($u); J(['ok' => true, 'me' => $pub($u)]);

case 'auth/login':
  $email = norm_mail($B['email'] ?? '');
  if ($tooMany('in:' . $email)) J(['error' => true, 'reason' => 'Zu viele Versuche – bitte in 15 Minuten nochmals oder Passwort zurücksetzen'], 429);
  $u = user_get($email);
  if (!$u || !password_verify((string)($B['passwort'] ?? ''), (string)$u['pw'])) J(['error' => true, 'reason' => 'E-Mail oder Passwort falsch'], 401);
  $logEv($email, 'Angemeldet', substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 120));
  sess_set($u); J(['ok' => true, 'me' => $pub($u)]);

case 'auth/confirm':
  /* Team-Zugang über eine freigegebene Domain bestätigen: braucht die Sitzung dieses Kontos UND den Link aus der Mail. {resend:true} schickt die Mail nochmals. */
  if (!$me) J(['error' => true, 'code' => 'login', 'reason' => 'Bitte zuerst anmelden und den Link aus der E-Mail danach nochmals öffnen'], 401);
  $u = $me;
  if (!empty($B['resend'])) { if (empty($u['teamWait']) || !empty($u['team'])) J(['error' => true, 'reason' => 'Für dieses Konto ist keine Bestätigung offen'], 400);
    if (!$mailReady) J(['error' => true, 'reason' => 'Der E-Mail-Versand ist noch nicht eingerichtet – der Betreiber teilt dich von Hand zu'], 503);
    if ($tooMany('tc:' . $u['email'], 3)) J(['error' => true, 'reason' => 'Zu viele Versuche – bitte in 15 Minuten nochmals'], 429);
    if ($teamAsk($u)) J(['ok' => true]); J(['error' => true, 'reason' => 'Die E-Mail konnte nicht verschickt werden'], 502); }
  $tok = preg_replace('/[^a-f0-9]/', '', (string)($B['token'] ?? '')); if (strlen($tok) !== 64) J(['error' => true, 'reason' => 'Link ungültig'], 400);
  if (!empty($u['team'])) J(['ok' => true, 'me' => $pub($u)]);
  $k = hash('sha256', $tok); $rec = kv_all('confirms')[$k] ?? null;
  if (!$rec || $now - $rec['t'] > 7 * 864e5) J(['error' => true, 'reason' => 'Link abgelaufen oder schon verwendet'], 410);
  if ($rec['email'] !== $u['email']) J(['error' => true, 'reason' => 'Dieser Link gehört zu einem anderen Konto – bitte mit der Adresse anmelden, an die die E-Mail ging'], 403);
  if (!$teamMatch($teamList(), $u['email'])) J(['error' => true, 'reason' => 'Diese Adresse ist nicht mehr für das Team freigegeben'], 403);
  $u['team'] = true; $u['teamBy'] = 'list'; $u['teamWait'] = false; user_put($u); kv_update('confirms', function (&$a) use ($k) { unset($a[$k]); });
  J(['ok' => true, 'me' => $pub($u)]);

case 'auth/delete':
  $needMe(); if ($adm($me['email'])) J(['error' => true, 'reason' => 'Das Admin-Konto kann nicht gelöscht werden'], 400);
  if ($tooMany('del:' . $me['email'], 5)) J(['error' => true, 'reason' => 'Zu viele Versuche – bitte in 15 Minuten nochmals'], 429);
  if (!password_verify((string)($B['passwort'] ?? ''), (string)$me['pw'])) J(['error' => true, 'reason' => 'Passwort falsch'], 401);
  $wipe($me['email']); $notify('Konto gelöscht', [trim(($me['vorname'] ?? '') . ' ' . ($me['name'] ?? '')) . ' <' . $me['email'] . '>', 'Vom Nutzer selbst gelöscht, mit allen gespeicherten Fahrten, Nachrechnungen und dem Protokoll.']);
  sess_set(null); J(['ok' => true]);

case 'auth/profile':
  $needMe(); $u = $me; $t = function ($v, $n) { return mb_substr(trim((string)($v ?? '')), 0, $n); };
  $vor = $t($B['vorname'] ?? '', 80); $nam = $t($B['name'] ?? '', 80);
  if ($vor === '' || $nam === '') J(['error' => true, 'reason' => 'Bitte Vorname und Name angeben'], 400);
  if (!empty($B['neu'])) {
    if ($tooMany('pw:' . $u['email'], 5)) J(['error' => true, 'reason' => 'Zu viele Versuche – bitte in 15 Minuten nochmals'], 429);
    if (!password_verify((string)($B['alt'] ?? ''), (string)$u['pw'])) J(['error' => true, 'reason' => 'Bisheriges Passwort falsch'], 401);
    if (!$pwOk($B['neu'])) J(['error' => true, 'reason' => 'Neues Passwort mindestens 8 Zeichen'], 400);
    $u['pw'] = password_hash((string)$B['neu'], PASSWORD_DEFAULT); $u['pv'] = ($u['pv'] ?? 0) + 1; }
  $u['vorname'] = $vor; $u['name'] = $nam; $u['tel'] = $t($B['tel'] ?? '', 40); $u['ort'] = $t($B['ort'] ?? '', 80);
  if (isset($B['mails']) && is_bool($B['mails']) && $B['mails'] !== (($u['mails'] ?? true) !== false)) { $u['mails'] = $B['mails']; $u['mailsAt'] = $now; }
  user_put($u); if (!empty($B['neu'])) sess_set($u); $logEv($u['email'], 'Profil geändert', !empty($B['neu']) ? 'mit neuem Passwort' : '');
  J(['ok' => true, 'me' => $pub($u)]);

case 'auth/logout': sess_set(null); J(['ok' => true]);

case 'auth/forgot':
  /* einmaliger Link, 60 Minuten gültig; gespeichert wird nur der Fingerabdruck. Die Antwort verrät nicht, ob es das Konto gibt. */
  $email = norm_mail($B['email'] ?? ''); if (!$okMail($email)) J(['error' => true, 'reason' => 'Bitte eine gültige E-Mail-Adresse angeben'], 400);
  if ($tooMany('fg:' . $email, 4)) J(['ok' => true, 'mail' => $mailReady]);
  $u = user_get($email);
  if ($u) { $tok = bin2hex(random_bytes(32)); $link = $origin . '/reset.html#' . $tok;
    $sent = $sendMail($email, 'Balloon Manager – neues Passwort vergeben', 'Hallo ' . ($u['vorname'] ?? '') . "\n\nfür dein Konto bei Balloon Manager wurde ein neues Passwort angefordert.\nÜber diesen Link vergibst du es (60 Minuten gültig, nur einmal verwendbar):\n\n" . $link . "\n\nWenn du das nicht warst, kannst du diese Nachricht ignorieren – dein Passwort bleibt unverändert.\n\nBalloon Manager");
    kv_update('resets', function (&$a) use ($tok, $email, $link, $sent, $now) { foreach ($a as $k => $x) if ($now - ($x['t'] ?? 0) > 3600000) unset($a[$k]);
      $a[hash('sha256', $tok)] = ['email' => $email, 't' => $now]; if (!$sent) $a['q:' . $email] = ['email' => $email, 'link' => $link, 't' => $now, 'q' => 1]; }); }
  J(['ok' => true, 'mail' => $mailReady]);

case 'auth/reset':
  $tok = preg_replace('/[^a-f0-9]/', '', (string)($B['token'] ?? '')); if (strlen($tok) !== 64) J(['error' => true, 'reason' => 'Link ungültig'], 400);
  if (!$pwOk($B['passwort'] ?? null)) J(['error' => true, 'reason' => 'Passwort mindestens 8 Zeichen'], 400);
  $k = hash('sha256', $tok); $rec = kv_all('resets')[$k] ?? null;
  if (!$rec || $now - $rec['t'] > 3600000) J(['error' => true, 'reason' => 'Link abgelaufen oder schon verwendet – bitte neu anfordern'], 410);
  $u = user_get($rec['email']); if (!$u) J(['error' => true, 'reason' => 'Konto nicht gefunden'], 404);
  $u['pw'] = password_hash($B['passwort'], PASSWORD_DEFAULT); $u['pv'] = (int)($u['pv'] ?? 0) + 1; user_put($u);
  kv_update('resets', function (&$a) use ($k, $u) { unset($a[$k], $a['q:' . $u['email']]); }); kv_update('tries', function (&$a) use ($u) { unset($a['in:' . $u['email']]); });
  sess_set($u); J(['ok' => true, 'me' => $pub($u)]);

case 'pay/config':
  $pc = kv_all('cfg_pay'); J(['twint' => !empty($pc['twint']), 'mode' => 'link', 'clientId' => null, 'sandbox' => false, 'payTo' => $PAYTO, 'prices' => $PRICES, 'currencies' => ['CHF', 'EUR'], 'trialDays' => $TRIAL]);

case 'pay/link':
  /* Betrag, Währung und Empfänger bestimmt nur der Server. PayPal meldet die Zahlung an /api/pay/ipn; sonst schaltet der Admin nach Zahlungseingang frei. */
  if (!$me) J(['error' => true, 'reason' => 'Bitte zuerst anmelden'], 401);
  if (!empty($me['team'])) J(['error' => true, 'reason' => 'Du gehörst zum Blaser Ballooning Team – für dich ist alles frei'], 400);
  $plan = in_array($B['plan'] ?? '', ['pro', 'full'], true) ? $B['plan'] : null; $cur = ($B['cur'] ?? '') === 'EUR' ? 'EUR' : 'CHF';
  if (!$plan) J(['error' => true, 'reason' => 'Tarif fehlt'], 400);
  if (empty($B['verzicht'])) J(['error' => true, 'reason' => 'Bitte bestätige die sofortige Freischaltung ohne Rückerstattung'], 400);
  $amt = $PRICES[$plan]['y']; $tok = bin2hex(random_bytes(12)); $ord = ['tok' => $tok, 'email' => $me['email'], 'plan' => $plan, 'per' => 'y', 'cur' => $cur, 'amt' => $amt, 't' => $now, 'via' => 'link', 'verzicht' => $now];
  if (($B['via'] ?? '') === 'twint') { $pc = kv_all('cfg_pay'); if (empty($pc['twint'])) J(['error' => true, 'reason' => 'Twint ist noch nicht eingerichtet'], 400);
    $ord['code'] = 'BM-' . strtoupper(substr($tok, 0, 8)); $ord['cur'] = 'CHF'; $ord['via'] = 'twint'; kv_update('orders', function (&$a) use ($ord) { $a[$ord['tok']] = $ord; });
    $notify('Bestellung ausgelöst (Twint)', [$me['email'], $PLANS[$plan]['name'] . ' · 365 Tage · ' . $amt . ' CHF', 'Code in der Twint-Mitteilung: ' . $ord['code'], 'Nach Zahlungseingang in der Verwaltung freischalten.']);
    J(['twint' => $pc['twint'], 'twintName' => $pc['twintName'] ?? '', 'amt' => $amt, 'cur' => 'CHF', 'code' => $ord['code'], 'tok' => $tok]); }
  kv_update('orders', function (&$a) use ($ord) { $a[$ord['tok']] = $ord; });
  $notify('Bestellung ausgelöst (PayPal)', [$me['email'], $PLANS[$plan]['name'] . ' · 365 Tage · ' . $amt . ' ' . $cur, 'Bestell-Code: ' . $tok, 'Der Käufer ist jetzt bei PayPal. Bestätigt PayPal die Zahlung, wird automatisch freigeschaltet – sonst in der Verwaltung.']);
  J(['url' => 'https://www.paypal.com/cgi-bin/webscr?' . http_build_query(['cmd' => '_xclick', 'business' => $PAYTO, 'item_name' => 'Balloon Manager ' . $PLANS[$plan]['name'] . ' – 365 Tage', 'amount' => number_format($amt, 2, '.', ''), 'currency_code' => $cur, 'custom' => $tok, 'no_shipping' => '1', 'no_note' => '1', 'notify_url' => $origin . '/api/pay/ipn', 'return' => $origin . '/abo.html?bezahlt=1', 'cancel_return' => $origin . '/abo.html']), 'tok' => $tok]);

case 'pay/ipn':
  /* Jeder kann diese Adresse aufrufen – es zählt nur, was PayPal selbst bestätigt (Rückfrage bei PayPal), mit passendem Empfänger, Betrag, Währung, Bestellung. Jede Zahlung nur einmal. */
  $raw = (string)file_get_contents('php://input'); $done = function () { header('content-type: text/plain'); echo 'OK'; exit; };
  if (!function_exists('curl_init')) { http_response_code(503); exit('später nochmals'); }
  $c = curl_init('https://ipnpb.paypal.com/cgi-bin/webscr'); curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_HTTPHEADER => ['content-type: application/x-www-form-urlencoded', 'user-agent: BalloonManager-IPN'], CURLOPT_POSTFIELDS => 'cmd=_notify-validate&' . $raw]);
  $v = curl_exec($c); curl_close($c); if ($v === false) { http_response_code(503); exit('später nochmals'); }
  if (trim((string)$v) !== 'VERIFIED') $done();
  parse_str($raw, $p); $txn = preg_replace('/[^A-Z0-9]/i', '', (string)($p['txn_id'] ?? '')); $tok = preg_replace('/[^a-f0-9]/', '', (string)($p['custom'] ?? ''));
  if ($txn === '' || $tok === '' || ($p['payment_status'] ?? '') !== 'Completed') $done();
  if (!in_array($PAYTO, [strtolower((string)($p['receiver_email'] ?? '')), strtolower((string)($p['business'] ?? ''))], true)) $done();
  if (isset(kv_all('pays')[$txn])) $done();
  $ord = $orders()[$tok] ?? null; if (!$ord) $done();
  if (($p['mc_currency'] ?? '') !== $ord['cur'] || abs((float)($p['mc_gross'] ?? 0) - $ord['amt']) > 0.001) { kv_update('orders', function (&$a) use ($tok, $p) { if (isset($a[$tok])) $a[$tok]['note'] = 'Betrag stimmt nicht: ' . ($p['mc_gross'] ?? '') . ' ' . ($p['mc_currency'] ?? ''); }); $done(); }
  $u = user_get($ord['email']); if (!$u) $done();
  $grant($u, $ord['plan'], 365, ['id' => $txn, 'amt' => $ord['amt'], 'cur' => $ord['cur']]); user_put($u);
  kv_update('pays', function (&$a) use ($txn, $ord, $now) { $a[$txn] = ['email' => $ord['email'], 'at' => $now, 'plan' => $ord['plan'], 'amt' => $ord['amt'], 'cur' => $ord['cur']]; });
  kv_update('orders', function (&$a) use ($tok) { unset($a[$tok]); });
  $notify('Zahlung bestätigt (PayPal)', [$ord['email'], $ord['plan'] . ' · 365 Tage · ' . $ord['amt'] . ' ' . $ord['cur'], 'Automatisch freigeschaltet. PayPal-Vorgang: ' . $txn]);
  $done();

/* ---- Gespeicherte Fahrten, Nachrechnungen, Lernmodell, Nutzer-Protokoll, Fehlerbericht (wie /functions/api/{trips,nach,learn,log,bug}.js) ---- */
case 'trips':
  $needMe(); $mine = function () use ($me, $now) { $o = []; foreach (kv_all('trips') as $t) if (($t['email'] ?? '') === $me['email'] && (!empty($t['arch']) || $t['t1'] + 36 * 36e5 > $now)) $o[] = $t; usort($o, fn($a, $b) => $b['t0'] <=> $a['t0']); return $o; };
  if (!$POST) J(['trips' => $mine(), 'mail' => $mailReady]);
  /* abgelaufene, nicht archivierte Fahrten bei jeder Änderung aufräumen */
  $sweep = function (&$a) use ($now) { foreach ($a as $k => $t) if (empty($t['arch']) && ($t['t1'] ?? 0) + 36 * 36e5 < $now) unset($a[$k]); };
  if (($B['action'] ?? '') === 'save') {
    if ($planOf($me) !== 'full') J(['error' => true, 'reason' => 'Fahrten speichern und überwachen gehört zur Vollversion'], 403);
    $x = is_array($B['trip'] ?? null) ? $B['trip'] : []; $num = fn($v, $lo, $hi) => (is_numeric($v) && $v >= $lo && $v <= $hi) ? $v + 0 : null;
    $t0 = $num($x['t0'] ?? null, $now - 864e5, $now + 12 * 864e5); $t1 = $t0 === null ? null : $num($x['t1'] ?? null, $t0, $t0 + 4 * 864e5); $si = is_array($x['site'] ?? null) ? $x['site'] : [];
    $la = $num($si['lat'] ?? null, -90, 90); $lo = $num($si['lon'] ?? null, -180, 180);
    if (!in_array($x['kind'] ?? '', ['alpen', 'weit', 'eco', 'gas'], true) || $t0 === null || $t1 === null || $la === null || $lo === null || empty($x['sum']) || !is_array($x['set'] ?? null)) J(['error' => true, 'reason' => 'Fahrt unvollständig'], 400);
    $t = ['id' => bin2hex(random_bytes(8)), 'email' => $me['email'], 'kind' => $x['kind'], 'title' => mb_substr((string)($x['title'] ?? 'Fahrt'), 0, 140), 'created' => $now, 't0' => $t0, 't1' => $t1,
      'site' => ['id' => substr((string)($si['id'] ?? ''), 0, 40), 'n' => mb_substr((string)($si['n'] ?? ''), 0, 80), 'lat' => $la, 'lon' => $lo, 'elev0' => $num($si['elev0'] ?? null, -100, 5000) ?: 500],
      'set' => $x['set'], 'sum' => $x['sum'], 'path' => substr((string)($x['path'] ?? ''), 0, 20000), 'watch' => ($B['watch'] ?? true) !== false, 'arch' => false, 'hist' => [], 'runs' => 0];
    $t['vers'] = [['at' => $now, 'sum' => $t['sum'], 'path' => substr($t['path'], 0, 8000), 'by' => 'save']];
    if (strlen(json_encode($t)) > 60000) J(['error' => true, 'reason' => 'Fahrt zu gross zum Speichern'], 413);
    $all = $mine(); if (count(array_filter($all, fn($q) => empty($q['arch']))) >= 20) J(['error' => true, 'reason' => 'Höchstens 20 laufende Fahrten – bitte zuerst eine löschen oder archivieren'], 409);
    foreach ($all as $q) if (empty($q['arch']) && $q['site']['id'] === $t['site']['id'] && abs($q['t0'] - $t0) < 60000) { $q['watch'] = $t['watch']; $q['sum'] = $t['sum']; $q['set'] = $t['set']; $q['path'] = $t['path']; $q['title'] = $t['title']; $q['t1'] = $t1;
      kv_update('trips', function (&$a) use ($q) { $a[$q['email'] . ':' . $q['id']] = $q; }); J(['ok' => true, 'id' => $q['id'], 'updated' => true]); }
    kv_update('trips', function (&$a) use ($t, $sweep) { $sweep($a); $a[$t['email'] . ':' . $t['id']] = $t; }); $logEv($me['email'], 'Fahrt beobachten', $t['title']); J(['ok' => true, 'id' => $t['id']]);
  }
  $id = preg_replace('/[^a-f0-9]/', '', (string)($B['id'] ?? '')); $k = $me['email'] . ':' . $id; $t = kv_all('trips')[$k] ?? null; if (!$t || $id === '') J(['error' => true, 'reason' => 'Fahrt nicht gefunden'], 404);
  $act = (string)($B['action'] ?? ''); $logEv($me['email'], 'Fahrt: ' . substr($act, 0, 12) . (isset($B['on']) ? ($B['on'] ? ' ein' : ' aus') : ''), $t['title']);
  if ($act === 'del') { kv_update('trips', function (&$a) use ($k) { unset($a[$k]); }); J(['ok' => true]); }
  if ($act === 'update') { if (!is_array($B['sum'] ?? null)) J(['error' => true, 'reason' => 'Stand fehlt'], 400);
    $v = ['at' => $now, 'sum' => $B['sum'], 'path' => substr((string)($B['path'] ?? ''), 0, 8000), 'by' => 'user']; if (strlen(json_encode($v)) > 12000) J(['error' => true, 'reason' => 'Stand zu gross'], 413);
    $out = kv_update('trips', function (&$a) use ($k, $v, $B, $now) { if (!isset($a[$k])) return null; $t = $a[$k]; $vs = !empty($t['vers']) ? $t['vers'] : [['at' => $t['created'], 'sum' => $t['base'] ?? $t['sum'], 'path' => '', 'by' => 'save']]; $vs[] = $v;
      $t['vers'] = count($vs) > 6 ? array_merge([$vs[0]], array_slice($vs, -5)) : $vs; $t['sum'] = $v['sum']; $t['base'] = $v['sum']; if ($v['path'] !== '') $t['path'] = $v['path']; $t['last'] = $now; $t['runs'] = ($t['runs'] ?? 0) + 1; $t['note'] = '';
      $t1 = $B['t1'] ?? null; if (is_numeric($t1) && $t1 > $t['t0'] && $t1 < $t['t0'] + 4 * 864e5) $t['t1'] = $t1 + 0; $a[$k] = $t; return $t; });
    J(['ok' => true, 'trip' => $out]); }
  if ($act === 'watch') { kv_update('trips', function (&$a) use ($k, $B) { if (isset($a[$k])) $a[$k]['watch'] = !empty($B['on']); }); J(['ok' => true]); }
  if ($act === 'archive') { if (empty($B['on']) && $t['t1'] + 36 * 36e5 < $now) { kv_update('trips', function (&$a) use ($k) { unset($a[$k]); }); J(['ok' => true, 'deleted' => true]); }
    kv_update('trips', function (&$a) use ($k, $B) { if (isset($a[$k])) $a[$k]['arch'] = !empty($B['on']); }); J(['ok' => true]); }
  J(['error' => true, 'reason' => 'unbekannte Aktion'], 400);

case 'nach':
  $needMe();
  if (!$POST) { $o = []; foreach (kv_all('nach') as $r0) if (($r0['email'] ?? '') === $me['email']) $o[] = ['id' => $r0['id'], 'at' => $r0['at'], 'name' => $r0['name'], 'model' => $r0['model'], 'tot' => $r0['tot'], 'bands' => $r0['bands'], 'tracks' => array_map(fn($t) => ['id' => $t['id'], 't0' => $t['t0'], 't1' => $t['t1'], 'dist' => $t['dist'], 'n' => count($t['seg'])], $r0['tracks'])];
    usort($o, fn($a, $b) => $b['at'] <=> $a['at']); J(['list' => $o]); }
  $f1 = fn($v) => is_numeric($v) ? round($v, 1) : null; $stt = fn($o) => is_array($o) ? ['n' => (int)($o['n'] ?? 0), 'k' => is_numeric($o['k'] ?? null) ? round($o['k'], 3) : null, 'dd' => $f1($o['dd'] ?? null), 've' => $f1($o['ve'] ?? null), 'mae' => $f1($o['mae'] ?? null)] : null;
  $tracks = []; foreach (array_slice(is_array($B['tracks'] ?? null) ? $B['tracks'] : [], 0, 12) as $t) { $seg = [];
    foreach (array_slice(is_array($t['seg'] ?? null) ? $t['seg'] : [], 0, 400) as $x) { if (!is_array($x) || count($x) < 6) continue; $ok = true; foreach (array_slice($x, 0, 6) as $v) if (!is_numeric($v)) $ok = false; if ($ok) $seg[] = [(int)round($x[0]), (int)round($x[1] / 60000), round($x[2], 1), round($x[3], 1), (int)round($x[4]), (int)round($x[5])]; }
    if ($seg && ($t['t0'] ?? 0) > 0) $tracks[] = ['id' => substr((string)($t['id'] ?? ''), 0, 80), 't0' => $t['t0'] + 0, 't1' => ($t['t1'] ?? 0) + 0, 'dist' => $f1($t['dist'] ?? null), 'seg' => $seg]; }
  if (!$tracks) J(['error' => true, 'reason' => 'Keine auswertbaren Abschnitte'], 400);
  $sig = ($B['model'] ?? '') . '|' . implode(',', array_map(fn($t) => $t['t0'] . '-' . $t['t1'], $tracks)); $id = null; foreach (kv_all('nach') as $r0) if (($r0['email'] ?? '') === $me['email'] && ($r0['sig'] ?? '') === $sig) $id = $r0['id'];
  $rec = ['id' => $id ?: bin2hex(random_bytes(8)), 'email' => $me['email'], 'at' => $now, 'sig' => $sig, 'name' => mb_substr((string)($B['name'] ?? 'Eigene Spuren'), 0, 120), 'model' => substr((string)($B['model'] ?? ''), 0, 40), 'gas' => !empty($B['gas']), 'tot' => $stt($B['tot'] ?? null),
    'bands' => array_map(fn($x) => array_merge(['b' => [(float)($x['b'][0] ?? 0), (float)($x['b'][1] ?? 0)]], $stt($x)), array_slice(is_array($B['bands'] ?? null) ? $B['bands'] : [], 0, 8)), 'tracks' => $tracks];
  if (strlen(json_encode($rec)) > 400000) J(['error' => true, 'reason' => 'Nachrechnung zu gross zum Speichern'], 413);
  kv_update('nach', function (&$a) use ($rec) { $a[$rec['email'] . ':' . $rec['id']] = $rec; }); $logEv($me['email'], 'Nachrechnung gespeichert', $rec['name'] . ' · ' . count($tracks) . ' Fahrt(en)');
  $T = $rec['tot'] ?: []; $pct = isset($T['k']) ? (int)round(($T['k'] - 1) * 100) : null; $dir = fn($d) => $d === null ? '–' : (abs($d) < 0.5 ? 'keine Drehung' : abs($d) . '° ' . ($d > 0 ? 'nach rechts' : 'nach links'));
  $mailed = $sendMail($me['email'], 'Balloon Manager – deine Nachrechnung «' . $rec['name'] . '»', implode("\n", ['Hallo ' . ($me['vorname'] ?? ''), '', 'deine Nachrechnung «' . $rec['name'] . '» ist gespeichert (' . count($tracks) . ' Fahrt(en)).', '', 'Echter Wind gegenüber der damaligen Prognose:',
    '· Geschwindigkeit: ' . ($pct === null ? '–' : ($pct === 0 ? 'wie vorhergesagt' : abs($pct) . ' % ' . ($pct > 0 ? 'stärker' : 'schwächer') . ' als vorhergesagt')), '· Richtung: ' . $dir($T['dd'] ?? null) . ' (mittlere Abweichung ' . (isset($T['mae']) ? $T['mae'] . '°' : '–') . ')', '· Mittlerer Windfehler: ' . (isset($T['ve']) ? $T['ve'] . ' km/h' : '–'), '',
    'Gespeichert sind nur die Vergleichswerte, nicht deine Spur.', '', $origin . '/fahrten.html', '', 'Balloon Manager']));
  J(['ok' => true, 'id' => $rec['id'], 'mail' => $mailed, 'replaced' => (bool)$id]);

case 'learn':
  $needMe(); $l = kv_all('learn'); J(['learn' => $l ?: null]);

case 'log':
  if (!$me) J(['ok' => false], 401);
  $ev = []; foreach (array_slice(is_array($B['ev'] ?? null) ? $B['ev'] : [], 0, 150) as $e) { $k = substr((string)($e['k'] ?? ''), 0, 40); if ($k !== '') $ev[] = ['t' => (float)($e['t'] ?? $now), 'k' => $k, 'd' => mb_substr((string)($e['d'] ?? ''), 0, 240)]; }
  if ($ev) $logPut($me['email'], $ev); J(['ok' => true, 'n' => count($ev)]);

case 'bug':
  $needMe(); $text = mb_substr(trim((string)($B['text'] ?? '')), 0, 4000); if (mb_strlen($text) < 5) J(['error' => true, 'reason' => 'Bitte kurz beschreiben, was passiert ist'], 400);
  if ($tooMany('bug:' . $me['email'], 6)) J(['error' => true, 'reason' => 'Zu viele Berichte in kurzer Zeit – bitte in 15 Minuten nochmals'], 429);
  $info = []; foreach (array_slice(is_array($B['info'] ?? null) ? $B['info'] : [], 0, 40, true) as $k => $v) { if (preg_match('/key|token|secret|pass/i', (string)$k)) continue; $info[$k] = is_string($v) ? mb_substr($v, 0, $k === 'set' ? 30000 : 400) : (is_bool($v) || is_numeric($v) ? $v : null); }
  $ev = array_map(fn($e) => ['t' => (float)($e['t'] ?? 0), 'k' => substr((string)($e['k'] ?? ''), 0, 40), 'd' => mb_substr((string)($e['d'] ?? ''), 0, 240)], array_slice(is_array($B['ev'] ?? null) ? $B['ev'] : [], -200));
  $bid = bin2hex(random_bytes(4)); $rec = ['id' => $bid, 'at' => $now, 'email' => $me['email'], 'name' => trim(($me['vorname'] ?? '') . ' ' . ($me['name'] ?? '')), 'text' => $text, 'info' => $info, 'ev' => $ev, 'done' => false];
  kv_update('bugs', function (&$a) use ($rec, $now) { foreach ($a as $k => $x) if ($now - ($x['at'] ?? 0) > 365 * 864e5) unset($a[$k]); $a[$rec['id']] = $rec; }); $logEv($me['email'], 'Problem gemeldet', 'Nr. ' . $bid);
  $notify('Fehlerbericht Nr. ' . $bid, [$rec['name'] . ' <' . $me['email'] . '>', '', $text, '', 'Version ' . ($info['ver'] ?? '?') . ' · Reiter ' . ($info['tab'] ?? '?') . ' · ' . ($info['view'] ?? '') . ' · ' . substr((string)($info['ua'] ?? ''), 0, 140), !empty($info['lastErr']) ? 'Letzter Fehler: ' . $info['lastErr'] : '', 'Alle Angaben und die letzten Schritte stehen in der Verwaltung unter «Fehlerberichte».']);
  J(['ok' => true, 'id' => $bid]);

case 'cron/remind':
  if (!$mailReady) J(['ok' => false, 'reason' => 'E-Mail-Versand nicht eingerichtet'], 503);
  J(['ok' => true, 'sent' => $remind()]);
}

/* ---- ab hier nur Admin ---- */
if (strpos($r, 'admin/') !== 0) J(['error' => true, 'reason' => 'unbekannte Adresse'], 404);
$needMe(); if (!$adm($me['email'])) J(['error' => true, 'reason' => 'nur Admin'], 403);
switch ($r) {
case 'admin/users':
  if (!$POST) { $users = [];
    foreach (kv_all('users') as $u) $users[] = ['email' => $u['email'], 'vorname' => $u['vorname'] ?? '', 'name' => $u['name'] ?? '', 'created' => $u['created'] ?? 0, 'plan' => $planOf($u), 'team' => !empty($u['team']), 'teamWait' => !empty($u['teamWait']) && empty($u['team']), 'trial' => empty($u['team']) && !empty($u['trial']) && ($u['until'] ?? 0) > $now, 'until' => $u['until'] ?? 0, 'pays' => count(array_filter($u['pays'] ?? [], fn($p) => !empty($p['amt'])))];
    usort($users, fn($a, $b) => $b['created'] <=> $a['created']); $os = array_values($orders()); usort($os, fn($a, $b) => $b['t'] <=> $a['t']);
    J(['users' => $users, 'resets' => array_values(array_filter(kv_all('resets'), fn($x) => !empty($x['q']) && $now - $x['t'] < 3600000)), 'orders' => $os]); }
  if (!empty($B['order'])) { $tok = preg_replace('/[^a-f0-9]/', '', (string)$B['order']); $ord = $orders()[$tok] ?? null; if (!$ord) J(['error' => true, 'reason' => 'Bestellung nicht gefunden'], 404);
    if (empty($B['drop'])) { $u = user_get($ord['email']); if (!$u) J(['error' => true, 'reason' => 'Nutzer nicht gefunden'], 404); $grant($u, $ord['plan'], 365, ['id' => 'manuell-' . $tok, 'amt' => $ord['amt'], 'cur' => $ord['cur']]); user_put($u); }
    kv_update('orders', function (&$a) use ($tok) { unset($a[$tok]); }); J(['ok' => true]); }
  $u = user_get($B['email'] ?? ''); if (!$u) J(['error' => true, 'reason' => 'Nutzer nicht gefunden'], 404);
  if (!empty($B['purge'])) { if ($adm($u['email'])) J(['error' => true, 'reason' => 'Das Admin-Konto kann nicht gelöscht werden'], 400); $wipe($u['email']); J(['ok' => true, 'purged' => true]); }
  if (!empty($B['plan'])) { if (!isset($PLANS[$B['plan']])) J(['error' => true, 'reason' => 'Tarif unbekannt'], 400);
    if ($B['plan'] === 'std') { $u['plan'] = 'std'; $u['until'] = 0; $u['trial'] = false; } else $grant($u, $B['plan'], min(3660, max(1, (int)($B['days'] ?? 365))), ['id' => 'manuell']); }
  if (array_key_exists('team', $B) && $B['team'] !== null) { $u['team'] = (bool)$B['team']; $u['teamBy'] = 'manual'; $u['teamWait'] = false; }
  if (isset($B['passwort'])) { if (!$pwOk($B['passwort'])) J(['error' => true, 'reason' => 'Passwort mindestens 8 Zeichen'], 400); $u['pw'] = password_hash($B['passwort'], PASSWORD_DEFAULT); $u['pv'] = (int)($u['pv'] ?? 0) + 1; }
  user_put($u); J(['ok' => true]);

case 'admin/team':
  /* Team-Liste = E-Mail-Adressen des Blaser Ballooning Teams. Beim Speichern werden bestehende Konten angeglichen; von Hand zugeteilte bleiben. */
  if (!$POST) J(['list' => $teamList()]);
  $all = array_values(array_filter(array_map('norm_mail', preg_split('/[,;\s]+/', (string)($B['list'] ?? ''))))); $bad = []; $ok = [];
  foreach ($all as $x) { if ($okMail($x)) $ok[] = $x; elseif (preg_match('/^@?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/', $x)) $ok[] = '@' . ltrim($x, '@'); else $bad[] = $x; }
  $list = array_slice(array_values(array_unique($ok)), 0, 500); kv_update('cfg_team', function (&$a) use ($list) { $a = ['list' => $list]; });
  $ask = [];
  $cnt = kv_update('users', function (&$a) use ($list, $teamMatch, &$ask) { $on = 0; $off = 0; $wait = 0;
    foreach ($a as $k => $u) { $m = $teamMatch($list, $u['email']);
      if ($m === 'mail' && empty($u['team'])) { $a[$k]['team'] = true; $a[$k]['teamBy'] = 'list'; $a[$k]['teamWait'] = false; $on++; }
      elseif ($m === 'dom' && empty($u['team']) && empty($u['teamWait'])) { $a[$k]['teamWait'] = true; $wait++; if ($wait <= 50) $ask[] = $a[$k]; }
      elseif ($m === '' && !empty($u['team']) && ($u['teamBy'] ?? '') === 'list') { $a[$k]['team'] = false; $off++; }
      elseif ($m === '' && !empty($u['teamWait'])) { $a[$k]['teamWait'] = false; } }
    return [$on, $off, $wait]; });
  foreach ($ask as $u) $teamAsk($u);
  J(['ok' => true, 'list' => $list, 'bad' => $bad, 'on' => $cnt[0], 'off' => $cnt[1], 'wait' => $cnt[2]]);

case 'admin/log':
  if ($POST) { $bid = preg_replace('/[^a-f0-9]/', '', (string)($B['bug'] ?? '')); if ($bid === '' || !isset(kv_all('bugs')[$bid])) J(['error' => true, 'reason' => 'Bericht nicht gefunden'], 404);
    kv_update('bugs', function (&$a) use ($bid, $B) { if (!empty($B['del'])) unset($a[$bid]); else $a[$bid]['done'] = !empty($B['done']); }); J(['ok' => true]); }
  $bid = preg_replace('/[^a-f0-9]/', '', (string)($_GET['bug'] ?? '')); if ($bid !== '') { $b0 = kv_all('bugs')[$bid] ?? null; if (!$b0) J(['error' => true, 'reason' => 'Bericht nicht gefunden'], 404); J(['bug' => $b0]); }
  $em = norm_mail($_GET['email'] ?? ''); $day = preg_replace('/[^0-9-]/', '', (string)($_GET['day'] ?? ''));
  if ($em !== '') { $days = []; foreach ((array)glob(CACHE_DIR . '/' . $logFile($em, '') . '*.json') as $f) if (preg_match('/_(\d{4}-\d{2}-\d{2})\.json$/', $f, $m)) $days[] = $m[1]; rsort($days);
    $ev = $day !== '' ? array_values(kv_all($logFile($em, $day))) : []; usort($ev, fn($a, $b) => $a['t'] <=> $b['t']); J(['email' => $em, 'day' => $day, 'days' => $days, 'ev' => $ev]); }
  $bl = array_map(fn($b0) => ['id' => $b0['id'], 'at' => $b0['at'], 'email' => $b0['email'], 'name' => $b0['name'], 'text' => mb_substr($b0['text'], 0, 300), 'done' => !empty($b0['done']), 'ver' => $b0['info']['ver'] ?? null, 'tab' => $b0['info']['tab'] ?? null], array_values(kv_all('bugs')));
  usort($bl, fn($a, $b) => $b['at'] <=> $a['at']); J(['bugs' => $bl]);

case 'admin/pay':
  if (!$POST) J(['pay' => (object)kv_all('cfg_pay')]);
  $tw = substr(trim(preg_replace('/[^0-9+ ]/', '', (string)($B['twint'] ?? ''))), 0, 24); $nm = mb_substr(trim((string)($B['twintName'] ?? '')), 0, 80);
  if ($tw !== '' && strlen(preg_replace('/\D/', '', $tw)) < 9) J(['error' => true, 'reason' => 'Twint-Nummer unvollständig'], 400);
  $pay = ['twint' => $tw, 'twintName' => $nm]; kv_update('cfg_pay', function (&$a) use ($pay) { $a = $pay; }); J(['ok' => true, 'pay' => $pay]);
}
J(['error' => true, 'reason' => 'unbekannte Adresse'], 404);
