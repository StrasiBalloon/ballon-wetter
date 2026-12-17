/* GPS-Bereinigung beim Nachrechnen: Sprünge über 150 km/h gelten als Störung, darunter bleibt der Punkt
   (Gasballon im Höhenwind fährt teils über 100 km/h; Grenze von David am 17.12.2026 festgelegt). Aufruf: node test/t_gpsfilter.js */
const fs=require('fs'),vm=require('vm'),path=require('path');
const R=path.join(__dirname,'..');let fail=0;const ok=(c,m)=>{console.log((c?'OK   ':'FEHL ')+m);if(!c)fail++};
const dist=(a,b,c,d)=>{const r=Math.PI/180,x=(d-b)*r*Math.cos((a+c)/2*r),y=(c-a)*r;return Math.hypot(x,y)*6371};
const win={B:{distG:dist,CORR:{}},FAR:{},BW:{SET:{},esc:s=>s,fHM:()=>'',fDH:()=>''}};
const ctx={window:win,document:{readyState:'loading',addEventListener(){},querySelector(){return null}},setTimeout,console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(R,'nach.js'),'utf8'),ctx);
const N=win.BWN;
/* Punkte je 10 min nach Osten, Schritt so gewählt, dass die Geschwindigkeit stimmt */
const trk=kmh=>{const t0=Date.UTC(2026,9,3,18),p=[];for(let i=0;i<6;i++){const km=kmh*i/6;p.push({lat:50,lon:7+km/(6371*Math.cos(50*Math.PI/180))*180/Math.PI,alt:3000,t:t0+i*6e5})}return p};
ok(N.clean(trk(130)).length===6,'130 km/h (schneller Höhenwind) bleibt ganz erhalten');
ok(N.clean(trk(145)).length===6,'145 km/h bleibt erhalten');
ok(N.clean(trk(170)).length<6,'170 km/h wird als Störung verworfen');
const p=trk(60);p.splice(3,0,{lat:51,lon:7.3,alt:3000,t:p[2].t+3e5});ok(N.clean(p).length===6,'einzelner Sprung um 100 km (Spoofing) fällt heraus');
console.log(fail?fail+' Fehler':'alle bestanden');process.exit(fail?1:0);
