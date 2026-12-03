const vm=require('vm'),fs=require('fs');const ctx={console,Math,Date,JSON,Float32Array,Uint8Array,Map,Set,Infinity};ctx.window=ctx;ctx.self=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../core.js','utf8'),ctx);const B=ctx.B;
// unten Wind aus Ost 10 km/h (Drift W), oben aus Nord 40 km/h (Drift S)
const wind=(a,b,z,t)=>z<1200?B.uv(10,90):B.uv(40,0);
const P={lowMin:22,lowAgl:120,top:2750,holdMin:8,climb:4.5,sink:5.5};
const p=B.flight(wind,()=>570,47.019,7.656,570,0,P),e=p[p.length-1];
const lo=p.filter(q=>q.ph===0).pop();
console.log('dauer',e.min,'max',Math.max(...p.map(q=>q.alt)),'tief-ende',lo.min,B.dist(47.019,7.656,lo.lat,lo.lon).toFixed(2),B.bearing(47.019,7.656,lo.lat,lo.lon).toFixed(0),'end alt',e.alt,'lowalt',lo.alt);
let mc=0,ms=0;for(let i=1;i<p.length;i++){const r=(p[i].alt-p[i-1].alt)/30;mc=Math.max(mc,r);ms=Math.max(ms,-r)}
console.log('maxclimb',mc,'maxsink',ms,'end',B.dist(lo.lat,lo.lon,e.lat,e.lon).toFixed(1),B.bearing(lo.lat,lo.lon,e.lat,e.lon).toFixed(0));
if(mc>4.5001||ms>5.5001||Math.abs(lo.alt-690)>1||e.alt!==570||Math.abs(B.bearing(47.019,7.656,lo.lat,lo.lon)-270)>2)throw new Error('FAIL');
