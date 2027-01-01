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

## Fahrt in Abschnitten: wann absteigen, Zwischenpunkte, Talwind (Ergänzung vom 1.1.2027 abends)

Wunsch David zum Bild aus Toblach: «gezeigt bekommen, wann man absteigen muss», Zwischenpunkte auf der Karte, «die Talwinde nutzen – ein Absteigen aus grosser Höhe macht da wenig Sinn».

- **Anflug im Tal** (Vorgabe 30 min, wählbar direkt/15/30/45/60 min): die Fahrt fährt oben an, steigt rechtzeitig ab und fährt die letzten Minuten auf der Anflughöhe (Vorgabe 300 m über dem Ziel, unter «Weitere Einstellungen» 150 bis 600 m). Reisehöhen bis zur Anflughöhe fahren die ganze Strecke tief.
- **Ablauf**: zur gewählten Fahrt steht, was wann zu tun ist – Start, «absteigen auf …» mit Uhrzeit, Ort und Abstand zum Ziel, «absteigen zur Landung», Landung. Dasselbe zeigen die Seitenansicht (Gelände, Fahrhöhe, Höhenwechsel) und eine Marke auf der Karte.
- **Zwischenpunkte** (höchstens 3): Karte antippen, «Als Zwischenpunkt setzen». Die Fahrt führt dort durch, der vom Ziel entfernteste Punkt zuerst. Rückwärts vom Ziel sucht die Rechnung je Abschnitt die Höhe, deren Wind vom Zwischenpunkt zum nächsten Punkt trägt (`ZIEL.chain`). Der Höhenwechsel liegt am Zwischenpunkt. Mit Zwischenpunkten bestimmt der letzte Punkt den Anflug; «Anflug im Tal» ist dann gesperrt. Trifft kein Wind den Punkt auf 700 m genau, steht das als Hinweis da.
- **Talwind in der Rechnung**: bis 300 m über Grund gilt der Bodenwind aus ICON-CH (feines Feld 17 × 17 Punkte, ± 16 bis 30 km um das Ziel), bis 600 m gleitend zum Modellwind, darüber nur die Modelle. Am Rand des feinen Felds klingt er über zwei Maschen aus. Abschaltbar unter «Weitere Einstellungen».

Annahme, die im Reiter unter «Womit gerechnet wurde» steht: ICON-CH liefert über Open-Meteo nur den 10-m-Wind. Die Richtung im Tal ist damit fein aufgelöst; die Stärke in 100 bis 300 m über Grund ist oft grösser als am Boden. Der Absteigepunkt liegt deshalb eher zu nah am Ziel und ist mit Reserve zu lesen. Eine Eichung aus nachgerechneten Fahrten in Tälern steht aus.

## Wo starten – Karte und Raten (1.1.2027, 22 Uhr)

Meldung David: «Es ist nicht ganz ersichtlich, wo man starten soll» und «Ich will auch die Steig- bzw. Sinkraten eingeblendet haben in m/s».

- Über der Karte steht die Antwort in einer Zeile: Startzeit, Ort, Koordinaten, Fahrhöhen.
- Auf der Karte ist der gewählte Start ein grosses grünes Dreieck mit dem Schild «Start hh:mm».
- Jede andere Fahrhöhe hat einen farbigen Punkt am Startpunkt, daneben steht die Höhe. Die Farbe ist dieselbe wie in der Tabelle.
- Punkt oder Linie antippen wählt diese Höhe, ein eigener Startplatz lässt sich ebenso antippen.
- Die Linie je Höhe (Start bei kürzerer bis längerer Fahrt) ist nur noch dünn und trägt kein Schild.
- Schilder am rechten Kartenrand stehen links vom Punkt, damit sie nicht abgeschnitten werden.
- Im Ablauf steht an jedem Höhenwechsel die Rate in m/s (↑ steigen, ↓ sinken), in der Seitenansicht an der Flanke.
- Die Rate ist aus der gerechneten Bahn gemessen (`events` in `zielcore.js`, Feld `vs`). Gerechnet wird fest mit 2 m/s Steigen und Sinken.

## Nie durch den Berg, und die Idee der Fahrt (1.1.2027, 22.30 Uhr)

Meldung David mit Bild (Fahrt auf 5'000 ft durch einen 5'600 ft hohen Berg): «Klar sollte sein, dass es nie durch den Berg gehen kann» und «Die Idee der Fahrt sollte immer gut sichtbar sein».

Regel: Die App bietet keine Fahrt an, die durch Gelände führt.

- Eine Fahrt gilt als «durch Gelände», wenn sie auf Fahrhöhe näher als 30 m ans Gelände kommt (`hit` aus `fly`) oder wenn die Bahn irgendwo unter dem Gelände liegt (`ZIEL.thru`).
- `thru` prüft jeden Bahnpunkt und zwei Zwischenpunkte je Schritt, auch im Steigen nach dem Start und im Sinken zur Landung.
- Führt der tiefe Anflug durch Gelände, legt die App ihn höher (tiefste freie Anflughöhe). Hilft das nicht, steigt sie ohne tiefen Anflug direkt ab. Die gewählte Fahrt sagt das («Anflug höher als eingestellt …»).
- Ist die Höhe auch so nicht frei, entfällt sie. Unter der Tabelle steht «Gelände im Weg – nicht fahrbar: …».
- Eigene Startplätze, von denen jede Fahrt durch Gelände führt, erscheinen nicht als Karte, sondern als Hinweis.
- Ist keine Höhe frei, kommt statt eines Ergebnisses die Meldung «Bis … führt jede Fahrt durch Gelände (auf dem Weg bis …)».

Die Idee der Fahrt steht in einer grünen Zeile über der Karte: Start → Fahrhöhe → Höhenwechsel mit Uhrzeit → Landung, darunter der Ort. Die Zeile bleibt beim Scrollen unter den Reitern stehen.

Grenzen: Geprüft wird das Gelände der App (fein 30 bis 90 m, wo geladen, sonst die groben Raster). Hindernisse wie Leitungen und Seilbahnen sind nicht enthalten. 30 m über Grund sind eine Rechengrenze, keine Empfehlung.

## Startpunkt am Berg: nächster Talboden (1.1.2027 abends)

Die Rückwärtsrechnung kennt kein Gelände am Startpunkt; in den Bergen landet er deshalb oft an einem Hang oder auf einem Grat. Dort kann man nicht aufrüsten.

- Für jeden berechneten Startpunkt sucht die App im Umkreis von 6 km den nächsten Talboden (`ZIEL.valley` in `zielcore.js`).
- «Am Berg» heisst: das Gelände ist dort rau (über 80 m Unterschied zu den Nachbarpunkten in 300 m Abstand) oder liegt über dem Mittel der Umgebung in 1,5 km.
- «Talboden» heisst: mindestens 50 m tiefer, flach (höchstens 60 m Unterschied zu den Nachbarn) und mindestens 30 m unter dem Mittel der Umgebung.
- In flachem Gelände (weniger als 300 m Höhenunterschied im Umkreis) bleibt der Startpunkt, wie er ist.
- Vom Talboden rechnet die App die Fahrt neu (gleiche Höhe, neue Startzeit und Dauer). Landet sie weiter als 500 m neben dem Ziel, probiert sie auch die anderen Höhen.
- Die Tabelle kennzeichnet solche Zeilen mit «Tal», die Karte zeigt zusätzlich den ursprünglich berechneten Punkt.
- Findet die App keinen Talboden, von dem die Fahrt das Ziel auf 2 km erreicht, bleibt der Punkt und trägt das Kennzeichen «am Berg» mit einem Hinweis.

Die Suche läuft nur mit dem feinen Gelände (30 bis 90 m). Die eingebauten groben Raster kennen keine Täler. Fehlt das feine Gelände am Startpunkt, lädt die App es nach; gelingt das nicht, bleibt der Startpunkt unverändert.

Grenzen: Ein Talboden ist noch kein Startplatz. Wald, Siedlung, Leitungen, Zufahrt und Bewilligung prüft die App hier nicht.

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

- ICON-CH gibt es über Open-Meteo nur am Boden, nicht in der Höhe. Bodennah rechnet die Fahrt damit (siehe oben); die Stärke in der Talwind-Schicht ist eine Annahme.
- Luftraum, Wolken, Böen und Landefeld prüft der Reiter nicht selbst, sondern der Reiter Region für den gewählten Start.
- Nicht geprüft mit echtem Wetter (Sandbox ohne Netz zu Open-Meteo): Verfügbarkeit von ICON-CH im Tarif, Verhalten in engen Tälern.

## Paket

Der Reiter ist in «Höhenflug» enthalten (`lib/plans.js`: `tabs: null`). `ziel.js` wird nur an Pakete mit diesem Reiter ausgeliefert (`functions/_middleware.js`, `TABJS`).
