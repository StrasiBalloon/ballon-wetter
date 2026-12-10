// Zwischenserver /api/get: Wetter landet im Cloudflare-Cache (kostenlos), nicht mehr im KV (Tagesgrenze 1000 Schreibvorgänge)
const g=await import(new URL('../functions/api/get.js',import.meta.url));let n=0,bad=0;const ok=(c,t)=>{n++;if(!c)bad++;console.log(c?'ok  ':'FAIL',t)};
const edge=new Map(),kv=new Map();let puts=0,calls=0;
globalThis.caches={default:{match:async r=>{const x=edge.get(r.url);return x?new Response(x.b,{headers:x.h}):undefined},put:async(r,res)=>{edge.set(r.url,{b:await res.text(),h:Object.fromEntries(res.headers)})}}};
const CACHE={getWithMetadata:async k=>({value:kv.has(k)?new Response(kv.get(k)).body:null,metadata:{t:Date.now()}}),get:async()=>null,put:async(k,v)=>{puts++;kv.set(k,v)}};
globalThis.fetch=async()=>{calls++;return new Response('{"hourly":{"time":[]}}',{headers:{'content-type':'application/json'}})};
const run=async(url,env)=>{const w=[];const r=await g.onRequest({request:new Request('https://dev.balloonmanager.com/api/get?url='+encodeURIComponent(url),{headers:{'cf-access-authenticated-user-email':'pilot@example.org'}}),env:Object.assign({CACHE},env||{}),waitUntil:p=>w.push(p)});await r.text();await Promise.all(w);return r};
const wx='https://api.open-meteo.com/v1/forecast?latitude=47&longitude=7.6&hourly=temperature_2m';
let r=await run(wx,{KV_WEATHER:'off'});ok(r.headers.get('x-bw-cache')==='MISS'&&calls===1&&puts===0&&edge.size===1,'KV_WEATHER=off (Gratis-Tarif): Wetter nur im Cloudflare-Cache, kein Schreibvorgang im KV');
r=await run(wx,{KV_WEATHER:'off'});ok(r.headers.get('x-bw-cache')==='HIT'&&calls===1&&puts===0,'zweiter Abruf: Treffer aus dem Cloudflare-Cache, kein neuer Abruf');
r=await run(wx+'&x=1');ok(puts===1&&edge.size===2,'Standard (bezahlter Tarif): Wetter im Cloudflare-Cache und im gemeinsamen KV');
{const w=[];const ed=await run('https://ensemble-api.open-meteo.com/v1/ensemble?latitude=46.8&longitude=8.0&hourly=wind_speed_10m',{KV_WEATHER:'off'});ok(ed.status!==403,'Ensemble-Host (Open-Meteo) wird vom Zwischenserver zugelassen, kein 403 «Quelle nicht erlaubt» (Status '+ed.status+')')}
console.log(bad?bad+' FEHLER':'alle '+n+' Zwischenserver-Tests bestanden');process.exit(bad?1:0);
