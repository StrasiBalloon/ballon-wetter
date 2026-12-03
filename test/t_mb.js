const vm=require('vm'),fs=require('fs');const ctx={console,Math,Date,JSON,Float32Array,Uint8Array,Map,Set,Infinity};ctx.window=ctx;ctx.self=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../core.js','utf8'),ctx);const B=ctx.B;
const t0=Date.UTC(2026,11,1,0)/1000,time=[];for(let i=0;i<72;i++)time.push(t0+i*3600);
const D={time};const H={950:540,900:990,850:1460,800:1950,750:2470,700:3010,650:3590,600:4210,550:4860,500:5570};
for(const p in H){D['windspeedprofile_'+p+'_mb']=time.map(()=>36);D['winddirectionprofile_'+p+'_mb']=time.map(()=>270);D['heightprofile_'+p+'_mb']=time.map(()=>H[p])}
D.windspeedprofile_925_mb=time.map(()=>99);
const wrapped={payload:{rawHtml:JSON.stringify({metadata:{latitude:47.02,longitude:7.66,height:569,modelrun_utc:'x'},units:{},data_1h:D})}};
const j=B.mbFind(wrapped);const S=B.mbParse(j,47.019,7.656);
const F=B.buildField([[S]],[47.019],[7.656],B.PL_MB);
const p=B.traj((a,b,z,t)=>B.windF(F,a,b,z,t),47.019,7.656,1500,S.t[8],60),e=p[p.length-1];
const d=B.dist(47.019,7.656,e.lat,e.lon),br=B.bearing(47.019,7.656,e.lat,e.lon);
console.log('dist',d.toFixed(2),'bearing',br.toFixed(1),'valid',F.tv0===S.t[0]);
if(Math.abs(d-36)>0.3||Math.abs(br-90)>1)throw new Error('FAIL');
try{B.mbParse(B.mbFind('{"error":true,"error_message":"Invalid API key"}'))}catch(x){console.log('err ok:',x.message)}
console.log(B.mbUrl(47.019,7.656,'KEY','NEMS4'));
