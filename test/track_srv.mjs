/* Lokaler Testserver für «Fahrt verfolgen»: statische Dateien + die echten Functions (track, ingest, me, trips) mit KV im Speicher.
   Simuliert eine laufende Fahrt (Davids Konto) und eine geplante. Ohne Netz: /api/get antwortet leer.
   Aufruf: node test/track_srv.mjs [port]   Anmeldung: Cookie aus GET /__login?u=david|thomas|fremd */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const R=new URL('..',import.meta.url).pathname;
const A=await import(R+'lib/auth.js'),api=await import(R+'functions/api/track/index.js'),ing=await import(R+'functions/api/track/ingest.js'),me=await import(R+'functions/api/me.js'),trips=await import(R+'functions/api/trips.js');
const store=new Map();
const CACHE={get:async(k,o)=>{const v=store.get(k);return v==null?null:(o&&o.type==='json'?JSON.parse(v):v)},put:async(k,v)=>{store.set(k,v)},delete:async k=>{store.delete(k)},list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
const env={CACHE,AUTH:'on',TRACK_USERS:'david@strasmann.eu'};const U={david:'david@strasmann.eu',thomas:'thomas@example.org',fremd:'fremd@example.org'};const CK={};
for(const [k,e] of Object.entries(U)){const u={email:e,vorname:k==='david'?'David':k==='thomas'?'Thomas':'Fremd',name:k==='david'?'Strasmann':k==='thomas'?'Burkhalter':'X',pv:0,ver:true,team:k==='fremd',track:k==='thomas'?true:undefined,follow:k==='thomas'?['david@strasmann.eu']:undefined,plan:'full',until:Date.now()+864e5*300};await CACHE.put('u:'+e,JSON.stringify(u));CK[k]=(await A.makeCookie(env,u)).split(';')[0]}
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
{const old=await post('david',{action:'create',title:'Morgenfahrt Rüegsau',t0:now-3*864e5,kind:'hot'});const r=JSON.parse(store.get('trk:'+old.id));r.status='ended';r.n=1450;r.dist=18.4;r.maxA=1650;r.landed={t:now-3*864e5+80*60000,la:47.05,lo:7.81,a:690,how:'auto'};r.ended=now-3*864e5+90*60000;r.tStart=now-3*864e5;r.arch=true;await CACHE.put('trk:'+old.id,JSON.stringify(r));
 /* Archiv (nur Testdaten): beendete Fahrten über mehrere Monate, für die Admin-Ansicht Jahr → Monat → Tag */
 const T=await import(R+'lib/track.js');await T.archAdd(CACHE,r,await T.pidOf(A.sha,r.owner));await T.bookAdd(CACHE,r.owner,old.id);
 for(let i=0;i<36;i++){const who=i%3?'david':'thomas',t=now-(5+i*9)*864e5-(i%5)*36e5,id='a'+i.toString(16).padStart(15,'0'),e=U[who];
   const x={id,owner:e,pilot:who==='david'?'David S.':'Thomas B.',title:(i%4===3?'Gasfahrt ':'Fahrt ')+(i+1),type:i%4===3?'gas':'hot',status:'ended',t0:t,tStart:t,created:t,ended:t+2*36e5,n:900,dist:10+i%17,maxA:1200+i*20,last:{t:t+(60+i)*60000,la:47,lo:7.7},landed:{t:t+(60+i)*60000,la:47,lo:7.7,how:'auto'},arch:true};
   await CACHE.put('trk:'+id,JSON.stringify(x));await T.bookAdd(CACHE,e,id);await T.archAdd(CACHE,x,await T.pidOf(A.sha,e))}}
/* Spur simulieren: 80 min Fahrt, Punkte alle 4 s, Sendungen à 15 s (wie das Cockpit) */
{const pts=[];let la=46.996,lo=7.66,a=600,rb=180,seq=0;const tA=now-80*60000;
 for(let t=tA;t<=now-3000;t+=4000){const m=(t-tA)/60000;const vs=m<12?2.2:m<55?(Math.sin(m/4)*0.6):m<70?-1.2:0.1;a+=vs*4;la+=0.000055*(1+0.3*Math.sin(m/9));lo+=0.00011*(1+0.4*Math.cos(m/7));
   const drop=(Math.round(m*15)===25*15||Math.round(m*15)===48*15)?8:0;if(drop)rb-=drop;
   pts.push({seq:++seq,t,lat:+la.toFixed(6),lon:+lo.toFixed(6),alt:Math.round(a*10)/10,satellites:11,temperature:+(9-((a-600)/1000)*6.5).toFixed(1),pressure:+(1013*Math.pow(1-a/44330,5.255)).toFixed(1),humidity:Math.round(62+10*Math.sin(m/10)),lidar_distance_m:Math.max(0,a-580-m*1.2),vario_ms:+vs.toFixed(2),remaining_kg:rb,drop_kg:drop||undefined})}
 for(let i=0;i<pts.length;i+=4){const r=JSON.parse(store.get('trk:'+live.id));r.inAt=0;await CACHE.put('trk:'+live.id,JSON.stringify(r));
   await call(ing.onRequestPost,'/api/track/ingest',{method:'POST',headers:{cookie:CK.david,'content-type':'application/json'},body:JSON.stringify({ride:live.id,points:pts.slice(i,i+4)})})}
 const r=JSON.parse(store.get('trk:'+live.id));r.inAt=0;await CACHE.put('trk:'+live.id,JSON.stringify(r))}
/* synthetische Analyse (wie sie das sendende Gerät liefert) – NUR Testdaten für Screenshots: Modellbahnen als versetzte Planbahn */
{const r=JSON.parse(store.get('trk:'+live.id)),P=r.plan,sh=(dl,dn,k)=>P.map((q,i)=>({lat:+(q.lat+dl*i/P.length).toFixed(5),lon:+(q.lon+dn*i/P.length*k).toFixed(5),t:q.t,alt:q.alt}));
 const M={icon_seamless:sh(0.02,0.05,1),ecmwf_ifs025:sh(-0.03,0.02,1),gfs_seamless:sh(0.05,-0.04,1),strasi:sh(0.01,0.03,1)},N={icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',gfs_seamless:'GFS',strasi:'Strasi'},cr={icon_seamless:{k:1.08,dd:6,n:9},ecmwf_ifs025:{k:0.9,dd:-14,n:9},gfs_seamless:{k:1.25,dd:22,n:9},strasi:{k:1.03,dd:3,n:9}};
 const ana={at:Date.now(),src:{kind:'saved',at:now-864e5,title:'Weitfahrt ab Hasle',vers:2},err:'',path:P,models:Object.fromEntries(Object.keys(M).map(k=>{const e=M[k][M[k].length-1];return[k,{n:N[k],e:{lat:e.lat,lon:e.lon,out:false},pts:M[k],corr:cr[k],rest:{lat:e.lat+0.01,lon:e.lon+0.02,pts:[{lat:r.last.la,lon:r.last.lo},{lat:e.lat+0.01,lon:e.lon+0.02}]}}]})),
  weights:[{id:'icon_seamless',share:0.46,prior:null,live:1.31},{id:'ecmwf_ifs025',share:0.31,prior:null,live:0.92},{id:'gfs_seamless',share:0.23,prior:null,live:0.77}],live:{icon_seamless:{n:41,ve:4.2},ecmwf_ifs025:{n:41,ve:7.9},gfs_seamless:{n:41,ve:11.3}},
  lands:[{n:'Gespeichert 10.12., 22:27',lat:47.38,lon:8.42,dist:72,dur:190,ok:true},{n:'Fassung 11.12., 16:27 (automatisch)',lat:47.41,lon:8.51,dist:79,dur:185,ok:true},{n:'Ist-Kurs fortgeschrieben (grob)',lat:47.16,lon:7.97,ist:true}],
  wind:{ref:'strasi',txt:'Wind dreht 3° rechts vom Modell und ist gleich stark (aus 6 Höhenbändern der letzten 40 min).',rows:[[2100,67,10,64,10,3,0,0.9,0],[1800,53,9,49,8,4,1,0.85,0],[1500,40,8,35,8,5,0,0.8,0],[1200,33,8,30,7,3,1,0.8,0],[900,46,10,52,12,-6,-2,0.7,0],[700,61,12,70,13,-9,-1,0.4,0]]}};
 await call(api.onRequestPost,'/api/track',{method:'POST',headers:{cookie:CK.david,'content-type':'application/json'},body:JSON.stringify({action:'ana',id:live.id,ana})});
 await CACHE.put('nach:david@strasmann.eu:live'+live.id,JSON.stringify({ver:3}));const A=JSON.parse(store.get('trka:'+live.id));A.learn={at:Date.now()-120000,n:38,ver:3};await CACHE.put('trka:'+live.id,JSON.stringify(A))}
/* zweite Live-Fahrt (Thomas, Gas) – für die Auswahl bei mehreren Live-Piloten */
if(process.env.TWO){const g=await post('thomas',{action:'create',title:'Gasfahrt Münster',type:'gas'});const pts=[];for(let i=0;i<40;i++)pts.push({seq:i+1,t:now-200000+i*5000,lat:51.96+i*0.0004,lon:7.62+i*0.0008,alt:600+i*5,remaining_kg:240});await call(ing.onRequestPost,'/api/track/ingest',{method:'POST',headers:{cookie:CK.thomas,'content-type':'application/json'},body:JSON.stringify({ride:g.id,points:pts})})}
let VKEY='';{const v=await post('david',{action:'view',id:live.id});VKEY=v.key}
export const LIVE=live.id;
const MIME={'.webp':'image/webp','.webm':'video/webm','.mp4':'video/mp4','.jpg':'image/jpeg','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/json'};
const port=+process.argv[2]||8787;
http.createServer(async(q,s)=>{try{const u=new URL(q.url,'http://localhost:'+port);let p=u.pathname;
  if(p==='/__login'){s.writeHead(302,{'set-cookie':CK[u.searchParams.get('u')]+'; Path=/',location:'/'+(u.searchParams.get('to')||'')});return s.end()}
  /* nur Test: Schlüssel im Speicher auflisten (?p=Präfix) bzw. einen Eintrag ablegen (POST ?k=, Körper = Wert) */
  if(p==='/__kv'){if(q.method==='POST'){const ch=[];for await(const c of q)ch.push(c);store.set(u.searchParams.get('k'),Buffer.concat(ch).toString());s.writeHead(200);return s.end('ok')}
    s.writeHead(200,{'content-type':'application/json'});return s.end(JSON.stringify([...store.keys()].filter(k=>k.startsWith(u.searchParams.get('p')||''))))}
  if(p==='/__view'){s.writeHead(200,{'content-type':'text/plain'});return s.end(VKEY)}
  if(p==='/__live'){s.writeHead(200,{'content-type':'text/plain'});return s.end(live.id)}
  if(p.startsWith('/api/')){const chunks=[];for await(const c of q)chunks.push(c);const body=chunks.length?Buffer.concat(chunks):undefined;
    const req=new Request('http://localhost:'+port+q.url,{method:q.method,headers:q.headers,body:q.method==='GET'||q.method==='HEAD'?undefined:body});
    const pu=await import(R+'functions/api/track/push.js'),vw=await import(R+'functions/api/track/view.js'),ad=await import(R+'functions/api/admin/users.js');
    const ar=await import(R+'functions/api/track/archive.js');const shr=await import(R+'functions/api/share.js'),nch=await import(R+'functions/api/nach.js');const pf=await import(R+'functions/api/prefs.js');const wgt=await import(R+'functions/api/widget.js');const fbu=await import(R+'functions/api/feedback.js'),fba=await import(R+'functions/api/admin/feedback.js');const waa=await import(R+'functions/api/admin/wa.js');
    const map={'/api/admin/wa':q.method==='POST'?waa.onRequestPost:waa.onRequestGet,'/api/feedback':fbu.onRequestPost,'/api/admin/feedback':q.method==='POST'?fba.onRequestPost:fba.onRequestGet,'/api/prefs':q.method==='POST'?pf.onRequestPost:pf.onRequestGet,'/api/track/archive':ar.onRequestGet,'/api/track/push':q.method==='POST'?pu.onRequestPost:pu.onRequestGet,'/api/track/view':vw.onRequestGet,'/api/admin/users':q.method==='POST'?ad.onRequestPost:ad.onRequestGet,'/api/track':q.method==='POST'?api.onRequestPost:api.onRequestGet,'/api/track/ingest':q.method==='POST'?ing.onRequestPost:ing.onRequestGet,'/api/me':me.onRequest,'/api/trips':q.method==='POST'?trips.onRequestPost:trips.onRequestGet,'/api/share':q.method==='POST'?shr.onRequestPost:shr.onRequestGet,'/api/nach':q.method==='POST'?nch.onRequestPost:nch.onRequestGet,'/api/widget':q.method==='POST'?wgt.onRequestPost:wgt.onRequestGet};
    let r=map[p]?await map[p]({request:req,env}):new Response(JSON.stringify({error:true,reason:'offline (Test)'}),{status:503,headers:{'content-type':'application/json'}});
    s.writeHead(r.status,Object.fromEntries(r.headers));return s.end(Buffer.from(await r.arrayBuffer()))}
  if(p==='/')p='/index.html';if(p.endsWith('/'))p+='index.html';if(!path.extname(p)&&fs.existsSync(path.join(R,p+'.html')))p+='.html';const f=path.join(R,p);if(!f.startsWith(R)||!fs.existsSync(f)){s.writeHead(404);return s.end()}
  s.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(s)}catch(e){s.writeHead(500);s.end(String(e&&e.stack||e))}}).listen(port,()=>console.log('bereit '+port+' live '+live.id));
