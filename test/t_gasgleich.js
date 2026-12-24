/* Gasballon bleibt bitgleich zu main (Entscheid Eigentümer): gasSim, Gas-Startwetter (evalHour mit nd:false) und das Strasi-Mischfeld
   des Gasballons (corrTwice) werden mit core.js/farcore.js aus origin/main und aus der Arbeitskopie gerechnet und verglichen.
   Ohne git/origin/main wird der Test übersprungen. Aufruf: node test/t_gasgleich.js
   Seit 16.12.2026 rechnet der Gasballon nach Temperatur (farcore gasSimT). Die alte Rechnung bleibt als interne Rückfallebene (opt.thermo===false,
   kein Benutzerschalter) und wird hier weiter bitgleich zu main geprüft; Temperaturmodell: test/t_gastemp.js. */
const fs=require('fs'),vm=require('vm'),path=require('path'),{execFileSync}=require('child_process'),R=path.join(__dirname,'..'),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
/* Vergleichsstand seit dem Livegang 3.0 (24.12.2026): der letzte Stand von main davor (5924803), fest abgelegt in test/basis/ –
   origin/main ist seither der neue Stand und taugt nicht mehr als Vergleich. */
const main=f=>fs.readFileSync(path.join(__dirname,'basis',f),'utf8');
const mk=get=>{const c={console,Math,Date,JSON,Float32Array,Int16Array,Uint8Array,Map,Set,Array,Object,Number,String,isFinite,isNaN,parseInt,parseFloat,Infinity,NaN};c.window=c;c.globalThis=c;vm.createContext(c);
  for(const f of['core.js','farcore.js'])vm.runInContext(get(f),c,{filename:f});c.B.DEM.grids=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;c.FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));return c};
const A=mk(main),Bn=mk(f=>fs.readFileSync(R+'/'+f,'utf8'));
const lats=[44,47,50,53,56],lons=[];for(let x=-2;x<=24.1;x+=3.5)lons.push(+x.toFixed(1));const PL=[950,925,850,700,600,500];
const field=(C,w)=>{const om=mock.make(w,{}),rows=lats.map(la=>C.B.parseOM(om('https://x/v1/forecast?'+C.B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:PL.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa']).flat().join(','),forecast_days:4,timezone:'GMT'}))));return C.B.buildField(rows,lats,lons,PL)};
const t0=Date.UTC(2026,10,30,17),W=[['West 40',()=>({sp:40,dir:260})],['Süd 30 (Alpen)',(la,lo,z)=>({sp:z<1500?15:30,dir:180})],['NW 70',()=>({sp:70,dir:315})]];
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='number'&&!isFinite(v)?String(v):v);
for(const [nm,w] of W)for(const corr of [false,true]){
  const go=C=>{Object.assign(C.B.CORR,corr?{k:1.15,dd:8,on:true}:{k:1,dd:0,on:false});const F=field(C,w);const o={};
    o.lp=J([[47.02,7.66],[48.42,10.93]].map(q=>C.FAR.gasSim(F,q[0],q[1],t0,{forbid:[]},{K:40,thermo:false})));const g=C.FAR.gasSim(F,51.57,6.99,t0,{forbid:[]},{K:40,thermo:false});o.gl=J(g);o.ok=(g.ok?1:0)+JSON.parse(o.lp).filter(x=>x.ok).length;
    const Fb={blend:[{F,share:0.6,corr:{b:[{k:1.3,dd:12}]}},{F,share:0.4}],elev:500,near:{lat:47.02,lon:7.66},bucket:()=>0,lats:F.lats,lons:F.lons,tv0:F.tv0,tv1:F.tv1,single:false,corrTwice:true};
    o.bl=J([0,600,1500,3000].map(z=>C.B.windF(Fb,47.1,7.8,z,t0+3*36e5)))+J(C.B.replay(Fb,47.02,7.66,[{t0,t1:t0+6*36e5,z:1500}],t0+6*36e5));return o};
  const a=go(A),b=go(Bn);ok(a.lp===b.lp&&a.gl===b.gl&&a.bl===b.bl,'Gas «'+nm+'», Korrektur '+(corr?'an':'aus')+': gasSim (Hasle, Augsburg, Gladbeck; '+b.ok+' mit Landung) und Gas-Mischfeld bitgleich zu main');
}
/* Gas-Startwetter: evalHour mit den Gas-Grenzen (nd:false) auch bei fehlenden Werten wie auf main */
{const sites=[{lat:47.02,lon:7.66}],th={wGo:15,wNo:19.5,gGo:20,gNo:26,pGo:0.2,pNo:1,visGo:5,visNo:2,capeGo:500,capeNo:800,spread:-99};
 const go=(C,nd)=>{const S=C.B.parseOM(mock.make(()=>({sp:12,dir:240}))(C.B.urlSurface(sites)))[0];for(const k of['wind_gusts_10m','visibility','cape','precipitation'])S.h[k]=S.h[k].map((v,i)=>i%3?v:null);
   return J([5,6,7,8,30].map(i=>C.B.evalHour(S,S.t[i],nd?Object.assign({nd:false},th):th)))};
 ok(go(A,false)===go(Bn,true),'Gas-Startwetter mit Lücken (nd:false): gleiches Urteil wie auf main')}
console.log(bad?bad+' von '+n+' Gas-Vergleichstests fehlgeschlagen':'alle '+n+' Gas-Vergleichstests bestanden (bitgleich zu origin/main)');process.exit(bad?1:0);
