/* Vorlagen für Ballone (Tragkraft): Flaschentypen und Flotte «Blaser Ballooning Team». Geladen von app.js und «Mein Profil».
   Herkunft der Werte steht je Eintrag (src) bzw. im Kommentar; Herstellervorlagen nur mit belegten Werten (docs/daten-fehlen.md). */
(function(r){
r.CYL_TPL={
  VA50:{n:'Schroeder VA 50',l:43,kg:21,empty:15},VA70:{n:'Schroeder VA 70',l:60,kg:30,empty:18},
  WK:{n:'Worthington klein',l:40,kg:20,empty:14},WG:{n:'Worthington gross',l:60,kg:30,empty:19},
  UM20:{n:'Ultramagic M20',l:40,kg:20,empty:15},UM30:{n:'Ultramagic M30',l:60,kg:30,empty:20},UM40:{n:'Ultramagic M40',l:80,kg:40,empty:24},
  C57:{n:'Cameron 57 L',l:45,kg:23,empty:20},C75:{n:'Cameron 75 L',l:60,kg:30,empty:22},C90:{n:'Cameron 90 L',l:72,kg:36,empty:26},
  KK:{n:'Kubicek King',l:82,kg:41,empty:24},KP:{n:'Kubicek Prince',l:72,kg:36,empty:22},KQ:{n:'Kubicek Queen',l:61,kg:31,empty:20}};
/* Flotte «Blaser Ballooning Team», Korb je Ballon von David bestätigt (Dezember 2026): B-55/B-70 mit Tekno CT-03 und BMK-008 einfach,
   M-120/M-130 mit Tekno CT-02 und MK-32 doppelt. Grenze = Lmax der Kombination Hülle/Korb laut Handbuch (tpl.lim, Quelle tpl.src);
   Korbmasse laut Supplement 39 (39.6.3), Korb-Zuladung und Insassenzahl laut 39.D (tpl.korb). Hüllen und Brenner: Angabe Blaser.
   Werte gespiegelt aus maker-tpl.js (test/t_fleet.js prüft die Übereinstimmung). M-145: ohne Tekno, unverändert, bitte prüfen. */
const S39='Ultramagic Supplement 39 «Tekno» Baskets, Issue 12',S46='Ultramagic Supplement 46 B-series Envelopes, Issue 3',FM='Ultramagic FM04';
const KORB={
  'CT-02':{k:'CT-02',leer:49,maxLoad:581,occ:[[4,[0,2,4],2],[3,[0,2,4],3],[1,[2,4],4]],src:S39+', 39.6.3 (S. 7 of 8) und 39.D (S. 8 of 8)'},
  'CT-03':{k:'CT-03',leer:38,maxLoad:450,occ:[[4,[0,2,4],1],[2,[0,2,4],2],[0,[2,4],3]],src:S39+', 39.6.3 (S. 7 of 8) und 39.D (S. 8 of 8)'}};
r.FLEET_TPL_BLASER=[
  {id:'B-55',vol:1549,mtow:500,bask:38,burn:15,env:45,misc:10,cyl:{WK:2},o2:false,gas:'B70',korb:'CT-03',src:'B-55 mit Tekno CT-03',
   tpl:{id:'um-B-55',mtom:null,lim:500,rmtom:475,src:S46+', 46.5.2 (S. 2 of 5): B-55 mit CT-03 Lmax 500 kg',korb:KORB['CT-03']},
   hinw:{env:'Hülle 45 kg Angabe Blaser (Handbuch: typisch 43 kg, '+S46+', 46.6.3)',burn:'BMK-008 einfach 15 kg (Angabe Blaser)'}},
  {id:'B-70',vol:1982,mtow:550,bask:38,burn:15,env:60,misc:10,cyl:{WK:4},o2:false,gas:'B70',korb:'CT-03',src:'B-70 mit Tekno CT-03',
   tpl:{id:'um-B-70',mtom:null,lim:550,rmtom:575,src:S46+', 46.5.2 (S. 2 of 5): B-70 mit CT-03 Lmax 550 kg',korb:KORB['CT-03']},
   hinw:{env:'Hülle 60 kg Angabe Blaser (Handbuch: typisch 50 kg, '+S46+', 46.6.3)',burn:'BMK-008 einfach 15 kg (Angabe Blaser)'}},
  {id:'M-120',lbl:'M-120+',vol:3400,mtow:794,bask:49,burn:24,env:95,misc:10,cyl:{VA70:4,WK:2},o2:false,gas:'M120',korb:'CT-02',chk:1,src:'M-120+ mit Tekno CT-02',
   tpl:{id:'um-M-120',mtom:1173,lim:794,src:S39+', 39.5.2 (S. 6 of 8): M-120 mit CT-02 Lmax 794 kg',korb:KORB['CT-02']},
   hinw:{typ:'«M-120+» (Angabe Blaser): Typbezeichnung und Volumen laut Kennblatt/Flughandbuch des Ballons noch zu bestätigen – bis dahin vorsichtig M-120 (3400 m³, Lmax 794 kg mit CT-02)',burn:'MK-32 doppelt 24 kg (Angabe Blaser); wahlweise BMK-008 einfach laut '+FM+' 5.4 (S. 5.6) zulässig'},burnOk:[24,15]},
  {id:'M-130',vol:3680,mtow:807,bask:49,burn:24,env:100,misc:10,cyl:{VA70:4,WK:2},o2:false,gas:'M120',korb:'CT-02',src:'M-130 mit Tekno CT-02',
   tpl:{id:'um-M-130',mtom:1365,lim:807,src:S39+', 39.5.2 (S. 6 of 8): M-130 mit CT-02 Lmax 807 kg',korb:KORB['CT-02']},
   hinw:{burn:'MK-32 doppelt 24 kg (Angabe Blaser). BMK-008 einfach an M-130 laut '+FM+' 5.4 (S. 5.6) nicht zulässig'},burnOk:[24]},
  {id:'M-145',vol:4105,mtow:1436,bask:40,burn:24,env:167,misc:10,cyl:{VA70:4,WK:2},o2:false,gas:'M120',src:'Ultramagic FM04 – Hülle Standardgewicht, bitte euer Gewicht eintragen',chk:1,
   hinw:{typ:'M-145 ohne Tekno-Korb: bitte prüfen (Korb, Hüllengewicht)'}}];
/* Werte der alten Vorlage (bis Dezember 2026), für die Migration gespeicherter Kopien */
r.FLEET_TPL_BLASER_ALT={'B-70':{vol:1982,mtow:686},'M-120':{vol:3400,mtow:1365},'M-130':{vol:3680,mtow:1365}};
})(typeof window!=='undefined'?window:globalThis);
