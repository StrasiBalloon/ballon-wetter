/* Oberfläche – Befunde der Prüfung 17.12.2026 (Teil D), ohne Browser:
   D-01 SVG-Kennungen je Bild eindeutig (Ballonsymbol map.js; Vertikalprofil far.js wird in t_edit.js geprüft): bei doppelter id nimmt Chrome
        die erste im Dokument – steht sie in einem verborgenen Reiter, wirken Verlauf, Muster und Zuschnitt nicht.
   D-02 Reiterknöpfe haben einen Namen (aria-label = sichtbarer Text): auf dem Handy steht nur beim aktiven Reiter der Text.
   D-03 Markenlink der Einstiegsseite hat einen Namen (schmal nur das Bild).
   D-04 Suchfeld Startplatz und Startzeit im Vertikalprofil haben eine Beschriftung.
   D-05 track.html zeigt Landeorte als Ortsnamen (nicht als Koordinaten), wenn Ortsnamen geladen sind.
   Aufruf: node test/t_oberflaeche.js */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t) } else console.log('ok  ', t) };
global.window = global; require(R + '/core.js'); require(R + '/map.js');
{ const id = s => (s.match(/clipPath id="([^"]+)"/) || [])[1], a = id(MapData.balloonSvg('hot', 30)), b = id(MapData.balloonSvg('hot', 30)), c = id(MapData.balloonSvg('gas', 30));
  ok(a && b && c && a !== b && b !== c, 'D-01 Ballonsymbol: Zuschnitt-id je Bild eindeutig (' + [a, b, c].join(', ') + ')');
  ok(new RegExp('clip-path="url\\(#' + a + '\\)"').test(MapData.balloonSvg('hot', 30).replace(/bmc-hot-\d+/g, a)), 'D-01 Ballonsymbol verweist auf die eigene id') }
{ const far = fs.readFileSync(R + '/far.js', 'utf8');
  ok(/replace\(\/\(id="\|url\\\(#\)\(bmSky\|bmTerr\|bmHull\|bmPZ\|xlice\)/.test(far), 'D-01 Vertikalprofil: Kennungen bmSky/bmTerr/bmHull/bmPZ/xlice werden je Bild nummeriert') }
{ const h = fs.readFileSync(R + '/index.html', 'utf8'), nav = h.slice(h.indexOf('<nav id="tabs">'), h.indexOf('</nav>', h.indexOf('<nav id="tabs">'))), app = fs.readFileSync(R + '/app.js', 'utf8');
  const B = [...nav.matchAll(/<button data-tab="([a-z]+)"[^>]*>.*?<span>([^<]+)<\/span>/gs)];
  ok(B.length >= 10, 'D-02 ' + B.length + ' Reiterknöpfe mit Textspanne');
  ok(/querySelectorAll\('#tabs button\[data-tab\]'\)\.forEach\(b=>\{const s=b\.querySelector\('span'\);if\(!s\)return;if\(!s\.id\)s\.id='tabl-'\+b\.dataset\.tab;b\.setAttribute\('aria-labelledby',s\.id\)/.test(app), 'D-02 app.js: jeder Reiterknopf aria-labelledby → seine Textspanne (auch wenn verborgen)') }
for (const l of ['de', 'en', 'fr']) { const h = fs.readFileSync(R + '/' + l + '/index.html', 'utf8'); ok(/<a class="brand" href="\/[a-z]{2}\/" aria-label="Balloon Manager">/.test(h), 'D-03 ' + l + '/index.html: Markenlink mit Namen') }
ok(/<a class="brand" href="\$\{base\}" aria-label="Balloon Manager">/.test(fs.readFileSync(R + '/tools/landing.js', 'utf8')), 'D-03 Vorlage tools/landing.js: Markenlink mit Namen');
ok(/\.dl input\{width:100%;margin:0/.test(fs.readFileSync(R + '/landing/landing.css', 'utf8')), 'D-03 Höhenregler der Einstiegsseite ohne Standard-Rand (ragte 2 px über)');
ok(/data-sbq="'\+key\+'"[^>]*aria-label="Ort suchen oder Koordinaten eingeben"/.test(fs.readFileSync(R + '/site.js', 'utf8')), 'D-04 Suchfeld Startplatz mit aria-label');
ok(/<input type="time" data-rtv="'\+v\+'"[^>]*aria-label="Startzeit"/.test(fs.readFileSync(R + '/edit.js', 'utf8')), 'D-04 Startzeit im Vertikalprofil mit aria-label');
/* D-05: track.js mit Ortsnamen der Grundkarte, ohne far.js */
{ MapData.labels = [{ k: 'pl', t: 'Burgdorf', lat: 47.0567, lon: 7.6279, r: 1 }, { k: 'pl', t: 'Hasle', lat: 47.0137, lon: 7.6497, r: 3 }];
  const src = fs.readFileSync(R + '/track.js', 'utf8');
  ok(!/toFixed\(\d\)\+'°N '/.test(src.replace(/la\.toFixed\(3\)\+'°N '\+lo\.toFixed\(3\)\+'°E'/, '')), 'D-05 track.js: Koordinaten «°N °E» nur noch als Rückfall in plc()');
  const m = src.match(/const plc=\(la,lo\)=>\{[\s\S]*?\n  return [^\n]*\};/); ok(!!m, 'D-05 plc() gefunden');
  if (m) { const root = global, plc = eval('(' + m[0].replace(/^const plc=/, '').replace(/;$/, '') + ')');
    const a = plc(47.0567, 7.6279), b = plc(47.15, 7.63), c = plc(52, 13);
    ok(a === 'bei Burgdorf', 'D-05 nahe am Ort: «' + a + '»'); ok(/^\d+ km [NOSW]+ von /.test(b), 'D-05 abseits: «' + b + '»'); ok(/°N .*°E$/.test(c), 'D-05 ohne Ort im Umkreis: Koordinaten «' + c + '»') } }
/* D-06 Polartag/Polarnacht (core.js sunTimes .polar, Teil C): Anzeige «Mitternachtssonne»/«Polarnacht» statt Zeiten, de/en/fr */
{ const st = B.sunTimes(Date.UTC(2026, 11, 17, 12), 78.2, 15.6), sd = B.sunTimes(Date.UTC(2026, 5, 21, 12), 78.2, 15.6);
  ok(st.polar === 'night' && sd.polar === 'day', 'D-06 sunTimes Spitzbergen: Dezember Polarnacht, Juni Polartag');
  const tk = fs.readFileSync(R + '/track.js', 'utf8'), gw = fs.readFileSync(R + '/gaswx.js', 'utf8'), D = JSON.parse(fs.readFileSync(R + '/i18n.json', 'utf8'));
  ok(/s\.polar==='day'\?'Mitternachtssonne/.test(tk), 'D-06 track.html: Polartag/-nacht als Text statt Auf-/Untergang');
  ok(/s\.st\.polar==='day'\?'☀ '\+T\('Mitternachtssonne'\)/.test(gw), 'D-06 Gas-Wetter: Polartag/-nacht als Text');
  for (const k of ['Mitternachtssonne', 'Polarnacht', 'Mitternachtssonne – die Sonne geht heute nicht unter.', 'Polarnacht – die Sonne geht heute nicht auf.']) ok(D[k] && D[k][0] && D[k][1], 'D-06 i18n en/fr: «' + k + '»') }
/* D-07 Neue Texte von heute (Webcams, Checkliste «Zu prüfen», Entscheidung, Widget-Anleitung) haben en und fr */
{ const D = JSON.parse(fs.readFileSync(R + '/i18n.json', 'utf8'));
  for (const k of ['Zu prüfen', 'von {} geprüft', 'Zu prüfen: keine kritischen Punkte bei dieser Fahrt', 'Haken gelten für diese Fahrt und diesen Datenstand', 'zeigt zuerst die Stelle',
    'Nebel am Startplatz (aus den Wetterdaten)', 'Einordnung ohne eigene Bilderkennung: Alter der Aufnahme und Höhe der Kamera gegenüber dem Start', 'Keine Webcam im Umkreis von {} km bei Windy',
    'Vorsicht: Aufnahme älter als 1 h – zeigt nicht die Lage jetzt', 'm über dem Start', 'Webcams noch nicht eingerichtet', 'Go trotz Vorbehalt der Systemempfehlung', 'App «Scriptable» aus dem App Store laden (gratis)'])
    ok(D[k] && D[k][0] && D[k][1] && D[k][0] !== k, 'D-07 en/fr: «' + k + '»');
  ok(/Webcams konnten nicht geladen werden <span data-noi18n>/.test(fs.readFileSync(R + '/webcam.js', 'utf8')), 'D-07 Fehlercode der Webcams bleibt unübersetzt, der Satz wird übersetzt') }
/* D-08 (Prüfung 27.12.2026) Eco Flight Schritt 8: Fahrtdetail #e-detail2 bleibt sichtbar (Vertikalprofil, Luftraumliste), leere Kästen verschwinden;
   Schritt 6 und Schritt 9 nennen dieselbe Empfehlung (sysOf = Schwerstes aus Bahn, Wetter, Luftraum) */
{ const h = fs.readFileSync(R + '/index.html', 'utf8'), fl = fs.readFileSync(R + '/flow.js', 'utf8');
  ok(/section\[data-stage=air\] \.fldet>\*:not\(\.card\):not\(#e-detail2\)\{display:none\}/.test(h) && /section\[data-stage=air\] \.fldet \.card:not\(:has\(\.fl-air\)\)\{display:none\}/.test(h), 'D-08 Eco Schritt 8: Fahrtdetail sichtbar, leere Kästen weg');
  ok(/function recHtml\(t\)\{[^\n]*sysOf\(t\)/.test(fl) && /const\{tr,wx,a,sys\}=sysOf\(t\),d=decOf\(t\)/.test(fl), 'D-08 Empfehlung in Schritt 6 und Systemempfehlung in Schritt 9 aus derselben Funktion sysOf') }
console.log(bad ? bad + ' von ' + n + ' Oberflächen-Tests fehlgeschlagen' : 'alle ' + n + ' Oberflächen-Tests bestanden'); process.exit(bad ? 1 : 0);
