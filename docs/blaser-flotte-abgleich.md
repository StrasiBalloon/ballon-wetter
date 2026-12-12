# Blaser-Flotte: Teamvorlage gegen Handbuch

Stand: Dezember 2026. Korb je Ballon von David bestätigt: B-55 und B-70 mit Tekno CT-03 und BMK-008 einfach, M-120 und M-130 mit Tekno CT-02 und MK-32 doppelt.
Quellen: Ultramagic FM04 Rev. 30 (Hauptband), Supplement 46 Issue 3 (B-Serie), Supplement 39 Issue 12 (Tekno-Körbe). Werte in `maker-tpl.js`, Teamvorlage in `fleet-tpl.js`.

## Grenze je Ballon

Die Grenze ist das Minimum aus Hüllen-MTOM, Lmax der Kombination Hülle/Korb und Leermasse + Korb-Zuladung (39.D). Dazu kommt die Insassenzahl laut 39.D.

| Ballon | Vorlage bisher | Korb | Lmax der Kombination | Korb-Zuladung (39.D) | wirksam mit Blaser-Leermassen | Teamvorlage neu |
|---|---|---|---|---|---|---|
| B-55 | 500 kg | CT-03 | **500 kg** (Supp 46, 46.5.2) | 450 kg → 98 + 450 = 548 kg | 500 kg (Lmax) | 500 kg |
| B-70 | 686 kg | CT-03 | **550 kg** (Supp 46, 46.5.2) | 450 kg → 113 + 450 = 563 kg | 550 kg (Lmax) | 550 kg |
| M-120 («M-120+») | 1365 kg | CT-02 | **794 kg** (Supp 39, 39.5.2) | 581 kg → 168 + 581 = **749 kg** | **749 kg** (Korb-Zuladung) | 794 kg; Ampel prüft zusätzlich die Zuladung |
| M-130 | 1365 kg | CT-02 | **807 kg** (Supp 39, 39.5.2) | 581 kg → 173 + 581 = **754 kg** | **754 kg** (Korb-Zuladung) | 807 kg; Ampel prüft zusätzlich die Zuladung |
| M-145 | 1436 kg | (kein Tekno) | – | – | 1436 kg (FM04 5.5) | unverändert, «bitte prüfen» |

Leermasse Blaser = Hülle + Korb + Brenner: B-55 45 + 38 + 15 kg, B-70 60 + 38 + 15 kg, M-120 95 + 49 + 24 kg, M-130 100 + 49 + 24 kg. Kleinmaterial (10 kg), Flaschen, Insassen und Gepäck zählen zur Korb-Zuladung.

**Bei M-120 und M-130 greift die Korb-Zuladung von CT-02 (581 kg) vor der Lmax.** Die App prüft beides und zeigt die tiefere Grenze als rote Zeile mit Quelle.

## Alle Tekno-Kombinationen laut Handbuch

| Hülle | CT-01: Pv / Lmax | CT-02: Pv / Lmax | CT-03: Pv / Lmax | reduzierte MTOM | Hülle typisch | Hüllen-MTOM |
|---|---|---|---|---|---|---|
| B-55 (1549 m³) | 90 / 491 kg | 104 / 500 kg | 93 / 500 kg | 475 kg | 43 kg (Blaser: 45) | keine eigene (Supp 46) |
| B-70 (1982 m³) | 97 / 498 kg | 111 / 600 kg | 100 / 550 kg | 575 kg | 50 kg (Blaser: 60) | keine eigene (Supp 46) |
| M-120 (3400 m³) | nicht zulässig | 193 / 794 kg | 175 / 619 kg | 1140 kg | nicht angegeben (Blaser: 95) | 1173 kg (FM04 5.5) |
| M-130 (3680 m³) | nicht zulässig | 206 / 807 kg | 188 / 632 kg | 1235 kg | nicht angegeben (Blaser: 100) | 1365 kg (FM04 5.5) |
| M-145 (4105 m³) | – | – | – | 1378 kg | – | 1436 kg (FM04 5.5) |

Pv = Leermasse ohne Flaschen (Richtwert). Supp 46: 46.5.2, 46.5.6, 46.6.3. Supp 39: 39.5.2. FM04: 5.5/5.6 (S. 5.8).

| Korb | Leermasse (39.6.3) | Max Load (39.D) | Insassen (39.D): Flaschen innen → Personen |
|---|---|---|---|
| CT-01 | 35 kg | 401 kg | bis 4 → 1 · bis 2 → 2 · 0 innen (2 oder 4 aussen) → 3 |
| CT-02 | 49 kg | 581 kg | bis 4 → 2 · bis 3 → 3 · bis 1 innen (2 oder 4 aussen) → 4 |
| CT-03 | 38 kg | 450 kg | bis 4 → 1 · bis 2 → 2 · 0 innen (2 oder 4 aussen) → 3 |

Aussen nur M-20, M-20D, M-30, M-30D oder Worthington (39.2.13), mit optionaler Halterung. Die App kennt die Halterung nicht; mehr Personen, als bei «alle Flaschen innen» erlaubt, meldet sie als «nur mit Flaschen aussen (Halterung) zulässig».

## Brenner

- Tekno: MK-21 und BMK-008 einfach mit allen drei Körben; Doppelbrenner (MK-21, BMK-008, MK-32) nur mit CT-02 und CT-03 (39.5.4).
- Hülle (FM04 5.4, S. 5.6, Rev. 27): **M-120 mit BMK-008 einfach zulässig, M-130 nicht.** Beide mit BMK-008 doppelt und MK-32 doppelt.
- B-55/B-70: BMK-008 einfach ist Standard (46.5.4).
- Gewichte: MK-32 doppelt 24 kg, BMK-008 einfach 15 kg sind Angaben Blaser. BMK-008 doppelt: kein Gewicht vorhanden – **offene Frage**, darum nicht angeboten.

## Migration

Gespeicherte Kopien der alten Vorlage (Volumen und Höchstmasse 686/1365 kg unverändert) und eigene Änderungen der Höchstmasse an der Vorlage werden nicht überschrieben. Die App zeigt beim Öffnen und im Reiter Tragkraft «Höchstmasse laut Handbuch für eure Korb-Kombination: … kg – übernehmen». Bis zur Bestätigung rechnet die Ampel mit dem tieferen Wert.

## Offene Fragen

1. **«M-120+»**: Eine Variante M-120+ (rund 10 % grösser) kommt in FM04 Rev. 30 und den Supplements 38/39/46 nicht vor. Gebraucht werden: genaue Typbezeichnung der Hülle laut Lufttüchtigkeitsdokumenten (Kennblatt, Flughandbuch des Ballons), Volumen, MTOM und Lmax mit CT-02. Bis dahin rechnet die Vorlage vorsichtig mit M-120 (3400 m³, Lmax 794 kg).
2. Gewicht BMK-008 doppelt (falls an M-120/M-130 genutzt).
3. Haben die Tekno-Körbe die Halterung für Aussenflaschen? Davon hängt die zulässige Insassenzahl ab.
4. M-145: welcher Korb, welches Hüllengewicht?
5. Hüllengewichte B-55/B-70: Blaser 45/60 kg, Handbuch typisch 43/50 kg – eigener Wägebericht?
