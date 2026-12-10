// Überwachung und Lernen ohne Netz: Datei statt Cloudflare-Speicher, Mock-Wetter, E-Mails in eine Datei.
const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bmw-')),KV=path.join(dir,'kv.json'),MO=path.join(dir,'mail.txt'),R=path.join(__dirname,'..');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const d=new Date(Date.now()+864e5);d.setUTCHours(10,0,0,0);const t0=d.getTime();
const trip=(id,o)=>Object.assign({id,email:id+'@example.org',kind:'alpen',title:'Alpenüberquerung ab Hasle',created:Date.now(),t0,t1:t0+5*36e5,site:{id:'hasle',n:'Hasle',lat:47.019,lon:7.656,elev0:560},set:{A:{}},sum:{ok:true,lv:0,end:{lat:41,lon:13},dist:600,dur:300,maxAlt:5000,warns:[]},path:'',watch:true,arch:false,hist:[],runs:0},o||{});
const kv={'trip:a@example.org:aa':JSON.stringify(trip('a')),'trip:b@example.org:bb':JSON.stringify(trip('b',{watch:false})),'trip:c@example.org:cc':JSON.stringify(trip('c',{t0:Date.now()-36e5})),
  'trip:d@example.org:dd':JSON.stringify(trip('d',{t0:t0-2*36e5,kind:'weit',title:'Weitfahrt ab Hasle',set:{A:{},far:{}}})),'trip:e@example.org:ee':JSON.stringify(trip('e',{t0:t0-2*36e5,kind:'eco',title:'Eco Flight',site:{id:'eco',n:'Pontarlier',lat:46.9,lon:6.35,elev0:820},set:{eco:{step:15}}})),
  ['log:x@example.org:'+new Date().toISOString().slice(0,10)+':zz1']:JSON.stringify([{t:Date.now()-5000,k:'App geöffnet',d:'v2.5.0 · /'},{t:Date.now()-4000,k:'Fehler',d:'x is not a function'},{t:Date.now()-3000,k:'Meldung',d:'Anzeigefehler (renderTraj): x is not a function · x@example.org – Daten'},{t:Date.now()-2000,k:'Klick',d:'Hasle 47.01900'}]),
  'nach:a@example.org:1':JSON.stringify({tracks:[1,2,3].map(i=>({id:'f'+i,seg:Array.from({length:30},(_,k)=>[1500+k*40,k,33,30,190,180])}))})};
fs.writeFileSync(KV,JSON.stringify(kv));
const pre=path.join(dir,'pre.js');fs.writeFileSync(pre,`const mock=require(${JSON.stringify(path.join(__dirname,'mock.js'))});
const wx=(la,lo,z,k)=>({sp:z<1200?9:z<3000?35:65,dir:((z<1200?300:z<3000?352:20)+(lo-8)*6+360)%360});
globalThis.__fetchText=async url=>{if(/overpass|ballonfrieden|ensemble-api|past_days=3/.test(url))throw new Error('im Test nicht verfügbar');
  const m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500}),j=m(url),now=Date.now();
  const sh=o=>{if(o.hourly){const b=Date.UTC(2026,10,30),dd=Math.floor((now-b)/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+dd).toISOString().slice(0,16));if(o.daily&&o.daily.time)o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+dd).toISOString().slice(0,10))}};
  (Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};`);
const env=Object.assign({},process.env,{KV_FILE:KV,MAIL_OUT:MO,ERR_DIGEST:'1'});
let out='';try{out=execFileSync('node',['-r',pre,path.join(R,'tools/watch.js')],{env,encoding:'utf8',timeout:240000})}catch(e){out=(e.stdout||'')+(e.stderr||'')}
console.log(out.trim().split('\n').map(l=>'    | '+l).join('\n'));
const K=JSON.parse(fs.readFileSync(KV,'utf8')),A=JSON.parse(K['trip:a@example.org:aa']),mails=fs.existsSync(MO)?fs.readFileSync(MO,'utf8').trim().split('\n').map(l=>JSON.parse(l)):[];
ok(/davon zu rechnen: 3/.test(out),'nur die überwachten, künftigen Fahrten werden gerechnet (Alpen, Weitfahrt, Eco)');
const D=JSON.parse(K['trip:d@example.org:dd']),E=JSON.parse(K['trip:e@example.org:ee']);
ok(D.runs===1&&D.vers.length===2&&E.runs===1&&E.vers.length===2,'Weitfahrt und Eco Flight neu gerechnet: '+(D.sum.ok?D.sum.dist+' km':'nicht fahrbar – '+D.sum.warns[0])+' / '+(E.sum.ok?E.sum.dist+' km':'nicht fahrbar – '+E.sum.warns[0]));
ok(A.runs===1&&A.last>0&&A.sum&&typeof A.sum.ok==='boolean','Fahrt neu gerechnet und Stand gespeichert: '+(A.sum.ok?'fahrbar, '+A.sum.dist+' km':'nicht fahrbar'));
{const ma=mails.filter(m=>m.to==='a@example.org');mails.length=0;mails.push(...ma)}
ok(A.hist.length===1&&mails.length===1&&mails[0].to==='a@example.org'&&/fahrten\.html/.test(mails[0].text),'wesentliche Änderung → Verlauf und E-Mail mit Link: '+(A.hist[0]?A.hist[0].ch.join(' | '):''));
ok(/FEHLERÜBERSICHT 24 h · App v2\.5\.0/.test(out)&&/FEHLER\| 1× bei 1 Nutzer\(n\) \| Fehler \| x is not a function/.test(out)&&/FEHLER\| 1× bei 1 Nutzer\(n\) \| Anzeigefehler \| Anzeigefehler \(renderTraj\): x is not a function$/m.test(out.replace(/    \| /g,'')),'Fehlerübersicht: Programmfehler gruppiert, ohne Adressen');
ok(!/example\.org|47\.0|Hasle/.test(out),'öffentliches Protokoll ohne Adressen und Orte');
ok(JSON.parse(K['trip:b@example.org:bb']).runs===0,'Fahrt ohne Überwachung bleibt unberührt');
try{out=execFileSync('node',['-r',pre,path.join(R,'tools/watch.js')],{env,encoding:'utf8',timeout:240000})}catch(e){out=(e.stdout||'')+(e.stderr||'')}
const m1=fs.readFileSync(MO,'utf8').trim().split('\n').length;try{out=execFileSync('node',['-r',pre,path.join(R,'tools/watch.js')],{env,encoding:'utf8',timeout:240000})}catch(e){out=(e.stdout||'')+(e.stderr||'')}
const m2=fs.readFileSync(MO,'utf8').trim().split('\n').length;ok(m2===m1&&/keine wesentliche Änderung/.test(out),'zweiter Lauf mit gleichem Wetter: keine weitere E-Mail');
out=execFileSync('node',[path.join(R,'tools/learn.js')],{env,encoding:'utf8'});const L=JSON.parse(JSON.parse(fs.readFileSync(KV,'utf8'))['cfg:learn']);
ok(L.flights===3&&L.n===90&&L.k===1.1&&L.dd===10&&L.use&&L.kEff>1&&L.kEff<1.1&&L.ddEff>0&&L.ddEff<10,'Lernen: 3 Fahrten, Wind ×'+L.k+' / '+L.dd+'° → vorsichtig angewandt ×'+L.kEff+' / '+L.ddEff+'°');
/* Ablehnung des E-Mail-Dienstes: Grund steht im Protokoll, aber weder Adressen noch Secrets */
(async()=>{const KJ=path.join(R,'tools/kv.js'),f0=global.fetch,l0=console.log;let lg='';const fresh=()=>{delete require.cache[require.resolve(KJ)];return require(KJ)};
const go=async(status,bodyTxt,e)=>{lg='';global.fetch=async()=>({ok:false,status,text:async()=>bodyTxt});const {mail}=fresh();global.fetch=f0;console.log=x=>{lg+=x+'\n'};const r=await mail('nutzer@example.org','s','t',e);console.log=l0;return r};
let r=await go(403,JSON.stringify({statusCode:403,name:'validation_error',message:'The example.org domain is not verified. Mail to nutzer@example.org refused'}),{RESEND_KEY:'re_abcdefgh1234',MAIL_FROM:'BM <x@example.org>'});
ok(r===false&&/HTTP 403 \(validation_error\) – The example\.org domain is not verified/.test(lg)&&!/nutzer@|re_abcdefgh|x@example/.test(lg)&&!/\[/.test(lg),'Mail abgelehnt: Fehlername und Meldung im Protokoll, ohne Adressen und Schlüssel');
r=await go(404,'<html>Not Found</html>',{RESEND_KEY:'geheim-falsch\n',MAIL_FROM:'kein absender'});
ok(r===false&&/HTTP 404 \[Antwort ist kein JSON; RESEND_KEY hat nicht die Form «re_…»; Secret mit Leerzeichen oder Zeilenumbruch am Rand; MAIL_FROM hat nicht die Form/.test(lg)&&!/geheim|kein absender/.test(lg),'Mail abgelehnt: Hinweise auf falsch eingetragene Secrets, ohne deren Inhalt');
/* Die Rechnung (tools/headless.js) ersetzt das globale fetch durch eine Attrappe, die jede Netzadresse mit 404 beantwortet – E-Mail und Speicher müssen trotzdem ins Netz */
{const hits=[];global.fetch=async(u,o)=>{hits.push((o&&o.method||'GET')+' '+String(u).replace(/^https:\/\/([^/]+).*$/,'$1'));return {ok:true,status:200,text:async()=>'{}',json:async()=>({})}};const K=fresh();
global.fetch=async()=>({ok:false,status:404,json:async()=>({}),text:async()=>''});
const sent=await K.mail('nutzer@example.org','s','t',{RESEND_KEY:'re_abcdefgh1234',MAIL_FROM:'BM <x@example.org>'}),kv=K.make({CF_API_TOKEN:'t',CF_ACCOUNT_ID:'a',CF_KV_ID:'k'});let put=true;try{await kv.put('trip:x',{a:1},3600)}catch(e){put=false}
ok(sent===true&&put&&hits.join('|')==='POST api.resend.com|PUT api.cloudflare.com','nach dem Start der Rechnung: E-Mail und Speichern gehen weiter ins echte Netz');
global.fetch=async()=>({ok:false,status:404,text:async()=>''});const kv2=fresh().make({CF_API_TOKEN:'t',CF_ACCOUNT_ID:'a',CF_KV_ID:'k'});let thrown=false;try{await kv2.put('trip:x',{a:1},3600)}catch(e){thrown=true}global.fetch=f0;
ok(thrown&&await (async()=>{global.fetch=async()=>({ok:false,status:404,text:async()=>''});const g=await fresh().make({CF_API_TOKEN:'t',CF_ACCOUNT_ID:'a',CF_KV_ID:'k'}).get('x');global.fetch=f0;return g===null})(),'Speicher: fehlgeschlagenes Schreiben (404) ist ein Fehler, fehlender Eintrag beim Lesen nicht')}
console.log(bad?bad+' FEHLER':'alle '+n+' Überwachungs-Tests bestanden');process.exit(bad?1:0);})();
