# Live-Fahrt – Ablauf (Kurzfassung)

Ein Ablauf, ein Begriff: **die Fahrt**. Nur für Konten mit Haken «Fahrt verfolgen» in der Verwaltung, dazu Link-Besucher je Fahrt.

1. **Planen** – Fahrt rechnen, optional speichern (wie bisher).
2. **Starten** – mit Plan: «Fahrt starten» im Fahrtdetail oder in «Meine Fahrten» (1 Tipp). Ohne Plan: Reiter *Live-Cockpit* → «Live starten» (2 Tipps). Beides öffnet das Cockpit, das sofort sendet.
3. **Senden** – das Cockpit (Handy an Bord) ist die einzige Quelle: Punkte alle 15 s, Analyse (Plan, ICON/ECMWF/GFS, Strasi, Soll/Ist, Wind) alle 3 min. Ohne Netz wird nachgereicht.
4. **Verfolgen** – alle Freigeschalteten sehen die Fahrt sofort (eine Ansicht: `track.html`, «Fahrt verfolgen» öffnet direkt die laufende Fahrt) mit Pilot (Vorname, Initial) und Ballonart; der Reiter Live-Cockpit leuchtet rot, solange eine Fahrt live ist. Wer Piloten markiert, bekommt eine Push-Nachricht, wenn sie live gehen (Web Push; iPhone nur mit App auf dem Home-Bildschirm, iOS ≥ 16.4).
5. **Teilen** – «Link kopieren»: Ansichts-Link für Dritte ohne Konto, gleiche Ansicht, nur lesend, nur diese Fahrt. Widerrufbar, verfällt mit der Fahrt.
6. **Beenden & Lernen** – «Fahrt beenden». Strasi lernt laufend mit (Live-Gewichte im Mischfeld) und aktualisiert alle 10 min einen Lerneintrag (`nach:<Sender>:live<Fahrt>`, nie addiert); `tools/learn.js` lernt daraus wöchentlich – auch bei abgebrochener Fahrt.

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

Datenschutz: Positionen sind persönliche Daten. Mitsehen können alle freigeschalteten Konten und alle mit Ansichts-Link (der Link zeigt alle Infos dieser einen Fahrt). Der Pilot kann den Link widerrufen und die Fahrt beenden oder löschen. Punkte werden 30 Tage nach der Landung gelöscht (ausser Archiv); beim Löschen des Kontos gehen die eigenen Fahrten mit.

Erweitert: Fremdgeräte senden mit Geräte-Token an `/api/track/ingest` (Felder siehe Live-Ansicht → Erweitert).
