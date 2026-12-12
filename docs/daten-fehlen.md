# Herstellerdaten – was belegt ist, was fehlt

Herstellervorlagen kommen nur mit **belegten** Werten in die App. Belegt heisst: Herstellerunterlage mit Titel, Ausgabe und Datum; jede Zahl mit Seite und Tabelle.
Die Unterlagen selbst liegen **nicht** im Repository (Urheberrecht der Hersteller). Im Repository stehen nur die abgelesenen Einzelwerte in `maker-tpl.js`, je Eintrag mit Quelle. Geprüft durch `test/t_maker.js` und `test/t_maker_ui.mjs`.

## Belegt (Stand Dezember 2026)

| Hersteller | Dokument | Einträge |
|---|---|---|
| Ultramagic | Hot Air Balloon Flight Manual FM04 (MV04a), Rev. 30, 21.07.2025 – 5.2 (S. 5.1/5.2), 5.5/5.6 (S. 5.7/5.8), 6.25 | 48 Hüllen (MTOM, Volumen, reduzierte MTOM, Mindest-Abflugmasse wo angegeben), 220 Hülle/Korb-Kombinationen (Pv, Lmax), 15 Körbe, 5 Flaschen |
| Ultramagic Supplements | 46 Issue 3 (B-Serie), 39 Issue 12 («Tekno»-Körbe CT-01/02/03), 38 Issue 5 (S-50/S-70) – ohne Datum im Dokument | 6 B-Hüllen und 2 S-Hüllen (Pv/Lmax je Korb, reduzierte MTOM, Hüllengewicht, Kompatibilität), Tekno-Kombinationen für 31 FM04-Hüllen, 3 Tekno-Körbe (Masse, Max Load, Insassen) |
| Cameron | Hot Air Balloon Flight Manual Issue 10, Amendment 18, 05.07.2022 – Section 2 Table 2 (S. 2-6/2-7); Appendix 3 Table 9/10 (S. A3-1, Amendment 16) | 52 Grössen (Volumen, Standard- und reduzierte MTOM, MLM ab Grösse 105), 8 Flaschen (Master/Standard), 4 Brenner |
| Kubicek | Flight Manual B.3102, Edition 3, revision 24, 19.10.2026 – 2.9 (S. 2-5/2-6), 8.1 (S. 8-1 bis 8-3), 8.4 (S. 8-6) | 89 Hüllen (Volumen, MTOW, MLW), 32 Flaschen (auch Fremdfabrikate laut Kubicek; KB-Flaschen für Propan und LPG) |
| Schroeder fire balloons | Flight manual Ed. 2016, Revision 12 (11/2023) – Datenmatrizen 1.2 (S. 1-2 bis 1-6, Rev. 10/11), Tab. 2-1 (S. 2-14), 2.10 (S. 2-31) | 20 Volumenbereiche (Höchstmasse, Mindestlandemasse, Leermasse je Korb), 9 Flaschen |
| Lindstrand **UK** (EASA/UK) | Flight Manual LB HABFM Issue 1, Amendment 46 (7/6/17) – 1.5.1 Table 1 (S. 3), 1.5.1.1/1.5.1.2 (S. 3a), Table 2 (S. 3b), Table 3/4 (S. 4) | 34 Hüllen (Volumen, Maximum Mass, Hüllengewicht, reduzierte MTOM, Mindestlandemasse als Empfehlung), 42 Körbe und 11 Brenner (indikativ), 8 Flaschen |
| Gasballon NL-STU (Ballonbau Wörner) | Flughandbuch Ausgabe 2.0 Revision 4, 23.07.2026 – 2.2.2, 2.4–2.7, 2.10, 2.12, 5.3.1–5.3.3 | 6 Hüllengrössen (Höchstabflugmasse H2 laut Kennblatt und ISA, Hüllengewicht ca., Mindestballast), 9 Körbe (ca.-Gewichte, Kombinationen, Insassen), Zuladungsmatrix, Grenzen (Wind, Füllgas, Steigen, Höhe) |
| Lindstrand **USA** (FAA) | Type Certificate Data Sheet B00010CH, Revision 12, 04.03.2019 | 37 Modelle (Volumen cu ft → m³, Maximum Weight lb → kg), 4 Flaschen (nur Liter, s. u.) |

Umrechnung: 1 lb = 0.45359237 kg, 1 cu ft = 0.028316846592 m³, 1 US-Gallone = 3.785411784 l (exakte Definitionen). Bei Gallonen-Angaben wird nur das Volumen in Litern gespeichert, keine Masse.

Leermassen (Ultramagic Pv, Schroeder «Empty weight», Körbe, Brenner, Flaschen «ca.») sind **Richtwerte laut Handbuch**. Die App zeigt sie nur als Hinweis und schreibt sie nicht in die Felder. Massgebend sind eigene Wägung bzw. Wägebericht.

## Weggelassen oder unklar

- **Schroeder, Datenmatrizen 4000 und 4250 m³:** Leermassen stehen in zwei unbeschrifteten Zeilen je Korb (vermutlich Doppel-/Dreifachbrenner). Zuordnung unklar → weggelassen. Höchstmasse und Mindestlandemasse sind übernommen.
- **Lindstrand USA 330A:** Das TCDS nennt das Volumen 317,000 cu.ft. – gleich wie 317A, obwohl Modell und Zeichnung «330» heissen. Volumen weggelassen; Maximum Weight (6600 lb) übernommen.
- **Ultramagic Supplement 39:** M-60Z mit CT-03 Lmax 599 kg liegt über der Hüllen-MTOM 588 kg (FM04 5.5). Die App nimmt das Minimum. V-56: Supplement 39 nennt 1590 m³, FM04 5.5 1650 m³ (vermerkt im Eintrag).
- **Ultramagic Supplement 38:** Körbe heissen dort «Tekno» und «Tekno L»; die Werte entsprechen CT-01/CT-02 in Supplement 39, die Gleichsetzung steht aber nicht im Dokument – Namen wie gedruckt.
- **Ultramagic Mindest-Abflugmasse:** 5.5 sagt «gilt für Volumen über 90,000 ft³», nennt aber auch Werte für 56Z/60/65Z/70/74. Übernommen wie gedruckt, nur für die genannten Modelle.

## Auffälligkeiten im Dokument (wie gedruckt übernommen)

- Cameron Table 2, Grösse 500: reduzierte MTOM 2699 kg / **5921 lb** (alle Nachbarzeilen 5951 lb). kg übernommen.
- Kubicek 8.4, CB2990: 13 kg / 26 lb leer, 34 kg / 71 lb voll – kg und lb passen nicht zusammen. kg übernommen. Kubicek verbietet bestimmte Seriennummern dieser Flasche (Hinweis im Eintrag).
- Lindstrand USA 90B: 1989 lb (alle anderen 90er: 1980 lb).
- Ultramagic 5.6: reduzierte MTOM für 370 (3370 kg) liegt unter 355 (3373 kg).
- Schroeder 8500 m³: Höchstmasse 2205 kg, gleich wie 7000 m³.

## Abgleich mit dem Flaschenkatalog der Blaser-Tabelle (`CYL_TPL`) – unverändert, Entscheid David

| Blaser | Blaser-Wert (leer / Füllung / l) | Handbuch | Abweichung |
|---|---|---|---|
| VA 50 | 15 / 21 kg / 43 l | Schroeder S. 2-31 und Kubicek S. 8-6: 15 / 21 kg. Schroeder S. 2-14: ca. 14,5 (Slave) bzw. 14,9 (Master) / ca. 21,2 kg | Liter nicht belegt |
| VA 70 | 18 / 30 kg / 60 l | Schroeder S. 2-31, Kubicek: 18 / 30 kg; S. 2-14: Master ca. 18,3 kg | Liter nicht belegt |
| Worthington klein | 14 / 20 kg / 40 l | Ultramagic S. 6.25 und Kubicek (CB250): 14 / 20 kg; **Schroeder S. 2-31: 14 / 18 kg** | Schroeder nennt 2 kg weniger Gas; Liter nicht belegt |
| Worthington gross | 19 / 30 kg / 60 l | in keinem Dokument | nicht belegt |
| Ultramagic M20 / M30 / M40 | 15/20, 20/30, 24/40 kg | Ultramagic S. 6.25: gleich | Liter (40/60/80) nicht belegt |
| Cameron 57 L | 20 / 23 kg / 45 l | CB2900 «45»: Standard 20 / 23 kg, Master 21 kg; 56 l gesamt, 45 l nutzbar | Name «57 L» passt nicht zu 56 l gesamt |
| Cameron 75 L | 22 / 30 kg / 60 l | CB2901 «60»: Standard 22 / 30 kg, Master 23 kg; 75 / 60 l | – (Standard) |
| Cameron 90 L | 26 / 36 kg / 72 l | CB2903 «72»: Standard 26 / 36 kg, Master 27 kg; 90 / 72 l | – (Standard) |
| Kubicek King | 24 / 41 kg / 82 l | KB97L: 24 kg, voll 65 kg Propan (41 kg) bzw. 70 kg LPG | Liter nicht belegt |
| Kubicek Prince | 22 / 36 kg / 72 l | KB85L: 22 kg, voll 58 kg Propan (36 kg) bzw. 62 kg LPG | Liter nicht belegt |
| Kubicek Queen | 20 / **31** kg / 61 l | KB72L: 20 kg, voll 50 kg Propan (**30 kg**) bzw. 54 kg LPG | 1 kg mehr Gas als das Handbuch; Liter nicht belegt |

**Flotte Blaser:** korrigiert auf die Lmax der bestätigten Korb-Kombinationen (B-55/B-70 mit CT-03, M-120/M-130 mit CT-02). Gegenüberstellung und offene Fragen: `docs/blaser-flotte-abgleich.md`.

## Weiterhin fehlend

| Was | Wofür |
|---|---|
| Leermassen der Hüllen (Cameron, Kubicek, Lindstrand) | stehen laut Handbüchern auf dem Typenschild bzw. im Wägebericht – keine Vorlage möglich |
| Einzelgewichte Körbe/Brenner (Kubicek, Schroeder, Lindstrand; Ultramagic-Brenner) | Aufteilung der Leermasse |
| Flaschen-Liter (Ultramagic, Kubicek, Schroeder) | Füllstand in Litern; heute nur Masse belegt |
| Massen der Lindstrand-USA-Flaschen | TCDS nennt nur Gallonen |
| Gasverbrauch (Liter je Stunde nach Temperatur und Masse) | Reichweite; `GASV` in `app.js` stammt aus der Blaser-Tabelle (M-120/B-70) |
| Anhang 4 NL-STU «Verwendung des Race Competition Basket» | zwei Korb-Konfigurationen, Insassen |
| «M-120+» (Blaser): Typbezeichnung laut Lufttüchtigkeitsdokumenten, Volumen, MTOM, Lmax mit CT-02 | Teamvorlage rechnet bis dahin vorsichtig mit M-120 (3400 m³, 794 kg) |
| Gewicht BMK-008 doppelt | Brennerwahl M-120/M-130 |
| Halterung für Aussenflaschen an den Tekno-Körben | zulässige Insassenzahl (39.D) |

## Gasballon: Abgleich `farcore.js` mit dem Flughandbuch NL-STU (unverändert, Vorschlag)

| Wert in `farcore.js` | Herkunft laut Handbuch | Befund |
|---|---|---|
| `MAXM` 319/433/581/729/957/1140 kg | 5.3.3 «Max. Abflugmasse nach ISA» (1,14 kg/m³, 15 °C, 1013,25 hPa, Meereshöhe) | stimmt; die Grenze laut Kennblatt (5.3.1, H2 1,16 kg/m³) ist höher: 325/441/592/749/974/1160 kg |
| `TOT` 102/119/143/165/186 kg | 5.3.3 «Gesamtgewicht» des Standardkorbs (Korb I–V) | stimmt |
| `TOT` 1000 m³ = 140 kg | 5.3.3 Race Competition Basket (140 kg, auch «137 kg»), **nicht** Korb VI (208 kg) | darum ist 1000 m³ «leichter» als 840 m³ |
| `MINB` 30/45/45/60/60/75 kg | 2.6 Mindestballast (2/3/3/4/4/5 Sandsäcke à 15 kg) | stimmt, wurde aber nirgends verwendet; Landereserve-Standard 25 kg liegt bei 640–1000 m³ unter dem Mindestballast |

**Entscheid David (12.12.2026):** Der Gasballon bleibt exakt wie auf www («kein roter Reiter»). Keiner der folgenden Vorschläge wird umgesetzt, weder auf dev noch auf www; die zwischenzeitlich eingebaute rote Zeile «Landereserve unter Mindestballast» ist wieder entfernt (farcore.js und Gas-Rechnung identisch zu main). Die Herstellervorlage NL-STU in `maker-tpl.js` mit Quellen bleibt.

Vorschläge (nicht umgesetzt, nur zur Dokumentation):
1. Grenze = Höchstabflugmasse laut Kennblatt (5.3.1, H2); Tragkraft/Ballast mit tatsächlichen Bedingungen und Gasart statt fest ISA.
2. Korb je Gasballon wählbar; `TOT` aus der Matrix des gewählten Korbs.
3. Landereserve-Standard = Mindestballast der Grösse.
4. Insassen (2.7.2) und Startwind (2.2.2) als Hinweis.
