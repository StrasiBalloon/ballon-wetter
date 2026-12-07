<?php
/* Balloon Flight Manager – Zwischenserver für klassisches Webhosting (PHP), z. B. df.eu.
   Gleiche Aufgabe wie die Cloudflare-Funktionen in /functions: Wetterdaten serverseitig holen, für alle Nutzer
   zwischenspeichern und die Schlüssel anhängen. Die Schlüssel stehen nur in config.php auf dem Server –
   nie im Browser und nie im Repository. */
declare(strict_types=1);
error_reporting(0);
$CFG = ['OM_KEY' => '', 'MB_KEY' => '', 'ADMIN' => 'david@strasmann.eu', 'FREI' => '', 'LIMIT' => 0, 'PUBLIC' => false];
$cf = __DIR__ . '/config.php';
if (is_file($cf)) { $x = include $cf; if (is_array($x)) $CFG = array_merge($CFG, $x); }
define('CACHE_DIR', __DIR__ . '/cache');

function J($o, int $status = 200): void {
  http_response_code($status);
  header('content-type: application/json; charset=utf-8');
  header('cache-control: no-store');
  echo json_encode($o, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function lst($s): array { return array_values(array_filter(preg_split('/[,;\s]+/', strtolower((string)$s)))); }
/* Angemeldeter Nutzer: Verzeichnisschutz des Hosters (Benutzername = E-Mail) */
function who(): string {
  $u = $_SERVER['REMOTE_USER'] ?? $_SERVER['REDIRECT_REMOTE_USER'] ?? $_SERVER['PHP_AUTH_USER'] ?? '';
  return strtolower(trim((string)$u));
}
function is_admin(array $CFG): bool { $w = who(); return $w !== '' && in_array($w, lst($CFG['ADMIN']), true); }
/* Ohne Anmeldung (Verzeichnisschutz) gibt der Zwischenserver nichts heraus – sonst könnte jeder die Schlüssel verbrauchen. PUBLIC => true hebt das auf. */
function need_login(array $CFG): void { if (who() === '' && empty($CFG['PUBLIC'])) J(['error' => true, 'code' => 'login', 'reason' => 'Anmeldung nötig – Verzeichnisschutz für die Seite einrichten'], 401); }
function cache_ok(): bool {
  if (!is_dir(CACHE_DIR)) @mkdir(CACHE_DIR, 0700, true);
  if (is_dir(CACHE_DIR) && !is_file(CACHE_DIR . '/.htaccess')) @file_put_contents(CACHE_DIR . '/.htaccess', "Require all denied\nDeny from all\n");
  return is_dir(CACHE_DIR) && is_writable(CACHE_DIR);
}
function jget(string $name) { $f = CACHE_DIR . '/' . $name . '.json'; if (!is_file($f)) return null; $j = json_decode((string)@file_get_contents($f), true); return is_array($j) ? $j : null; }
function jput(string $name, $v): void { @file_put_contents(CACHE_DIR . '/' . $name . '.json', json_encode($v), LOCK_EX); }
function frei_list(array $CFG): array { return array_merge(lst($CFG['FREI']), array_map('strtolower', array_map('strval', cache_ok() ? (jget('cfg_frei') ?? []) : []))); }
