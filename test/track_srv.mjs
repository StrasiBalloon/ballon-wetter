/* Lokaler Testserver für «Fahrt verfolgen»: statische Dateien + die echten Functions (track, ingest, me, trips) mit KV im Speicher.
   Simuliert eine laufende Fahrt (Davids Konto) und eine geplante. Ohne Netz: /api/get antwortet leer.
   Aufruf: node test/track_srv.mjs [port]   Anmeldung: Cookie aus GET /__login?u=david|thomas|fremd */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const R=new URL('..',import.meta.url).pathname;
const A=await import(R+'lib/auth.js'),api=await import(R+'functions/api/track/index.js'),ing=await import(R+'functions/api/track/ingest.js'),me=await import(R+'functions/api/me.js'),trips=await import(R+'functions/api/trips.js');
const store=new Map();
const CACHE={get:async(k,o)=>{const v=store.get(k);return v==null?null:(o&&o.type==='json'?JSON.parse(v):v)},put:async(k,v)=>{store.set(k,v)},delete:async k=>{store.delete(k)},list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
const env={CACHE,AUTH:'on',TRACK_USERS:'david@strasmann.eu,thomas@example.org'};const U={david:'david@strasmann.eu',thomas:'thomas@example.org',fremd:'fremd@example.org'};const CK={};
for(const [k,e] of Object.entries(U)){const u={email:e,vorname:k==='david'?'David':k==='thomas'?'Thomas':'Fremd',name:k==='david'?'Strasmann':k==='thomas'?'Burkhalter':'X',pv:0,ver:true,team:k==='fremd',plan:'full',until:Date.now()+864e5*300};await CACHE.put('u:'+e,JSON.stringify(u));CK[k]=(await A.makeCookie(env,u)).split(';')[0]}
const H='http://localhost';
const call=async(fn,path,o)=>{const r=await fn({request:new Request(H+path,o),env});return r};
/* gespeicherte Fahrt (für Zuordnung) */
const now=Date.now(),t0=now-95*60000;
{let a=[Math.round(t0/60000)],la=Math.round(46.996*1e4),lo=Math.round(7.660*1e4);a.push(la,lo,0,70);for(let i=0;i<24;i++)a.push(18+(i%3),38,8,i<8?12:i>18?-16:1);
 await CACHE.put('trip:david@strasmann.eu:abcd1234ef',JSON.stringify({id:'abcd1234ef',email:'david@strasmann.eu',kind:'weit',title:'Weitfahrt ab Hasle',created:now-864e5,t0,t1:t0+3*36e5,site:{id:'hasle',n:'Hasle',lat:46.996,lon:7.66,elev0:580},set:{},sum:{ok:true,lv:0,end:{lat:47.38,lon:8.42},dist:72,dur:190,maxAlt:2300,warns:['Luftraum CTR Zürich in 8 km'],notes:[]},path:btoa(a.join(',')),vers:[{at:now-864e5,sum:{ok:true,lv:0,end:{lat:47.38,lon:8.42},dist:72,dur:190,maxAlt:2300,warns:[]},path:btoa(a.join(',')),by:'save'},{at:now-6*36e5,sum:{ok:true,lv:1,end:{lat:47.41,lon:8.51},dist:79,dur:185,maxAlt:2400,warns:[]},path:'',by:'auto'}],watch:true,arch:false,hist:[],runs:1}))}
const post=(c,b)=>call(api.onRequestPost,'/api/track',{method:'POST',headers:{cookie:CK[c],'content-type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());
const live=await post('david',{action:'create',trip:'abcd1234ef',kind:'weit'});
await post('thomas',{action:'create',title:'Gasballon-Training Münster',t0:now+26*36e5+17*60000,kind:'gas',plan:[{lat:51.96,lon:7.62},{lat:52.3,lon:8.4},{lat:52.6,lon:9.6}]});
await post('david',{action:'create',title:'Abendfahrt Emmental',t0:now+5*36e5+42*60000,kind:'hot'});
{const old=await post('david',{action:'create',title:'Morgenfahrt Rüegsau',t0:now-3*864e5,kind:'hot'});const r=JSON.parse(store.get('trk:'+old.id));r.status='ended';r.n=1450;r.dist=18.4;r.maxA=1650;r.landed={t:now-3*864e5+80*60000,la:47.05,lo:7.81,a:690,how:'auto'};r.ended=now-3*864e5+90*60000;await CACHE.put('trk:'+old.id,JSON.stringify(r))}
/* Spur simulieren: 80 min Fahrt, Punkte alle 4 s, Sendungen à 15 s (wie das Cockpit) */
{const pts=[];let la=46.996,lo=7.66,a=600,rb=180,seq=0;const tA=now-80*60000;
 for(let t=tA;t<=now-3000;t+=4000){const m=(t-tA)/60000;const vs=m<12?2.2:m<55?(Math.sin(m/4)*0.6):m<70?-1.2:0.1;a+=vs*4;la+=0.000055*(1+0.3*Math.sin(m/9));lo+=0.00011*(1+0.4*Math.cos(m/7));
   const drop=(Math.round(m*15)===25*15||Math.round(m*15)===48*15)?8:0;if(drop)rb-=drop;
   pts.push({seq:++seq,t,lat:+la.toFixed(6),lon:+lo.toFixed(6),alt:Math.round(a*10)/10,satellites:11,temperature:+(9-((a-600)/1000)*6.5).toFixed(1),pressure:+(1013*Math.pow(1-a/44330,5.255)).toFixed(1),humidity:Math.round(62+10*Math.sin(m/10)),lidar_distance_m:Math.max(0,a-580-m*1.2),vario_ms:+vs.toFixed(2),remaining_kg:rb,drop_kg:drop||undefined})}
 for(let i=0;i<pts.length;i+=4){const r=JSON.parse(store.get('trk:'+live.id));r.inAt=0;await CACHE.put('trk:'+live.id,JSON.stringify(r));
   await call(ing.onRequestPost,'/api/track/ingest',{method:'POST',headers:{cookie:CK.david,'content-type':'application/json'},body:JSON.stringify({ride:live.id,points:pts.slice(i,i+4)})})}
 const r=JSON.parse(store.get('trk:'+live.id));r.inAt=0;await CACHE.put('trk:'+live.id,JSON.stringify(r))}
export const LIVE=live.id;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/json'};
const port=+process.argv[2]||8787;
http.createServer(async(q,s)=>{try{const u=new URL(q.url,'http://localhost:'+port);let p=u.pathname;
  if(p==='/__login'){s.writeHead(302,{'set-cookie':CK[u.searchParams.get('u')]+'; Path=/',location:'/'+(u.searchParams.get('to')||'')});return s.end()}
  if(p==='/__live'){s.writeHead(200,{'content-type':'text/plain'});return s.end(live.id)}
  if(p.startsWith('/api/')){const chunks=[];for await(const c of q)chunks.push(c);const body=chunks.length?Buffer.concat(chunks):undefined;
    const req=new Request('http://localhost:'+port+q.url,{method:q.method,headers:q.headers,body:q.method==='GET'||q.method==='HEAD'?undefined:body});
    const map={'/api/track':q.method==='POST'?api.onRequestPost:api.onRequestGet,'/api/track/ingest':q.method==='POST'?ing.onRequestPost:ing.onRequestGet,'/api/me':me.onRequest,'/api/trips':q.method==='POST'?trips.onRequestPost:trips.onRequestGet};
    let r=map[p]?await map[p]({request:req,env}):new Response(JSON.stringify({error:true,reason:'offline (Test)'}),{status:503,headers:{'content-type':'application/json'}});
    s.writeHead(r.status,Object.fromEntries(r.headers));return s.end(Buffer.from(await r.arrayBuffer()))}
  if(p==='/')p='/index.html';const f=path.join(R,p);if(!f.startsWith(R)||!fs.existsSync(f)){s.writeHead(404);return s.end()}
  s.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(s)}catch(e){s.writeHead(500);s.end(String(e&&e.stack||e))}}).listen(port,()=>console.log('bereit '+port+' live '+live.id));
