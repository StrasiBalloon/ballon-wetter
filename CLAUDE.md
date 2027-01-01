# Balloon Manager – Arbeitsregeln

- Neue Arbeit nur auf `dev`. Nach `main` nur, wenn David ausdrücklich «freigeben» sagt.
  - Dauerfreigabe (David, 01.01.2027): Der tägliche automatische Fehlerlauf bringt seine eigenen, getesteten Korrekturen auf `dev` und gleich auch auf `main`. Das gilt nur für Commits «Automatischer Fehlerlauf: …» samt «Changelog»; alle andere Arbeit auf `dev` braucht weiter das ausdrückliche «freigeben».
- Antworten auf Deutsch (Schweizer «ss»).
- Keine Schlüssel oder Passwörter ins Repository. Das Repository ist öffentlich, und die GitHub-Actions-Protokolle auch.

## Tutorial und Anleitung

Jede Änderung an der App kann das Tutorial betreffen. Das gilt besonders, wenn Elemente, Reiter, Abläufe oder Texte hinzukommen, wegfallen oder umziehen.

- Die Texte der Tour stehen in `tour.js` (`T`, ein Eintrag je Reiter). Passe sie in derselben Änderung an.
- Danach `node tools/hilfe.js` ausführen. Das erzeugt `hilfe.html` (die bebilderte Anleitung) aus denselben Texten neu.
- Die Bilder liegen in `hilfe/*.jpg`. Ersetze ein Bild, wenn sich die Ansicht deutlich verändert hat.
- `node test/t_tour.js` muss bestehen. Der Test prüft:
  - dass jedes Element, auf das die Tour zeigt, in der App noch existiert;
  - dass jeder Reiter eine Tour hat;
  - dass `hilfe.html` zu den Tour-Texten passt.

## Tests vor jedem Speichern

```
node test/t_auth.mjs
cd test && node t_page.js
node test/t_watch.js
node test/t_tour.js
node test/t_metar.js
node test/t_air.js
node test/t_dabs.js
node test/t_cockpit.js
cd test && node t_alt.js
cd test && node t_edit.js
node test/t_wochenstat.mjs
node test/t_security.mjs
node test/t_server_b.mjs
```

Nach jedem Commit `node tools/changelog.js` ausführen und die Änderung als «Changelog» committen.
