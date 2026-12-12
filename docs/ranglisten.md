# Ranglisten (Top 10) – höchstens 2 Fenster je Tag und Startplatz

Wunsch von David (13.12.2026): In den Ranglisten der besten Möglichkeiten sollen nicht viele Startzeiten desselben Tages stehen. Wenn mehrere Tage abgefragt werden, wird die Liste lieber länger.

## Regeln (Auslegung, David kann sie ändern)

- Die **Sortierung bleibt** wie bisher (z. B. Alpen: bestes Wetter, dann weiteste Strecke; Eco: km pro kg Gas).
- Danach bleiben je **Kalendertag** (in der Zeitzone des Startplatzes, `site.tz`, sonst Europe/Zurich) und **Startplatz** (nach Lage) nur die **besten 2** sichtbar.
- Die übrigen Fenster dieses Tages und Platzes sind nicht weg: Unter dem zweiten steht eine schlanke Zeile «+ n weitere Fenster an diesem Tag», die sie aufklappt.
- **Listenlänge:** 10 bei einem Tag, je weiterem abgefragten Tag +5, höchstens 30. Die Zahl der Tage kommt aus allen gerechneten Fahrten (auch ungültigen). Gibt es weniger gültige Einträge, ist die Liste kürzer. Es wird nie mit roten oder ungültigen Fahrten aufgefüllt.
- Die **automatische Vorauswahl** (Kopfkarte, Karte) bleibt das beste Ergebnis insgesamt.
- Reine Darstellung: keine Rechnung, keine Bewertung und keine Grenzwerte werden verändert.

## Wo

Gemeinsame Funktion `top10()` in `far.js`, Auswahl in `B.pickTop()` (`core.js`):

- Alpenüberquerung (`alps.js`, Liste aus `ranked()`)
- Weitfahrt (ein Startplatz, mehrere Startzeiten und Tage)
- Nachtfahrt und Fahrten innerhalb einer Region (mehrere Startplätze × Startzeiten)
- Eco Flight
- **Gasballon: unverändert** (`perDay:false`, wie bisher die besten 10).
- Reiter Region, «Bestes Fenster»: dort gibt es je Startplatz und Tag ohnehin nur das Morgen- und das Abendfenster (höchstens 2). Keine Änderung.

Tests: `test/t_top.js`.
