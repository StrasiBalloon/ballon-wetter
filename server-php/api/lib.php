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
/* Eigene Anmeldung (Registrierung, Passwort, zwei Kreise – wie bei Cloudflare, siehe konto.php). Eingeschaltet mit 'AUTH' => 'on' in config.php
   oder von selbst auf der Test-Adresse b-dev.…; 'AUTH' => 'off' schaltet aus. Ausgeschaltet gilt der Verzeichnisschutz des Hosters. */
function auth_on(array $CFG): bool {
  $a = strtolower((string)($CFG['AUTH'] ?? '')); if ($a === 'off') return false; if ($a === 'on') return true;
  return (bool)preg_match('/^b-dev\./', strtolower((string)($_SERVER['HTTP_HOST'] ?? '')));
}
function norm_mail($m): string { return strtolower(trim((string)$m)); }
/* kleine Ablage: eine JSON-Datei je Thema im Ordner api/cache (wird nie ausgeliefert); Ändern unter Dateisperre */
function kv_all(string $name): array { $j = jget($name); return is_array($j) ? $j : []; }
function kv_update(string $name, callable $fn) {
  $fh = @fopen(CACHE_DIR . '/' . $name . '.json', 'c+'); if (!$fh) return null; $r = null;
  if (flock($fh, LOCK_EX)) { $all = json_decode((string)stream_get_contents($fh), true); if (!is_array($all)) $all = [];
    $r = $fn($all); ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($all, JSON_UNESCAPED_UNICODE)); fflush($fh); flock($fh, LOCK_UN); }
  fclose($fh); return $r;
}
function user_get(string $email) { $a = kv_all('users'); return $a[norm_mail($email)] ?? null; }
function user_put(array $u): void { kv_update('users', function (&$a) use ($u) { $a[$u['email']] = $u; }); }
function sess_secret(): string { $c = kv_all('cfg_secret'); if (!empty($c['s'])) return $c['s']; return (string)kv_update('cfg_secret', function (&$a) { if (empty($a['s'])) $a['s'] = bin2hex(random_bytes(48)); return $a['s']; }); }
function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function sess_cookie(array $u): string { $exp = (time() + 30 * 86400) * 1000; $body = b64u($u['email']) . '.' . $exp . '.' . (int)($u['pv'] ?? 0); return $body . '.' . b64u(hash_hmac('sha256', $body, sess_secret(), true)); }
function sess_set(?array $u): void { setcookie('bm_s', $u ? sess_cookie($u) : '', ['expires' => $u ? time() + 30 * 86400 : 1, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']); }
/* → Nutzer (Array) oder null. Im Cookie steht der Passwort-Stand: nach einem Passwortwechsel gelten alte Sitzungen nicht mehr. */
function sess(): ?array {
  static $done = false, $u = null; if ($done) return $u; $done = true;
  $v = (string)($_COOKIE['bm_s'] ?? ''); $i = strrpos($v, '.'); if (!$i || !cache_ok()) return null;
  $body = substr($v, 0, $i); $p = explode('.', $body);
  if (count($p) !== 3 || !((float)$p[1] > microtime(true) * 1000)) return null;
  if (!hash_equals(b64u(hash_hmac('sha256', $body, sess_secret(), true)), substr($v, $i + 1))) return null;
  $x = user_get((string)base64_decode(strtr($p[0], '-_', '+/')));
  if (!$x || (string)(int)($x['pv'] ?? 0) !== $p[2]) return null;
  return $u = $x;
}
/* Angemeldeter Nutzer: eigene Anmeldung (Sitzung) – oder, wenn die ausgeschaltet ist, der Verzeichnisschutz des Hosters (Benutzername = E-Mail) */
function who(): string {
  global $CFG;
  if (auth_on($CFG)) { $s = sess(); return $s ? $s['email'] : ''; }
  $u = $_SERVER['REMOTE_USER'] ?? $_SERVER['REDIRECT_REMOTE_USER'] ?? $_SERVER['PHP_AUTH_USER'] ?? '';
  return strtolower(trim((string)$u));
}
function is_admin(array $CFG): bool { $w = who(); return $w !== '' && in_array($w, lst($CFG['ADMIN']), true); }
/* Ohne Anmeldung (Verzeichnisschutz) gibt der Zwischenserver nichts heraus – sonst könnte jeder die Schlüssel verbrauchen. PUBLIC => true hebt das auf. */
function need_login(array $CFG): void { if (who() === '' && empty($CFG['PUBLIC'])) J(['error' => true, 'code' => 'login', 'reason' => auth_on($CFG) ? 'Bitte anmelden' : 'Anmeldung nötig – Verzeichnisschutz für die Seite einrichten'], 401); }
function cache_ok(): bool {
  if (!is_dir(CACHE_DIR)) @mkdir(CACHE_DIR, 0700, true);
  if (is_dir(CACHE_DIR) && !is_file(CACHE_DIR . '/.htaccess')) @file_put_contents(CACHE_DIR . '/.htaccess', "Require all denied\nDeny from all\n");
  return is_dir(CACHE_DIR) && is_writable(CACHE_DIR);
}
function jget(string $name) { $f = CACHE_DIR . '/' . $name . '.json'; if (!is_file($f)) return null; $j = json_decode((string)@file_get_contents($f), true); return is_array($j) ? $j : null; }
function jput(string $name, $v): void { @file_put_contents(CACHE_DIR . '/' . $name . '.json', json_encode($v), LOCK_EX); }
function frei_list(array $CFG): array { return array_merge(lst($CFG['FREI']), array_map('strtolower', array_map('strval', cache_ok() ? (jget('cfg_frei') ?? []) : []))); }
/* Formular kommt von dieser Seite? (B-11) Der Verzeichnisschutz (HTTP-Anmeldung) schickt der Browser bei jeder Anfrage mit – auch bei einem
   Formular, das eine fremde Seite abschickt. Darum gelten POST-Änderungen nur, wenn Origin (oder ersatzweise Referer) auf diese Seite zeigt. */
function same_origin(): bool {
  $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? '')); if ($host === '') return false;
  $o = (string)($_SERVER['HTTP_ORIGIN'] ?? ''); if ($o === '' || $o === 'null') $o = (string)($_SERVER['HTTP_REFERER'] ?? '');
  $h = strtolower((string)parse_url($o, PHP_URL_HOST)); $p = parse_url($o, PHP_URL_PORT);
  return $h !== '' && ($p ? $h . ':' . $p : $h) === $host;
}
