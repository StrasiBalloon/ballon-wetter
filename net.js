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
/* Ladeanzeige als Landebahn: ein Balken, der sich füllt, mit einem kleinen Ballon an der Spitze – was im Einzelnen lädt, steht nur noch im Tooltip */
const BALL='<svg class="rwb" viewBox="0 0 20 30" aria-hidden="true"><defs><linearGradient id="rwg" x1="0" x2="1"><stop offset="0" stop-color="#0a6fb0"/><stop offset=".45" stop-color="#33b4f2"/><stop offset="1" stop-color="#075a90"/></linearGradient></defs>'+
  '<ellipse cx="10" cy="26.500" rx="5.500" ry="1.300" fill="#000" opacity=".35"/><path d="M10 1.500c4.600 0 8 3.400 8 7.600 0 3.900-3 6.500-5.100 9.100H7.100C5 15.600 2 13 2 9.100 2 4.900 5.400 1.500 10 1.500z" fill="url(#rwg)"/><path d="M10 1.500c1.700 0 3 3.400 3 7.600 0 3.900-1.100 6.500-1.900 9.100H8.900C8.100 15.600 7 13 7 9.100c0-4.200 1.300-7.600 3-7.600z" fill="#fff" opacity=".85"/><path d="M10 1.500c.6 0 1 3.400 1 7.600 0 3.900-.4 6.500-.6 9.100h-.8C9.400 15.600 9 13 9 9.100c0-4.200.4-7.600 1-7.600z" fill="#e23b2e"/>'+
  '<path d="M7.400 18.400l.9 2.600M12.600 18.400l-.9 2.600" stroke="#3b2a18" stroke-width=".6"/><rect x="7.900" y="20.800" width="4.200" height="3.200" rx=".6" fill="#8a5a2b" stroke="#5c3a17" stroke-width=".5"/></svg>';
const RWY='<div class="rwy"><i class="rwt a"></i><i class="rwt c"></i><i class="rwt d"></i><i class="rwt b"></i><span class="rwn a">27</span><span class="rwn b">09</span><i class="rwc"></i></div><i class="rwl t"></i><i class="rwl b"></i><div class="rwd"></div>';
function bar(e,pc,cls,tip){e.hidden=false;e.className=cls;if(!e.setAttribute||!e.querySelector){e.textContent=tip;return}e.setAttribute('role','progressbar');e.setAttribute('aria-label','Daten werden geladen');e.setAttribute('aria-valuenow',Math.round(pc));
  let d=e.querySelector('.rwd');if(!d){e.innerHTML=RWY+BALL;d=e.querySelector('.rwd')}const b=e.querySelector('.rwb');d.style.left=pc+'%';if(b)b.style.left='max(12px,min(calc(100% - 12px),'+pc+'%))';e.title=tip}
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
window.BWNET={hint,classify,mcp,running:()=>RUN.size,log:()=>LOG.slice()};
})();
