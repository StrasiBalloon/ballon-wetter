# Wetterarchiv – Betrieb

## Zweck

Das Archiv hält die Prognosen aller Modelle 30 Tage lang vor: ICON-D2, ICON-EU, ECMWF, GFS und meteoblue.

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

**Regel:** Je Stunde zählt die jüngste Prognose, die vor dieser Stunde abgerufen wurde. Spätere Läufe überschreiben vergangene Stunden nicht.

## Grösse und Kosten

Die Zahlen sind im Test mit Attrappen gemessen und gerechnet.

| | je Lauf | je Tag (4 Läufe) | 30 Tage |
|---|---|---|---|
| Speicher (KV) | – | ≈ 2.9 MB | ≈ 85 MB |
| KV-Schreibvorgänge | 17 | ≈ 70 | ≈ 2 100 |
| Open-Meteo, gewichtet (Ort × angefangene 10 Variablen) | ≈ 7 800 | ≈ 31 000 | ≈ 940 000 |
| meteoblue-Abrufe | 72 (nur 1 Lauf je Tag) | 72 | ≈ 2 200 |

- **Cloudflare (Workers Paid):** 1 GB KV-Speicher und 1 Mio. Schreibvorgänge im Monat sind inbegriffen. Das Archiv braucht davon unter 10 % bzw. unter 1 %. Die grösste Datei hat ≈ 390 KB, die Obergrenze liegt bei 25 MB.
- **Open-Meteo:**
  - Das ist der eigentliche Engpass. Der freie Zugang erlaubt 10 000 Abrufe im Tag und nur nichtkommerzielle Nutzung, reicht also nicht.
  - Mit dem Kundenschlüssel (`OM_KEY`, Plan «Standard», 1 Mio. im Monat) passt das Archiv knapp, aber nicht zusammen mit der App-Nutzung.
  - Empfehlung: entweder nur 2 Läufe am Tag (≈ 470 000 im Monat) oder der grössere Plan.
  - Der Deckel `WXA_OM_CAP` (Standard 9000 je Lauf) verhindert Ausreisser. Was nicht mehr passt, wird übersprungen (Europa vor der Schweiz).
- **meteoblue:**
  - 72 Abrufe am Tag mit Paket `profilewind-1h_profileheight-1h`, 2 Tage.
  - Wie viele Credits ein Abruf kostet, hängt vom meteoblue-Vertrag ab. Der Zähler steht im Archivstatus.
  - Deckel: `WXA_MB_CAP` (Standard 80 je Tag) und `WXA_MB_RUNS` (Standard 1 Lauf je Tag).
  - Ohne `MB_KEY` fehlt meteoblue im Archiv. Nachrechnen zeigt es dann als «Lücke im Archiv».

## Lesen und Ersatz

`/api/wxarch` braucht eine Anmeldung und eine Bremse (30 Abrufe in 15 min). Die Antwort liefert das Gitter um die Spur im Open-Meteo-Format.

Fehlt ein Modell, holt der Browser dieses Modell bei Open-Meteo (Historical Forecast, wie bisher). Gründe dafür: eine Lücke, ein Ort ausserhalb des Gebiets, eine Fahrt älter als 30 Tage oder länger als 96 h. meteoblue hat keinen solchen Ersatz.

## Lernen

Nach dem Vergleich speichert der Server einen **anonymen** Lerneintrag `lrn:<Tag>:<Prüfsumme>`, 2 Jahre lang. Er enthält nur Zahlen je Modell, keine Konten, Orte oder Spuren.

`tools/learn.js` nimmt diese Einträge in die Modellgewichte des Strasi-Modells auf. Der Nutzer bekommt die Vergleichstabelle per E-Mail.

## Betrieb

- **Protokoll:** Das öffentliche Protokoll enthält nur Zähler und Dauer. Fehlertexte, Orte und Adressen kommen nicht hinein.
- **Wiederholen schadet nicht:** Ein Lauf schreibt keine doppelten Blöcke, und meteoblue läuft höchstens `WXA_MB_RUNS`-mal am Tag.
- **Teilausfall:** Fällt ein Modell aus, wird es gezählt und übersprungen. Ein halber Block wird nie geschrieben.
- **Löschen:** Jeder Block läuft nach 32 Tagen von selbst ab. Jeder Lauf löscht zusätzlich Tage, die älter als 30 Tage sind, aus Index und Speicher.
- **Status:** Der Betreiber sieht ihn in `admin.html` unter «Wetterarchiv»: Tage × Modelle, belegte Stunden, KB, meteoblue-Abrufe, letzter Lauf. Für alle anderen gibt es diese Karte nicht, und `/api/wxarch?status=1` antwortet wie ein unbekannter Pfad.

## Einschalten (nach «freigeben»)

1. GitHub → Settings → Secrets → Actions: `MB_KEY` (meteoblue) anlegen. `OM_KEY` und die `CF_*`-Werte gibt es schon.
2. In `.github/workflows/wetterarchiv.yml` die zwei `schedule`-Zeilen entkommentieren. Für 2 Läufe am Tag die Zeitangabe auf `'17 1,13 * * *'` setzen.
3. Einmal von Hand starten: Actions → Wetterarchiv → «Run workflow». Danach den Status im Admin prüfen.
