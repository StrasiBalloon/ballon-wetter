# Prüfung Berechnungen – Vorschläge mit Entscheid des Eigentümers

Stand 13.12.2026. Diese Punkte aus der Prüfung (Bericht «Prüfung Berechnungen und Modelle», Stand dev 28a97a7) ändern Grenzwerte, Warnregeln oder Rechenergebnisse. Darum sind sie **nicht** umgesetzt. Jeder Punkt hat Werte, Quelle und eine Beispielrechnung. David entscheidet.

Behoben sind (je ein Commit, siehe Log): R-03 fehlende Daten, R-04 Startphase Alpen, R-05 Gelände zwischen den Rechenpunkten, R-06 Windkorrektur im Strasi-Mischfeld, R-07 Temperaturdifferenzen in °F, G-02 Tausendertrenner, G-05 Datumsgrenze, G-08 Zeitzone des Startplatzes, G-25 OpenAir-Bögen melden.

---

## R-01 Mindest-Abflugmasse (MinTOM) fehlt in der Teamvorlage

- **Quelle:** Ultramagic Hot Air Balloon Flight Manual FM04 (MV04a), Rev. 30 vom 21.07.2025, Abschnitt 5.5 «Minimum Take off Mass», S. 5.7/5.8. Wortlaut sinngemäss: Die Startmasse darf nie kleiner sein als in der Tabelle; gilt für Hüllen über 90 000 ft³.
- **Werte (Tabelle 5.5, in `maker-tpl.js` schon richtig):** M-120 **544 kg**, M-130 **588 kg**, M-145 **656 kg**.
- **Heute:** `fleet-tpl.js` (Vorlage «Blaser Ballooning Team») hat für M-120 und M-130 kein `tpl.mintom`; M-145 hat gar keine `tpl` (auch keine MTOM aus dem Handbuch). Eigene Ballone aus der Herstellervorlage haben die Werte.
- **Vorschlag:**
  - `tpl.mintom: 544` (M-120) und `588` (M-130) ergänzen.
  - M-145: `tpl:{mtom:1436, mintom:656, src:'FM04 Rev. 30, 5.2/5.5'}`.
  - Test in `t_fleet.js`: Team- und Herstellervorlage auch bei `mintom` gleich.
- **Beispiel:** M-130 der Teamvorlage, Pilot 85 kg allein, 4 × V70 + 2 × Worthington: Startmasse rund 533 kg (Prüfskript). Heute: keine Warnung. Mit Vorschlag: **rot** «unter Mindest-Abflugmasse 588 kg (FM04 5.5)», es fehlen 55 kg (Ballast oder 2. Person).

## R-02 Mindestlandemasse (MLM) gegen die Landemasse prüfen

- **Quellen:**
  - Cameron Hot Air Balloon Flight Manual Issue 10, Amendment 18 (05.07.2022), Section 2, S. 2-1: «The Minimum Landing Mass (MLM) is the minimum permissible total weight … at landing»; Werte Section 2 Table 2 (S. 2-6/2-7), z. B. Cameron 105: MLM **476 kg**.
  - Schroeder fire balloons Flight manual Ed. 2016, Rev. 12 (11/2023), Tab. 1-2: «Min. landing mass incl. fuel reserve».
- **Heute (app.js `tplChecks`):** `const lo=T.mintom||T.mlm; if(lo&&total<lo)` – die MLM wird mit der **Startmasse** verglichen, und gar nicht, wenn der Typ auch eine MinTOM hat. Die Landemasse (`landMass = total − fuelKg`) wird berechnet, aber nicht geprüft.
- **Vorschlag:**
  - MinTOM gegen die Startmasse prüfen (wie heute).
  - MLM unabhängig davon gegen die Masse bei der Landung prüfen: Startmasse minus verbrauchtes Gas bis zur eingestellten Reserve (bei Schroeder: «incl. fuel reserve» = mit Reserve).
  - Beide Prüfungen unabhängig (kein `||`).
- **Beispiel:** Cameron 105, Start 520 kg mit 4 Flaschen à 23 kg Propan, Reserve 0: Landung rund 428 kg (520 − 92). Heute: keine Warnung (520 > 476). Mit Vorschlag: **rot** «Landemasse 428 kg unter MLM 476 kg (Cameron FM Issue 10 Am. 18, Table 2)». Mit 25 % Reserve: 520 − 69 = 451 kg, ebenfalls darunter.

## G-R-02 Steigrate in der Startphase (Entscheid nötig)

- **Umgesetzt (13.12.2026):** In den ersten 30 min (Alpen) bzw. im ersten 10-min-Schritt (Weit-, Nachtfahrt, Regionen, Eco) steigt der Ballon in der Rechnung höchstens mit **«Berg: nötiges Steigen» (Grenzwert `mRateNo`, Standard 3 m/s)**. Das ist dieselbe Grenze wie beim Bergstart (Rot ab 3 m/s nötigem Steigen) und vom Nutzer unter «Grenzwerte» einstellbar. Neu erfunden ist kein Wert.
- **Regel:**
  - Bis 1,5 km vom Start: kein Bodenkontakt gegenüber dem Modellgelände.
  - Danach: Höhe ≥ Gelände-Hülle terrMax + Abstand. Der Abstand ist 0 auf Starthöhe und wächst bis zum vollen Mindestabstand ab 150 m über dem Startplatz.
  - Geprüft wird in jeder berührten Rasterzelle.
- **Alternative Quelle:** «Standardfahrt: Steigen» (`SET.std.climb`, 4,5 m/s).
- **Tabelle:** Anteil der Windrichtungen (von 8), bei denen die Startphase (30 min) überstanden wird. Nachgestellt: gleichförmiger Wind, echtes Modellgelände dem.json, K 60. «vorher» = Stand mit R-04 (Modellgelände statt Hülle, höchstens 1,5 m/s).

| Platz | Wind | vorher | 1,5 m/s | 3 m/s (umgesetzt) | 4,5 m/s |
|---|---|---|---|---|---|
| Hasle | 5 km/h | 8 | 8 | 8 | 8 |
| Hasle | 10 km/h | 8 | 8 | 8 | 8 |
| Hasle | 20 km/h | 8 | 0 | 8 | 8 |
| Hasle | 30 km/h | 7 | 0 | 0 | 8 |
| Schangnau | 5 km/h | 8 | 3 | 8 | 8 |
| Schangnau | 10 km/h | 8 | 0 | 8 | 8 |
| Schangnau | 20 km/h | 8 | 0 | 0 | 3 |
| Schangnau | 30 km/h | 6 | 0 | 0 | 0 |
| Interlaken | 5 km/h | 4 | 0 | 8 | 8 |
| Interlaken | 10 km/h | 2 | 0 | 0 | 8 |
| Interlaken | 20 km/h | 3 | 0 | 0 | 0 |
| Interlaken | 30 km/h | 0 | 0 | 0 | 0 |
| Sion | 5 km/h | 3 | 0 | 8 | 8 |
| Sion | 10 km/h | 1 | 0 | 0 | 3 |
| Sion | 20 km/h | 0 | 0 | 0 | 0 |
| Sion | 30 km/h | 0 | 0 | 0 | 0 |

- **Lesart:**
  - «vorher» war in Bergnähe zu grosszügig: Schangnau–Hohgant führte bis 177 m unter dem Gipfel durch.
  - Jetzt gilt die Hülle. Sie liegt in engen Tälern (Interlaken 2016 m, Sion 2808 m am Startplatz) weit über dem Talboden. Ein Flug talaufwärts in geringer Höhe ist darum nicht nachweisbar sicher, auch wenn er in Wirklichkeit oft möglich ist.
  - Kein Start → Meldung «Gelände in Windrichtung steigt schneller als der Ballon: … m nach … km – nötig … m/s».
- **Entscheid:** Steigrate (3 m/s wie Bergstart, oder 4,5 m/s wie Standardfahrt, oder eigener Wert) und ob die Startphase in Tälern feinere Höhendaten verwenden soll (90-m-Kacheln, heute nur teilweise geladen).

## G2-01 Startphase mit grobem Gelände (Entscheid nötig)

- **Lage:** Die Startphasen-Regel (G-R-01/02) prüft gegen die Gelände-Hülle `terrMax`: Modellgelände ICON-D2 (0,02°, geglättet) aus ±2 Zellen (≈ ±2 km) plus halbe Reliefspanne. In Tälern und über Hügelland liegt die Hülle weit über dem, was auf der Bahn wirklich steht (Hasle: Modellgelände auf der Bahn 600–850 m, Hülle 890–1054 m; Sion: Talboden 521 m, Hülle 2808 m). Mit diesen Daten lässt sich die Startphase oft **nicht beurteilen**.
- **Umgesetzt (13.12.2026, nur Auswertung und Anzeige, Regel und Schwellen unverändert):** Jede in der Startphase verworfene Fahrt bekommt eine Klasse:
  - **a – nicht fahrbar:** Bahn unter dem Modellgelände auf der Bahn selbst (in Startnähe: unter dem Anstieg des Modellgeländes). Bleibt ausgeschlossen.
  - **b – unter der Gelände-Hülle:** über dem Modellgelände, aber unter möglichen Gipfeln der Umgebung.
  - **c – Abstand nicht nachweisbar:** über der Hülle, aber weniger Abstand als verlangt.
  - Fahrten der Klassen b und c erscheinen unter allen zulässigen Fahrten im grauen, zugeklappten Block «Startphase mit den vorhandenen Geländedaten nicht beurteilbar (n)», mit Hülle, Modellgelände, Bahnhöhe, Abstand/verlangt und nötigem gegenüber eingestelltem Steigen. Sie sind nie zulässig, nie antippbar und werden nie vorausgewählt.
  - Die Meldung ohne zulässige Fahrt behauptet keinen Geländeanstieg mehr, wenn nur die Hülle im Weg ist («… nicht beurteilbar (Gelände nur grob bekannt): mögliche Gipfel in der Umgebung bis X m …, Bahn dort Y m»).
- **Zahlen** (echtes dem.json + dem_eu.json, gleichförmiger Wind, Steigen höchstens 3 m/s, Abstand 300 m, Skripte /home/claude/g2w/nb_long.js, nb_hoh.js):

| Fall | Stand 19735d8 | dev vorher | zulässig | nicht beurteilbar (b / c) | nicht fahrbar (a) |
|---|---|---|---|---|---|
| Weitfahrt Hasle, 4 Richtungen × 20/30/40 km/h | 12/12 | 4/12 | 4 | 8 (0 / 8) | 0 |
| Weitfahrt Belp, dito | 12/12 | 5/12 | 5 | 7 (3 / 4) | 0 |
| Weitfahrt Schangnau, dito | 12/12 | 0/12 | 0 | 12 (11 / 1) | 0 |
| Weitfahrt Interlaken, 8 Richtungen × 10/20/30 km/h | – | 0/24 | 0 | 19 (16 / 3) | 5 |
| Weitfahrt Sion, dito | – | 0/24 | 0 | 17 (17 / 0) | 7 |
| Alpen Schangnau–Hohgant, 15–40 km/h aus 320/330° | Bahn bis 177 m unter dem Gipfel zugelassen | kein Weg | 0 | 5 (5 / 0) | 0 |

  - Hohgant (Modell 1528 m, echt 2197 m), Start Schangnau 930 m, 15 km/h aus 320°: Klasse b, Hülle 2107 m, Bahn 1540 m, Modellgelände 1207 m, nötig 4,1 m/s statt 3,0 m/s. Die Bahn dieses zweiten Laufs führt 0,2 km neben dem Gipfel **417 m unter** ihm durch (bei 20–40 km/h 467–767 m darunter).
  - «dev vorher» ist der Stand vor G2-01; die fehlenden Fahrten verschwanden still mit der Meldung «Gelände in Windrichtung steigt …».
- **Drei Wege:**
  1. **So lassen.** Klassen b und c bleiben ausgeschlossen und werden grau gezeigt. Sicher, aber ab Hasle bei ≥ 30 km/h fast keine zulässige Weitfahrt (4 bzw. 5 von 12), ab Schangnau/Tälern keine. Hohgant: ausgeschlossen (richtig).
  2. **Klassen b+c als gelb zulässig.** Hasle/Belp/Schangnau 36/36 fahrbar (gelb). Hohgant: die Fahrten 15–40 km/h würden **gelb zulässig** – mit einer Bahn 417–767 m unter dem echten Gipfel. Darum nicht empfohlen. Abgeschwächt: **nur Klasse c gelb** (Bahn über der Hülle, nur der Abstand fehlt) – Hasle 12/12, Belp 9/12, Schangnau 1/12; Hohgant bleibt ausgeschlossen, weil Klasse b.
  3. **Feineres Gelände für die Startphase** (nur die ersten 30 min, Umkreis ≈ 25 km um den Start). Für die Schweiz z. B. swisstopo DHM25 als 200-m-Raster (frei nutzbar, OGD): Schweiz ≈ 220 × 345 km → ≈ 1100 × 1725 ≈ 1,9 Mio. Punkte, als Int16 ≈ 3,8 MB roh, komprimiert grob 1,5–2,5 MB (als JSON-Text ≈ 8–10 MB, darum binär und kachelweise laden). Ausserhalb der Schweiz: Copernicus GLO-90 (90 m, schon teilweise in der App, siehe G-R-02) oder 30 m. Mit 200 m sieht man den Hohgant mit ≈ 2150–2197 m statt 1528 m; die ±2-km-Hülle wäre in der Startphase nicht mehr nötig (Fenster ±1 Zelle = ±200 m). Erwartung (nicht gerechnet, kein Gelände im Repo): Hasle/Belp über Emmentaler Hügeln (echt 200–300 m über dem Start) überwiegend zulässig, Talstarts talauswärts zulässig, Hohgant richtig ausgeschlossen bzw. erst über Gipfel + Abstand. Aufwand: Datenaufbereitung (Werkzeug wie `tools/gebirge.js`), Laden je Startplatz, Tests mit echten Gipfeln. Nichts heruntergeladen.
- **Entscheid:** Weg 1, 2 (ganz oder nur Klasse c) oder 3 – und bei 3 die Datenquelle.
- **Entschieden 13.12. (David):** engere Variante. Klasse c ist gelb zulässig: normal in der Rangliste, mit dem Hinweis «Startphase: Abstand zum Gelände X m statt Y m – nötiges Steigen Z m/s», Ampel höchstens gelb. Klasse b bleibt grau und ausgeschlossen, Klasse a «nicht fahrbar».
  - Einschränkung (von mir, begründet): gelb nur dort, wo die Hülle aus feinem Gelände mit echten Höchstwerten stammt (dem_alpen). Über dem Modellgelände allein (dem.json) liegt der echte Hohgant 102 m über der Hülle. Die Bahn käme dann in 1,5 km um den Gipfel nur 63 m darüber vorbei (Regressionstest verlangt 100 m). Dort bleibt Klasse c «nicht beurteilbar (Modellgelände)».
  - Zahlen Weitfahrt (4 Richtungen × 20/30/40 km/h), zulässig (davon gelb):
    - Mit dem_alpen: Hasle 12/12 (8), Belp 9/12 (5), Schangnau 0/12.
    - Nur Modellgelände: Hasle 4/12, Belp 5/12, Schangnau 0/12.
  - Hohgant mit dem_alpen: knappste Bahn 363 m über dem Gipfel.
- **Grobes Raster ausserhalb des feinen Geländes (G2-02, umgesetzt):** Wo nur das 0,25°-Punktraster (Copernicus-Punkte ohne Zuschlag) vorliegt, z. B. Toblach → Hohe Tauern (dem_eu.json reicht nur bis 11,94° O), gilt eine Weitfahrt durch bewegtes Gelände als «Gelände nur grob bekannt – nicht beurteilbar» (gleicher grauer Block), Wege durch feines oder flaches Gelände gehen vor. Mass: Spanne der 4×4 umliegenden Rasterpunkte (≈ 0,75°) über **500 m** (`COARSE_RELIEF`, core.js) – von mir gewählt, nicht vom Eigentümer; erfasst Alpen, Schwarzwald, Schwäbische Alb, Vogesen, nicht die Ebenen. **Entscheid:** Wert bestätigen oder ändern; Weg 3 (feines Gelände) würde auch diesen Fall lösen.

## Feines Alpen-Gelände (Entscheid David 13.12.: «es sollen die ganzen Alpen fein sein»)

- **Vorher:**

| Datensatz | Gebiet | Auflösung | Quelle | Grösse |
|---|---|---|---|---|
| dem.json Raster 1 | 44,8–47,8° N, 6,6–10,08° O | 0,02° (~2,2 km) | ICON-D2-Modellgelände (geglättet) | zusammen 148 KB |
| dem.json Raster 2 | 43,6–48,3° N, 5,4–11,94° O | 0,0625° (~7 km) | ICON-EU-Modellgelände | (in dem.json) |
| «Gelände Osten» (alps.js, eingebaut) | 44,8–47,8° N, 12,0–13,9° O | 0,0625° | Copernicus-Punktwerte (Open-Meteo) | ~6 KB Text |
| dem_eu.json (eu2) | 34–64° N, −12–34° O | 0,1°×0,15° | Copernicus-Punkte 0,05°, Maximum 3×3 | 123 KB |

  Gipfel in eu2: Grossglockner 3023 statt 3798 m, Dachstein 2404 statt 2995 m.
- **Neu:** `dem_alpen/` mit 77 Kacheln (1°×1°, 43–49° N, 4–17° O, reine Meerkacheln entfallen). Je Kachel 50×50 Zellen à 0,02° mit Mittelwert und echtem Höchstwert. Etwa 13 KB je Kachel, 1,3 MB gesamt. Geladen wird nur bei Bedarf und im Browser gespeichert: Weitfahrt etwa ±2,5°/±3,5° um den Start, Alpen das Rechengebiet.
  - Quelle: Copernicus GLO-30 von AWS Open Data, ohne Schlüssel, plus OSM-Gipfel. Werkzeug `tools/alpen-gelaende.js`, Lauf «Alpen-Gelände». Der Lauf lädt rund 2,8 GB von Copernicus und braucht keine Open-Meteo-Abrufe.
  - Die Hülle ist der Höchstwert im Fenster ±2 Zellen. Der frühere Aufschlag der halben Spanne glich nur die Glättung des Modellgeländes aus und entfällt: Mit ihm hätte der Eiger 5478 m und der Mont Blanc 6303 m Hülle.
- **Entscheid offen:** Mit feinem Gelände bleiben Talstarts (Schangnau, Toblach, Filzmoos) in der Startphase meist «nicht beurteilbar» (Klasse b). Grund ist das Fenster ±2 km: Echte Gipfel 1–2 km neben der Bahn zählen mit. Ob das Fenster mit feinem Gelände auf ±1 Zelle (±1 km) schrumpfen darf, entscheidet David.

## G-18 Strasi darf Wind und Böen bis 70 % senken

- **Heute:** `strasi.js` begrenzt die Faktoren für Bodenwind und Böen auf 0,3–2,5 (`clamp(so/sm,0.3,2.5)`), aus 3 Tagen Stationsdaten.
- **Vorschlag:** Für die Ampel höchstens auf 0,7 × Rohmodell senken (`clamp(…,0.7,2.5)`), oder das Rohmodell als zweite Ampel daneben zeigen.
- **Beispiel:** Rohmodell Bodenwind 24 km/h (rot ab 22), Strasi-Faktor 0,5 → 12 km/h → **grün**. Mit 0,7: 16,8 km/h → **gelb**.

## G-17 Windkorrektur wirkt still

- **Heute:** Die gelernte oder übernommene Korrektur `B.CORR` (fahrten.js, nach.js) wirkt auf jedes `windF`: Region, Alpen, Weit, Eco und Gasballon. Ob sie überall sichtbar ist, ist ungeprüft.
- **Vorschlag:** In jedem Reiter eine Zeile «Windkorrektur aktiv ×k / +dd°» und für den Gasballon getrennt schaltbar.
- **Beispiel:** Korrektur ×1,2 / +10°: Wind 36 km/h aus West wird überall zu 43,2 km/h Richtung 100°, ohne Hinweis.

## G-22 Weitfahrt und Nachtfahrt: Landung

- **Heute:** `farcore.js longSim`: Landeort ist der Punkt auf Reisehöhe (ohne Sinkflug). Nachtfahrt (`sunBuf:null`): `nearSea` wird nicht geprüft und eine Landung in Dunkelheit nicht gesperrt (nur Mond-Hinweis, gelb).
- **Vorschlag:** Sinkflug wie bei der Alpenrechnung (`descend`) anhängen; Nachtfahrt: Küstenabstand `COAST_KM` wie bei Tag prüfen und Landung erst ab bürgerlicher Morgendämmerung (Sonne > −6°) als gültig werten.
- **Beispiel:** Nachtfahrt endet 03:40 Uhr 4 km vor der Küste: heute gültig (gelb «Mond»), mit Vorschlag ungültig.

## G-11 «max. Fahrthöhe» bis 10 000 m hochgerechnet

- **Heute:** `app.js liftCalc` verlängert das Temperaturprofil linear über den obersten Profilpunkt; `hMaxOk` kann 10 000 m ergeben (M-130, Prüfskript), angezeigt in Tragkraft und Region.
- **Vorschlag:** Auf den obersten Profilpunkt, die Sauerstoffgrenze oder die eingestellte Höchsthöhe begrenzen und «über Profilende» anzeigen.
- **Beispiel:** Profil bis 6000 m, M-130 leicht beladen: heute «max. Fahrthöhe 10 000 m», mit Vorschlag «≥ 6000 m (Profilende)».

## G-12 Hüllentemperatur ohne Obergrenze

- **Quelle:** Ultramagic FM04 Rev. 30, 2.9 «Internal temperature», S. 2.4: dauernd höchstens **120 °C**, nie über **130 °C**. Lindstrand USA (TCDS B00010CH Rev. 12): 257 °F (125 °C).
- **Heute:** Eingabe in der Tragkraft frei (Standard 80 °C), Eco begrenzt intern auf 120 °C.
- **Vorschlag:** Eingabe über 120 °C gelb, über 130 °C rot (Ultramagic); je Hersteller aus der Vorlage.
- **Beispiel:** Eingabe 140 °C: heute Tragkraft mit 140 °C gerechnet, mit Vorschlag rot «über 130 °C (FM04 2.9)».

## G-07 Sonnenzeiten nur genähert (±4 min)

- **Heute:** `core.js sunTimes` – Näherung; gegen NOAA geprüft (Prüfskript, 7 Orte × 5 Daten): mittlere Breiten bis ±4 min, Sydney/Kapstadt im September Aufgang bis 4 min **zu früh** (nicht vorsichtig), Tromsø ±25 min.
- **Vorschlag:** NOAA-Formel (Abweichung unter 1 min).
- **Beispiel:** Hasle: Sonnenuntergang heute bis 3,9 min zu früh (vorsichtig) – die Landung «30 min vor SU» liegt dann 34 min davor. Sydney, September: Aufgang bis 4 min zu früh, ein Start «ab Sonnenaufgang» läge bis 4 min davor.

## Gasballon (nur Bericht, Rechnung bleibt wie auf main)

- G-15: Tragkraft nur aus ISA-Dichte, ohne Temperatur/Überhitzung; Ballastverbrauch mit `lowH = 100` h; Besatzung pauschal 77 kg.
- R-05 Gas: Gelände nur am 30-min-Endpunkt mit `elev + 300 m` (farcore.js) – Lücken bei fast jedem Wind.
- Gas-Startwetter: fehlende Werte gelten weiter als unauffällig (R-03 bewusst nicht im Gasballon, `nd:false`).
- Strasi-Mischfeld im Gas-Reiter: die Windkorrektur wirkt dort weiter doppelt (R-06 bewusst nicht im Gasballon, `corrTwice`).
- Vorschlag: Für jeden dieser Punkte einzeln entscheiden; die Vergleichstests `t_gasgleich.js` zeigen, dass heute alles bitgleich zu main ist.
