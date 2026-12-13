/* Datenmenge: Sparmassnahmen dürfen kein Rechenergebnis verändern. Nachgestellte Daten (test/mock.js), kein Netz.
   M2 Modellvergleich: Feld ohne cloud_cover und mit kürzerem Zeitraum (robFd) ergibt dieselbe Bahn (B.replay) und dasselbe Strasi-Mischfeld (blendWind)
   wie das bisherige 8-Tage-Feld mit Wolken. Aufruf: node test/t_datenmenge.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..'),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
globalThis.window=globalThis;for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});
const B=globalThis.B;B.DEM.grids=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;
const far=fs.readFileSync(R+'/far.js','utf8');
/* robFd und RFD aus far.js (unverändert übernommen) */
const RFD=eval(far.match(/RFD=(\[[\d,]+\])/)[1]);const robFd=eval('('+far.match(/function robFd\(tEnd,now\)\{[^\n]*\}/)[0]+')');
/* Variablen wie grid() in far.js (agl=true, noCloud) */
const pl=[950,925,900,850,800,700,600];
const vars=nc=>B.AGL.map(a=>['wind_speed_'+a+'m','wind_direction_'+a+'m']).flat().concat(pl.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa'].concat(nc?[]:['cloud_cover_'+p+'hPa'])).flat());
ok(/concat\(noCloud\?\[\]:\['cloud_cover_'\+p\+'hPa'\]\)/.test(far)&&/await grid\(G,pl,true,null,fdN,m,'Modellvergleich',true\)/.test(far)&&/gas\?await grid\(G,pl,!gas,null,8,m,'Modellvergleich'\)/.test(far),'far.js: Modellvergleich Heissluft ohne Wolken mit fdN, Gas unverändert (8 Tage, mit Wolken)');
const lats=[45.5,46,46.5,47,47.5,48],lons=[6,6.75,7.5,8.25,9,9.75];
const wind=(la,lo,z,k)=>({sp:15+z/120+8*Math.sin(k/7)+(la-46)*3,dir:(250+20*Math.sin(k/11)+(lo-7)*9+z/90+360)%360});
const field=(fd,nc)=>{const om=mock.make(wind,{elev:(a,b)=>400+150*Math.sin(a*3+b)});
  const rows=lats.map(la=>B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:vars(nc).join(','),forecast_days:fd,wind_speed_unit:'kmh',timezone:'GMT'}))));
  return B.buildField(rows,lats,lons,pl)};
const F8=field(8,false),F4=field(4,true);
ok(vars(true).length===29&&vars(false).length===36,'Variablen je Punkt: 36 → 29 (Gewicht max(1,n/10): 3,6 → 2,9)');
ok(!F4.cl&&!!F8.cl&&F4.nh===96&&F8.nh===192,'Feld ohne Wolkenschicht, 96 statt 192 Stunden');
/* Fahrten: Start zu verschiedenen Zeiten, Ende spätestens so, wie robFd 4 Tage wählt */
const t0=F8.t0;let same=0,tot=0,maxd=0;
for(const h0 of[5,17,30,41,55,70,88]){for(const plan of[[600,1500,2500],[2800,1200],[900]]){
  const segs=plan.map((z,i)=>({t0:t0+(h0+i*1.5)*36e5,t1:t0+(h0+(i+1)*1.5)*36e5,z}));const tEnd=segs[segs.length-1].t1;segs[segs.length-1].t1=tEnd+1;
  const fd=robFd(tEnd,t0+3*36e5);if(fd!==4)continue;tot++;
  const a=B.replay(F8,lats[2],lons[2],segs,tEnd),b=B.replay(F4,lats[2],lons[2],segs,tEnd);
  const d=Math.abs(a.lat-b.lat)+Math.abs(a.lon-b.lon);maxd=Math.max(maxd,d);if(d===0&&!!a.out===!!b.out&&a.pts.length===b.pts.length)same++;
  /* Strasi-Mischfeld (blendWind, mit tv0/tv1-Prüfung) aus zwei Modellen */
  const bl=Fs=>({blend:[{F:Fs[0],share:0.6},{F:Fs[1],share:0.4}],elev:500,near:null,lats,lons});
  const c=B.replay(bl([F8,F8]),lats[2],lons[2],segs,tEnd),e=B.replay(bl([F4,F4]),lats[2],lons[2],segs,tEnd);if(c.lat===e.lat&&c.lon===e.lon)same++;tot++}}
ok(tot>=20&&same===tot,'Modellvergleich: Bahnende bitgleich für '+same+' von '+tot+' Bahnen (Einzelmodell und Mischfeld), grösste Abweichung '+maxd);
/* robFd: Feld reicht immer bis Fahrtende + 2 h, sonst 8 Tage wie bisher */
const now=Date.UTC(2026,11,13,15);const d0=Date.UTC(2026,11,13);
ok(robFd(d0+20*36e5,now)===4&&robFd(d0+94*36e5,now)===4&&robFd(d0+94.1*36e5,now)===8&&robFd(d0+7*864e5,now)===8&&RFD.join()==='4,8','robFd: Fahrtende + 2 h ≤ 4 Tage → 4, sonst 8');
ok(RFD.every(f=>f*24-1.001>=(f===4?94:0)),'Randfall: bei 4 Tagen liegt Fahrtende + 10 min vor der letzten Stunde (keine Klemmung an den Feldrand)');
console.log(bad?bad+' FEHLER':'alle '+n+' ok');process.exit(bad?1:0);
