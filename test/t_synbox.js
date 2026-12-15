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
/* Karte & Lage (wxmap.js rideBB, 15.12.2026, Korrektur David 07:43): Ausschnitt = Fahrtgebiet mit etwas Rand, je Fahrart; «grösserer Ausschnitt» = ×4 */
{const src=require('fs').readFileSync(__dirname+'/../wxmap.js','utf8'),f=src.slice(src.indexOf('function rideBB('),src.indexOf('/* Isobaren auf kleinem Ausschnitt'));
 const boxOf=G=>[G.lat0,G.lat0+(G.ny-1)*G.d,G.lon0,G.lon0+(G.nx-1)*(G.dlon||G.d)];const rideBB=new Function('boxOf',f+';return rideBB')(boxOf);
 const T={region:[{lat:47.009,lon:7.725},{lat:46.98,lon:7.68}],alpen:[{lat:47,lon:7.7},{lat:45.6,lon:8.9}],weit:[{lat:47,lon:7.7},{lat:48.5,lon:10.9}],eco:[{lat:47,lon:7.7},{lat:47.3,lon:8.2}],gas:[{lat:51.6,lon:12.3},{lat:41,lon:28.8}]};
 for(const k in T){const P=T[k],b=rideBB({path:P}),a=Math.min(P[0].lat,P[1].lat),bb=Math.max(P[0].lat,P[1].lat),c=Math.min(P[0].lon,P[1].lon),d=Math.max(P[0].lon,P[1].lon);
   const inS=P.every(q=>q.lat>b.minLat&&q.lat<b.maxLat&&q.lon>b.minLon&&q.lon<b.maxLon),h=b.maxLat-b.minLat,w=b.maxLon-b.minLon,w4=rideBB({path:P},null,true);
   ok(inS&&h<=(bb-a)*1.4+0.03&&w<=(d-c)*1.4+0.05&&(w4.maxLat-w4.minLat)>=h*2.4,k+': Ausschnitt = Fahrtgebiet mit Rand ('+h.toFixed(2)+'° × '+w.toFixed(2)+'°), keine Mindestgrösse; «grösser» = ×4')}
 const G={fine:true,lat0:38,lon0:5,ny:21,nx:21,d:1,dlon:1.5},P=T.gas,b=rideBB({path:P},G,true);
 ok(b.minLat>=38-1e-9&&b.maxLat<=58+1e-9&&b.minLon<=12.3&&b.maxLon>=28.8,'Gas ×4: auf das geladene Wetterfeld begrenzt, Start und Landung bleiben im Ausschnitt')}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Ausschnitt-Tests bestanden');process.exit(bad?1:0);
