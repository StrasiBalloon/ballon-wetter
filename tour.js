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
    {tab:'region',wz:['region',1],s:'[data-wz=region] [data-q=site]',t:'4 · Startplatz wählen',x:'Wähle deinen Startplatz. Fehlt er, kannst du ihn als eigenen Startplatz mit Koordinaten oder einem Klick in die Karte anlegen.',act:'change'},
    {tab:'region',wz:['region',3],s:'[data-wz=region] [data-wzi="3"]',t:'5 · Zeitraum',x:'Ein bestimmter Tag oder die nächsten Tage – die App prüft alle Morgen- und Abendfenster darin.'},
    {tab:'region',s:'#r-wins',t:'6 · Fenster wählen',x:'Jede Kachel ist ein Fenster mit Ampel nach deinen Grenzwerten. Grau mit Fragezeichen heisst: Daten fehlen – ein Fenster mit fehlenden Werten ist nie grün. Tippe auf das Fenster, das du fahren willst.',act:'click',on:'#r-wins .win'},
    {tab:'region',s:'#r-traj',t:'7 · Deine Fahrt',x:'Das ist deine gerechnete Fahrt: Trajektorien für verschiedene Fahrhöhen aus mehreren Wettermodellen. Liegen sie nah beieinander, ist die Prognose sicher.'},
    {tab:'region',s:'#r-map',t:'Auf der Karte',x:'Fahre über einen Fahrweg für Zeit und Höhe. Mit dem Ebenen-Knopf blendest du Lufträume, Stationen und mehr ein oder aus.'},
    {t:'Geschafft!',x:'Das war deine erste Fahrt. Für längere Fahrten gibt es die Reiter Weitfahrt, Alpenüberquerung, Eco Flight und Gasballon – dort kannst du eine Fahrt auch «beobachten» lassen. Jeder Reiter hat oben ein «?» mit seiner eigenen Tour.'}],
  app:[
    {t:'Willkommen bei Balloon Manager',x:'Diese kurze Tour zeigt dir, wo du was findest. Du kannst sie jederzeit über das «?» oben in jedem Reiter oder über «Hilfe & Tutorial» im Benutzer-Menü wieder starten.'},
    {s:'#tabs',t:'Reiter',x:'Jeder Reiter ist ein Werkzeug: Region (Fahrt am Startplatz), Wetterkarte, Alpenüberquerung, Weitfahrt, Eco Flight, Gasballon, Nachrechnen, Tragkraft und Einstellungen (mit «Annahmen & Grenzen»). Ein Schloss heisst: im Paket nicht enthalten.'},
    {s:'section:not([hidden]) .psteps',t:'Schritte im Kopf',x:'Jeder Reiter zeigt oben seine Schritte. Ein Tipp auf einen Schritt springt direkt zum Abschnitt.'},
    {s:'#net',t:'Ladebalken',x:'Hier fährt ein Ballon, solange Daten geladen oder Fahrten gerechnet werden. Ist er am Ziel, ist alles da.'},
    {s:'#acct',t:'Dein Konto',x:'Über dein Icon erreichst du dein Profil (Sprache, Einheiten, Währung, Benachrichtigungen), «Hilfe & Tutorial», Meine Fahrten, Problem melden und Abmelden. «Fahrt verfolgen» findest du im Reiter Live-Cockpit.'},
    {s:'#lang',t:'Sprache',x:'Die App spricht Deutsch, Englisch und weitere Sprachen. «Auto» nimmt die Sprache deines Geräts.'},
    {mina:1,t:'Mina, KI-Co-Pilotin',x:'Ab «Aufwind» unten rechts: Mina beantwortet Fragen zur Rechnung des Reiters und ändert auf Wunsch Startzeit, Startplatz, Ballon, Personen oder Flaschen – jede Änderung mit «zurück». Sie rechnet nicht selbst; entscheiden tust du.'},
    {s:'[data-tab=setup]',t:'Zuerst: Einstellungen',x:'Lege einmal deine Grenzwerte fest (Wind, Böen, Sicht, Wolken) und deinen Ballon. Alle Ampeln in der App rechnen damit.'}],
  region:[
    {t:'Region – die Fahrt am Startplatz',x:'Hier planst du eine normale Fahrt: Startplatz wählen, Fenster am Morgen oder Abend prüfen, Trajektorien ansehen.'},
    {s:'#r-head',t:'1 · Startplatz und Fenster',x:'Wähle Startplatz, Tag und Morgen/Abend. Die Ampel zeigt sofort, ob das Fenster nach deinen Grenzwerten fahrbar ist. Fährst du mit der Maus über ein Symbol, steht es in Klartext da.'},
    {s:'#r-fog',t:'Nebel',x:'Bei Nebelgefahr zeigt die Karte im Umkreis von 50 km, wo Nebel liegt (grau), wo es knapp ist (gelb) und welche Hügel darüber herausragen. Dazu die Regeln für einen Nebelstart.'},
    {s:'#r-traj',t:'2 · Trajektorien',x:'Mehrere Wettermodelle rechnen den Weg des Ballons für verschiedene Fahrhöhen. Liegen die Linien nah beieinander, ist die Prognose sicherer.'},
    {s:'#r-lay',t:'Schichten',x:'Zieh den Ballon im Höhenprofil auf eine Höhe (oder Pfeiltasten). Die Karte zeigt diese Fahrt kräftig, die übrigen Höhen blass. Schraffiert heisst gesperrt nach deinen Regeln.'},
    {s:'#r-map .vm-layb',t:'Ebenen der Karte',x:'Mit diesem Knopf blendest du ein, was du sehen willst: Lufträume, Fahrwege, Stationen, Strassen, Stromleitungen und mehr. Die Auswahl gilt für alle Karten.'},
    {s:'#r-map',t:'3 · Karte',x:'Ziehen verschiebt, + / − zoomt. Fährst du über einen Fahrweg, siehst du Zeit und Höhe; ein Klick hält den Punkt fest und zeigt Lufträume und Gelände.'},
    {s:'#r-atm',t:'Thermik & Gewitter',x:'Wann beginnt die Thermik? Bis dann muss eine Morgenfahrt fertig sein. Dazu Gewitterwahrscheinlichkeit, Quellwolken und Nullgradgrenze (meteoblue).'}],
  wetter:[
    {t:'Wetterkarte',x:'Wind in Bewegung vom Boden bis FL200, Isobaren, Wolken und Regen – 72 Stunden zum Abspielen, mit mehreren Wettermodellen. Startet mit rund 200 km um deinen Startplatz.'},
    {s:'#x-model',t:'Modell',x:'Auto nimmt je Ort das beste Modell. Gelistet sind nur Modelle, die den ganzen Ausschnitt abdecken (ICON-D2, AROME, ICON-EU, ECMWF, GFS …). Unten links auf der Karte steht, welches Modell und welcher Lauf gerade gilt.'},
    {s:'#x-lev',t:'Höhe',x:'GND bis FL200 in 1000-ft-Schritten: mit − und + oder direkt wählen. Bis 6000 ft Höhe über Meer, ab 7000 ft Flugfläche. «＋ vergleichen» behält bis zu drei Höhen für die Werte am Punkt. Mit einer eingeblendeten Fahrt folgt die Höhe der Fahrhöhe.'},
    {s:'#x-route',t:'Fahrt einblenden',x:'Eine gerechnete Fahrt oder eine aus «Meine Fahrten» (Archiv, beobachtet, eigene Live-Spur). Der Ballon läuft mit der Zeit mit. Liegt die Fahrt ausserhalb der 72 h, siehst du nur die Linie.'},
    {s:'.wxlay2',t:'Ebenen',x:'Strömung, Windpfeile, Böen, Isobaren, Wolken nach Stockwerk, Regen, Radar, Nebel, Gewitter, Temperatur. Kombinierbar: eine Farbfläche (gestrichelter Rand) plus beliebig Linien und Symbole; die Deckkraft stellst du mit dem Regler ein.'},
    {s:'#x-play',t:'Abspielen',x:'Lässt die Stunden laufen. Mit «◀ 1 h» und «1 h ▶» gehst du schrittweise, der Schieber darunter springt direkt zu einer Stunde.'},
    {s:'#x-map',t:'Werte am Punkt',x:'Maus über die Karte, am Handy antippen: Wind in den gewählten Höhen in km/h und kt, Richtung in Grad und Himmelsrichtung, Böen am Boden, dazu Stunde und Modell. Unter der Karte klappt «Schichten: Wind je Höhe» den Wind am gewählten Punkt auf, soweit die Höhen geladen sind.'},
    {s:'#r-stn',t:'Messwerte jetzt',x:'Gemessener Wind der Stationen um deinen Startplatz – der Abgleich zwischen Prognose und Wirklichkeit vor dem Start. Ampel nach deinen Grenzwerten.'}],
  alpen:[
    {t:'Alpenüberquerung',x:'Sucht Tage und Startzeiten, an denen ein Heissluftballon über die Alpen kommt – mit Fahrhöhe, Sauerstoff, Lufträumen und Landung im Süden.'},
    {s:'#a-head',t:'1 · Einstellungen',x:'Gebirge (Standard Alpen), Startplätze, Zeitraum, maximale Höhe und Ballon. Mailänder Lufträume und Sperrgebiete werden automatisch gemieden.'},
    {s:'#a-run',t:'2 · Rechnen',x:'Startet die Suche. Der Ladebalken oben zeigt den Fortschritt.'},
    {s:'#a-mapcard',t:'3 · Ergebnis auf der Karte',x:'Die beste Fahrt ist hervorgehoben. Tippe eine Zeile in der Liste an, um eine andere Fahrt zu sehen. Die Liste zeigt höchstens 2 Fenster je Tag und Startplatz, weitere unter «+ weitere Fenster». Geht es knapp über die Berge oder gar nicht, zeigt die App eine Alternative mit grösserer Maximalhöhe (violett gestrichelt). Fahrten, deren Startphase mit den groben Geländedaten nicht beurteilbar ist, stehen grau und zugeklappt unter der Liste – mit Zahlen, nie als zulässig. Im Detail lässt sich die Startzeit ändern (−30/+30 min oder Uhrzeit): die Fahrt wird mit allen Prüfungen neu gerechnet, die Rangliste bleibt.'},
    {s:'#a-detail',t:'4 · Details und Beobachten',x:'ein Vertikalprofil zum Ansehen und Anpassen der Fahrt (Höhe und Dauer mit Reglern, Fahrthöhen je 15 min im Profil ziehen, mehrere Abschnitte waagrecht markieren und gemeinsam verschieben, den Fahrweg anfassen (im Profil oder direkt auf der Karte, dort als grüner Bahnenfächer vom tiefsten bis zum höchsten fahrbaren Fall, daran die Grenzen «max» und «min»): ab dort erscheint ein Korridor und die Höhe des Rests wird beim Ziehen gemeinsam verschoben, die Bahn wird neu gerechnet), Steuerplan, Wetter unterwegs, METAR/TAF der Flugplätze, Fahrtbriefing als PDF – und «Fahrt beobachten»: alle 12 Stunden neu gerechnet, E-Mail bei Änderungen. Reihenfolge: zuerst Wetter und Rechnung, am Schluss die Lufträume. Das Strasi-Modell rechnet immer mit: derselbe Steuerplan im Mischfeld aus ICON, ECMWF und GFS, gewichtet nach den Messstationen am Startort, dazu der Vergleich mit den einzelnen Modellen (gestrichelt auf der Karte). Darunter «Schichten: Wind je Höhe» (eingeklappt): der Wind auf jeder Höhe, die geplante Fahrthöhe und das Gelände darunter.'},
    {s:'#a-detail',t:'5 · Teilen',x:'In der Detailansicht schickt «Teilen» eine feste Momentaufnahme der Fahrt per Link an andere Piloten – auch ohne Konto. Zurückziehen unter «Meine Fahrten».'}],
  weit:[
    {t:'Weitfahrt',x:'Weit- und Nachtfahrten mit dem Heissluftballon: so weit wie möglich mit dem Gas an Bord, Landung vor Sonnenuntergang oder an der Küste mit Abstand.'},
    {s:'#w-head',t:'1 · Einstellungen',x:'Startplatz, Tag, Ballon und Flaschen (weitere mit «+ Flasche»), maximale Höhe.'},
    {s:'#w-run',t:'2 · Rechnen',x:'Rechnet viele Startzeiten und Höhenstrategien durch und sortiert nach Strecke. Fahrten, deren Startphase mit den groben Geländedaten nicht beurteilbar ist, stehen grau und zugeklappt unter der Liste – mit Zahlen, nie als zulässig. Im Detail lässt sich die Startzeit ändern (−30/+30 min oder Uhrzeit): die Fahrt wird mit allen Prüfungen neu gerechnet, die Rangliste bleibt.'},
    {s:'#w-map',t:'3 · Karte',x:'Die gewählte Fahrt mit Steuerplan: wann auf welche Höhe, um die Richtung zu treffen.'},
    {s:'#w-detail',t:'4 · Details',x:'Vertikalprofil mit Anpassen (Höhe und Dauer ändern, Bahn neu rechnen), Gasverbrauch, Lufträume, METAR/TAF und «Fahrt beobachten». Reihenfolge: zuerst Wetter und Rechnung, am Schluss die Lufträume. Das Strasi-Modell rechnet immer mit: derselbe Steuerplan im Mischfeld aus ICON, ECMWF und GFS, gewichtet nach den Messstationen am Startort, dazu der Vergleich mit den einzelnen Modellen (gestrichelt auf der Karte). Darunter «Schichten: Wind je Höhe» (eingeklappt): der Wind auf jeder Höhe, die geplante Fahrthöhe und das Gelände darunter.'},
    {s:'#w-replan',t:'In der Luft neu planen',x:'Unterwegs Position, Höhe und Restgas eingeben – die Fahrt wird mit dem neusten Modelllauf ab dort weitergerechnet.'},
    {s:'#w-replan [data-cockpit]',t:'Cockpit',x:'Vollbild für die Fahrt mit dem GPS des Telefons: Höhe, Steigen, Fahrt, Kurs, Abstand zur geplanten Bahn, Aufzeichnung als GPX und der gemessene Wind gegen das Modell. «Rest der Fahrt neu rechnen» übernimmt Position, Höhe und Windkorrektur. Auch im Fahrtdetail über «Cockpit». Im Cockpit klappt «Schichten: Wind je Höhe» den Wind an deiner Position auf, mit Ist- und Soll-Höhe.'}],
  eco:[
    {t:'Eco Flight',x:'Wertung aus Dauer und Strecke mit wenig Gas: die App sucht Startzeiten und Höhen, bei denen der Ballon effizient fährt.'},
    {s:'#e-head',t:'1 · Einstellungen',x:'Startort, Tage, Ballon und Brenner.'},
    {s:'#e-run',t:'2 · Rechnen',x:'Startet die Suche über die gewählten Tage.'},
    {s:'#e-map',t:'3 · Karte',x:'Die gewählte Fahrt auf der Karte.'},
    {s:'#e-detail',t:'4 · Details',x:'Wertung, Gas, Vertikalprofil mit Anpassen (Höhe und Dauer ändern, Bahn neu rechnen) und «Fahrt beobachten». Reihenfolge: zuerst Wetter und Rechnung, am Schluss die Lufträume. Das Strasi-Modell rechnet immer mit: derselbe Steuerplan im Mischfeld aus ICON, ECMWF und GFS, gewichtet nach den Messstationen am Startort, dazu der Vergleich mit den einzelnen Modellen (gestrichelt auf der Karte). Darunter «Schichten: Wind je Höhe» (eingeklappt): der Wind auf jeder Höhe, die geplante Fahrthöhe und das Gelände darunter.'},
    {s:'#e-replan',t:'In der Luft neu planen',x:'Unterwegs Position, Höhe und Restgas eingeben – die Eco-Fahrt wird mit dem neusten Modelllauf ab dort weitergerechnet, wieder mit möglichst wenig Gas pro Kilometer.'},
    {s:'#e-replan [data-cockpit]',t:'Cockpit',x:'Vollbild mit dem GPS des Telefons: Instrumente, Soll/Ist gegen die geplante Eco-Fahrt, Spur aufzeichnen und den gemessenen Wind je Höhenband mit dem Modell vergleichen.'}],
  gas:[
    {t:'Gasballon',x:'Langstrecke mit dem Gasballon über bis zu 72 Stunden: Ballast, Nacht, Meer, Lufträume und Sperrgebiete werden berücksichtigt.'},
    {s:'#g-head',t:'1 · Einstellungen',x:'Startorte, Startzeiten (Sonnenuntergang, Nacht, Sonnenaufgang), Ballast und Ziel (Strecke oder Dauer).'},
    {s:'#g-run',t:'2 · Rechnen',x:'Rechnet alle Startorte und -zeiten. Beim Gasballon fährt im Ladebalken der Blaser-Gasballon.'},
    {s:'#g-map',t:'3 · Karte',x:'Gewählte Fahrt mit Steuerplan. Das Sperrgebiet Red PZ ist immer komplett zu sehen; im Ebenen-Menü der Karte kannst du es ein- und ausblenden. Unter der Karte folgt das Vertikalprofil, in dem du die Fahrt anpassen kannst.'},
    {s:'#g-detail',t:'4 · Details und Beobachten',x:'Vertikalprofil mit Anpassen (Höhen je Abschnitt ändern, mehrere Abschnitte waagrecht markieren und gemeinsam verschieben, den Fahrweg anfassen (im Profil oder direkt auf der Karte, dort als grüner Bahnenfächer vom tiefsten bis zum höchsten fahrbaren Fall, daran die Grenzen «max» und «min»): ab dort erscheint ein Korridor und die Höhe des Rests wird beim Ziehen gemeinsam verschoben, Bahn neu rechnen; die Red PZ erscheint als rotes Sperrgebiet «Ground – Unlimited»), Ballast, Wetter unterwegs, METAR/TAF, Briefing und «Fahrt beobachten». Reihenfolge: zuerst Wetter und Rechnung, am Schluss die Lufträume. Das Strasi-Modell rechnet immer mit: derselbe Steuerplan im Mischfeld aus ICON, ECMWF und GFS, gewichtet nach den Messstationen am Startort, dazu der Vergleich mit den einzelnen Modellen (gestrichelt auf der Karte).'},
    {s:'#g-replan',t:'In der Luft neu planen',x:'Position, Höhe und restlichen Ballast eingeben – Fortsetzung mit dem neusten Modelllauf.'},
    {s:'#g-replan [data-cockpit]',t:'Cockpit',x:'Vollbild mit dem GPS des Telefons: Höhe, Steigen, Fahrt, Kurs, Soll/Ist gegen den Plan und der gemessene Wind gegen das Modell – daraus eine Windkorrektur für «Rest der Fahrt neu rechnen».'}],
  nach:[
    {t:'Nachrechnen',x:'Vergleicht deine echte Spur (GPX) mit der damaligen Prognose. Daraus lernt das Strasi-Modell und korrigiert künftig den Wind.'},
    {s:'#n-main',t:'Spur laden und vergleichen',x:'GPX-, KML- oder IGC-Datei wählen oder eine gespeicherte Fahrt nehmen. Die Tabelle zeigt je Höhe, wie stark und aus welcher Richtung der Wind wirklich war. Bei Fahrten der letzten 30 Tage folgt «Alle Modelle im Vergleich»: ICON-D2, ICON-EU, ECMWF, GFS, meteoblue und Strasi gegen deine Spur, der beste mit ★. Unter der gewählten Spur zeigt «Schichten: Wind je Höhe» den Modellwind mit der gefahrenen Höhe.'},
    {s:'#n-map',t:'Karte',x:'Echte Spur und Prognose übereinander.'}],
  lift:[
    {t:'Tragkraft',x:'Rechnet, wie viel dein Ballon bei Temperatur, Höhe und Hüllentemperatur tragen kann – mit Personen, Flaschen und Ausrüstung.'},
    {s:'#l-main',t:'Werte eingeben',x:'Ballon wählen, Gewichte eintragen. Die Ampel zeigt, ob das Abfluggewicht passt.'}],
  live:[
    {t:'Live-Cockpit – Fahrt starten, senden, verfolgen',x:'Diesen Reiter sehen nur Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat. Der rote Punkt blinkt, solange jemand live ist.'},
    {s:'.lv-start',t:'1 · Live starten',x:'Ein Tipp: sobald das Handy eine GPS-Position hat, wird die Fahrt angelegt, das Cockpit öffnet sich und sendet. Mit Plan geht es im Fahrtdetail oder in «Meine Fahrten» mit «Fahrt starten». Aufzeichnung stoppen oder «Fahrt beenden» beendet beides.'},
    {s:'#lv-frame',t:'2 · Verfolgen',x:'Je Fahrt eine Karte: grosser Status (LIVE, beendet, geplant), Pilot, Ballonsymbol und die vier wichtigsten Zahlen – in «Live jetzt», «Beendet» und «Geplant». Oben «Meine Piloten»: Live-Piloten links, «＋» fügt Piloten hinzu. Ein Tipp öffnet das Fenster: oben Karte mit Spur und Trajektorien, darunter Kernzahlen, Plan, Modellvergleich mit Strasi, Profile und Bordwerte.'},
    {t:'3 · Favoriten',x:'Tippe beim Piloten auf ☆ oder suche ihn in «Favoriten». Geht er live, kommt einmal je Fahrt eine Nachricht; ein Tipp darauf öffnet seine Fahrt.'},
    {t:'4 · Nach der Fahrt',x:'Die Fahrt liegt in deinem Fahrtenbuch (GPX/KML), wird mit der echten Spur nachgerechnet, und du bekommst eine Zusammenfassung per E-Mail. Das Strasi-Modell lernt daraus mit.'}],
  setup:[
    {t:'Einstellungen',x:'Hier legst du fest, was für dich fahrbar ist. Alle Ampeln der App richten sich danach.'},
    {s:'#s-main .card',t:'Grenzwerte',x:'Wind, Böen, Sicht, Spread und Wolken – mit Symbolen. Grün = gut, gelb = mit Vorbehalt, rot = nicht fahren.'},
    {s:'#s-main',t:'Ballone und Quellen',x:'Deine Ballone mit Gewichten, Wettermodelle und Datenquellen.'},
    {s:'#annahmen',t:'Annahmen & Grenzen',x:'Aufklappen: was das Tool annimmt (Modelle, Gelände, Lufträume, Fahrphysik) und wo seine Grenzen liegen. Es ist eine Planungshilfe – die Entscheidung liegt beim Piloten.'},
    {s:'#set-log',t:'Log (nur Admin)',x:'Aufklappen: Änderungsprotokoll der App, durchsuchbar. Nur für den Admin sichtbar.'}]
};
const NAME={start:'Erste Fahrt',app:'Überblick',region:'Region',wetter:'Wetterkarte',alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon',nach:'Nachrechnen',lift:'Tragkraft',live:'Live-Cockpit',setup:'Einstellungen'};
const LS={get(){try{return JSON.parse(localStorage.getItem('bwTour')||'{}')||{}}catch(e){return{}}},set(o){try{localStorage.setItem('bwTour',JSON.stringify(o))}catch(e){}}};
const cur=()=>{const s=[...document.querySelectorAll('main section[id^="t-"]')].find(x=>!x.hidden);return s?s.id.slice(2):'region'};
const vis=el=>{if(!el)return false;const r=el.getBoundingClientRect();return r.width>2&&r.height>2};
let st=null;
function close(){if(!st)return;if(st.act){document.removeEventListener('click',st.act,true);document.removeEventListener('change',st.act,true)}st.ov.remove();st.box.remove();st.hl.remove();document.removeEventListener('keydown',st.key);window.removeEventListener('resize',st.pos);window.removeEventListener('scroll',st.pos,true);st=null}
function start(name){close();const all=(T[name]||T.app).filter(x=>!x.mina||(window.BWMINA&&window.BWMINA.M&&window.BWMINA.M.on));/* Mina-Schritt nur, wenn Mina für dieses Konto an ist *//* A-21: Schritte, deren Ziel es gibt, aber noch verborgen ist (späterer Assistent-Schritt, Ergebnis nach dem Rechnen), nicht still weglassen – prep() öffnet den Schritt bzw. sagt, dass der Teil nach dem Rechnen erscheint. Gas: unverändert (nur gemeldet). */
  const steps=name==='start'?all.slice():all.filter(x=>!x.s||vis($(x.s))||(name!=='gas'&&$(x.s)));if(!steps.length)return;
  const o=LS.get();o[name]=1;LS.set(o);
  const ov=document.createElement('div');ov.className='tour-ov';const hl=document.createElement('div');hl.className='tour-hl';const box=document.createElement('div');box.className='tour-box';box.setAttribute('role','dialog');box.setAttribute('aria-live','polite');
  document.body.append(ov,hl,box);st={name,steps,i:0,ov,hl,box};
  st.key=e=>{if(e.key==='Escape')close();else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1)};document.addEventListener('keydown',st.key);
  st.pos=()=>place();window.addEventListener('resize',st.pos);window.addEventListener('scroll',st.pos,true);
  if(name==='start')ov.style.pointerEvents='none';else ov.onclick=()=>close();
  st.act=e=>{if(!st)return;const s=st.steps[st.i];if(!s.act||e.type!==s.act)return;const tg=e.target&&e.target.closest&&e.target.closest(s.on||s.s);if(tg)setTimeout(()=>go(1),s.act==='change'?400:700)};document.addEventListener('click',st.act,true);document.addEventListener('change',st.act,true);
  box.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-tg]');if(!b)return;const g=b.dataset.tg;if(g==='x')close();else go(+g)};
  prep()}
function go(d){if(!st)return;const n=st.i+d;if(n<0)return;if(n>=st.steps.length){if(st.name==='start'){const o=LS.get();o.start=1;o.app=1;LS.set(o)}close();return}st.i=n;st.dir=d;prep()}
/* Schritt vorbereiten: Reiter wechseln, Assistent-Schritt öffnen, auf das Element warten (bis 5 s) – fehlt es, Schritt überspringen */
function prep(){const s=st.steps[st.i];if(!s)return;const my=st;
  if(s.tab&&cur()!==s.tab){const b=$('#tabs button[data-tab="'+s.tab+'"]');if(b)b.click()}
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
function offer(name){const o=LS.get();if(o.off||o[name]||offered[name]||st||!T[name])return;if(document.getElementById('ein-ask')){setTimeout(()=>offer(name),3000);return}offered[name]=1;
  const t=document.createElement('div');t.className='tour-offer';t.innerHTML=name==='start'?'<span><b>Willkommen!</b> Rechne mit mir deine erste Fahrt – mit deinem Ballon und Startplatz (3 Minuten).</span>':'<span><b>Neu hier?</b> Kurze Tour zu «'+NAME[name]+'» (1 Minute).</span><button type="button" class="pri" data-o="go">Tour starten</button><button type="button" data-o="later">Später</button><button type="button" data-o="never" class="tour-skip">Nie mehr anbieten</button>';
  document.body.appendChild(t);const done=()=>t.remove();
  t.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-o]');if(!b)return;const k=b.dataset.o,o2=LS.get();if(k==='go'){done();start(name)}else if(k==='never'){o2.off=1;LS.set(o2);done()}else{done()}};
  if(name!=='start')setTimeout(done,20000)}
function tick(){heads();const o=LS.get();const name=o.start||o.app?cur():'start';setTimeout(()=>offer(name),900)}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#tabs button[data-tab]'))setTimeout(tick,400);if(t.closest('[data-tour]')){e.preventDefault();const m=$('#acct-menu');if(m)m.hidden=true;start(t.closest('[data-tour]').dataset.tour||cur())}});
window.BWTOUR={start,close,T,cur,reset(){LS.set({})}};
/* Start über Link: …/#region&tour (aus der Anleitung) */
function fromLink(){const m=/[#&]tour(?:=([a-z]+))?/.exec(location.hash);if(!m)return;const n=m[1]||cur();const b=document.querySelector('#tabs button[data-tab="'+n+'"]');if(b&&n!==cur())b.click();setTimeout(()=>start(n),b?1200:300)}
setTimeout(fromLink,2600);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(tick,2500));else setTimeout(tick,2500);
})();
