# Reiter «Ziel» – Rückwärtsplanung

Stand 1.1.2027. Wunsch David: «wir geben das Ziel an und er sagt mir, wo ich starten muss, um dorthin zu kommen».

## Was der Reiter tut

Eingabe: Landeort, Ankunftstag und -zeit (Ortszeit am Ziel), Fahrtdauer, höchste Fahrhöhe.

Ergebnis:

- je Fahrhöhe ein Startpunkt. Die Linie auf der Karte zeigt denselben Startpunkt für eine um bis zu 30 Minuten kürzere oder längere Fahrt;
- der Umriss des Startgebiets (Hülle aller Startpunkte);
- die eigenen Startplätze im oder bis 8 km neben dem Startgebiet, mit Startzeit, Höhe (eine oder zwei Höhen nacheinander) und Abstand der Landung zum Ziel;
- je Höhe die Streuung der Modelle (wie weit die Startpunkte der Einzelmodelle vom gemischten Ergebnis entfernt liegen);
- der Bodenwind aus ICON-CH an Start und Ziel, mit Warnung, wenn er von der Rechnung abweicht.

«Diesen Start in Region prüfen» übergibt den Startpunkt an den Reiter Region. Dort stehen Wetter, Luftraum und Ampel.

## Rechnung

Dateien: `zielcore.js` (Rechnung, ohne Seite), `ziel.js` (Oberfläche). Tests: `test/t_zielkern.mjs`, `test/t_ziel.mjs`.

1. Windfeld um das Ziel, dieselben Modelle wie im Reiter Region (ohne meteoblue), 13 × 13 Punkte. Die Kantenlänge wächst mit der Fahrtdauer: ± 50 km bis 45 min, ± 100 km bis 105 min, sonst ± 150 km.
2. Mischung nach dem Strasi-Modell am Ziel: Gewichte aus den Messstationen, Bodenkorrektur bis 600 m über Grund. Ohne Station in der Nähe: gleiche Gewichte, keine Korrektur.
3. Je Höhe: Rückwärtsbahn als erste Schätzung. Dann wird der Startpunkt so lange um den Landefehler verschoben, bis die Vorwärtsfahrt (Steigen, Fahrhöhe, Sinken bis zum Gelände) das Ziel trifft. Steigen und Sinken je 2 m/s.
4. Eigene Startplätze: Suche über alle Höhen und Dauern, zuerst eine Höhe, bei mehr als 300 m Abstand zwei Höhen nacheinander.

Ampel je Höhe: rot = Gelände auf Fahrhöhe, gelb = weniger als 150 m über Grund, sonst grün. Ampel je Startplatz: grün unter 500 m Abstand, gelb unter 2 km, sonst rot.

## Talwind

Die groben Modelle lösen Talwinde nicht auf. Zwei Dinge helfen:

- Strasi am Ziel (Messstationen) korrigiert den Bodenwind der Rechnung.
- ICON-CH (MeteoSchweiz, 1 km bis 33 Stunden, danach 2 km bis 5 Tage; über Open-Meteo als `meteoswiss_icon_seamless`) liefert den 10-m-Wind an Start und Ziel. Weicht er um mehr als 60° (ab 2 m/s) oder um mehr als 3 m/s von der Rechnung ab, steht die Warnung «Talwind möglich» da. Fehlt ICON-CH für Ort, Zeit oder Tarif, fällt nur diese Warnung weg.

## Grenzen

- Die Rechnung fährt nicht durch ein feines Talwindfeld: ICON-CH gibt es über Open-Meteo nur am Boden, nicht in der Höhe. Der Talwind ist deshalb Warnung, nicht Teil der Bahn.
- Luftraum, Wolken, Böen und Landefeld prüft der Reiter nicht selbst, sondern der Reiter Region für den gewählten Start.
- Nicht geprüft mit echtem Wetter (Sandbox ohne Netz zu Open-Meteo): Verfügbarkeit von ICON-CH im Tarif, Verhalten in engen Tälern.

## Paket

Der Reiter ist in «Höhenflug» enthalten (`lib/plans.js`: `tabs: null`). `ziel.js` wird nur an Pakete mit diesem Reiter ausgeliefert (`functions/_middleware.js`, `TABJS`).
