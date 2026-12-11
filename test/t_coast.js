// Küstenregel Alpenüberquerung: eine Fahrt, die an der Küste endet, wird gekürzt (Landung mindestens 10 km vorher).
const path=require('path'),{boot}=require(path.join(__dirname,'..','tools','headless.js'));
globalThis.__fetchText=async()=>{throw new Error('im Test nicht verfügbar')};
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
(async()=>{const H=await boot({wait:1500}),{B,A}=H,FAR=globalThis.FAR||H.FAR||globalThis.window.FAR;
  const t0=Date.now()+864e5,mk=(a,b,N)=>{const p=[];for(let i=0;i<=N;i++){const f=i/N;p.push({lat:a[0]+(b[0]-a[0])*f,lon:a[1]+(b[1]-a[1])*f,alt:1500,t:t0+i*5*60000})}p.push({lat:b[0],lon:b[1],alt:2,t:t0+(N+3)*5*60000,desc:true});return p};
  const site={lat:47.019,lon:7.656,n:'Hasle'},run=(a,b)=>{const p=mk(a,b,60),e=p[p.length-1],r={ok:true,far:1,site,t0,path:p,end:{lat:e.lat,lon:e.lon,t:e.t},dflown:B.dist(site.lat,site.lon,e.lat,e.lon),warns:[],maxAlt:1500};return[r,A.coastCut(r,null)]};
  let[r,c]=run([43.77,11.25],[43.68,10.29]);            // Arnotal von Florenz an die Küste bei Pisa
  ok(FAR.nearSea(43.68,10.29),'Ausgangslage: Landeort liegt an der Küste');
  ok(c===true&&!FAR.nearSea(r.end.lat,r.end.lon)&&FAR.isLand(r.end.lat,r.end.lon)!==false,'gekürzt: neuer Landeort hält die 10-km-Regel ein ('+r.end.lat.toFixed(2)+'°N '+r.end.lon.toFixed(2)+'°E, '+r.coastCut+' km kürzer)');
  ok(r.coastCut>=8&&r.coastCut<60&&r.path[r.path.length-1].desc&&r.end.t>r.path[r.path.length-2].t&&r.dur===r.end.t-r.t0,'Bahn endet mit Abstieg am neuen Landeort, Fahrzeit und Strecke angepasst');
  [r,c]=run([45.6,8.7],[45.2,9.2]);                     // Landung in der Po-Ebene: bleibt unverändert
  ok(c===false&&r.coastCut==null&&r.path.length===62,'Landung im Binnenland bleibt unverändert');
  console.log(bad?bad+' FEHLER':'alle '+n+' Küsten-Tests bestanden');process.exit(bad?1:0)})().catch(e=>{console.log('Abbruch',e&&e.stack||e);process.exit(1)});
