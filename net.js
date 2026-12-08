/* Ladeanzeige: zeigt oben im Kopf, was gerade geladen wird (Modelle, Windfelder, Nebel, Stationen, Lufträume …).
   Zählt jeden echten Netzabruf: fetch() der Seite und Connector-Aufrufe im Claude-Artefakt. Gespeicherte Daten erscheinen nicht. */
(function(){
'use strict';
const MN={icon_d2:'ICON-D2',icon_eu:'ICON-EU',icon_global:'ICON',icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',ecmwf_aifs025:'ECMWF-AIFS',
  gfs_seamless:'GFS',meteoswiss_icon_ch1:'ICON-CH1',meteoswiss_icon_ch2:'ICON-CH2',meteofrance_seamless:'Météo-France',ukmo_seamless:'UKMO'};
const FILES={'airspace.json':'Lufträume Alpen','airspace_eu.json':'Lufträume Europa','dabs.json':'DABS heute','dabs_next.json':'DABS morgen',
  'grenzen.json':'Landesgrenzen','land.json':'Küstenlinien','gbr2026.json':'Gordon-Bennett-Spuren','nofly.json':'Sperrgebiet Gordon Bennett','i18n.json':'Sprache','dem.json':'Geländemodell Schweiz',
  'dem_eu.json':'Geländemodell Europa','basemap.json':'Kartengrundlage','basemap_eu.json':'Kartengrundlage Europa','osm_ch.json':'Karte Schweiz'};
const norm=s=>String(s||'').replace('://customer-api.','://api.').replace(/([?&])apikey=[^&]*&?/,'$1').replace(/[?&]$/,'');
const HINT=new Map();
function hint(url,label){if(!label)return;HINT.set(norm(url),label);if(HINT.size>600)HINT.delete(HINT.keys().next().value)}
function unwrap(u){try{const x=new URL(u,'https://x.invalid/');if(x.pathname==='/api/get'&&x.searchParams.get('url'))return x.searchParams.get('url')}catch(e){}return String(u)}
function models(p){const m=p.get('models');if(!m)return'';const a=m.split(',').filter(Boolean).map(x=>MN[x]||x.toUpperCase());return a.length>2?a.length+' Modelle':a.join('/')}
/* → {k: Name ohne Punktzahl (zum Gruppieren), n: Anzahl Punkte} */
function classify(url){
  url=unwrap(url);let u;try{u=new URL(url,'https://x.invalid/')}catch(e){return{k:'Daten',n:0}}
  const h=u.hostname,p=u.searchParams,path=u.pathname,file=path.split('/').pop();
  const n=(p.get('latitude')||p.get('lat')||'').split(',').filter(Boolean).length,hv=p.get('hourly')||'',dv=p.get('daily')||'',mod=models(p),M=s=>s+(mod?' '+mod:'');
  let k;
  if(/open-meteo\.com$/.test(h)){
    if(/^historical/.test(h))k=M('Damalige Prognose');
    else if(/^ensemble/.test(h))k=M('Ensemble')+' – Wind-Streuung';
    else if(/elevation/.test(path)||dv==='temperature_2m_max')k='Geländehöhen';
    else if(/pressure_msl/.test(hv)&&!/wind/.test(hv))k=M('Föhn-Index');
    else if(/_1000hPa/.test(hv)&&/visibility/.test(hv))k='Nebel & Bodenwetter Landeplätze';
    else if(/sunrise/.test(dv))k='Bodenwetter Startplätze';
    else if(/cape/.test(hv)&&/temperature_\d+hPa/.test(hv))k='Wetter entlang der Fahrt';
    else if(p.get('past_days'))k='Modellvergleich Messstationen'+(mod?' ('+mod+')':'');
    else if(/hPa/.test(hv)&&/wind_/.test(hv))k=n>1?M('Windfeld'):M('Höhenprofil Wind & Wolken');
    else k=M('Wetter');
  }
  else if(/meteoblue/.test(h))k='meteoblue Höhenwind';
  else if(/ballonfrieden/.test(h))k=p.get('a')==='series'?'Messreihe Station '+(p.get('s')||''):'Messstationen aktuell';
  else if(/openaip/.test(h))k='Lufträume openAIP '+file.slice(0,2).toUpperCase();
  else if(/aviationweather/.test(h))k='METAR/TAF Flugplätze';
  else if(/overpass/.test(h))k=/osm\.ch$/.test(h)?'Kartendetails OpenStreetMap':'Landeraum OpenStreetMap';
  else if(/openstreetmap\.org$/.test(h))k='Kartendetails OpenStreetMap';
  else if(FILES[file])k=FILES[file];
  else if(path==='/api/ping')k='Anmeldung';
  else if(path==='/api/frei')k='Freischaltungen';
  else if(path==='/api/use')return null;
  else if(path==='/api/me'||/^\/api\/auth\//.test(path))return null;
  else if(/\.(png|jpe?g|svg|js|css|html)$/.test(file))return null;
  else k=h&&h!=='x.invalid'?h:(file||'Daten');
  const hl=HINT.get(norm(url));
  return{k:hl?hl+' – '+k:k,n};
}
const RUN=new Map(),LOG=[];let seq=0,burst=0,done=0,bad=0,tm=0,hideT=0;
function el(){return typeof document!=='undefined'&&document.querySelector?document.querySelector('#net'):null}
/* Ladeanzeige als kleine Ballonfahrt: Start links, Steigen, Fahrt über die Hügel, Landung beim Zielkreuz rechts.
   Der Ballon steht dort, wo der Ladevorgang ist; die gefahrene Strecke ist durchgezogen, der Rest gestrichelt. Einzelheiten nur im Tooltip. */
const BALL='<svg class="rwb" viewBox="0 0 18 25" aria-hidden="true"><defs><linearGradient id="rwg" x1="0" x2="1"><stop offset="0" stop-color="#0a6fb0"/><stop offset=".45" stop-color="#33b4f2"/><stop offset="1" stop-color="#075a90"/></linearGradient></defs>'+
  '<path d="M9 1c4.300 0 7.500 3.200 7.500 7.100 0 3.600-2.800 6.100-4.800 8.500H6.300C4.300 14.200 1.500 11.700 1.500 8.100 1.500 4.200 4.700 1 9 1z" fill="url(#rwg)"/><path d="M9 1c1.600 0 2.800 3.200 2.800 7.100 0 3.600-1 6.100-1.800 8.500H8C7.200 14.200 6.200 11.700 6.200 8.100 6.200 4.200 7.400 1 9 1z" fill="#fff" opacity=".9"/><path d="M9 1c.5 0 .9 3.200.9 7.100 0 3.600-.3 6.100-.5 8.500h-.8c-.2-2.400-.5-4.900-.5-8.500C8.100 4.200 8.500 1 9 1z" fill="#e23b2e"/>'+
  '<path d="M6.600 16.800l.8 2.600M11.400 16.800l-.8 2.600" stroke="#3b2a18" stroke-width=".55"/><rect x="7.100" y="19.200" width="3.800" height="3" rx=".6" fill="#8a5a2b" stroke="#5c3a17" stroke-width=".45"/></svg>';
/* Bahn der Fahrt im Kasten 0–100 × 0–40 (kubische Kurve): Start am Boden, Scheitel oben, Landung am Boden */
const BF=[[4,36],[26,13],[66,13],[94,36]],bfP=t=>{const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return[a*BF[0][0]+b*BF[1][0]+c*BF[2][0]+d*BF[3][0],a*BF[0][1]+b*BF[1][1]+c*BF[2][1]+d*BF[3][1]]};
const bfL=(a,b)=>{let s='';for(let i=0;i<=24;i++){const q=bfP(a+(b-a)*i/24);s+=(i?' L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)}return s};
const SCENE='<i class="bfc a"></i><i class="bfc b"></i><svg class="bfs" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">'+
  '<path d="M0 30 C10 24 18 27 27 25 S44 20 55 26 S74 22 84 25 S96 27 100 24 V40 H0z" fill="#7fa7a0" opacity=".7"/><path d="M0 34 C12 29 22 33 34 31 S56 28 68 33 S88 30 100 32 V40 H0z" fill="#4f8a4a"/><path d="M0 37 C20 34 40 38 60 36 S90 35 100 37 V40 H0z" fill="#3c7438"/>'+
  '<path class="bft" d="'+bfL(0,1)+'" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.300" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><path class="bfd" d="" fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>'+
  '<svg class="bfx" viewBox="0 0 15 8" aria-hidden="true"><path d="M1 1l13 6M14 1L1 7" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>';
function bar(e,pc,cls,tip){e.hidden=false;e.className=cls+' bflight';if(!e.setAttribute||!e.querySelector){e.textContent=tip;return}e.setAttribute('role','progressbar');e.setAttribute('aria-label','Daten werden geladen');e.setAttribute('aria-valuenow',Math.round(pc));
  let d=e.querySelector('.bfd');if(!d){e.innerHTML=SCENE+BALL;d=e.querySelector('.bfd')}const t=Math.max(0,Math.min(1,pc/100)),q=bfP(t),b=e.querySelector('.rwb');d.setAttribute('d',bfL(0,t));d.setAttribute('stroke',/bad/.test(cls)?'#ffb38a':'#fff');
  if(b){b.style.left=q[0]+'%';b.style.top=(q[1]/40*100)+'%'}e.title=tip}
/* dieselbe Ballonfahrt als Fortschritt einer Rechnung in den Reitern: kein Text, die Meldung steht nur im Tooltip.
   Fortschritt aus «x von y» in der Meldung, sonst langsam nach der verstrichenen Zeit. */
const FL={},fesc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function flight(msg,key){key=key||'x';if(!msg){delete FL[key];return''}const st=FL[key]||(FL[key]={t:Date.now(),pc:4}),m=/(\d+)\s+von\s+(\d+)/.exec(msg);
  let pc=90*(1-Math.exp(-(Date.now()-st.t)/30000));if(m&&+m[2]>0)pc=Math.max(pc,10+80*Math.min(1,+m[1]/+m[2]));st.pc=pc=Math.max(st.pc,Math.min(96,pc));const t=pc/100,q=bfP(t);
  return'<div class="bflight inl busy" role="progressbar" aria-valuenow="'+Math.round(pc)+'" aria-label="'+fesc(msg)+'" title="'+fesc(msg)+'">'+SCENE.replace('class="bfd" d=""','class="bfd" d="'+bfL(0,t)+'"')+BALL.replace('class="rwb"','class="rwb" style="left:'+q[0].toFixed(1)+'%;top:'+(q[1]/40*100).toFixed(1)+'%"')+'</div>'}
function paint(){tm=0;const e=el();if(!e)return;
  if(!RUN.size){if(!burst){e.hidden=true;return}
    bar(e,100,bad?'idle bad':'idle','✓ '+done+' Abruf'+(done===1?'':'e')+' geladen'+(bad?' · '+bad+' fehlgeschlagen':''));
    clearTimeout(hideT);hideT=setTimeout(()=>{if(!RUN.size){burst=done=bad=0;const x=el();if(x){x.hidden=true;x.innerHTML=''}}},bad?4000:1500);return}
  clearTimeout(hideT);
  bar(e,Math.max(4,Math.min(97,done/Math.max(1,burst)*100)),'busy'+(bad?' bad':''),'Lädt '+(done+1)+' von '+burst+'\n'+LOG.slice(-15).join('\n'));
}
function sched(){if(!tm)tm=setTimeout(paint,120)}
function start(url){const c=classify(url);if(!c)return 0;const id=++seq;RUN.set(id,Object.assign(c,{t:Date.now()}));burst++;sched();return id}
function end(id,ok){if(!id)return;const r=RUN.get(id);if(!r)return;RUN.delete(id);done++;if(!ok)bad++;
  const d=new Date();LOG.push(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+' '+(ok?'':'✗ ')+r.k+(r.n>1?' ('+r.n+' P.)':'')+' – '+((Date.now()-r.t)/1000).toFixed(1)+' s');
  if(LOG.length>60)LOG.shift();sched()}
async function track(url,fn){const id=start(url);try{const r=await fn();end(id,!(r&&r.ok===false));return r}catch(e){end(id,false);throw e}}
/* fetch() der Seite: Zwischenserver (/api/get?url=…), direkte Abrufe, eigene Daten-Dateien, Firecrawl-API */
const F0=typeof window!=='undefined'&&window.fetch;
if(F0&&!F0._net){const wrapped=function(input,init){let url=typeof input==='string'?input:(input&&input.url)||'';
    if(/api\.firecrawl\.dev/.test(url)&&init&&typeof init.body==='string'){try{url=JSON.parse(init.body).url||url}catch(e){}}
    return track(url,()=>F0.call(this===undefined||this===wrapped?window:this,input,init))};
  wrapped._net=1;window.fetch=wrapped}
/* Connector im Claude-Artefakt */
function mcp(m){if(!m||m._net||typeof m.callTool!=='function')return m;const ct=m.callTool.bind(m);
  m.callTool=(srv,tool,a)=>{const url=a&&(a.url||(a.urls&&a.urls[0]));return url?track(url,()=>ct(srv,tool,a)):ct(srv,tool,a)};m._net=1;return m}
window.BWNET={flight,hint,classify,mcp,running:()=>RUN.size,log:()=>LOG.slice()};
})();
