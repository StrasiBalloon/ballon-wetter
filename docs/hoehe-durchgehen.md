# «Höhe durchgehen» bis FL250

Stand 2.1.2027. Auftrag David: «Höhe durchgehen soll immer, egal was abgefragt wurde, bis FL250 gehen. Aber es muss natürlich auch der Wind entsprechend abgerufen werden.»

## Was sich ändert

- Der Regler unter der Karte reicht in allen vier Fahrreitern immer bis FL250 (25 000 ft bzw. 7600 m): Bergüberquerung, Weitfahrt, Eco Flight und Gasballon. Es ist überall derselbe Regler (`kartenwind.js`).
- Die Höchsthöhe der gerechneten Fahrt spielt für den Regler keine Rolle mehr.
- Die Rechnung des Reiters (Rangliste, gewählte Fahrt) bleibt unverändert.

## Wind über dem Feld des Reiters

- Das Windfeld eines Reiters endet bei seiner obersten Druckfläche: Bergüberquerung, Weitfahrt und Eco Flight bei 400 hPa (rund 7200 m), Gasballon bei 500 hPa (rund 5500 m).
- Geht der Regler darüber, lädt die Karte einmal ein oberes Windfeld nach: 500, 400 und 300 hPa auf demselben Raster, nur Wind und Höhe der Druckfläche (9 Grössen, ohne Wolken und Temperatur).
- Bis es da ist, steht «Lade Höhenwind bis FL250 …». Es wird keine Bahn mit festgehaltenem Wind gezeigt.
- Das obere Feld wird je Windfeld einmal geladen. Reicht seine Zeit für eine spätere Fahrt nicht, lädt die Karte es länger nach.
- Scheitert der Abruf, steht «Höhenwind über … liess sich nicht laden». Ein neuer Versuch folgt frühestens nach 30 Sekunden.
- Wer den Regler nie über das Feld des Reiters schiebt, löst keinen zusätzlichen Abruf aus.

## Technik

- `kartenwind.js`: `hRange` (Regler bis FL250), `hiField` (oberes Feld, je Feld in einer `WeakMap`), `hShow` und `hLine` (Bahn mit dem oberen Feld, sobald die Höhe über der obersten Druckfläche am Start liegt).
- `core.js`: Die Feldtabelle reicht neu bis 7700 m (`NZ` 78 statt 71). Die Stufen bis 7000 m sind dieselben wie vorher; `B.ZTOP` nennt die oberste Tabellenhöhe.
- Der Übergang ist stetig: Beide Felder haben an der obersten Druckfläche des Reiter-Felds denselben Stützpunkt.

## Grenzen

- Die Warnungen «Wolken» und «Scherung» am Regler stützen sich auf das Feld des Reiters. Über dessen oberster Druckfläche sind sie nicht belastbar.
- Das obere Feld kommt vom Standardmodell von Open-Meteo, nicht aus einem Modellvergleich.
- Test: `test/t_hoehenoben.mjs` (Weitfahrt im Einzelnen), `test/t_kartenwind.mjs` (bis FL250 in Bergüberquerung, Weitfahrt, Eco Flight und Gasballon; Nachfrage David 2.1.2027: «Auch Berge»).
