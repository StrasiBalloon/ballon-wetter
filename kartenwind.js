/* Karte: Höhe und Richtung direkt auf der Trajektorie (Wunsch David 14.12.2026, wie die Schichten-Ansicht im Register «Höhenwind»).
   1. Entlang der gewählten Fahrt (Linie mit kw:1): in regelmässigen Abständen ein Windpfeil in Fahrtrichtung, gefärbt nach deinen Grenzwerten
      «Höhenwind» (dieselben Farben wie layers.js), dazu ein kurzes Schild «Zeit · Höhe · Richtung Stärke». Wind = Versatz der Fahrt zwischen
      den Rechenpunkten (der Ballon fährt mit dem Wind) – keine eigene Rechnung, keine Bewertung. Bei Enge fallen Schilder weg (Kollision wie
      alle Kartenbeschriftungen), Antippen eines Pfeils zeigt alles.
   2. «Höhen vergleichen» (Schalter unter der Karte, standardmässig aus): ab dem Startpunkt je Höhenschicht eine Trajektorie mit B.traj und dem
      Windfeld, das der Reiter schon geladen hat (kein Abruf). Farben wie der Höhenfächer in Region. Gesperrte Schichten (Wolken, Scherung,
      Luftraum nach den Regeln der App, soweit die Daten vorliegen) grau gestrichelt. Ohne Windfeld: Schalter aus, «Höhenvergleich: Daten fehlen».
   3. «Höhe durchgehen» (David 26.12.2026): Regler unter der Karte (in der grossen Karte darauf). Zu jeder Höhe erscheint die Bahn, die der Ballon auf
      dieser konstanten Höhe ab demselben Start und über dieselbe Dauer nähme, mit Ziel, Strecke, Richtung und Tempo. Gleiches Windfeld wie 2.
      Seit 2.1.2027 reicht der Regler immer bis FL250, egal welche Höchsthöhe abgefragt wurde (David: «… soll immer, egal was abgefragt wurde, bis FL250 gehen.
      Aber es muss natürlich auch der Wind entsprechend abgerufen werden»). Über der obersten Druckfläche des Reiter-Felds lädt die Karte dafür EINMAL ein
      oberes Windfeld (500/400/300 hPa, dasselbe Raster) nach – erst dann, wenn der Regler dorthin geht. Die Rechnung des Reiters bleibt unverändert.
   Reine Darstellung: Rechenkern und Gas-Rechnung unverändert. */
(function(){
'use strict';
const B=window.B,T=s=>window.BWT?window.BWT(s):s,U=()=>window.U;
const fA=z=>U()?U().fmt('alt',z):Math.round(z)+' m',fWb=ms=>U()?U().fmt('wind',ms,{bare:true}):String(Math.round(ms*3.6)),fW=ms=>U()?U().fmt('wind',ms):Math.round(ms*3.6)+' km/h';
const FANCOL=['#444b55','#235fb5','#18864b','#b97a00','#d9641a','#cf2e22','#8e24aa','#5d2a86'];
const COL=[['#18864b','#b97a00','#cf2e22'],['#4cc985','#e6b84a','#ff8a80']];
const th=()=>{const S=window.BW&&window.BW.SET;return{go:+(S&&S.th&&S.th.mHiGo)||30,no:+(S&&S.th&&S.th.mHiNo)||45}};
const tOf=(q,l)=>q.t!=null?q.t:(q.min!=null&&l.t0!=null?l.t0+q.min*60000:null);
const zOf=q=>q.alt!=null?q.alt:q.z!=null?q.z:null;
/* Ortszeit des Startorts bzw. UTC (core.js B.TZ) */
const tz=()=>(B&&B.TZ)||'Europe/Zurich';
const HMF=new Map(),hm=(t,day)=>{try{const z=tz(),k=z+(day?'|d':'');let f=HMF.get(k);if(!f){f=new Intl.DateTimeFormat('de-CH',Object.assign({timeZone:z,hour:'2-digit',minute:'2-digit'},day?{weekday:'short'}:{}));if(HMF.size>40)HMF.clear();HMF.set(k,f)}return f.format(new Date(t))+(B&&B.Z&&B.Z.utc?' Z':'')}catch(e){return''}};
const isa=p=>44330.8*(1-Math.pow(p/1013.25,0.190263));
const STEPS=[15,30,60,120,180,240,360,720];

/* Pfeile/Schilder einer Linie (einmal je Linienobjekt; neue Fahrt = neues Objekt) */
function marks(l){if(l._kw)return l._kw;const p=l.pts||[],out=[];l._kw=out;if(p.length<3)return out;
  const tt=p.map(q=>tOf(q,l));if(tt.some(t=>t==null))return out;const D=(tt[tt.length-1]-tt[0])/60000;if(!(D>5))return out;
  const st=STEPS.find(s=>D/s<=8)||1440,multi=D>=20*60||new Date(tt[0]).getUTCDate()!==new Date(tt[tt.length-1]).getUTCDate()&&D>8*60,TH=th();
  const at=t=>{let i=0;while(i<tt.length-1&&tt[i]<t)i++;return i};
  for(let k=1;;k++){const t=tt[0]+k*st*60000;if(t>tt[tt.length-1]-st*60000*0.35)break;const i=at(t),q=p[i],z=zOf(q)!=null?zOf(q):l.z;if(z==null)continue;
    const w=Math.max(5,Math.min(20,st/3))*60000,a=p[at(tt[i]-w)],b=p[Math.min(p.length-1,at(tt[i]+w))],dt=(tOf(b,l)-tOf(a,l))/1000;if(!(dt>0))continue;
    const km=B.dist(a.lat,a.lon,b.lat,b.lon),ms=km*1000/dt,to=B.bearing(a.lat,a.lon,b.lat,b.lon),from=(to+180)%360,kmh=ms*3.6,lv=kmh<=TH.go?0:kmh<=TH.no?1:2;
    const g=B.elev(q.lat,q.lon,false);
    out.push({lat:q.lat,lon:q.lon,t:tt[i],z,g:g!=null?g:(q.g!=null?q.g:null),ms,to,from,lv,multi,
      lab:hm(tt[i],multi)+' · '+fA(z)+' · '+(ms<0.5?T('still'):B.rose(from)+' '+fWb(ms))})}
  return out}

/* Zeichnen (aus map.js _draw nach den Linien): Pfeile, Schilder in die gemeinsame Kollisionsliste */
function draw(m,cx,labs,dk){const W=m.W,H=m.H;m._kwHit=[];
  for(const l of(m.ov&&m.ov.lines)||[]){if(!l.kw&&!l.kwh||l.kw&&m._kwH!=null)continue;const M=marks(l);
    for(const k of M){const x=m.X(k.lon),y=m.Y(k.lat);if(x<-20||y<-20||x>W+20||y>H+20)continue;m._kwHit.push({k,l,x,y});
      const a=k.to*Math.PI/180,len=9+Math.min(9,k.ms*3.6/8),ux=Math.sin(a),uy=-Math.cos(a),hx=x+ux*len,hy=y+uy*len,tx=x-ux*len,ty=y-uy*len;
      const shape=()=>{cx.beginPath();cx.moveTo(tx,ty);cx.lineTo(hx,hy);cx.moveTo(hx-ux*7-uy*4.5,hy-uy*7+ux*4.5);cx.lineTo(hx,hy);cx.lineTo(hx-ux*7+uy*4.5,hy-uy*7-ux*4.5)};
      cx.save();cx.lineCap='round';cx.lineJoin='round';cx.strokeStyle=dk?'rgba(0,0,0,.85)':'rgba(255,255,255,.95)';cx.lineWidth=6.2;shape();cx.stroke();
      cx.strokeStyle=COL[dk?1:0][k.lv];cx.lineWidth=3;shape();cx.stroke();cx.restore();
      /* Schild neben dem Pfeil: bei senkrechtem Pfeil rechts daneben, bei waagrechtem darunter (überdeckt Pfeil und Linie nicht) */
      const vert=Math.abs(ux)<0.6;labs.push({t:k.lab,x:vert?x+11:x-18,y:vert?y+4:y+(uy>0?-12:19),p:1.5,col:dk?'#fff':'#111',font:'600 11px system-ui,sans-serif',left:true})}}}

function hit(m,x,y){let best=null,bd=16;for(const h of m._kwHit||[]){const d=Math.hypot(h.x-x,h.y-y);if(d<bd){bd=d;best={k:'kw',m:h.k,l:h.l,x:h.x,y:h.y}}}return best}
function tip(h){const k=h.m,es=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  return'<b>'+es(hm(k.t,k.multi))+'</b><br>'+T('Höhe')+' '+fA(k.z)+(k.g!=null?' · '+fA(Math.max(0,k.z-k.g))+' '+T('über Grund'):'')+
    '<br>'+T('Wind')+' '+(k.ms<0.5?T('still'):T('aus')+' '+B.rose(k.from)+' '+Math.round(k.from)+'° · <b style="color:'+COL[0][k.lv]+'">'+fW(k.ms)+'</b> → '+T('nach')+' '+B.rose(k.to))+
    (k.g!=null?'<br><span class="vm-dim">'+T('Gelände')+' ≈ '+fA(k.g)+'</span>':'')}

/* ---------- Höhenfächer ---------- */
function levels(c,p0,zTop){if(c.levels)return c.levels;const g=B.elev(p0.lat,p0.lon,false)||0,lo=Math.ceil((g+300)/100)*100,hi=Math.max(lo+1500,Math.min(c.zMax||6000,Math.ceil(((zTop||lo)+500)/100)*100));
  const n=6,o=[];for(let i=0;i<n;i++)o.push({z:Math.round((lo+(hi-lo)*i/(n-1))/50)*50});return o}
function judge(c,z,pts,t0){const F=c.F,why=[];
  try{const co=c.cloud;if(co&&F.cl&&pts.some((p,i)=>i%3===0&&B.cloudBlock(F,p.lat,p.lon,null,z,t0+p.min*60000,co)))why.push('Wolken')}catch(e){}
  try{if(c.shear&&!F.single){const sf=B.shearFn(F,pts[0].lat,pts[0].lon,t0,Math.max(0,z-300),z+300);if(sf(z-150,z+150)>c.shear)why.push('Scherung')}}catch(e){}
  try{if(c.idx&&pts.some((p,i)=>{if(i%2)return false;const g=B.elev(p.lat,p.lon,false)||0;return B.zoneHit(c.idx,p.lat,p.lon,z-100,z+100,g,2,F,t0+p.min*60000).hard}))why.push('Luftraum')}catch(e){}
  return why}
function fanLines(m,main,c){const p=main.pts,p0=p[0],t0=tOf(p0,main),tE=tOf(p[p.length-1],main);if(t0==null)return[];const F=c.F;
  const dur=Math.max(30,Math.min(c.maxMin||360,(tE-t0)/60000)),step=dur>240?10:dur>90?5:2,zTop=Math.max.apply(null,p.map(q=>zOf(q)||main.z||0)),wind=(a,b,z,t)=>B.windF(F,a,b,z,t);
  return levels(c,p0,zTop).map((L,i)=>{let pts=B.traj(wind,p0.lat,p0.lon,L.z,t0,dur,step);
    const cut=pts.findIndex(q=>(!F.single&&B.fieldOutside(F,q.lat,q.lon))||(F.tv1&&t0+q.min*60000>F.tv1+3600000));if(cut>0)pts=pts.slice(0,cut);
    pts=pts.map(q=>({lat:q.lat,lon:q.lon,min:q.min,alt:L.z}));const why=judge(c,L.z,pts,t0),bad=why.length>0;
    return{pts,t0,z:L.z,color:bad?'#8a94a3':FANCOL[(i+1)%FANCOL.length],width:bad?1.8:2.4,dash:bad?[4,4]:[7,4],kwf:1,
      label:fA(L.z)+(L.ft&&!(U()&&U().unit('alt')==='ft')?' ('+L.ft+' ft)':'')+(bad?' · '+why.map(T).join(', '):'')}})}

/* ---------- Höhe durchgehen ---------- */
const ft=()=>!!(U()&&U().unit('alt')==='ft');
/* Oberste Höhe, bis zu der das Windfeld eigene Daten hat: die oberste Druckfläche am Start, höchstens die Tabellenhöhe des Felds (7000 m). Darüber hält B.windF
   den obersten Wert fest – die Bahn bliebe beim Durchgehen stehen (Video David 1.1.2027). Der Regler endet deshalb dort; null = unbekannt (dann wie bisher). */
const ZTAB=()=>B.ZTOP||7000,FL250=7620;
function fTop(F,lat,lon,t){try{const G=F&&F.blend?F.blend[0].F:F,pT=G&&G.gpl&&G.gpl[G.gpl.length-1];if(!pT||t==null)return null;const z=B.presZ(F,lat,lon,t,pT);return z!=null&&isFinite(z)?Math.min(z,ZTAB()):null}catch(e){return null}}
/* Regler: vom Boden bis FL250 (25 000 ft bzw. 7600 m) – unabhängig von der abgefragten Höchsthöhe. cov = bis dorthin hat das Feld des Reiters eigene Daten. */
function hRange(c,main){const p=main.pts,g=B.elev(p[0].lat,p[0].lon,false)||0,st=ft()?152.4:100,lo=Math.ceil((g+100)/st)*st,top=Math.max.apply(null,p.map(q=>zOf(q)||main.z||0)),
    cov=fTop(c.F,p[0].lat,p[0].lon,tOf(p[0],main));return{st,lo,hi:Math.max(lo+st*5,Math.floor(FL250/st+1e-6)*st),top,cov}}
/* Oberes Windfeld zum Feld des Reiters: 500/400/300 hPa auf demselben Raster, ohne Wolken und Temperatur. Geladen wird es erst, wenn der Regler über cov geht,
   je Feld einmal (reicht die Zeit einer späteren Fahrt nicht, noch einmal länger). Unterhalb der 500-hPa-Fläche wird es nicht benutzt. */
const HI=new WeakMap(),DAY=86400000;
function hiField(m,F,tEnd){const G=F&&F.blend?F.blend[0].F:F;if(!G||!G.lats||!window.BWF||!window.BWF.grid)return{err:true};
  const fd=Math.max(1,Math.min(16,Math.ceil((tEnd-Math.floor(Date.now()/DAY)*DAY)/DAY)+0));let h=HI.get(F);
  /* schon da (und lang genug), noch unterwegs, oder eben erst gescheitert (neuer Versuch frühestens nach 30 s) */
  if(h&&(h.F?h.fd>=fd:!h.err||Date.now()-h.at<30000))return h;
  h={F:null,err:null,fd,at:Date.now()};HI.set(F,h);
  h.p=window.BWF.grid({lats:G.lats,lons:G.lons},[500,400,300],false,[],fd,undefined,'Höhenwind bis FL250',true).then(f=>{h.F=f},e=>{h.err=e||true}).then(()=>{try{if(HI.get(F)===h){onOverlay(m);m.draw()}}catch(e){}});return h}
function hLine(m,main,c,z,F2){const p=main.pts,p0=p[0],t0=tOf(p0,main),tE=tOf(p[p.length-1],main);if(t0==null)return null;const F=F2||c.F,dur=Math.max(30,Math.min(c.maxMin||360,(tE-t0)/60000));
  let pts=B.traj((a,b,h,t)=>B.windF(F,a,b,h,t),p0.lat,p0.lon,z,t0,dur,dur>240?10:dur>90?5:2);const cut=pts.findIndex(q=>(!F.single&&B.fieldOutside(F,q.lat,q.lon))||(F.tv1&&t0+q.min*60000>F.tv1+3600000));if(cut===0)return null;const kurz=cut>0;if(kurz)pts=pts.slice(0,cut);
  pts=pts.map(q=>({lat:q.lat,lon:q.lon,min:q.min,alt:z}));if(pts.length<2)return null;const e=pts[pts.length-1],why=judge(c,z,pts,t0),hill=pts.some(q=>{const g=B.elev(q.lat,q.lon,false);return g!=null&&g>z-50});if(hill)why.unshift('Gelände');
  return{pts,t0,z,color:'#c2185b',width:4.2,kwh:1,kwf:1,why,kurz,km:B.dist(p0.lat,p0.lon,e.lat,e.lon),br:B.bearing(p0.lat,p0.lon,e.lat,e.lon),min:e.min,e}}
function hShow(m,main,c){const ui=m._kwUi,h=ui&&ui.h;if(!h)return;const r=hRange(c,main);if(h.sl.min!=r.lo||h.sl.max!=r.hi||h.sl.step!=r.st){h.sl.min=r.lo;h.sl.max=r.hi;h.sl.step=r.st}
  if(m._kwH==null){h.sl.value=Math.min(r.hi,Math.max(r.lo,r.top));h.val.textContent=fA(+h.sl.value);h.out.textContent='';h.off.hidden=true;return}
  m._kwH=Math.min(r.hi,Math.max(r.lo,m._kwH));h.sl.value=m._kwH;h.val.textContent=fA(m._kwH);h.off.hidden=false;
  /* über der obersten Druckfläche des Reiter-Felds: oberes Windfeld nachladen (einmal), bis dahin «Lade …» statt einer Bahn mit festgehaltenem Wind */
  let F2=null;if(r.cov!=null&&m._kwH>r.cov+1){const p=main.pts,t0=tOf(p[0],main),tE=tOf(p[p.length-1],main),dur=Math.max(30,Math.min(c.maxMin||360,(tE-t0)/60000)),q=hiField(m,c.F,t0+dur*60000+3600000);
    if(q.F)F2=q.F;else{h.out.textContent=q.err?T('Höhenwind über '+fA(Math.floor(r.cov/r.st)*r.st)+' liess sich nicht laden'):T('Lade Höhenwind bis FL250 …');return}}
  const L=hLine(m,main,c,m._kwH,F2);if(!L){h.out.textContent=T('Höhenvergleich: Daten fehlen');return}
  let pl='';try{pl=window.BWF&&window.BWF.placeTxt?String(window.BWF.placeTxt(L.e.lat,L.e.lon)||''):''}catch(e){}const hh=Math.floor(L.min/60),mm=String(Math.round(L.min%60)).padStart(2,'0'),es=s=>String(s).replace(/[&<>]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[x])),fD=k=>U()&&U().unit&&U().unit('dist')?U().fmt('dist',k):Math.round(k)+' km';
  h.out.innerHTML='<b>'+Math.round(L.km)+' km '+T('nach')+' '+es(T(B.rose(L.br)))+'</b> · '+hh+':'+mm+' h · Ø '+fW(L.km*1000/Math.max(60,L.min*60))+(pl?' · '+es(T(pl)):'')+(L.kurz?' · '+T('Windfeld endet hier'):'')+(L.why.length?' · <span class="kwh-w">'+T('Achtung')+': '+L.why.map(x=>es(T(x))).join(', ')+'</span>':'');
  m.ov.lines=m.ov.lines.concat([L]);m.ov.marks=(m.ov.marks||[]).concat([{lat:L.e.lat,lon:L.e.lon,label:fA(m._kwH)+' · '+hm(L.t0+L.min*60000),color:'#c2185b',kwf:1}])}
function hUi(m,box){const d=document.createElement('div');d.className='kwh';d.hidden=true;d.innerHTML='<div class="kwh-r"><b class="kwh-t">'+T('Höhe durchgehen')+'</b><output class="kwh-v"></output><button type="button" class="kwh-x" hidden>'+T('Aus')+'</button></div><div class="kwh-r"><button type="button" class="kwh-b" data-d="-1" aria-label="'+T('tiefer')+'">−</button><input type="range" aria-label="'+T('Höhe durchgehen')+'"><button type="button" class="kwh-b" data-d="1" aria-label="'+T('höher')+'">+</button></div><div class="kwh-o" aria-live="polite"></div>';
  if(!m.bar||!m.bar.before)return null;m.bar.before(d);const q=s=>d.querySelector(s),h={d,sl:q('input'),val:q('.kwh-v'),out:q('.kwh-o'),off:q('.kwh-x')};
  const see=()=>{const L=(m.ov.lines||[]).find(l=>l.kwh);if(!L)return;const b=m.bounds(),o=p=>p.lat<b.minLat||p.lat>b.maxLat||p.lon<b.minLon||p.lon>b.maxLon;if(L.pts.some(o)&&window.boundsOf){const M=(m.ov.lines||[]).find(l=>l.kw);m.fit(window.boundsOf(L.pts.concat(M?M.pts:[]),0.15,0.1))}};
  const set=(z,end)=>{m._kwH=z;onOverlay(m);if(end)see();m.draw()};h.sl.addEventListener('input',()=>set(+h.sl.value));h.sl.addEventListener('change',()=>set(+h.sl.value,true));
  d.querySelectorAll('.kwh-b').forEach(b=>b.addEventListener('click',()=>set(+h.sl.value+(+b.dataset.d)*(+h.sl.step||100),true)));h.off.addEventListener('click',()=>set(null));
  for(const ev of['pointerdown','mousedown','touchstart','wheel','dblclick','click'])d.addEventListener(ev,e=>e.stopPropagation());
  /* grosse Karte: der Regler zieht mit in die Karte und danach zurück an seinen Platz */
  m.onBig=on=>{if(on)m.host.appendChild(d);else m.bar.before(d)};return h}
/* Bei jedem setOverlay: alte Fächerlinien weg, bei «an» neu, Schalter nachführen */
function onOverlay(m){const ov=m.ov;if(!ov||!ov.lines)return;ov.lines=ov.lines.filter(l=>!l.kwf);if(ov.marks)ov.marks=ov.marks.filter(k=>!k.kwf);const ui=m._kwUi;
  const main=ov.lines.find(l=>l.kw);let c=null;try{c=m.kwFan?m.kwFan():null}catch(e){c=null}
  const ok=!!(main&&c&&c.F&&c.F.lats);
  if(ui){ui.box.hidden=!main;const has=!!m.kwFan;ui.lab.hidden=!has;ui.cb.disabled=!ok;ui.miss.hidden=!has||ok||!main;if(!ok)ui.cb.checked=false;if(main){const lg=legend();if(ui.leg.innerHTML!==lg)ui.leg.innerHTML=lg}}
  if(ok&&m._kwOn){const k=main;if(m._kwFanFor!==k){m._kwFanFor=k;m._kwFan=fanLines(m,main,c)}ov.lines=m._kwFan.concat(ov.lines)}
  else{m._kwFanFor=null;m._kwFan=null}
  if(ui&&ui.h){ui.h.d.hidden=!ok;if(ok)try{hShow(m,main,c)}catch(e){}}}
/* Schalter «Höhen vergleichen» und Legende unter einer Karte; get() → {F, idx, cloud, shear, levels?, maxMin?, zMax?} oder null (Daten fehlen).
   Ohne get (Region: dort zeigt der Höhenfächer die Höhen schon) nur die Legende. */
function attach(m,get){if(!m||m._kwUi)return;m.kwFan=get||null;const box=document.createElement('span');box.className='kwf';box.hidden=true;
  box.innerHTML='<label class="kwf-on"><input type="checkbox" data-kwfan="1"> '+T('Höhen vergleichen')+'</label><span class="note kwf-miss" hidden>'+T('Höhenvergleich: Daten fehlen')+'</span><span class="kwf-leg"></span>';
  if(m.bar)m.bar.insertBefore(box,m.bar.firstChild);const cb=box.querySelector('input');m._kwUi={box,cb,lab:box.querySelector('.kwf-on'),miss:box.querySelector('.kwf-miss'),leg:box.querySelector('.kwf-leg'),h:get?hUi(m,box):null};
  cb.addEventListener('change',()=>{m._kwOn=cb.checked;onOverlay(m);m.draw()})}
/* Legende (gleich in allen Reitern) */
function legend(){const t=th(),u=U()?U().unit('wind'):'km/h';return'<span class="kwleg">'+T('Pfeil = Wind auf Fahrthöhe')+': <b class="lyw l0">■</b> ≤ '+fWb(t.go/3.6)+' · <b class="lyw l1">■</b> ≤ '+fWb(t.no/3.6)+' · <b class="lyw l2">■</b> > '+fWb(t.no/3.6)+' '+u+'</span>'}

window.BWKW={marks,draw,hit,tip,onOverlay,attach,legend,FANCOL,COL,isa,levels};
})();
