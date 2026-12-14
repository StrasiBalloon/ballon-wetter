# Umbau: geführter Ablauf, Go/No-Go in den Fahrreitern, Wetter im Reiter «Wetter»

Auftrag David, 14.12.2026: In den Fahrreitern (Region, Alpen, Weit/Nacht/Regionen, Eco, Gasballon) nur noch Go/No-Go und Lufträume.
Alle Wetterdetails stehen im Reiter «Wetter» (früher «Wetterkarte»). Geführte Schritte statt einer langen Seite. Rückmeldung an David.

## Ablauf je Fahrreiter (flow.js)

1. **Eingaben** – der bestehende Assistent (step.js): Ballon → Startplatz → Eckdaten → Zeitraum. Unverändert, Eingaben bleiben beim Hin- und Herspringen.
2. **Ergebnis** – nach «Rechnen» automatisch: Ampel (Go/No-Go) der gewählten Fahrt, Rangliste (`top10`, höchstens 2 Fenster je Tag und Startplatz),
   Karte mit Route und Lufträumen. Antippen wählt aus, Karte und Luftraum folgen. Je Eintrag nur: Ampel mit kurzem Grund, Start, Landegebiet,
   Luftraum, Gas reicht (Gasballon: Ballast reicht). Darunter die gewählte Fahrt: Sicherheit, Datenlücken, Luftraum, Gelände, Landeraum,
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
