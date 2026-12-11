/* Live-Tracking «Fahrt verfolgen»: Berechtigung (nur TRACK_USERS), Ingest-Prüfung, Blöcke, Landeerkennung, Geräte-Token, Konto löschen.
   KV als Attrappe im Speicher (mit expirationTtl und Schreibzähler). Aufruf: node test/t_track.mjs */
const R=new URL('..',import.meta.url).pathname;
const A=await import(R+'lib/auth.js'),T=await import(R+'lib/track.js'),api=await import(R+'functions/api/track/index.js'),ing=await import(R+'functions/api/track/ingest.js'),me=await import(R+'functions/api/me.js'),mw=await import(R+'functions/_middleware.js');
const store=new Map(),ttl=new Map();let writes=0;
const CACHE={get:async(k,o)=>{const v=store.get(k);return v==null?null:(o&&o.type==='json'?JSON.parse(v):v)},put:async(k,v,o)=>{writes++;store.set(k,v);if(o&&o.expirationTtl)ttl.set(k,o.expirationTtl);else ttl.delete(k)},delete:async k=>{store.delete(k);ttl.delete(k)},
  list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
const env={CACHE,TRACK_USERS:'david@strasmann.eu,thomas@example.org'};let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const H='https://dev.balloonmanager.com';
async function user(email,extra){const u=Object.assign({email,vorname:'V',name:email.split('@')[0],pv:0,ver:true},extra||{});await CACHE.put('u:'+email,JSON.stringify(u));return(await A.makeCookie(env,u)).split(';')[0]}
const cT=await user('thomas@example.org'),cD=await user('david@strasmann.eu'),cX=await user('fremd@example.org',{team:true}),cA=await user('admin2@example.org');
const env2={CACHE,ADMIN:'david@strasmann.eu,admin2@example.org'};
const rq=(path,o={})=>new Request(H+path,{method:o.body!==undefined||o.raw!==undefined?'POST':'GET',headers:Object.assign({'content-type':o.ct||'application/json'},o.cookie?{cookie:o.cookie}:{},o.h||{}),body:o.raw!==undefined?o.raw:o.body!==undefined?JSON.stringify(o.body):undefined});
const get=async(q,c,e)=>{const r=await api.onRequestGet({request:rq('/api/track'+q,{cookie:c}),env:e||env});return{st:r.status,j:await r.json()}};
const post=async(b,c,e)=>{const r=await api.onRequestPost({request:rq('/api/track',{cookie:c,body:b}),env:e||env});return{st:r.status,j:await r.json()}};
const send=async(o,e)=>{const r=await ing.onRequestPost({request:rq('/api/track/ingest',o),env:e||env});return{st:r.status,j:await r.json()}};

/* 1 Berechtigung */
ok(A.trackOk(env,'david@strasmann.eu')&&A.trackOk(env,'Thomas@Example.ORG ')&&!A.trackOk(env,'fremd@example.org')&&!A.trackOk(env,''),'trackOk: beide Adressen (Gross-/Kleinschreibung egal), dritte nicht');
ok(A.trackOk({TRACK_USERS:'a@b.ch, C@D.ch'},'c@d.ch')&&!A.trackOk({TRACK_USERS:'a@b.ch'},'david@strasmann.eu'),'TRACK_USERS ersetzt die Standardliste (ohne Einstellung gilt nur der Betreiber)');
ok(A.trackOk({},'david@strasmann.eu')&&!A.trackOk({},'thomas@example.org'),'ohne TRACK_USERS gilt nur der Betreiber');
let x=await get('',cT);ok(x.st===200&&Array.isArray(x.j.rides),'Thomas darf die Übersicht sehen');
x=await get('',cD);ok(x.st===200,'David darf die Übersicht sehen');
x=await get('',cX);ok(x.st===403&&x.j.reason==='Kein Zugang','Team-Konto: 403 «Kein Zugang»');
x=await get('',cA,env2);ok(x.st===403,'anderes Admin-Konto: 403');
x=await get('',null);ok(x.st===401,'nicht angemeldet: 401');
x=await post({action:'create',title:'X'},cX);ok(x.st===403,'Dritte können keine Fahrt anlegen');
{const j=await(await me.onRequest({request:rq('/api/me',{cookie:cD}),env})).json(),k=await(await me.onRequest({request:rq('/api/me',{cookie:cX}),env})).json();ok(j.track===true&&k.track===false,'/api/me: track true nur für die beiden')}
{const r=await mw.onRequest({request:rq('/api/track/ingest',{raw:'{}'}),env,next:async()=>new Response('WEITER')});ok(await r.text()==='WEITER','Türsteher lässt Geräte-Ingest ohne Sitzung zum Endpunkt durch');
 const r2=await mw.onRequest({request:rq('/api/track'),env,next:async()=>new Response('WEITER')});ok(r2.status===401,'Übersicht ohne Sitzung bleibt beim Türsteher hängen')}

/* 2 Fahrt anlegen, mit Plan aus gespeicherter Fahrt */
const now=Date.now(),t0=now+2*36e5;
{const pts=[[0,0,0,0]],lat0=46.95,lon0=7.62;let a=[Math.round(t0/60000)];let la=Math.round(lat0*1e4),lo=Math.round(lon0*1e4),z=60;a.push(la,lo,0,z);for(let i=0;i<10;i++)a.push(20,30,6,5);
 await CACHE.put('trip:david@strasmann.eu:abcd1234',JSON.stringify({id:'abcd1234',title:'Weitfahrt ab Hasle',kind:'weit',t0,path:btoa(a.join(','))}))}
x=await post({action:'create',trip:'abcd1234'},cD);const id=x.j.id;
ok(x.j.ok&&/^[a-f0-9]{16}$/.test(id)&&x.j.ride.plan.length===11&&x.j.ride.title==='Weitfahrt ab Hasle'&&x.j.ride.t0===t0,'Fahrt aus gespeicherter Fahrt: Plan mit 11 Punkten, Titel und Startzeit übernommen');
ok(Math.abs(x.j.ride.plan[0].lat-46.95)<1e-4&&x.j.ride.plan[0].alt===600,'Plan dekodiert wie praxis.js (Position, Höhe)');
ok(ttl.get('trk:'+id)>29*86400,'Aufbewahrung gesetzt (expirationTtl ≥ 29 Tage)');
x=await get('',cT);ok(x.j.rides.length===1&&x.j.rides[0].mine===false&&x.j.rides[0].status==='plan','Thomas sieht Davids Fahrt (gemeinsamer Bereich), nicht als eigene');
x=await post({action:'end',id},cT);ok(x.st===403,'Thomas kann Davids Fahrt nicht ändern');
x=await get('?ride='+id,cX);ok(x.st===403,'Dritte: Live-Ansicht 403');

/* 3 Ingest: Prüfung */
const P=(i,o)=>Object.assign({seq:i,t:now-1500000+i*2000,lat:46.95+i*0.0002,lon:7.62+i*0.0003,alt:600+i*2,spd:20},o||{});
x=await send({cookie:cX,body:{ride:id,points:[P(1)]}});ok(x.st===403,'Dritte können nicht senden');
x=await send({cookie:cT,body:{ride:id,points:[P(1)]}});ok(x.st===403,'Thomas kann nicht auf Davids Fahrt senden');
x=await send({body:{ride:id,points:[P(1)]}});ok(x.st===401,'ohne Sitzung und Token: 401');
const pts=[P(1),P(2),{seq:3,t:now+3600e3,lat:47,lon:7.6},{seq:4,t:now-500000,lat:91,lon:7},{seq:5,t:now-590000,lat:47.9,lon:7.62},P(6,{temperature:999,humidity:55,pressure:950,lidar_distance_m:-3,satellites:12}),P(7)];
x=await send({cookie:cD,body:{ride:id,points:pts}});
ok(x.st===200&&x.j.acc===4&&x.j.rej===3,'Ingest: 4 angenommen, 3 abgelehnt ('+x.j.why.join('; ')+')');
ok(x.j.why.some(w=>/Zukunft/.test(w))&&x.j.why.some(w=>/Position/.test(w))&&x.j.why.some(w=>/sprung/i.test(w)),'Gründe: Zukunft, ungültige Position, Sprung');
{const r=JSON.parse(store.get('trk:'+id)),p6=r.tail.find(p=>p.s===6);ok(r.status==='live'&&p6&&p6.T==null&&p6.h===55&&p6.p===950&&p6.g==null&&p6.n===12,'ungültige Zusatzwerte fallen weg, gültige bleiben; Status live')}
x=await send({cookie:cD,body:{ride:id,points:[P(8)]}});ok(x.st===429,'Ratenbegrenzung: zweite Sendung innert 4 s abgelehnt');
{const r=JSON.parse(store.get('trk:'+id));r.inAt-=5000;await CACHE.put('trk:'+id,JSON.stringify(r))}
x=await send({cookie:cD,body:{ride:id,points:[P(6),P(7),P(8)]}});ok(x.j.acc===1&&x.j.dup===2,'doppelte Laufnummern (Nachreichen aus der Warteschlange) werden übersprungen');
x=await send({cookie:cD,raw:'x'.repeat(100*1024)});ok(x.st===413,'zu grosse Sendung: 413');

/* 4 Blöcke statt ein Schlüssel je Punkt */
{const r=JSON.parse(store.get('trk:'+id));const w0=writes;let seq=r.seq,t=r.last.t,la=r.last.la,lo=r.last.lo,alt=r.last.a,calls=0;
 for(let k=0;k<5;k++){const b=[];for(let i=0;i<120;i++){seq++;t+=1000;la+=0.00005;alt+=1.5;b.push({seq,t,lat:la,lon:lo,alt,lidar_distance_m:alt-600})}
   const rr=JSON.parse(store.get('trk:'+id));rr.inAt=0;await CACHE.put('trk:'+id,JSON.stringify(rr));const w1=writes;x=await send({cookie:cD,body:{ride:id,points:b}});calls+=writes-w1}
 const r2=JSON.parse(store.get('trk:'+id)),blocks=[...store.keys()].filter(k=>k.startsWith('trkb:'+id+':'));
 ok(blocks.length===2&&r2.blk.length===2&&r2.tail.length===r2.n-480&&calls===5+2,'600 Punkte → 2 Blöcke à 240 + offener Rest; 7 Schreibvorgänge für 5 Sendungen');
 x=await get('?ride='+id,cT);ok(x.j.pts.length===r2.n&&x.j.pts.every((p,i)=>!i||p.s>x.j.pts[i-1].s),'Abruf liefert alle Punkte in Reihenfolge ('+x.j.pts.length+')');
 x=await get('?ride='+id+'&since='+(r2.seq-10),cT);ok(x.j.pts.length===10&&!x.j.ride.plan,'since: nur neue Punkte, ohne Plan');
 ok(r2.air===true,'in der Luft erkannt')}

/* 5 Landeerkennung */
{const L=T.detectLanding;const st=(n,dt,f)=>{const a=[];for(let i=0;i<n;i++)a.push(Object.assign({t:i*dt,la:47,lo:7.6,a:700},f?f(i):{}));return a};
 ok(L(st(20,10000))&&L(st(20,10000)).how==='auto','3 min still → Landung');
 ok(!L(st(10,10000)),'erst 90 s still → noch keine Landung');
 ok(!L(st(20,10000,i=>({lo:7.6+i*0.0005}))),'fährt weiter (Bewegung) → keine Landung');
 ok(!L(st(20,10000,i=>({a:700+i*2}))),'steigt → keine Landung');
 ok(!L(st(20,10000,()=>({g:40}))),'LiDAR 40 m über Grund (Stillstand in der Luft) → keine Landung');
 const r={status:'plan',seq:0};const pp=[];for(let i=1;i<=40;i++)pp.push({seq:i,t:now-400000+i*10000,lat:47,lon:7.6,alt:500});T.ingest(r,pp,now);ok(r.status==='live'&&!r.landed,'Stillstand vor dem Start ist keine Landung');
 const rr=JSON.parse(store.get('trk:'+id));rr.inAt=0;await CACHE.put('trk:'+id,JSON.stringify(rr));let seq=rr.seq,t=Math.max(rr.last.t,now-300000);const b=[];
 for(let i=0;i<30;i++){seq++;t+=8000;b.push({seq,t:Math.min(t,now),lat:rr.last.la,lon:rr.last.lo,alt:rr.last.a,lidar_distance_m:0.5,speed_kmh:0})}
 x=await send({cookie:cD,body:{ride:id,points:b}});const r2=JSON.parse(store.get('trk:'+id));ok(x.j.status==='landed'&&r2.landed&&r2.landed.how==='auto','Ingest erkennt Landung (LiDAR ≈ 0, Stillstand)');
 const r3={status:'live',seq:0,air:true};T.ingest(r3,[{seq:1,t:now-1000,lat:47,lon:7,alt:900,event:'landing'}],now);ok(r3.status==='landed'&&r3.landed.how==='gerät','Ereignis «landing» vom Gerät');
 T.ingest(r3,[{seq:2,t:now,lat:47,lon:7,alt:1000}],now);ok(r3.status==='live'&&r3.hops===1,'nach Zwischenlandung wieder gestiegen → live');
 const r4={status:'live',seq:0};T.ingest(r4,[{seq:1,t:now,lat:47,lon:7,drop_kg:10,remaining_kg:150}],now);ok(r4.drops.length===1&&r4.drops[0].kg===10&&r4.rb===150,'Ballastabwurf und Restballast')}

/* 6 Geräte-Token */
x=await post({action:'create',title:'Gasballon',plan:[{lat:51.9,lon:7.6},{lat:52,lon:8}]},cT);const id2=x.j.id;ok(x.j.ok&&x.j.ride.plan.length===2&&x.j.ride.ownerName,'Thomas legt eigene Fahrt an (Plan aus dem Cockpit)');
x=await post({action:'token',id:id2},cT);const tok=x.j.token;ok(/^[a-f0-9]{16}\.[a-f0-9]{40}$/.test(tok)&&!store.get('trk:'+id2).includes(tok.split('.')[1]),'Token einmal angezeigt, gespeichert nur der Fingerabdruck');
x=await send({h:{authorization:'Bearer '+tok},body:{points:[{latitude:51.91,longitude:7.61,altitude:300,timestamp:Math.floor(now/1000)-5,satellites:9,temperature:12.5,pressure:980,humidity:70,lidar_distance_m:4,vario_ms:0.4,remaining_kg:200,event:'fix'}]}});
ok(x.st===200&&x.j.acc===1,'Gerät mit Bearer-Token (Felder wie Eimers, Zeit in s)');
{const r=JSON.parse(store.get('trk:'+id2));r.inAt=0;await CACHE.put('trk:'+id2,JSON.stringify(r));
 const q=await ing.onRequestGet({request:new Request(H+'/api/track/ingest?id='+tok+'&lat=51.9101&lon=7.6101&timestamp='+Math.floor(now/1000)+'&altitude=320&speed=10'),env});const j=await q.json();
 const r2=JSON.parse(store.get('trk:'+id2));ok(j.acc===1&&Math.abs(r2.last.v-18.5)<0.1,'OsmAnd-Format (GET, Knoten → km/h)')}
x=await send({h:{authorization:'Bearer '+id2+'.'+'0'.repeat(40)},body:{lat:51,lon:7}});ok(x.st===401,'falsches Token: 401');
for(let i=0;i<20;i++)await send({h:{'x-bm-token':'0000000000000000.x','cf-connecting-ip':'9.9.9.9'},body:{lat:51,lon:7}});
x=await send({h:{'x-bm-token':tok,'cf-connecting-ip':'9.9.9.9'},body:{lat:51,lon:7}});ok(x.st===429,'nach 20 Fehlversuchen gebremst');
x=await send({h:{authorization:'Bearer '+tok},body:{lat:51.92,lon:7.62}},{CACHE,TRACK_USERS:'david@strasmann.eu'});ok(x.st===401,'Token gilt nicht mehr, wenn der Eigentümer nicht mehr berechtigt ist');
x=await post({action:'end',id:id2},cT);{const r=JSON.parse(store.get('trk:'+id2));r.inAt=0;await CACHE.put('trk:'+id2,JSON.stringify(r))}
x=await send({h:{authorization:'Bearer '+tok},body:{lat:51.92,lon:7.62}});ok(x.st===401,'nach «Beenden» ist das Token gelöscht');
x=await send({cookie:cT,body:{ride:id2,points:[{lat:51.92,lon:7.62}]}});ok(x.st===409,'beendete Fahrt nimmt keine Punkte mehr an');

/* 6b Planung des Sendenden und Lernen */
x=await get('?ride='+id+'&plan=1',cT);ok(x.st===200&&x.j.trip&&x.j.trip.id==='abcd1234'&&x.j.trip.path,'Thomas liest die gespeicherte Planung des Sendenden (David) über die Live-Fahrt');
x=await get('?ride='+id+'&plan=1',cX);ok(x.st===403,'Dritte: keine Planung');
{const mk=n=>{const seg=[];for(let i=0;i<n;i++)seg.push([1200+i*10,now-3600e3+i*60000,30,28,90,85]);return{model:'strasi',seg,tot:{n,k:1.07,dd:5,ve:4.2,mae:5},bands:[{b:[1000,2000],n,k:1.07,dd:5,ve:4.2,mae:5}],mods:{icon_seamless:{n,k:1.05,dd:3,ve:3.1,mae:3},ecmwf_ifs025:{n,k:1.2,dd:20,ve:9.5,mae:20},gfs_seamless:{n,k:0.7,dd:-12,ve:12.2,mae:12},strasi:{n,k:1.07,dd:5,ve:4.2,mae:5},bogus:{n:3,ve:1}}}};
 x=await post({action:'create',title:'noch in der Luft'},cD);const id3=x.j.id;x=await post({action:'learn',id:id3,rec:mk(20)},cT);ok(x.st===409,'Lernen erst nach der Landung');
 x=await post({action:'learn',id,rec:mk(20)},cX);ok(x.st===403,'Dritte können kein Lernen auslösen');
 x=await post({action:'learn',id,rec:mk(20)},cT);const nk='nach:david@strasmann.eu:live'+id,rec=JSON.parse(store.get(nk)||'null');
 ok(x.j.ok&&x.j.n===20&&rec&&rec.src==='live'&&rec.email==='david@strasmann.eu'&&rec.tracks[0].seg.length===20&&rec.tracks[0].seg[0].length===6&&rec.mods.icon_seamless.ve===3.1&&!rec.mods.bogus,'Lerneintrag beim Sendenden (Format Nachrechnen + Kennzahlen je Modell, Unbekanntes verworfen)');
 ok(!JSON.stringify(rec).includes('"la"')&&!JSON.stringify(rec).includes('lat'),'Lerneintrag enthält keine Positionen');
 x=await post({action:'learn',id,rec:mk(30)},cD);ok(x.j.ok&&x.j.already&&JSON.parse(store.get(nk)).tracks[0].seg.length===20,'zweites Lernen derselben Fahrt: nichts doppelt');
 const {createRequire}=await import('node:module'),L=createRequire(import.meta.url)('../tools/learn.js');
 const sum=L.summarize([JSON.parse(store.get(nk)),{tracks:[{seg:[[800,1,20,20,10,10]]}]}],null,1);
 ok(sum.live===1&&sum.flights===2&&sum.mw.mods.icon_seamless.f>1&&sum.mw.mods.gfs_seamless.f<1&&sum.mw.mods.ecmwf_ifs025.f<1&&sum.mw.mods.strasi.f==null,'tools/learn.js: Modellgewichte aus der Live-Fahrt (ICON ×'+sum.mw.mods.icon_seamless.f+', ECMWF ×'+sum.mw.mods.ecmwf_ifs025.f+', GFS ×'+sum.mw.mods.gfs_seamless.f+')');
 ok(sum.mw.use===false,'eine Fahrt mit 20 Abschnitten: Gewichte noch nicht angewandt (zu wenig Daten)');
 const many=L.summarize([1,2,3].map(()=>JSON.parse(store.get(nk))),null,1);ok(many.mw.use===true&&many.mw.mods.icon_seamless.f>sum.mw.mods.icon_seamless.f,'mehr Fahrten → Gewichte angewandt und deutlicher (ICON ×'+many.mw.mods.icon_seamless.f+')')}

/* 7 Archiv, Löschen, Konto löschen */
x=await post({action:'arch',id,on:true},cD);ok(!ttl.has('trk:'+id)&&!ttl.has('trkb:'+id+':0'),'archiviert: Fahrt und Blöcke ohne Ablauf');
x=await post({action:'arch',id,on:false},cD);ok(ttl.has('trk:'+id)&&ttl.has('trkb:'+id+':1'),'aus dem Archiv: wieder mit Ablauf');
x=await post({action:'del',id:id2},cT);ok(x.j.ok&&!store.has('trk:'+id2),'Eigentümer löscht seine Fahrt');
await A.wipeUser(env,'david@strasmann.eu');ok(![...store.keys()].some(k=>k.startsWith('trk:')||k.startsWith('trkb:')),'Konto löschen entfernt Fahrten und Punkt-Blöcke');
console.log(bad?bad+' FEHLER':'alle '+n+' Tracking-Tests bestanden');process.exit(bad?1:0);
