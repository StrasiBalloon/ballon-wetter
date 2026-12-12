# Daten fehlen – bitte liefern

Herstellervorlagen für Ballone, Hüllen, Körbe, Brenner und Flaschen kommen nur mit **belegten** Werten in die App. Belegt heisst: Herstellerunterlage (Flughandbuch, Datenblatt, Type Certificate Data Sheet) mit Titel, Ausgabe und Datum.

Aus der Arbeitsumgebung konnte ich keine Herstellerunterlagen prüfen. Deshalb gibt es heute nur zwei Vorlagen:

- **«eigene Werte»** für alle Nutzer
- **«Blaser Ballooning Team»** für Team- und Admin-Konten (die bisherige Tabelle mit den eigenen Gewichten von Blaser)

## Benötigt je Hersteller (Ultramagic, Cameron, Lindstrand, Kubicek, weitere)

| Bauteil | Werte | Quelle (Dokument, Ausgabe, Datum) |
|---|---|---|
| Hülle | Typ, Volumen (m³ bzw. ft³), Standard-Leergewicht, maximale Abflugmasse (MTOM) | Flughandbuch / TCDS |
| Korb | Typ, Leergewicht | Datenblatt |
| Brenner | Typ (einfach/doppelt/dreifach), Gewicht | Datenblatt |
| Flaschen | Typ, Inhalt (l), Füllung Propan (kg), Leergewicht | Datenblatt |
| Gasverbrauch | Liter je Stunde nach Temperatur und Masse (für Hüllengrössen) | Flughandbuch |

## Heute in der App ohne Herstellerbeleg

- **Flaschenkatalog** (`fleet-tpl.js`, `CYL_TPL`): Schroeder VA 50/70, Worthington klein/gross, Ultramagic M20/M30/M40, Cameron 57/75/90 L, Kubicek King/Prince/Queen.
  - Die Werte stammen aus der bisherigen Blaser-Tabelle.
  - Die App zeigt den Hinweis «Werte laut Hersteller bzw. Vorlage – bitte mit dem eigenen Flughandbuch prüfen».
  - Bitte bestätigen oder Belege liefern.
- **Gasballon-Grössen** (`farcore.js`, `TOT`/`MAXM` je Grösse 280–1000 m³): Herkunft bitte belegen.
- **Gasverbrauch Heissluft** (`app.js`, `GASV`): Werte aus der Blaser-Tabelle, nur für M-120/B-70.

Liefere die Werte am besten als Tabelle mit Quelle je Zeile. Ich übernehme sie dann als Herstellervorlage mit Quelle und Stand.
