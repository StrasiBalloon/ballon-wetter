# Datenmenge – offene Vorschläge (Entscheid des Eigentümers)

Stand 13.12.2026. Umgesetzt sind die risikofreien Massnahmen (Commits «Datenmenge 1–4»). Hier stehen die Vorschläge, die ein Rechenergebnis, eine Anzeige oder die Kosten anders verteilen und deshalb einen Entscheid brauchen.

Alle Zahlen sind **gerechnet, nicht gemessen** (unkomprimiert, 3,0 Byte je Wert, Eichung am Echtlauf Eco). «Gewicht» = Open-Meteo-Zählung nach `omWeight` (Orte × max(1, Variablen/10) × max(1, Tage/14)). Ein kürzerer Zeitraum unter 14 Tagen spart Bytes, aber kein Gewicht.

Gemessen wird nach jedem Push im Echtlauf (`test/echt.mjs`): Datenmenge je Reiter getrennt nach Open-Meteo, Kacheln und eigener Schnittstelle, entpackt und komprimiert.

## 1. Modellvergleich (`far.js` `robust0`, nach jeder angezeigten Fahrt)

~~Umgesetzt: ohne Wolken (23,3 → ≈ 19,5 MB, Gewicht 3 121 → 2 514).~~ **Entscheid David 13.12.: zurückgenommen** – der Modellvergleich lädt wieder alle Variablen mit Wolken, 8 Tage (wie vor der Nacht). Die Vorschläge unten bleiben offen.

| Vorschlag | Ersparnis Bytes | Ersparnis Gewicht | Was sich ändert |
|---|---|---|---|
| a) Zeitraum bis Fahrtende (4 statt 8 Tage) | 19,5 → ≈ 10,7 MB | 0 | Kein Rechenunterschied (belegt in `t_datenmenge.js`). Aber: eine spätere Fahrt nach Tag 4 (anderer Reiter, gleicher Schlüssel) muss das Feld neu holen – das volle Gewicht ein zweites Mal (+2 514). Im Test t_page: Alpen 22 → 31 Abrufe. Lohnt sich nur, wenn die meisten Pläne höchstens 3 Tage vorausschauen. Deshalb zurückgenommen. Ohne Nachteil ginge es nur mit einem Nachladen der fehlenden Tage (`start_date`), das wiederum die Prüfung `omStale` umgeht. |
| b) Ausschnitt um die Route (± 2°) statt ganz `WGRID` | weitere −50 bis −80 % (≈ 2 bis 5 MB) | −1 600 bis −2 500 | Ein anderes Modell kann aus dem Ausschnitt laufen (`replay` meldet `out:true`, Anzeige «verlässt das Windfeld»). Andere Ausschnitte je Fahrt: weniger Treffer im Server-Speicher. |
| c) Nur auf Knopfdruck | −100 % bis angefordert | −100 % bis angefordert | Fachentscheid: Strasi-Modell und Modellvergleich «laufen immer mit» (Kommentar in `far.js`). Zusatzanzeige, keine Sicherheitsprüfung. |

## 2. Gröberes Raster fern der Route (Alpen, Weit, Eco)

| Feld | heute | Vorschlag | Ersparnis |
|---|---|---|---|
| Alpen (24 × 36 = 864 Punkte, 0,15° × 0,2°) | 13,9 MB, Gewicht 3 456 | zweistufig: grob 0,3° × 0,4° suchen, am Kandidatenweg fein nachladen | ≈ −60 bis −70 % |
| Weit `WGRID` (17 × 17, 0,5° × 0,75°) | 7,8 MB, 1 040 | grob 1° × 1,5°, fein um Hasle | ≈ −50 % |
| Eco (17 × 25, 0,5°) | 17,0 MB, 2 422 | grob 1° fern von Pontarlier | ≈ −50 % |

**Nicht ohne Vergleichsrechnung.** Die Windfelder tragen Scherung, Wolken und Geländeabstand. Ein gröberes Raster ändert Bahnen und Ampeln. Vorher mit `t_alt.js`, `t_cockpit.js`, `t_sim.js` und der Nachrechnung vergleichen. Grösserer Umbau.

## 3. Wolken und Gelände im Hauptfeld

Bewusst **nicht vorgeschlagen**. Wolken (`cloud_cover_<p>hPa`) und Höhenstufen im Hauptfeld von Alpen, Weit und Eco gehen in Sicherheitsprüfungen ein (Wolkendurchflug, Scherung, Geländeabstand). Rechnerisch: Ohne Wolken spart ein Feld rund 19 % der Bytes und des Gewichts. Das wäre der Preis für eine schwächere Prüfung.

## 4. Alpen

| Vorschlag | Ersparnis | Was sich ändert |
|---|---|---|
| Ostraster (Venetien/Friaul) nur bei Bedarf (`alps.js` `eastOn`) | −6,5 MB (−47 % des Alpenfelds), Gewicht −1 620 | Pilotenvorgabe «immer ganze Ebene Turin–Udine». Landungen im Osten würden erst nach einem Nachladen gefunden. |
| `fd` = Tage statt Tage + 1 | 13,9 → 11,0 MB, Gewicht 0 | **Nicht belegt gleich:** Starttage sind `now + d · 24 h` (Ortszeit). Zwischen 00 und 01/02 Uhr Ortszeit liegt der letzte Fahrtag in UTC einen Tag später. Der Zusatztag wird dann gelesen. Ginge nur mit `fd` aus dem UTC-Datum der letzten Landung. |

## 5. Region

| Vorschlag | Ersparnis | Was sich ändert |
|---|---|---|
| Horizont je Modell (ICON-D2 3 Tage, ICON-EU 6) | 20,7 → 15,1 MB, Gewicht 0 | Offline nicht prüfbar, ob Open-Meteo späte Stunden mit `null` füllt. Rechnungen über `tv1` hinaus laufen heute weiter: `core.js` setzt dann `pastData`, `windF0` klemmt an das Feldende. Ein kürzeres Feld ergäbe dort andere (gekennzeichnete) Bahnen. Vorher an einer echten Antwort prüfen und die Anzeige jenseits `tv1` festlegen. |
| ECMWF und GFS im eigenen Raster (≈ 0,25°, 35 statt 169 Punkte) | weitere −7,2 MB, Gewicht −965 je Gruppe | Interpolation zwischen Zellmitten statt im 13 × 13-Raster: kleine Bahnunterschiede, mit Trajektorien-Tests vergleichen. |
| Nebelfeld nur für das Fenster (`start_date` = `end_date`) | 1,4–4,3 → ≈ 0,55 MB je Tag | `start_date` schaltet `omStale` ab (Prüfung auf alte Antworten). `fd` ist heute schon «gewählter Tag + 2». |

## 6. Nachrechnen-Standardfeld (Gordon Bennett 2026) fest ablegen

Heute holt jede Sitzung 17 Rasterzeilen der damaligen Prognose (`nach.js` `histField`, Adresse über `core.js` `urlField` mit `start_date`/`end_date`). Das sind ≈ 8,1 MB und Gewicht ≈ 1 714. Der Abruf geht **direkt vom Browser** an `historical-forecast-api` (`cache:'force-cache'`), erst danach über `/api/get`. Die Historical-API gehört nicht zum Standard-Plan und läuft ohne Schlüssel über die gemeinsamen Cloudflare-Adressen. Daher die 429-Fehler im Echtlauf.

So liesse es sich fest ablegen (nichts geändert, Entscheid offen):

1. Einmal mit dem Admin-Konto über `/api/get` (30 Tage Frist) die 17 Antworten holen. Mit `tools/` ein Skript, das dieselben Adressen wie `histField` baut (gleiche Zeilen, Variablen, Daten aus `gbr2026.json`) und die Antworten als `gbr2026-feld.json` (≈ 8 MB, gzip ≈ 1,5–2 MB [V]) ins Repository legt. Die Daten sind öffentlich, das Ereignis ist abgeschlossen, und es ist kein Schlüssel nötig.
2. In `nach.js` `histField`: liegt die Spur auf dem Standard (`loadGBR`), zuerst die Datei laden (Service Worker und `?v=` machen sie unveränderlich). Nur für eigene Spuren wie bisher abrufen.
3. Für eigene Spuren mindestens die Reihenfolge umdrehen: zuerst `/api/get` (Server-Speicher 30 Tage, gemeinsam für alle), erst danach direkt.
4. Offen: ob das Feld mit Wolken abgelegt wird (Nachrechnen nutzt nur Wind; ohne Wolken −18 %).

Wirkung: −8,1 MB und −17 Abrufe je Sitzung, Gewicht −1 714 für den Standard. Behebt das Rot im Echtlauf (429).

## 7. Weitere Hinweise

- **Komprimierung:** Der Echtlauf zeigt jetzt «entpackt / komprimiert». Liefert `/api/get` ohne `Content-Encoding` und komprimiert Cloudflare nicht selbst, wären auf der Leitung −75 bis −85 % möglich (Zahlenreihen gzip ≈ 15–25 % [V]).
- **Kontogrenzen zählen Abrufe, nicht Gewicht** (`get.js`: 400 je 10 min, 4000 je Tag). Ein Abruf kann bis 216 (bei 57 Variablen 342) Gewicht kosten. Vorschlag: das Gewicht im Server nach derselben Formel zählen, z. B. 12 000 je Tag und 6 000 je 10 min je Konto.
- **Behoben 13.12.:** Der Schlüssel des Modellvergleichs trennt jetzt Europa (`w`), Europa fein (`we`) und das Feld um einen Startplatz ausserhalb Europas (`w`+Ecke des Rasters). Früher: Der Modellvergleich speichert Felder unter `m|w` für `WGRID` und für ein eigenes Raster um einen Startplatz ausserhalb Europas (`wGrid()` → `WGD`). Wer erst in Europa und dann weltweit (oder umgekehrt) eine Fahrt ansieht, bekommt das Feld des anderen Gebiets: Die Bahn «verlässt das Windfeld» sofort. Der Schlüssel sollte das Raster enthalten.
