# Livegang www.balloonmanager.com: von Cloudflare Access auf das eigene Login

Heute schützt Cloudflare Access die Hauptseite. Der Türsteher (`functions/_middleware.js`) greift dort nicht ein, und die Einstiegsseite unter `/` erscheint erst, wenn die eigene Anmeldung auf www eingeschaltet ist. Auf dev läuft schon alles mit dem eigenen Login (davor zusätzlich Access).

## Vorbereitung (vor dem Tag X)

- **Freigabe:** David sagt «freigeben» → dev nach main zusammenführen. Alle Tests müssen grün sein.
- **Secrets und Variablen der Produktion prüfen** (Cloudflare Pages → Projekt → Settings → Variables):
  - `AUTH=on`
  - `ADMIN` = Betreiber-Adresse
  - `RESEND_KEY` und `MAIL_FROM` (Mailversand)
  - `TRACK_USERS` (optional)
  - Preise `PRICE_*` (optional)
  - Willkommensrabatt `INTRO_PCT` (optional, Standard 20 %; erstes Jahr bei Jahresabschluss, nur ohne frühere Zahlung; 0 schaltet ihn aus). Testphasen-Mails (3 Tage vor Ende und am Tag danach) laufen über den bestehenden Erinnerungs-Zeitplaner.
  - KV-Bindung `CACHE`
  - `ACCESS_AUD` = «Application Audience (AUD) Tag» der Access-Anwendung für www (Zero Trust → Access → Applications → Anwendung → Overview). Ist die Variable gesetzt, zählt nur ein Access-Nachweis genau dieser Anwendung (empfohlen; ohne sie gilt jeder gültige Nachweis des eigenen Access-Teams).
  - `ACCESS_TEAM` nur setzen, falls die Team-Domain nicht `square-surf-3457.cloudflareaccess.com` ist.
  - Abrufgrenzen für `/api/get` (optional): `LIMIT_CALLS` (Anbieter-Abrufe je Konto und 10 min, Standard 400), `LIMIT_DAY` (je Tag, Standard 4000), dazu nach Open-Meteo-Gewicht `LIMIT_W10` (je 10 min, Standard 20 000) und `LIMIT_WDAY` (je Tag, Standard 50 000); 0 schaltet die jeweilige Grenze aus. Admin ohne Grenze. Treffer aus dem Speicher zählen nie.
- **Betreiber-Konto:** einmal auf dev registrieren und prüfen, dass es Admin ist. Auf www wird das Admin-Konto über den geprüften Access-Nachweis angelegt: am Tag X **zuerst** `AUTH=on` setzen, solange Access noch die ganze Seite schützt, dann auf www registrieren (die Registrierung mit der Admin-Adresse gelingt nur mit gültigem Access-Nachweis dieser Adresse), erst danach Access einschränken. Teilen dev und www dasselbe KV, besteht das Konto schon.
- **Inhalte prüfen:** Impressum (Postadresse ergänzen, falls nötig) und Datenschutzseite.
- **Mails testen:** Registrierung, Bestätigung, Passwort vergessen und Zahlungsaufforderung je einmal auf dev durchspielen.

## Adresse der Seite für Zeitplaner und Mails (S-23)

Heute zeigen Zeitplaner, Überwachung und Links in Mails auf `dev.balloonmanager.com`. Alles ist vorbereitet, am Tag X genügen zwei Einstellungen:

- **GitHub:** Repository → Settings → Secrets and variables → Actions → Variables → `SITE_URL` = `https://www.balloonmanager.com`. Gilt für die Workflows «Erinnerungen» (`erinnerung.yml`) und «Überwachung» (`ueberwachung.yml`, daraus `tools/watch.js` und `tools/trackpost.js`). Ohne Variable bleibt es bei dev.
- **Cloudflare Pages (Produktion):** Variable `SITE_HOST` = `www.balloonmanager.com` (Link zur Verwaltung in Betreiber-Mails, Links in Fahrt-Mails). Ohne Variable bleibt es bei dev.
- Teilen dev und www dasselbe KV nicht, braucht dev einen eigenen Zeitplaner-Aufruf, sonst laufen die Erinnerungen dort nur beim Öffnen der App.

## Umstellung (Tag X, ca. 15 Minuten)

1. Cloudflare Zero Trust → Access → Applications → Anwendung für `www.balloonmanager.com`: nur noch `/admin.html` und `/api/admin/*` schützen (als zweite Hürde für den Betreiber) oder die Anwendung ganz entfernen.
2. Variable `AUTH=on` (und `SITE_HOST=www.balloonmanager.com`) für die Produktion setzen und neu bereitstellen (Deployments → Retry deployment). In GitHub die Variable `SITE_URL=https://www.balloonmanager.com` setzen.
3. In einem privaten Fenster prüfen:
   - `/` leitet auf `/de/` (bzw. `/en/`, `/fr/`), die Einstiegsseite lädt.
   - Registrieren funktioniert, die Bestätigungs-Mail kommt an, danach öffnet sich die App.
   - Anmelden und Abmelden funktionieren.
   - `track.html#ride=…` mit Anmeldung öffnet die Fahrt direkt.
   - Ein Ansichts-Link funktioniert ohne Konto.
4. Bestehende Nutzer informieren: «Neu mit eigenem Konto – bitte einmal registrieren» (Team-Adressen werden automatisch dem Team zugeordnet).

## Schutz der Verwaltung (seit S-01)

- Jede Funktion unter `/api/admin/*` prüft selbst: mit eigener Anmeldung die Sitzung, sonst (Access-Modus, `AUTH` aus) einen geprüften Access-Nachweis der Admin-Adresse. Der Kopf `cf-access-authenticated-user-email` zählt nie ungeprüft.
- Folge für www vor dem Livegang: Die Verwaltung funktioniert nur, wenn man sich bei Access mit der Admin-Adresse (`ADMIN`) anmeldet. Kommen die Access-Zertifikate nicht (Störung), ist niemand Admin – die übrige App läuft weiter, Wetterabrufe brauchen aber eine erkannte Person.

## Risiken

- **Admin-Konto nicht angelegt, bevor Access weg ist:** Dann kann niemand Admin werden. Abhilfe: Access kurz wieder einschalten und das Konto anlegen.
- **Mailversand fehlt:** Konten bleiben unbestätigt und damit gesperrt. Vorher testen; ohne Mail kein Livegang.
- **Suchmaschinen:** Indexiert werden nur `/de/`, `/en/` und `/fr/`. Die App sendet `noindex` (siehe Sicherheitsblock). Bis Google das umsetzt, vergehen Tage.
- **Alte Lesezeichen auf `/`:** Mit Sitzung öffnet sich die App, ohne Sitzung die Einstiegsseite mit «Anmelden». Kein Datenverlust.

## Rückfallweg (5 Minuten)

- `AUTH` entfernen (oder auf `off` setzen), die Access-Anwendung wie vorher wiederherstellen und neu bereitstellen.
- Konten und Fahrten im KV bleiben unberührt. Die eigene Anmeldung ist dann einfach aus, und Access schützt wieder alles.

## Währungen (CHF, EUR, USD)

- **Feste Preise je Währung:** Sie stehen in `lib/plans.js`. Es gibt keine Live-Umrechnung.
- **Übersteuern:** `PRICE_PRO_Y` usw. gelten für CHF. Je Währung zusätzlich z. B. `PRICE_PRO_Y_EUR`, `PRICE_FULL_M_USD`.
- **Was der Server prüft:** Er rechnet Betrag und Währung selbst. Eine Zahlung in einer anderen Währung oder mit einem anderen Betrag schaltet nichts frei.
- **Fremdwährungen bei PayPal:** Das PayPal-Konto läuft in CHF. EUR- und USD-Zahlungen kommen dort an und werden je nach Einstellung von PayPal umgerechnet oder als Fremdwährungs-Guthaben geführt.
  - PayPal verlangt dafür einen Umrechnungsaufschlag von etwa 3 %, dazu einen Zuschlag für Zahlungen aus dem Ausland.
  - Einstellung: PayPal → Wallet → Währungen.
- **Kurse prüfen:** Die Preise zweimal im Jahr gegen den Wechselkurs prüfen und bei Bedarf in `lib/plans.js` anpassen.
- **Twint:** nur in CHF.
