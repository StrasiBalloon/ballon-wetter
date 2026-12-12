# Seilsonde (Core2 + ENV III)

Misst am Seil unter dem Korb Druck, Temperatur und Feuchte und schreibt sie zusammen mit GPS-Position und -Höhe jede Sekunde auf die SD-Karte.

**Aufbau:** ENV III an Port A des Core2 (Kabel zum Seil, Fühler in einer weissen, belüfteten Strahlungsschutzhülse, mind. 5 m unter dem Korb und weg vom Brenner). GPS-Modul wie im DAST Flight Display.

**Aufspielen:** `main.py` und `sonde_core.py` auf den Core2, in UIFlow2 «Download». Startet danach beim Einschalten von selbst und beginnt mit der Aufzeichnung, sobald die GPS-Zeit da ist.

**Datei:** `/sd/SONDE/sonde_JJJJMMTT_HHMMSS.csv` mit den Spalten `ts` (UTC-Sekunden), `lat`, `lon`, `alt` (GPS, m MSL), `sat`, `p` (hPa), `t` (°C), `rh` (%). Ohne GPS-Fix bleiben `lat/lon/alt` leer.

**Auswerten:** Balloon Manager → Einstellungen → Seilsonde (nur Admin) → Datei laden → Auswerten.

**Test am Rechner:** `python3 tools/seilsonde/test_seilsonde.py` (bildet den Core2 nach und prüft, dass `sonde.js` die Datei liest).
