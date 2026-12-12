/* Grosswetterlage: Kartenausschnitt = Bereich der Fahrt, zwei Zoomstufen weiter aussen (Kantenlänge ×4), begrenzt aufs Druckfeld. */
global.window={BW:{esc:x=>x},B:{},VMap:function(){}};global.document={querySelector:()=>null,addEventListener(){}};
require('../synop.js');const Y=window.BWSYN;let n=0,bad=0;const ok=(c,t)=>{n++;if(!c)bad++;console.log((c?'ok   ':'FEHL ')+t)};
const p=[{lat:47.0,lon:7.7},{lat:46.4,lon:8.3},{lat:45.6,lon:8.9}];
let b=Y.rideBox([{i:0,ok:1,path:p}],0);
ok(Math.abs((b.maxLat-b.minLat)-4*1.4)<1e-6&&Math.abs((b.maxLon-b.minLon)-4*1.2)<1e-6,'Kantenlänge = 4 × Bereich der Fahrt (zwei Stufen weiter aussen)');
ok(Math.abs((b.maxLat+b.minLat)/2-46.3)<1e-6&&Math.abs((b.maxLon+b.minLon)/2-8.3)<1e-6,'Mitte = Mitte der Fahrt');
ok(b.maxLat-b.minLat<23&&b.maxLon-b.minLon<38,'deutlich kleiner als ganz Europa');
b=Y.rideBox([{i:0,ok:1,path:p},{i:1,ok:1,path:[{lat:47,lon:7.7},{lat:44.9,lon:11}]}],1);
ok(Math.abs((b.maxLon+b.minLon)/2-9.35)<1e-6,'gewählte Route bestimmt den Ausschnitt');
b=Y.rideBox([{i:0,ok:0,path:p},{i:1,ok:1,path:[{lat:47,lon:7.7},{lat:46.8,lon:7.9}]}],null);
ok(b.maxLat-b.minLat===2&&Math.abs(b.maxLon-b.minLon-2.8)<1e-9,'ohne Auswahl: gültige Routen; sehr kurze Fahrt bekommt einen Mindestausschnitt');
b=Y.rideBox([{i:0,ok:1,path:[{lat:60,lon:28},{lat:61.9,lon:29.9}]}],0);
ok(b.maxLat===62&&b.maxLon===30,'am Rand auf das geladene Druckfeld begrenzt');
ok(Y.rideBox([],null)===null&&Y.rideBox(null)===null,'ohne Fahrt: kein Ausschnitt (Karte zeigt Europa)');
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Ausschnitt-Tests bestanden');process.exit(bad?1:0);
