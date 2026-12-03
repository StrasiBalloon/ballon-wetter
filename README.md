# Blaser Ballooning – Wetter & Fahrtplanung

Planungshilfe für Heissluft- und Gasballonfahrten: Region Hasle-Rüegsau, Alpenüberquerung, Weit- und Nachtfahrt, Gasballon (Gladbeck, Burgkirchen, Augsburg, Bitterfeld-Wolfen).

Die Seite läuft komplett im Browser. Wetterdaten kommen direkt von Open-Meteo, Lufträume von openAIP (CC BY-NC), Kartendaten von Natural Earth, OpenStreetMap und GeoNames.

**Keine API-Schlüssel ins Repository!** `schluessel.js` bleibt leer; Schlüssel (z. B. meteoblue) werden in der Seite eingegeben und nur im eigenen Browser gespeichert.

Planungshilfe – die Entscheidung über jede Fahrt liegt beim verantwortlichen Piloten.


## Eigener Zwischenserver (Cloudflare Pages)

Der Ordner `functions/api` enthält einen kleinen Zwischenserver für Cloudflare Pages:

- `/api/get?url=…` holt Open-Meteo, meteoblue und die Messstationen von ballonfrieden.ch serverseitig,
  speichert sie für alle Nutzer zwischen (KV-Namespace mit der Bindung `CACHE`) und hängt Schlüssel aus den
  Umgebungsvariablen `OM_KEY` (Open-Meteo-Abo) und `MB_KEY` (meteoblue) an. Die Schlüssel stehen nie im Browser.
- `/api/ping` meldet dem Tool, dass der Zwischenserver da ist.

Auf GitHub Pages gibt es den Zwischenserver nicht; dort lädt das Tool die Daten direkt.

Adresse mit Zwischenserver: https://ballon-wetter.pages.dev/
