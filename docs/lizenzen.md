# Lizenzstand der Datenquellen

Stand 17.12.2026. Keine Rechtsberatung. Angaben des Eigentümers vom 12.12.2026 sind als solche gekennzeichnet. Alles andere stammt aus dem Code und den Dokumenten dieses Repositorys. Was dort nicht steht, ist als «offen» markiert. Schlüssel und Adressen stehen nie im Repository.

## 1. Angaben des Eigentümers (12.12.2026)

| Quelle | Stand |
|---|---|
| Open-Meteo | Kommerzieller Standard-Plan vorhanden. Der Schlüssel liegt als Geheimnis beim Server (Variable `OM_KEY`), nie im Repository. |
| openAIP | Anfrage gestellt, Freigabe zum Weitermachen erhalten. Lizenz CC BY-NC 4.0 mit Erlaubnis, die Daten in einer bezahlten App mitzuliefern, solange nicht ausschliesslich openAIP-Daten verkauft werden. Quellenangabe sichtbar halten. Die Quelle muss austauschbar bleiben. Die schriftliche Bestätigung bewahrt der Eigentümer auf, sie liegt nicht im Repository. |

Offen: Plan-Name, Laufzeit und Abrufgrenzen des Open-Meteo-Plans sowie der genaue Wortlaut der openAIP-Bestätigung sind im Repository nicht dokumentiert.

## 2. Äussere Datenquellen im Code

| Quelle | Zweck | Wo | Server-Variablen (nur Namen) |
|---|---|---|---|
| Open-Meteo (Prognose, Ensemble, Gelände, Ortssuche, Modell-Status, historische Prognosen) | Wind, Wetter, Gelände, Geokodierung, Wetterarchiv | Browser über `/api/get` (`app.js`, `far.js`, `alps.js`, `synop.js`, `wxmap.js`, `site.js`, `profil-sites.js`); Server `functions/api/get.js`; Archiv `tools/wxarch.js`, `tools/headless.js` | `OM_KEY` (Server und GitHub-Läufe) |
| meteoblue | Zusatzmodell Schweiz | `/api/get`, Hostliste in `functions/_middleware.js` | `MB_KEY` |
| ballonfrieden.ch | Messstationen (MeteoSchweiz, DWD, GeoSphere, Météo-France, Südtirol) | `app.js` (Abschnitt Messstationen), über `/api/get` | keine |
| aviationweather.gov | METAR und TAF | `metar.js`, `stationen.js` (Register «Stationen» weltweit), über `/api/get` | keine |
| SondeHub (api.v2.sondehub.org) | Radiosonden Europas: Wind und Temperatur je Höhe für das Strasi-Modell | `tools/strasihoehe.js` (Lauf `strasi-wetter.yml`, höchstens vier Listenabrufe am Tag, jede Sonde einmal); Hinweis unter dem Vertikalschnitt | keine; CC BY-SA 2.0. SondeHub bittet, die Schnittstelle nicht laufend abzufragen |
| DWD MOSMIX (opendata.dwd.de) | stationsgenaue Vorhersage als weiteres Vergleichsmodell für das Strasi-Archiv | `tools/eich/sammeln.py`, einmal am Tag | GeoNutzV: Nutzung frei mit Quellenangabe «Deutscher Wetterdienst» |
| adsb.lol (api.adsb.lol) | Wind aus Flugzeugmeldungen, gemittelt je Gebiet und Höhenstufe, für das Strasi-Modell; einzelne Flugzeuge werden nicht gespeichert | `tools/strasihoehe.js`; Hinweis unter dem Vertikalschnitt | keine; Datenbank ODbL 1.0 |
| MeteoSchweiz Open Data (SwissMetNet, data.geo.admin.ch) | 10-min-Messwerte der Schweiz als Ergänzung/Rückfall zu ballonfrieden.ch | `stationen.js`, über `/api/get` (nur Stationsliste und `*_t_now.csv`) | keine; kostenlos, kommerzielle Nutzung erlaubt, Pflicht-Quellenangabe «Quelle: MeteoSchweiz» (steht unter der Stationstabelle und in `agb.html`) |
| openAIP | Lufträume (CH, IT, AT, Europa für Gas) | `airspace.json`, `airspace_eu.json`, erzeugt von `tools/luftraum.js` (Lauf `luftraum.yml`, täglich); Parser `oa.js`. Der Browser lädt keine Live-Daten von openAIP. | keine |
| OpenStreetMap über Overpass | Landnutzung für den Landeraum | `land.js`, über `/api/get` (Abfrage wird serverseitig gebaut, `lib/getlist.js`) | keine |
| Kartenkacheln (OpenTopoMap, OpenStreetMap, swisstopo, EOX Sentinel-2) | Hintergrundkarte; Standard «Automatisch»: swisstopo in der Schweiz (Umriss: Ring der Schweiz aus `luftraum/laender.json`, Natural Earth, gemeinfrei), sonst MapTiler | `map.js` (`TILE`, `CHR`), direkt vom Browser | keine |
| MapTiler Cloud (Plan «Flex», kommerziell, Angabe des Eigentümers 16.12.2026): Outdoor hell/dunkel (`outdoor-v4`, `outdoor-v4-dark`), Satellit (`satellite-v4`), Rasterkacheln 256 px | Standard-Grundkarte, wenn ein Schlüssel hinterlegt ist | `map.js` (`TILE.mt`, `TILE.mtsat`), direkt vom Browser; Schlüssel nur für Angemeldete über `functions/api/maptiler.js`, im MapTiler-Konto auf die eigenen Domains beschränkt. Pflicht-Hinweis «© MapTiler © OpenStreetMap contributors» mit Links (docs.maptiler.com, «Map attribution»); Logo bei bezahltem Plan nicht nötig | `MAPTILER_KEY` |
| RainViewer | Regenradar | `wxmap.js`, direkt vom Browser | keine |
| Natural Earth, OSM-Auszug, Relief (Copernicus DEM über Open-Meteo) | eingebaute Karten- und Geländedaten | `basemap*.json`, `lib/widgeteu.js` (Europa fürs Widget, 1:50m), `tools/europakarte.json` (Küsten und Landesgrenzen Europas fürs Fahrt-PDF, 1:50m), `dashwelt.js` (Weltkarte im Admin-Dashboard, 1:110m, tools/dashwelt.js), `dashorte.js` (Städtenamen dazu, 1:10m populated places, tools/dashorte.js), `dem*.json`, `osm_ch.json`, `land.json` | keine |
| Copernicus DEM GLO-30, öffentliche Kacheln auf AWS Open Data (Bucket `copernicus-dem-30m`, ohne Schlüssel; Beschreibung: registry.opendata.aws/copernicus-dem, copernicus-dem-30m.s3.amazonaws.com/readme.html) | feines Alpen-Gelände (Entscheid 13.12.2026) | `dem_alpen/*.json` (tools/alpen-gelaende.js, Lauf «Alpen-Gelände») | Quellenangabe nach Copernicus-DEM-Lizenz (verändertes Produkt): «produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved» und «The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30»; Gipfelhöhen «© OpenStreetMap-Mitwirkende (ODbL)» (Overpass, natural=peak). Steht in `agb.html` (Datenquellen), `impressum.html`, `datenschutz.html` (en/fr) und in `dem_alpen/index.json` (src). Lizenztext: https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf – der Eigentümer soll den Wortlaut selbst lesen (hier nur übernommen, nicht geprüft). |
| Copernicus DEM GLO-90, AWS Open Data (Bucket `copernicus-dem-90m`) | Bergschatten und Höhenlinien der Karte | `berge/`, erzeugt von `tools/berge.js`; nur Anzeige, Quelle im Kartenfuss («Relief: Copernicus DEM») | wie GLO-30: Nutzung frei mit Quellenangabe |
| viewfinderpanoramas.org (Jonathan de Ferranti): HGT-Höhendaten, Alpen und Pyrenäen 1" (~30 m), Europa 3" (~90 m), Blätter von den Abdeckungskarten (`dem1/<Blatt>.zip`, `dem3/<Blatt>.zip`) | feines Gelände unter dem Fahrweg, Korridor-Hülle und Geländeprüfung der Sicherheit (17.12.2026) | Pakete als Anhänge der GitHub-Veröffentlichung `gelaende-v1` (tools/dem-vfp.js, Lauf «Gelände viewfinderpanoramas»), Verzeichnis `dem_vfp/index.json`, Abruf über `functions/api/dem/[[p]].js`, Laden `demv.js` | keine (optional `DEM_BASE` für eine andere Ablage). **Erlaubnis:** Jonathan de Ferranti hat die Nutzung der Höhendaten in Balloon Manager erlaubt (laut David Strasmann, 17.12.2026; die Original-Mail liegt bei David, nicht im Repository). Quellenangabe Pflicht: «Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti)» mit Link – steht in der Legende des Vertikalprofils (mit feinem Gelände), im Kartenfuss (`map.js`), in `agb.html` und `impressum.html`. |
| Alpenkarte im Widget-Bild | Relief, Orte, Flüsse, Strassen | `lib/widgetalp.js` aus `dem_alpen/` (Copernicus DEM), `basemap_eu.json` (Natural Earth, GeoNames CC BY 4.0), erzeugt von `tools/widgetalp.js` | wie die Quellen |
| DABS (skyguide, Tagesbulletin) | Sperrgebiete CH | `dabs.json`, erzeugt von `tools/dabs.js` (Lauf `dabs.yml`) | keine |
| Resend, PayPal, Cloudflare (KV, KI) | keine Wetterdaten: Mails, Zahlung, Betrieb | `lib/`, `functions/api/` | `RESEND_KEY`, `MAIL_FROM`, `PAYPAL_*`, `CACHE`, `AI` u. a. |

Weitere Server-Variablen stehen in `functions/` und `lib/` (Sitzung, Zahlung, Mails, Grenzen). Sie betreffen keine Datenquelle und werden hier nicht einzeln aufgeführt.

Offen: Lizenz und Nutzungsbedingungen von ballonfrieden.ch, aviationweather.gov, RainViewer, EOX, swisstopo, OpenTopoMap und des DABS sind weder im Code noch in `docs/` festgehalten. Ob die Nutzung der Kachel- und Radardienste in einer bezahlten App zulässig ist, wurde nicht geprüft.

## 3. Wo der Quellenhinweis in der App sichtbar ist

- `map.js` (Kartenfuss, Zeile mit «© OpenStreetMap-Mitwirkende (ODbL) · Natural Earth · Relief: Open-Meteo (ICON-Modellgelände, Copernicus DEM) · Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti) · Luftraum: openAIP (CC BY-NC 4.0)»).
- `far.js` (Legende des Vertikalprofils, sobald feines Gelände geladen ist): «Höhendaten: viewfinderpanoramas.org (Jonathan de Ferranti)» mit Link. Dazu die Kachelquelle je Karte (`TILE[...].att`, z. B. OpenTopoMap, swisstopo, Sentinel-2/EOX).
- `alps.js` (Info-Fenster, Abschnitte «Luftraum» und «Daten»): «openAIP, Stand …» und die Zeile «Quellen: Open-Meteo, MeteoSchweiz, openAIP (CC BY-NC 4.0), OpenStreetMap, Kartenkacheln …».
- `far.js` (SVG-Export der Karte): «© OpenTopoMap (CC-BY-SA) · © OpenStreetMap».
- `agb.html` (Abschnitt Datenquellen): Open-Meteo.com (CC BY 4.0), meteoblue, Copernicus DEM, Natural Earth, OpenStreetMap (ODbL), openAIP.net.
- `impressum.html` und `datenschutz.html`: Quellenliste einschliesslich RainViewer.
- Die Datendateien tragen die Quelle im Feld `quelle` (`airspace.json`, `airspace_eu.json`: «openAIP.net Data Exports …, CC BY-NC»).

Offen: Ein Hinweis auf aviationweather.gov, ballonfrieden.ch und RainViewer in der App selbst (ausserhalb von `datenschutz.html`) wurde im Code nicht gefunden. Der Hinweis «Open-Meteo.com (CC BY 4.0)» steht in `agb.html`, nicht im Kartenfuss.

## 4. Ruft der Browser noch direkt Open-Meteo auf?

Regelfall: nein. Wetter-, Gelände- und Suchabrufe laufen über `/api/get`, der Server hängt `OM_KEY` an (`functions/api/get.js`, Host `customer-api.open-meteo.com`). Die Hostliste im Server (`ALLOW`) und `connect-src` in der CSP (`functions/_middleware.js`, ebenso `_headers`) erlauben `api.open-meteo.com` und `*.open-meteo.com` aber weiterhin. Die CSP verhindert direkte Abrufe also nicht.

Direkte Abrufe, die im Code vorkommen:

1. `app.js`, `dsGet`: holt die Statusdatei `…/data/<modell>/static/meta.json` zuerst direkt von `api.open-meteo.com`, danach über `/api/get`. Das sind kleine Statusdateien ohne Schlüssel.
2. `app.js`, `scrapeOutside`: Fällt der Zwischenserver aus (oder fehlt er, z. B. auf GitHub Pages oder lokal), ruft der Browser die Wetter-URL direkt ab, mit Wartezeiten bei Minutenlimit. Dieser Abruf läuft über den kostenlosen Endpunkt und nicht über den Plan des Eigentümers.
3. `app.js`, `omUrl`: Trägt ein Nutzer in den Einstellungen einen eigenen Open-Meteo-Schlüssel ein, geht der Abruf mit diesem Schlüssel an `customer-api.open-meteo.com`.

Offen: Ob der Rückfall (Punkt 2) für Kunden der bezahlten App lizenzrechtlich vertretbar ist oder abgeschaltet werden soll, ist eine Entscheidung des Eigentümers. Es wurde nichts geändert.

## 5. Offene Punkte für den Eigentümer

1. Open-Meteo-Plan mit Name und Grenzen hier eintragen (ohne Schlüssel).
2. Schriftliche openAIP-Bestätigung sicher ablegen. Prüfen, ob «Quelle austauschbar» eine technische Vorgabe ist (Luftraum liegt heute in zwei Dateien, `tools/luftraum.js` ist die einzige Stelle).
3. Lizenzen der übrigen Dienste klären (siehe Abschnitt 2, «Offen»).
4. Entscheiden, ob der direkte Rückfall im Browser bleibt.

## Messstationen weltweit – geprüft und nicht genommen (15.12.2026)

- **AWEKAS:** private Stationen, Qualität schwankt, API-Bedingungen unklar – bei Bedarf Lizenz anfragen.
- **global-weather.net:** Anzeige-Seite ohne API.
- **Google Weather API:** aufbereitete Modell-/KI-Werte statt Messungen, kostenpflichtig, Google-Bedingungen.
- **dwd.api.bund.dev:** inoffizielle Hülle um die DWD-App-Schnittstelle; Deutschland ist über METAR abgedeckt.
- **WMO WIS2:** offiziell und weltweit, aber BUFR/MQTT – später prüfen.
- **OpenWindMap:** nicht eingebunden – Community License schliesst die Kombination mit nicht-offenen Quellen (z. B. Ballonteam Frieden) aus.
- **EUMETNET MeteoGate (E-SOH) und Windy Stations:** von David am 15.12.2026 gewünscht, noch nicht eingebunden. Offen: Lizenz der MeteoGate-Beobachtungsdaten (in den gelesenen Seiten nur «CC BY 4.0» für die Dokumentation, nicht für die Daten) sowie bei Windy die Endpunkte für Stationen im Umkreis, das Feld für die offene Lizenz je Station und die Bedingungen der «Aggregator Open Data Licence» (aus der Sandbox nicht lesbar). Schlüssel kämen nur aus der Cloudflare-Umgebung (`METEOGATE_KEY`, `WINDY_KEY`), nie ins Repository.

## Schrift im Android-Widget-Bild (16.12.2026)

- **Inter** (Bold, SemiBold), SIL Open Font License 1.1, © The Inter Project Authors (github.com/rsms/inter). Nur die Umrisse der nötigen Zeichen, als Vielecke in `lib/widgetfont.js` (erzeugt mit `tools/widgetfont.py`); Lizenz und Urheber stehen im Dateikopf. Das iPhone-Widget nutzt die Systemschrift (SF Rounded) und braucht keine eigene Schrift.
