# Wetterarchiv – Betrieb

## Zweck

Das Archiv hält die Prognosen aller Modelle tageweise 30 Tage rückwirkend vor: ICON-D2, ICON-EU, ECMWF, GFS und meteoblue.

«Nachrechnen» vergleicht damit eine hochgeladene Spur mit jedem Modell, mit der Prognose, die **vor dem Start** vorlag. Dazu kommt Strasi.

## Teile

| Teil | Datei |
|---|---|
| Format, Gitter, Lesen, Löschen | `lib/wxarch.js` |
| Lauf (holt und schreibt) | `tools/wxarch.js`, GitHub-Lauf `.github/workflows/wetterarchiv.yml` |
| Lesen für Nachrechnen, Status | `functions/api/wxarch.js` |
| Anzeige im Reiter Nachrechnen | `nach.js` (`archCmp`, Tabelle «Alle Modelle im Vergleich») |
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

## Neue Läufe erkennen

- Der GitHub-Lauf startet **stündlich** (Minute 17). Er holt je Modell nur, wenn es einen **neuen Modelllauf** gibt.
- Quelle: `https://api.open-meteo.com/data/<modell>/static/meta.json` (mit OM_KEY: `customer-api…`). Feld `last_run_initialisation_time` (Start des Modelllaufs), dazu `last_run_availability_time` (ab wann die Daten abrufbar sind). Laut Open-Meteo-Seite «Model Updates» zählen diese Abfragen nicht zu den Tages- und Monatsgrenzen. Der Lauf wartet nach der Verfügbarkeit 10 Minuten, wie die Seite rät.
- Namen (aus der Open-Meteo-Doku, **nicht gegen den Dienst geprüft**): ICON-D2 `dwd_icon_d2` (Ersatz `dwd_icon_d2_native`), ICON-EU `dwd_icon_eu` (Ersatz `dwd_icon_eu_native`), ECMWF `ecmwf_ifs025`, GFS `ncep_gfs025`. Der Lauf probiert die Namen der Reihe nach.
- Im Index steht je Modell und Gebiet der zuletzt archivierte Modelllauf (`runs`). Ein bereits archivierter Lauf wird nie nochmals geholt.
- Antworten die Metadaten nicht, holt der Lauf ersatzweise höchstens alle 6 Stunden (Zähler «ohne Metadaten» im Protokoll).
- meteoblue: höchstens `WXA_MB_RUNS` (1) Lauf am Tag, frühestens ab `WXA_MB_HOUR` (5 UTC).

## Grösse und Kosten

Die Zahlen sind im Test mit Attrappen gemessen oder gerechnet. Annahme für die Häufigkeit: ICON-D2 8 Läufe am Tag (alle 3 h), ICON-EU, ECMWF und GFS je 4 Läufe am Tag (6-stündlich, laut Open-Meteo-Seite «Historical Forecast»: «Every 6 hours» für ICON). Die wirkliche Zahl liefert `update_interval_seconds` in den Metadaten.

| | je neuer Lauf | je Tag | 30 Tage |
|---|---|---|---|
| Speicher (KV) | – | ≈ 2.9 MB | ≈ 85 MB |
| KV-Schreibvorgänge | 2 Blöcke je Modell-Gebiet + 1 Index | ≈ 100 (Test: 122 bei 8 Läufen aller 7 Modell-Gebiete) | ≈ 3 000 |
| Open-Meteo, gewichtet | ICON-D2 Schweiz ≈ 1 100, Europa ≈ 1 140 | ≈ 35 000 | ≈ 1.05 Mio. |
| meteoblue-Abrufe | 72 (1 Lauf je Tag) | 72 | ≈ 2 200 |

- **Cloudflare KV** (Seite «KV Limits»):
  - Free: 100 000 Lesevorgänge und **1 000 Schreibvorgänge** (verschiedene Schlüssel) je Tag, 1 GB Speicher, 25 MiB je Wert.
  - Paid: unbegrenzt.
  - Das Archiv braucht ≈ 100 Schreibvorgänge am Tag und ≈ 85 MB: es passt auch in die freie Stufe. Ein leerer stündlicher Lauf schreibt nichts (der Index wird nur bei Änderung oder alle 6 h geschrieben).
- **Open-Meteo:**
  - Das ist der Engpass. Frei: 600 gewichtete Abrufe je Minute, 5 000 je Stunde, 10 000 je Tag, 300 000 im Monat, **nur nichtkommerziell**. Das Archiv braucht ≈ 35 000 am Tag und ist für Blaser kommerziell: es braucht den Kundenschlüssel (`OM_KEY`).
  - «Standard» erlaubt 1 Mio. im Monat. Das Archiv allein liegt bei ≈ 1.05 Mio., es passt also nicht zusammen mit der App-Nutzung. Entweder «Professional» (5 Mio.) oder weniger Modelle: ohne Europa (ICON-EU, ECMWF, GFS grob) sind es ≈ 22 000 am Tag, ≈ 0.66 Mio. im Monat.
  - Deckel: `WXA_OM_CAP` (9 000 je Lauf), `WXA_OM_DAY` (40 000 je Tag). Was nicht mehr passt, wird übersprungen (Europa vor der Schweiz).
  - Ohne `OM_KEY` bremst der Lauf selbst auf 450 gewichtete Abrufe je Minute (`WXA_OM_PERMIN`) und wartet bei HTTP 429 65 s. Das Protokoll zählt die Statuscodes.
- **meteoblue:**
  - 72 Abrufe am Tag mit Paket `profilewind-1h_profileheight-1h`, 2 Tage.
  - Wie viele Credits ein Abruf kostet, hängt vom meteoblue-Vertrag ab. Der Zähler steht im Archivstatus.
  - Deckel: `WXA_MB_CAP` (Standard 80 je Tag) und `WXA_MB_RUNS` (Standard 1 Lauf je Tag).
  - Ohne `MB_KEY` fehlt meteoblue im Archiv. Nachrechnen zeigt es dann als «Lücke im Archiv».

## Open-Meteo-Archive: warum wir selbst archivieren

Stand der Prüfung 16.12.2026, nach der Open-Meteo-Doku:

- **Historical Forecast API:** «Each run's first few hours are stitched into a continuous hourly timeseries». Das ist je Stunde der Anfang des jeweiligen Laufs, nicht die Prognose von vor dem Start. Für «was wusste der Pilot vor dem Start» ist sie nur Näherung (sie kennt die später eingetroffene Lage). Sie liefert Druckflächen (1000 bis 30 hPa), ICON-D2 und ICON-EU ab 2022-11-24, ECMWF IFS 0.25° ab 2024-02-03, GFS ab 2021-03-23.
- **Previous Runs API** (`previous-runs-api.open-meteo.com`): liefert die Prognose von vor 1 bis 7 Tagen (`_previous_day1…7`). Die Doku nennt aber nur Oberflächenvariablen und Höhenwind auf 80 bis 200 m, **keine Druckflächen** (wind_speed_850hPa usw.). Ob sie dafür gehen, ist nicht belegt. Zudem sind «Previous Model Runs» in der Preistabelle nur mit «Professional» oder höher markiert.
- **Single Runs API:** liefert einen einzelnen Lauf (`run=`), mit Druckflächen, aber erst seit 2. April 2026 und nur ein Lauf je 3 Stunden. Auch nur «Professional».
- **meteoblue:** die Forecast-API gibt nur bis 4 Tage zurück (`history_days`) und sagt, das sei «not a simple archive of model output», sondern werde nachträglich verfeinert. Alte Prognosen gibt es nicht: darum bleibt das eigene meteoblue-Archiv nötig.

Schluss: Belegt ist nicht, dass Open-Meteo die Prognose vor dem Start mit Druckflächen kostenfrei liefert. Darum archivieren wir die Open-Meteo-Modelle weiter selbst. Wird später belegt (Test mit einem Abruf von `previous-runs-api` mit `wind_speed_850hPa_previous_day1`), kann das Archiv auf meteoblue schrumpfen.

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
- **Status:** Der Betreiber sieht ihn in `admin.html` unter «Wetterarchiv»: Tage × Modelle, belegte Stunden, KB, meteoblue-Abrufe, letzter Lauf. Für alle anderen gibt es diese Karte nicht, und `/api/wxarch?status=1` antwortet wie ein unbekannter Pfad.

## Einschalten (nach «freigeben»)

1. GitHub → Settings → Secrets → Actions: `MB_KEY` (meteoblue) anlegen. `OM_KEY` (Pflicht für den Dauerbetrieb, siehe oben) und die `CF_*`-Werte anlegen bzw. prüfen.
2. In `.github/workflows/wetterarchiv.yml` die zwei Zeilen `schedule:` und `- cron: '17 * * * *'` entkommentieren (stündlich, der Lauf holt nur neue Modelläufe).
3. Einmal von Hand starten: Actions → Wetterarchiv → «Run workflow». Danach den Status im Admin prüfen.
