/* Ballon-Wetter – deine API-Schlüssel (nur für die ZIP-Version auf deinem Rechner)
   Trage die Schlüssel zwischen die Anführungszeichen ein und speichere die Datei.
   Danach die Seite neu laden. Leer lassen = nicht verwenden.

   firecrawl: Schlüssel von https://www.firecrawl.dev/app/api-keys  (beginnt mit "fc-")
              Ist das Guthaben aufgebraucht oder Firecrawl gestört, lädt die Seite die Wettermodelle
              automatisch direkt und kostenlos bei Open-Meteo (ICON-D2, ICON-EU, ECMWF, GFS).
   meteoblue: Schlüssel deines meteoblue-Kontos (für das Modell NEMS4 / Point+)

   ACHTUNG: Diese Datei enthält dann deine Schlüssel. Den Ordner bzw. die ZIP-Datei mit
   eingetragenen Schlüsseln nicht weitergeben und nicht ins Internet hochladen. */
window.BW_KEYS = {
  firecrawl: "",
  meteoblue: "",
  openmeteo: ""   // Open-Meteo-Abo-Schlüssel (customer-api), optional
};
