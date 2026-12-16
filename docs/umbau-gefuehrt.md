# Umbau: geführter Ablauf, Go/No-Go in den Fahrreitern, Wetter im Reiter «Wetter»

Auftrag David, 14.12.2026: In den Fahrreitern (Region, Alpen, Weit/Nacht/Regionen, Eco, Gasballon) nur noch Go/No-Go und Lufträume.
Alle Wetterdetails stehen im Reiter «Wetter» (früher «Wetterkarte»). Geführte Schritte statt einer langen Seite. Rückmeldung an David.

## Ablauf je Fahrreiter (flow.js)

1. **Eingaben** – der bestehende Assistent (step.js): Ballon → Startplatz → Eckdaten → Zeitraum. Unverändert, Eingaben bleiben beim Hin- und Herspringen.
2. **Ergebnis** – nach «Rechnen» automatisch: Ampel (Go/No-Go) der gewählten Fahrt, Rangliste (`top10`, höchstens 2 Fenster je Tag und Startplatz),
   Karte mit Route und Lufträumen. Antippen wählt aus, Karte und Luftraum folgen. Je Eintrag nur: Ampel (Grund beim Darüberfahren/Antippen), Start (Datum, Zeit), Landegebiet (Ort),
   Luftraum, Gas reicht als Ampel (Gasballon: Ballast reicht). Darunter die gewählte Fahrt: Sicherheit, Datenlücken, Luftraum, Gelände, Landeraum,
   Teilen, Fahrt anpassen, GPX, Cockpit.
3. **Wetter** – «Weiter → Wetter» öffnet den Reiter Wetter mit genau dieser Fahrt.

Oben eine schmale Fortschrittsleiste (erledigte Schritte antippbar), unten «← Zurück» / «Weiter →». Handy: Ampel, Karte, Liste untereinander;
ab 1000 px Liste links, Karte rechts.

## Reiter «Wetter»

- Kopf «Wetter für: Startplatz, Zeit · Ampel» mit «← zurück zur Rangliste». Der Reiter-Knopf trägt die Ampelfarbe der gewählten Fahrt; ohne Fahrt neutral.
- Register: Unterwegs · Höhenwind · Modelle · Grosswetterlage · Karte · Stationen (nur die mit Inhalt).
- Inhalt kommt aus derselben Rechnung (far.js `renderGasDetail` schreibt die Wetterteile in `#wxd-…`, Reiter-eigene Wetterteile wie
  `#a-rest`, `#a-syn`, `#r-meteo` liegen in index.html schon im Reiter Wetter). Kein zusätzlicher Abruf.

## Etappen

1. Schritt-Gerüst (flow.js, step.js), Alpen als Vorlage, Reiter Wetter.
2. Region, Weit/Nacht/Regionen, Eco, Gasballon (Gas-Rechnung unverändert, `t_gasgleich` bitgleich).
3. Rückmeldung an David (KV, Admin-Liste, Drosselung, Datenschutz).
4. Tour, Hilfe, Bilder, Aufräumen.

## Grenzen

- Gas reicht (Heissluft) in der Liste: grob mit Standardatmosphäre; genau mit dem Wetter entlang der Fahrt in der «Zusammenfassung» (Reiter Wetter)
  und als Zeile «Gas (Propan)» beim gewählten Eintrag.

## Zeiten (Auftrag A, 14.12.2026)

- Anzeige in der Ortszeit des Startorts (core.js `B.Z`, `zone/zfmt/zhm/zinput/zoneOf/zoneAt`), Profil «Zeiten anzeigen in: UTC» (`SET.zeit='utc'`, «Z» hinter jeder Zeit, auch Eingaben).
- Zone: Open-Meteo (`timezone=auto`) lernt sie je Ort; vorher grober Rückfall aus Koordinaten (`zoneGuess`). Mehrtägige Gasfahrt: immer die Zone des Startorts.
- Rechnung unverändert in UTC-ms; Gruppierung (Tag, Wochenende) und Wetterdaten-Ortszeiten nie in UTC (`zcalc`, `zwall`). Feste Startzeit: Zone des Startorts, bei UTC als UTC.
- Einmal je Ansicht «Zeiten: Ortszeit <Startort>, MEZ» bzw. «Zeiten: UTC», nur wenn die Zone nicht die Gerätezone ist.

## Geführter Ablauf mit 9 Schritten (Auftrag C, 14.12.2026)

Schritte: 1 Art · 2 Ballon · 3 Startplatz · 4 Eckdaten · 5 Zeitraum · 6 Trajektorie · 7 Wetter · 8 Luftraum · 9 Entscheidung (flow.js, eine Leiste je Reiter und im Reiter Wetter).

- Stufen `section[data-stage]`: `art` (1), `in` (2–5, Assistent step.js, dessen eigene Leiste verborgen), `res` (6), `air` (8), `dec` (9); 7 = Reiter Wetter mit Leiste oben und «← Trajektorie» / «Weiter → Luftraum» unten.
- Reiter oben = Abkürzung für Schritt 1. Art-Karte wählen: Zeitraum wird mitgenommen, Ballon teilen die Heissluft-Arten.
- Region: ohne erledigte Einrichtung beginnt sie bei Schritt 1, sonst springt sie beim ersten Laden zur Trajektorie.
- 6 Trajektorie: Systemempfehlung (Ampel, Go/No-Go, Grund) oben, Luftraum nur als Kurzhinweis. Die Luftraum-Teile des Fahrtdetails (far.js, `class="fl-air"`) erscheinen erst in 8.
- 8 Luftraum: Ampel, Abdeckung (geprüfte Länder / ohne Daten), DABS-Zeilen aus «Sicherheit», Karte, Tabelle aller Lufträume der Fahrt.
- 9 Entscheidung: Systemempfehlung = schlechteste der drei Zeilen; Pilotenwahl in `SET.flDec` (nur aktuelle Planung). Go: vorhandene Knöpfe (GPX, PDF, Cockpit, Teilen) + «Fahrt anpassen»; No-Go: «Andere Fahrt wählen».
- Art filtert: Gas-Ballast und Landereserve im Schritt Eckdaten (step.js `gasb`), Nachtfahrt im Schritt Eckdaten (Weit), Luftraum-Einstellungen Alpen nur im Schritt Eckdaten.

## Ranglisten-Spalten (Auftrag A, 16.12.2026)

- Go/No-Go und Gas/Ballast reicht nur als Ampel (flow.js `cpop`: title, aria-label, Antippen zeigt ein kleines Fenster). Grund vollständig im Fahrtdetail.
- Start = Datum und Zeit; Landegebiet = Ort aus der eingebauten Ortsliste der Karte (far.js `landName`, MapData-Orte, kein Abruf), Koordinaten im Hinweis.
- Gas reicht: grün ≥ Reserve (Heissluft SET.hot.res %, Eco SET.eco.reserve %, Gas SET.gas.reserveKg), gelb zwischen 0 und Reserve, rot < 0.
- Zusatzspalten standardmässig aus: Startplatz, Landung, max. Höhe, Ø Geschw., Richtung, Sauerstoff, Sicht/Nebel Start; Alpen: vor Sonnenuntergang;
  Nacht: Mond, vor Sonnenuntergang; Eco: Gas verbraucht, Gas übrig, Ø Verbrauch, Ende durch; Gas: Ballast am Ende, Nacht, Meer, Länder.
- Spalteneinstellung einmal für alle Reiter (SET.cols.all); alte Einstellungen je Reiter werden einmalig übernommen (zuletzt geänderte gewinnt).

## Region beobachten (Auftrag B, 16.12.2026)

- Schritt 9 Entscheidung in Region: bei Go auch «Fahrt beobachten» (Knopf `data-tripsave="#r-foot"` bei der Trajektorie, Meldung im Schritt).
- Gespeichert (kind `region`): Startplatz (mit Gruppe g), Startzeit, `set.reg` {win, dur, model}, `set.std` (Standardfahrt-Werte), th usw.; Titel «Standardfahrt ab <Startplatz>, <Tag> <Fenster>».
- Neu gerechnet (app.js `regionTrip` → `regSum`, auch headless in tools/watch.js): Ampel des Fensters (B.evalWin), Standardfahrt (B.flight) mit dem gespeicherten Modell, Lufträume in Fahrhöhe.
- Mail bei: fahrbar ↔ nicht fahrbar, Ampel gelb ↔ grün, Landeort > 10 km, neue Luftraumberührung (tools/watchsum.js `diff(…, 'region')`). Nur mit Paket mit «Beobachten» (Aufwind, Höhenflug).
