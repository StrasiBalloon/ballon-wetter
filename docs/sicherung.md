# Nächtliche Sicherung auf df.eu

Seit 17.12.2026 (Entscheid David: Daten auch auf dem eigenen Server).

## Was gesichert wird

- **Gesichert:** Konten, Fahrten, Nachrechnungen, Einstellungen, Zahlungsbelege, geteilte Fahrten, Live-Spuren, Widget-Einstellungen, Rückmeldungen, Nutzungsstatistik. Die Liste steht in `functions/api/cron/backup.js` (`GRUPPEN`).
- **Nicht gesichert:** Wetter-Zwischenspeicher, Bremsen und Tageszähler, Passwort-Links, der Signierschlüssel der Sitzungen. Nach einer Wiederherstellung meldet man sich einfach neu an.

## Ablauf

1. Der GitHub-Lauf «Sicherung» läuft täglich um 01:41 UTC. Der Zeitplan wirkt erst, wenn die Datei auf `main` liegt.
2. Er holt die Daten seitenweise über `/api/cron/backup`, nur mit dem Schlüssel `BACKUP_TOKEN`.
3. Er packt sie (gzip) und verschlüsselt sie mit `BACKUP_KEY` (AES-256, PBKDF2 200 000 Runden). Danach prüft er, ob sich die Datei wieder öffnen lässt.
4. Er lädt sie per FTPS nach df.eu in den Ordner `sicherung/`. Der Ordner ist per `.htaccess` für Webzugriffe gesperrt.
5. Die Sicherungen bleiben 30 Tage liegen, je Tag eine Datei.

Im öffentlichen Protokoll stehen nur Zahlen.

## Einrichten (David)

1. Einen langen Zufallswert erzeugen, zum Beispiel im Passwortmanager mit mindestens 32 Zeichen. Ihn als `BACKUP_TOKEN` eintragen:
   - in Cloudflare → ballon-wetter → Einstellungen → Variablen, Typ **Geheimnis**, in Produktion **und** Vorschau;
   - auf GitHub → Settings → Secrets and variables → Actions → Secrets.
2. Einen zweiten, anderen Zufallswert als `BACKUP_KEY` erzeugen, nur auf GitHub eintragen.
   **Zusätzlich im Passwortmanager aufbewahren.** Ohne ihn lässt sich keine Sicherung öffnen.
3. `DF_FTP_HOST`, `DF_FTP_USER` und `DF_FTP_PASS` sind schon vorhanden.

## Öffnen und prüfen

```
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in sicherung-JJJJ-MM-TT.ndjson.gz.enc -pass env:BACKUP_KEY | gunzip > sicherung.ndjson
node tools/sicherung.js pruefen sicherung.ndjson
```

## Zurückspielen (nur bewusst, überschreibt gleichnamige Einträge)

```
node tools/sicherung.js wrangler sicherung.ndjson kv.json
npx wrangler kv bulk put kv.json --namespace-id <ID von ballon-cache>
```

Die Datei kann auch die Grundlage für den späteren Umzug auf einen eigenen Server sein. Jede Zeile enthält Schlüssel, Wert, Metadaten und Ablauf.
