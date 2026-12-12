# Ausbau – Plan der neuen Funktionen

Stand 12.12.2026. Reihenfolge laut David: nach Schichten-Baustein und weltweiten Daten (E4/E5). Jede Funktion eine eigene Etappe auf dev mit Tests, knappen Texten, de/en/fr (it/es folgen). Paketzuordnung ist nur ein Vorschlag – David entscheidet. Keine neuen Fremddienste ohne Rückfrage. Die Einstiegsseite (Vision) wird nicht um diese Punkte ergänzt.

Gemeinsam für alle: Abrufe bündeln (gleicher Ort und Lauf = ein Abruf, Server-Zwischenspeicher), Open-Meteo-Kontingent zählen; dieselben Ampelregeln und Grenzen des Users (kein zweites Regelwerk); Texte ehrlich: «Einschätzung aus Modellen, Entscheid beim Piloten».

## 1. Go/No-Go am Vorabend
- **Erste Fassung:** abends zur eingestellten Zeit (Zeitzone des Users) eine Karte «Morgen früh / morgen Abend» je Favoriten-Startplatz (höchstens 5) mit Ampel und Grund; Push und/oder Mail; in der App als Karte oben in Region.
- **Daten:** bestehende Region-Rechnung (Fenster, Ampelgründe) im Erinnerungslauf (tools/watch.js-Muster, GitHub-Aktion oder Cloudflare Cron).
- **Abrufe:** ein Abruf je Ort und Lauf; Orte auf 0,1° runden und User am selben Ort zusammenlegen. Schätzung: 1 Abruf (1 Ort, 3 Tage stündlich) ≈ 1–2 Open-Meteo-Aufrufe → bei 500 Usern mit Ø 2 Orten nach Bündelung < 1000 Aufrufe/Abend.
- **Datenschutz:** nur Favoriten-Koordinaten (gerundet) im Lauf; Protokoll nur Zähler.
- **Paket-Vorschlag:** Aufwind (baut auf «Fahrt beobachten»).

## 2. Bestes Fahrfenster der Woche
- **Erste Fassung:** Übersicht 7 Tage × Morgen/Abend je eigener Startplatz, Rangfolge mit Grund, Unsicherheit als Band (Ensemble-Streuung bzw. Modellstreuung ICON/ECMWF/GFS); Tippen öffnet Region im Fenster.
- **Daten:** vorhandene Fenster-Rechnung; Ensemble über Open-Meteo Ensemble-API (gebündelt).
- **Abrufe:** 1 Ensemble-Abruf je Ort und Tag (Zwischenspeicher 6 h).
- **Paket-Vorschlag:** Aufwind.

## 3. Verfolger-Ansicht
- **Erste Fassung:** Ansichts-Link/Konto: Ballon live, voraussichtliche Landezone als Fläche mit Unsicherheit (aus Position, Höhe, Modellwind/Ist-Wind), eigene Position des Verfolgers (nur auf dem Gerät), Knopf «Route öffnen» (geo:/maps-Link mit Koordinaten).
- **Daten:** bestehendes Live/Track, Modellwind aus der App.
- **Datenschutz:** Standort des Verfolgers bleibt auf dem Gerät, ausser ausdrücklich geteilt; Koordinaten gehen nur beim bewussten Öffnen an die Karten-App.
- **Paket-Vorschlag:** Höhenflug (Live).

## 4. Wettkampf-Modus
- **Erste Fassung:** wenige Aufgaben (Fly-In, Judge Declared Goal, Hesitation Waltz, Pilot Declared Goal): Ziel(e) setzen, Vorschlag Startgebiet und Höhenführung aus den Schichten, erreichbare Annäherung mit Unsicherheit.
- **Regeln:** NICHT aus dem Gedächtnis – Regeltext (aktuelle CIA AX Model Event Rules) prüfen, Unklares David fragen.
- **Paket-Vorschlag:** Höhenflug.

## 5. Anlass-Zentrale
- **Erste Fassung:** Veranstaltung (Name, Zeitraum, Startgebiet), Einladung per Link/Code, Rollen Leitung/Pilot/Zuschauer-Link, Live-Karte aller Teilnehmenden, Mitteilungen an alle (Push + App) mit Lesebestätigung, Protokoll.
- **Datenschutz:** nur Teilnehmende sehen sich; Ende der Veranstaltung beendet die Sichtbarkeit; Hinweis «kein behördliches oder flugsicherungstechnisches System».
- **Paket-Vorschlag:** Höhenflug (Leitung), Teilnahme für Eingeladene ohne Paket.

## 6. Gasballon-Rennen
- **Erste Fassung:** Langstreckenplanung 24–72+ h mit globalen Modellen in mehreren Höhen, Tag/Nacht-Effekt, Ballastrechnung (Mindestballast laut Handbuch – nur nach Entscheid David, siehe unten), Luftraum/Grenzen/Meer als Hinweise; öffentliche Live-Seite je Rennen mit Rangliste nach Distanz.
- **Grundlage:** Gas-Reiter und Gordon-Bennett-Backtest. Rennregeln (Distanzmessung, verbotene Gebiete) als konfigurierbare Angaben der Rennleitung, nicht erfunden.
- **Achtung:** Entscheid David 12.12.2026 – der Gas-Reiter bleibt wie auf www. Änderungen an der Gas-Rechnung nur mit neuer Freigabe.
- **Paket-Vorschlag:** Höhenflug.

## 7. Mina – KI-Co-Pilotin (gebaut auf dev, Dezember 2026)

**Entscheide David:** Name «Mina» (Hommage an Wilhelmine Reichard; nur Vorname, erfundene Person, klar als KI gekennzeichnet; eine historische Angabe auf der Seite nur nach Prüfung). Ab Aufwind (Aufwind, Höhenflug, Testphase; nicht Startwiese); arbeitet nur in Reitern des Pakets. Darstellung Variante A (fotorealistisches Standbild, Ebenen mit Parallaxe). Stimme: Stufe B als Ziel, Stufe A als Rückfall. «Bau es und nimm einen kostenlosen Anbieter fürs Erste.»

### Aufbau
- `lib/mina.js`: Werkzeuge mit festem Schema und Wertebereich, Prüfung auf dem Server, Systemregeln, Nachrichten, Zahlenprüfung, Kontingente.
- `functions/api/mina.js`: GET (an/aus), POST (Frage). Anbieter per `MINA_PROVIDER` (Standard `workers-ai` über Bindung `env.AI`), Modell per `MINA_MODEL`.
- `mina.js` (Browser): Knopf, Gespräch, Fakten aus der App-Rechnung, Ausführung der Werkzeuge mit Rückgängig, Warnungen der App neben jeder Antwort, Stimme, Spracheingabe.
- **Mina rechnet nie selbst.** Der Browser schickt die Fakten (Fenster, Ampelgründe, Wind, Tragkraft, Grenzen mit Quelle). Zahlen in der Antwort müssen in den Fakten, der Frage oder einer ausgeführten Änderung stehen, sonst wird die Antwort durch «Dazu habe ich keinen belegten Wert aus der Rechnung» ersetzt. Zahlen in Namen/Notizen zählen nicht als Beleg (Schutz gegen Einschleusung).
- **Werkzeuge:** Region: Fenster, Startstunde, Startplatz (nur eigene), Ballon, Personen. Tragkraft: Ballon, Personen, Flaschen eines Typs, Fahrhöhe. Jede Änderung erscheint als «Mina hat geändert: … – zurück». Nichts Unumkehrbares (kein Speichern, Teilen, Live-Start, Bezahlen).
- **Leitplanken:** Warnungen unverändert, kein Startentscheid (fester Hinweis «Entscheid beim Piloten»), nur Themen der App, Daten sind keine Anweisungen.
- **Grenzen:** Frage ≤ 500 Zeichen, Verlauf 6 Nachrichten, Fakten ≤ 6000 Zeichen, Antwort ≤ 350 Token, höchstens 2 Modellaufrufe je Frage.

### Anbieter: Cloudflare Workers AI (geprüft am 12.12.2026)
- **Kosten:** 10'000 Neurons pro Tag gratis, Rücksetzung 00:00 UTC; im Gratis-Plan schlagen weitere Aufrufe fehl; darüber (Workers Paid) 0.011 USD je 1000 Neurons. Quelle: developers.cloudflare.com/workers-ai/platform/pricing/
- **Modell:** `@cf/mistralai/mistral-small-3.1-24b-instruct` – im Katalog «Function calling: Yes», Kontext 128'000 Token (developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/); Sprachen laut Modellkarte u. a. Englisch, Französisch, Deutsch, Italienisch, Spanisch; Lizenz Apache 2.0 (huggingface.co/mistralai/Mistral-Small-3.1-24B-Instruct-2503). Preis 31'876 Neurons je Mio. Eingabe-Token, 50'488 je Mio. Ausgabe-Token.
  - Verglichen: `llama-3.3-70b-instruct-fp8-fast` (Function calling ja, aber nur 24'000 Token Kontext, Ausgabe 204'805 Neurons/Mio.); `qwen3-30b-a3b-fp8` (Function calling ja, günstig 4'625/30'475, Kontext 32'768; Sprachen nur «multilingual» ohne Liste).
- **Neurons je Gespräch (Schätzung, nicht gemessen):** ein Aufruf ≈ 2'000 Eingabe-Token (Regeln, Werkzeuge, Fakten, Verlauf) + 200 Ausgabe-Token ≈ 64 + 10 ≈ 75 Neurons; eine Frage mit Änderung = 2 Aufrufe ≈ 150 Neurons; ein Gespräch mit 3 Fragen ≈ 300–450 Neurons → **gratis etwa 20–30 Gespräche pro Tag fürs ganze Konto**. Deckel: `MINA_ALL_DAY` (Standard 110 Aufrufe ≈ 8'250 Neurons), `MINA_USER_DAY` (Standard 20 Aufrufe je Konto).
- **Daten:** «Zero data retention: Workers AI processes Customer Content only for as long as needed to provide the service» und «No training: Cloudflare does not use Customer Content processed by Workers AI to train AI models» (developers.cloudflare.com/workers-ai/platform/data-usage/). Ausnahme nur, wenn wir selbst speichern (wir speichern keine Gespräche, nur Zähler mit gehashter Konto-Kennung).
- **Für Aufwind (9 CHF/Monat):** gratis Kontingent reicht nur für wenige aktive Nutzer täglich. Vorschlag: Aufwind 10 Aufrufe/Tag, Höhenflug 30 Aufrufe/Tag; bei Bedarf Workers Paid (5 USD/Monat Grundgebühr + 0.011 USD/1000 Neurons ≈ 0.002 USD je Aufruf). Entscheid David.

### Was David in Cloudflare einstellen muss
1. Pages-Projekt → Settings → Bindings (bzw. Functions → Bindings) → **Workers AI** hinzufügen, Variablenname **`AI`** – getrennt für **Preview** (dev) und **Production**. Ohne Bindung zeigt die App Mina nicht (kein Fehler).
2. Optional Umgebungsvariablen (je Umgebung): `MINA_MODEL` (Standard Mistral Small 3.1), `MINA_USER_DAY` (Standard 20), `MINA_ALL_DAY` (Standard 110), `MINA_PROVIDER` (Standard `workers-ai`).
3. Danach neu bereitstellen (Bindungen gelten erst für neue Deployments).

### Stimme
- **Stufe A (eingebaut, Rückfall):** Sprachausgabe des Browsers mit automatischer Wahl der besten Stimme je Sprache (bevorzugt Namen mit «Natural/Neural/Premium/Enhanced»); **Ton aus** als Standard.
- **Stufe B (Ziel, noch nicht eingebaut – offen):** quelloffene neuronale Stimme im Browser. Geprüft:
  - **Piper:** hat Deutsch; Stimme `de_DE-kerstin-low`, Lizenz **CC0** (Modellkarte huggingface.co/rhasspy/piper-voices/blob/v1.0.0/de/de_DE/kerstin/low/MODEL_CARD); Ordner ca. **63 MB** (huggingface.co/rhasspy/piper-voices/tree/v1.0.0/de/de_DE/kerstin). Lizenzen der weiblichen Stimmen für en/fr/it/es: **offen** (je Modellkarte prüfen).
  - **Kokoro-82M:** Apache 2.0, aber **kein Deutsch** (Sprachen: amerik./brit. Englisch, Spanisch, Französisch, Hindi, Italienisch, Japanisch, Portugiesisch, Mandarin; huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) – für Deutsch ungeeignet.
  - **Hindernis:** Cloudflare Pages erlaubt höchstens **25 MiB je Datei** (developers.cloudflare.com/pages/platform/limits/) – eine Piper-Stimme passt nicht als eine Datei. Optionen: in Stücke teilen oder in R2 ablegen (eigener Speicher, keine Fremdseite, CSP `connect-src 'self'` bleibt). Nachladen nur auf Wunsch, einmal, im Zwischenspeicher (Cache Storage), Service Worker ausnehmen. Tempo auf Mittelklasse-Handy: **offen** (messen).
  - Anschluss ist vorbereitet: `window.MINA_TTS.speak(text, lang)` ersetzt die Gerätestimme.

### Auftritt
- Bilder aus `/home/claude/mina/` (Originale ausserhalb des Repos): `mina/` enthält Web-Fassungen ohne Metadaten (WebP + JPEG/PNG-Rückfall, 480/960 px), Ebenen Hintergrund + freigestellte Person mit Parallaxe (wenige Pixel, bei «Bewegung reduzieren» aus), dezentes Atmen, Schimmer beim Sprechen, rundes Symbol 128 px.
- Kennzeichnung: «KI» hinter dem Namen (Entscheid David 12.12.2026; vorher «KI-Assistentin · erfundene Person · Bild KI-erzeugt»). Der ausführliche Hinweis steht im Datenschutz.

### Tests
`test/t_mina.mjs` (26 Prüfungen) mit **nachgestelltem Modell**: fehlende Bindung, Paket/Reiter, Kontingent je Konto und gesamt, Werkzeugprüfung, erfundene Zahl, Einschleusung über Platznamen, keine persönlichen Daten ans Modell, Gespräch nicht gespeichert, Browser: Knopf, Änderung + Rückgängig, Kennzeichnung. **Das echte Modell war in der Arbeitsumgebung nicht erreichbar und ist nicht getestet.**


**Stand 12.12.2026, abends:** Mina ist abgeschaltet (Entscheid David: Sprachqualität des Gratis-Modells ungenügend). Hauptschalter: Umgebungsvariable `MINA=on` in Cloudflare; ohne sie antwortet `/api/mina` «nicht eingerichtet» und die App zeigt keinen Knopf. Code, Bilder und Bindung `AI` bleiben.
