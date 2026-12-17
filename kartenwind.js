/* Karte: Höhe und Richtung direkt auf der Trajektorie (Wunsch David 14.12.2026, wie die Schichten-Ansicht im Register «Höhenwind»).
   1. Entlang der gewählten Fahrt (Linie mit kw:1): in regelmässigen Abständen ein Windpfeil in Fahrtrichtung, gefärbt nach deinen Grenzwerten
      «Höhenwind» (dieselben Farben wie layers.js), dazu ein kurzes Schild «Zeit · Höhe · Richtung Stärke». Wind = Versatz der Fahrt zwischen
      den Rechenpunkten (der Ballon fährt mit dem Wind) – keine eigene Rechnung, keine Bewertung. Bei Enge fallen Schilder weg (Kollision wie
      alle Kartenbeschriftungen), Antippen eines Pfeils zeigt alles.
   2. «Höhen vergleichen» (Schalter unter der Karte, standardmässig aus): ab dem Startpunkt je Höhenschicht eine Trajektorie mit B.traj und dem
      Windfeld, das der Reiter schon geladen hat (kein Abruf). Farben wie der Höhenfächer in Region. Gesperrte Schichten (Wolken, Scherung,
      Luftraum nach den Regeln der App, soweit die Daten vorliegen) grau gestrichelt. Ohne Windfeld: Schalter aus, «Höhenvergleich: Daten fehlen».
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
  for(const l of(m.ov&&m.ov.lines)||[]){if(!l.kw)continue;const M=marks(l);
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

/* Bei jedem setOverlay: alte Fächerlinien weg, bei «an» neu, Schalter nachführen */
function onOverlay(m){const ov=m.ov;if(!ov||!ov.lines)return;ov.lines=ov.lines.filter(l=>!l.kwf);const ui=m._kwUi;
  const main=ov.lines.find(l=>l.kw);let c=null;try{c=m.kwFan?m.kwFan():null}catch(e){c=null}
  const ok=!!(main&&c&&c.F&&c.F.lats);
  if(ui){ui.box.hidden=!main;const has=!!m.kwFan;ui.lab.hidden=!has;ui.cb.disabled=!ok;ui.miss.hidden=!has||ok||!main;if(!ok)ui.cb.checked=false;if(main){const lg=legend();if(ui.leg.innerHTML!==lg)ui.leg.innerHTML=lg}}
  if(ok&&m._kwOn){const k=main;if(m._kwFanFor!==k){m._kwFanFor=k;m._kwFan=fanLines(m,main,c)}ov.lines=m._kwFan.concat(ov.lines)}
  else{m._kwFanFor=null;m._kwFan=null}}
/* Schalter «Höhen vergleichen» und Legende unter einer Karte; get() → {F, idx, cloud, shear, levels?, maxMin?, zMax?} oder null (Daten fehlen).
   Ohne get (Region: dort zeigt der Höhenfächer die Höhen schon) nur die Legende. */
function attach(m,get){if(!m||m._kwUi)return;m.kwFan=get||null;const box=document.createElement('span');box.className='kwf';box.hidden=true;
  box.innerHTML='<label class="kwf-on"><input type="checkbox" data-kwfan="1"> '+T('Höhen vergleichen')+'</label><span class="note kwf-miss" hidden>'+T('Höhenvergleich: Daten fehlen')+'</span><span class="kwf-leg"></span>';
  if(m.bar)m.bar.insertBefore(box,m.bar.firstChild);const cb=box.querySelector('input');m._kwUi={box,cb,lab:box.querySelector('.kwf-on'),miss:box.querySelector('.kwf-miss'),leg:box.querySelector('.kwf-leg')};
  cb.addEventListener('change',()=>{m._kwOn=cb.checked;onOverlay(m);m.draw()})}
/* Legende (gleich in allen Reitern) */
function legend(){const t=th(),u=U()?U().unit('wind'):'km/h';return'<span class="kwleg">'+T('Pfeil = Wind auf Fahrthöhe')+': <b class="lyw l0">■</b> ≤ '+fWb(t.go/3.6)+' · <b class="lyw l1">■</b> ≤ '+fWb(t.no/3.6)+' · <b class="lyw l2">■</b> > '+fWb(t.no/3.6)+' '+u+'</span>'}

window.BWKW={marks,draw,hit,tip,onOverlay,attach,legend,FANCOL,COL,isa,levels};
})();
