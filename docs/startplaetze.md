# Startplätze verwalten

Stand 2.1.2027. Auftrag David: «Die ganze Startplatz-Verwaltung soll unter Favoriten laufen, einfach soll es sein».

## Wo

- Die Verwaltung läuft im Reiter «Favoriten», Abschnitt «Startplätze». Es gibt keine zweite Stelle mehr.
- «Mein Profil» zeigt unter «Startplätze» nur noch den Knopf «Zu den Favoriten».
- Ausnahme: der Einrichtungsablauf für neue Konten. Dort legt man den ersten Startplatz mit derselben Verwaltung an.
- Alle Hinweise in der App («Noch kein Startplatz», «bearbeiten» neben der Startplatz-Auswahl) führen in den Reiter «Favoriten».

## Was man dort tut

- Stern an einer Karte: Favorit entfernen.
- «+ Startplatz hinzufügen»: Suche, Koordinaten, GPS oder Karte, dazu der Name. Ein neuer Platz ist als Favorit vorgewählt.
- «Startplätze verwalten (n)»: Liste aller Plätze mit Stern, «ändern» und «×». Bis sechs Plätze ist die Liste offen, darüber zugeklappt.
- «Mehr» im Formular: Höhe, Gruppe, Notiz, Bergstartplatz.
- Unter der Liste: «Startplätze als Link teilen» sowie Import und Export (JSON, GPX, CSV).

## Technik

- Eine Verwaltung für beide Orte: `profil-sites.js`. In der App liest und schreibt sie `BW.SET.sites` und speichert mit `saveSet()` (Abgleich mit dem Konto). Auf der Profilseite schreibt sie den Gerätespeicher `bw2set`.
- Ein Stern ändert nur die Reihenfolge, das Wetter lädt nicht neu. Hinzufügen, Ändern und Löschen laden das Wetter der Startplätze neu.
- Solange das Formular offen ist, zeichnet sich der Reiter nicht im Halbminutentakt neu.
- Der Teilen-Link führt auf `profil.html#plaetze=…`. Dort wird gefragt und übernommen.
- Test: `test/t_favverwaltung.mjs` (Verwaltung im Reiter, Profil, neues Konto, Englisch) und `test/t_sites.mjs`.
