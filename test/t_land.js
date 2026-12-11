// Landeraum: Zeitüberschreitung wird nicht als «keine Daten» gewertet; Nachladen mit kleinerem/grösserem Ausschnitt
const fs=require('fs');const els={};const El=id=>({id,innerHTML:'',dataset:{}});
globalThis.window=globalThis;globalThis.document={querySelector:s=>els[s]||(els[s]=El(s))};
globalThis.B={R:Math.PI/180,dist:(a,b,c,d)=>Math.hypot((a-c)*111.32,(b-d)*111.32*Math.cos(a*Math.PI/180)),extractJSON:x=>typeof x==='string'?JSON.parse(x):x};
const calls=[],hosts=[];let mode='timeout-then-ok';
const poly=(la,lo)=>({type:'way',tags:{landuse:'farmland'},geometry:[[la-.02,lo-.03],[la-.02,lo+.03],[la+.02,lo+.03],[la+.02,lo-.03],[la-.02,lo-.03]].map(p=>({lat:p[0],lon:p[1]}))});
globalThis.BW={esc:s=>String(s),fHM:()=>'12:00',scrape:async u=>{const q=decodeURIComponent(u.split('data=')[1]),bb=q.match(/\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/).slice(1).map(Number),w=(bb[2]-bb[0])*111.32;calls.push(Math.round(w));hosts.push(u.split('/')[2]);
  if(mode==='main-down'){if(/overpass-api\.de/.test(u))throw new Error('HTTP 521');return{rawHtml:JSON.stringify({elements:[poly(50,20)]})}}
  if(mode==='timeout-then-ok')return w>7?{rawHtml:JSON.stringify({elements:[],remark:'runtime error: Query timed out in "query" at line 1 after 46 seconds.'})}:{rawHtml:JSON.stringify({elements:[poly(50,20)]})};
  if(mode==='empty-then-wide')return w>11.5?{rawHtml:JSON.stringify({elements:[poly(50.04,20)]})}:{rawHtml:JSON.stringify({elements:[]})};
  return{rawHtml:JSON.stringify({elements:[]})}}};
globalThis.claude={use:1};
new Function(fs.readFileSync(require('path').join(__dirname,'..','land.js'),'utf8'))();
(async()=>{let bad=0;const ok=(c,t)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',t)};
 const r=()=>({kind:'gas',path:[{lat:49.9,lon:19.9,t:0},{lat:49.96,lon:19.97,t:1e6},{lat:50,lon:20,t:2e6}]});
 await BWL.render(r(),'#g-detail');let h=els['#land-g-detail'].innerHTML;ok(!/keine|nicht abrufbar/.test(h)&&/3 km um den Landeort/.test(h),'Zeitüberschreitung der grossen Abfrage → kleiner Ausschnitt wird bewertet ('+calls.join(',')+' km)');
 mode='empty-then-wide';calls.length=0;els['#land-g-detail'].innerHTML='';const r2=r();r2.path[2].lat=50.0001;await BWL.render(r2,'#g-detail');h=els['#land-g-detail'].innerHTML;ok(/Umkreis von 6 km/.test(h),'nichts erfasst → mit 6 km nachgeladen ('+calls.join(',')+' km)');
 mode='empty';calls.length=0;const r3=r();r3.path[2].lat=50.0002;await BWL.render(r3,'#g-detail');h=els['#land-g-detail'].innerHTML;ok(/auch im Umkreis von 6 km/.test(h),'wirklich leer → klare Meldung nach dem Nachladen');
 mode='main-down';hosts.length=0;const r4=r();r4.path[2].lat=50.0003;await BWL.render(r4,'#g-detail');const h1=hosts.join(',');hosts.length=0;const r5=r();r5.path[2].lat=50.0004;await BWL.render(r5,'#g-detail');
 ok(h1==='overpass-api.de,overpass.kumi.systems'&&hosts.join(',')==='overpass.kumi.systems','gescheiterter Overpass-Server wird bei der nächsten Abfrage nicht wieder zuerst versucht ('+h1+' → '+hosts.join(',')+')');
 process.exit(bad?1:0)})();
