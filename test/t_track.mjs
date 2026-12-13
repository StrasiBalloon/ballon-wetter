/* Live-Tracking «Fahrt verfolgen»: Berechtigung (nur TRACK_USERS), Ingest-Prüfung, Blöcke, Landeerkennung, Geräte-Token, Konto löschen.
   KV als Attrappe im Speicher (mit expirationTtl und Schreibzähler). Aufruf: node test/t_track.mjs */
const R=new URL('..',import.meta.url).pathname;const {createRequire:createRequire0}=await import('node:module');
const A=await import(R+'lib/auth.js'),PS=await import(R+'lib/push.js'),pushApi=await import(R+'functions/api/track/push.js'),view=await import(R+'functions/api/track/view.js'),adm=await import(R+'functions/api/admin/users.js'),T=await import(R+'lib/track.js'),api=await import(R+'functions/api/track/index.js'),ing=await import(R+'functions/api/track/ingest.js'),me=await import(R+'functions/api/me.js'),mw=await import(R+'functions/_middleware.js');
const store=new Map(),ttl=new Map();let writes=0;
const CACHE={get:async(k,o)=>{const v=store.get(k);return v==null?null:(o&&o.type==='json'?JSON.parse(v):v)},put:async(k,v,o)=>{writes++;store.set(k,v);if(o&&o.expirationTtl)ttl.set(k,o.expirationTtl);else ttl.delete(k)},delete:async k=>{store.delete(k);ttl.delete(k)},
  list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
const env={CACHE,TRACK_USERS:'david@strasmann.eu,thomas@example.org'};let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const H='https://dev.balloonmanager.com';
async function user(email,extra){const u=Object.assign({email,vorname:'V',name:email.split('@')[0],pv:0,ver:true},extra||{});await CACHE.put('u:'+email,JSON.stringify(u));return(await A.makeCookie(env,u)).split(';')[0]}
/* S-03: Thomas sieht Davids Fahrten, weil David in seinen «Meine Piloten» steht (Sichtbarkeit nur Team/Admin/Meine Piloten) */
const cT=await user('thomas@example.org',{follow:['david@strasmann.eu']}),cD=await user('david@strasmann.eu'),cX=await user('fremd@example.org'),cA=await user('admin2@example.org');
const env2={CACHE,ADMIN:'david@strasmann.eu,admin2@example.org'};
const rq=(path,o={})=>new Request(H+path,{method:o.body!==undefined||o.raw!==undefined?'POST':'GET',headers:Object.assign({'content-type':o.ct||'application/json'},o.cookie?{cookie:o.cookie}:{},o.h||{}),body:o.raw!==undefined?o.raw:o.body!==undefined?JSON.stringify(o.body):undefined});
const get=async(q,c,e)=>{const r=await api.onRequestGet({request:rq('/api/track'+q,{cookie:c}),env:e||env});return{st:r.status,j:await r.json()}};
const post=async(b,c,e)=>{const r=await api.onRequestPost({request:rq('/api/track',{cookie:c,body:b}),env:e||env});return{st:r.status,j:await r.json()}};
const send=async(o,e)=>{const r=await ing.onRequestPost({request:rq('/api/track/ingest',o),env:e||env});return{st:r.status,j:await r.json()}};

/* 1 Berechtigung */
ok(await A.trackOk(env,'david@strasmann.eu')&&await A.trackOk(env,'Thomas@Example.ORG ')&&!(await A.trackOk(env,'fremd@example.org'))&&!(await A.trackOk(env,'')),'trackOk: Startliste (Gross-/Kleinschreibung egal), dritte Adresse nicht');
ok(A.trackOf({TRACK_USERS:'a@example.org, C@example.org'},'c@example.org',null)&&A.trackOf({TRACK_USERS:'a@example.org'},'david@strasmann.eu',null)&&!A.trackOf({TRACK_USERS:'a@example.org'},'thomas@example.org',null),'TRACK_USERS ergänzt die Startliste – der Betreiber bleibt drin, auch wenn die Cloudflare-Variable nur eine andere Adresse nennt (Ursache «403» bei David)');
ok(A.trackOf({},'david@strasmann.eu',null)&&!A.trackOf({},'thomas@example.org',null),'ohne TRACK_USERS gilt nur der Betreiber');
ok(A.trackOf({},'x@example.org',{track:true})&&!A.trackOf(env,'thomas@example.org',{track:false})&&A.trackOf({},'david@strasmann.eu',{track:false})&&A.trackOf(env,'fremd@example.org',{team:true})&&!A.trackOf(env,'fremd@example.org',{})&&A.trackOf(env,'p@example.org',{plan:'full',until:Date.now()+864e5})&&!A.trackOf(env,'p@example.org',{plan:'pro',until:Date.now()+864e5}),'Haken u.track=true gibt Zugang, u.track=false schlägt die Startliste (Betreiber sperrt sich nie selbst aus); Live gehört zu Höhenflug (und Team), nicht zu Aufwind');
let x=await get('',cT);ok(x.st===200&&Array.isArray(x.j.rides),'Thomas darf die Übersicht sehen');
x=await get('',cD);ok(x.st===200,'David darf die Übersicht sehen');
x=await get('',cX);ok(x.st===403&&x.j.code==='track'&&/nicht freigeschaltet – bitte beim Betreiber melden/.test(x.j.reason),'Konto ohne Höhenflug: 403 mit Code «track» und klarem Grund («'+x.j.reason+'»)');
x=await get('',cA,env2);ok(x.st===200,'zweites Admin-Konto (ADMIN) hat als Betreiber Zugang');
x=await get('',cD,{CACHE,TRACK_USERS:'thomas@example.org'});ok(x.st===200,'David mit TRACK_USERS=nur Thomas: trotzdem Zugang (kein 403)');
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
x=await post({action:'create',title:'Gasballon',plan:[{lat:51.9,lon:7.6},{lat:52,lon:8}]},cT);const id2=x.j.id;ok(x.j.ok&&x.j.ride.plan.length===2&&!('ownerName' in x.j.ride)&&x.j.ride.pilot==='V T.','Thomas legt eigene Fahrt an (Plan aus dem Cockpit), nach aussen nur der Anzeigename');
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
 x=await post({action:'learn',id,rec:mk(20)},cX);ok(x.st===403,'Dritte können kein Lernen auslösen');
 x=await post({action:'learn',id,rec:mk(20)},cT);ok(x.st===403,'nur der Sender schickt den Lerneintrag (eine Quelle je Fahrt)');
 x=await post({action:'create',title:'noch in der Luft'},cD);const id3=x.j.id;x=await post({action:'learn',id:id3,rec:mk(8)},cD);ok(x.j.ok&&x.j.ver===1,'Strasi lernt schon während der Fahrt (Lerneintrag vor der Landung)');
 x=await post({action:'learn',id,rec:mk(12)},cD);x=await post({action:'learn',id,rec:mk(20)},cD);const nk='nach:david@strasmann.eu:live'+id,rec=JSON.parse(store.get(nk)||'null');
 ok(x.j.ok&&x.j.n===20&&x.j.ver===2&&rec&&rec.src==='live'&&rec.type==='weit'.replace('weit','hot')&&rec.tracks[0].seg.length===20&&rec.tracks[0].seg[0].length===6&&rec.mods.icon_seamless.ve===3.1&&!rec.mods.bogus,'Lerneintrag laufend aktualisiert: gleicher Schlüssel, Version 2, 20 Abschnitte (nicht 32), Kennzahlen je Modell');
 ok(!JSON.stringify(rec).includes('"la"')&&!JSON.stringify(rec).includes('lat'),'Lerneintrag enthält keine Positionen');
 ok([...store.keys()].filter(k=>k.startsWith('nach:david@strasmann.eu:live'+id)).length===1,'je Fahrt genau ein Lerneintrag (nie addiert)');
 x=await get('?ride='+id,cT);ok(x.j.ride.learn&&x.j.ride.learn.n===20&&x.j.ride.learn.ver===2,'Lernstand in der Ansicht');
 const {createRequire}=await import('node:module'),L=createRequire(import.meta.url)('../tools/learn.js');
 const sum=L.summarize([JSON.parse(store.get(nk)),{tracks:[{seg:[[800,1,20,20,10,10]]}]}],null,1);
 ok(sum.live===1&&sum.flights===2&&sum.mw.mods.icon_seamless.f>1&&sum.mw.mods.gfs_seamless.f<1&&sum.mw.mods.ecmwf_ifs025.f<1&&sum.mw.mods.strasi.f==null,'tools/learn.js: Modellgewichte aus der Live-Fahrt (ICON ×'+sum.mw.mods.icon_seamless.f+', ECMWF ×'+sum.mw.mods.ecmwf_ifs025.f+', GFS ×'+sum.mw.mods.gfs_seamless.f+')');
 ok(sum.mw.use===false,'eine Fahrt mit 20 Abschnitten: Gewichte noch nicht angewandt (zu wenig Daten)');
 const many=L.summarize([1,2,3].map(()=>JSON.parse(store.get(nk))),null,1);ok(many.mw.use===true&&many.mw.mods.icon_seamless.f>sum.mw.mods.icon_seamless.f,'mehr Fahrten → Gewichte angewandt und deutlicher (ICON ×'+many.mw.mods.icon_seamless.f+')')}

/* 6c Verwaltung: Haken «Fahrt verfolgen» */
{const ad=async b=>{const r=await adm.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/users',{body:b,h:{'cf-access-authenticated-user-email':'david@strasmann.eu'}}),env});return r.json()};
 let y=await ad({email:'fremd@example.org',track:true});x=await get('',cX);ok(y.ok&&x.st===200,'Haken gesetzt: Drittkonto sieht die Fahrten');
 const lg=[...store.keys()].filter(k=>k.startsWith('log:fremd@example.org:'));ok(lg.length>=1&&/Fahrt verfolgen freigegeben/.test(store.get(lg[lg.length-1])),'Protokoll: «Fahrt verfolgen freigegeben»');
 y=await ad({email:'fremd@example.org',track:false});x=await get('',cX);ok(x.st===403,'Haken entfernt: wieder 403');
 y=await ad({email:'thomas@example.org',track:false});x=await get('',cT);ok(x.st===403,'u.track=false schlägt die Startliste TRACK_USERS');
 const gl=await(await adm.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},env})).json(),th=gl.users.find(u=>u.email==='thomas@example.org');ok(th&&th.track===false&&th.trackSet===false&&th.trackList===true,'Verwaltung liefert Zustand des Hakens');
 y=await ad({email:'thomas@example.org',track:true});x=await get('',cT);ok(x.st===200,'Haken wieder gesetzt');
 const ah=(await import('node:fs')).readFileSync(R+'admin.html','utf8');ok(/data-track="/.test(ah)&&/Fahrt verfolgen \(Live-Tracking\)/.test(ah)&&/track:t\.checked/.test(ah),'admin.html: Checkbox «Fahrt verfolgen (Live-Tracking)» je Konto')}

/* 6d Analyse des Senders, Ballonart, Ansichts-Link */
{x=await post({action:'ana',id,ana:{at:1,models:{icon_seamless:{n:'ICON',e:{lat:47.4,lon:8.4}}},path:[{lat:46.99,lon:7.66,t:now,alt:600}]}},cT);ok(x.st===403,'Analyse nur vom Sender');
 x=await post({action:'ana',id,ana:{note:'x@example.org'}},cD);ok(x.st===400,'Analyse mit Adresse abgelehnt');
 x=await post({action:'ana',id,ana:{models:{icon_seamless:{n:'ICON',e:{lat:47.4,lon:8.4}}},src:{kind:'saved'},path:[{lat:46.99,lon:7.66,t:now,alt:600},{lat:47.1,lon:7.8,t:now+36e5,alt:900}]}},cD);const at=x.j.at;
 ok(x.j.ok&&store.has('trka:'+id)&&!JSON.parse(store.get('trk:'+id)).ana,'Analyse im eigenen Schlüssel (überschreibt nie gleichzeitige Punkte)');
 x=await get('?ride='+id,cT);ok(x.j.ride.ana&&x.j.ride.ana.models.icon_seamless&&x.j.ride.anaAt===at&&x.j.ride.type==='hot','Freigeschaltete sehen Analyse und Ballonart (Weitfahrt → Heissluft)');
 x=await get('?ride='+id+'&since=999999&ana='+at,cT);ok(!x.j.ride.ana&&x.j.ride.anaAt===at,'unveränderte Analyse wird nicht nochmals geschickt');
 const vg=async(k,ip)=>{const r=await view.onRequestGet({request:new Request(H+'/api/track/view'+(k&&k.q||''),{headers:Object.assign({'x-bm-view':k&&k.k||k||''},ip?{'cf-connecting-ip':ip}:{})}),env});return{st:r.status,j:await r.json(),h:r.headers}};
 x=await vg('');ok(x.st===404,'Link ohne Schlüssel: 404');
 x=await post({action:'view',id},cT);ok(x.st===403,'nur der Eigentümer erzeugt den Link');
 x=await post({action:'view',id},cD);const key=x.j.key;ok(/^[a-f0-9]{16}\.[a-f0-9]{40}$/.test(key)&&!store.get('trk:'+id).includes(key.split('.')[1])&&x.j.ride.viewLink===true,'Link: 160-Bit-Schlüssel, gespeichert nur als Fingerabdruck');
 let v=await vg(key);const vj=JSON.stringify(v.j);
 ok(v.st===200&&v.j.ride.view&&v.j.pts.length>100&&v.j.ride.ana&&v.j.ride.plan&&v.j.ride.plan.length===11&&v.j.ride.type==='hot','Link zeigt dieselbe Ansicht mit allen Infos (Spur, Plan, Analyse)');
 ok(!/@/.test(vj)&&!('ownerName' in v.j.ride)&&!('trip' in v.j.ride)&&!('mine' in v.j.ride)&&!('dev' in v.j.ride)&&!/Strasmann/.test(vj),'Link: keine Adressen, kein Kontoname, kein Verweis auf gespeicherte Fahrt');
 ok(v.h.get('referrer-policy')==='no-referrer','Link-Abruf ohne Referrer');
 v=await vg({k:key,q:'?since=99999'});ok(v.st===200&&v.j.pts.length===0,'Link: since liefert nur Neues');
 v=await vg(key.slice(0,-1)+(key.endsWith('0')?'1':'0'),'5.5.5.5');ok(v.st===404,'falscher Schlüssel: 404');
 for(let i=0;i<20;i++)await vg(id+'.'+'1'.repeat(40),'6.6.6.6');v=await vg(key,'6.6.6.6');ok(v.st===429,'nach 20 falschen Schlüsseln gebremst (auch für den richtigen)');
 x=await post({action:'view',id},cD);const key2=x.j.key;v=await vg(key);const v2=await vg(key2);ok(v.st===404&&v2.st===200,'neuer Link macht den alten ungültig');
 await post({action:'unview',id},cD);v=await vg(key2);ok(v.st===404,'widerrufener Link: 404');
 x=await post({action:'view',id},cD);const key3=x.j.key;{const r=JSON.parse(store.get('trk:'+id));const keep=r.landed;r.landed={t:now-31*864e5,la:47,lo:7.6,a:600};await CACHE.put('trk:'+id,JSON.stringify(r));v=await vg(key3);ok(v.st===410,'abgelaufene Fahrt (30 Tage nach Landung): 410');r.landed=keep;await CACHE.put('trk:'+id,JSON.stringify(r))}
 {const r=await mw.onRequest({request:new Request(H+'/api/track/view',{headers:{'x-bm-view':key3}}),env,next:async()=>new Response('WEITER')});ok(await r.text()==='WEITER','Türsteher lässt den Link-Abruf ohne Sitzung zum Endpunkt durch')}
 const rt=JSON.parse((await import('node:fs')).readFileSync(R+'_routes.json','utf8'));ok(!rt.include.includes('/track.html')&&!rt.include.includes('/*'),'track.html und ihre Dateien laufen nicht durch den Türsteher (_routes.json)')}
{x=await post({action:'create',title:'Gas',type:'gas'},cD);const g=x.j.ride;ok(g.type==='gas','Ballonart beim Starten wählbar (Gas)');
 x=await post({action:'create',trip:'abcd1234'},cD);ok(x.j.ride.type==='hot','gespeicherte Weitfahrt → Heissluft');
 const st=(n,dt)=>{const a=[];for(let i=0;i<n;i++)a.push({t:i*dt,la:47,lo:7.6,a:700});return a};
 ok(T.detectLanding(st(20,10000),null,'hot')&&!T.detectLanding(st(20,10000),null,'gas')&&T.detectLanding(st(32,10000),null,'gas'),'Landeerkennung je Art: Heissluft nach 3 min, Gas erst nach 5 min Stillstand');
 const r={status:'plan',seq:0,type:'gas'};const pp=[];for(let i=1;i<=40;i++)pp.push({seq:i,t:now-400000+i*10000,lat:47,lon:7.6,alt:500+i*2});T.ingest(r,pp,now);ok(!r.air,'Gas: 80 m Steigen gilt noch nicht als «in der Luft» (ab 100 m)');
 const c=T.cleanPt({lat:47,lon:7,battery:83,fuel_pct:55,envelope_c:96,lidar_distance_m:4},now).p;ok(c.bat===83&&c.fu===55&&c.he===96&&c.g===4,'Bordwerte: Akku, Gasvorrat, Hüllentemperatur (LiDAR wird angenommen, nur nicht angezeigt)')}
{const r=JSON.parse(store.get('trk:'+id));const keep=r.last;r.last=Object.assign({},keep,{t:Date.now()-10*60000});await CACHE.put('trk:'+id,JSON.stringify(r));x=await get('?live=1',cT);const n0=x.j.live;r.status='live';r.last=Object.assign({},keep,{t:Date.now()-60000});await CACHE.put('trk:'+id,JSON.stringify(r));
 x=await get('?live=1',cT);ok(x.j.live===n0+1,'Live-Zähler für den roten Reiter: an ('+x.j.live+')');r.last.t=Date.now()-10*60000;await CACHE.put('trk:'+id,JSON.stringify(r));x=await get('?live=1',cT);ok(x.j.live===n0,'Live-Zähler: aus, wenn die Spur älter als 3 min ist');
 x=await get('?live=1',cX);ok(x.st===403,'Live-Zähler nur mit Zugang');r.last=keep;await CACHE.put('trk:'+id,JSON.stringify(r))}

/* 6e Benachrichtigung «Freund ist live» (Web Push) */
{const v=await PS.encrypt('When I grow up, I want to be a watermelon',{keys:{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'}},{salt:'DGv6ra1nlYgDCS1FRnbzlw',asPub:'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',asPriv:'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'});
 ok(PS.b64u(v)==='DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN','Verschlüsselung aes128gcm = Testvektor RFC 8291 (Anhang A)');
 const kp=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64url'),d=(await crypto.subtle.exportKey('jwk',kp.privateKey)).d;
 const envP={CACHE,TRACK_USERS:env.TRACK_USERS,VAPID_PUBLIC:pub,VAPID_PRIVATE:d,VAPID_SUBJECT:'mailto:noreply@example.org'};
 const va=await PS.vapid('https://push.example.org/send/abc',envP),m=/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(va),cl=JSON.parse(Buffer.from(m[2],'base64url'));
 ok(m&&m[4]===pub&&cl.aud==='https://push.example.org'&&cl.exp>Date.now()/1000&&await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},kp.publicKey,Buffer.from(m[3],'base64url'),new TextEncoder().encode(m[1]+'.'+m[2])),'VAPID-JWT (ES256) gültig signiert, Audience = Push-Dienst');
 /* Empfänger-Gerät simulieren: eigener Schlüssel, Nachricht wieder entschlüsseln */
 const ua=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),uaPub=Buffer.from(await crypto.subtle.exportKey('raw',ua.publicKey)).toString('base64url'),auth=Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
 const pq=(c,b)=>pushApi.onRequestPost({request:rq('/api/track/push',{cookie:c,body:b}),env:envP}).then(async r=>({st:r.status,j:await r.json()})),pg=c=>pushApi.onRequestGet({request:rq('/api/track/push',{cookie:c}),env:envP}).then(async r=>({st:r.status,j:await r.json()}));
 let y=await pq(cX,{action:'sub',sub:{}});ok(y.st===403,'Push nur für freigeschaltete Konten');
 y=await pq(cT,{action:'sub',sub:{endpoint:'http://x',keys:{}}});ok(y.st===400,'ungültiges Abo abgelehnt');
 for(let i=0;i<6;i++)y=await pq(cT,{action:'sub',sub:{endpoint:'https://push.example.org/send/t'+i,keys:{p256dh:uaPub,auth}}});ok(y.j.subs===5,'höchstens 5 Geräte je Konto');
 y=await pq(cT,{action:'unsub',endpoint:'https://push.example.org/send/t5'});ok(y.j.subs===4,'Gerät abmelden');
 let g=await pg(cT);ok(g.j.ready&&g.j.pub===pub&&!('people' in g.j),'keine Liste aller Personen mehr');
 const sr=await pq(cT,{action:'search',q:'da'});ok(sr.j.hits.length>=1&&!/@/.test(JSON.stringify(sr.j))&&sr.j.hits.some(p=>p.name==='V D.'),'Suche: Treffer nur mit Vorname und Initial, ohne Adressen');
 ok((await pq(cT,{action:'search',q:'d'})).j.hits.length===0,'Suche erst ab 2 Zeichen');
 const did=sr.j.hits.find(p=>p.name==='V D.').id;y=await pq(cT,{action:'follow',id:did,on:true});const tu=JSON.parse(store.get('u:thomas@example.org')),du=JSON.parse(store.get('u:david@strasmann.eu'));
 ok(y.j.ok&&tu.follow.includes('david@strasmann.eu')&&!(du.follow||[]).length,'Freundschaft einseitig: Thomas folgt David, David folgt niemandem');
 /* Live-Start von David → Push an Thomas' Geräte (Push-Dienst als Attrappe, die die Nachricht wirklich entschlüsselt) */
 const FA=globalThis.fetch,sent=[];let dead='';globalThis.fetch=async(u,o)=>{u=String(u);if(u.startsWith('https://push.example.org/')){sent.push({u,o});return new Response('',{status:u===dead?410:201})}return FA(u,o)};
 const dec=async body=>{const b=new Uint8Array(body),salt=b.slice(0,16),asPub=b.slice(21,86),ct=b.slice(86),asK=await crypto.subtle.importKey('raw',asPub,{name:'ECDH',namedCurve:'P-256'},false,[]),ecdh=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:asK},ua.privateKey,256));
   const H=async(k,dt)=>new Uint8Array(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',k,{name:'HMAC',hash:'SHA-256'},false,['sign']),dt)),te=new TextEncoder(),c=(...a)=>new Uint8Array(a.flatMap(x=>[...x]));
   const ikm=await H(await H(Buffer.from(auth,'base64url'),ecdh),c(te.encode('WebPush: info\0'),Buffer.from(uaPub,'base64url'),asPub,[1])),prk=await H(salt,ikm),cek=(await H(prk,c(te.encode('Content-Encoding: aes128gcm\0'),[1]))).slice(0,16),nonce=(await H(prk,c(te.encode('Content-Encoding: nonce\0'),[1]))).slice(0,12);
   const pt=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['decrypt']),ct));return JSON.parse(new TextDecoder().decode(pt.slice(0,pt.lastIndexOf(2))))};
 const start=async(title,c)=>{const z=await api.onRequestPost({request:rq('/api/track',{cookie:c||cD,body:{action:'create',title,type:'gas'}}),env:envP});const zid=(await z.json()).id;await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:c||cD,body:{ride:zid,points:[{lat:51.9,lon:7.6,alt:400}]}}),env:envP});return zid};
 const z1=await start('Gasfahrt Test');ok(sent.length===4&&sent.every(x=>x.o.headers['content-encoding']==='aes128gcm'&&/^vapid t=/.test(x.o.headers.authorization)),'erste Position → Push an alle 4 Geräte des Freundes');
 const msg=await dec(sent[0].o.body);ok(msg.title==='V D. ist live (Gas)'&&msg.url==='/track#ride='+z1&&!/\d+\.\d{3}/.test(JSON.stringify(msg)),'Nachricht (entschlüsselt): «V D. ist live (Gas)», öffnet /track#ride=…, keine Position');
 sent.length=0;await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cD,body:{ride:z1,points:[{lat:51.901,lon:7.601,alt:420,timestamp:Date.now()+1000}]}}),env:envP});ok(sent.length===0,'weitere Punkte: keine weitere Nachricht');
 {const r=JSON.parse(store.get('trk:'+z1));r.status='plan';r.inAt=0;await CACHE.put('trk:'+z1,JSON.stringify(r));await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cD,body:{ride:z1,points:[{lat:51.902,lon:7.602,alt:430,timestamp:Date.now()+2000}]}}),env:envP});ok(sent.length===0,'dieselbe Fahrt nochmals gestartet (Neustart/Netzabbruch): keine zweite Nachricht')}
 await start('Neue Fahrt');ok(sent.length===4,'eine NEUE Fahrt löst wieder eine Nachricht aus');sent.length=0;
 {const L0=sent.length;const z=await start('Eigene',cT);ok(sent.length===L0,'keine Nachricht an den Piloten selbst')}
 await api.onRequestPost({request:rq('/api/track',{cookie:cD,body:{action:'end',id:z1}}),env:envP});ok(sent.length===0,'Fahrtende: keine Nachricht');
 dead='https://push.example.org/send/t1';await start('Später');ok(sent.length===4&&JSON.parse(store.get('push:thomas@example.org')).length===3,'totes Abo (410) wird entfernt');
 /* 403 vom Pushdienst (FCM/Apple: Schlüssel oder Signatur passt nicht zum Abo): Abo bereinigen, Konto als «veraltet» markieren, Gerät abonniert still neu */
 {const Fd=globalThis.fetch;let deny='/t2';sent.length=0;globalThis.fetch=async(u,o)=>{u=String(u);if(u.startsWith('https://push.example.org/')){sent.push({u,o});return new Response('',{status:deny&&u.endsWith(deny)?403:201})}return FA(u,o)};
  await start('Abo alt');const L3=JSON.parse(store.get('push:thomas@example.org'));
  ok(sent.length===3&&L3.length===2&&!L3.some(q=>q.endpoint.endsWith('/t2'))&&store.get('pushstale:thomas@example.org')==='1','403 vom Pushdienst: Abo entfernt, Konto als veraltet markiert');
  g=await pg(cT);ok(g.j.stale===true,'GET meldet stale:true → das Gerät erneuert sein Abo');
  y=await pq(cT,{action:'sub',sub:{endpoint:'https://push.example.org/send/t2',keys:{p256dh:uaPub,auth}}});ok(y.j.ok&&y.j.was===true&&!store.has('pushstale:thomas@example.org')&&(await pg(cT)).j.stale===false&&JSON.parse(store.get('push:thomas@example.org')).every(q=>q.kid===pub),'neues Abo: «war veraltet» zurückgemeldet, Markierung weg, Abo mit Schlüssel-Kennung');
  deny='';const L=JSON.parse(store.get('push:thomas@example.org'));L[0].kid='ALT';await CACHE.put('push:thomas@example.org',JSON.stringify(L));sent.length=0;await start('Schlüssel gewechselt');
  ok(sent.length===L.length-1&&!sent.some(x=>x.u===L[0].endpoint)&&store.get('pushstale:thomas@example.org')==='1','Abo zu einem alten Schlüssel: gar nicht gesendet (sonst 403), als veraltet markiert');
  await pq(cT,{action:'sub',sub:{endpoint:L[0].endpoint,keys:{p256dh:uaPub,auth}}});ok(!store.has('pushstale:thomas@example.org')&&JSON.parse(store.get('push:thomas@example.org')).length===L.length,'erneuertes Abo ersetzt das alte');
  globalThis.fetch=Fd}
 /* 403 je Ursache: immer mit Code und verständlichem Grund */
 {const e2={CACHE,TRACK_USERS:env.TRACK_USERS,VAPID_PUBLIC:pub,VAPID_PRIVATE:d};
  const a1=await pq(cX,{action:'follow',id:'x',on:true}),a2=await api.onRequestPost({request:rq('/api/track',{cookie:cT,body:{action:'end',id:z1}}),env:e2}).then(async r=>({st:r.status,j:await r.json()}));
  const a3=await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cT,body:{ride:z1,points:[{lat:47,lon:7.6}]}}),env:e2}).then(async r=>({st:r.status,j:await r.json()}));
  const cV=await user('neu@example.org',{ver:false,track:true}),a4=await mw.onRequest({request:rq('/api/track/push',{cookie:cV}),env:e2,next:async()=>new Response('WEITER')}).then(async r=>({st:r.status,j:await r.json()}));
  const a5=await pq(cT,{action:'follow',id:'0000000000000000',on:true}),a6=await pq(cT,{action:'gibtsnicht'});
  const all=[a1,a2,a3,a4,a5,a6],bad=/^(fehler|error|http)\b|\b(403|404|400)\b/i;
  ok(a1.st===403&&a1.j.code==='track'&&a2.st===403&&a2.j.code==='owner'&&a3.st===403&&a3.j.code==='owner'&&a4.st===403&&a4.j.code==='verify'&&a5.st===404&&a5.j.code==='pilot'&&a6.j.code==='action','403/404 je Ursache mit Code: track, owner (ändern), owner (senden), verify (Adresse unbestätigt), pilot, action');
  ok(all.every(x=>x.j.reason&&x.j.reason.length>15&&!bad.test(x.j.reason)),'jeder Grund ist ein ganzer Satz ohne «Fehler»/«HTTP 403»: '+all.map(x=>x.j.code).join(', '))}
 ok(Object.entries(T.WHY).every(([k,v])=>v.length>15&&/–|\./.test(v)&&!/^(fehler|http)/i.test(v)),'Server-Gründe (WHY): '+Object.keys(T.WHY).length+' Codes, alle mit Satz und nächster Handlung');
 /* ohne Schlüssel: kein Absturz, klare Meldung, auf Wunsch E-Mail */
 const env0={CACHE,TRACK_USERS:env.TRACK_USERS,RESEND_KEY:'x',MAIL_FROM:'noreply@example.org'},mails=[];globalThis.fetch=async(u,o)=>{if(String(u).includes('resend'))mails.push(JSON.parse(o.body));return new Response('{}',{status:String(u).includes('push.example.org')?410:200})};
 const r0=await pushApi.onRequestGet({request:rq('/api/track/push',{cookie:cT}),env:env0});ok(r0.status===200&&(await r0.json()).ready,'ohne VAPID-Schlüssel in der Umgebung: der Server erzeugt selbst ein Schlüsselpaar, kein Absturz');
 {const k1=JSON.parse(store.get('cfg:vapid')||'null'),g1=await pushApi.onRequestGet({request:rq('/api/track/push',{cookie:cT}),env:env0}),j1=await g1.json();await pushApi.onRequestGet({request:rq('/api/track/push',{cookie:cT}),env:env0});const k2=JSON.parse(store.get('cfg:vapid')||'null');
  ok(k1&&k1.pub&&k1.d&&Buffer.from(k1.pub.replace(/-/g,'+').replace(/_/g,'/'),'base64').length===65&&j1.ready&&j1.pub===k1.pub&&k2.pub===k1.pub&&k2.d===k1.d,'selbst erzeugtes Schlüsselpaar: einmalig, stabil, Antwort nennt nur den öffentlichen Teil');
  ok(!JSON.stringify(j1).includes(k1.d),'der private Schlüssel steht in keiner Antwort');}
 await pushApi.onRequestPost({request:rq('/api/track/push',{cookie:cT,body:{action:'mail',on:true}}),env:env0});
 const z2=await api.onRequestPost({request:rq('/api/track',{cookie:cD,body:{action:'create',title:'Mail',type:'hot'}}),env:env0}),zid2=(await z2.json()).id,r1=await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cD,body:{ride:zid2,points:[{lat:47,lon:7.6,alt:600}]}}),env:env0});
 ok(r1.status===200&&mails.length===1&&mails[0].to[0]==='thomas@example.org'&&/V D\. ist live \(Heissluft\)/.test(mails[0].subject),'ohne Push: E-Mail an Freunde, die das gewählt haben');
 globalThis.fetch=FA;
 const pq2=await pushApi.onRequestGet({request:rq('/api/track/push',{cookie:cX}),env:envP});ok(pq2.status===403,'Personenliste nur mit Zugang');
 const vj=(await import('node:fs')).readFileSync(R+'tools/vapid.js','utf8');ok(/process\.env\.CI/.test(vj)&&!/VAPID_PRIVATE=[A-Za-z0-9_-]{20}/.test(vj),'tools/vapid.js gibt Schlüssel nur lokal aus, enthält selbst keine')}

/* 6f Nur der Eigentümer stellt ein; Fahrtenbuch; Nachrechnen und Zusammenfassung; Nachholen im Lauf */
{const envM={CACHE,TRACK_USERS:env.TRACK_USERS,RESEND_KEY:'re_test',MAIL_FROM:'Balloon Manager <noreply@example.org>',ADMIN:'david@strasmann.eu,admin2@example.org'},FA=globalThis.fetch,mails=[];
 globalThis.fetch=async(u,o)=>{u=String(u);if(u.includes('api.resend.com')){const m=JSON.parse(o.body);if(/Zusammenfassung/.test(m.subject))mails.push(m);return new Response('{}',{status:200})}return FA(u,o)};
 const P2=(b,c)=>api.onRequestPost({request:rq('/api/track',{cookie:c,body:b}),env:envM}).then(async r=>({st:r.status,j:await r.json()}));
 await CACHE.put('u:admin2@example.org',JSON.stringify(Object.assign(JSON.parse(store.get('u:admin2@example.org')),{track:true})));
 let z=await P2({action:'create',title:'Fahrtenbuch',type:'gas'},cD);const fid=z.j.id;
 const pts=[];for(let i=0;i<400;i++){const t=Date.now()-3600e3+i*8000;pts.push({seq:i+1,t,lat:47+i*0.0004,lon:7.6+i*0.0007,alt:600+Math.min(i,200)*4,speed_kmh:14,course:60,vario_ms:i<200?0.5:0,accuracy:6,satellites:12,battery:80,temperature:5,pressure:900,humidity:70,remaining_kg:300-(i>150?20:0),drop_kg:i===150?20:undefined,event:i===150?'drop':undefined})}
 for(let i=0;i<pts.length;i+=200){const r=JSON.parse(store.get('trk:'+fid));r.inAt=0;await CACHE.put('trk:'+fid,JSON.stringify(r));await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cD,body:{ride:fid,points:pts.slice(i,i+200)}}),env:envM})}
 for(const a of ['end','land','arch','token','view','unview','del','update','ana','post','learn']){const t=await P2({action:a,id:fid,on:true},cT),ad=await P2({action:a,id:fid,on:true},cA);ok(t.st===403&&(a==='del'?ad.st===400&&ad.j.code==='why':ad.st===403),'«'+a+'»: anderes Konto → 403, Admin → 403'+(a==='del'?' (Löschen nur mit Grund: 400)':''))}
 x=await get('?ride='+fid,cT);ok(x.j.ride.mine===false&&!('dev' in x.j.ride&&x.j.ride.dev===undefined)&&x.j.ride.mine===false,'Zuschauer bekommt mine=false (keine Bedienelemente)');
 const tj=(await import('node:fs')).readFileSync(R+'track.js','utf8');ok(/const own=r\.mine\?'<div class="tk-own">/.test(tj)&&/Ansichts-Link: diese Fahrt ohne Konto ansehen/.test(tj),'Bedienelemente nur für den Eigentümer gerendert (schmale Leiste, Link klein)');
 z=await P2({action:'post',id:fid,post:{ver:1,mods:{}}},cD);ok(z.st===409,'Nachrechnen erst nach dem Ende');
 z=await P2({action:'end',id:fid},cD);const rr=JSON.parse(store.get('trk:'+fid));ok(z.j.ok&&rr.arch===true&&!ttl.has('trk:'+fid)&&rr.blk.every(([n])=>!ttl.has('trkb:'+fid+':'+n)),'beendete Fahrt im Fahrtenbuch: ohne Ablauf');
 x=await get('?ride='+fid,cD);const all=x.j.pts;ok(all.length===400&&all[150].db===20&&all[10].vs===0.5&&all[10].acc===6&&all[10].n===12&&all[10].bat===80&&all[10].T===5&&all[10].p===900&&all[10].v===14&&all[10].c===60&&all[150].e==='drop'&&x.j.ride.drops.length===1&&x.j.ride.type==='gas','alle 400 Punkte mit allen Feldern gespeichert (Höhe, Fahrt, Kurs, Vario, Genauigkeit, Bordwerte, Abwurf, Ereignis)');
 const T2=await import(R+'track.js'.replace('track.js','lib/track.js'));
 {const g=await import('node:vm');const ctx={};ctx.window=ctx;ctx.globalThis=ctx;g.runInNewContext((await import('node:fs')).readFileSync(R+'track.js','utf8'),ctx);const K=ctx.BWTK,gx=K.gpx({title:'F',type:'gas',drops:x.j.ride.drops,plan:[]},all),km=K.kml({title:'F',type:'gas',drops:x.j.ride.drops},all);ok((gx.match(/<trkpt /g)||[]).length===400&&/Ballastabwurf 20 kg/.test(gx)&&(km.match(/ /g)||[]).length>400,'Fahrtenbuch exportierbar als GPX und KML (alle Punkte)')}
 const post={ver:1,by:'gerät',n:42,mods:{icon_seamless:{n:42,k:1.05,dd:4,mae:6,ve:4.1,hit:0.71},ecmwf_ifs025:{n:42,k:0.88,dd:-12,mae:13,ve:8.3,hit:0.38},gfs_seamless:{n:42,k:1.3,dd:18,mae:19,ve:11.2,hit:0.21},strasi:{n:42,k:1.02,dd:2,mae:5,ve:3.8,hit:0.76}},best:'strasi',bands:[{b:[500,1000],n:20,ve:3.5,dd:2,k:1,hit:0.8}],land:{icon_seamless:4.2,strasi:2.1}};
 await CACHE.put('nach:david@strasmann.eu:live'+fid,JSON.stringify({src:'live',gas:true,mods:post.mods,tracks:[{seg:Array.from({length:42},(_,i)=>[900,1,20,19,60,58])}]}));
 z=await P2({action:'post',id:fid,post},cD);ok(z.j.ok&&z.j.stored&&z.j.mailed&&mails.length===1,'Nachrechnung gespeichert, genau eine Mail');
 const M=mails[0];ok(M.to[0]==='david@strasmann.eu'&&/^Deine Fahrt vom \d\d\.\d\d\.\d{4} – Zusammenfassung$/.test(M.subject)&&M.text&&M.html&&!/<img/i.test(M.html),'Mail an den Sender, Betreff, Text- und HTML-Teil, ohne Tracking-Pixel');
 ok(/Eckdaten/.test(M.text)&&/Ballast: Restballast 280 kg, 1 Abwürfe \(20 kg\)/.test(M.text)&&/Soll gegen Ist/.test(M.text)&&/Landeort Strasi mit deinem Steuerplan: 2.1 km/.test(M.text)&&/Treffer 76 %/.test(M.text)&&/Am besten lag: Strasi/.test(M.text),'Mail: Eckdaten (mit Ballast), Soll/Ist, Wind je Modell mit Trefferquote, bestes Modell');
 ok(/So hat deine Fahrt das Strasi-Modell verbessert/.test(M.text)&&/Verwertbare ruhige Messungen dieser Fahrt: 42, davon 42 Abschnitte/.test(M.text)&&/ICON \d+ % → \d+ %/.test(M.text)&&/vorher \d+\.\d km\/h, mit den neuen Gewichten \d+\.\d km\/h/.test(M.text)&&/beim nächsten wöchentlichen Lauf im Strasi-Modell angewandt|Das Strasi-Modell nutzt diese Gewichte noch nicht/.test(M.text),'Mail: Strasi-Beitrag mit Gewichtsverschiebung und ehrlicher Mindestmenge');
 ok(/Herzlichen Dank fürs Mitfahren/.test(M.text)&&/freiwillige Spende, ohne Gegenleistung und ohne Abo/.test(M.text)&&/https:\/\/www\.paypal\.com\/donate\/\?business=david%40strasmann\.eu&currency_code=CHF/.test(M.text)&&/\/track#ride=/.test(M.text),'Mail: Dank, PayPal-Spendenlink (freiwillig), Link zur Fahrt');
 {const TPm=await import(R+'lib/trackpost.js'),mm=TPm.buildMail({ride:{title:'X',type:'hot',t0:Date.now()},stats:null,post:{n:12,mods:{icon_seamless:{n:12,ve:3}}},before:TPm.mwOf([]),after:TPm.mwOf([{mods:{icon_seamless:{n:12,ve:3},gfs_seamless:{n:12,ve:9}}}]),seg:12,link:'https://example.org/track#ride=x'});
  ok(/noch 1 Fahrt und 66 Abschnitte/.test(mm.text)&&/Landeort gegen Prognose: nicht berechenbar/.test(mm.text)&&!/Unterstützen/.test(mm.text),'Mail: Mindestmenge ehrlich («noch 1 Fahrt und 66 Abschnitte»), Nicht-Berechenbares wird so benannt')}
 z=await P2({action:'post',id:fid,post},cD);ok(z.j.already&&mails.length===1,'erneutes Nachrechnen/Öffnen: nichts doppelt, keine zweite Mail');
 /* u.mails=false: keine Mail */
 {const u=JSON.parse(store.get('u:thomas@example.org'));u.mails=false;await CACHE.put('u:thomas@example.org',JSON.stringify(u));let q=await P2({action:'create',title:'Ohne Mail'},cT);const tid=q.j.id;
  await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cT,body:{ride:tid,points:[{lat:47,lon:7.6,alt:600},{lat:47.001,lon:7.601,alt:610,timestamp:Date.now()+1000}]}}),env:envM});await P2({action:'end',id:tid},cT);q=await P2({action:'post',id:tid,post},cT);ok(q.j.ok&&mails.length===1&&JSON.parse(store.get('trka:'+tid)).mailed==='aus','u.mails=false: keine Mail');u.mails=true;await CACHE.put('u:thomas@example.org',JSON.stringify(u))}
 /* Handy fällt aus: Fahrt ohne Punkte seit 6 h → der Lauf beendet, rechnet nach (Open-Meteo als Attrappe) und schickt einmal die Mail */
 {let q=await P2({action:'create',title:'Akku leer',type:'hot'},cD);const lid=q.j.id,t0=Date.now()-9*36e5,pp=[];let la=47,lo=7.6;
  for(let i=0;i<300;i++){pp.push({seq:i+1,t:t0+i*5000,lat:+la.toFixed(6),lon:+lo.toFixed(6),alt:800+i*0.5});la+=8*Math.cos(60*Math.PI/180)*5/111320;lo+=8*Math.sin(60*Math.PI/180)*5/(111320*Math.cos(47*Math.PI/180))}
  for(let i=0;i<pp.length;i+=150){const r=JSON.parse(store.get('trk:'+lid));r.inAt=0;await CACHE.put('trk:'+lid,JSON.stringify(r));await ing.onRequestPost({request:rq('/api/track/ingest',{cookie:cD,body:{ride:lid,points:pp.slice(i,i+150)}}),env:envM})}
  const TP=createRequire0(import.meta.url)('../tools/trackpost.js'),om=[];const fakeOM=async u=>{om.push(u);const m=/models=(\w+)/.exec(u)[1],time=[],H={time};const PLs=[1000,950,925,900,850,800,700,600,500];for(let h=0;h<48;h++)time.push(new Date(Math.floor(t0/36e5)*36e5-12*36e5+h*36e5).toISOString().slice(0,16));
   for(const p of PLs){H['wind_speed_'+p+'hPa']=time.map(()=>m==='icon_seamless'?8:m==='gfs_seamless'?4:8);H['wind_direction_'+p+'hPa']=time.map(()=>m==='ecmwf_ifs025'?270:240);H['geopotential_height_'+p+'hPa']=time.map(()=>44330*(1-Math.pow(p/1013.25,0.1903)))}return new Response(JSON.stringify({hourly:H}))};
  const out=[],logs=[];const L0=console.log;console.log=(...a)=>logs.push(a.join(' '));
  const c1=await TP.run({kv:CACHE,env:{TRACK_USERS:env.TRACK_USERS,MAIL_OUT:'1'},fetch:fakeOM,mail:async(to,s,t,e,h)=>{out.push({to,s,t,h});return true}});
  const c2=await TP.run({kv:CACHE,env:{TRACK_USERS:env.TRACK_USERS,MAIL_OUT:'1'},fetch:fakeOM,mail:async(to,s,t,e,h)=>{out.push({to,s,t,h});return true}});console.log=L0;
  const rl=JSON.parse(store.get('trk:'+lid)),A=JSON.parse(store.get('trka:'+lid));
  ok(rl.status==='ended'&&rl.arch===true&&A.post&&A.post.by==='lauf'&&A.analysed.ver===1,'Lauf: ausgefallenes Handy → Fahrt beendet, ins Fahrtenbuch, nachgerechnet');
  ok(A.post.mods.icon_seamless&&A.post.mods.icon_seamless.ve<A.post.mods.ecmwf_ifs025.ve&&A.post.mods.icon_seamless.ve<A.post.mods.gfs_seamless.ve&&A.post.best==='icon_seamless','Lauf: Modellvergleich aus der Spur (ICON trifft den künstlichen Wind am besten, Fehler '+A.post.mods.icon_seamless.ve+' km/h)');
  ok(out.filter(m=>/Zusammenfassung/.test(m.s)).length===1&&c2.nachgerechnet===0&&c2.mails===0,'Lauf: Zusammenfassung genau einmal, zweiter Lauf tut nichts doppelt');
  ok(om.every(u=>/historical-forecast-api\.open-meteo\.com/.test(u))&&!logs.some(l=>/@|\d+\.\d{3,}/.test(l)),'Lauf: Modellwind von Open-Meteo, Protokoll ohne Adressen und Positionen')}
 /* Löschen: Lerneintrag bleibt nur als anonyme Vergleichswerte */
 z=await P2({action:'del',id:fid},cD);const ne=JSON.parse(store.get('nach:david@strasmann.eu:live'+fid));ok(z.j.ok&&ne.ride===null&&ne.name==='Live-Fahrt'&&!store.has('trka:'+fid),'Fahrt löschen: alles weg, Lerneintrag nur noch als anonyme Vergleichswerte');
 globalThis.fetch=FA}

/* 6g Skalierung: 2000 freigeschaltete Konten – Suche liefert höchstens 8 Treffer, ohne Adressen, ohne Durchsuchen aller Konten */
{const pidx=JSON.parse(store.get('pidx'));for(let i=0;i<2000;i++){const e='pilot'+i+'@example.org';pidx.push({id:('00000000'+i.toString(16)).slice(-16),n:(i%2?'Anna':'Andreas')+' '+String.fromCharCode(65+i%26)+'.',k:((i%2?'anna':'andreas')+' '+String.fromCharCode(97+i%26)+'. muster'+i),e})}await CACHE.put('pidx',JSON.stringify(pidx));
 let reads=0;const G0=CACHE.get,L0=CACHE.list;let lists=0;CACHE.get=async(k,o)=>{reads++;return G0(k,o)};CACHE.list=async(o)=>{lists++;return L0(o)};
 const t0=performance.now(),q=await pushApi.onRequestPost({request:rq('/api/track/push',{cookie:cT,body:{action:'search',q:'an'}}),env}),j=await q.json(),ms=performance.now()-t0;CACHE.get=G0;CACHE.list=L0;
 ok(j.hits.length===8&&!/@/.test(JSON.stringify(j))&&j.hits.every(h=>/^(Anna|Andreas) [A-Z]\.$/.test(h.name)),'2000 Konten: Suche «an» liefert höchstens 8 Treffer, nur Vorname + Initial');
 ok(lists===0&&reads<30&&ms<200,'Suche ohne Durchsuchen aller Konten ('+reads+' Lesezugriffe, '+Math.round(ms)+' ms)');
 await CACHE.put('pidx',JSON.stringify(pidx.slice(0,pidx.length-2000)));
 const actK=[...store.keys()].filter(k=>k.startsWith('tidx:'));ok(actK.includes('tidx:act'),'Index der aktiven Fahrten gepflegt (Übersicht ohne Durchsuchen aller Fahrten)')}

/* 7 Archiv, Löschen, Konto löschen */
x=await post({action:'arch',id,on:true},cD);ok(!ttl.has('trk:'+id)&&!ttl.has('trkb:'+id+':0'),'archiviert: Fahrt und Blöcke ohne Ablauf');
x=await post({action:'arch',id,on:false},cD);ok(ttl.has('trk:'+id)&&ttl.has('trkb:'+id+':1'),'aus dem Archiv: wieder mit Ablauf');
x=await post({action:'del',id:id2},cT);ok(x.j.ok&&!store.has('trk:'+id2),'Eigentümer löscht seine Fahrt');
{const dIds=[...store.keys()].filter(k=>k.startsWith('trk:')&&JSON.parse(store.get(k)).owner==='david@strasmann.eu').map(k=>k.slice(4));await A.wipeUser(env,'david@strasmann.eu');
 ok(dIds.length>0&&!dIds.some(i=>store.has('trk:'+i)||store.has('trka:'+i)||[...store.keys()].some(k=>k.startsWith('trkb:'+i)))&&![...store.keys()].some(k=>k.startsWith('push:david')||k.startsWith('nach:david')),'Konto löschen entfernt eigene Fahrten, Punkt-Blöcke, Analysen, Lerneinträge und Abos')}

/* 8 Fahrtenbuch dauerhaft und Archiv aller beendeten Fahrten (nur Betreiber, für alle anderen unsichtbar) */
{const AR=await import(R+'functions/api/track/archive.js'),envA={CACHE,TRACK_USERS:'thomas@example.org,anna@example.org',ADMIN:'david@strasmann.eu'};
 const cD2=await user('david@strasmann.eu'),cT2=await user('thomas@example.org'),cN=await user('anna@example.org');
 const NF=async()=>new Response('<!doctype html>nicht gefunden',{status:404,headers:{'content-type':'text/html'}});
 const ag=async(q,c)=>{const r=await AR.onRequestGet({request:rq('/api/track/archive'+q,{cookie:c}),env:envA,next:NF});return{st:r.status,t:await r.text(),ct:r.headers.get('content-type')}};
 const pT=async(b,c)=>{const r=await api.onRequestPost({request:rq('/api/track',{cookie:c,body:b}),env:envA});return{st:r.status,j:await r.json()}};
 const mk=async(c,title,t0,type)=>{const z=await pT({action:'create',title,type:type||'hot'},c);const id=z.j.id;const r=JSON.parse(store.get('trk:'+id));r.t0=t0;r.tStart=t0;r.n=300;r.dist=12.3;r.last={t:t0+3600e3,la:47,lo:7.6};await CACHE.put('trk:'+id,JSON.stringify(r));await pT({action:'end',id},c);return id};
 const a1=await mk(cT2,'Archiv A',Date.UTC(2026,10,3,7)),a2=await mk(cT2,'Archiv B',Date.UTC(2026,11,1,7),'gas'),a3=await mk(cN,'Archiv C',Date.UTC(2026,11,9,6)),a4=await mk(cN,'Archiv D',Date.UTC(2025,5,20,5));
 {const r=JSON.parse(store.get('trk:'+a1));ok(r.arch&&!ttl.has('trk:'+a1)&&JSON.parse(store.get('tidx:day:2026-11-03')).some(x=>x.id===a1)&&!/@/.test(store.get('tidx:day:2026-11-03')),'beendete Fahrt: dauerhaft (ohne Ablauf), im Tagesindex, ohne Mailadressen')}
 /* für alle ausser dem Betreiber: genau wie ein unbekannter Pfad */
 const nf=await NF(),nft=await nf.text();
 for(const[c,w]of[[cT2,'freigeschaltetes Konto'],[cN,'zweites Konto'],[null,'ohne Anmeldung / Link-Besucher']]){const x=await ag('?days=1',c),y=await ag('?month=2026-12',c);ok(x.st===404&&x.t===nft&&x.ct===nf.headers.get('content-type')&&y.st===404&&y.t===nft,'Archiv für '+w+': dieselbe 404 wie ein unbekannter Pfad (kein Hinweis)')}
 {const L1=await get('',cT2,envA),L2=await get('',cD2,envA);ok(!('admin' in L1.j)&&L2.j.admin===true,'Übersicht: Feld «admin» nur beim Betreiber, sonst gar nicht vorhanden')}
 const tj=(await import('node:fs')).readFileSync(R+'track.js','utf8');ok(!/archive|Archiv aller|tk-arch|Jahr → Monat/.test(tj)&&/track-admin\.js/.test(tj)&&/if\(j\.admin&&/.test(tj),'track.js enthält nichts vom Archiv; track-admin.js wird nur nach Bestätigung durch den Server geladen');
 /* Betreiber: Tage, Monat neueste zuerst, Typ-Filter, Pilot-Filter */
 let x=await ag('?days=1',cD2),D=JSON.parse(x.t).days;ok(x.st===200&&D['2026-11-03']>=1&&D['2026-12-09']>=1&&D['2025-06-20']>=1,'Betreiber: Tage mit Anzahl ('+Object.keys(D).length+' Tage)');
 x=await ag('?month=2026-12',cD2);let M=JSON.parse(x.t);M.rides=M.rides.filter(r=>r.id===a2||r.id===a3);ok(M.rides.length===2&&M.rides[0].id===a3&&M.rides[1].id===a2&&M.rides.every(r=>r.p&&!/@/.test(JSON.stringify(r))),'Monat Dezember: neueste zuerst (9. vor 1.), Pilot als Anzeigename, keine Adressen');
 x=await ag('?month=2026-12&ty=gas',cD2);ok(JSON.parse(x.t).rides.map(r=>r.id).join()===a2,'Filter Ballonart: nur Gas');
 const h=JSON.parse((await ag('?q=v',cD2)).t);ok(Array.isArray(h.hits),'Pilotsuche über den Namensindex');
 {const pid=await T.pidOf(A.sha,'anna@example.org');await T.pidxPut(CACHE,A.sha,JSON.parse(store.get('u:anna@example.org')),true);x=JSON.parse((await ag('?pid='+pid,cD2)).t);ok(x.total===2&&x.rides[0].id===a3&&x.rides[1].id===a4,'Filter Pilot: Fahrtenbuch neueste zuerst ('+x.total+')')}
 /* Seiten zu je 100: 230 Fahrten in einem Monat */
 {for(let i=0;i<230;i++)await T.archAdd(CACHE,{id:'b'+i.toString(16).padStart(15,'0'),owner:'x@example.org',pilot:'P '+i,type:'hot',tStart:Date.UTC(2024,2,1+(i%28),6,i%60)},'p');
  const p1=JSON.parse((await ag('?month=2024-03',cD2)).t),p2=JSON.parse((await ag('?month=2024-03&cursor='+p1.next,cD2)).t),p3=JSON.parse((await ag('?month=2024-03&cursor='+p2.next,cD2)).t),all=p1.rides.concat(p2.rides,p3.rides);
  ok(p1.rides.length===100&&p2.rides.length===100&&p3.rides.length===30&&p3.next===null&&p1.total===230&&new Set(all.map(r=>r.id)).size===230&&all.every((r,i)=>!i||all[i-1].t>=r.t),'Seiten: 100 + 100 + 30, lückenlos, absteigend sortiert')}
 /* Index nach Wieder-Öffnen, Löschen, Konto-Löschen */
 await pT({action:'reopen',id:a2},cT2);ok(!JSON.parse(store.get('tidx:day:2026-12-01')||'[]').some(x=>x.id===a2),'wieder geöffnet: aus dem Archiv-Index');await pT({action:'end',id:a2},cT2);ok(JSON.parse(store.get('tidx:day:2026-12-01')).some(x=>x.id===a2),'wieder beendet: wieder im Index (einmal)');
 await pT({action:'del',id:a1},cT2);ok(!store.has('tidx:day:2026-11-03')||!JSON.parse(store.get('tidx:day:2026-11-03')).some(x=>x.id===a1),'gelöscht: aus dem Index');
 {const z=await pT({action:'del',id:a2,why:'Datenschutz-Anfrage'},cD2),lg=[...store.keys()].filter(k=>k.startsWith('log:david@strasmann.eu')).map(k=>store.get(k)).join();ok(z.j.ok&&!store.has('trk:'+a2)&&/Admin: fremde Fahrt gelöscht/.test(lg)&&/Datenschutz-Anfrage/.test(lg),'Betreiber löscht fremde Fahrt nur mit Grund, protokolliert')}
 await A.wipeUser(envA,'anna@example.org');ok(!store.has('trk:'+a3)&&!JSON.parse(store.get('tidx:day:2026-12-09')||'[]').some(x=>x.id===a3)&&!JSON.parse(store.get('tidx:days')||'{}')['2025-06-20'],'Konto gelöscht: Fahrten und Archiv-Einträge weg, Tageszähler bereinigt');
 /* Fahrtenbuch voll (500): älteste läuft nach 30 Tagen ab, Hinweis */
 {const ids=[];for(let i=0;i<500;i++)ids.push('c'+i.toString(16).padStart(15,'0'));const old={id:ids[0],owner:'thomas@example.org',status:'ended',arch:true,title:'Älteste',t0:Date.UTC(2020,0,1),tStart:Date.UTC(2020,0,1),created:Date.UTC(2020,0,1),landed:{t:Date.UTC(2020,0,1,2)}};
  await CACHE.put('trk:'+ids[0],JSON.stringify(old));await T.archAdd(CACHE,old,'p');await CACHE.put('tidx:book:thomas@example.org',JSON.stringify(ids));
  const n5=await mk(cT2,'Nummer 501',Date.UTC(2026,11,10,7)),o=JSON.parse(store.get('trk:'+ids[0])),nr=JSON.parse(store.get('trk:'+n5)),bk=JSON.parse(store.get('tidx:book:thomas@example.org'));
  ok(!o.arch&&ttl.get('trk:'+ids[0])<=31*86400&&/Fahrtenbuch voll \(500/.test(o.note)&&/läuft in 30 Tagen ab/.test(nr.note)&&bk.length===500&&!bk.includes(ids[0])&&bk.includes(n5)&&!JSON.parse(store.get('tidx:day:2020-01-01')||'[]').length,'Fahrtenbuch voll (500): die älteste läuft in 30 Tagen ab, mit Hinweis an beiden Fahrten')}
}

/* 9 «Meine Piloten»: Push je Pilot, Migration alter Favoriten, letzte Fahrt, Suche */
{const envF={CACHE,TRACK_USERS:'thomas@example.org,lea@example.org,mia@example.org'};const cL=await user('lea@example.org',{vorname:'Lea',name:'Zahn'}),cM=await user('mia@example.org',{vorname:'Mia',name:'Alb'}),cT3=await user('thomas@example.org',{follow:['lea@example.org']});
 for(const e of['lea@example.org','mia@example.org','thomas@example.org'])await T.pidxPut(CACHE,A.sha,JSON.parse(store.get('u:'+e)),true);
 const pq=(c,b)=>pushApi.onRequestPost({request:rq('/api/track/push',{cookie:c,body:b}),env:envF}).then(async r=>({st:r.status,j:await r.json()})),pg=c=>pushApi.onRequestGet({request:rq('/api/track/push',{cookie:c}),env:envF}).then(async r=>r.json());
 let g=await pg(cT3);const lea=g.favs.find(f=>f.name==='Lea Z.');ok(lea&&lea.push===true&&/^#[0-9a-f]{6}$/.test(lea.col)&&!/@/.test(JSON.stringify(g.favs)),'Migration: alter Favorit (u.follow ohne Einstellung) → Push an; Farbe, keine Adressen');
 const mia=(await pq(cT3,{action:'search',q:'mi'})).j.hits.find(h=>h.name==='Mia A.');await pq(cT3,{action:'follow',id:mia.id,on:true});
 let y=await pq(cT3,{action:'fpush',id:lea.id,on:false});const fl=JSON.parse(store.get('fol:lea@example.org')||'[]'),tu=JSON.parse(store.get('u:thomas@example.org'));
 ok(y.j.ok&&y.j.push===false&&!fl.includes('thomas@example.org')&&tu.follow.includes('lea@example.org')&&tu.fpush['lea@example.org']===false,'Push je Pilot aus: Favorit bleibt, keine Nachricht mehr (Index fol: ohne Thomas)');
 g=await pg(cT3);ok(g.favs.find(f=>f.name==='Lea Z.').push===false&&g.favs.find(f=>f.name==='Mia A.').push===true,'Leiste meldet Push je Pilot');
 /* Lea startet: Thomas bekommt nichts (Push aus) */
 {const calls=[];const deps={trackOf:A.trackOf,pushUser:async(e,kv,em)=>{calls.push(em);return 1},mailReady:()=>false,sendMail:async()=>0,origin:H};const r=await T.notifyLive(envF,CACHE,{id:'z'.repeat(16),owner:'lea@example.org',pilot:'Lea Z.',type:'hot'},deps);
  await CACHE.put('fol:lea@example.org',JSON.stringify(['thomas@example.org']));const r2=await T.notifyLive(envF,CACHE,{id:'y'.repeat(16),owner:'lea@example.org',pilot:'Lea Z.',type:'hot'},deps);ok(calls.length===0,'Live-Start: Push-Schalter aus wird auch bei altem Index beachtet')}
 y=await pq(cT3,{action:'fpush',id:lea.id,on:true});ok(y.j.push===true&&JSON.parse(store.get('fol:lea@example.org')).includes('thomas@example.org'),'Push wieder an');
 /* letzte beendete Fahrt für das Blatt */
 {const z=await api.onRequestPost({request:rq('/api/track',{cookie:cL,body:{action:'create',title:'Abend über dem Tal',type:'hot'}}),env:envF}),id=(await z.json()).id;const r=JSON.parse(store.get('trk:'+id));r.n=200;r.tStart=Date.now()-5e6;r.dist=14.2;r.maxA=1600;r.last={t:Date.now()-1e6,la:47,lo:7.6};await CACHE.put('trk:'+id,JSON.stringify(r));
  await api.onRequestPost({request:rq('/api/track',{cookie:cL,body:{action:'end',id}}),env:envF});y=await pq(cT3,{action:'pilot',id:lea.id});
  ok(y.j.ok&&y.j.last&&y.j.last.id===id&&y.j.last.dist===14.2&&y.j.fav===true&&!/@|47\.0|7\.6/.test(JSON.stringify(y.j)),'Blatt: letzte beendete Fahrt mit Kernzahlen, ohne Adresse und ohne Position')}
 y=await pq(cT3,{action:'fpush',id:'0'.repeat(16),on:false});ok(y.st===404&&y.j.code==='pilot','Push-Schalter nur für eigene Favoriten');
 const hits=(await pq(cT3,{action:'search',q:'an'})).j.hits;ok(hits.length<=8&&!/@/.test(JSON.stringify(hits)),'Suche höchstens 8 Treffer, nie Adressen');
 y=await pq(cT3,{action:'follow',id:lea.id,on:false});y=await pq(cT3,{action:'follow',id:lea.id,on:true});ok(!JSON.parse(store.get('u:thomas@example.org')).fpush['lea@example.org'],'neu hinzugefügt: Push wieder Standard an')}
console.log(bad?bad+' FEHLER':'alle '+n+' Tracking-Tests bestanden');process.exit(bad?1:0);
