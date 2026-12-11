# Wetterkarte – Aufbau, Höhen, Modelle, Grenzen

Code: `wxmap.js`. Tests: `test/t_wx.js` (Höhen, Tooltip, Modelle, meteoblue) und `test/t_page.js` (Einbau in die Seite).

## Höhen GND bis FL200

- Wählbar sind GND (10-m-Wind über Grund) und 1000 ft bis 20 000 ft in Schritten zu 1000 ft. Angezeigt werden ft und m.
- Bis 6000 ft sind es Höhen über Meer. Ab 7000 ft sind es Flugflächen (Druckhöhe in der Standardatmosphäre, Transition Altitude der Schweiz).
- Open-Meteo liefert Wind nur auf Druckflächen: 1000, 975, 950, 925, 900, 850, 800, 700, 600, 500 und 400 hPa. Dazwischen wird gerechnet:
  - **Höhe über Meer:** linear in der Höhe zwischen den beiden Nachbarflächen. Deren wirkliche Höhe kommt aus dem Geopotential, das mitgeladen wird. Fehlt es, gilt die Standardatmosphäre.
    - Die unterste Stütze ist der 10-m-Wind über dem Modellgelände.
    - Flächen unter dem Gelände fallen weg.
    - Liegt die Höhe unter dem Gelände, gibt es keinen Wert. Der Tooltip zeigt dann «unter Gelände».
  - **Flugfläche:** linear im Logarithmus des Drucks zwischen den Nachbarflächen. Das trifft die Druckhöhe der Flugfläche genau.
- Der Wind wird als Vektor (u, v) gemittelt und danach in Stärke und Richtung umgerechnet.

### Fehler

- **Abstand der Flächen:** 25–100 hPa, das sind etwa 200–1000 m. Bei gleichmässigem Profil ist der Fehler meist unter 2–3 kt.
- **Schmale Starkwindbänder, Inversionen, Scherzonen:** Hier liegt die lineare Interpolation daneben.
  - Test in `t_wx.js`: Ein 250 m dickes Band mit 30 km/h in 1200 m gibt einen grössten Fehler von 14 km/h (≈ 8 kt) bei 4000 ft.
  - Solche Bänder sieht kein Modell auf Druckflächen. Abhilfe bringt nur ein Profil mit feinerer Höhe, zum Beispiel meteoblue oder die Region-Ansicht mit Modellhöhen über Grund.
- **Drehender Wind:** Dreht er zwischen zwei Flächen stark, fällt die Stärke dazwischen durch die Vektormittelung etwas zu klein aus.
- **Ohne Geopotential:** Mit der Standardatmosphäre statt dem Geopotential verschiebt sich die Höhe je nach Luftdruck und Temperatur. Das sind bis etwa ±150 m in 1500 m und ±300 m in 5500 m. Open-Meteo liefert das Geopotential für alle Modelle mit Druckflächen. meteoblue liefert die Höhe der Flächen mit.
- **Raster:** Zwischen den Gitterpunkten (7–165 km je nach Ausschnitt) wird bilinear gemittelt. Täler unter der Rasterweite sieht die Karte nicht.

## Modelle

- **Auto:** `best_match` von Open-Meteo, je Ort das beste Modell. Die Liste zeigt nur Modelle, deren Gebiet den ganzen Ausschnitt deckt.

| Modell | Gebiet (S, N, W, O) | Bemerkung |
|---|---|---|
| ICON-D2 | 43,2–58,0° N, 3,9° W–20,3° O | 2 km, 48 h |
| AROME | 37,5–55,4° N, 12° W–16° O | 1,3 km, 42 h |
| ICON-EU | 29,5–70,5° N, 23,5° W–62,5° O | 7 km |
| ARPEGE Europa | 20–72° N, 32° W–42° O | 11 km |
| ECMWF IFS, ICON global, GFS, UKMO, GEM | weltweit | |
| meteoblue | weltweit | nur mit Zugang (Server-Schlüssel), nur Höhenwind |

- **Wechsel des Ausschnitts:** Fällt das gewählte Modell heraus, gilt still Auto.
- **Leere Antwort:** Liefert ein Modell für den Ausschnitt nichts, erscheint ein Hinweis und die Karte wechselt auf Auto. Endet ein Modell früher (ICON-D2, AROME), sagt die Zeitleiste das.
- **Cache und Wechsel:** Der Cache-Schlüssel enthält das Modell. Ein Wechsel lädt neu, Zeit, Höhe und Ebenen bleiben.
- **Anzeige:** Unten links auf der Karte steht «Modell: …, Lauf …». Der Lauf kommt aus den Open-Meteo-Metadaten (`/data/<modell>/static/meta.json`) bzw. aus der meteoblue-Antwort.

### meteoblue

- Es gibt nur Höhenwind (Paket profilewind). Boden, Druck, Wolken und Regen kommen aus Auto.
- Ein grobes Raster von 7 × 7 Punkten über dem Ausschnitt wird bilinear auf das Kartenraster verfeinert.
- Ein Ausschnitt braucht **49 meteoblue-Abrufe**, aber erst, wenn meteoblue gewählt ist und eine Höhe über GND gebraucht wird.
- Danach liegen die Daten 2 h im Browser, auf dem Server 1 h (`functions/api/get.js`). Ein zweites Laden innert 2 h kostet 0 Abrufe.
- Der Schlüssel bleibt auf dem Server. Der Browser schickt `apikey=@server`.
- Ohne Zugang wird meteoblue nicht gelistet.

## Abrufe je Kartenladen (Open-Meteo)

Ein Abruf trägt 4 Rasterzeilen (84 Punkte).

| Was | Europa (21×20) | fein (21×21) |
|---|---|---|
| Grundfeld (Druck, Wolken, Regen, 10-m-Wind und Böen) | 5 | 6 |
| je neuer Höhenbereich (Wind, Richtung, Geopotential der fehlenden Flächen) | 5 | 6 |
| je Zusatzgruppe (Wolkenstockwerke / Sicht-CAPE-Nullgrad / Temperatur) | 5 | 6 |
| Modelllauf (Metadaten, 30 min im Speicher) | 1 | 1 |

- Höhen, deren Flächen schon geladen sind, kosten keinen Abruf.
- Höchstens 3 Höhen gleichzeitig: die Haupthöhe plus 2 zum Vergleich im Tooltip.

## Wind in Bewegung

- Die Teilchen liegen auf einer eigenen Zeichenfläche über der Karte. Sie folgen dem Wind der Haupthöhe, die Farbe richtet sich nach der Stärke.
  - Ist die Farbfläche «Stärke» an, sind die Teilchen weiss.
  - Die Teilchen sind in Länge und Breite gespeichert und folgen deshalb Verschieben und Zoomen. Beim Wechsel der Ansicht werden die Spuren frisch gezeichnet.
- **Computer:** bis 2400 Teilchen, volle Bildrate.
- **Handy (schmal oder Touch):** höchstens 700 Teilchen, halbe Bildrate, ruhiger.
- **Pausen:** Die Bewegung hält an, wenn der Browser-Tab im Hintergrund ist, der Reiter nicht offen ist oder die Ebene aus ist.
- **Weniger Bewegung im System** (`prefers-reduced-motion`): Statt Teilchen erscheinen stehende Windpfeile.

## Gemessen (Testserver, Chrome ohne Grafikkarte, Open-Meteo als Attrappe mit 150 ms Antwortzeit)

| Messung | Ergebnis |
|---|---|
| Feines Feld (6 Abrufe) | 0,6–0,7 s bis zur Karte |
| Rechnen einer Höhe (441 Punkte × 72 h) | ≈ 7 ms |
| Teilchen auf dem Computer, 1170–1280 px breit | 60 Bilder/s bei ≈ 1200 Teilchen |
| Teilchen auf dem Handy, 390 px | 30 Bilder/s (begrenzt) bei 300 Teilchen |
| Weniger Bewegung | 0 Bilder/s, 841 stehende Pfeile |
| Tab im Hintergrund | Bewegung angehalten |

Echte Open-Meteo- und meteoblue-Antworten sowie echte Kartenkacheln konnten in dieser Umgebung nicht abgerufen werden.
