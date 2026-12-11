# Live-Fahrt – Ablauf (Kurzfassung)

Ein Ablauf, ein Begriff: **die Fahrt**. Nur für Konten mit Haken «Fahrt verfolgen» in der Verwaltung, dazu Link-Besucher je Fahrt.

1. **Planen** – Fahrt rechnen, optional speichern (wie bisher).
2. **Starten** – mit Plan: «Fahrt starten» im Fahrtdetail oder in «Meine Fahrten» (1 Tipp). Ohne Plan: Reiter *Live-Cockpit* → «Live starten» (2 Tipps). Beides öffnet das Cockpit, das sofort sendet.
3. **Senden** – das Cockpit (Handy an Bord) ist die einzige Quelle: Punkte alle 15 s, Analyse (Plan, ICON/ECMWF/GFS, Strasi, Soll/Ist, Wind) alle 3 min. Ohne Netz wird nachgereicht.
4. **Verfolgen** – Liste mit einer Zeile je Fahrt (Pilot, Ballonart, Höhe, Fahrt, Kurs, Vario, Zeit seit letztem Punkt); ein Tipp öffnet das Fenster mit allen Daten. Sortiert nach Pilot. Favoriten ☆: Nachricht einmal je Fahrt, wenn der Pilot live geht. – alle Freigeschalteten sehen die Fahrt sofort (eine Ansicht: `track.html`, «Fahrt verfolgen» öffnet direkt die laufende Fahrt) mit Pilot (Vorname, Initial) und Ballonart; der Reiter Live-Cockpit leuchtet rot, solange eine Fahrt live ist. Wer Piloten markiert, bekommt eine Push-Nachricht, wenn sie live gehen (Web Push; iPhone nur mit App auf dem Home-Bildschirm, iOS ≥ 16.4).
5. **Teilen** – «Link kopieren»: Ansichts-Link für Dritte ohne Konto, gleiche Ansicht, nur lesend, nur diese Fahrt. Widerrufbar, verfällt mit der Fahrt.
6. **Beenden & Lernen** – «Fahrt beenden» oder Aufzeichnung stoppen (beendet beides). Die Fahrt geht ins Fahrtenbuch des Piloten (alle Punkte, ohne Ablauf, höchstens 200), wird mit der echten Spur nachgerechnet (Gerät, sonst GitHub-Lauf) und der Pilot bekommt eine Zusammenfassung per E-Mail. Strasi lernt laufend mit (Live-Gewichte im Mischfeld) und aktualisiert alle 10 min einen Lerneintrag (`nach:<Sender>:live<Fahrt>`, nie addiert); `tools/learn.js` lernt daraus wöchentlich – auch bei abgebrochener Fahrt.

```
 Handy an Bord ──Punkte + Analyse──▶ Server ──▶ Freigeschaltete Konten: alle Fahrten, alles sehen
 (Cockpit sendet)                    (30 Tage) ──▶ Link-Besucher: nur diese Fahrt, alles sehen, nur lesen
                                        └──▶ Lerneintrag → Strasi-Modell (wöchentlich)
```

| | Heissluft | Gasballon |
|---|---|---|
| Kacheln | ohne Ballast; Gasvorrat/Hülle nur wenn gesendet | Restballast, Abwürfe, Ballastprofil |
| Landeerkennung | 3 min still, < 100 m, < 15 m Höhe | 5 min still, < 150 m, < 20 m Höhe |
| «in der Luft» ab | 60 m über Start | 100 m über Start |
| Rechnung ohne Plan | Weitfahrt (Heissluft, bis Sonnenuntergang) | Gasballon-Rechnung (Ballast, 24 h) |
| Strasi-Gewichte | eigene, sobald genug Daten | eigene, sobald genug Daten |

Datenschutz: Positionen sind persönliche Daten. Mitsehen können alle freigeschalteten Konten und alle mit Ansichts-Link (alle Infos dieser einen Fahrt). Beendete Fahrten liegen im Fahrtenbuch des Piloten; er kann sie jederzeit löschen und den Link widerrufen. Nicht beendete Fahrten werden 30 Tage nach der Landung gelöscht. Beim Löschen der Fahrt oder des Kontos geht alles weg; der Lerneintrag bleibt nur als anonyme Vergleichswerte.

## Erweitert: Fremdgeräte (Geräte-Token)

Statt des Handys kann ein anderes Gerät senden (Token: Fenster der Fahrt › «Fahrt verwalten» › «Erweitert» › «Neues Token», nur einmal sichtbar).

- `POST <deine-Adresse>/api/track/ingest`, Kopf `Authorization: Bearer <Token>` (oder `X-BM-Token`)
- Körper JSON: ein Punkt, eine Liste oder `{ "points": [...] }` mit `seq`, `timestamp` (s oder ms), `latitude`, `longitude`, `altitude`, `speed_kmh`, `course`, `satellites`, `accuracy`, `vario_ms`, `temperature`, `pressure`, `humidity`, `battery`; Gas: `remaining_kg`, `drop_kg`; Heissluft: `fuel_pct`, `envelope_c`; `event` (z. B. `landing`)
- OsmAnd/Traccar: `<deine-Adresse>/api/track/ingest?id=<Token>&lat=…&lon=…&timestamp=…&altitude=…&speed=…` (speed in Knoten)
- Grenzen: 96 KB und 600 Punkte je Sendung, höchstens alle 4 s; «Fahrt beenden» macht das Token ungültig.

## Skalierung

Kein Durchsuchen aller Konten oder Fahrten je Anfrage: Index der aktiven Fahrten (`tidx:act`), Fahrtenbuch je Pilot (`tidx:book:<Konto>`), Namensindex der freigeschalteten Konten (`pidx`, Suche mit höchstens 8 Treffern), Favoriten-Index je Pilot (`fol:<Konto>`). Bekannte Grenzen: der Namensindex ist ein Schlüssel (bis einige 10 000 Konten gut), die Kontenliste in der Verwaltung lädt alle Konten (nur Admin), das Konto-Löschen durchsucht die Fahrten.
