/* Ballon-Wetter – Praxis am Fahrtag: Briefing zum Drucken/als PDF, Link für die Verfolger-Crew, Neuplanung in der Luft, offline nutzbar. */
(function(){
'use strict';
const B=window.B,FAR=window.FAR,W=window.BW,$=s=>document.querySelector(s);
const{SET,esc,fHM,fDH}=W;
const mapOf=sel=>({'#w-detail':W.mapW,'#g-detail':W.mapG,'#e-detail2':W.mapE,'#a-detail':W.mapA})[sel];

/* ---------- Briefing: Fahrtdetail + Karte auf A4, über den Druckdialog auch als PDF ---------- */
const body=()=>document.body||document.querySelector('body');
/* PDF direkt im Gerät erzeugen (html2canvas + jsPDF von cdnjs) und speichern – im Claude-Artefakt über „downloads“, sonst als Download.
   Geht das nicht (offline), bleibt der Druckdialog. */
const LIB={};
function lib(src,have){if(have())return Promise.resolve();return LIB[src]||(LIB[src]=new Promise((ok,no)=>{const s=document.createElement('script'),tm=setTimeout(()=>{delete LIB[src];no(new Error('PDF-Bibliothek lädt nicht'))},12000);s.src=src;s.onload=()=>{clearTimeout(tm);ok()};s.onerror=()=>{clearTimeout(tm);delete LIB[src];no(new Error('PDF-Bibliothek nicht ladbar'))};(document.head||body()).appendChild(s)}))}
function briefHtml(sel){const el=$(sel);let img='';try{const m=mapOf(sel),c=m&&(m.cv||m.canvas||(m.host&&m.host.querySelector('canvas')));if(c)img='<img src="'+c.toDataURL('image/png')+'" style="width:100%;border:1px solid #ccc;border-radius:6px">'}catch(e){}
  const now=new Date();return'<div class="pb-head"><b>Blaser Ballooning · Fahrtbriefing</b><span>erstellt '+now.toLocaleString('de-CH')+'</span></div>'+img+el.innerHTML.replace(/<button[^>]*>.*?<\/button>/g,'').replace(/<details/g,'<details open')+
    '<div class="note" style="margin-top:10px">Planungshilfe – ersetzt nicht das offizielle Briefing.'+(window.BW_VER?' · v'+window.BW_VER.v:'')+'</div>'}
function printBrief(sel){let box=$('#printbox');if(!box){box=document.createElement('div');box.id='printbox';body().appendChild(box)}box.innerHTML=briefHtml(sel);
  const bd=body();if(bd&&bd.classList)bd.classList.add('printing');setTimeout(()=>{window.print();setTimeout(()=>{if(bd&&bd.classList)bd.classList.remove('printing')},500)},120)}
async function brief(sel){const el=$(sel);if(!el)return;const msg=$('#crew-'+sel.slice(1)),say=t=>{if(msg)msg.textContent=t};say('PDF wird erstellt …');
  const box=document.createElement('div');box.className='pdfbox';
  box.style.cssText='position:fixed;left:-12000px;top:0;width:820px;padding:24px;background:#fff;color:#18212d;color-scheme:light;--bg:#fff;--card:#fff;--fg:#18212d;--mut:#5f6b7c;--line:#dfe4ea;--go:#18864b;--warn:#b97a00;--no:#cf2e22;--acc:#1f6fb8;--accfg:#fff;--cloud:110,122,140;font:13px/1.45 system-ui,-apple-system,sans-serif';
  box.innerHTML=briefHtml(sel);const bdy=body();if(bdy&&bdy.appendChild)bdy.appendChild(box);
  try{await lib('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',()=>window.html2canvas);await lib('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',()=>window.jspdf);
    const cv=await window.html2canvas(box,{scale:2,backgroundColor:'#ffffff',logging:false}),J=window.jspdf&&window.jspdf.jsPDF;if(!J)throw new Error('PDF-Bibliothek fehlt');
    const pdf=new J({unit:'mm',format:'a4'}),m=8,iw=210-2*m,k=cv.width/iw,pageH=Math.floor((297-2*m)*k);
    for(let y=0,pg=0;y<cv.height;y+=pageH,pg++){const h=Math.min(pageH,cv.height-y),c=document.createElement('canvas');c.width=cv.width;c.height=h;c.getContext('2d').drawImage(cv,0,y,cv.width,h,0,0,cv.width,h);if(pg)pdf.addPage();pdf.addImage(c.toDataURL('image/jpeg',0.88),'JPEG',m,m,iw,h/k)}
    const d=new Date(),p2=n=>String(n).padStart(2,'0'),fn='Briefing_'+d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'_'+p2(d.getHours())+p2(d.getMinutes())+'.pdf';
    const okS=await W.saveFile(fn,pdf.output('blob'),'application/pdf',null);if(!okS)throw new Error('Speichern nicht möglich');say('PDF gespeichert: '+fn)}
  catch(e){say(String(e&&e.message||e)+' – Druckdialog wird geöffnet.');try{printBrief(sel)}catch(_){}}
  finally{if(box.remove)box.remove()}}

/* ---------- Crew-Link: Fahrweg kompakt in der Adresse (#crew=…) ---------- */
function enc(r){const p=r.path,out=[];let la=0,lo=0,t=Math.round(p[0].t/60000),z=0,last=-1e18;
  out.push(t);for(const q of p){if(q.t-last<10*60000&&q!==p[p.length-1])continue;last=q.t;const LA=Math.round(q.lat*1e4),LO=Math.round(q.lon*1e4),T=Math.round(q.t/60000),Z=Math.round((q.alt!=null?q.alt:(q.ft||0)*0.3048)/10);out.push(LA-la,LO-lo,T-t,Z-z);la=LA;lo=LO;t=T;z=Z}
  return btoa(out.join(',')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function dec(s){const a=atob(s.replace(/-/g,'+').replace(/_/g,'/')).split(',').map(Number),p=[];let t=a[0],la=0,lo=0,z=0;for(let i=1;i+3<a.length;i+=4){la+=a[i];lo+=a[i+1];t+=a[i+2];z+=a[i+3];p.push({lat:la/1e4,lon:lo/1e4,t:t*60000,alt:z*10})}return p}
async function crew(sel){const r=window.BWF&&window.BWF.DETget?window.BWF.DETget(sel):null;const msg=$('#crew-'+sel.slice(1));if(!r||!r.path){if(msg)msg.textContent='keine Fahrt gewählt';return}
  const u=location.origin+location.pathname+'#crew='+enc(r)+'&n='+encodeURIComponent((r.title||'Fahrt').slice(0,60));
  try{await navigator.clipboard.writeText(u);if(msg)msg.textContent='Link kopiert – an die Crew schicken (die Crew braucht Zugang zur Seite).'}catch(e){if(msg)msg.innerHTML='Link: <input value="'+esc(u)+'" style="width:320px" onclick="this.select()">'}}
function crewView(){const m=/#crew=([^&]+)(?:&n=([^&]*))?/.exec(location.hash);if(!m)return;let p;try{p=dec(m[1])}catch(e){return}if(p.length<2)return;
  const n=decodeURIComponent(m[2]||'Geplante Fahrt'),e=p[p.length-1];
  const ov=document.createElement('div');ov.id='crewview';ov.innerHTML='<div class="card"><h2>Für die Crew: '+esc(n)+'</h2><div class="note">Start '+fDH(p[0].t)+' · geplante Landung '+fDH(e.t)+' bei '+e.lat.toFixed(3)+', '+e.lon.toFixed(3)+' · <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+e.lat.toFixed(5)+','+e.lon.toFixed(5)+'">Route zum Landeraum (Google Maps)</a> · <button id="crew-close">zum Tool</button></div><div id="crew-map" style="height:70vh"></div><div class="tw"><table><tr><th>Zeit</th><th>Position</th><th>Höhe</th></tr>'+
    p.filter((q,i)=>i%3===0||i===p.length-1).map(q=>'<tr><td>'+fDH(q.t)+'</td><td><a target="_blank" rel="noopener" href="https://www.google.com/maps?q='+q.lat.toFixed(5)+','+q.lon.toFixed(5)+'">'+q.lat.toFixed(3)+', '+q.lon.toFixed(3)+'</a></td><td>'+q.alt+' m</td></tr>').join('')+'</table></div><div class="note">Plan aus der Wetterprognose – der Ballon kann davon abweichen. Landeraum mit dem Piloten abstimmen.</div></div>';
  body().appendChild(ov);$('#crew-close').onclick=()=>{ov.remove();history.replaceState(null,'',location.pathname)};
  setTimeout(()=>{try{const M=new window.VMap($('#crew-map'),{eu:true});M.setOverlay({lines:[{pts:p,color:'#008bd2',width:3.4,label:'Plan'}],marks:[{lat:p[0].lat,lon:p[0].lon,label:'Start '+fHM(p[0].t),color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung '+fDH(e.t),color:'#c0392b',kind:'land'}]},window.boundsOf(p,0.3,0.2),'crew')}catch(err){}},300)}

/* ---------- Neuplanung in der Luft: ab aktueller Position, Höhe, Restballast/-gas mit dem neusten Modelllauf ---------- */
const RP={kind:'gas',busy:false,msg:'',res:null};
function rpHtml(){const G=SET.gas||{},c=SET.replan||{};
  return'<div class="card"><h2>Neu planen in der Luft</h2><div class="grid2"><label>Ballon<select data-rp="kind"><option value="gas"'+(RP.kind==='gas'?' selected':'')+'>Gasballon</option><option value="hot"'+(RP.kind==='hot'?' selected':'')+'>Heissluft</option></select></label>'+
    '<label>Position (Koordinaten oder Google-Maps-Link)<input type="text" id="rp-pos" value="'+esc(c.pos||'')+'" placeholder="47.02, 7.66"></label><label>Höhe jetzt (m ü. M.)<input type="number" id="rp-alt" data-u="m" step="50" value="'+(c.alt||1500)+'"></label>'+
    (RP.kind==='gas'?'<label>Ballast noch (kg)<input type="number" id="rp-bal" step="10" value="'+(c.bal!=null?c.bal:Math.round((G.ballastKg||700)/2))+'"></label>':'<label>Gas noch (l)<input type="number" id="rp-fuel" step="10" value="'+(c.fuel||200)+'"></label>')+
    '<label>Fahrzeit noch höchstens (h)<input type="number" id="rp-h" step="1" value="'+(c.h||(RP.kind==='gas'?36:4))+'"></label></div>'+
    '<div class="row" style="margin-top:8px"><button id="rp-gps">GPS des Geräts</button><button class="pri" id="rp-go"'+(RP.busy?' disabled':'')+'>Rest der Fahrt neu rechnen</button><span class="note">'+esc(RP.msg)+'</span></div>'+
    '<div class="note">Rechnet mit dem neusten Modelllauf ab hier.</div><div id="rp-res"></div></div>'}
function rpMount(){for(const id of['#g-replan','#w-replan']){const el=$(id);if(el)el.innerHTML=rpHtml()}}
async function rpRun(){if(RP.busy)return;const ll=W.parseLL?W.parseLL($('#rp-pos').value):null,pos=ll?{lat:+ll[0],lon:+ll[1]}:null;if(!pos){RP.msg='Position nicht erkannt';rpMount();return}
  const alt=+$('#rp-alt').value||1500,h=+$('#rp-h').value||12,bal=$('#rp-bal')?+$('#rp-bal').value:null,fuel=$('#rp-fuel')?+$('#rp-fuel').value:null;
  SET.replan={pos:$('#rp-pos').value,alt,h,bal,fuel};W.saveSet();RP.busy=true;RP.msg='Lade neusten Modelllauf …';rpMount();
  try{const F0=window.BWF;let r,F;const t0=Date.now();
    if(RP.kind==='gas'){F0.FG.gas.F=null;F=F0.FG.gas.F=await F0.grid(F0.GGRID,F0.GPL,false);const G=Object.assign({},FAR.GAS0,SET.gas,{maxH:h,ballastKg:Math.max(0,bal||0)+((SET.gas&&SET.gas.reserveKg)||25)});
      const pot=FAR.gasPot(F,pos.lat,pos.lon,t0,Math.min(F.tv1,t0+h*36e5),G,G.maxFt||16000);r=FAR.gasSim(F,pos.lat,pos.lon,t0,G,{K:60,pot,startFt:Math.round(alt/0.3048)});r.kind='gas';r.site={n:'Position '+fHM(t0),lat:pos.lat,lon:pos.lon}}
    else{F0.FG.weit.F=null;F=await F0.weitField();const o={maxH:h,maxAlt:(SET.far&&SET.far.maxAlt)||4000,clr:(SET.far&&SET.far.clr)||300,tLand:Math.min(t0+h*36e5,B.sunTimes(t0,pos.lat,pos.lon).set),sunBuf:null};
      const pot=FAR.hotPot(F,pos.lat,pos.lon,t0,o.tLand,o);r=FAR.longSim(F,pos.lat,pos.lon,alt,t0,Object.assign({},o,{pot,K:60}));r.kind='hot';r.site={n:'Position '+fHM(t0),lat:pos.lat,lon:pos.lon}}
    if(!r||!r.ok)throw new Error((r&&r.why)||'keine Fortsetzung gefunden');
    RP.msg='';const ttl='Neu geplant ab '+fHM(t0)+' · '+Math.round(r.dist)+' km';const R=r.kind==='gas'?Object.assign(r,{key:'rp|'+t0,title:ttl,i:-1}):F0.asRoute(r,ttl,'hot',r.site);
    const sel=RP.kind==='gas'?'#g-detail':'#w-detail';F0.routeDetail(R,sel);setTimeout(()=>{const el=$(sel);if(el)el.scrollIntoView({behavior:'smooth'})},300)}
  catch(e){RP.stack=e&&e.stack;RP.msg=W.errText?W.errText(e):String(e.message||e)}
  RP.busy=false;rpMount()}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  const b=t.closest('[data-brief]');if(b){brief(b.dataset.brief);return}
  const c=t.closest('[data-crew]');if(c){crew(c.dataset.crew);return}
  if(t.closest('#rp-go')){rpRun();return}
  if(t.closest('#rp-gps')){if(!navigator.geolocation){RP.msg='Kein GPS im Browser';rpMount();return}navigator.geolocation.getCurrentPosition(p=>{$('#rp-pos').value=p.coords.latitude.toFixed(5)+', '+p.coords.longitude.toFixed(5);if(p.coords.altitude!=null)$('#rp-alt').value=Math.round(p.coords.altitude)},()=>{RP.msg='GPS nicht verfügbar';rpMount()},{enableHighAccuracy:true,timeout:15000})}});
document.addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.rp){RP[t.dataset.rp]=t.value;rpMount()}});

/* ---------- Offline: Service Worker (nur auf der eigenen Seite, nicht im Claude-Artefakt) ---------- */
function offline(){if(!('serviceWorker' in navigator)||(window.claude&&window.claude.use)||location.protocol!=='https:')return;navigator.serviceWorker.register('sw.js').catch(()=>{})}
function boot(){rpMount();crewView();offline()}
window.BWP={brief,crew,enc,dec,crewView,rpRun,rpMount,RP};
if(document.readyState!=='loading')setTimeout(boot,0);else document.addEventListener('DOMContentLoaded',boot);
})();
