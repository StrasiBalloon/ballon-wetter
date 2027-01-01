# Sicherheit und Datenschutz – Bestandsaufnahme und Massnahmen

Stand Dezember 2026. Das Repository ist öffentlich: Hier stehen keine Schlüssel, keine Adressen und keine Mailadressen ausser dem Betreiber.

## 1. Was öffentlich erreichbar ist

| Bereich | Vorher | Jetzt |
|---|---|---|
| Einstiegsseite `/de/` `/en/` `/fr/`, `/landing/*`, Impressum, Datenschutz, Nutzungsbedingungen | – | öffentlich, indexierbar (gewollt) |
| `index.html` (App) | nur mit Sitzung (eigenes Login) bzw. Cloudflare Access | unverändert; ohne Sitzung → Einstiegsseite |
| App-Programmteile (`app.js`, `far.js`, … 30 Dateien) | öffentlich lesbar | nur mit Sitzung, sonst 404 (sobald das eigene Login aktiv ist) |
| Übersetzung der Oberfläche (`i18n.js`, `i18n.json`) | öffentlich lesbar | öffentlich lesbar – Anmeldung, Anleitung und Tracking-Ansicht brauchen sie ohne Sitzung (enthält nur Texte der Oberfläche) |
| `track.html`, `core.js`, `map.js`, `track.js` | öffentlich | bleiben öffentlich – nötig für Ansichts-Links ohne Konto; Daten nur mit gültigem Schlüssel |
| `track-admin.js` | – | nur für den Betreiber, sonst 404 |
| `docs/`, `test/`, `tools/`, `lib/`, `functions/`, `server-php/`, `.github/`, `README.md`, `CLAUDE.md`, `schluessel.js` | **öffentlich auslieferbar** (Quellcode der Server-Logik, Tests, Notizen) | nie ausgeliefert, 404 wie ein unbekannter Pfad – auch auf der Hauptseite mit Access |
| Kartendaten (`basemap*.json`, `dem*.json`, `airspace*.json`, `osm_ch.json` …) | öffentlich | öffentlich (für die Ansichtsseite nötig, Daten Dritter) |
| `/api/*` | Sitzung nötig ausser Anmeldung, Zahlung (IPN), Ingest mit Token, Ansichts-Link | unverändert; Bremse je IP neu |
| GitHub-Repository | öffentlich: ganzer Quellcode, Tests, Doku, Verlauf | unverändert – **nur David kann es privat stellen** (siehe 4.) |

## 2. Befunde

- **Rückschluss auf Konten (Enumeration):**
  - *Vorher:* Die Registrierung meldete «schon registriert» (409). Die Anmeldung rechnete bei unbekanntem Konto kein Passwort (Zeitunterschied).
  - *Jetzt:* Die Antworten sind gleich, und der Inhaber bekommt einen Hinweis per Mail. Die Passwortprüfung läuft immer.
  - *Rest:* Bei einer echten Neuregistrierung wird sofort eine Sitzung gesetzt, sonst nicht. Daran lässt sich das Ergebnis erkennen. Das ist bewusst so (sonst wäre der Ablauf für neue Nutzer umständlicher) und durch die Bremse auf 10 Versuche je 15 min begrenzt.
- **Passwort vergessen:** gibt immer dieselbe Antwort (war schon so).
- **Fehlertexte:** Das Betreiber-Archiv und andere Betreiberpfade antworten für alle anderen wie ein unbekannter Pfad. Live-, Push- und Favoriten-Meldungen haben Codes ohne interne Details.
- **Cookies:** `bm_s` mit `HttpOnly; Secure; SameSite=Lax`, HMAC-signiert, Sitzungs-Version `pv`. Neu: «Auf allen Geräten abmelden» erhöht `pv`.
- **CORS:** Keine `Access-Control-Allow-Origin`-Köpfe, also nur dieselbe Herkunft. Der Proxy `/api/get` erlaubt nur gelistete Wetter- und Kartenquellen.
- **Köpfe:**
  - Vorher gab es keine.
  - Jetzt gelten nosniff, Referrer-Policy, `X-Frame-Options SAMEORIGIN`, Permissions-Policy, HSTS (1 Jahr) und `X-Robots-Tag noindex` für alles ausser der Einstiegsseite.
  - CSP ist zuerst *Report-Only* gesetzt, weil die App Inline-Skripte nutzt. Wenn in der Browser-Konsole keine Verstösse erscheinen, kann sie auf erzwingend umgestellt werden.
- **Bremsen:**
  - Je IP und Instanz höchstens 120 API-Anfragen in 10 s; ohne Sprache oder mit Skript-Kennung 40. Darüber kommt 429 «bitte einen Moment warten».
  - Dazu bestehende Bremsen je Konto bzw. IP für Anmeldung (8 je Konto, 30 je IP), Registrierung (10 je IP), Suche, Nachrechnen (10/15 min, 30/Tag) und Ansichts-Links.
  - Die Bremse im Speicher der Instanz ist nur ein grober Schutz. Für echte Bot-Abwehr braucht es Cloudflare-Regeln (siehe 4.).
- **Honigtopf:** unsichtbares Feld in Anmeldung, Registrierung und «Passwort vergessen».
- **Protokolle:**
  - Nutzerprotokoll 30 Tage; nur der Betreiber sieht es; ohne Passwörter, Schlüssel und Freitext.
  - Öffentliche GitHub-Actions-Protokolle enthalten nur Zähler (Überwachung, Lernen, Nachrechnen) – geprüft in `tools/trackpost.js` und `tools/learn.js`.
- **Service Worker:** Er speichert App-Dateien und Wetterabrufe für den Betrieb ohne Netz, nie Live-Positionen (`/api/track` ausgenommen) und nie die Einstiegsseite als App.
- **Geheimnisse:**
  - Im aktuellen Stand sind keine Schlüssel vorhanden. Das prüft der Test `t_security` in jedem CI-Lauf.
  - **Im Verlauf:** Zwei Commits vom 11.12.2026 (`fc16c81`, entfernt in `211bb24`) enthalten die private Mailadresse eines Dritten. Wer den Verlauf durchsucht, findet sie. Abhilfe siehe 4.
  - Schlüsselmuster (`re_`, `fc-`, `AKIA`, private Schlüssel, `sk_`) wurden im ganzen Verlauf nicht gefunden.

## 3. Kopierschutz – was er bringt und was nicht

- **Bringt etwas:**
  - App-Code und Übersetzungen werden nur nach Anmeldung ausgeliefert. Crawler und Neugierige ohne Konto sehen nur die Einstiegsseite.
  - Das Lernmodell (Strasi-Gewichte) gibt es nur angemeldet, mit Konto-Kennung (`wm`) und Ablauf. Ein weitergegebenes Modell lässt sich so einem Konto zuordnen.
  - Beim Ausliefern wird verkleinert (`tools/build.js` mit esbuild). Der Code wird dadurch schwerer zu lesen, die Quelle im Repo bleibt lesbar.
  - `LICENSE` («Alle Rechte vorbehalten») und robots-Regeln gegen KI-Crawler schaffen die rechtliche Grundlage.
- **Bringt nichts bzw. wenig:**
  - Code, der im Browser läuft, kann jeder angemeldete Nutzer lesen und kopieren – auch verkleinert.
  - Solange das GitHub-Repository öffentlich ist, liegt der vollständige, kommentierte Quellcode dort. Der wirksamste einzelne Schritt ist deshalb, das Repository privat zu stellen.
- **Bewusst nicht gemacht:**
  - Den Rechenkern ganz auf den Server verlegen: zu grosser Umbau, und die App muss ohne Netz im Korb rechnen.
  - Den Code verschleiern («Obfuscation»): kaum Nutzen, macht die App langsamer und Fehler schwer findbar.

## 4. Was nur David kann (Cloudflare-Dashboard, GitHub)

1. **Repository privat stellen:**
   - GitHub → Repository → Settings → General → ganz unten «Danger Zone» → «Change repository visibility» → Private.
   - Folge: Die GitHub-Actions laufen weiter. Prüfen, dass der Cloudflare-Pages-Build Zugriff behält: Pages → Settings → Builds → GitHub-Verbindung.
2. **Verlauf bereinigen (private Mailadresse):** nur nötig, wenn das Repository öffentlich bleibt. Mit `git filter-repo --replace-text` die Adresse ersetzen und mit Force-Push neu hochladen. Danach müssen alle lokalen Kopien neu geklont werden. Alternativ das Repository privat stellen und den Dritten informieren.
3. **Build mit Verkleinerung einschalten:**
   - Pages → Projekt → Settings → Builds & deployments.
   - Build command: `npm i --no-save esbuild@0.24 && node tools/build.js`
   - Build output directory: `dist`
   - Danach werden `docs/`, `test/` usw. gar nicht mehr hochgeladen.
4. **Bot-Schutz:**
   - Security → Bots → «Bot Fight Mode» einschalten (bzw. «Super Bot Fight Mode» mit Pro/Business: «Definitely automated» → Block, «Likely automated» → Managed Challenge, ausser `/api/track/ingest` und `/api/pay/ipn`).
5. **Rate-Limit-Regel (WAF):**
   - Security → WAF → Rate limiting rules → «Create rule».
   - Wenn URI-Pfad mit `/api/` beginnt, dann je IP 300 Anfragen pro Minute; Aktion «Block» für 1 Minute.
   - Zweite Regel für `/api/auth/` mit 20 pro Minute.
6. **HTTPS und HSTS:**
   - SSL/TLS → Edge Certificates → «Always Use HTTPS» an.
   - HSTS aktivieren (max-age 6 Monate, includeSubDomains), erst nachdem alles über HTTPS läuft.
7. **Hotlink-Schutz:** Scrape Shield → Hotlink Protection an (Bilder und Videos der Einstiegsseite nur von der eigenen Seite).
8. **Access:**
   - Für den Livegang siehe `docs/livegang.md`.
   - Empfehlung: Access danach nur noch für `/admin.html` und `/api/admin/*` als zweite Hürde.
9. **Schlüssel rotieren:**
   - Im Verlauf wurden keine Schlüssel gefunden.
   - Rotieren, falls je einer per Chat, Mail oder Screenshot geteilt wurde: Resend, meteoblue, Open-Meteo-Kunde, PayPal, VAPID (`cfg:vapid` löschen → neue Schlüssel, Abos erneuern sich still).
10. **Verträge zur Auftragsverarbeitung (DPA/AVV):**
    - Cloudflare (Dashboard → Account → Configurations → Data Processing Addendum, Klick-Bestätigung), Resend (Settings → DPA anfordern), PayPal (in den Nutzungsbedingungen enthalten).
    - Ablegen und in der Datenschutzseite erwähnen.
11. **Impressum:** Postadresse ergänzen, falls ein geschäftsmässiges Angebot angenommen wird (kostendeckend, privat – im Zweifel ergänzen).

## 5. Tests

`node test/t_security.mjs` prüft:
- Sicherheitsköpfe, `_headers`, robots.txt
- dass `test/`, `docs/`, `tools/`, `lib/`, `functions/` usw. eine 404 wie ein unbekannter Pfad liefern
- App-Dateien nur mit Sitzung
- die Bremse
- gleiche Antworten bei Anmeldung und Registrierung, den Honigtopf
- «überall abmelden»
- den Datenexport
- das Wasserzeichen
- den Geheimnis-Scan (Schlüsselmuster, Mailadressen ausser Betreiber und `@example.org`)
- `LICENSE`
