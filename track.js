/* Balloon Manager – «Fahrt verfolgen» (Live-Tracking), Seite track.html.
   Übersicht: geplante Fahrten mit Countdown, laufende und beendete Fahrten, «Neue Fahrt».
   Live-Ansicht (#ride=<id>): Status GPS-Fix, Kacheln GPS / LiDAR + Vario / Borddaten / Fahrt, Karte (Plan gestrichelt, Spur nach Höhe eingefärbt,
   letzter Punkt, Ballastabwürfe, Landung), Profile (Höhe, Restballast) als SVG, GPX- und KML-Export, METAR/TAF und Sonnenstand. Aktualisiert alle 15 s.
   Zugang haben nur die Konten in TRACK_USERS (Server prüft). Die reinen Funktionen stehen in window.BWTK (Test: test/t_page.js). */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const R=Math.PI/180;
const distKm=(a,b)=>{const x=(b.lo-a.lo)*Math.cos((a.la+b.la)/2*R)*111.32,y=(b.la-a.la)*111.32;return Math.hypot(x,y)};
const nf=(v,n)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('de-CH',{minimumFractionDigits:n||0,maximumFractionDigits:n||0});
const p2=n=>String(n).padStart(2,'0');
const clk=t=>{const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
const fDT=t=>new Date(t).toLocaleString('de-CH',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
/* Punkte zusammenführen (nach Laufnummer, ohne Doppel) */
function merge(a,b){const m=new Map();for(const p of a||[])m.set(p.s,p);for(const p of b||[])m.set(p.s,p);return[...m.values()].sort((x,y)=>x.s-y.s)}
/* Taupunkt (Magnus) und Spread */
function dew(T,h){if(T==null||h==null||!(h>0))return null;const a=17.62,b=243.12,g=Math.log(h/100)+a*T/(b+T);return b*g/(a-g)}
/* Steigen/Sinken m/s: Regression der Höhe über die letzten win ms (oder gemeldeter Wert des Geräts) */
function vario(pts,win){win=win||15000;const z=(pts||[]).filter(p=>p.a!=null);if(!z.length)return null;const e=z[z.length-1];if(e.vs!=null)return e.vs;
  const u=z.filter(p=>p.t>=e.t-win);if(u.length<2||e.t-u[0].t<3000)return null;const n=u.length,mt=u.reduce((s,p)=>s+p.t,0)/n,mz=u.reduce((s,p)=>s+p.a,0)/n;let sxy=0,sxx=0;
  for(const p of u){sxy+=(p.t-mt)*(p.a-mz);sxx+=(p.t-mt)**2}return sxx>0?sxy/sxx*1000:null}
const varioWord=v=>v==null?'–':v>0.3?'Steigen':v<-0.3?'Sinken':'Konstant';
/* Fahrt über Grund km/h und Kurs: gemeldet oder aus den letzten 20 s */
function motion(pts){const e=pts&&pts[pts.length-1];if(!e)return null;let a=null;for(const p of pts)if(p.t>=e.t-20000){a=p;break}
  let kmh=e.v!=null?e.v:null,hd=e.c!=null?e.c:null;if(a&&a!==e&&e.t-a.t>=3000){const d=distKm(a,e),h=(e.t-a.t)/36e5;if(kmh==null)kmh=d/h;if(hd==null&&d>0.005){const y=(e.la-a.la),x=(e.lo-a.lo)*Math.cos(e.la*R);hd=(Math.atan2(x,y)/R+360)%360}}
  return{kmh,hd}}
function ago(ms){const s=Math.max(0,Math.round(ms/1000));if(s<90)return s+' s';const m=Math.round(s/60);if(m<90)return m+' min';const h=Math.floor(m/60);return h<48?h+' h '+p2(m%60)+' min':Math.round(h/24)+' Tagen'}
/* Status GPS: Fix (jünger als 30 s) · letzter Fix vor … · noch kein Fix */
function fixState(last,now){if(!last)return{lv:2,txt:'noch kein Fix'};const age=now-last.t;return age<=30000?{lv:0,txt:'GPS-Fix · vor '+ago(age)}:{lv:age>180000?2:1,txt:'letzter Fix vor '+ago(age)}}
/* Countdown bis zum geplanten Start */
function countdown(t0,now){const d=Math.round((t0-now)/1000);if(d<=0)return'Start fällig';const D=Math.floor(d/86400),h=Math.floor(d%86400/3600),m=Math.floor(d%3600/60),s=d%60;
  return'in '+(D?D+(D===1?' Tag ':' Tagen ')+h+' h':h?h+' h '+p2(m)+' min':m+' min '+p2(s)+' s')}
const STW={plan:'geplant',live:'läuft',landed:'gelandet',ended:'beendet'};
/* Gruppe der Übersicht */
function group(r,now){if(r.status==='plan')return'plan';if(r.status==='live')return'live';if(r.status==='landed'&&now-(r.inAt||r.landed&&r.landed.t||0)<6*36e5)return'live';return'done'}
function stats(pts){let d=0,mx=null,mn=null;for(let i=0;i<pts.length;i++){if(i)d+=distKm(pts[i-1],pts[i]);const z=pts[i].a;if(z!=null){mx=mx==null?z:Math.max(mx,z);mn=mn==null?z:Math.min(mn,z)}}
  return{dist:d,maxA:mx,minA:mn,t0:pts.length?pts[0].t:null,t1:pts.length?pts[pts.length-1].t:null}}
const altCol=z=>z==null?'#8a94a3':'hsl('+Math.round(230-Math.max(0,Math.min(1,z/4500))*230)+',80%,42%)';
const xe=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const iso=t=>new Date(t).toISOString().replace(/\.\d{3}Z$/,'Z');
/* GPX: Spur als trk (mit Zeit, Höhe), geplante Bahn als rte, Abwürfe und Landung als wpt */
function gpx(ride,pts){let s='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Balloon Manager" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>'+xe(ride.title)+'</name>'+(pts.length?'<time>'+iso(pts[0].t)+'</time>':'')+'</metadata>\n';
  for(const d of ride.drops||[])s+='<wpt lat="'+d.la+'" lon="'+d.lo+'">'+(d.a!=null?'<ele>'+d.a+'</ele>':'')+'<time>'+iso(d.t)+'</time><name>Ballastabwurf'+(d.kg?' '+d.kg+' kg':'')+'</name></wpt>\n';
  if(ride.landed)s+='<wpt lat="'+ride.landed.la+'" lon="'+ride.landed.lo+'">'+(ride.landed.a!=null?'<ele>'+ride.landed.a+'</ele>':'')+'<time>'+iso(ride.landed.t)+'</time><name>Landung</name></wpt>\n';
  if(ride.plan&&ride.plan.length>1)s+='<rte><name>Plan</name>'+ride.plan.map(p=>'<rtept lat="'+p.lat+'" lon="'+p.lon+'">'+(p.alt!=null?'<ele>'+p.alt+'</ele>':'')+(p.t?'<time>'+iso(p.t)+'</time>':'')+'</rtept>').join('')+'</rte>\n';
  s+='<trk><name>'+xe(ride.title)+'</name><trkseg>\n'+pts.map(p=>'<trkpt lat="'+p.la+'" lon="'+p.lo+'">'+(p.a!=null?'<ele>'+p.a+'</ele>':'')+'<time>'+iso(p.t)+'</time>'+(p.n!=null?'<sat>'+p.n+'</sat>':'')+'</trkpt>').join('\n')+'\n</trkseg></trk>\n</gpx>\n';return s}
/* KML: Spur in absoluter Höhe (für Google Earth als 3D-Linie), Plan gestrichelt in Grau, Start/Landung/Abwürfe als Punkte */
function kml(ride,pts){const ll=(lo,la,a)=>lo+','+la+','+(a!=null?a:0),pm=(n,lo,la,a,st)=>'<Placemark><name>'+xe(n)+'</name>'+(st?'<styleUrl>#'+st+'</styleUrl>':'')+'<Point><altitudeMode>absolute</altitudeMode><coordinates>'+ll(lo,la,a)+'</coordinates></Point></Placemark>\n';
  let s='<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+xe(ride.title)+'</name>\n<Style id="trk"><LineStyle><color>ffd28b00</color><width>3</width></LineStyle></Style><Style id="plan"><LineStyle><color>ff826b5b</color><width>2</width></LineStyle></Style><Style id="drop"><IconStyle><color>ff2257e0</color></IconStyle></Style>\n';
  if(ride.plan&&ride.plan.length>1)s+='<Placemark><name>Plan</name><styleUrl>#plan</styleUrl><LineString><tessellate>1</tessellate><altitudeMode>'+(ride.plan.some(p=>p.alt!=null)?'absolute':'clampToGround')+'</altitudeMode><coordinates>'+ride.plan.map(p=>ll(p.lon,p.lat,p.alt)).join(' ')+'</coordinates></LineString></Placemark>\n';
  if(pts.length>1)s+='<Placemark><name>Spur</name><styleUrl>#trk</styleUrl><LineString><altitudeMode>absolute</altitudeMode><coordinates>'+pts.map(p=>ll(p.lo,p.la,p.a)).join(' ')+'</coordinates></LineString></Placemark>\n';
  if(pts.length)s+=pm('Start '+clk(pts[0].t),pts[0].lo,pts[0].la,pts[0].a);
  for(const d of ride.drops||[])s+=pm('Ballastabwurf'+(d.kg?' '+d.kg+' kg':''),d.lo,d.la,d.a,'drop');
  if(ride.landed)s+=pm('Landung '+clk(ride.landed.t),ride.landed.lo,ride.landed.la,ride.landed.a);
  return s+'</Document></kml>\n'}
/* Profil als SVG: key 'a' (GPS-Höhe) oder 'rb' (Restballast) über der Zeit; Plan (gestrichelt) nur bei der Höhe */
function profSvg(pts,o){o=Object.assign({key:'a',w:900,h:200,unit:'m',plan:null,drops:null,label:''},o);const k=o.key,P=pts.filter(p=>p[k]!=null);
  const pl=k==='a'&&o.plan?o.plan.filter(p=>p.t&&p.alt!=null):[];if(P.length<2&&pl.length<2)return'';
  const ts=P.map(p=>p.t).concat(pl.map(p=>p.t)),vs=P.map(p=>p[k]).concat(pl.map(p=>p.alt));let t0=Math.min(...ts),t1=Math.max(...ts),v0=Math.min(...vs),v1=Math.max(...vs);
  if(t1-t0<60000)t1=t0+60000;if(v1-v0<10){v0-=5;v1+=5}const pad=(v1-v0)*0.08;v0=k==='rb'?Math.max(0,v0-pad):v0-pad;v1+=pad;
  const L=52,Rr=10,T=12,Bt=26,W=o.w,H=o.h,X=t=>L+(t-t0)/(t1-t0)*(W-L-Rr),Y=v=>T+(1-(v-v0)/(v1-v0))*(H-T-Bt);
  let s='<svg viewBox="0 0 '+W+' '+H+'" class="tk-prof" role="img" aria-label="'+xe(o.label||'Profil')+'">';
  const st=Math.pow(10,Math.floor(Math.log10((v1-v0)/3))),sv=[1,2,5,10].map(m=>m*st).find(x=>(v1-v0)/x<=6)||st*10;
  for(let v=Math.ceil(v0/sv)*sv;v<=v1;v+=sv)s+='<line x1="'+L+'" x2="'+(W-Rr)+'" y1="'+Y(v).toFixed(1)+'" y2="'+Y(v).toFixed(1)+'" class="g"/><text x="'+(L-5)+'" y="'+(Y(v)+4).toFixed(1)+'" text-anchor="end">'+nf(v)+'</text>';
  const tm=t1-t0,step=[300000,600000,900000,1800000,3600000,7200000,10800000].find(x=>tm/x<=8)||21600000;
  for(let t=Math.ceil(t0/step)*step;t<=t1;t+=step)s+='<line y1="'+T+'" y2="'+(H-Bt)+'" x1="'+X(t).toFixed(1)+'" x2="'+X(t).toFixed(1)+'" class="g"/><text x="'+X(t).toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle">'+clk(t)+'</text>';
  if(pl.length>1)s+='<polyline class="pl" points="'+pl.map(p=>X(p.t).toFixed(1)+','+Y(p.alt).toFixed(1)).join(' ')+'"/>';
  if(P.length>1)s+='<polyline class="ln" points="'+P.map(p=>X(p.t).toFixed(1)+','+Y(p[k]).toFixed(1)).join(' ')+'"/>';
  for(const d of o.drops||[])if(d.t>=t0&&d.t<=t1)s+='<line class="dr" x1="'+X(d.t).toFixed(1)+'" x2="'+X(d.t).toFixed(1)+'" y1="'+T+'" y2="'+(H-Bt)+'"><title>Ballastabwurf '+clk(d.t)+(d.kg?' · '+d.kg+' kg':'')+'</title></line>';
  if(P.length){const e=P[P.length-1];s+='<circle cx="'+X(e.t).toFixed(1)+'" cy="'+Y(e[k]).toFixed(1)+'" r="4" class="pt"/>'}
  return s+'<text x="'+L+'" y="10" class="u">'+xe(o.unit)+'</text></svg>'}
root.BWTK={merge,dew,vario,varioWord,motion,ago,fixState,countdown,group,stats,gpx,kml,profSvg,altCol,distKm,STW};

/* ---------- Seite track.html ---------- */
if(typeof document==='undefined'||typeof document.getElementById!=='function'||!document.getElementById('tk-app'))return;
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const app=$('#tk-app'),msgEl=$('#msg');
const msg=(t,c)=>{msgEl.className='msg '+(c||'err');msgEl.textContent=t||''};
const S={rides:[],ride:null,pts:[],since:0,map:null,fitted:false,poll:null,tick:null,trips:null,tok:'',met:null,metAt:0,busy:false};
const api=async(u,b)=>{const r=await fetch(u,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'});
  if(r.status===401){location.href='/login.html';throw new Error('login')}const j=await r.json().catch(()=>({error:true,reason:'Antwort nicht lesbar'}));if(r.status===403&&j.code==='track'){noAccess();throw new Error('track')}return j};
function noAccess(){stop();app.innerHTML='<div class="card"><h1>Kein Zugang</h1><p>«Fahrt verfolgen» ist nur für freigeschaltete Konten. <a href="/">Zur App</a></p></div>'}
function stop(){if(S.poll)clearInterval(S.poll);if(S.tick)clearInterval(S.tick);S.poll=S.tick=null}
const rideId=()=>{const m=/[#&]ride=([a-f0-9]{16})/.exec(location.hash);return m?m[1]:null};
const lamp=l=>'<span class="tk-l l'+l+'"></span>';
const NOTE='<div class="card tk-priv"><b>Datenschutz.</b> Positionen sind persönliche Daten. Mitsehen können nur die zwei für «Fahrt verfolgen» freigeschalteten Konten – es gibt keine öffentlichen Links. Wer eine Fahrt angelegt hat, kann sie jederzeit beenden oder löschen. Punkte werden 30 Tage nach der Landung gelöscht, ausser die Fahrt liegt im Archiv; beim Löschen des Kontos gehen auch alle eigenen Fahrten.</div>';

/* ----- Übersicht ----- */
async function list(){stop();S.ride=null;S.pts=[];S.since=0;S.map=null;S.tok='';
  let j;try{j=await api('/api/track')}catch(e){return}if(!j.rides){msg(j.reason||'Fehler');return}S.rides=j.rides;msg('');
  if(S.trips==null){try{const t=await api('/api/trips');S.trips=(t.trips||[]).filter(x=>!x.arch||x.t0>Date.now()-864e5)}catch(e){S.trips=[]}}
  drawList();S.tick=setInterval(drawCount,1000);S.poll=setInterval(async()=>{try{const k=await api('/api/track');if(k.rides){S.rides=k.rides;drawList()}}catch(e){}},30000)}
function card(r){const now=Date.now(),g=BWTK.group(r,now),fx=BWTK.fixState(r.last,now);
  return'<div class="trip tk-c" data-id="'+r.id+'"><h3>'+esc(r.title)+' <span class="tk-b s-'+r.status+'">'+BWTK.STW[r.status]+'</span></h3>'+
    '<div class="note">'+(r.mine?'eigene Fahrt':'von '+esc(r.ownerName||'–'))+' · Start '+fDT(r.t0)+(r.n?' · '+r.n+' Punkte · '+nf(r.dist,1)+' km':'')+(r.maxA!=null?' · max. '+nf(r.maxA)+' m':'')+'</div>'+
    (g==='plan'?'<div class="tk-cd" data-cd="'+r.t0+'">'+BWTK.countdown(r.t0,now)+'</div>':g==='live'?'<div>'+lamp(fx.lv)+esc(fx.txt)+(r.landed?' · gelandet '+clk(r.landed.t):'')+'</div>':'<div class="note">'+(r.landed?'Landung '+fDT(r.landed.t):'ohne Spur')+(r.arch?' · im Archiv':'')+'</div>')+
    '<div class="btns"><a class="btn" href="#ride='+r.id+'">'+(g==='live'?'Live-Ansicht':'Ansehen')+'</a></div></div>'}
function drawList(){const now=Date.now(),R0=S.rides,G={plan:[],live:[],done:[]};for(const r of R0)G[BWTK.group(r,now)].push(r);G.plan.sort((a,b)=>a.t0-b.t0);
  const sec=(k,t,e)=>'<div class="card"><h2>'+t+' ('+G[k].length+')</h2>'+(G[k].length?G[k].map(card).join(''):'<p class="note">'+e+'</p>')+'</div>';
  const tripOpt=(S.trips||[]).map(t=>'<option value="'+t.id+'">'+esc(t.title)+' · '+fDT(t.t0)+'</option>').join('');
  const d=new Date(Date.now()+36e5),loc=d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':00';
  app.innerHTML='<h1>Fahrt verfolgen</h1>'+sec('live','Laufende Fahrten','Gerade ist niemand in der Luft.')+sec('plan','Geplante Fahrten','Keine geplante Fahrt.')+
    '<details class="card" id="tk-new"'+(R0.length?'':' open')+'><summary><b>Neue Fahrt</b></summary><form id="tk-form"><label>Titel<input type="text" name="title" maxlength="120" placeholder="z. B. Gordon Bennett 2027"></label>'+
      '<label>Geplanter Start<input type="datetime-local" name="t0" value="'+loc+'"></label><label>Fahrtart<select name="kind"><option value="hot">Heissluft</option><option value="weit">Weitfahrt</option><option value="alpen">Alpenüberquerung</option><option value="eco">Eco Flight</option><option value="gas">Gasballon</option></select></label>'+
      '<label>Gespeicherte Fahrt zuordnen (Plan, Modelle)<select name="trip"><option value="">– keine –</option>'+tripOpt+'</select></label><p class="note">Mit Zuordnung übernimmt die Live-Fahrt Startzeit, Titel und geplante Bahn; der Reiter «Live-Cockpit» zeigt dazu die gespeicherten Modellrechnungen. Ohne Zuordnung rechnet er die Fahrt beim ersten Punkt neu.</p>'+
      '<button type="submit">Fahrt anlegen</button></form></details>'+
    sec('done','Beendete Fahrten','Noch keine.')+NOTE;
  $('#tk-form').onsubmit=async e=>{e.preventDefault();const f=e.target,t0=Date.parse(f.t0.value);try{const j=await api('/api/track',{action:'create',title:f.title.value,t0:isFinite(t0)?t0:undefined,kind:f.kind.value,trip:f.trip.value||undefined});
    if(j.ok){location.hash='ride='+j.id}else msg(j.reason||'Fehler')}catch(_){msg('Server nicht erreichbar')}}}
function drawCount(){const now=Date.now();document.querySelectorAll('[data-cd]').forEach(el=>{el.textContent=BWTK.countdown(+el.dataset.cd,now)})}

/* ----- Live-Ansicht ----- */
async function open(id){stop();S.pts=[];S.since=0;S.ride=null;S.map=null;S.fitted=false;S.met=null;
  app.innerHTML='<p class="note">Lade Fahrt …</p>';await pull(id,true);if(!S.ride)return;S.poll=setInterval(()=>pull(id),15000);S.tick=setInterval(()=>{drawStatus();drawTiles()},1000)}
async function pull(id,first){let j;try{j=await api('/api/track?ride='+id+'&since='+S.since)}catch(e){if(e.message!=='login'&&e.message!=='track'&&S.ride){drawStatus('Keine Verbindung – nächster Versuch in 15 s')}return}
  if(!j.ride){app.innerHTML='<div class="card"><h2>Fahrt nicht gefunden</h2><p class="note">'+esc(j.reason||'')+'</p><a href="track.html">← Übersicht</a></div>';stop();return}
  const plan=S.ride&&S.ride.plan;S.ride=j.ride;if(!j.ride.plan)S.ride.plan=plan||[];S.pts=BWTK.merge(S.pts,j.pts||[]);S.since=S.pts.length?S.pts[S.pts.length-1].s:S.since;
  if(first||!$('#tk-live'))drawRide();else{drawStatus();drawTiles();drawMap();drawProf();drawFacts()}}
function drawRide(){const r=S.ride;
  app.innerHTML='<div id="tk-live"><p><a href="track.html">← Übersicht</a></p><h1>'+esc(r.title)+' <span class="tk-b s-'+r.status+'" id="tk-st">'+BWTK.STW[r.status]+'</span></h1><div class="note">'+(r.mine?'eigene Fahrt':'von '+esc(r.ownerName))+' · geplanter Start '+fDT(r.t0)+'</div>'+
    '<div id="tk-fix" class="tk-fix"></div><div id="tk-tiles" class="tk-tiles"></div>'+
    '<div class="card"><h2>Karte</h2><div id="tk-map" class="vmap"></div><div class="note">Gestrichelt: geplante Bahn · Spur eingefärbt nach Höhe (blau tief, rot hoch) · Punkt: letzte Position · gelbe Dreiecke: Ballastabwurf. Aktualisiert alle 15 s.</div></div>'+
    '<div class="card"><h2>Profile</h2><div id="tk-prof"></div></div>'+
    '<div class="card"><h2>Fahrt</h2><div id="tk-facts"></div><div class="btns"><button type="button" class="sec" data-x="gpx">GPX speichern</button><button type="button" class="sec" data-x="kml">KML speichern</button></div></div>'+
    '<div class="card"><h2>Planung und Modelle</h2><p>'+(r.trip?'Dieser Fahrt ist eine gespeicherte Planung des Sendenden zugeordnet.':'Keine gespeicherte Planung zugeordnet – das Live-Cockpit rechnet die Fahrt ab dem ersten Punkt neu.')+' Steuerplan, Strasi-Modell und ICON/ECMWF/GFS gegen die Ist-Spur, Wind gemessen gegen Modell und die Korrektur der Restfahrt stehen im <a href="/#live">Reiter «Live-Cockpit» der App</a>.</p><p class="note">'+(r.learned?'Strasi hat aus dieser Fahrt gelernt ('+fDT(r.learned)+').':'Nach der Landung lernt das Strasi-Modell einmal aus dieser Fahrt (nur Vergleichswerte, nicht die Spur) – ausgelöst, sobald jemand die Fahrt im Live-Cockpit öffnet.')+'</p></div>'+
    '<div class="card"><h2>Wetter</h2><div id="tk-sun" class="note"></div><div id="tk-met"><button type="button" class="sec" data-x="met">METAR und TAF entlang der Fahrt laden</button></div></div>'+
    (r.mine?'<div class="card"><h2>Verwalten</h2><div class="btns">'+(r.status==='live'?'<button type="button" class="sec" data-x="land">Landung melden</button>':'')+(r.status!=='ended'?'<button type="button" class="sec" data-x="end">Fahrt beenden</button>':'<button type="button" class="sec" data-x="reopen">Wieder öffnen</button>')+
      '<button type="button" class="sec" data-x="arch">'+(r.arch?'Aus dem Archiv nehmen':'Ins Archiv legen')+'</button>'+(r.status!=='ended'?'<button type="button" class="sec" data-x="token">'+(r.dev?'Neues Geräte-Token':'Geräte-Token erzeugen')+'</button>':'')+'<button type="button" class="sec" data-x="del">Löschen</button></div><div id="tk-tok"></div>'+
      '<p class="note">Senden: im Cockpit der App den Schalter «Live senden» einschalten. Andere Geräte (Traccar, OsmAnd, eigene App) senden mit dem Geräte-Token an <code>'+esc(location.origin)+'/api/track/ingest</code> – Kopf <code>Authorization: Bearer &lt;Token&gt;</code>, Körper JSON mit seq, timestamp, latitude, longitude, altitude, speed_kmh, satellites, temperature, pressure, humidity, lidar_distance_m, vario_ms, remaining_kg, drop_kg, event; OsmAnd/Traccar: <code>?id=&lt;Token&gt;&amp;lat=…&amp;lon=…</code>.</p></div>':'')+
    NOTE+'</div>';
  drawStatus();drawTiles();drawFacts();drawProf();setTimeout(drawMap,30);if(S.tok)tokBox()}
function drawStatus(extra){const el=$('#tk-fix');if(!el||!S.ride)return;const r=S.ride,l=S.pts[S.pts.length-1]||r.last,fx=BWTK.fixState(l,Date.now());
  const st=$('#tk-st');if(st){st.textContent=BWTK.STW[r.status];st.className='tk-b s-'+r.status}
  el.className='tk-fix l'+(r.status==='ended'||r.status==='landed'?0:fx.lv);
  el.innerHTML=lamp(fx.lv)+'<b>'+esc(r.status==='plan'?'Noch keine Position · Start '+BWTK.countdown(r.t0,Date.now()):fx.txt)+'</b>'+(r.landed?' · Landung '+(r.landed.how==='auto'?'erkannt':r.landed.how==='manuell'?'gemeldet':r.landed.how==='gerät'?'vom Gerät gemeldet':'')+' '+clk(r.landed.t):'')+(r.hops?' · '+r.hops+' Zwischenlandung(en)':'')+(extra?' · '+esc(extra):'')}
const tile=(h,rows)=>'<div class="tk-t"><h3>'+h+'</h3>'+rows.map(x=>'<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div>';
function drawTiles(){const el=$('#tk-tiles');if(!el)return;const P=S.pts,l=P[P.length-1]||{},mo=BWTK.motion(P)||{},vz=BWTK.vario(P),td=BWTK.dew(l.T,l.h);
  el.innerHTML=tile('GPS',[['Breite',l.la!=null?l.la.toFixed(5)+'°':'–'],['Länge',l.lo!=null?l.lo.toFixed(5)+'°':'–'],['GPS-Höhe',l.a!=null?nf(l.a)+' m · '+nf(l.a/0.3048)+' ft':'–'],['Geschwindigkeit',mo.kmh!=null?nf(mo.kmh,1)+' km/h':'–'],['Kurs',mo.hd!=null?String(Math.round(mo.hd)%360).padStart(3,'0')+'°':'–'],['Satelliten',l.n!=null?l.n:'–']])+
    tile('LiDAR + Vario',[['Höhe über Grund',l.g!=null?nf(l.g,1)+' m':'kein LiDAR'],['Vario',vz!=null?(vz>0?'+':'')+nf(vz,1)+' m/s':'–'],['Tendenz',BWTK.varioWord(vz)]])+
    tile('Borddaten',[['Temperatur',l.T!=null?nf(l.T,1)+' °C':'–'],['Luftdruck',l.p!=null?nf(l.p,1)+' hPa':'–'],['Feuchte',l.h!=null?nf(l.h)+' %':'–'],['Taupunkt',td!=null?nf(td,1)+' °C':'–'],['Spread',td!=null?nf(l.T-td,1)+' °C':'–']])+
    tile('Ballast',[['Restballast',S.ride.rb!=null?nf(S.ride.rb)+' kg':'–'],['Abwürfe',String((S.ride.drops||[]).length)]])}
function drawFacts(){const el=$('#tk-facts');if(!el)return;const r=S.ride,st=BWTK.stats(S.pts);
  el.innerHTML='<div class="tk-tiles">'+tile('Spur',[['Start',st.t0?fDT(st.t0):'–'],['Dauer',st.t0?BWTK.ago((r.landed?r.landed.t:st.t1)-st.t0):'–'],['Strecke',nf(st.dist,1)+' km'],['Höchste Höhe',st.maxA!=null?nf(st.maxA)+' m':'–'],['Punkte',String(S.pts.length)]])+
    (r.landed?tile('Landung',[['Zeit',fDT(r.landed.t)],['Ort',r.landed.la.toFixed(4)+'°N '+r.landed.lo.toFixed(4)+'°E'],['Höhe',r.landed.a!=null?nf(r.landed.a)+' m':'–']]):'')+'</div>'}
function drawProf(){const el=$('#tk-prof');if(!el)return;const r=S.ride,a=BWTK.profSvg(S.pts,{key:'a',plan:r.plan,drops:r.drops,unit:'m ü. M.',label:'Höhenprofil'}),b=BWTK.profSvg(S.pts,{key:'rb',drops:r.drops,unit:'kg Restballast',h:150,label:'Restballast'});
  el.innerHTML=(a?'<h3>GPS-Höhe</h3>'+a+'<div class="note">Blau: gefahren · grau gestrichelt: geplant · rot: Ballastabwurf</div>':'<p class="note">Noch keine Höhendaten.</p>')+(b?'<h3>Restballast</h3>'+b:'')}
let BASE=false;function base(){if(BASE||!root.MapData||!root.MapData.setBaseEU)return;BASE=true;fetch('basemap_eu.json').then(r=>r.ok?r.json():null).then(j=>{if(j)root.MapData.setBaseEU(j)}).catch(()=>{})}
function drawMap(){const host=$('#tk-map');if(!host||!root.VMap)return;base();try{if(!S.map)S.map=new root.VMap(host,{eu:true});
  const r=S.ride,lines=[],marks=[],P=S.pts.map(p=>({lat:p.la,lon:p.lo,alt:p.a,t:p.t}));
  if(r.plan&&r.plan.length>1){lines.push({pts:r.plan,color:'#5b6b82',width:2.6,dash:[8,6],label:'Plan'});const e=r.plan[r.plan.length-1];marks.push({lat:e.lat,lon:e.lon,label:'Plan: Landung',color:'#8fa3b5',kind:'land'})}
  if(P.length>1)lines.push({pts:P,colorFn:p=>BWTK.altCol(p.alt),width:4,label:'Spur'});
  if(P.length)marks.push({lat:P[0].lat,lon:P[0].lon,label:'Start '+clk(P[0].t),color:'#18864b'});
  for(const d of r.drops||[])marks.push({lat:d.la,lon:d.lo,label:'Ballast '+clk(d.t)+(d.kg?' · '+d.kg+' kg':''),color:'#e0a800'});
  if(r.landed)marks.push({lat:r.landed.la,lon:r.landed.lo,label:'Landung '+clk(r.landed.t),color:'#c0392b',kind:'land'});
  else if(P.length){const e=P[P.length-1];marks.push({lat:e.lat,lon:e.lon,label:e.alt!=null?nf(e.alt)+' m · '+clk(e.t):clk(e.t),color:'#008bd2'})}
  const all=(r.plan||[]).concat(P);let bnd=null;if(!S.fitted&&all.length&&root.boundsOf){bnd=root.boundsOf(all,0.05,0.15);S.fitted=true}
  S.map.setOverlay({lines,marks},bnd,bnd?'tk'+r.id:undefined)}catch(e){host.textContent='Karte nicht darstellbar: '+String(e&&e.message||e).slice(0,80)}
  const sun=$('#tk-sun'),l=S.pts[S.pts.length-1]||(S.ride.plan||[])[0];if(sun&&l&&root.B&&root.B.sunTimes){const la=l.la!=null?l.la:l.lat,lo=l.lo!=null?l.lo:l.lon,s=root.B.sunTimes(Date.now(),la,lo);if(s&&s.rise)sun.textContent='Sonne heute an der '+(S.pts.length?'letzten Position':'geplanten Startstelle')+': Aufgang '+clk(s.rise)+', Untergang '+clk(s.set)+'.'}}
async function metar(){const box=$('#tk-met'),r=S.ride,M=root.BWMET;if(!box)return;if(!M){box.innerHTML='<p class="note">METAR-Modul nicht geladen.</p>';return}
  const path=S.pts.length>1?S.pts.map(p=>({lat:p.la,lon:p.lo,t:p.t})):(r.plan||[]).map(p=>({lat:p.lat,lon:p.lon,t:p.t||r.t0}));if(path.length<2){box.innerHTML='<p class="note">Für METAR/TAF braucht es eine Spur oder eine geplante Bahn.</p>';return}
  box.innerHTML='<p class="note">Lade Meldungen der Flugplätze …</p>';try{const list=await M.load(path),A=M.assess(list);box.innerHTML=M.html(list,A)}catch(e){box.innerHTML='<p class="note">Meldungen nicht abrufbar: '+esc(String(e&&e.message||e))+'</p>'}}
function save(name,text,type){try{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},500)}catch(e){msg('Speichern nicht möglich')}}
const fname=ext=>'fahrt-'+String(S.ride.title||'').toLowerCase().replace(/[^a-z0-9äöü]+/g,'-').replace(/^-|-$/g,'').slice(0,40)+'-'+new Date(S.pts.length?S.pts[0].t:S.ride.t0).toISOString().slice(0,10)+'.'+ext;
function tokBox(){const el=$('#tk-tok');if(el)el.innerHTML='<div class="tk-tokb"><b>Geräte-Token – nur jetzt sichtbar, bitte gleich ins Gerät übernehmen:</b><code>'+esc(S.tok)+'</code><span class="note">Wer das Token kennt, kann auf diese Fahrt senden (nicht mitsehen). «Fahrt beenden» macht es ungültig.</span></div>'}
app.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-x]');if(!b||!S.ride)return;const x=b.dataset.x,r=S.ride;
  if(x==='gpx')return save(fname('gpx'),BWTK.gpx(r,S.pts),'application/gpx+xml');if(x==='kml')return save(fname('kml'),BWTK.kml(r,S.pts),'application/vnd.google-earth.kml+xml');if(x==='met')return metar();
  if(x==='del'&&!confirm('Diese Fahrt mit allen Punkten endgültig löschen?'))return;if(x==='end'&&!confirm('Fahrt beenden? Danach nimmt sie keine Punkte mehr an.'))return;if(x==='land'&&!confirm('Landung jetzt melden (letzte Position)?'))return;
  try{const j=await api('/api/track',{action:x,id:r.id,on:x==='arch'?!r.arch:undefined});if(!j.ok)return msg(j.reason||'Fehler');
    if(x==='del'){location.hash='';return}if(x==='token'){S.tok=j.token;tokBox();msg('Token erzeugt.','ok');return}S.tok='';S.ride=Object.assign(j.ride,{plan:j.ride.plan||r.plan});drawRide();msg('Gespeichert.','ok')}catch(_){}});
function route(){msg('');const id=rideId();if(id)open(id);else list()}
window.addEventListener('hashchange',route);route();
})();
