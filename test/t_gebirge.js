/* E5: Gebirgsüberquerung mit Gebirgswahl. Standard «Alpen» unverändert (gleiches Ergebnis ohne Wahl und mit «alpen», kein Gebirgs-Datensatz geladen,
   buildPlain bitgleich zum Stand vor E5); ein anderes Gebirge lädt nur seinen Datensatz, zeigt «keine Fachregeln» und landet auf der anderen Seite des Kamms.
   Nachgestellte Wind- und Geländedaten (synthetische Tatra). Aufruf: node test/t_gebirge.js */
const path=require('path'),fs=require('fs'),vm=require('vm'),{execFileSync}=require('child_process'),R=path.join(__dirname,'..'),{boot}=require(path.join(R,'tools','headless.js')),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
/* 1 buildPlain (Alpen) bitgleich zum Stand vor E5 */
{let old=null;try{old=execFileSync('git',['show','2f543cb:core.js'],{cwd:R,encoding:'utf8',maxBuffer:64e6})}catch(e){}
 if(old){const mk=src=>{const c={console,Math,Date,JSON,Float32Array,Int16Array,Uint8Array,Map,Set,Array,Object,Number,String,isFinite,isNaN,parseInt,parseFloat,Infinity,NaN};c.window=c;c.globalThis=c;vm.createContext(c);vm.runInContext(src,c);c.B.DEM.grids=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;return c.B};
  const o={lat0:44.35,lon0:6.6,lat1:47.8,lon1:13.8,maxElev:400,lakes:[]},a=mk(old).buildPlain(o),b=mk(fs.readFileSync(R+'/core.js','utf8')).buildPlain(o);
  ok(a.n===b.n&&a.n>0&&[45.4,45.9,46.5].every(la=>[7.5,8.6,10,12].every(lo=>a.d(la,lo)===b.d(la,lo))),'Alpen: Zielgebiet (buildPlain) bitgleich zum Stand vor E5 ('+b.n+' flache Zellen)')}
 else console.log('übersprungen: Stand vor E5 nicht im git')}
const wx=(la,lo,z)=>({sp:z<1500?10:z<3000?30:45,dir:350});
let m=null;globalThis.__fetchText=async url=>{if(!/open-meteo\.com/.test(url))throw new Error('im Test nicht verfügbar');
  if(!m)m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500});const j=m(url),now=Date.now();
  const sh=o=>{if(o&&o.hourly){const d=Math.floor((now-Date.UTC(2026,10,30))/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.time.map(s=>s+'T07:52');o.daily.sunset=o.daily.time.map(s=>s+'T16:43')}}};
  (Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};
(async()=>{const H=await boot({wait:2500}),{W,A}=H,P=W.SET.A,St=A.A;
  const realF=globalThis.fetch,got=[];
  /* synthetische Tatra: flach 300 m, Kamm 2300 m zwischen 49,15 und 49,25° N */
  const D={lat0:48.8,lon0:19.0,dlat:0.01,dlon:0.015,ny:91,nx:127},z=new Int16Array(D.ny*D.nx);for(let y=0;y<D.ny;y++)for(let x=0;x<D.nx;x++){const la=D.lat0+y*D.dlat;z[y*D.nx+x]=la>=49.15&&la<=49.25?2300:300}
  const TAT={id:'tatra',n:{de:'Tatra'},bb:[48.8,49.7,19.0,20.9],laender:['SK','PL','XX'],quelle:'Test',dem:Object.assign({},D,{b64:Buffer.from(z.buffer).toString('base64')}),crest:[[19.3,49.2],[20.7,49.2]],peaks:[],passes:[],regeln:null};
  globalThis.fetch=async f=>{const s=String(f&&f.url||f);if(/^gebirge\//.test(s)){got.push(s);return s==='gebirge/tatra.json'?{ok:true,status:200,json:async()=>TAT}:{ok:false,status:404,json:async()=>({})}}return realF(f)};
  const go=async()=>{St.busy=false;await A.run()};
  Object.assign(P,{sites:['hasle'],days:2,step:120,maxH:6,clr:300,wk:15,north:true,ceil:6000}); /* zwei Tage: tageszeitunabhängig (am Nachmittag hat heute keinen Start mehr) */
  /* 2 Alpen ohne Wahl und mit «alpen»: gleiches Ergebnis, kein Datensatz */
  const fp=()=>JSON.stringify((St.res||[]).map(r=>[r.ok,r.why||'',r.t0,r.path?r.path.length:0,r.end?[+r.end.lat.toFixed(4),+r.end.lon.toFixed(4)]:null]));
  delete P.geb;await go();const a=fp(),e1=St.err;P.geb='alpen';await go();const b=fp();
  ok(a===b&&a.length>10&&!e1,'Alpen: ohne Wahl und mit «alpen» dasselbe Ergebnis ('+(St.res||[]).length+' Starts)');ok(got.length===0,'Alpen: kein Gebirgs-Datensatz geladen');
  ok(/Welche Berge willst du überqueren\?/.test(document.querySelector('#a-head').innerHTML)&&/data-geb="alpen" aria-checked="true"/.test(document.querySelector('#a-head').innerHTML)&&/data-geb="pyrenaeen" aria-checked="false"/.test(document.querySelector('#a-head').innerHTML),'Gebirgswahl im Reiter, Standard Alpen');
  /* 3 Tatra: nur dieser Datensatz, Hinweis, ohne eigenen Startplatz klare Meldung */
  P.geb='tatra';delete P.cust;await go();ok(got.join()==='gebirge/tatra.json','Tatra: nur gebirge/tatra.json geladen ('+got.join()+')');
  ok(/keine Startgebiete hinterlegt/.test(St.err||''),'Tatra ohne eigenen Startplatz: «'+St.err+'»');
  const hd=document.querySelector('#a-head').innerHTML;ok(/noch keine Fachregeln hinterlegt – nur Gelände, Wind und Luftraum/.test(hd),'Hinweis «keine Fachregeln» sichtbar');
  /* 4 Start nördlich des Kamms (Nowy Targ, flach), Nordwind: Landung südlich des Kamms, Weg über dem Kamm mit Überhöhung */
  P.cust={n:'Teststart Nord',lat:49.48,lon:20.03};await go();const R2=St.res||[],okR=R2.filter(r=>r.ok);
  ok(!St.err&&R2.length>0,'Tatra gerechnet ('+R2.length+' Starts'+(St.err?', Fehler '+St.err:'')+')');
  ok(okR.length>0&&okR.every(r=>r.end.lat<49.15),'Landung südlich des Kamms ('+okR.length+' Fahrten, z. B. '+(okR[0]?okR[0].end.lat.toFixed(2)+' N':'–')+')');
  ok(okR.every(r=>r.path.filter(p=>!p.desc&&p.lat>=49.15&&p.lat<=49.25).every(p=>p.alt>=2300+300-1)),'über dem Kamm mindestens Kamm + Mindest-Überhöhung');
  ok(R2.every(r=>!/Italien/.test(r.why||'')&&!/Lugano|Föhn/.test((r.notes||[]).join(' '))),'keine Alpen-Texte oder Föhnregeln');
  ok(/Keine Luftraumdaten für [^<]*XX/.test(document.querySelector('#a-head').innerHTML),'Land ohne Luftraumdaten genannt');
  P.geb='alpen';globalThis.fetch=realF;
  console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Gebirgs-Tests bestanden');process.exit(bad?1:0)})().catch(e=>{console.log('FAIL Abbruch',e&&e.stack||e);process.exit(1)});
