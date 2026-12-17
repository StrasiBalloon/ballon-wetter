<?php
/* Verzeichnisschutz einrichten (df.eu hat dafür keinen Menüpunkt): legt die Passwortdatei für die Anmeldung an der Seite an.
   Benutzername = E-Mail-Adresse. Das Passwort wird nur verschlüsselt gespeichert (bcrypt), in api/cache/.htpasswd – dieser Ordner wird nie ausgeliefert.
   Solange noch keine Passwortdatei existiert, darf die Seite jeder aufrufen (einmalige Ersteinrichtung – gleich nach dem Hochladen erledigen).
   Danach nur noch der Admin (angemeldet über den Verzeichnisschutz): weitere Benutzer anlegen, Passwörter ändern, Benutzer entfernen. */
require __DIR__ . '/lib.php';
if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off') { if (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') !== 'https') { http_response_code(400); exit('Nur über https – sonst ginge das Passwort unverschlüsselt durchs Netz.'); } }
if (!cache_ok()) { http_response_code(500); exit('Ordner api/cache ist nicht beschreibbar.'); }
$file = CACHE_DIR . '/.htpasswd';
$users = [];
if (is_file($file)) foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $l) { $p = explode(':', $l, 2); if (count($p) === 2) $users[strtolower($p[0])] = $p[1]; }
$first = count($users) === 0;
if (!$first && !is_admin($CFG)) { http_response_code(403); exit('Der Schutz ist eingerichtet. Änderungen nur für den Admin (an der Seite anmelden).'); }
$msg = ''; $ok = false;
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && !same_origin()) { http_response_code(403); exit('Änderungen nur über das Formular dieser Seite.'); }
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
  $mail = strtolower(trim((string)($_POST['mail'] ?? ''))); $pw = (string)($_POST['pw'] ?? ''); $pw2 = (string)($_POST['pw2'] ?? '');
  if (!empty($_POST['del'])) { $d = strtolower((string)$_POST['del']); if ($d === who()) $msg = 'Das eigene Konto kann nicht entfernt werden.'; else { unset($users[$d]); $ok = true; $msg = 'Benutzer entfernt.'; } }
  elseif (!preg_match('/^[^@\s:]+@[^@\s:]+\.[^@\s:]+$/', $mail)) $msg = 'Bitte eine gültige E-Mail-Adresse angeben.';
  elseif ($first && !in_array($mail, lst($CFG['ADMIN']), true)) $msg = 'Das erste Konto muss die Admin-Adresse sein (' . htmlspecialchars(implode(', ', lst($CFG['ADMIN']))) . ').';
  elseif (strlen($pw) < 10) $msg = 'Passwort mindestens 10 Zeichen.';
  elseif ($pw !== $pw2) $msg = 'Die beiden Passwörter sind nicht gleich.';
  else { $users[$mail] = password_hash($pw, PASSWORD_BCRYPT); $ok = true; $msg = 'Gespeichert: ' . htmlspecialchars($mail); }
  if ($ok) { $out = ''; foreach ($users as $u => $h) $out .= $u . ':' . $h . "\n"; file_put_contents($file, $out, LOCK_EX); @chmod($file, 0640); $first = false; }
}
header('content-type: text/html; charset=utf-8'); header('cache-control: no-store');
?><!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Verzeichnisschutz – Balloon Manager</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:560px;margin:28px auto;padding:0 16px;color:#13263a}label{display:block;margin:12px 0 0;font-weight:600}input{display:block;width:100%;padding:10px;font-size:16px;border:1px solid #c8d4e0;border-radius:8px;box-sizing:border-box}button{margin-top:16px;padding:11px 18px;font-weight:700;background:#008bd2;color:#fff;border:0;border-radius:8px;font-size:15px}code{word-break:break-all;background:#eef3f8;padding:2px 5px;border-radius:4px}.m{padding:10px;border-radius:8px;background:#eef3f8;margin:12px 0}td{padding:4px 8px 4px 0}</style></head><body>
<h1>Verzeichnisschutz</h1>
<?php if ($msg) echo '<div class="m">' . $msg . '</div>'; ?>
<p><?php echo $first ? 'Ersteinrichtung: Lege das Admin-Konto an. Benutzername ist die E-Mail-Adresse.' : 'Benutzer anlegen oder Passwort ändern. Benutzername ist die E-Mail-Adresse.'; ?></p>
<form method="post" autocomplete="off"><label>E-Mail<input type="email" name="mail" required value="<?php echo $first ? htmlspecialchars(lst($CFG['ADMIN'])[0] ?? '') : ''; ?>"></label><label>Passwort (mindestens 10 Zeichen)<input type="password" name="pw" minlength="10" required autocomplete="new-password"></label><label>Passwort wiederholen<input type="password" name="pw2" minlength="10" required autocomplete="new-password"></label><button type="submit">Speichern</button></form>
<?php if (!$first) { echo '<h2>Benutzer</h2><table>'; foreach ($users as $u => $h) echo '<tr><td>' . htmlspecialchars($u) . '</td><td><form method="post" style="margin:0"><input type="hidden" name="del" value="' . htmlspecialchars($u) . '"><button type="submit" style="margin:0;padding:5px 10px;background:#fff;color:#c62828;border:1px solid #c62828">entfernen</button></form></td></tr>'; echo '</table>';
  echo '<h2>Pfad der Passwortdatei</h2><p>Dieser Pfad muss einmal bei GitHub als Variable <code>DF_HTPASSWD</code> hinterlegt sein, damit der Schutz eingeschaltet wird:</p><p><code id="pfad">' . htmlspecialchars($file) . '</code></p>'; } ?>
</body></html>
