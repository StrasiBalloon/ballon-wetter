/* Klare GELB-Fehler aus der Prüfung (G-02, G-05, G-08, G-25). Aufruf: node test/t_gelb.js */
const path=require('path'),fs=require('fs'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const near=(a,b,e)=>a!=null&&Math.abs(a-b)<=(e||1e-6);
/* G-02: Eingaben mit Tausendertrennzeichen */
{const U=require(R+'/units.js');U.set({});
 const C=[['1,500',1500],['1.500',1500],["1'500",1500],['1 500',1500],['12,500',12500],['1,500,000',1500000],['1.500.000',1500000],['1.500,5',1500.5],['1,500.5',1500.5],['1,5',1.5],['1.5',1.5],['0,250',0.25],['0.250',0.25],['12,50',12.5],['3400',3400],['-1,5',-1.5]];
 const bad2=C.filter(([s,v])=>!near(U.parse('mass',s),v));ok(!bad2.length,'G-02 Eingaben: «1,500»/«1.500»/«1\'500» = 1500, «1,5» = 1.5, «0,250» = 0.25, «1.500,5» = 1500.5'+(bad2.length?' – FALSCH: '+bad2.map(([s])=>s+' → '+U.parse('mass',s)).join(' | '):''));
 U.set({alt:'ft'});ok(near(U.parse('alt','1,500 ft'),457.2),'G-02: «1,500 ft» = 457 m (nicht 0,46 m)');U.set({});}
/* G-05: Datumsgrenze ±180° */
{require(R+'/core.js');const B=globalThis.B;
 ok(near(B.dist(0,179.5,0,-179.5),111.32,0.5)&&near(B.distG(0,179.5,0,-179.5),111.32,0.5),'G-05 Distanz über die Datumsgrenze: 0°/179.5° → 0°/−179.5° = '+B.dist(0,179.5,0,-179.5).toFixed(1)+' km (vorher 39 964 km)');
 ok(near(B.bearing(0,179.5,0,-179.5),90,0.01)&&near(B.bearing(0,-179.5,0,179.5),270,0.01),'G-05 Kurs über die Datumsgrenze: 90° (vorher 270°)');
 const p=B.advance(0,179.99,100,0,3600);ok(p[1]>=-180&&p[1]<180&&near(p[1],-176.78,0.05),'G-05 advance: Länge bleibt in −180…180 ('+p[1].toFixed(2)+', vorher 183.2)');
 ok(B.dist(47,7,46,9)===Math.hypot((9-7)*Math.cos((47+46)/2*B.R)*111.32,(46-47)*111.32),'G-05: Werte fern der Datumsgrenze bitgleich wie bisher');}
console.log(bad?bad+' von '+n+' GELB-Tests fehlgeschlagen':'alle '+n+' GELB-Tests bestanden');process.exit(bad?1:0);
