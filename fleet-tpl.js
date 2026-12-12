/* Vorlagen für Ballone (Tragkraft): Flaschentypen und Flotte «Blaser Ballooning Team». Geladen von app.js und «Mein Profil».
   Herkunft der Werte steht je Eintrag (src) bzw. im Kommentar; Herstellervorlagen nur mit belegten Werten (docs/daten-fehlen.md). */
(function(r){
r.CYL_TPL={
  VA50:{n:'Schroeder VA 50',l:43,kg:21,empty:15},VA70:{n:'Schroeder VA 70',l:60,kg:30,empty:18},
  WK:{n:'Worthington klein',l:40,kg:20,empty:14},WG:{n:'Worthington gross',l:60,kg:30,empty:19},
  UM20:{n:'Ultramagic M20',l:40,kg:20,empty:15},UM30:{n:'Ultramagic M30',l:60,kg:30,empty:20},UM40:{n:'Ultramagic M40',l:80,kg:40,empty:24},
  C57:{n:'Cameron 57 L',l:45,kg:23,empty:20},C75:{n:'Cameron 75 L',l:60,kg:30,empty:22},C90:{n:'Cameron 90 L',l:72,kg:36,empty:26},
  KK:{n:'Kubicek King',l:82,kg:41,empty:24},KP:{n:'Kubicek Prince',l:72,kg:36,empty:22},KQ:{n:'Kubicek Queen',l:61,kg:31,empty:20}};
/* Flotte nach Typ. Hüllen nach Angabe Blaser (M-145: noch offen), Korb 40 kg, Kleinmaterial 10 kg (Tabelle), Brenner BMK-008 einfach 15 kg / MK-32 doppelt 24 kg.
   Volumen nach Ultramagic-Handbuch (die Tabelle rundet auf 2000/3600 m³ auf), max. Abfluggewicht B-70 und M-120 aus der Tabelle. Flaschen: Worthington (klein) und V70 (Schroeder VA 70). */
r.FLEET_TPL_BLASER=[
  {id:'B-55',vol:1549,mtow:500,bask:40,burn:15,env:45,misc:10,cyl:{WK:2},o2:false,gas:'B70',src:'Volumen/Abfluggewicht Ultramagic Suppl. 46'},
  {id:'B-70',vol:1982,mtow:686,bask:40,burn:15,env:60,misc:10,cyl:{WK:4},o2:false,gas:'B70',src:'Abfluggewicht und Gasverbrauch aus der Tabelle'},
  {id:'M-120',vol:3400,mtow:1365,bask:40,burn:24,env:95,misc:10,cyl:{VA70:4,WK:2},o2:false,gas:'M120',src:'Abfluggewicht und Gasverbrauch aus der Tabelle'},
  {id:'M-130',vol:3680,mtow:1365,bask:40,burn:24,env:100,misc:10,cyl:{VA70:4,WK:2},o2:false,gas:'M120',src:'Ultramagic FM04'},
  {id:'M-145',vol:4105,mtow:1436,bask:40,burn:24,env:167,misc:10,cyl:{VA70:4,WK:2},o2:false,gas:'M120',src:'Ultramagic FM04 – Hülle Standardgewicht, bitte euer Gewicht eintragen',chk:1}];
})(typeof window!=='undefined'?window:globalThis);
