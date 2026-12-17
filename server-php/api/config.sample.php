<?php
/* Vorlage. Auf dem Server als config.php speichern (liegt nur dort, nie im Repository) und die Schlüssel eintragen.
   ADMIN: E-Mail(s), die frische Wetterdaten abrufen dürfen = Benutzername im Verzeichnisschutz.
   LIMIT: Abrufe je 10 Minuten für alle anderen (0 = aus). FREI: E-Mails ohne Grenze, mit Komma getrennt. */
return [
  'OM_KEY' => '',
  'MB_KEY' => '',
  'ADMIN'  => 'david@strasmann.eu',
  'FREI'   => '',
  'LIMIT'  => 0,
  'AUTH'   => '',      // eigene Anmeldung mit Registrierung: 'on' = ein, 'off' = aus, leer = nur auf der Test-Adresse b-dev.…
  'RESEND_KEY' => '',  // E-Mail-Versand (Passwort vergessen, Hinweise, Erinnerung) über resend.com
  'MAIL_FROM'  => '',  // z. B. Balloon Manager <noreply@balloonmanager.com>
  'DEM_DIR' => '',     // feines Gelände: Ordner der Pakete auf dem Server (leer = <Seite>/gelaende, dorthin lädt der Lauf «Gelände Ablage df.eu»)
  'DEM_KEY' => '',     // Schlüssel für den Cloudflare-Zwischenserver und die GitHub-Läufe (sonst aus api/dem_key.php, geschrieben aus dem Secret DEM_KEY)
  'PUBLIC' => false,   // true = ohne Anmeldung nutzbar (nicht empfohlen)
];
