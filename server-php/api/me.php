<?php
/* /api/me auf df.eu: Konten gibt es hier nicht (mehr). Seit 17.12.2026 (Entscheid David) laufen auf df.eu nur noch das feine Gelände (api/dem.php)
   und der Zwischenserver (api/get.php mit Verzeichnisschutz). Registrierung, Anmeldung, Tarife und Verwaltung gibt es nur bei Cloudflare (functions/).
   Die App erkennt an auth:false, dass keine eigene Anmeldung läuft (wie hinter Cloudflare Access). Das frühere api/konto.php steht in der Git-Geschichte. */
require __DIR__ . '/lib.php';
J(['auth' => false]);
