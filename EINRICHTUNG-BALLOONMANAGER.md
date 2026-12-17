# balloonmanager.com einrichten

Zwei Wege laufen parallel. **A** ist der Hauptweg, **B** der Aufbau auf dem eigenen Webspace bei df.eu.
Passwörter und Schlüssel trägst du immer selbst ein – nie im Chat schicken.

## Entwicklung: zwei Zweige

| Zweig | Zweck | Adresse A (Cloudflare) | Adresse B (df.eu) |
|---|---|---|---|
| `main` | Hauptseite, was Kunden sehen | www.balloonmanager.com | Ordner der Hauptseite |
| `dev` | Entwicklung und Test | dev.balloonmanager.com | Ordner der DEV-Seite |

Neue Arbeit geht zuerst auf `dev`. Erst auf dein «freigeben» kommt sie auf `main`.

## A – Adresse bei df.eu, Technik bei Cloudflare

1. **Cloudflare** → Workers & Pages → Projekt `ballon-wetter` → Custom domains → `www.balloonmanager.com` hinzufügen. Cloudflare zeigt den nötigen DNS-Eintrag an.
2. **df.eu** → Domain `balloonmanager.com` → DNS-Einstellungen → Eintrag anlegen:
   - Typ `CNAME`, Name `www`, Ziel `ballon-wetter.pages.dev`
3. **DEV:** in Cloudflare zusätzlich `dev.balloonmanager.com` als Custom domain hinzufügen, bei df.eu:
   - Typ `CNAME`, Name `dev`, Ziel `dev.ballon-wetter.pages.dev`
4. **df.eu** → Weiterleitung von `balloonmanager.com` (ohne www) auf `https://www.balloonmanager.com`.
5. **Cloudflare Zero Trust** → Access → Applications → bestehende Anwendung der Seite bearbeiten → die beiden neuen Adressen als weitere Hostnamen eintragen. Sonst ist die Seite dort ohne Anmeldung offen.
6. Warten, bis Cloudflare bei beiden Adressen «Active» zeigt (meist Minuten, selten bis 24 h). Dann `https://www.balloonmanager.com` öffnen.

Schlüssel (Open-Meteo, meteoblue) und Speicher bleiben, wie sie sind.

## B – alles auf dem Webspace bei df.eu (PHP)

Im Repository liegt dafür der Ordner `server-php/`: derselbe Zwischenserver wie bei Cloudflare, in PHP, mit Dateispeicher.
Voraussetzung: Webhosting mit PHP 8 und der Erweiterung curl.

1. **df.eu** → zwei Ordner anlegen, z. B. `/bfm/` und `/bfm-dev/`, und eine Test-Adresse darauf zeigen lassen, z. B. `b.balloonmanager.com` und `b-dev.balloonmanager.com`. So stört B den Weg A nicht.
2. **df.eu** → FTP-Benutzer anlegen (FTPS), der beide Ordner sieht.
3. **df.eu** → für beide Ordner **Verzeichnisschutz** einrichten. Benutzername = deine E-Mail-Adresse (daran erkennt der Zwischenserver den Admin). Ohne Anmeldung gibt der Zwischenserver bewusst nichts heraus.
4. **GitHub** → Repository → Settings → Secrets and variables → Actions → diese Secrets anlegen:
   - `DF_FTP_HOST` – FTP-Server von df.eu
   - `DF_FTP_USER`, `DF_FTP_PASS` – der FTP-Benutzer
   - `DF_DIR_PROD` – z. B. `/bfm/`
   - `DF_DIR_DEV` – z. B. `/bfm-dev/`
5. Ab dann lädt GitHub bei jeder Änderung automatisch hoch: `main` in den Hauptordner, `dev` in den DEV-Ordner.
6. **Einmalig per FTP oder Dateimanager:** in beiden Ordnern `api/config.sample.php` nach `api/config.php` kopieren und die Schlüssel eintragen. Diese Datei wird beim Hochladen nie überschrieben.
7. Prüfen: `https://b.balloonmanager.com/api/ping` muss `"ok":true`, `"om":true`, `"cache":true` und deine E-Mail zeigen.

Wenn B stabil läuft, kann `www` von Cloudflare auf den df.eu-Ordner umgestellt werden (DNS-Eintrag `www` ändern).

### Was B hat und was nicht (Stand 17.12.2026, Entscheid David)
- Auf df.eu laufen nur noch **zwei Dinge**: das feine Gelände (`api/dem.php`, Zugang mit dem Schlüssel `DEM_KEY` oder angemeldet) und der Zwischenserver (`api/get.php`, `ping`, `frei`, `use`, nur mit Verzeichnisschutz).
- **Keine Konten auf df.eu.** Registrierung, Anmeldung, Tarife, Zahlungen, Verwaltung und Datenexport gibt es nur bei Cloudflare (`www`/`dev`). Das frühere `api/konto.php` ist entfernt (steht in der Git-Geschichte). Auf df.eu antwortet `/api/me` mit `{"auth":false}`, alle anderen Konto-Adressen (`/api/auth/…`, `/api/admin/…`, `/api/pay/…`, `/api/trips`, `/api/nach`, `/api/log`, `/api/bug`, `/api/learn`, `/api/cron/remind`) mit 410. `AUTH`, `RESEND_KEY` und `MAIL_FROM` in `api/config.php` werden nicht mehr gebraucht.
- Liegt auf dem Server noch eine alte `api/konto.php` oder ein Ordner `api/cache` mit `users.json`: per FTP löschen (die Datei ist gesperrt, aber Altdaten sollen nicht liegen bleiben).
- Die täglichen Aktualisierungen (Lufträume, DABS) kommen weiterhin über GitHub und werden mit hochgeladen.

## Feines Gelände auf dem Ballonmanager-Server (df.eu)

Seit 17.12.2026 liegen die Geländepakete (viewfinderpanoramas.org, `dem_vfp/`) auf dem df.eu-Webspace, nicht mehr bei Cloudflare.
`www` und `dev` laufen weiterhin auf Cloudflare Pages. Der Cloudflare-Zwischenserver `/api/dem/…` bleibt deshalb die Tür (gleiche Anmeldung wie die App).
Die Daten holt er beim Ballonmanager-Server und speichert sie dort nicht. Auf `b`/`b-dev` liefert `api/dem.php` direkt aus.

- **Hochladen:** Lauf «Gelände Ablage df.eu» (`.github/workflows/gelaende-df.yml`) mit den vorhandenen `DF_FTP_*`-Secrets. Er lädt nur geänderte Dateien und schreibt dafür eine Prüfsummenliste auf den Server. Ziel ist `<DF_DIR_DEV>gelaende/<Version>/`, mit dem optionalen Secret `DF_DIR_DEM` ein anderer Ordner (dann `DEM_DIR` in `api/config.php` setzen). Der Ordner ist per `.htaccess` gesperrt.
- **Grenze:** Variable `DEM_MAX_MB` (Standard 3000). Ist der Upload grösser, bricht der Lauf ab. Erhöhen, wenn das Webspace-Kontingent reicht.
- **Für den Cloudflare-Weg nötig (David):**
  1. GitHub → Secrets → `DEM_KEY` anlegen: eine lange Zufallszeichenkette, mindestens 24 Zeichen. «Deploy df.eu» schreibt sie als `api/dem_key.php` auf den Server.
  2. GitHub → Variables → `DEM_SRV` = `https://b-dev.balloonmanager.com/api/dem/`. Das ist die DEV-Seite auf df.eu, ohne Verzeichnisschutz und ohne Konten – das Gelände gibt sie nur mit dem Schlüssel heraus.
  3. Cloudflare Pages → Projekt → Settings → Variables (Production und Preview): `DEM_SRV` mit derselben Adresse und `DEM_KEY` als Secret mit demselben Wert.
- **Ohne diese Einträge** holt der Zwischenserver wie bisher aus der GitHub-Veröffentlichung. Die Überwachung und das Widget machen es genauso.
