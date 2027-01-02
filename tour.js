/* Balloon Manager – Tutorial: geführte Tour je Reiter direkt in der App.
   Hebt das echte Bedienelement hervor und erklärt es in zwei, drei Sätzen. Start über «?» im Kopf jedes Reiters,
   über «Hilfe & Tutorial» im Benutzer-Menü oder beim ersten Besuch eines Reiters (einmal angeboten, im Browser gemerkt). */
(function(){
'use strict';
if(typeof document==='undefined'||typeof document.createElementNS!=='function')return;
const $=s=>document.querySelector(s);
const T={
  /* Einführung für neue Nutzer: mit ihren eigenen Eingaben eine erste Fahrt rechnen. act = der Schritt geht weiter, sobald der Nutzer das tut */
  start:[
    {t:'Deine erste Fahrt',x:'Wir rechnen zusammen eine Fahrt – mit deinem Ballon und deinem Startplatz. Du machst die Eingaben selbst, ich zeige dir jeweils wo. Dauert etwa 3 Minuten.'},
    {tab:'lift',s:'[data-liftprof]',t:'1 · Dein Ballon',x:'Im Reiter Tragkraft stehen deine Ballone. Angelegt und geändert werden sie unter «Mein Profil» – mit Volumen, Gewichten, Brenner und Flaschen. Ist deiner schon da, einfach «Weiter».'},
    {tab:'setup',s:'#s-main .card',t:'2 · Deine Grenzwerte',x:'Bis wohin ist es für dich grün, ab wann rot? Wind, Böen, Sicht, Nebel. Passe die Zahlen an deine Erfahrung an – alle Ampeln richten sich danach.'},
    {tab:'region',wz:['region',0],s:'[data-wz=region] [data-ls=ball]',t:'3 · Ballon wählen',x:'Wähle hier deinen Ballon für diese Fahrt.',act:'change'},
    {tab:'region',wz:['region',0],s:'[data-wz=region] [data-ls=n]',t:'Personen an Bord',x:'Wie viele fahren mit (mit Pilot)? Flaschen und Sauerstoff kommen aus der Standard-Bestückung im Profil. Unten siehst du sofort Startgewicht und Überschuss.'},
    {tab:'region',wz:['region',1],s:'[data-wz=region] [data-q=site]',t:'4 · Startplatz wählen',x:'Wähle deinen Startplatz. Fehlt er: Ort suchen oder auf der Karte wählen und mit dem Stern ☆ als Favorit speichern.',act:'change'},
    {tab:'region',wz:['region',3],s:'[data-wz=region] [data-wzi="3"]',t:'5 · Zeitraum',x:'Ein bestimmter Tag oder die nächsten Tage – die App prüft alle Morgen- und Abendfenster darin.'},
    {tab:'region',fl:'res',s:'#r-wins',t:'6 · Fenster wählen',x:'Jede Kachel ist ein Fenster mit Ampel nach deinen Grenzwerten. Grau mit Fragezeichen heisst: Daten fehlen – ein Fenster mit fehlenden Werten ist nie grün. Tippe auf das Fenster, das du fahren willst.',act:'click',on:'#r-wins .win'},
    {tab:'region',fl:'res',s:'#r-traj',t:'7 · Deine Fahrt',x:'Das ist deine gerechnete Fahrt: Trajektorien für verschiedene Fahrhöhen aus mehreren Wettermodellen. Liegen sie nah beieinander, ist die Prognose sicher.'},
    {tab:'region',fl:'res',s:'#r-map',t:'Auf der Karte',x:'Pfeile auf dem Fahrweg zeigen Zeit, Höhe und Wind (Farbe nach deinen Grenzwerten), Antippen zeigt mehr. Mit dem Ebenen-Knopf blendest du Lufträume, Stationen und mehr ein oder aus.'},
    {t:'Geschafft!',x:'Das war deine erste Fahrt. Für längere Fahrten gibt es die Reiter Weitfahrt, Bergüberquerung, Eco Flight und Gasballon – dort kannst du eine Fahrt auch «beobachten» lassen. Mit «Weiter → Wetter» siehst du alle Wetterdetails zu deiner Fahrt. Jeder Reiter hat oben ein «?» mit seiner eigenen Tour.'}],
  app:[
    {t:'Rundgang in 2 Minuten',x:'Ich zeige dir kurz, wo was ist. Du kannst jederzeit abbrechen und den Rundgang später unter «Hilfe» wieder starten.'},
    {s:'#tabs',t:'Die Reiter',x:'Jeder Reiter ist ein Werkzeug. Für den Anfang reichen zwei: «Region» für die Fahrt an deinem Startplatz und «Tragkraft». Ein Schloss heisst: im Paket nicht enthalten.'},
    {tab:'region',s:'#t-region [data-flbar]',fl:'in',t:'Schritt für Schritt',x:'Jede Planung läuft gleich: Art, Ballon, Startplatz, Eckdaten, Zeitraum – dann rechnet die App und führt dich über Wetter und Luftraum zur Entscheidung. Unten «Weiter →», oben springst du direkt zu einem Schritt.'},
    {s:'#net',t:'Ladebalken',x:'Der Balken füllt sich, solange Daten geladen oder Fahrten gerechnet werden. Ist er voll, ist alles da.'},
    {s:'[data-tab=fahrten]',t:'Favoriten',x:'Fahrten, die du «beobachten» lässt, stehen hier. Am Fahrtag startest du von hier das Cockpit.'},
    {s:'[data-tab=setup]',t:'Deine Grenzwerte',x:'Unter «Einstellungen» legst du einmal fest, bis wohin Wind, Böen und Sicht für dich grün sind. Alle Ampeln rechnen damit.'},
    {s:'#acct',t:'Dein Menü',x:'Über dein Icon erreichst du alles Persönliche, in Gruppen: «Fahrten» mit Favoriten und Nachrechnen, «Konto» mit «Mein Profil» (Ballone, Sprache, Einheiten) und deinem Paket, «Hilfe» mit Tutorial und Rückmeldung – und das Abmelden.'},
    {s:'#help-fab',t:'Hilfe',x:'Der Knopf «Hilfe» oben öffnet Suche, häufige Fragen, alle Touren und den direkten Draht zu uns. Wenn etwas nicht klappt – bitte melden.'},
    {mina:1,t:'Mina, KI-Co-Pilotin',x:'Ab «Aufwind» unten rechts: Mina beantwortet Fragen zur Rechnung des Reiters und ändert auf Wunsch Startzeit, Startplatz, Ballon, Personen oder Flaschen – jede Änderung mit «zurück». Sie rechnet nicht selbst; entscheiden tust du.'},
    {t:'Los geht’s',x:'Am besten rechnest du jetzt deine erste Fahrt – mit deinem Ballon und deinem Startplatz. Das Angebot dazu erscheint gleich.'}],
  fahrten:[
    {t:'Favoriten',x:'Deine Favoriten-Startplätze auf einen Blick, darunter die Fahrten, die du beobachten lässt, und alles für den Fahrtag. Die Zahl am Reiter zählt die Fahrten von heute und die laufenden.'},
    {s:'#mf-fav',t:'Startplätze',x:'Je Favorit das beste Fenster und für die nächsten Tage zwei Balken: Morgen und Abend. Ein Tipp öffnet den Startplatz mit diesem Fenster in der Region. Hier verwaltest du auch alle Startplätze: «+ Startplatz hinzufügen» (Suche, Koordinaten, GPS oder Karte), darunter die Liste mit dem Stern für Favoriten, «ändern» und «×» zum Löschen, dazu Teilen, Import und Export.'},
    {s:'#mf-heute',t:'1 · Heute',x:'Fahrten von heute stehen oben und hervorgehoben. «Cockpit starten» öffnet das Cockpit mit dem Plan: zuerst eine kurze Startliste (Briefing, Gas oder Ballast, Crew-Link per WhatsApp, SMS oder Mail, Checklisten folgen), dann «Bereit» – die Aufzeichnung beginnt von selbst beim Abheben. Darunter Spontanfahrten von heute. «Cockpit ohne Plan» geht immer.'},
    {s:'#mf-beob',t:'2 · Beobachtet',x:'Kommende Fahrten mit Ampel, letztem Stand und Abweichung zum gespeicherten Plan. Sie werden alle 12 Stunden neu gerechnet; am Vorabend kommt eine Erinnerung per E-Mail. «Jetzt neu rechnen» rechnet sofort mit dem neusten Wetter. Absagen schiebt die Fahrt ins Archiv.'},
    {s:'#mf-gef',t:'3 · Gefahren',x:'Nach der Landung fragt das Cockpit «Fahrt beenden?» – dann steht die Fahrt hier: Spur und Plan auf der Karte, Strecke, Fahrzeit, Höhe und Abstand der Landung zum Plan, GPX und «Nachrechnen».'},
    {s:'#mf-main .mf-vbtn',t:'Ansehen und löschen',x:'Jede Fahrt hat «Ansehen»: Karte mit Plan (gestrichelt) und gefahrener Spur (rot), Eckdaten, Plan gegen Ist, GPX, KML und Nachrechnen. «Löschen» fragt nach und entfernt dann alles zu dieser Fahrt. Eine laufende Fahrt zuerst im Cockpit beenden.'},
    {s:'#mf-arch',t:'4 · Abgesagt und Archiv',x:'Eingeklappt: abgesagte, archivierte und vergangene Fahrten. Darunter Geteilte Fahrten (Link zurückziehen), Nachgerechnete Fahrten und Konto löschen.'},
    {t:'Im Cockpit',x:'Gross oben: «Bereit – Aufzeichnung beginnt beim Abheben» oder rot «● Aufzeichnung läuft» mit der Zeit; Start und Stopp gehen auch von Hand. Der Bildschirm bleibt an. Geht die App in den Hintergrund, sagt sie beim Zurückkommen, wie lange die Spur eine Lücke hat. «Neu planen in der Luft» rechnet den Rest der Fahrt ab der GPS-Position und zeigt ihn violett auf der Karte.'}],
  region:[
    {t:'Region – die Fahrt am Startplatz',x:'Geführt in 9 Schritten: Art, Ballon, Startplatz, Eckdaten, Zeitraum, Trajektorie, Wetter, Luftraum, Entscheidung. Die App startet immer bei Schritt 1 «Art»: «Letzte Planung fortsetzen» macht dort weiter, wo du warst; eine Art wählen beginnt eine neue Planung. Die Reiter oben sind Abkürzungen für die Art.'},
    {s:'#t-region [data-wz]',fl:'in',t:'1 · Eingaben Schritt für Schritt',x:'Oben die Leiste mit 9 Schritten: ein Tipp springt zu einem Schritt, erledigte tragen einen Haken, überspringen geht. Unten «← Zurück» und «Weiter →». Deine Eingaben bleiben beim Hin- und Herspringen erhalten.'},
    {s:'#r-slots',fl:'res',t:'1b · Zeitleiste',x:'Je Tag zwei Balken: Morgen und Abend, in der Ampelfarbe deines Startplatzes. Ein Tipp wählt das Fenster. «Modelle uneinig» heisst: die Wettermodelle weichen bei Wind, Böen oder Regen voneinander ab.'},
    {s:'#r-wins',fl:'res',t:'2 · Fenster: Go oder No-Go',x:'Jede Kachel ist ein Morgen- oder Abendfenster mit Ampel nach deinen Grenzwerten und dem wichtigsten Grund. Grau mit Fragezeichen heisst: Daten fehlen. Tippe ein Fenster an.'},
    {s:'#r-sites',fl:'res',t:'2b · Startplätze im Vergleich',x:'Alle deine Startplätze für das gewählte Fenster: Ampel, kleine Karte mit den Fahrhöhen 2000 bis 10000 ft, Richtung, Distanz und die Bodenwerte; der beste ist markiert. Antippen wählt den Startplatz.'},
    {s:'#r-traj',fl:'res',t:'3 · Trajektorien',x:'Mehrere Wettermodelle rechnen den Weg des Ballons für verschiedene Fahrhöhen. Liegen die Linien nah beieinander, ist die Prognose sicherer. Die Ansicht «Standardfahrt» rechnet deine übliche Fahrt – einrichten oder aus nachgerechneten Fahrten lernen lassen im Profil. Der Steuerbereich zeigt, wie weit die Fahrtrichtungen zwischen 250 ft und FL100 auseinanderliegen – in den anderen Reitern bis zur eingestellten max. Fahrthöhe.'},
    {s:'#r-map',fl:'res',t:'4 · Karte mit Lufträumen',x:'Ziehen verschiebt, + / − zoomt. Der Ebenen-Knopf blendet Lufträume, Stationen, Strassen und Stromleitungen ein oder aus. Oben links wählst du die Grundkarte; «Automatisch» nimmt in der Schweiz swisstopo, sonst MapTiler. Der oberste Knopf rechts macht die Karte so gross wie das Fenster, dort gibt es auch «Vollbild».'},
    {s:'#t-region [data-flnav]',fl:'res',t:'5 · Weiter zum Wetter',x:'«Weiter → Wetter» zeigt alle Wetterdetails zu diesem Fenster: Tagesverlauf, Nebel, Wind je Höhe, Thermik, Modelle und Messstationen.'},
    {s:'#t-region [data-flbar]',fl:'res',t:'6 · Luftraum und Entscheidung',x:'Nach dem Wetter folgen «Luftraum» (Lufträume entlang der Fahrt mit Grenzen, Zeit und Funk) und «Entscheidung»: Systemempfehlung, dann tippst du selbst Go oder No-Go. Bei Go kannst du die «Fahrt beobachten»: sie wird alle 12 Stunden neu gerechnet, bei Änderung kommt eine Mail. Am Fahrtag startest du in «Favoriten» das Cockpit. Sperrgebiete der Schweiz (LS-R, LS-D) erscheinen nur, wenn das Tagesbulletin DABS sie zur Zeit deiner Fahrt als aktiv nennt; für spätere Tage steht «Aktivierung noch offen».'}],
  wetter:[
    {t:'Wetter',x:'Hier stehen alle Wetterdetails – zur gewählten Fahrt und als Wetterkarte. Der Reiter trägt die Ampelfarbe der gewählten Fahrt; ohne Fahrt bleibt er neutral.'},
    {s:'#wx-head',t:'Wetter für deine Fahrt',x:'Oben steht, für welche Fahrt das Wetter gilt, mit ihrer Ampel. Darunter «Zu prüfen»: jeder kritische Punkt. Antippen öffnet das passende Register und hakt den Punkt ab. Sind alle gelben Punkte abgehakt, wird der Reiter grün; ein No-Go-Grund bleibt rot.'},
    {s:'#wx-cams',wxr:'webcams',t:'Webcams',x:'Die nächsten Windy-Webcams zum Startplatz und zum Landegebiet, mit Distanz, Bild und Aufnahmezeit. Älter als 1 h ist rot als «veraltet» markiert. Am Fahrtag schätzt eine Bild-KI den Nebel: zeigen mehrere Kameras in der Nähe Nebel, wird der Startplatz mindestens gelb. Zeigen mindestens zwei Kameras auf Starthöhe klar und keine Nebel, entfällt die Nebelwarnung des Modells für das laufende Fenster.'},
    {s:'#wx-reg',t:'Register',x:'Unterwegs (Zusammenfassung, Profil, Steuerplan), Höhenwind (Ballon auf eine Höhe ziehen zeigt die Fahrt mit dieser Höhe; «Fahrt auf … legen» übernimmt sie – Luftraum und Entscheidung rechnen danach mit der neuen Höhe; darunter das Vertikalprofil am Startplatz mit Temperatur, Taupunkt, Wolken, Wind, Inversionen und Scherung und der Vertikalschnitt: Höhenwind jedes Modells, von Strasi und der letzten Messung nebeneinander), Karte, Lage & Modelle und Stationen.'},
    {s:'#a-syn',wxr:'karte',t:'Karte, Lage & Modelle',x:'Oben die Grosswetterlage zum Zeitpunkt der Karte: Lagetyp, Druck, Hoch und Tief, Höhenströmung, Föhn. Darunter EINE Karte – mit gewählter Fahrt auf das Fahrtgebiet eingepasst, die Fahrt und die Bahn jedes Modells eingeblendet; Isobaren und Hoch/Tief stehen in der Ebene «Druck». Unter der Karte die Modelltabelle, Strasi und das Lernmodell.'},
    {s:'#x-gmv',wxr:'karte',t:'Modelle',x:'Zweite Gruppe der Bedienleiste: Modelle einzeln ein und aus, «Alle», «Nur gewähltes», «Mittel aus allen» mit Streuungskreis. Linie antippen zeigt Landeort, Distanz und Wind. Der Zeitschieber setzt auf jede Bahn einen Punkt zur gewählten Zeit. Nur Ansicht – Rechnung und Ampel bleiben. Auf dem Handy sind beide Gruppen einklappbar.'},
    {s:'#x-model',wxr:'karte',t:'Wetterkarte: Modell',x:'Auto nimmt je Ort das beste Modell. Gelistet sind nur Modelle, die den ganzen Ausschnitt abdecken (ICON-D2, AROME, ICON-EU, ECMWF, GFS …). Unten links auf der Karte steht, welches Modell und welcher Lauf gerade gilt.'},
    {s:'#x-lev',wxr:'karte',t:'Höhe',x:'GND bis FL200 in 1000-ft-Schritten: mit − und + oder direkt wählen. Bis 6000 ft Höhe über Meer, ab 7000 ft Flugfläche. «＋ vergleichen» behält bis zu drei Höhen für die Werte am Punkt. Mit einer eingeblendeten Fahrt folgt die Höhe der Fahrhöhe.'},
    {s:'.wxlay2',wxr:'karte',t:'Wetter-Ebenen',x:'Erste Gruppe der Bedienleiste: Strömung, Windpfeile, Böen, Isobaren, Wolken nach Stockwerk, Regen, Radar, Nebel, Gewitter, Temperatur. Kombinierbar: eine Farbfläche (gestrichelter Rand) plus beliebig Linien und Symbole; die Deckkraft stellst du mit dem Regler ein.'},
    {s:'#x-play',wxr:'karte',t:'Abspielen',x:'Lässt die Zeit laufen. Darüber steht der gewählte Zeitpunkt. Mit ◀ und ▶ gehst du einen Schritt zurück oder vor (15 min, 30 min oder 1 h unter «Schritt»), «Tempo» stellt das Abspielen schneller oder langsamer. Die Tagesknöpfe springen auf 12 Uhr des Tages, der Schieber darunter direkt zu einem Zeitpunkt.'},
    {s:'#r-stn',wxr:'stationen',t:'Messwerte jetzt',x:'Gemessener Wind der Stationen um den Start deiner Fahrt, weltweit: METAR der Flugplätze, in der Schweiz dazu Ballonteam Frieden und MeteoSchweiz. Spalte «Quelle», Ampel nach deinen Grenzwerten, grau = älter als 60 min. METAR und TAF entlang der Fahrt stehen ebenfalls hier.'}],
  alpen:[
    {t:'Bergüberquerung',x:'Zuerst wählst du die Berge: Alpen oder Pyrenäen. Die App sucht Tage und Startzeiten, an denen ein Heissluftballon hinüberkommt – mit Fahrhöhe, Sauerstoff, Lufträumen und Landung in der grossen Ebene dahinter.'},
    {s:'#t-alpen [data-wz]',fl:'in',t:'1 · Eingaben Schritt für Schritt',x:'Ballon, Startplatz (Gebirge, Startorte), Eckdaten (Höhe, Fahrzeit, Modell) und Zeitraum. Mailänder Lufträume und Sperrgebiete werden automatisch gemieden.'},
    {s:'#a-run',fl:'in',t:'2 · Rechnen',x:'Startet die Suche. Danach zeigt die App gleich die Trajektorie.'},
    {s:'#a-mapcard',fl:'res',t:'3 · Trajektorie: Empfehlung, Karte, Rangliste',x:'Oben die Ampel der gewählten Fahrt, dann die Karte mit Route und Lufträumen, dann die Rangliste: Strecke, Dauer, Go/No-Go, Start, Landegebiet, Luftraum und Gas. Ein Tipp auf eine Zeile wählt die Fahrt. Mit dem Zahnrad «Spalten» stellst du die Tabelle ein.'},
    {s:'#a-detail',fl:'res',t:'4 · Gewählte Fahrt',x:'Sicherheit, Datenlücken, Landeraum und Gas. Dazu «Fahrt anpassen» (Startzeit, Höhe und Dauer, Fahrthöhen im Profil ziehen), Briefing als PDF, GPX, «Fahrt beobachten» und «Teilen» – eine feste Momentaufnahme per Link, zurückziehen unter «Favoriten». Das Cockpit startest du am Fahrtag in «Favoriten».'},
    {s:'#t-alpen [data-flnav]',fl:'res',t:'5 · Weiter zum Wetter',x:'«Weiter → Wetter» öffnet alle Wetterdetails genau dieser Fahrt: Wetter unterwegs, Höhenwind, Modelle, Grosswetterlage, Nebel in der Po-Ebene.'},
    {s:'#t-alpen [data-flbar]',fl:'res',t:'6 · Luftraum und Entscheidung',x:'Nach dem Wetter folgen «Luftraum» (Vertikalprofil mit «Fahrt bearbeiten» und alle Lufträume der Fahrt) und «Entscheidung»: Systemempfehlung, dann tippst du selbst Go oder No-Go. Go gegen die Empfehlung zeigt eine Warnung. Sperrgebiete der Schweiz (LS-R, LS-D) erscheinen nur, wenn das Tagesbulletin DABS sie zur Zeit deiner Fahrt als aktiv nennt; für spätere Tage steht «Aktivierung noch offen».'}],
  weit:[
    {t:'Weitfahrt',x:'Weit- und Nachtfahrten mit dem Heissluftballon: so weit wie möglich mit dem Gas an Bord, Landung vor Sonnenuntergang oder an der Küste mit Abstand.'},
    {s:'#t-weit [data-wz]',fl:'in',t:'1 · Eingaben Schritt für Schritt',x:'Ballon und Flaschen; Startplatz aus deinen Favoriten oder frei (Ort suchen, Koordinaten, Karte; der Stern speichert ihn) und Gebiet (beliebig oder nur in einem Land); Eckdaten mit Nachtfahrt; Zeitraum.'},
    {s:'#w-run',fl:'in',t:'2 · Rechnen',x:'Rechnet viele Startzeiten und Höhenstrategien durch. Fahrten, deren Startphase mit den groben Geländedaten nicht beurteilbar ist, stehen grau und zugeklappt unter der Liste – nie als zulässig.'},
    {s:'#w-map',fl:'res',t:'3 · Trajektorie: Empfehlung, Karte, Rangliste',x:'Ampel, Karte mit Route und Lufträumen und die Rangliste mit Strecke, Dauer, Go/No-Go, Start, Landegebiet, Luftraum und Gas. Ein Tipp auf eine Zeile wählt die Fahrt. Mit dem Zahnrad «Spalten» stellst du die Tabelle ein. Unter der Karte: «Höhe durchgehen» – Regler schieben und sehen, wohin es auf dieser Höhe geht, immer bis FL250.'},
    {s:'#w-detail',fl:'res',t:'4 · Gewählte Fahrt',x:'Sicherheit, Landeraum und Gas, «Fahrt anpassen» mit neuer Startzeit, Briefing als PDF, GPX, «Fahrt beobachten» und «Teilen». Cockpit und «Neu planen in der Luft» gibt es am Fahrtag in «Favoriten».'},
    {s:'#t-weit [data-flnav]',fl:'res',t:'5 · Weiter zum Wetter',x:'«Weiter → Wetter» öffnet die Wetterdetails dieser Fahrt: Wetter unterwegs, Steuerplan, Höhenwind, Strasi-Modell und Modellvergleich, METAR/TAF.'},
    {s:'#t-weit [data-flbar]',fl:'res',t:'6 · Luftraum und Entscheidung',x:'Nach dem Wetter folgen «Luftraum» (Vertikalprofil mit «Fahrt bearbeiten» und alle Lufträume der Fahrt) und «Entscheidung»: Systemempfehlung, dann tippst du selbst Go oder No-Go. Go gegen die Empfehlung zeigt eine Warnung. Sperrgebiete der Schweiz (LS-R, LS-D) erscheinen nur, wenn das Tagesbulletin DABS sie zur Zeit deiner Fahrt als aktiv nennt; für spätere Tage steht «Aktivierung noch offen».'}],
  eco:[
    {t:'Eco Flight',x:'Wertung aus Dauer und Strecke mit wenig Gas: die App sucht Startzeiten und Höhen, bei denen der Ballon effizient fährt.'},
    {s:'#t-eco [data-wz]',fl:'in',t:'1 · Eingaben Schritt für Schritt',x:'Ballon und Flaschen, Startort, Eckdaten mit Eichung des Gasverbrauchs und Zeitraum.'},
    {s:'#e-run',fl:'in',t:'2 · Rechnen',x:'Startet die Suche über die gewählten Tage.'},
    {s:'#e-map',fl:'res',t:'3 · Trajektorie: Empfehlung, Karte, Rangliste',x:'Ampel, Karte mit Route und Lufträumen und die Rangliste nach km pro kg Gas, mit Strecke, Dauer, Go/No-Go, Start, Landegebiet, Luftraum und Gas. Mit dem Zahnrad «Spalten» stellst du die Tabelle ein.'},
    {s:'#e-detail',fl:'res',t:'4 · Gewählte Fahrt',x:'Gas und Verbrauch über die Fahrt, Sicherheit, Briefing als PDF, GPX, «Teilen» und «Fahrt beobachten». Vertikalprofil und Lufträume stehen im Schritt Luftraum.'},
    {s:'#t-eco [data-flnav]',fl:'res',t:'5 · Weiter zum Wetter',x:'«Weiter → Wetter» öffnet die Wetterdetails dieser Fahrt.'},
    {s:'#t-eco [data-flbar]',fl:'res',t:'6 · Luftraum und Entscheidung',x:'Nach dem Wetter folgen «Luftraum» (Vertikalprofil mit «Fahrt bearbeiten» und alle Lufträume der Fahrt) und «Entscheidung»: Systemempfehlung, dann tippst du selbst Go oder No-Go. Go gegen die Empfehlung zeigt eine Warnung. Sperrgebiete der Schweiz (LS-R, LS-D) erscheinen nur, wenn das Tagesbulletin DABS sie zur Zeit deiner Fahrt als aktiv nennt; für spätere Tage steht «Aktivierung noch offen».'}],
  gas:[
    {t:'Gasballon',x:'Langstrecke mit dem Gasballon über bis zu 72 Stunden: Ballast, Nacht, Meer, Lufträume und Sperrgebiete werden berücksichtigt. Gerechnet wird mit dem Temperaturprofil: am Tag auf Prallhöhe, Sand bei Sonnenuntergang, nachts gern oben auf einer Inversion. Die gewählte Fahrt zeigt den Sand je Phase. Die Sand-Annahmen sind vorläufig.'},
    {s:'#t-gas [data-wz]',fl:'in',t:'1 · Eingaben Schritt für Schritt',x:'Ballon und Besatzung, Startorte und Startzeiten (Sonnenuntergang, Nacht, Sonnenaufgang), Eckdaten mit Ballast und Ziel (Strecke oder Dauer), Zeitraum.'},
    {s:'#g-run',fl:'in',t:'2 · Rechnen',x:'Rechnet alle Startorte und -zeiten.'},
    {s:'#g-map',fl:'res',t:'3 · Trajektorie: Empfehlung, Karte, Rangliste',x:'Ampel, Karte mit Route und Lufträumen (das Sperrgebiet Red PZ immer ganz) und die Rangliste mit Strecke, Dauer, Go/No-Go, Start, Landegebiet, Luftraum und Ballast als Ampel. Mit dem Zahnrad «Spalten» stellst du die Tabelle ein.'},
    {s:'#g-detail',fl:'res',t:'4 · Gewählte Fahrt',x:'Ballast, Sicherheit, Briefing als PDF, GPX, «Teilen» und «Fahrt beobachten». Vertikalprofil mit «Fahrt bearbeiten» und die Lufträume stehen im Schritt Luftraum.'},
    {s:'#t-gas [data-flnav]',fl:'res',t:'5 · Weiter zum Wetter',x:'«Weiter → Wetter» öffnet die Wetterdetails dieser Gasfahrt: Wetter unterwegs, Steuerplan, Wind und Wolken je Höhe, METAR/TAF.'},
    {s:'#t-gas [data-flbar]',fl:'res',t:'6 · Luftraum und Entscheidung',x:'Nach dem Wetter folgen «Luftraum» (Vertikalprofil mit «Fahrt bearbeiten» und alle Lufträume der Fahrt) und «Entscheidung»: Systemempfehlung, dann tippst du selbst Go oder No-Go. Go gegen die Empfehlung zeigt eine Warnung. Sperrgebiete der Schweiz (LS-R, LS-D) erscheinen nur, wenn das Tagesbulletin DABS sie zur Zeit deiner Fahrt als aktiv nennt; für spätere Tage steht «Aktivierung noch offen».'}],
  ziel:[
    {t:'Ziel: rückwärts planen',x:'Du gibst an, wo und wann du landen willst. Die App rechnet zurück und zeigt, von wo du starten musst – und wann du absteigen musst.'},
    {s:'#z-head',t:'1 · Landeort, Zeit, Dauer',x:'Ziel suchen oder auf der Karte wählen, dann Ankunftstag, Ankunftszeit, Fahrtdauer und höchste Fahrhöhe. «Anflug im Tal» legt fest, wie lange du am Schluss tief fährst, statt aus grosser Höhe direkt abzusteigen. «Startgebiet berechnen» lädt den Wind rund um das Ziel.'},
    {s:'#z-map',t:'2 · Karte und Zwischenpunkte',x:'Das grüne Dreieck mit «Start» zeigt, wo und wann du startest; die grüne Zeile darüber fasst die Fahrt zusammen (Start, Fahrhöhe, Höhenwechsel, Landung) und bleibt beim Scrollen oben stehen. Die farbigen Punkte sind die Startpunkte für die anderen Fahrhöhen, antippen wählt sie. Die dünnen Linien zeigen den Start bei kürzerer oder längerer Fahrt, gestrichelt ist das Startgebiet. Tippst du sonst auf die Karte, kannst du einen Zwischenpunkt setzen, zum Beispiel den Taleingang: die Fahrt führt dort durch.'},
    {s:'#z-res',t:'3 · Hier starten',x:'Zuerst deine eigenen Startplätze im Startgebiet, mit Startzeit, Höhe und Abstand der Landung zum Ziel. Darunter der Startpunkt je Fahrhöhe. Liegt er am Berg, nimmt die App den nächsten Talboden und rechnet die Fahrt von dort neu (Kennzeichen «Tal»). Keine Fahrt führt durch Gelände: solche Höhen entfallen und stehen unter der Tabelle als «Gelände im Weg». «Modelle» zeigt, wie weit die Wettermodelle auseinanderliegen – je kleiner, desto verlässlicher.'},
    {s:'#z-res',t:'4 · Wann absteigen',x:'Zur gewählten Fahrt steht der Ablauf mit Uhrzeiten: Start, absteigen auf die Anflughöhe mit Ort und Abstand zum Ziel, absteigen zur Landung. An jedem Höhenwechsel steht die Steig- oder Sinkrate in m/s. Die Seitenansicht zeigt dasselbe über dem Gelände.'},
    {s:'#z-res',t:'5 · Talwind und Prüfung',x:'Bodennah rechnet die Fahrt mit dem feinen Bodenwind aus ICON-CH, der Talwinde auflöst. In 100 bis 300 m über Grund ist der Wind oft stärker, lies den Absteigepunkt deshalb mit Reserve. «Diesen Start in Region prüfen» führt weiter zu Wetter, Luftraum und Ampel.'}],
  nach:[
    {t:'Nachrechnen',x:'Vergleicht deine echte Spur (GPX) mit der damaligen Prognose. Daraus lernt das Strasi-Modell und korrigiert künftig den Wind. Du öffnest es über dein Icon oben rechts unter «Fahrten» oder bei einer gefahrenen Fahrt in «Favoriten».'},
    {s:'#n-main',t:'Spur laden und vergleichen',x:'GPX-, KML- oder IGC-Datei wählen oder eine gespeicherte Fahrt nehmen. Die Tabelle zeigt je Höhe, wie der Wind wirklich war. Bei Fahrten der letzten 30 Tage folgt der Vergleich aller Modelle gegen deine Spur, das beste mit ★.'},
    {s:'#n-map',t:'Karte',x:'Echte Spur und Prognose übereinander.'}],
  lift:[
    {t:'Tragkraft',x:'Rechnet, wie viel dein Ballon bei Temperatur, Höhe und Hüllentemperatur tragen kann – mit Personen, Flaschen und Ausrüstung.'},
    {s:'#l-main',t:'Werte eingeben',x:'Ballon wählen, Gewichte eintragen. Die Ampel zeigt, ob das Abfluggewicht passt.'}],
  live:[
    {t:'Live-Cockpit – Fahrt starten, senden, verfolgen',x:'Diesen Reiter sehen nur Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat. Ein blauer Punkt am Reiter zeigt, solange jemand live ist.'},
    {s:'.lv-start',t:'1 · Live starten',x:'Ein Tipp: sobald das Handy eine GPS-Position hat, wird die Fahrt angelegt, das Cockpit öffnet sich und sendet. Mit Plan: in «Favoriten» «Cockpit starten», dann im Cockpit «Live senden». Aufzeichnung stoppen oder «Fahrt beenden» beendet beides.'},
    {s:'#lv-frame',t:'2 · Verfolgen',x:'Links die Liste «Live jetzt», «Geplant», «Beendet», daneben die Karte mit allen Ballonen in der Luft. Tippe auf einen Ballon oder eine Fahrt: die Karte folgt ihm mit Spur, Plan und Modellbahnen, darunter stehen Höhe, Fahrt, Richtung, Steigen und Strecke. «✕ Alle Ballone» hebt die Auswahl auf.'},
    {t:'3 · Meine Piloten',x:'Tippe beim Piloten auf ☆ oder suche ihn mit «＋». Oben filtert «★ Meine Piloten» Liste und Karte auf sie. Geht einer live, kommt einmal je Fahrt eine Nachricht; ein Tipp darauf öffnet seine Fahrt.'},
    {t:'4 · Nach der Fahrt',x:'Die Fahrt liegt in deinem Fahrtenbuch (GPX/KML), wird mit der echten Spur nachgerechnet, und du bekommst eine Zusammenfassung per E-Mail. Das Strasi-Modell lernt daraus mit.'}],
  setup:[
    {t:'Einstellungen',x:'Hier legst du fest, was für dich fahrbar ist. Alle Ampeln der App richten sich danach.'},
    {s:'#s-main .card',t:'Grenzwerte',x:'Wind, Böen, Sicht, Spread und Wolken – mit Symbolen. Grün = gut, gelb = mit Vorbehalt, rot = nicht fahren.'},
    {s:'#s-main',t:'Ballone und Quellen',x:'Deine Ballone mit Gewichten, Wettermodelle und Datenquellen.'},
    {s:'#annahmen',t:'Annahmen & Grenzen',x:'Aufklappen: was das Tool annimmt (Modelle, Gelände, Lufträume, Fahrphysik) und wo seine Grenzen liegen. Es ist eine Planungshilfe – die Entscheidung liegt beim Piloten.'},
    {s:'#set-log',t:'Log (nur Admin)',x:'Aufklappen: Änderungsprotokoll der App, durchsuchbar. Nur für den Admin sichtbar.'}]
};
const NAME={start:'Erste Fahrt',app:'Rundgang',fahrten:'Favoriten',region:'Region',ziel:'Ziel',wetter:'Wetter',alpen:'Bergüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon',nach:'Nachrechnen',lift:'Tragkraft',live:'Live-Cockpit',setup:'Einstellungen'};
const LS={get(){try{return JSON.parse(localStorage.getItem('bwTour')||'{}')||{}}catch(e){return{}}},set(o){try{localStorage.setItem('bwTour',JSON.stringify(o))}catch(e){}}};
const cur=()=>{const s=[...document.querySelectorAll('main section[id^="t-"]')].find(x=>!x.hidden);return s?s.id.slice(2):'region'};
const vis=el=>{if(!el)return false;const r=el.getBoundingClientRect();return r.width>2&&r.height>2};
let st=null;
function close(){if(!st)return;if(st.act){document.removeEventListener('click',st.act,true);document.removeEventListener('change',st.act,true)}st.ov.remove();st.box.remove();st.hl.remove();document.removeEventListener('keydown',st.key);window.removeEventListener('resize',st.pos);window.removeEventListener('scroll',st.pos,true);st=null}
function start(name){close();const all=(T[name]||T.app).filter(x=>!x.mina||(window.BWMINA&&window.BWMINA.M&&window.BWMINA.M.on));/* Mina-Schritt nur, wenn Mina für dieses Konto an ist *//* A-21: Schritte, deren Ziel es gibt, aber noch verborgen ist (späterer Assistent-Schritt, Ergebnis nach dem Rechnen), nicht still weglassen – prep() öffnet den Schritt bzw. sagt, dass der Teil nach dem Rechnen erscheint. Gas: unverändert (nur gemeldet). */
  const steps=name==='start'?all.slice():all.filter(x=>!x.s||vis($(x.s))||(name!=='gas'&&$(x.s))||(name==='app'&&x.tab&&$('#tabs button[data-tab="'+x.tab+'"]')));if(!steps.length)return;
  const o=LS.get();o[name]=1;LS.set(o);
  const ov=document.createElement('div');ov.className='tour-ov';const hl=document.createElement('div');hl.className='tour-hl';const box=document.createElement('div');box.className='tour-box';box.setAttribute('role','dialog');box.setAttribute('aria-live','polite');
  document.body.append(ov,hl,box);st={name,steps,i:0,ov,hl,box};
  st.key=e=>{if(e.key==='Escape')close();else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1)};document.addEventListener('keydown',st.key);
  st.pos=()=>place();window.addEventListener('resize',st.pos);window.addEventListener('scroll',st.pos,true);
  if(name==='start')ov.style.pointerEvents='none';else ov.onclick=()=>close();
  st.act=e=>{if(!st)return;const s=st.steps[st.i];if(!s.act||e.type!==s.act)return;const tg=e.target&&e.target.closest&&e.target.closest(s.on||s.s);if(tg)setTimeout(()=>go(1),s.act==='change'?400:700)};document.addEventListener('click',st.act,true);document.addEventListener('change',st.act,true);
  box.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-tg]');if(!b)return;const g=b.dataset.tg;if(g==='x')close();else go(+g)};
  prep()}
function go(d){if(!st)return;const n=st.i+d;if(n<0)return;if(n>=st.steps.length){const nm=st.name;if(nm==='start'){const o=LS.get();o.start=1;o.app=1;LS.set(o)}close();if(nm==='app'&&!LS.get().start)setTimeout(()=>offer('start'),500);return}st.i=n;st.dir=d;prep()}
/* Schritt vorbereiten: Reiter wechseln, Assistent-Schritt öffnen, auf das Element warten (bis 5 s) – fehlt es, Schritt überspringen */
function prep(){const s=st.steps[st.i];if(!s)return;const my=st;
  if(s.tab&&cur()!==s.tab){const b=$('#tabs button[data-tab="'+s.tab+'"]');if(b)b.click()}
  /* Geführter Ablauf (flow.js): Stufe Eingaben/Ergebnis des Reiters und Register im Reiter Wetter vorbereiten */
  if(window.BWFL){const t=s.tab||cur(),F=window.BWFL,f=F.FL[t];if(s.fl&&f&&f.stage!==s.fl&&(s.fl==='in'||f.has))F.go(t,s.fl);if(s.wxr&&t==='wetter'){const b=$('#wx-reg [data-wxr="'+s.wxr+'"]');if(b&&!b.classList.contains('on'))b.click()}}
  let k=0;const tryIt=()=>{if(st!==my)return;if(s.wz){const g=$('[data-wz="'+s.wz[0]+'"] [data-wzgo="'+s.wz[1]+'"]'),p=$('[data-wz="'+s.wz[0]+'"] [data-wzi="'+s.wz[1]+'"]');if(g&&p&&p.hidden)g.click()}
    const e=s.s&&$(s.s);if(e&&!vis(e)&&k===0&&st.name!=='gas'){const pn=e.closest('[data-wzi]'),wz=e.closest('[data-wz]');if(wz){const gs=wz.querySelectorAll('[data-wzgo]'),g=pn?wz.querySelector('[data-wzgo="'+pn.dataset.wzi+'"]'):gs[gs.length-1];if(g&&(!pn||pn.hidden))g.click()}}
    if(!s.s||vis($(s.s)))return show();if(++k>15)return e&&st.name!=='gas'?show():go(st.dir||1);setTimeout(tryIt,200)};
  st.box.innerHTML='<div class="tour-k">'+NAME[st.name]+'</div><p>einen Moment …</p>';tryIt()}
function show(){const s=st.steps[st.i],el=s.s?$(s.s):null,n=st.steps.length,last=st.i===n-1;
  st.box.innerHTML='<div class="tour-k">'+NAME[st.name]+' · '+(st.i+1)+' / '+n+'</div><h3>'+s.t+'</h3><p>'+s.x+'</p>'+(s.s&&!vis(el)?'<div class="tour-do">Dieser Teil erscheint, sobald gerechnet ist.</div>':'')+(s.act?'<div class="tour-do">'+(s.act==='change'?'Deine Auswahl – es geht dann von selbst weiter':'Tippe auf das markierte Feld – oder «Weiter»')+'</div>':'')+'<div class="tour-dots">'+st.steps.map((_,k)=>'<i'+(k===st.i?' class="on"':'')+'></i>').join('')+'</div>'+
    '<div class="tour-b"><button type="button" data-tg="x" class="tour-skip">'+(last?'Schliessen':'Überspringen')+'</button>'+(st.i?'<button type="button" data-tg="-1">Zurück</button>':'')+'<button type="button" data-tg="1" class="pri">'+(last?'Fertig':'Weiter')+'</button></div>';
  if(el){el.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(place,350)}place();const b=st.box.querySelector('.pri');if(b)b.focus({preventScroll:true})}
function place(){if(!st)return;const s=st.steps[st.i],el=s.s?$(s.s):null,B=st.box,H=st.hl,vw=innerWidth,vh=innerHeight;
  if(!el||!vis(el)){H.style.cssText='left:50%;top:40%;width:0;height:0';B.style.left=Math.max(10,(vw-B.offsetWidth)/2)+'px';B.style.top=Math.max(10,(vh-B.offsetHeight)/2)+'px';B.classList.add('mid');return}
  B.classList.remove('mid');const r=el.getBoundingClientRect(),p=6,top=Math.max(4,r.top-p),hgt=Math.min(vh-8,r.bottom+p)-top;
  H.style.cssText='left:'+(r.left-p)+'px;top:'+top+'px;width:'+(r.width+2*p)+'px;height:'+Math.max(20,hgt)+'px';
  const bw=B.offsetWidth,bh=B.offsetHeight;let y=r.bottom+p+10;if(y+bh>vh-8)y=r.top-p-10-bh;if(y<8)y=Math.min(vh-bh-8,Math.max(8,top+12));
  B.style.left=Math.min(vw-bw-8,Math.max(8,r.left+r.width/2-bw/2))+'px';B.style.top=y+'px'}
/* «?» in jedem Reiterkopf */
function heads(){for(const sec of document.querySelectorAll('main section[id^="t-"]')){const name=sec.id.slice(2);if(!T[name])continue;const h=sec.querySelector('.phead');if(!h||h.querySelector('.tour-q'))continue;
    const b=document.createElement('button');b.type='button';b.className='tour-q';b.title='Tutorial zu '+NAME[name];b.setAttribute('aria-label','Tutorial zu '+NAME[name]);b.textContent='?';b.onclick=e=>{e.stopPropagation();start(name)};h.appendChild(b)}}
/* beim ersten Besuch eines Reiters einmal anbieten */
let offered={};
function offer(name){const o=LS.get();if(o.off||o[name]||o[name+'Off']||offered[name]||st||!T[name])return;if(document.getElementById('ein-ask')){setTimeout(()=>offer(name),3000);return}offered[name]=1;
  const t=document.createElement('div');t.className='tour-offer';t.innerHTML=(name==='start'?'<span><b>Willkommen!</b> Rechne mit mir deine erste Fahrt – mit deinem Ballon und Startplatz (3 Minuten).</span>':'<span><b>Neu hier?</b> Kurze Tour zu «'+NAME[name]+'» (1 Minute).</span>')+'<button type="button" class="pri" data-o="go">Tour starten</button><button type="button" data-o="later">Später</button><button type="button" data-o="never" class="tour-skip">Nie mehr anbieten</button>';
  document.body.appendChild(t);const done=()=>t.remove();
  t.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-o]');if(!b)return;const k=b.dataset.o,o2=LS.get();if(k==='go'){done();start(name)}else if(k==='never'){o2.off=1;LS.set(o2);done()}else{done()}};
  /* höchstens dreimal anbieten, nach 20 s von selbst weg (das Angebot darf nichts dauerhaft verdecken) */
  {const o3=LS.get();o3['n_'+name]=(o3['n_'+name]||0)+1;if(o3['n_'+name]>=3)o3[name+'Off']=1;LS.set(o3)}setTimeout(done,20000)}
/* Erster Besuch: Willkommen mit Wahl – Rundgang, erste Fahrt oder später (David 24.12.2026: der Nutzer soll die App beim ersten Mal kennenlernen).
   In automatischen Browser-Läufen (navigator.webdriver) nur mit localStorage bwWelcome=1, damit das Fenster andere Tests nicht verdeckt. */
function welcome(){const o=LS.get();if(o.off||o.welcome||o.start||o.app||st||document.querySelector('.tour-wel'))return false;
  if(navigator.webdriver){let f='';try{f=localStorage.getItem('bwWelcome')||''}catch(e){}if(!f)return false}
  if(document.getElementById('ein-ask')){setTimeout(welcome,3000);return true}
  const w=document.createElement('div');w.className='tour-wel';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');
  w.innerHTML='<div class="tour-welc"><img src="bm_logo.svg" alt=""><h2>Willkommen bei Balloon Manager</h2><p>Schön, dass du da bist. In zwei Minuten kennst du dich aus.</p><button type="button" class="pri" data-w="app">Rundgang starten</button><button type="button" data-w="start">Gleich eine erste Fahrt rechnen</button><button type="button" class="tour-skip" data-w="x">Später</button><p class="tour-welh">Alles findest du jederzeit wieder unter «Hilfe».</p></div>';
  document.body.appendChild(w);o.welcome=1;LS.set(o);
  w.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-w]');if(!b&&e.target!==w)return;w.remove();if(b&&b.dataset.w!=='x')start(b.dataset.w)};return true}
function tick(){heads();if(welcome())return;const o=LS.get();const name=o.start||o.app?cur():'start';setTimeout(()=>offer(name),900)}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#tabs button[data-tab]'))setTimeout(tick,400);if(t.closest('[data-tour]')){e.preventDefault();const m=$('#acct-menu');if(m)m.hidden=true;start(t.closest('[data-tour]').dataset.tour||cur())}});
window.BWTOUR={start,close,T,NAME,cur,welcome,reset(){LS.set({})}};
/* Start über Link: …/#region&tour (aus der Anleitung) */
function fromLink(){const m=/[#&]tour(?:=([a-z]+))?/.exec(location.hash);if(!m)return;const n=m[1]||cur();const b=document.querySelector('#tabs button[data-tab="'+n+'"]');if(b&&n!==cur())b.click();setTimeout(()=>start(n),b?1200:300)}
setTimeout(fromLink,2600);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(tick,2500));else setTimeout(tick,2500);
})();
