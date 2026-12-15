# Balloon Manager weltweit (Version 3.0) – Plan

Stand: 12.12.2026. Das ist ein Plan, noch kein Umbau. Version 3.0 geht erst live, wenn alle Etappen fertig sind. Die Arbeit läuft nur auf `dev`.

## Heutiger Stand (Bestandsaufnahme)

- **Startplätze fest im Code:**
  - `app.js`: `HASLE`, `SITES0` (Tal/Berg, Waldhaus über `SET.wald`), ein «eigener Startplatz» (`SET.cust`)
  - `far.js`: `GSITES` (Gladbeck, Burgkirchen, Augsburg), Programme `FPROG`/`FMODES` (Schweiz, Frankreich …)
  - `alps.js`: Startorte der Alpenüberquerung
  - `site.js` sucht Orte bereits weltweit (Open-Meteo-Ortssuche, Koordinatenformate), Favoriten liegen nur im Browser.
- **Einstellungen:** Alle Einstellungen (`SET`) liegen nur im Browser (`localStorage bw2set`). Es gibt keinen Abgleich zwischen Geräten. Gespeicherte Fahrten liegen auf dem Server (`trip:`).
- **Ballone:** `FLEET0` in `app.js` ist die Blaser-Tabelle; eigene Ballone gehen über `SET.hot.custom`.
- **Daten nur CH/EU:**

| Datei | Grösse |
|---|---|
| `airspace.json` | 389 KB |
| `airspace_eu.json` | 1.2 MB |
| `dem.json` / `dem_eu.json` | 144 / 120 KB |
| `basemap.json` | 107 KB |
| `basemap_eu.json` | 2 MB |
| `osm_ch.json` | 1.3 MB |
| `land.json`, `nofly.json`, `grenzen.json` | – |

- **Wettermodelle:** Eine Abdeckungslogik gibt es nur in `wxmap.js` (`covers`, `modelsFor`). Die anderen Reiter nehmen ICON-D2/ICON-EU fest an.
- **Einheiten:** Die Anzeige ist an vielen Stellen fest m, km/h, °C, kg. Fuss erscheint nur vereinzelt als Zusatz (Cockpit, Profil).

## Etappen (je mit eigenen Commits und grünen Tests)

**E0 – Grundlagen: Konto-Einstellungen auf dem Server, Einheiten**
- `/api/prefs`: ein KV-Eintrag je Nutzer (`prefs:<email>`), höchstens 64 KB, Versionsnummer gegen Überschreiben, keine Voll-Scans. Der Browser bleibt Zwischenspeicher, sodass die App ohne Netz weiterläuft.
- **Einheiten an einer Stelle** (`units.js`): je Grösse frei wählbar, Vorschlag nach Land. Intern bleibt alles SI.
  - Höhe m/ft, Wind km/h/kt/m/s/mph, Temperatur °C/°F, Gewicht kg/lb, Distanz km/NM/mi, Druck hPa/inHg, Volumen m³/ft³
  - Anzeige und Eingabe laufen über diese Stelle (`U.fmt`, `U.parse`). Danach Reiter für Reiter umstellen.
  - Tests mit Hin- und Rückrechnung, Rundung, z. B. 105'000 cu ft = 2973 m³.
- **Migration:** Davids `bw2set` wird beim ersten Login nach 3.0 auf den Server übernommen, nichts geht verloren. Test mit einem Abzug von Davids Einstellungen (ohne Schlüssel).

**E1 – Startplatzverwaltung je Nutzer**
- Beliebig viele Plätze: Name, Koordinaten (Karte/Suche/GPS), Höhe automatisch, Gruppe/Favorit, Notiz. Gespeichert in `prefs` mit Obergrenze (z. B. 300 Plätze). Import und Export als JSON/GPX/CSV.
- **Vorlage «Blaser Ballooning Team»:** die heutigen Plätze (Hasle/Waldhaus/Grünenmatt/Affoltern/Weyer, Berg-Plätze, Gas-Plätze). Team-Konten bekommen sie vorbelegt, Davids Konto übernimmt sie bei der Migration.
- Alle Reiter nehmen die Plätze des Nutzers: Region, Weit/Nacht, Gas, Eco, Gebirge.
  - `FPROG`/`FMODES` werden Vorlagen für Zielgebiet und Richtung.

**E2 – Ballone und Tragkraft je Nutzer**
- **Mehrere Ballone:** Hülle (Volumen, Leergewicht), Korb, Brenner, Flaschen (Typ, Anzahl, Füllung), Heissluft oder Gas, ein Standardballon.
- **Vorlagen:** Blaser-Tabelle; Flaschentypen (Worthington, V70 …) als eigene Liste.
- Der Tragkraft-Reiter und alle Rechnungen nehmen den gewählten Ballon.

**E3 – Einrichtung beim ersten Login**
- **Ablauf:** Sprache/Land → Einheiten → erster Startplatz (Karte) → Ballon → Grenzwerte/Ampel → fertig.
- **Bedienung:** Der Fortschritt wird in `prefs` gespeichert. Die Einrichtung ist überspringbar und unter Einstellungen wiederholbar, mobil zuerst.
- **Bestehende Konten:** bekommen nur einen Hinweis, keinen Zwang.
- **Tutorial:** `tour.js`, `hilfe.html` und die Bilder werden angepasst.

**E4 – Weltweite Daten, nachgeladen nach Region**
- **Modelle:** Die Abdeckungslogik aus `wxmap.js` wird als gemeinsame Tabelle (`models.js`) in allen Reitern genutzt.
  - Weltweit: ECMWF IFS/AIFS, GFS, ICON global, GEM global, ARPEGE world, UKMO global, JMA GSM, CMA GRAPES.
  - Regional: was die Open-Meteo-Doku heute führt (gelesen am 12.12.2026):
    - ICON-EU, ICON-D2, MeteoSwiss ICON CH1/CH2, AROME France (HD), UKMO UK 2 km
    - KNMI/DMI HARMONIE, MET Norway Nordic, ARPAE ICON 2I, GeoSphere C-LAEF, CHMI Aladin
    - GEM Regional/HRDPS, HRRR/RRFS/NBM (USA), JMA MSM
  - Abgeschaltet und damit nicht anzubieten:
    - NAM (seit 1.11.2026), BOM ACCESS (seit 26.6.2025), KMA (seit 31.3.2026), AROME Austria (seit 4.11.2026)
  - Welche Modelle Druckflächen-Wind liefern, gibt die Doku nicht je Modell an. Prüfen beim ersten echten Abruf; fehlt er, wird das Modell für Trajektorien ausgeblendet.
- **Gelände:** Open-Meteo Elevation (90 m, Copernicus), gekachelt und über den Server zwischengespeichert (KV/Edge). Die bisherigen `dem*.json` bleiben als schnelle Grundlage in CH/EU.
- **Luftraum:**
  - openAIP-Export je Land, auf dem Server gekachelt und zwischengespeichert.
  - Fehlt ein Land, erscheint die klare Meldung «Kein Luftraum für dieses Land vorhanden».
  - DABS, Schweizer Sperrflächen, Jagdbann und Landeverbote erscheinen nur in der Schweiz.
- **Grundkarte:** Kachelkarte weltweit; die Vektor-Grundkarte (`basemap*`, `osm_ch`) bleibt nur für CH/EU.
- **Messwerte:** METAR weltweit über aviationweather.gov. SYNOP und Stationen nur, soweit die Quelle reicht, sonst ausblenden.
  Umgesetzt 15.12.2026 (`stationen.js`): Register «Stationen» für jeden Startort – Schweiz: ballonfrieden.ch (Hauptquelle) und MeteoSchweiz SwissMetNet (Ergänzung/Rückfall), überall METAR; 60 km, sonst bis 150 km. Nicht genommen: AWEKAS, global-weather.net, Google Weather API, dwd.api.bund.dev, WMO WIS2 (Gründe in `docs/lizenzen.md`). OpenWindMap: nicht eingebunden – Community License schliesst die Kombination mit nicht-offenen Quellen (z. B. Ballonteam Frieden) aus. MeteoGate und Windy Stations: gewünscht, offen (siehe `docs/lizenzen.md`).
- **Zeit und Ort:**
  - Zeitzone und Sonnenauf-/untergang am Startplatz; Datumsformat nach Sprache.
  - Tests für Südhalbkugel und Datumsgrenze (±180°) in Rechnung und Karte.
- **Strasi-Modell regional:** Korrekturen nur im Gebiet, in dem sie gelernt wurden (Raster, z. B. 2°). Anderswo startet es neutral und zeigt «noch zu wenig Daten in dieser Region». Lernen je Region und optional je Nutzer.
- **Texte:** keine Schweiz-Annahmen (Reglement, Frequenzen). de/en/fr vollständig; weitere Sprachen nur vorbereiten.

**E5 – Gebirgsüberquerung (Präzisierung von David)**
- **Reiter:** Der Reiter bleibt wie das heutige Alpen-Tool und wird in «Gebirgsüberquerung» umbenannt. Oben steht eine Gebirgsauswahl, Standard «Alpen» (West und Ost, wie heute).
  - Am Alpen-Verhalten ändert sich nichts. Die bestehenden Alpen-Tests (`t_page`, `t_alt` …) bestehen unverändert.
- **Gebirge:**
  - Runde 1: Pyrenäen, Tatra, Karpaten, Skandinavisches Gebirge.
  - Runde 2 (nur vorsehen): Anden, Rocky Mountains, Neuseeländische Alpen.
- **Ein Gebirge = ein Datensatz:** `gebirge/<id>.json` plus nachgeladene Pakete, kein eigener Code je Gebirge. Inhalt:
  - Name de/en/fr, Ausdehnung, Hauptkamm-Linie, Pässe und Gipfel mit Höhen
  - typische Querungsrichtungen, Startgebiete (nur als Vorschlag), Landegebiete im Lee
  - Gebiete ohne Landemöglichkeit, Mindesthöhe über Kamm, Sauerstoffhinweis
  - Föhn-/Lee-Regeln mit Bezugspunkten (Stationspaare) oder «nicht verfügbar»
  - Monate, abdeckende Modelle, Länder für Luftraum und Grenzübertritt
- **Laden:** Erst bei Auswahl werden Gelände, Luftraum, Karte, Kamm/Pässe/Gipfel und Zonen geladen, mit Ladeanzeige und Zwischenspeicher (Service Worker). Die Auswahl wird je Nutzer gemerkt.
- **Fehlende Regeln:** Solange Regeln fehlen, erscheint «Regeln für dieses Gebirge noch nicht hinterlegt». Es werden nie Alpenwerte übernommen.
- **Geometrie:** aus freien, prüfbaren Quellen (OpenStreetMap: `natural=peak`, `mountain_pass`, `ridge`; ODbL, Namensnennung) oder Copernicus-DEM. Die Lizenz wird je Datensatz notiert.
- **Tests:**
  - Eine Auswahl lädt nur das gewählte Gebirge (Netzaufrufe zählen).
  - Standard bleibt Alpen.
  - Die Alpen-Ergebnisse bleiben unverändert.
  - Fehlende Daten werden sauber gemeldet.

**E6 – Wetterarchiv weltweit** (nur Vorschlag, siehe Fragen)

**E7 – Einstiegsseite und Abdeckungstabelle:** Die Seite behauptet nur, was nach dem Umbau wirklich geht. Eine Tabelle zeigt ehrlich, wo Luftraum oder hochauflösende Modelle fehlen.

**E8 – Recht und Datenquellen:** eine Liste für David (keine Rechtsberatung) mit Lizenzen je Quelle:
- openAIP (CC BY-NC – kommerziell prüfen!), OpenStreetMap (ODbL), Copernicus DEM, Open-Meteo (kommerziell nur mit Abo)
- Stand der Lizenzen, Quellenhinweise und Server-Variablen (Angaben des Eigentümers vom 12.12.2026): siehe `docs/lizenzen.md`
- meteoblue (Vertrag), aviationweather.gov
- Datenschutz in mehreren Rechtsräumen

**Tests je Etappe:** Einheiten, Startplätze je Nutzer, Einrichtung, Abdeckungslogik, Südhalbkugel/Datumsgrenze, Migration von Davids Bestandsdaten. Alles ohne echtes Netz (die Sandbox sperrt Open-Meteo und openAIP), deshalb sind alle Datenquellen gemockt. Das steht in jedem Bericht.

## Offene Fragen an David (vor dem Umbau)

1. **Kosten/Anbieter:**
   - **Open-Meteo:** Weltweite Nutzer bedeuten mehr Abrufe, und kommerzielle Nutzung braucht ein Abo. Welcher Plan?
   - **Gelände:** Open-Meteo Elevation (zählt aufs Kontingent) oder Höhenkacheln selbst hosten (R2, einmalig ca. 10–30 GB für 90 m weltweit)?
2. **openAIP:** Die Daten stehen unter CC BY-NC (nicht kommerziell). Für ein bezahltes Produkt braucht es die Erlaubnis von openAIP oder eine andere Quelle. Soll ich nur die Anfrage vorbereiten?
3. **Wetterarchiv weltweit:** Vorschlag: nur Kacheln mit aktiven Nutzern (Startplätze der letzten 30 Tage) oder hochgeladenen Tracks archivieren, mit festen Obergrenzen (z. B. 50 Kacheln à 2°, meteoblue nur CH). Welche Obergrenze und welches Monatsbudget?
4. **Gebirge Runde 1:** Fachliches für Pyrenäen, Tatra, Karpaten und Skandinavisches Gebirge kann ich nicht belegen und erfinde es nicht:
   - Föhnregeln und Stationspaare
   - übliche Querungsrichtungen und Saison
   - Mindesthöhen
   - Landegebiete im Lee
   - Sperrgebiete und Grenzregeln (z. B. Ukraine/Belarus nahe den Karpaten)

   Wer liefert diese Werte (David, Piloten vor Ort)? Bis dahin zeigt das Tool «Regeln noch nicht hinterlegt».
5. **Tragkraft-Vorlagen:** Nur die Blaser-Tabelle, oder auch allgemeine Herstellerangaben (Ultramagic, Cameron, Lindstrand, Kubicek)? Diese wären zu belegen.
6. **Einheiten-Vorschlag je Land:** z. B. USA ft/kt/°F/lb/mi/inHg, UK ft/kt/°C/kg/mi. Passt das, oder soll Luftfahrt-typisch überall ft und kt gelten?
7. **Davids Konto:** Gibt es neben dem Browser-Speicher weitere Geräte mit wichtigen Einstellungen? Die Migration übernimmt das zuerst angemeldete Gerät. Danach führt der Server.
8. **Sprachen:** Welche Sprachen sollen nach de/en/fr vorbereitet werden (it, es, cs, pl …)?

## Umsetzung E4 (laufend)

### Gelände ausserhalb der eingebauten Daten

- **Regel:** Ohne Geländedaten wird nie gerechnet. Fehlt Gelände an einem Punkt, gilt der Abschnitt als nicht fahrbar. Die Meldung lautet «Geländedaten fehlen bei …» (Alpen/Gebirge, Weit-/Nachtfahrt, Eco, Startphase). Die Standardfahrt in der Region zeigt einen roten Hinweis. Die früheren Annahmen (600 m im Eco, 1300 m in der Weitfahrt) sind entfernt. Test: `test/t_nodem.js`.
- **Hülle am Startplatz** (`far.js ensureDemLocal`): Liegt der Platz nicht in einem eingebauten feinen Raster (Schweiz/Alpen), lädt die App über `/api/get` ein Raster aus Open-Meteo Elevation (Copernicus DEM 90 m). Es hat Punkte alle 0,02° (~2,2 km) über ±0,5° Breite (~55 km): 51 × 51 Punkte in 27 Abrufen, einmalig, 30 Tage im Browser gespeichert. Das Raster gilt als «fein». `terrMax` bildet die Hülle darum wie beim ICON-D2-Raster: Maximum über ±2 Zellen (±4,4 km) plus die halbe Reliefspanne dort. Startphase (`B.startPhase`) und Zwischenpunkte (`B.segEnv`) laufen unverändert darüber.
- **Weiter weg** (Weitfahrt): bleibt das grobe Raster `ensureDemAround` (Punkte alle 0,25°, ~28 km, Hülle = höchster der vier Eckpunkte).
- **Genauigkeit:**
  - Punktwerte treffen keine Gipfel, die zwischen zwei Punkten liegen. Die ±2-Zellen-Hülle mit Aufschlag deckt das in der Regel ab, ist aber nicht beweisbar vollständig.
  - Das eingebaute Schweizer Raster ist Modellgelände (geglättet). Die Punktwerte aus 90 m liegen näher an der Wirklichkeit, aber dünner.
  - Das grobe 0,25°-Raster ist für Gebirge nicht geeignet. Für die Gebirgsüberquerung braucht es den Datensatz je Gebirge (E5).
- **Echt geprüft:** nur im Echtlauf auf GitHub (Schritt «Welt», Denver). Hier ohne Netz nachgestellt.

### Modelle

- Abdeckung als gemeinsame Tabelle `B.MODCOV` in `core.js`. Die Wetterkarte und die Region nehmen sie. Die Region nimmt ICON-D2/-EU nur, wenn sie das Windfeld (±50 km) ganz abdecken. Sonst kommt ICON global dazu (Lauf über die Statusdatei `dwd_icon`). ECMWF und GFS gelten weltweit.
- Weit-/Nachtfahrt nehmen schon `icon_seamless` (Open-Meteo wählt das ICON je Ort).
- **Offen:** Weitere Regionalmodelle (HRRR, HRDPS, JMA MSM, UKMO 2 km, HARMONIE …) sind noch nicht aufgenommen, weil ihr Gebiet hier nicht geprüft werden konnte. Ein falsches Gebiet hiesse Modelldaten mit Lücken am Rand.

### Luftraum je Land

- `tools/luftraum-welt.js` (Workflow «Welt-Daten», von Hand) erzeugt:
  - `luftraum/<cc>.json` je Land aus openAIP, `luftraum/index.json`
  - `luftraum/laender.json`: Ländergrenzen aus Natural Earth 1:50 Mio., gemeinfrei, vereinfacht auf 0,01°
- Die Quelle ist an einer Stelle austauschbar (`SRC`).
- **Fahrtdetail** (Weit, Alpen, Eco – nicht Gasballon): Für jedes berührte Land ohne Daten erscheint rot «Keine Luftraumdaten für … – Luftraum selbst prüfen». Geprüft werden die Punkte der Fahrt und je 0,1° daneben. Ist ein Land nicht bestimmbar, erscheint «Land entlang der Fahrt nicht sicher bestimmbar – Luftraum selbst prüfen».
- **Start des Workflows:** Er läuft bei jeder Änderung von `.github/welt-daten.txt` auf dev. Die Datei enthält die Länderliste: Luftraum für die Kernländer, Grenzen zusätzlich für die Nachbarn. Von Hand startbar ist er erst, wenn die Datei auf main liegt.
- **Bis die Daten da sind:** Im Rechengebiet der Alpenüberquerung (44,35–47,8° N, 5,9–13,4° O: CH, FR, IT, AT, DE, LI) gilt Luftraum als vorhanden, wie vor E4 (`airspace.json`/`airspace_eu.json`). Ausserhalb kennt die App nur die Grenzen CH/DE/FR. Weitfahrten in die übrigen Länder zeigen dann «Land nicht sicher bestimmbar».
- **Erster Lauf (13.12.2026, echt):** 15 Länder mit Luftraum, Grösse je Datei: CH 41 KB, DE 98, FR 355, IT 311, AT 59, SI 17, ES 128, PL 131, SK 19, CZ 44, HU 20, RO 157, NO 66, SE 72, FI 156 KB. Dazu `laender.json` 247 KB (41 Länder) und `index.json`.
  - Ohne openAIP-Export: LI, AD, UA.
  - Liechtenstein gilt als abgedeckt, weil der Schweizer Export die Zonen über Liechtenstein enthält (CTA Zürich Alps, LSR3).
  - Andorra und die Ukraine bekommen den Hinweis.
  - Der Browser lädt nur Länder im Umkreis von 4° um den Start.
- Weitfahrt (Programme ausser CH) und Eco laden für Länder mit Daten im Umkreis von 4° um den Start die Zonen dazu (`airIdxPlus`). Der Gasballon bleibt bei `airspace_eu.json`.
- Test: `test/t_airgap.js`. Echtlauf: Schritt «Welt» meldet gelb, solange die Dateien fehlen.

### Zeit, Sonne, Einheiten, Schweizer Besonderheiten

- **Uhrzeiten (Variante C):** In der Region erscheinen Plätze ausserhalb der Zürcher Zeitzone als «Ortszeit (Zürcher Zeit)», z. B. «07:00 (15:00)». Grundlage ist die Zeitzone aus Open-Meteo (`S.tz`). Gleiche Uhrzeit wird nur einmal gezeigt. Test: `test/t_ortszeit.js`.
  - Weit und Alpen nehmen die Zeitzone aus dem bestehenden Abruf am Startplatz (`timezone=auto`). Bei Alpen nur, wenn alle gewählten Startorte dieselbe Zone haben. Eco zeigt weiter Zürcher Zeit, weil dort kein Abruf am Startplatz läuft.
  - Offen: Das Datum steht in Zürcher Zeit (Auckland «03:00 (15:00)» ist am Folgetag).
- **Sonnenzeiten:** `sunTimes` wählt den Tag nach genäherter Ortszeit. Vorher lieferte ein Abend in Amerika nach 00 UTC den Sonnenuntergang von morgen, eine Landung nach Sonnenuntergang galt als zulässig. An der Datumsgrenze lag der Tag einen daneben. Zwischen 30° W und 30° O bleibt alles bitgleich. Der Gasballon bleibt beim alten Weg (UTC-Tag, `sunTimes(…, true)`).
  - Polarnacht: Tag 0 h, kein Fenster. Mitternachtssonne: 24 h.
  - Grosse Höhe: ohne Höhenkorrektur, der Aufgang kommt eher zu spät, also vorsichtig.
  - Test: `test/t_sued.js`. Die Bezugswerte sind gerundete Almanach-Richtwerte, nicht gegen eine amtliche Tabelle geprüft.
- **Eingaben:** Standardfahrt (Höhe tief, Reisehöhe) und «Fahrt anpassen» (setzen auf) haben jetzt das m/ft-Feldpaar wie die übrigen Höhenfelder. Grenzwerte sind unverändert.
- **Schweizer Besonderheiten:**
  - DABS greift nur über die Geometrie der Gebiete, also nur in der Schweiz.
  - Messstationen und Strasi brauchen eine Station im Umkreis von 45 km. Fehlt sie, zeigt die Region «Strasi neutral (keine Korrektur): …».
  - Offen: Die gelernte Windkorrektur `B.CORR` wirkt weiter überall (G-17), auch ausserhalb des Gebiets, in dem sie gelernt wurde. Eine Begrenzung würde den Gasballon ändern. Darum ist das eine Frage an David.

## Umsetzung E5 (Gebirgsüberquerung)

- **Auswahl:** Im Reiter Alpen steht oben die Gebirgswahl, Standard «Alpen (West und Ost)». Die Wahl wird in den Einstellungen gemerkt (`SET.A.geb`).
  - «Alpen» rechnet unverändert über `run()`.
  - Andere Gebirge rechnen über `runGeb()`. Ihr Datensatz `gebirge/<id>.json` wird erst bei der Wahl geladen.
- **Datensatz** (`tools/gebirge.js`, Workflow «Welt-Daten», Zeile `gebirge:`):
  - Gelände: Copernicus DEM 90 m über Open-Meteo mit `OM_KEY`. Raster: Pyrenäen 0,02°, Tatra 0,01°, Karpaten 0,03°, Skandinavien 0,05°.
  - Hauptkamm aus dem Gelände abgeleitet, ungeprüft.
  - Gipfel und Pässe aus OSM.
  - Länder für den Luftraum.
  - `regeln: null`
- **Rechnung:** nur ab dem eigenen Startplatz (keine Startgebiete hinterlegt). Ziel ist flaches Gelände auf der anderen Seite des Kamms. Gelände, Startphase und Überhöhung laufen wie in den Alpen (`B.simulate`). Luftraum aus `luftraum/<cc>.json`, fehlende Länder werden genannt.
  - Kein Föhn, keine Weiterfahrt nach Süden, keine Seen-Sperrkästen.
- **Hinweis in der App:** «Für dieses Gebirge sind noch keine Fachregeln hinterlegt – nur Gelände, Wind und Luftraum.»
- **Fragen:** `docs/gebirge-fragen.md`
- **Tests:** `test/t_gebirge.js`
  - Alpen ohne Wahl und mit «alpen» gleich
  - `buildPlain` bitgleich zum Stand vor E5
  - nur der gewählte Datensatz wird geladen
  - Tatra (nachgestellt) landet südlich des Kamms
- **Echtlauf:** Tatra ab Nowy Targ.
- **Runde 2** (Anden, Rocky Mountains, Neuseeländische Alpen): nur eine neue Zeile in `tools/gebirge.js` und in `GEBS` (alps.js). Dazu kommen die Fragen wie oben.
