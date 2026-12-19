# meteoblue: wer darf, was es kostet

Stand 16.12.2026 (Entscheid David 13:21): meteoblue-Abrufe über den Server-Schlüssel (`MB_KEY`) gibt es nur für berechtigte Konten, heute nur für den Admin (`david@strasmann.eu`, Umgebungsvariable `ADMIN`). Alle anderen lösen 0 Abrufe aus.

## Nur Vergleich (Entscheid David 19.12.2026)

- meteoblue zählt **nicht mehr für Urteil und Ergebnis**. Im Reiter Region steht es als «meteoblue (Vergleich)» in Karte und Tabelle, fliesst aber nicht in Streuung, Richtungsspanne, Urteil und Standardfahrt ein (`ref` in `app.js` `trajCtx`, `B.compare` in `core.js`). Das gilt für den Server-Schlüssel (Admin) und für eigene Schlüssel.
- Unter den Trajektorien steht «Vergleich mit meteoblue»: ein Link auf die Trajektorien-Seite von meteoblue für den abgefragten Startplatz (`B.mbWebUrl`). Nur ein Link, kein Abruf, keine Credits – für alle sichtbar.
- Konten ohne Zugang sehen sonst nichts mehr von meteoblue: kein Hinweis «nicht im Paket», keine Karte unter Datenquellen. Der eigene Schlüssel in den Einstellungen bleibt.

## Berechtigung

- Prüfung **auf dem Server**, in `/api/get` (`functions/api/get.js`), vor dem Zwischenspeicher: ein Konto ohne Berechtigung bekommt auch keine gespeicherten Antworten. Antwort: HTTP 403, `code: 'mb_paket'`, «meteoblue ist nicht im Paket».
- Berechtigt ist, wer Admin ist (`isAdmin`), im Konto `mb: true` hat oder dessen Paket in `lib/plans.js` `mb: true` trägt (`mbOf` in `lib/auth.js`). **Hier setzt später das Abo-Modell an**: Feld am Konto oder Paket setzen, mehr nicht. Kein Kaufablauf heute.
- Eigener meteoblue-Schlüssel des Nutzers (Einstellungen): läuft über denselben Proxy, aber mit dessen Schlüssel auf dessen Rechnung. Das bleibt erlaubt.
- `/api/ping` meldet `mb` nur für Berechtigte, sonst `mbNo`; die App zeigt dann «meteoblue nicht im Paket» und rechnet ohne meteoblue wie bei einem fehlenden Modell.
- Weitere Stellen mit meteoblue: keine. Überwachung (`tools/watch.js`), Lernen (`tools/learn.js`) und alle Server-Funktionen ausser `/api/get` rufen meteoblue nicht auf (Test in `test/t_wxarch.mjs`). Das Wetterarchiv ist abgeschaltet.

## Guthaben aufgebraucht

Antwortet meteoblue mit HTTP 429 (oder 402), merkt sich `/api/get` das eine Stunde lang in KV (`mb:block`) und fragt nicht mehr an. Antwort dann HTTP 503, `code: 'mb_credits'`, «meteoblue-Guthaben aufgebraucht – später wieder».

## Kosten (Auskunft aus dem meteoblue-Konto, nicht aus der Doku belegt)

- Dezember bis 16.12.: 630 Abrufe, 9,4 Mio. Credits (≈ 606 000 Credits am Tag). Feeds je Abruf: profileheight-1h 16 000 und profilewind-1h 16 000 (je 273 Abrufe), air-1h 8 000 (83), basic-day 4 000 (1).
- Die App fragt beide Profile in einem Paket (`profilewind-1h_profileheight-1h`, `forecastDays=7`) ab. meteoblue rechnet sie als zwei Feeds, also ≈ 32 000 Credits je Punkt. Zusammenlegen spart nichts. Sparen lässt sich nur durch weniger Punkte, kürzeren Zeitraum (`forecastDays`) oder seltenere Abrufe. Ob die Credits mit den Tagen sinken, steht in keiner Seite, die ich lesen konnte (die meteoblue-Doku liess sich nicht abrufen).
- Zwischenspeicher: `/api/get` hält meteoblue-Antworten 60 min (KV und Cache), gleiche Abrufe mehrerer Nutzer teilen sich einen Anbieter-Abruf.
