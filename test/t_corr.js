/* R-06: Die Windkorrektur (B.CORR aus nachgerechneten Fahrten) gilt genau EINMAL – auch im Strasi-Mischfeld.
   windF0 = Modellwind ohne Korrektur (auch für Mischfelder), windF = mit Korrektur. Aufruf: node test/t_corr.js */
const path=require('path'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
require(R+'/core.js');const B=globalThis.B,near=(a,b,e)=>Math.abs(a-b)<=e;
const nh=6,t0=Date.UTC(2026,11,13,6);const mkS=()=>{const h={};const c=v=>Array(nh).fill(v);
 for(const a of B.AGL){h['wind_speed_'+a+'m']=c(36);h['wind_direction_'+a+'m']=c(270)}
 for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200]]){h['wind_speed_'+p+'hPa']=c(36);h['wind_direction_'+p+'hPa']=c(270);h['geopotential_height_'+p+'hPa']=c(g)}
 return{elev:500,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};
const F=B.buildField([[mkS(),mkS()],[mkS(),mkS()]],[46,47.5],[7,9],B.PL_REG);
const Fb={blend:[{F,share:1}],elev:500,lats:F.lats,lons:F.lons,tv0:F.tv0,tv1:F.tv1};
const sp=w=>Math.hypot(w[0],w[1])*3.6,hd=w=>B.heading(w[0],w[1]),t=t0+36e5;
Object.assign(B.CORR,{k:1.2,dd:10,on:true});
const a=B.windF(F,46.8,7.7,1500,t),b=B.windF(Fb,46.8,7.7,1500,t);
ok(near(sp(a),43.2,0.1)&&near(hd(a),100,0.1),'Einzelmodell mit Korrektur ×1.2/+10°: '+sp(a).toFixed(1)+' km/h nach '+hd(a).toFixed(1)+'°');
ok(near(sp(b),43.2,0.1)&&near(hd(b),100,0.1),'Strasi-Mischfeld, gleiches Modell: '+sp(b).toFixed(1)+' km/h nach '+hd(b).toFixed(1)+'° (vorher 51.8 km/h, 110°)');
const c=B.windF0(Fb,46.8,7.7,1500,t);ok(near(sp(c),36,0.1)&&near(hd(c),90,0.1),'windF0 des Mischfelds ist ohne Korrektur (36 km/h nach 90°)');
{const Fg=Object.assign({},Fb,{corrTwice:true}),g=B.windF(Fg,46.8,7.7,1500,t);ok(near(sp(g),51.8,0.1)&&near(hd(g),110,0.1),'Gasballon (corrTwice, Entscheid Eigentümer): wie auf main '+sp(g).toFixed(1)+' km/h nach '+hd(g).toFixed(1)+'°')}
ok(/single:false,corrTwice:type==='gas'\}/.test(require('fs').readFileSync(R+'/far.js','utf8')),'strasiBlend setzt corrTwice nur für den Gasballon');
Object.assign(B.CORR,{k:1,dd:0,on:false});const d=B.windF(Fb,46.8,7.7,1500,t);ok(near(sp(d),36,0.1),'Korrektur aus: unverändert 36 km/h');
console.log(bad?bad+' von '+n+' Korrektur-Tests fehlgeschlagen':'alle '+n+' Korrektur-Tests bestanden');process.exit(bad?1:0);
