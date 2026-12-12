# Fotos der Einstiegsseite

## Fotos einlegen

1. Originale als JPG nach `landing/foto-src/` legen. Der Ordner ist in `.gitignore` und kommt nie ins öffentliche Repository.
2. Die Dateinamen sind fest. Die Zuordnung steht in `tools/landing.js` unter `FOTO`:

| Platz | Datei | Wo |
|---|---|---|
| hero | `dolomiten-blaser.jpg` | grosses Bild oben |
| planen | `meer-blaser.jpg` | Fotoband «Für Heissluft und Gas» |
| gas | `gasballone-daemmerung.jpg` | Fotoband |
| start | `see-start-blaser.jpg` | Fotoband (auf dem Handy ausgeblendet) |
| vision | `sonnenaufgang-blaser.jpg` | Hintergrund «Wohin die Reise geht» |
| netz1–3 | `himmel-voller-ballone.jpg`, `fiesta-aufstieg-blau.jpg`, `fiesta-luftbild.jpg` | «Mit Freunden in der Luft» |
| live | `morgenglut-flamme.jpg` | Hintergrund unten «Bereit für die nächste Fahrt?» |
| crew | `felder-massenstart.jpg` | vorbereitet, zurzeit nicht verwendet |

   Ein neues Foto mit einem anderen Namen trägst du in `FOTO` und in `USED` in `tools/landing_fotos.py` ein.
3. `python3 tools/landing_fotos.py` erzeugt `landing/foto/<name>-800|1600.webp|jpg`. Dabei werden alle Metadaten entfernt (EXIF, GPS) und die Grenzen eingehalten:
   - Hero: höchstens 190 KB (1600 px)
   - übrige Fotos: höchstens 140 KB (1600 px) bzw. 70 KB (800 px)
4. `node tools/landing.js` baut die Seiten `/de`, `/en` und `/fr` neu.
5. `node test/t_landing.js` muss bestehen. Der Test prüft unter anderem, dass die Fotos keine Metadaten enthalten und wie schwer die Seite ist.

Fehlt ein Foto, erscheint an seiner Stelle eine gezeichnete Szene (Ballon vor Bergen bei Sonnenaufgang). Die Seite sieht auch ohne Fotos vollständig aus.

## Bildrechte und Einverständnis

David verantwortet selbst, dass er die Bilder verwenden darf und dass erkennbare Personen einverstanden sind.

- Auf einigen Festivalbildern sind fremde Ballone mit Markennamen und kleine Menschenmengen zu sehen. Sie werden nur gross als Stimmungsbild gezeigt, nie auf ein fremdes Logo oder eine Person zugeschnitten.
- Die Alt-Texte sind neutral, ohne Orte und ohne Namen.
- Bilder mit Personen in Nahsicht nur mit deren Einverständnis einlegen.

## Bewegte Bildschirmaufnahmen

`NODE_PATH=$(npm root -g) node tools/landing-media.mjs [region|alpen|live]` nimmt die Filme aus der echten App auf.

- Die Wetterdaten sind erfunden (`test/mock.js`).
- Namen und Orte werden ersetzt: Lena K., Marco R., Talwiese.
- Die Filme sind je unter 300 KB.
- Auf der Seite stehen zuerst Standbilder. Die Filme laden erst, wenn sie sichtbar werden, und nie bei «weniger Bewegung».
- `wind` (Wetterkarte) stammt aus der früheren Aufnahme.
