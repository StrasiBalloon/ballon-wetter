/* Ranglisten (Top 10): höchstens 2 Fenster je Kalendertag (Zeitzone des Startplatzes) und Startplatz, die übrigen eingeklappt;
   Liste 10 bei einem Tag, je weiterem abgefragtem Tag +5, höchstens 30. Reine Auswahl: Reihenfolge und Ergebnisse unverändert.
   Aufruf: node test/t_top.js */
const path=require('path'),fs=require('fs'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
require(R+'/core.js');const B=globalThis.B;
const H=(d,h)=>Date.UTC(2026,11,d,h-1);/* Ortszeit Zürich (MEZ) → UTC */
const S={a:{id:'a',lat:47,lon:7.6},b:{id:'b',lat:46.9,lon:7.8}};
const row=(s,d,h,k)=>({site:S[s],t0:H(d,h),k});
ok(typeof B.pickTop==='function','B.pickTop vorhanden');
if(typeof B.pickTop==='function'){
 /* 3 Fenster gleicher Tag und Platz → 2 sichtbar, 1 eingeklappt */
 let L=[row('a',14,7,1),row('a',14,8,2),row('a',14,9,3)],P=B.pickTop(L);
 ok(P.list.length===2&&P.list[0].r.k===1&&P.list[1].r.k===2&&P.list[1].more.length===1&&P.list[1].more[0].k===3,'gleicher Tag, gleicher Platz: 2 sichtbar, 1 unter «+ 1 weitere»');
 ok(P.limit===10,'ein Tag: Liste bis 10');
 /* verschiedene Plätze gleicher Tag: je 2 */
 L=[row('a',14,7,1),row('b',14,7,2),row('a',14,8,3),row('b',14,8,4),row('a',14,9,5),row('b',14,9,6)];P=B.pickTop(L);
 ok(P.list.map(x=>x.r.k).join()==='1,2,3,4'&&P.list[2].more.map(r=>r.k).join()==='5'&&P.list[3].more.map(r=>r.k).join()==='6','zwei Plätze am selben Tag: je 2 sichtbar, Reihenfolge unverändert');
 /* Tageswechsel um Mitternacht (Ortszeit) */
 L=[row('a',14,23,1),row('a',14,22,2),row('a',15,0,3),row('a',14,21,4)];P=B.pickTop(L);
 ok(P.list.map(x=>x.r.k).join()==='1,2,3'&&P.list[1].more.map(r=>r.k).join()==='4','00:00 Ortszeit gehört zum neuen Tag (23:00 und 00:00 sind verschiedene Tage)');
 /* zwei Tage → längere Liste */
 L=[];for(let d=14;d<=15;d++)for(const s of['a','b'])for(let h=6;h<=12;h++)L.push(row(s,d,h,L.length));
 P=B.pickTop(L);ok(P.limit===15&&P.list.length===8,'zwei Tage: Liste bis 15 (hier 8 = 2 Tage × 2 Plätze × 2)');
 const many=[];for(let d=1;d<=9;d++)for(let s=0;s<3;s++)for(let h=6;h<=8;h++)many.push({site:{id:'s'+s,lat:46+s*0.1,lon:7},t0:H(d,h),k:many.length});
 P=B.pickTop(many);ok(P.limit===30&&P.list.length===30,'9 Tage: höchstens 30');
 ok(B.pickTop(many,{days:3}).limit===20,'abgefragte Tage vom Aufrufer: 3 Tage → 20');
 /* reine Auswahl: nichts verändert, nichts erfunden */
 const L0=JSON.stringify(many);B.pickTop(many);ok(JSON.stringify(many)===L0,'Eingabe unverändert (keine Rechnung, keine Bewertung)');
 const seen=P.list.flatMap(x=>[x.r].concat(x.more));ok(seen.every(r=>many.includes(r))&&new Set(seen).size===seen.length,'nur vorhandene Einträge, keiner doppelt');
 ok(P.list.every((x,i,A)=>!i||many.indexOf(A[i-1].r)<many.indexOf(x.r)),'sichtbare Reihenfolge = ursprüngliche Rangfolge');
 ok(B.pickTop(many.slice(0,0)).list.length===0,'leere Liste bleibt leer');
}
/* Einbau: alle Ranglisten aus Startplatz × Startzeit nutzen die Regel, Gasballon nicht */
const far=fs.readFileSync(R+'/far.js','utf8');
ok(/function top10\(o\)\{[^]*?B\.pickTop/.test(far),'top10 (gemeinsame Rangliste) wählt mit B.pickTop aus');
ok(/top10\(\{perDay:false,title:'Gasfahrten'/.test(far),'Gasballon: perDay:false (unverändert)');
console.log(bad?bad+' von '+n+' Ranglisten-Tests fehlgeschlagen':'alle '+n+' Ranglisten-Tests bestanden');process.exit(bad?1:0);
