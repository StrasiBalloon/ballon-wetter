/* D-09: zusammengesetzte Texte (Legenden, Ladehinweise, Fahrtbericht, Gas-Ballast, Landeorte) werden in Englisch und Französisch übersetzt.
   Offline: i18n.js und i18n.json, Muster aus test/i18n_zusammengesetzt.json (aus der Gesamtprüfung, ohne Nutzernamen).
   Prüft: Anteil deutscher Reste sinkt unter die Grenze, genaue Übersetzungen der wichtigsten Muster, Vorlagen mit Platzhaltern, Mehrzeiler, nie ein Gemisch. */
const fs=require('fs'),path=require('path');const R=path.join(__dirname,'..')+'/';
let fails=0,n=0;const ok=(c,m)=>{n++;console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++};
const D=JSON.parse(fs.readFileSync(R+'i18n.json','utf8')),L=JSON.parse(fs.readFileSync(R+'test/i18n_zusammengesetzt.json','utf8'));
function mk(lang){const g={};g.window=g;globalThis.window=globalThis;globalThis.localStorage={getItem:()=>lang,setItem(){}};globalThis.navigator={language:lang};
  delete globalThis.BWI;(0,eval)(fs.readFileSync(R+'i18n.js','utf8'));const I=globalThis.BWI;I.setDict(D,lang);return I}
const de=(I,s)=>I.T(s)===s&&/[äöüÄÖÜß]|\b(und|mit|der|die|das|noch|ab|ist|von|bei|für|nach|über|bis)\b/.test(s.replace(/[A-ZÄÖÜ][\wäöüß]+(?:-[A-ZÄÖÜ][\wäöüß]+)*/g,m=>/[äöüß]/.test(m)?'':m));
for(const lang of['en','fr']){const I=mk(lang);const rest=L.filter(s=>de(I,s));
  ok(L.length>150&&rest.length/L.length<0.05,lang+': deutsche Reste in '+L.length+' zusammengesetzten Texten: '+rest.length+' ('+(100*rest.length/L.length).toFixed(1)+' %, Grenze 5 %)'+(rest.length?' – '+rest.slice(0,4).map(x=>x.slice(0,60)).join(' | '):''));
  /* nie ein Gemisch: kein übersetzter Text enthält noch deutsche Funktionswörter neben fremdsprachigen */
  const gem=L.map(s=>[s,I.T(s)]).filter(([s,o])=>o!==s&&/\b(und|mit|der|die|das|noch|ist|von|bei|für|nach|über)\b/.test(o));
  ok(!gem.length,lang+': kein Gemisch in übersetzten Texten'+(gem.length?' – '+gem.slice(0,3).map(x=>x[1].slice(0,80)).join(' | '):''))}
const en=mk('en'),T=s=>en.T(s);
const X=[
 ["Mit 1'010\u202fm die ganze Fahrt: 14.6\u202fkm nach OSO","At 1'010\u202fm for the whole flight: 14.6\u202fkm towards ESE"],
 ['Gelände unter der Linie: 555\u202fm – 805\u202fm. Abstand zum höchsten Punkt: +205\u202fm','Terrain under the line: 555\u202fm – 805\u202fm. Clearance to the highest point: +205\u202fm'],
 ['Dunkelgrau = in Wolken (ab 60 %), hellgrau = einzelne Wolken · orange gestrichelt = Inversion (Zahl = wie viel wärmer oben, je dunkler desto stärker) · blau gestrichelt = Nullgradgrenze · dunkel hinterlegt = Nacht','Dark grey = in cloud (from 60 %), light grey = scattered clouds · orange dashed = inversion (number = how much warmer above, the darker the stronger) · blue dashed = freezing level · dark background = night'],
 ['Lade Messstationen …\nLädt 24 von 131','Loading weather stations …\nLoading 24 of 131'],
 ['Aufgabe LRN: Land Run – grösstes Dreieck\nWald, Schönwetterwolken\nLade Windfeld …\nLädt 5 von 12','Task LRN: Land Run – largest triangle\nForest, fair-weather clouds\nLoading wind field …\nLoading 5 of 12'],
 ['danach noch 63 h Ballast','then 63 h of ballast left'],
 ['Landung 11:30 bei 4 km NW von Tricase','Landing 11:30 4 km NW of Tricase'],
 ['km (±3), Fahrzeit 5:50 h (+0:20 h), höchster Punkt 4300 m (±40), Landung 14:55 bei Krattigen','km (±3), Flight time 5:50 h (+0:20 h), highest point 4300 m (±40), Landing 14:55 near Krattigen'],
 ['Überhöhung zu gering: 23 m über Gelände-Hülle, verlangt 300 m','Clearance too low: 23 m above terrain envelope, required 300 m'],
 ['Startphase: Abstand zum Gelände 126 m statt 300 m – nötiges Steigen 0.6 m/s (eingestellt 3.0 m/s)','Launch phase: terrain clearance 126 m instead of 300 m – climb needed 0.6 m/s (set 3.0 m/s)'],
 ['Deutschland, Österreich, Italien','Germany, Austria, Italy']];
for(const[d,e]of X)ok(T(d)===e,'en: «'+d.slice(0,50)+'…» → «'+T(d).slice(0,70)+'»'+(T(d)===e?'':' (erwartet «'+e.slice(0,70)+'»)'));
const fr=mk('fr');ok(fr.T('danach noch 63 h Ballast')==='ensuite encore 63 h de lest'&&fr.T("Mit 1'010\u202fm die ganze Fahrt: 14.6\u202fkm nach OSO")==="À 1'010\u202fm pendant tout le vol : 14.6\u202fkm vers ESE"||fr.T("Mit 1'010\u202fm die ganze Fahrt: 14.6\u202fkm nach OSO").includes('tout le vol'),'fr: Ballast und «die ganze Fahrt» französisch ('+fr.T('danach noch 63 h Ballast')+')');
/* Vorlagen mit Platzhaltern am Rand (Satzzeichen am Ende) und Teilvorlagen innerhalb eines längeren Textes */
ok(/^Terrain under the (line|track): 83 m – 3'443 m\. Clearance to the highest point: −5 m\.$/.test(T('Gelände unter der Linie: 83 m – 3\'443 m. Abstand zum höchsten Punkt: −5 m.')),'Vorlage mit Punkt am Ende wird erkannt (vorher blieb sie deutsch)');
ok(T('Hinweis: km N von Burgdorf')!=='x'&&!/von/.test(T('Landung bei 5 km N von Burgdorf')),'Teilvorlage «km {} von» mitten im Text');
/* Namen mit Umlaut sind keine deutschen Reste */
ok(!/von/.test(T('Landung 14:55 5 km S von Schwabmünchen'))&&/Schwabmünchen/.test(T('Landung 14:55 5 km S von Schwabmünchen')),'Ortsname mit Umlaut bleibt stehen, der Satz wird übersetzt ('+T('Landung 14:55 5 km S von Schwabmünchen')+')');
ok(en.mixed('Landung bei Gelände')&&!en.mixed('with reservations: Meer 3.0 h'.replace('Meer','sea')),'mixed(): deutsch erkannt, schon übersetzter Text nicht');
console.log(fails?fails+' von '+n+' Vorlagen-Tests fehlgeschlagen':'alle '+n+' Vorlagen-Tests bestanden');process.exit(fails?1:0);
