/* Windfeld schneller aufbauen (31.12.2026, Rechenzeit): B.buildField sucht die Datenreihen je Punkt einmal heraus und legt die festen Höhen in einem Durchgang
   durch das Profil. Geprüft wird, dass das Feld dabei Wert für Wert dasselbe ist wie auf dem alten Weg (buildProfile + profAt + scal je Höhe, hier unverändert
   als Vergleich nachgebaut): Wind, Wolken, Temperatur, Druckflächen, Gültigkeit – auch mit Lücken, hohem Gelände, ohne bodennahe Winde und ohne Wolken/Temperatur.
   Dazu: B.uniLayer-Ersatz in app.js wird in test/t_schichtgleich.mjs geprüft.
   Aufruf: node test/t_feldgleich.mjs */
import fs from 'fs';import vm from 'vm';import path from 'path';import {createRequire} from 'module';import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url),R=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const c={console,Math,Date,JSON,Float32Array,Float64Array,Int16Array,Uint8Array,Uint8ClampedArray,Map,Set,WeakMap,WeakSet,Array,Object,Number,String,Boolean,RegExp,Error,isFinite,isNaN,parseInt,parseFloat,Infinity,NaN,Intl,Symbol,Promise,setTimeout};
c.window=c;c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync(R+'/core.js','utf8'),c,{filename:'core.js'});
const B=c.B,DZ=100,NZ=B.ZTOP/DZ+1;/* Tabellenhöhe des Felds aus dem Rechenkern (bis 1.1.2027 71 Stufen, seit 2.1.2027 78: 0–7700 m für «Höhe durchgehen» bis FL250) */
/* ---- alter Weg (Stand vor dem 31.12.2026), unverändert ---- */
function alt(rows,lats,lons,pl){
  const S0=rows[0][0],nh=S0.t.length,F={t0:S0.t[0],nh,tEnd:S0.t[nh-1],lats,lons,tab:[],e:[],valid:new Uint8Array(nh).fill(1)};
  rows.forEach((row,iy)=>{F.tab[iy]=[];F.e[iy]=[];row.forEach((S,ix)=>{
    const tb=new Float32Array(nh*NZ*2);F.e[iy][ix]=S.elev||0;
    for(let i=0;i<nh;i++){const p=B.buildProfile(S,i,pl);if(!p.npl||p.length<2)F.valid[i]=0;
      for(let k=0;k<NZ;k++){const w=B.profAt(p,k*DZ);tb[(i*NZ+k)*2]=w[0];tb[(i*NZ+k)*2+1]=w[1]}}
    F.tab[iy][ix]=tb;
    if(pl.some(q=>S.h['cloud_cover_'+q+'hPa'])){F.cl=F.cl||[];F.cl[iy]=F.cl[iy]||[];const cb=new Uint8Array(nh*NZ);
      for(let i=0;i<nh;i++){const pts=[];for(const q of pl){const g=S.h['geopotential_height_'+q+'hPa'],c=S.h['cloud_cover_'+q+'hPa'];if(g&&c&&g[i]!=null&&c[i]!=null)pts.push([g[i],c[i]])}
        if(pts.length){pts.sort((a,b)=>a[0]-b[0]);for(let k=0;k<NZ;k++)cb[i*NZ+k]=Math.round(B.scal(pts,k*DZ))}}
      F.cl[iy][ix]=cb}
    if(pl.some(q=>S.h['temperature_'+q+'hPa'])){F.tt=F.tt||[];F.tt[iy]=F.tt[iy]||[];const tb2=new Int16Array(nh*NZ),el=S.elev||0;
      if(!F.ttv)F.ttv=new Uint8Array(nh).fill(1);
      for(let i=0;i<nh;i++){const pts=[];for(const a of [2,80,120,180]){const v=S.h['temperature_'+a+'m'];if(v&&v[i]!=null)pts.push([el+a,v[i]])}
        const top=pts.length?pts[pts.length-1][0]:el;for(const q of pl){const g=S.h['geopotential_height_'+q+'hPa'],c=S.h['temperature_'+q+'hPa'];if(g&&c&&g[i]!=null&&c[i]!=null&&g[i]>top+50)pts.push([g[i],c[i]])}
        if(pts.length<2)F.ttv[i]=0;if(pts.length){pts.sort((a,b)=>a[0]-b[0]);for(let k=0;k<NZ;k++)tb2[i*NZ+k]=Math.round(B.scal(pts,k*DZ)*10)}}
      F.tt[iy][ix]=tb2}
    {const ps=pl.filter(q=>S.h['geopotential_height_'+q+'hPa']).sort((a,b)=>b-a);if(ps.length>=2){if(!F.gpl)F.gpl=ps;if(F.gpl===ps||F.gpl.join()===ps.join()){F.gp=F.gp||[];F.gp[iy]=F.gp[iy]||[];
      const gb=new Float32Array(nh*ps.length).fill(NaN);for(let i=0;i<nh;i++)ps.forEach((q,j)=>{const v=S.h['geopotential_height_'+q+'hPa'][i];if(v!=null&&isFinite(v))gb[i*ps.length+j]=v});F.gp[iy][ix]=gb}}}
  })});
  let a=-1,b=-1;for(let i=0;i<nh;i++)if(F.valid[i]){if(a<0)a=i;b=i}
  F.tv0=a<0?Infinity:F.t0+a*3600000;F.tv1=b<0?-Infinity:F.t0+b*3600000;return F}
/* ---- Vergleich: alle Tabellen Wert für Wert (NaN = NaN, −0 ≠ 0) ---- */
const same=(x,y)=>{if(x===y)return 0;if(!x||!y||x.length!==y.length)return 1e9;let d=0;for(let i=0;i<x.length;i++)if(!Object.is(x[i],y[i]))d++;return d};
function cmp(A,Bf){let d=0,vals=0;const grid=(a,b)=>{if(!a&&!b)return;if(!a||!b||a.length!==b.length){d+=1e9;return}for(let y=0;y<a.length;y++){if(!a[y]&&!b[y])continue;if(!a[y]||!b[y]||a[y].length!==b[y].length){d+=1e9;continue}for(let x=0;x<a[y].length;x++){const p=a[y][x],q=b[y][x];if(p==null&&q==null)continue;if(typeof p==='number'){vals++;if(!Object.is(p,q))d++}else{vals+=p?p.length:0;d+=same(p,q)}}}};
  grid(A.tab,Bf.tab);grid(A.e,Bf.e);grid(A.cl,Bf.cl);grid(A.tt,Bf.tt);grid(A.gp,Bf.gp);d+=same(A.valid,Bf.valid);d+=(A.ttv||Bf.ttv)?same(A.ttv,Bf.ttv):0;
  for(const k of['t0','nh','tEnd','tv0','tv1'])if(!Object.is(A[k],Bf[k]))d++;if(String(A.gpl)!==String(Bf.gpl))d++;if(!!A.cl!==!!Bf.cl||!!A.tt!==!!Bf.tt||!!A.gp!==!!Bf.gp)d++;return{d,vals}}
const rng=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
const wx=(la,lo,z,k)=>({sp:z<1200?9+3*Math.sin(k/5+lo):z<3000?35+la%3:65+10*Math.cos(k/9),dir:((z<1200?300:z<3000?352:20)+12*Math.sin((k||0)/5)+(lo-8)*6+360)%360});
const PLS={alpen:[950,925,900,850,800,750,700,650,600,550,500,450,400],gas:[1000,975,950,925,900,850,800,700,600,500],weit:[950,925,900,850,800,700,600]};
function rowsOf(lats,lons,pl,o){o=o||{};const om=mock.make(wx,{elev:o.elev||((la,lo)=>Math.round(300+900*Math.abs(Math.sin(la*7+lo*3)))),rh:(la,lo,z,k)=>50+40*Math.sin(la*3+lo+k/4)});
  const vars=(o.noAgl?[]:B.AGL.map(a=>['wind_speed_'+a+'m','wind_direction_'+a+'m']).flat()).concat(pl.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa'].concat(o.noCloud?[]:['cloud_cover_'+p+'hPa']).concat(o.noTemp?[]:['temperature_'+p+'hPa'])).flat()).concat(o.noTemp?[]:['temperature_2m','temperature_80m','temperature_120m','temperature_180m']);
  return lats.map(la=>B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:vars.join(','),forecast_days:o.days||3,timezone:'GMT'}))))}
let seed=5;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const CASES=[
  ['Alpenfeld (bodennah + 13 Druckflächen, Wolken, Temperatur)',()=>rowsOf(rng(45,47.4,0.3),rng(6.6,10.2,0.4),PLS.alpen),PLS.alpen],
  ['Gasfeld Europa (10 Druckflächen, ohne bodennahe Winde, ohne Temperatur)',()=>rowsOf(rng(38,62,3),rng(-10,32,3.5),PLS.gas,{noAgl:1,noTemp:1}),PLS.gas],
  ['Weitfahrt (7 Druckflächen, ohne Wolken und Temperatur)',()=>rowsOf(rng(43.5,51.5,1),rng(2,14,1.5),PLS.weit,{noCloud:1,noTemp:1}),PLS.weit],
  ['hohes Gelände (Punkte auf 1500–3900 m: untere Druckflächen fallen weg)',()=>rowsOf(rng(45.8,46.6,0.2),rng(7,8.6,0.4),PLS.alpen,{elev:(la,lo)=>Math.round(1500+2400*Math.abs(Math.sin(la*11+lo*5)))}),PLS.alpen],
  ['mit Lücken (einzelne Werte und ganze Stunden fehlen, eine Druckfläche fehlt an einem Punkt ganz)',()=>{const rows=rowsOf(rng(46,47,0.25),rng(7,9,0.5),PLS.alpen);
    for(const row of rows)for(const S of row)for(const k of Object.keys(S.h)){if(k==='time')continue;const a=S.h[k];for(let i=0;i<a.length;i++)if(rnd()<0.03)a[i]=null}
    for(const k of Object.keys(rows[1][2].h))if(k!=='time')for(const i of [5,6,30])rows[1][2].h[k][i]=null;delete rows[0][1].h.wind_speed_700hPa;delete rows[2][0].h.cloud_cover_850hPa;delete rows[2][3].h.temperature_2m;delete rows[3][1].h.geopotential_height_500hPa;return rows},PLS.alpen],
  ['gleiche Höhen zweier Stützpunkte und Stützpunkte genau auf dem 100-m-Raster',()=>{const rows=rowsOf(rng(46,46.5,0.25),rng(7,8,0.5),PLS.alpen,{elev:()=>500});
    for(const row of rows)for(const S of row){const g8=S.h.geopotential_height_850hPa,g7=S.h.geopotential_height_800hPa,g9=S.h.geopotential_height_900hPa;for(let i=0;i<g8.length;i++){if(i%3===0)g7[i]=g8[i];if(i%4===0)g9[i]=1000;if(i%5===0)g8[i]=1500}}return rows},PLS.alpen]];
let tAlt=0,tNeu=0;
for(const [nm,mk,pl] of CASES){const rows=mk(),lats=rows.map((_,i)=>i),lons=rows[0].map((_,i)=>i);
  const t1=performance.now(),a=alt(rows,lats,lons,pl),t2=performance.now(),b=B.buildField(rows,lats,lons,pl),t3=performance.now(),r=cmp(a,b);tAlt+=t2-t1;tNeu+=t3-t2;
  let inv=0;for(const v of b.valid)if(!v)inv++;
  ok(!r.d&&r.vals>10000,nm+': '+r.vals+' Werte gleich (Abweichungen '+r.d+(inv?', '+inv+' Stunden ungültig':'')+')')}
console.log('     Rechenzeit Feldaufbau in diesem Lauf: alter Weg '+Math.round(tAlt)+' ms, neu '+Math.round(tNeu)+' ms');
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests bestanden (Windfeld schneller aufgebaut, gleiche Werte)');process.exit(bad?1:0);
