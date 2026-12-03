# Abo-Version – Einrichtung bei Cloudflare

Diese Version liegt im Branch **pro**. Die Entwicklungsversion (Branch **main**, ballon-wetter.pages.dev) bleibt unverändert.

## 1. Neues Pages-Projekt
Cloudflare → Workers & Pages → Erstellen → Pages → mit Git verbinden → Repository `StrasiBalloon/ballon-wetter`
- Projektname z. B. `ballon-wetter-abo`
- **Produktions-Branch: `pro`**
- Build-Befehl: leer · Ausgabeverzeichnis: `/`

## 2. Bindungen (Einstellungen → Bindungen)
- KV `CACHE` → derselbe Namespace wie bei ballon-wetter (gemeinsamer Wetterspeicher)
- KV `USERS` → **neuer** Namespace, z. B. `ballon-users` (Nutzer und Zahlungen)

## 3. Variablen und Geheimnisse (Einstellungen → Variablen)
| Name | Art | Wert |
|---|---|---|
| `SESSION_SECRET` | Geheimnis | lange Zufallszeichenkette (mind. 40 Zeichen) |
| `OM_KEY` | Geheimnis | Open-Meteo-Schlüssel (wie bei ballon-wetter) |
| `MB_KEY` | Geheimnis | meteoblue-Schlüssel (wie bei ballon-wetter) |
| `PAYPAL_CLIENT_ID` | Variable | Client-ID der PayPal-App (Live) |
| `PAYPAL_SECRET` | Geheimnis | Secret der PayPal-App (Live) |
| `PAYPAL_ENV` | Variable | `live` (zum Testen `sandbox` mit Sandbox-Zugangsdaten) |
| `ADMIN` | Variable | `david@strasmann.eu` |
| `PRICE_CHF` | Variable | `100` |

## 4. PayPal
developer.paypal.com → Apps & Credentials → **Live** → App erstellen → Client-ID und Secret kopieren (nur ins Cloudflare-Formular). Dafür braucht es ein PayPal-**Geschäftskonto**.

## 5. Kein Cloudflare Access
Für die Abo-Version **keine** Access-Anwendung anlegen – die Anmeldung macht das Tool selbst (sonst zählt jeder Kunde als Zero-Trust-Sitz, gratis nur 50).

## 6. Erster Start
Seite öffnen → Registrieren mit `david@strasmann.eu` → Admin, ohne Abo. Verwaltung unter `/admin.html`.

## Updates
Neue Versionen aus main gezielt in pro übernehmen (`git checkout pro && git merge main`), die Abo-Dateien bleiben erhalten. Lufträume zieht die tägliche Aktion um 03:00 automatisch auch in pro nach.
