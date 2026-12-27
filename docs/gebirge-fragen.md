# Gebirgsüberquerung – Fragen an den Eigentümer je Gebirge

Stand 13.12.2026. Für Pyrenäen, Tatra, Karpaten und das Skandinavische Gebirge ist **keine Fachregel hinterlegt**. Die App rechnet dort nur mit:

- Gelände (Datensatz `gebirge/<id>.json`)
- Wind
- Luftraum (openAIP je Land)
- den eigenen Einstellungen: Mindest-Überhöhung, Überhöhung je km/h Gipfelwind, flaches Gelände bis … m, Landung vor Sonnenuntergang

Die App zeigt dazu: «Für dieses Gebirge sind noch keine Fachregeln hinterlegt – nur Gelände, Wind und Luftraum». Alpenwerte werden nie übernommen: keine Föhnregel Lugano–Zürich, keine Startorte, keine Zielebene, keine Seen-Sperrkästen.

**Pyrenäen, Stand 27.12.2026:** umgesetzt in `alps.js` (`PYR`, `runPyr`). Gelände wie die Alpen (`tools/pyr-gelaende.js`), Zielebenen Ebro-Becken und Aquitanisches Becken, Klasse A und die Schiessgebiete Bardenas und San Gregorio gesperrt, Druckdifferenz Monzón–Lannemezan als Hinweis. Offen (von David zu prüfen): Umrisse der Zielebenen, flaches Gelände bis 500 m, Föhnschwellen ±4/±8 hPa (von den Alpen übernommen), Luftraum Andorra.

## Für alle vier Gebirge

1. **Hauptkamm:** Er ist aus dem Gelände abgeleitet (höchster Punkt je Achsenschritt, geglättet). Die Abschnitte hat Claude in `tools/gebirge.js` abgegrenzt. Stimmt die Linie? Sonst bitte eine Linie liefern (Punkte Länge/Breite) oder eine Quelle nennen.
2. **Zielseite:** Heute gilt «flaches Gelände auf der anderen Seite des Kamms». Gibt es bevorzugte oder verbotene Landegebiete im Lee?
3. **Startgebiete:** Es sind keine hinterlegt, gerechnet wird nur ab dem eigenen Startplatz. Welche Startplätze sind üblich, mit Quelle oder Pilot vor Ort?
4. **Mindesthöhe über dem Kamm:** Gibt es eine gebirgsspezifische Vorgabe, oder gilt die eigene Einstellung?
5. **Föhn/Lee:** Gibt es eine Regel mit Bezugsstationen (Druckdifferenz wie Lugano–Zürich)? Welche Stationen, welche Schwellen, welche Quelle?
6. **Saison:** In welchen Monaten wird gefahren? Soll die App ausserhalb warnen?
7. **Seen:** Landungen auf Seen werden nicht erkannt. Natural-Earth-Seen sind nur grob vorhanden. Sollen OSM-Wasserflächen in den Datensatz?
8. **Sauerstoff:** Gilt der allgemeine Hinweis (über 10 000 / 13 000 ft) wie bisher, oder gibt es Landesregeln?

## Pyrenäen (ES, FR, AD)

- Andorra hat keinen openAIP-Export. Andorra erscheint als «keine Luftraumdaten» (nur Hinweis, die Ampel wird davon nicht gelb, Entscheid David 27.12.2026). Wer liefert den Luftraum, und gilt ein Nachbarexport?
- Übliche Querungsrichtung N → S oder S → N? Gibt es Grenzregeln für Ballone ES/FR/AD (Flugplan, Zoll)?
- Welche Föhnlage ist massgebend (z. B. Südwind mit Lee auf der französischen Seite)? Welche Stationspaare?

## Tatra (SK, PL)

- Nationalparks TANAP und TPN: Gibt es Überflug-Mindesthöhen oder Landeverbote? Quelle?
- Übliche Start- und Landegebiete (Podhale, Liptov, Spiš)?
- Halny (Föhn Nordseite): Gibt es eine Regel und Bezugsstationen?

## Karpaten (SK, PL, CZ, HU, UA, RO, RS)

- Die Ukraine hat keinen openAIP-Export. Gelten Sperrgebiete, eine Grenzzone oder ein Verbot nahe der Ukraine, nahe Belarus und Moldau? Wie soll die App das zeigen?
- Der Bogen ist gross: Welche Querungen sind gemeint (Westkarpaten, Ostkarpaten, Südkarpaten/Fogarasch)?
- Gibt es Föhn- oder Leewellenlagen mit Bezugsstationen?

## Skandinavisches Gebirge (NO, SE, FI)

- Querung W → O (Norwegen → Schweden) oder umgekehrt? Welcher Abschnitt (Süd- oder Nordskandinavien)?
- Lange Dämmerung und Mitternachtssonne: Gelten Landezeiten nach bürgerlicher Dämmerung statt Sonnenuntergang?
- Grosse Gebiete ohne Strassen: Gibt es eine Vorgabe zur Rückholbarkeit (Strassennähe)?
- Das Modell ICON-EU reicht bis 70,5° N. Nördlich davon nimmt die App das Standardmodell. Passt das?
