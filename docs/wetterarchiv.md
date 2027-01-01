# Wetterarchiv – Betrieb

## Stand 16.12.2026 (13:30): Archiv aus, Momentaufnahme je Fahrt

- meteoblue-Guthaben (Prepaid, 20 000 Credits Rest, gültig bis 13.11.2027): Das tägliche Gitter mit 72 Punkten würde über 1,1 Mio. Credits am Tag kosten. Darum steht im Workflow `WXA_MODELS: 'none'`: der Lauf holt nichts und meldet es. Code und Tests bleiben. Der Zeitplan bleibt aus.
- Neu: Für berechtigte Konten (siehe `docs/meteoblue.md`) legt die App beim Beobachten einer Fahrt die meteoblue-Daten ab, die sie für diese Fahrt ohnehin geladen hat (`wxsnap.js`, `/api/wxsnap`, KV `wxs:<konto>:<stunde>:<fahrt>`, 30 Tage, höchstens 9 Punkte, 96 Stunden, 200 KB). 0 zusätzliche meteoblue-Abrufe. «Nachrechnen» nimmt für meteoblue zuerst diese Momentaufnahme («Prognose vor dem Start»), sonst das Archiv.
- Einhängepunkt (noch nicht gesetzt, solange am Cockpit und an «Meine Fahrten» gearbeitet wird): beim Speichern/Beobachten einer Fahrt in `fahrten.js` bzw. beim Start des Cockpits `window.BWSNAP && BWSNAP.save(tripId, { t0, t1, lats, lons, rows })` mit den Werten aus `ST.fields[<Gruppe>].mbRows` (von `loadMB` in `app.js`) und Start/Ende der Fahrt in ms.

## Zweck

**Stand 16.12.2026 (Entscheid David): Das Archiv sichert nur noch meteoblue**, tageweise, 30 Tage rückwirkend, 1 Lauf am Tag. Grund: meteoblue bietet keine alten Prognosen an (Forecast-API: höchstens 4 Tage zurück, «not a simple archive of model output»). ICON-D2, ICON-EU, ECMWF und GFS holt «Nachrechnen» im Browser bei Open-Meteo (Historical Forecast). Der Open-Meteo-Teil des Archivs bleibt im Code und ist über `WXA_MODELS` abgeschaltet (siehe «Open-Meteo-Modelle wieder einschalten»). Die Abschnitte «Gitter», «Neue Läufe erkennen» und die Open-Meteo-Zeilen der Kostenrechnung gelten nur, wenn das wieder eingeschaltet wird.

«Nachrechnen» vergleicht damit eine hochgeladene Spur mit meteoblue, mit der Prognose, die **vor dem Start** vorlag. Dazu kommt Strasi.

## Teile

| Teil | Datei |
|---|---|
| Format, Gitter, Lesen, Löschen | `lib/wxarch.js` |
| Lauf (holt und schreibt) | `tools/wxarch.js`, GitHub-Lauf `.github/workflows/wetterarchiv.yml` |
| Lesen für Nachrechnen, Status | `functions/api/wxarch.js` |
| Anzeige in «Nachrechnen» (Benutzer-Menü, Gruppe Fahrten) | `nach.js` (`archCmp`, Tabelle «Alle Modelle im Vergleich») |
| Status für den Betreiber | `wxarch-admin.js` (nur nach Admin-Prüfung ausgeliefert), Karte in `admin.html` |
| Tests (mit Attrappen) | `test/t_wxarch.mjs`, Teil in `test/t_page.js` |

## Gitter und Inhalt

- **Schweiz fein:**
  - 45.5–48.25° N, 5.5–11° O
  - 0.25°, 276 Punkte
  - Modelle: ICON-D2, ICON-EU, ECMWF, GFS
- **Europa grob:**
  - 35–70° N, 10° W–35° O
  - 2.5°, 285 Punkte
  - Modelle: ICON-EU, ECMWF, GFS
- **meteoblue:**
  - 45.5–48° N, 5.5–11° O
  - 0.5°, 72 Punkte, jeder Punkt ein Abruf
- **Je Stunde, Punkt und Druckfläche:**
  - Wind (u, v auf 0.5 m/s genau)
  - Höhe der Fläche
  - Wolken
  - 9 Flächen von 1000 bis 500 hPa (meteoblue: 10 Flächen, ohne Wolken)

**Regel:** Je Stunde zählt die jüngste Prognose, die vor dieser Stunde abgerufen wurde. Spätere Läufe überschreiben vergangene Stunden nicht. Das gilt für jeden der letzten 30 Tage und jedes Modell: der Block eines Tages enthält je Stunde die Prognose des jüngsten Modelllaufs, der vor dieser Stunde (mit 1 h Spielraum) vorlag. Der Modelllauf steht je Stunde im Block (`run`). Das ist die «Prognose, die vor dem Start vorlag». Das heutige Format leistet das schon, es musste nur der Abruf umgestellt werden.

## Was Nachrechnen zeigt

- meteoblue: aus dem Archiv, die Prognose, die vor dem Start vorlag.
- ICON-D2, ICON-EU, ECMWF, GFS: Open-Meteo Historical Forecast. Die setzt «die ersten Stunden jedes Modelllaufs» aneinander (Open-Meteo-Doku), ist also der **Laufanfang und nicht die Prognose vor dem Start**. Die Tabelle «Alle Modelle im Vergleich» sagt das seit 16.12.2026 in einem Hinweis unter der Tabelle (vorher stand es nirgends). Strasi mischt diese Werte und ist damit ebenfalls Laufanfang.
- `/api/wxarch` liest `arch` aus dem Index (welche Modelle archiviert sind) und liest nur diese; die anderen melden «nicht im Archiv».

## Neue Läufe erkennen (nur Open-Meteo-Modelle, derzeit aus)

- Bei Einschalten der Open-Meteo-Modelle startet der GitHub-Lauf **stündlich** (Minute 17). Er holt je Modell nur, wenn es einen **neuen Modelllauf** gibt.
- Quelle: `https://api.open-meteo.com/data/<modell>/static/meta.json` (mit OM_KEY: `customer-api…`). Feld `last_run_initialisation_time` (Start des Modelllaufs), dazu `last_run_availability_time` (ab wann die Daten abrufbar sind). Laut Open-Meteo-Seite «Model Updates» zählen diese Abfragen nicht zu den Tages- und Monatsgrenzen. Der Lauf wartet nach der Verfügbarkeit 10 Minuten, wie die Seite rät.
- Namen (aus der Open-Meteo-Doku, **nicht gegen den Dienst geprüft**): ICON-D2 `dwd_icon_d2` (Ersatz `dwd_icon_d2_native`), ICON-EU `dwd_icon_eu` (Ersatz `dwd_icon_eu_native`), ECMWF `ecmwf_ifs025`, GFS `ncep_gfs025`. Der Lauf probiert die Namen der Reihe nach.
- Im Index steht je Modell und Gebiet der zuletzt archivierte Modelllauf (`runs`). Ein bereits archivierter Lauf wird nie nochmals geholt.
- Antworten die Metadaten nicht, holt der Lauf ersatzweise höchstens alle 6 Stunden (Zähler «ohne Metadaten» im Protokoll).
- meteoblue: höchstens `WXA_MB_RUNS` (1) Lauf am Tag, frühestens ab `WXA_MB_HOUR` (5 UTC).

## Grösse und Kosten (nur meteoblue, Stand 16.12.2026)

Gemessen im Test mit Attrappen (Grösse) bzw. gerechnet:

| | je Lauf | je Tag | 30 Tage |
|---|---|---|---|
| Speicher (KV) | – | ≈ 113 KB (ein Tagesblock) | ≈ 3.3 MB |
| KV-Schreibvorgänge | 2 Blöcke (heute, morgen) + 1 Index = 3 | 3 | ≈ 90 (+ ≈ 1 Löschvorgang je Tag) |
| KV-Lesevorgänge (Archiv) | 2 Blöcke + 1 Index | wenige | – |
| meteoblue-Abrufe | 72 | 72 | ≈ 2 200 |
| Open-Meteo | 0 | 0 | 0 |

- **Cloudflare KV** (Seite «KV Limits»): Free erlaubt 1 000 Schreibvorgänge und 100 000 Lesevorgänge je Tag, 1 GB Speicher. Das Archiv braucht 3 Schreibvorgänge und ≈ 3.3 MB: die freie Stufe reicht weit.
- **Open-Meteo:** Das Archiv ruft Open-Meteo nicht mehr auf. `OM_KEY` ist für den Lauf nicht nötig. (Nachrechnen im Browser ruft Open-Meteo weiter auf, wie bisher, über `/api/get`.)
- **meteoblue:**
  - 72 Abrufe am Tag mit Paket `profilewind-1h_profileheight-1h`, 2 Tage.
  - Wie viele Credits ein Abruf kostet, hängt vom meteoblue-Vertrag ab. Der Zähler steht im Archivstatus.
  - Deckel: `WXA_MB_CAP` (Standard 80 je Tag) und `WXA_MB_RUNS` (Standard 1 Lauf je Tag, zählt auch Fehlversuche; ein zweiter Versuch geht nur von Hand am nächsten Tag oder nach Erhöhen des Wertes).
  - `WXA_MB_HOUR` (5): nicht vor 05 UTC.
  - Ohne `MB_KEY` schreibt der Lauf nichts. Nachrechnen zeigt meteoblue dann als «Lücke im Archiv».
- **Tageszeit:** Zeitplan `17 5 * * *` = täglich 05:17 UTC (06:17 Winterzeit, 07:17 Sommerzeit in der Schweiz). **Annahme, nicht belegt:** der Nachtlauf von meteoblue ist dann abrufbar. Das Archiv hält je Stunde die Prognose, die beim Abruf vorlag. Hinweis: GitHub verzögert geplante Läufe oft um Minuten.
- Anlaufzeit: Ältere Tage fehlen. Für sie fällt Nachrechnen für meteoblue auf «Lücke im Archiv» zurück (kein Ersatz möglich).

### Open-Meteo-Modelle wieder einschalten

`WXA_MODELS` im Workflow erweitern (z. B. `mb,icon_d2,icon_eu,ecmwf_ifs025,gfs_seamless`), Zeitplan auf stündlich (`17 * * * *`) und `OM_KEY` als Secret. Dann gilt die frühere Rechnung: ≈ 100 Schreibvorgänge am Tag, ≈ 85 MB, ≈ 35 000 gewichtete Open-Meteo-Abrufe am Tag (≈ 1.05 Mio. im Monat, mehr als der Plan «Standard» mit 1 Mio.), freie Schnittstelle nur nichtkommerziell.

## Open-Meteo-Archive: Befund

Stand der Prüfung 16.12.2026, nach der Open-Meteo-Doku:

- **Historical Forecast API:** «Each run's first few hours are stitched into a continuous hourly timeseries». Das ist je Stunde der Anfang des jeweiligen Laufs, nicht die Prognose von vor dem Start. Für «was wusste der Pilot vor dem Start» ist sie nur Näherung (sie kennt die später eingetroffene Lage). Sie liefert Druckflächen (1000 bis 30 hPa), ICON-D2 und ICON-EU ab 2022-11-24, ECMWF IFS 0.25° ab 2024-02-03, GFS ab 2021-03-23.
- **Previous Runs API** (`previous-runs-api.open-meteo.com`): liefert die Prognose von vor 1 bis 7 Tagen (`_previous_day1…7`). Die Doku nennt aber nur Oberflächenvariablen und Höhenwind auf 80 bis 200 m, **keine Druckflächen** (wind_speed_850hPa usw.). Ob sie dafür gehen, ist nicht belegt. Zudem sind «Previous Model Runs» in der Preistabelle nur mit «Professional» oder höher markiert.
- **Single Runs API:** liefert einen einzelnen Lauf (`run=`), mit Druckflächen, aber erst seit 2. April 2026 und nur ein Lauf je 3 Stunden. Auch nur «Professional».
- **meteoblue:** die Forecast-API gibt nur bis 4 Tage zurück (`history_days`) und sagt, das sei «not a simple archive of model output», sondern werde nachträglich verfeinert. Alte Prognosen gibt es nicht: darum bleibt das eigene meteoblue-Archiv nötig.

Schluss: Belegt ist nicht, dass Open-Meteo die Prognose vor dem Start mit Druckflächen liefert. David hat am 16.12.2026 entschieden, dass meteoblue als Archiv reicht: die Open-Meteo-Modelle laufen in Nachrechnen über die Historical Forecast (Laufanfang, im Programm so gekennzeichnet). Wird später belegt (Test mit einem Abruf von `previous-runs-api` mit `wind_speed_850hPa_previous_day1`), kann das Archiv auf meteoblue schrumpfen.

## Lesen und Ersatz

`/api/wxarch` braucht eine Anmeldung und eine Bremse (30 Abrufe in 15 min). Die Antwort liefert das Gitter um die Spur im Open-Meteo-Format.

Fehlt ein Modell, holt der Browser dieses Modell bei Open-Meteo (Historical Forecast, wie bisher). Gründe dafür: eine Lücke, ein Ort ausserhalb des Gebiets, eine Fahrt älter als 30 Tage oder länger als 96 h. meteoblue hat keinen solchen Ersatz.

## Lernen

Nach dem Vergleich speichert der Server einen **anonymen** Lerneintrag `lrn:<Tag>:<Prüfsumme>`, 2 Jahre lang. Er enthält nur Zahlen je Modell, keine Konten, Orte oder Spuren.

`tools/learn.js` nimmt diese Einträge in die Modellgewichte des Strasi-Modells auf. Der Nutzer bekommt die Vergleichstabelle per E-Mail.

## Betrieb

- **Protokoll:** Das öffentliche Protokoll enthält nur Zähler und Dauer. Fehlertexte, Orte und Adressen kommen nicht hinein.
- **Wiederholen schadet nicht:** Ein Lauf schreibt keine doppelten Blöcke, ein schon archivierter Modelllauf wird nicht nochmals geholt, und meteoblue läuft höchstens `WXA_MB_RUNS`-mal am Tag.
- **Anlaufzeit:** Das Archiv füllt sich erst ab dem ersten Lauf. Ältere Tage fehlen und werden im Browser bei Open-Meteo (Historical Forecast) ersetzt.
- **GitHub:** Geplante Läufe in einem öffentlichen Repository schaltet GitHub nach 60 Tagen ohne Änderung ab; dann in Actions wieder einschalten.
- **Teilausfall:** Fällt ein Modell aus, wird es gezählt und übersprungen. Ein halber Block wird nie geschrieben.
- **Löschen:** Jeder Block läuft nach 32 Tagen von selbst ab. Jeder Lauf löscht zusätzlich Tage, die älter als 30 Tage sind, aus Index und Speicher.
- **Status:** Der Betreiber sieht ihn in `admin.html` unter «Wetterarchiv»: Tage × archivierte Modelle (nur Spalten der archivierten Modelle), belegte Stunden, KB, meteoblue-Abrufe, letzter Lauf. Für alle anderen gibt es diese Karte nicht, und `/api/wxarch?status=1` antwortet wie ein unbekannter Pfad.

## Einschalten (nach «freigeben»)

1. GitHub → Settings → Secrets → Actions: `MB_KEY` (meteoblue) und die `CF_*`-Werte anlegen bzw. prüfen. `OM_KEY` ist nicht nötig.
2. In `.github/workflows/wetterarchiv.yml` die zwei Zeilen `schedule:` und `- cron: '17 5 * * *'` entkommentieren (täglich 05:17 UTC).
3. Einmal von Hand starten: Actions → Wetterarchiv → «Run workflow». Danach den Status im Admin prüfen.
