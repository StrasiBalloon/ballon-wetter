/* T-02: «einheitliche Schicht» (uniLayer, Tabelle Wind & Wolken) nach der Beschleunigung (Richtung/Tempo je Höhe einmal gerechnet) liefert
   genau dasselbe wie die alte dreifache Schleife – 400 zufällige Windprofile, Vergleich auf Gleichheit. Aufruf: node test/t_unilayer.js */
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;require(R+'/core.js');const B=globalThis.B;
const src=fs.readFileSync(R+'/app.js','utf8'),cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const NEW=new Function('B',cut('function meanWind(','function uniLayer(')+';'+cut('function uniLayer(','function mwCells(')+';return uniLayer')(B);
/* alte Fassung (vor T-02) wörtlich */
const OLD=new Function('B',cut('function meanWind(','function uniLayer(')+`;function uniLayer(wind,zLo,zHi,t){const st=50,Z=[],U=[];for(let z=zLo;z<=zHi+1;z+=st){Z.push(z);U.push(wind(z,t))}
  const ang=(a,b)=>Math.abs(((a-b+540)%360)-180),hd=w=>B.heading(w[0],w[1]),sp=w=>Math.hypot(w[0],w[1])*3.6;let best=null;
  for(let i=0;i<Z.length;i++){if(sp(U[i])<5)continue;let su=0,sv=0;
    for(let j=i;j<Z.length;j++){if(sp(U[j])<5)break;su+=U[j][0];sv+=U[j][1];const mh=B.heading(su,sv);let okk=true;for(let k=i;k<=j;k++)if(ang(hd(U[k]),mh)>20){okk=false;break}if(!okk)break;
      if(Z[j]-Z[i]>=500&&(!best||Z[j]-Z[i]>best.hi-best.lo))best={lo:Z[i],hi:Z[j]}}}
  if(!best)return null;const w=meanWind(wind,best.lo,best.hi,t);return Object.assign(best,{w})};return uniLayer`)(B);
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;let same=0,hit=0;
for(let n=0;n<400;n++){const k=[rnd()*360,rnd()*60,rnd()*40,rnd()*20,rnd()],wind=(z,t)=>{const d=k[0]+k[1]*Math.sin(z/700+k[4]*6)+k[3]*Math.cos(z/230),s=(k[2]+z/150*k[4])/3.6;return[-s*Math.sin(d*Math.PI/180),-s*Math.cos(d*Math.PI/180)]};
  const a=OLD(wind,500,4500,0),b=NEW(wind,500,4500,0);if(JSON.stringify(a)===JSON.stringify(b))same++;if(a)hit++}
console.log((same===400?'ok  ':'FAIL')+' uniLayer neu = alt in '+same+' von 400 Profilen ('+hit+' mit Schicht)');
console.log(same===400?'alle 1 Schicht-Tests bestanden':'1 von 1 Schicht-Tests fehlgeschlagen');process.exit(same===400?0:1);
