/* Fahrt anpassen (Alpenüberquerung, Weitfahrt, Eco Flight, Gasballon): nach der Berechnung Höhe und Dauer mit Schiebereglern ändern
   und die Fahrthöhen je Zeitabschnitt (15 min, bei langen Gasfahrten gröber) im Vertikalprofil verstellen – einzeln, als Bereich von … bis …
   oder durch Ziehen im Profil. Jede Änderung rechnet die Bahn im selben Windfeld neu (Steigen/Sinken begrenzt, Abstieg am Ende) und prüft
   die Überhöhung über dem Gelände (Gelände-Hülle + Überhöhung nach Gipfelwind, wie die Planung), Lufträume, Wolken und Sonnenuntergang.
   Die angepasste Bahn erscheint gestrichelt auf der Karte; «Übernehmen» ersetzt die gezeigte Fahrt. Hängt in renderGasDetail (far.js) ein. */
(function(root){
'use strict';
const B=root.B,W=root.BW,BF=()=>root.BWF,SET=()=>W.SET,esc=W.esc,fHM=W.fHM,fDH=W.fDH,hm=W.hm,FT=0.3048,UP=2.0,DN=2.5;
const $=s=>document.querySelector(s),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),r50=v=>Math.round(v/50)*50;
const ED={};
const SLOT=(durH)=>durH<=10?15:durH<=24?30:durH<=48?60:120;
const altOf=q=>q.alt!=null?q.alt:(q.ft||0)*FT;
const mapOf=sel=>{const w=root.BW;return({'#w-detail':w.mapW,'#g-detail':w.mapG,'#a-detail':w.mapA,'#e-detail2':w.mapE})[sel]};

/* Höhe je Zeitabschnitt aus der gerechneten Bahn: Mittel über den Abschnitt, auf 50 m gerundet */
function planFrom(path,slotMin){
  const p=path.filter(q=>!q.desc);const P=p.length>1?p:path,t0=P[0].t,tF=P[P.length-1].t,slot=slotMin*60000,n=Math.max(1,Math.ceil((tF-t0)/slot-0.02));
  const at=t=>{if(t<=P[0].t)return altOf(P[0]);for(let i=1;i<P.length;i++)if(P[i].t>=t){const a=P[i-1],b=P[i],f=(t-a.t)/Math.max(1,b.t-a.t);return altOf(a)+(altOf(b)-altOf(a))*f}return altOf(P[P.length-1])};
  const alts=[];for(let i=0;i<n;i++){let s=0,c=0;for(let k=0;k<5;k++){s+=at(t0+(i+(k+0.5)/5)*slot);c++}alts.push(r50(s/c))}
  return{t0,slot,alts,start:{lat:P[0].lat,lon:P[0].lon,elev:B.elev(P[0].lat,P[0].lon,false)||Math.min(altOf(P[0]),600)}};
}
/* Bahn im Windfeld nachfahren: Höhe strebt der Soll-Höhe des Abschnitts zu (Steigen 2 m/s, Sinken 2,5 m/s), am Ende Abstieg mit Wind */
function fly(F,plan,o){
  o=o||{};const dt=150,t0=plan.t0,slot=plan.slot,n=plan.alts.length,tEnd=plan.end>t0?Math.min(plan.end,t0+n*slot):t0+n*slot/* plan.end: Fahrzeit der Vorlage genau halten (setAll) statt auf ganze Abschnitte zu runden */,up=o.up||UP,dn=o.dn||DN;
  /* o.wind: Windfunktion statt des Rechenfelds – für Höhen über dessen oberster Druckfläche (far.js windAbove), sonst hält B.windF dort den obersten Wert fest */
  const WF=o.wind||((a,b,z,t)=>B.windF(F,a,b,z,t));
  let lat=plan.start.lat,lon=plan.start.lon,t=t0,z=plan.start.elev+10,out=false,k=0;const pts=[{lat,lon,t,alt:z}];
  while(t<tEnd-1){const step=Math.min(dt,(tEnd-t)/1000),i=Math.min(n-1,Math.floor((t-t0)/slot)),tg=plan.alts[i];
    z+=clamp(tg-z,-dn*step,up*step);
    const w1=WF(lat,lon,z,t),m=B.advance(lat,lon,w1[0],w1[1],step/2),w2=WF(m[0],m[1],z,t+step*500),p=B.advance(lat,lon,w2[0],w2[1],step);
    if(B.fieldOutside(F,p[0],p[1])){out=true;break}
    lat=p[0];lon=p[1];t+=step*1000;k++;if(k%2===0)pts.push({lat,lon,t,alt:z})}
  if(pts[pts.length-1].t!==t)pts.push({lat,lon,t,alt:z});
  const tFlight=t;
  /* Abstieg: Wind der jeweiligen Höhe, bis Boden */
  let guard=0;
  while(guard++<400){const g=B.elev(lat,lon,false)||0;if(z<=g+3)break;const step=60,w1=WF(lat,lon,z,t),p=B.advance(lat,lon,w1[0],w1[1],step);
    if(B.fieldOutside(F,p[0],p[1]))break;lat=p[0];lon=p[1];t+=step*1000;z=Math.max(B.elev(lat,lon,false)||0,z-dn*step);pts.push({lat,lon,t,alt:z,desc:true})}
  const g=B.elev(lat,lon,false)||0;if(!pts[pts.length-1].desc||pts[pts.length-1].alt>g+3)pts.push({lat,lon,t:t+Math.max(30000,(z-g)/dn*1000),alt:g,desc:true});
  for(let i=0;i<pts.length;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],s=(b.t-a.t)/1000||1;pts[i].u=(b.lon-a.lon)*111320*Math.cos(pts[i].lat*Math.PI/180)/s;pts[i].v=(b.lat-a.lat)*111320/s;pts[i].ft=pts[i].alt/FT}
  return{pts,out,tFlight,end:pts[pts.length-1]};
}
/* Prüfung je Abschnitt: Überhöhung (Gelände-Hülle + max(Mindest-Überhöhung, Gipfelwind × wk)), Luftraum, Wolken, Höhenlimit */
/* flaches Gelände (Ebene): die Planung verlangt dort nur die Mindest-Überhöhung über Grund, nicht die Gelände-Hülle */
function isFlat(lat,lon,g){const A=(SET()&&SET().A)||{},pl=root.BWA&&root.BWA.A&&root.BWA.A.plain;return pl&&pl.isFlat?!!pl.isFlat(lat,lon):g<=(A.flatMax!=null?A.flatMax:600)}
function check(F,plan,res,o){
  o=o||{};const A=SET().A||{},clr=o.clr!=null?o.clr:(A.clr!=null?A.clr:300),wk=o.wk!=null?o.wk:(A.wk!=null?A.wk:15),cov=(SET().cloud&&SET().cloud.cov)||60,margin=A.margin!=null?A.margin:2,n=plan.alts.length,out=[];
  for(let i=0;i<n;i++)out.push({i,t0:plan.t0+i*plan.slot,alt:plan.alts[i],lv:0,txt:[],need:null,margin:null,tw:0,rq:0,tm:0});
  for(const p of res.pts){if(p.desc)continue;const i=Math.min(n-1,Math.floor((p.t-plan.t0)/plan.slot)),o2=out[i],g=B.elev(p.lat,p.lon,false)||0,tm=Math.max(g,B.terrMax?(B.terrMax(p.lat,p.lon)||g):g);
    const early=p.t-plan.t0<30*60000;let lv=0,need,rq=clr,tw=0;
    if(early){need=g+10;if(p.alt<g-20)lv=2}
    else if(isFlat(p.lat,p.lon,g)){need=g+clr;rq=clr;if(p.alt<need&&!(res.tFlight&&p.t>res.tFlight-30*60000))lv=2}
    else{const ws=B.windF(F,p.lat,p.lon,tm,p.t);tw=Math.hypot(ws[0],ws[1])*3.6;rq=Math.min(1500,Math.max(clr,tw*wk));need=tm+rq;if(p.alt<tm+clr)lv=2;else if(p.alt<need)lv=1}
    const mg=p.alt-need;if(o2.margin==null||mg<o2.margin){o2.margin=mg;o2.need=need;o2.tw=tw;o2.rq=rq;o2.tm=tm;o2.gnd=g}
    if(lv>o2.lv)o2.lv=lv;
    if(o.idx&&p.t-plan.t0>=30*60000){const h=B.zoneHit(o.idx,p.lat,p.lon,p.alt-100,p.alt+100,g,margin,F,p.t);if(h.hard){o2.lv=2;if(!o2.air)o2.txt.push('Sperrzone '+h.hard.n);o2.air=1}else if(h.warn.length){o2.lv=Math.max(o2.lv,1);if(!o2.air)o2.txt.push('Freigabezone '+h.warn[0].n);o2.air=1}}
    if(F.cl&&B.cloudF(F,p.lat,p.lon,p.alt,p.t)>=cov&&!o2.cloud){o2.cloud=1;o2.lv=Math.max(o2.lv,1);o2.txt.push('in Wolken')}}
  for(const c of out){
    if(c.margin!=null&&c.margin<0)c.txt.unshift('Überhöhung zu gering: '+Math.max(0,Math.round(c.alt-c.tm))+' m über Gelände-Hülle, verlangt '+Math.round(c.rq)+' m'+(c.tw>=1?' (Gipfelwind '+Math.round(c.tw)+' km/h)':''));
    if(o.ceil&&c.alt>o.ceil){c.lv=Math.max(c.lv,1);c.txt.push('über dem eingestellten Limit '+Math.round(o.ceil)+' m')}
    c.txt=c.txt.filter(Boolean)}
  return out;
}
/* Höhenregler: Plateau (höchste Abschnitte) auf neue Maximalhöhe setzen, alles darüber begrenzen */
function capPlan(base,C){const mx=Math.max(...base);return base.map(a=>a>=mx-150?C:Math.min(a,C))}
/* Dauerregler: Abschnitte kürzen oder mit der letzten Höhe verlängern */
function resize(alts,n){if(n<=alts.length)return alts.slice(0,Math.max(1,n));const o=alts.slice(),l=o[o.length-1];while(o.length<n)o.push(l);return o}

function section(r,F,sel,o){
  o=o||{};if(!r||!r.path||r.path.length<4||!F)return'';
  const id='ed-'+sel.slice(1),durH=(r.path[r.path.length-1].t-r.t0)/36e5,slotMin=SLOT(durH),plan=planFrom(r.path,slotMin),n0=plan.alts.length;
  const st=ED[sel]={sel,id,r,F,idx:o.idx,ceil:o.ceil||null,wx:o.wx||null,air:o.air||[],slotMin,plan,orig:{alts:plan.alts.slice(),n:n0},base:plan.alts.slice(),mode:false,from:0,to:0,cap:Math.max(...plan.alts),origCap:Math.max(...plan.alts),res:null,chk:null,geo:null,topFt:0};
  const hMax=Math.max(1,Math.min((F.tv1-plan.t0)/36e5,durH>24?96:16));st.hMax=hMax;recompute(st);
  return rtHtml(r,sel)+'<h3>Vertikalprofil</h3><div class="edbox" id="'+id+'"><div class="row" style="margin:2px 0 6px;align-items:center;gap:8px"><button type="button" data-edmode class="pri" aria-pressed="false">Fahrt bearbeiten</button><span class="note" id="'+id+'-hint">Wolken, Wind, Lufträume, Orte und Berge entlang der Fahrt.</span></div>'+
    '<div class="edctl" id="'+id+'-ctl" hidden><div class="note">Gelbe Punkte = Soll-Höhe je Abschnitt: ziehen, oder antippen (Shift = Bereich) und unten mit den Knöpfen ändern. Die Bahn wird im selben Windfeld neu gerechnet und auf der Karte gestrichelt gezeigt.</div>'+
    '<div class="grid2" style="margin:6px 0"><label>Maximale Höhe: <b id="'+id+'-hv"></b><input type="range" data-edh min="600" max="7000" step="100" value="'+Math.min(7000,Math.max(600,Math.round(st.cap/100)*100))+'"></label>'+
    '<label>Fahrzeit: <b id="'+id+'-dv"></b><input type="range" data-edd min="0.5" max="'+hMax.toFixed(2)+'" step="'+(slotMin<=15?0.25:slotMin/60)+'" value="'+(n0*slotMin/60).toFixed(2)+'"></label></div></div>'+
    (o.xl||'')+'<div id="'+id+'-chart" class="chartx xlwrap'+(o.xlc||'')+'">'+profile(st)+'</div>'+
    '<div class="edctl" id="'+id+'-ctl2" hidden><div class="note" id="'+id+'-sel"></div><div class="row" style="margin:6px 0;flex-wrap:wrap;gap:6px;align-items:center"><label>Abschnitt von <select data-edfrom></select></label><label>bis <select data-edto></select></label>'+
    [-300,-100,100,300].map(d=>'<button type="button" data-edstep="'+d+'">'+(d>0?'+':'−')+Math.abs(d)+' m</button>').join('')+'<label>setzen auf <input type="number" data-edset data-u="m" step="50" style="width:90px" placeholder="m"></label><button type="button" data-edreset>Zurücksetzen</button></div>'+
    '<details class="more" data-open="edTab"'+(W.ST&&W.ST.open&&W.ST.open.edTab?' open':'')+'><summary>Höhen je Abschnitt (Tabelle)</summary><div id="'+id+'-tab" class="tw"></div></details></div>'+
    '<div id="'+id+'-res"></div></div>';
}
/* Startzeit ändern (Wunsch David 13.12.): − 30 / + 30 min oder Uhrzeit (Zeitzone des Startplatzes, wie angezeigt); die Fahrt wird mit allen Prüfungen neu gerechnet
   (BWF.RT je Reiter, nicht im Gasballon). Angepasste Fahrt: Kennzeichen und «Zurücksetzen». */
function rtHtml(r,sel){const F=BF(),x=r&&r.src;if(!F||!F.RT||!F.RT[sel]||!x||x.t0==null)return'';const v=fHM(x.t0),b='<button type="button" onclick="BWED.rt(\''+sel+'\',this)" data-rt=';
  return'<div class="row rtime" style="margin:2px 0 8px;align-items:center;gap:6px;flex-wrap:wrap"><b>Startzeit</b>'+b+'"-30">−30 min</button><input type="time" data-rtv="'+v+'" value="'+v+'" aria-label="Startzeit" style="width:110px">'+b+'"30">+30 min</button>'+b+'"set">Neu rechnen</button>'+
    (x.adjOf?'<span class="chip l1">angepasst</span><span class="note">vorher Start '+fHM(x.adjOf.t0)+'</span>'+b+'"reset">Zurücksetzen</button>':'')+'</div>'}
async function rt(sel,el){const F=BF(),R=F&&F.RT&&F.RT[sel],st=ED[sel],x=st&&st.r&&st.r.src;if(!R||!x)return;const k=el.dataset.rt,box=el.closest('.rtime');
  if(k==='reset')return R.reset(x);let d=+k;if(k==='set'){const i=box.querySelector('[data-rtv]'),m=s=>+s.slice(0,2)*60+ +s.slice(3,5);if(!/^\d\d:\d\d/.test(i.value||''))return;d=m(i.value)-m(i.dataset.rtv);if(d>720)d-=1440;if(d<=-720)d+=1440}
  if(!d)return;box.querySelectorAll('button,input').forEach(b=>b.disabled=true);el.textContent='Rechne …';await R.go(x,x.t0+d*60000)}
const changedOf=st=>st.plan.alts.length!==st.orig.n||st.plan.alts.some((a,i)=>a!==st.orig.alts[i]);

function recompute(st){
  const plan=st.plan;
  /* unverändert: die geplante Bahn selbst prüfen (nicht ihre Nachbildung aus den gemittelten Abschnittshöhen) */
  if(!changedOf(st)){const pts=st.r.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:altOf(q),ft:altOf(q)/FT,u:q.u,v:q.v,desc:q.desc})),fl=pts.filter(q=>!q.desc);
    st.res={pts,out:false,tFlight:(fl[fl.length-1]||pts[pts.length-1]).t,end:pts[pts.length-1]}}
  else st.res=fly(st.F,plan,st.wind?{wind:st.wind}:null);
  st.chk=check(st.F,plan,st.res,{idx:st.idx,ceil:st.ceil});
}
function pathOut(st){return st.res.pts.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt,ft:p.alt/FT,u:p.u,v:p.v,desc:p.desc}))}
function stats(st){
  const r=st.r,res=st.res,p0=r.path[0],e=res.end,eo=r.path[r.path.length-1],km=(a,b)=>B.dist(a.lat,a.lon,b.lat,b.lon);
  const gas=r.kind==='gas',dist=gas&&B.distG?B.distG(p0.lat,p0.lon,e.lat,e.lon):km(p0,e);
  return{dist,dur:e.t-st.plan.t0,max:Math.max(...res.pts.map(q=>q.alt)),shift:km(e,eo),end:e,odist:r.dist!=null?r.dist:km(p0,eo),odur:eo.t-r.t0,omax:Math.max(...r.path.map(q=>altOf(q)))};
}
const COL=['#18864b','#b97a00','#cf2e22'],ALTC='#7a3fb5';
/* Ebene über dem Vertikalprofil (far.js profSvg): Auswahl, Soll-Höhen je Abschnitt, ursprüngliche Planung, verlangte Mindesthöhe, Limit, Alternative */
function layer(st,G){
  st.geo=G;const p=st.plan,n=p.alts.length,chk=st.chk,sl=p.slot,{X,Y,Tp,ph,L,Wd}=G,hx=i=>X((i*sl)/36e5),yA=m=>Y(m/FT),ed=st.mode;let s='<g data-edlayer="1">';
  if(ed){const a=Math.min(st.from,st.to),b=Math.max(st.from,st.to);
    s+='<rect x="'+hx(a).toFixed(1)+'" y="'+Tp+'" width="'+(hx(b+1)-hx(a)).toFixed(1)+'" height="'+ph+'" fill="#ffd23f" fill-opacity=".18" stroke="#e0a800" stroke-opacity=".6" pointer-events="none"/>';
    const o0=st.orig.alts;let od='';for(let i=0;i<o0.length;i++)od+=(i?'L':'M')+hx(i).toFixed(1)+','+yA(o0[i]).toFixed(1)+' L'+hx(i+1).toFixed(1)+','+yA(o0[i]).toFixed(1)+' ';
    s+='<path d="'+od+'" fill="none" stroke="#5b6573" stroke-width="1.6" stroke-dasharray="3 3" pointer-events="none"><title>ursprüngliche Planung</title></path>';
    let rq='';for(let i=0;i<n;i++){const c=chk[i];if(c.need!=null&&i*sl>=30*60000)rq+=(rq?'L':'M')+hx(i).toFixed(1)+','+yA(c.need).toFixed(1)+' L'+hx(i+1).toFixed(1)+','+yA(c.need).toFixed(1)+' '}
    if(rq)s+='<path d="'+rq+'" fill="none" stroke="#cf2e22" stroke-width="1.6" stroke-dasharray="4 3" pointer-events="none"><title>verlangte Mindesthöhe (Gelände-Hülle + Überhöhung)</title></path>'}
  if(st.ceil)s+='<line x1="'+L+'" x2="'+(Wd-G.Rm)+'" y1="'+yA(st.ceil)+'" y2="'+yA(st.ceil)+'" stroke="#cf2e22" stroke-dasharray="6 4" pointer-events="none"/><text x="'+(Wd-G.Rm-3)+'" y="'+(yA(st.ceil)-3)+'" text-anchor="end" font-size="10" fill="#cf2e22">Limit '+Math.round(st.ceil)+' m</text>';
  const al=st.r.src&&st.r.src.alt;if(al&&al.path&&al.path.length>1){const tE=st.r.path[st.r.path.length-1].t,q=al.path.filter(x=>x.t<=tE+1);if(q.length>1)s+='<path d="'+q.map((x,i)=>(i?'L':'M')+X((x.t-p.t0)/36e5).toFixed(1)+','+yA(x.alt).toFixed(1)).join(' ')+'" fill="none" stroke="'+ALTC+'" stroke-width="2" stroke-dasharray="6 5" pointer-events="none"><title>Alternative mit max. '+al.ceil+' m</title></path>'}
  /* Warnzeichen wie im Flugplaner: Abschnitt mit zu geringer Überhöhung, Luftraum oder Wolken */
  /* Abstand zum Höhenschild (profPills, ±10 px um die Höhe): Dreieck endet 8 px darüber – keine Überlappung */
  for(let i=0;i<n;i++){const c=chk[i];if(!c.lv)continue;const x=hx(i+0.5),y=Math.max(Tp+10,yA(c.alt)-25);
    s+='<g data-tip="'+esc('<b>'+fHM(c.t0)+' · '+c.alt+' m</b><br>'+(c.txt.join('; ')||'Warnung'))+'"><path d="M'+x.toFixed(1)+' '+(y-9).toFixed(1)+' l9 16 h-18 z" fill="'+(c.lv>1?'#cf2e22':'#f2c200')+'" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/><text x="'+x.toFixed(1)+'" y="'+(y+4.5).toFixed(1)+'" text-anchor="middle" font-size="11" font-weight="800" fill="'+(c.lv>1?'#fff':'#1b2733')+'" pointer-events="none">!</text></g>'}
  if(st.cor&&ed){const k=st.cor,a=k.a;let up='',dn='';for(let i=a;i<n;i++){up+=(up?'L':'M')+hx(i).toFixed(1)+','+yA(k.hi[i]).toFixed(1)+' L'+hx(i+1).toFixed(1)+','+yA(k.hi[i]).toFixed(1)+' ';dn=' L'+hx(i+1).toFixed(1)+','+yA(k.lo[i]).toFixed(1)+' L'+hx(i).toFixed(1)+','+yA(k.lo[i]).toFixed(1)+dn}
    s+='<path d="'+up+dn+' Z" fill="#18864b" fill-opacity=".16" stroke="#18864b" stroke-width="1.4" stroke-dasharray="5 3" pointer-events="none"><title>Korridor: so hoch und tief ist die Fahrt ab hier fahrbar</title></path><line x1="'+hx(a).toFixed(1)+'" x2="'+hx(a).toFixed(1)+'" y1="'+Tp+'" y2="'+(Tp+ph)+'" stroke="#18864b" stroke-width="1.4" pointer-events="none"/><text x="'+(hx(a)+5).toFixed(1)+'" y="'+Math.max(Tp+12,yA(k.hi[a])-5).toFixed(1)+'" font-size="11" font-weight="700" fill="#126b3b" stroke="#fff" stroke-width="3" paint-order="stroke" pointer-events="none">Korridor ab '+fHM(st.plan.t0+a*sl)+': '+k.lo[a]+'–'+k.hi[a]+' m</text>'}
  if(st.res&&st.res.pts&&st.res.pts.length>1)s+='<path data-routehit="1" d="'+st.res.pts.map((q,i)=>(i?'L':'M')+X((q.t-p.t0)/36e5).toFixed(1)+','+yA(q.alt).toFixed(1)).join(' ')+'" fill="none" stroke="transparent" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" pointer-events="stroke" style="cursor:grab"><title>Fahrweg anfassen und senkrecht ziehen: ab hier ändert sich die Höhe</title></path>';
  if(ed){
    for(let i=0;i<n;i++){const c=chk[i],x0=hx(i),x1=hx(i+1);
      s+='<line x1="'+x0.toFixed(1)+'" x2="'+x1.toFixed(1)+'" y1="'+yA(c.alt).toFixed(1)+'" y2="'+yA(c.alt).toFixed(1)+'" stroke="'+COL[c.lv]+'" stroke-width="3" opacity=".55" pointer-events="none"/>';
      if(i)s+='<line x1="'+x0.toFixed(1)+'" x2="'+x0.toFixed(1)+'" y1="'+yA(p.alts[i-1]).toFixed(1)+'" y2="'+yA(c.alt).toFixed(1)+'" stroke="'+COL[c.lv]+'" stroke-width="1.4" opacity=".5" pointer-events="none"/>'}
    for(let i=0;i<n;i++){const c=chk[i],sel=i>=Math.min(st.from,st.to)&&i<=Math.max(st.from,st.to);
      s+='<circle data-handle="'+i+'" cx="'+hx(i+0.5).toFixed(1)+'" cy="'+yA(c.alt).toFixed(1)+'" r="'+(sel?8.5:7)+'" fill="#ffd23f" stroke="'+(sel?'#1b2733':'#fff')+'" stroke-width="2"><title>'+fHM(c.t0)+' · '+c.alt+' m</title></circle>'}}
  return s+'</g>';
}
/* Das Vertikalprofil der (angepassten) Fahrt: dasselbe Profil wie sonst, mit Bearbeitungsebene */
function profile(st){
  const BFx=BF(),first=!changedOf(st),pts=first?null:pathOut(st),e=first?null:pts[pts.length-1],
    cur=first?Object.assign({},st.r):Object.assign({},st.r,{path:pts,t0:st.plan.t0,land:{lat:e.lat,lon:e.lon,t:e.t}});
  const mxFt=Math.max(...cur.path.map(q=>q.ft!=null?q.ft:altOf(q)/FT),...st.plan.alts.map(a=>a/FT),...st.orig.alts.map(a=>a/FT));
  st.topFt=Math.max(st.topFt||0,Math.ceil((mxFt+2000)/1000)*1000);cur.topFt=st.topFt;
  let air=st.air;if(!first)try{air=BFx.airAlong(cur)}catch(x){air=[]}
  const LY=G=>layer(st,G);LY.edit=st.mode;
  return BFx.profSvg(cur,st.wx,air||[],LY)+'<div class="note">Violette Linie = Fahrweg mit Höhe, Dreieck = Warnung (Überhöhung, Luftraum, Wolken)'+(st.mode?', gelbe Punkte = Soll-Höhe je '+Math.round(st.plan.slot/60000)+' min (grün in Ordnung, gelb knapp, rot zu tief), grau gestrichelt = ursprüngliche Planung, rot gestrichelt = verlangte Mindesthöhe':'')+(st.r.src&&st.r.src.alt?', violett gestrichelt = Alternative mit max. '+st.r.src.alt.ceil+' m':'')+'. Gelände, Orte und Berge entlang der Fahrt, unten Zeit und Kilometer.</div>';
}
function tabHtml(st){
  const p=st.plan,chk=st.chk;
  return'<table><tr><th></th><th>Zeit</th><th>Höhe (m)</th><th>Gelände-Hülle</th><th>verlangt</th><th>Überhöhung</th><th>Hinweis</th></tr>'+chk.map((c,i)=>'<tr'+(i>=Math.min(st.from,st.to)&&i<=Math.max(st.from,st.to)?' class="sel"':'')+'><td>'+W.lamp(c.lv)+'</td><td>'+fHM(c.t0)+'</td><td><input type="number" data-edz="'+i+'" step="50" value="'+c.alt+'" style="width:90px"></td><td>'+(c.margin==null?'–':Math.round(c.tm)+' m')+'</td><td>'+(c.margin==null?'–':Math.round(c.need)+' m')+'</td><td>'+(c.margin==null?'–':(c.margin>=0?'+':'−')+Math.abs(Math.round(c.margin))+' m')+'</td><td class="note">'+esc(c.txt.join('; '))+'</td></tr>').join('')+'</table>';
}
function resHtml(st){
  const s=stats(st),chk=st.chk,w2=chk.filter(c=>c.lv===2),w1=chk.filter(c=>c.lv===1),d=(a,b,u,dg)=>{const v=a-b;return Math.abs(v)<0.5*(dg||1)?'±0':(v>0?'+':'−')+Math.abs(v).toFixed(dg?1:0)+u};
  const ss=B.sunTimes(s.end.t,s.end.lat,s.end.lon).set,late=s.end.t>ss,out=st.res.out;
  const lv=w2.length||late?2:w1.length||out?1:0;
  const msgs=[];
  if(w2.length)msgs.push('<b>'+w2.length+' Abschnitt'+(w2.length>1?'e':'')+' kritisch</b>: '+esc((w2[0].txt[0]||'zu tief'))+' (ab '+fHM(w2[0].t0)+')');
  if(w1.length)msgs.push(w1.length+' Abschnitt'+(w1.length>1?'e':'')+' mit Warnung: '+esc((w1[0].txt[0]||'knapp'))+' (ab '+fHM(w1[0].t0)+')');
  if(late)msgs.push('Landung nach Sonnenuntergang ('+fHM(ss)+')');
  if(out)msgs.push('Die Bahn verlässt das Windfeld und endet dort.');
  const changed=st.plan.alts.length!==st.orig.n||st.plan.alts.some((a,i)=>a!==st.orig.alts[i]);
  return'<div class="box l'+lv+'"><b>'+(changed?'Angepasste Fahrt':'Fahrt unverändert')+':</b> '+Math.round(s.dist)+' km ('+d(s.dist,s.odist,' km')+'), Fahrzeit '+hm(s.dur)+' ('+(s.dur>=s.odur?'+':'−')+hm(Math.abs(s.dur-s.odur))+'), höchster Punkt '+Math.round(s.max)+' m ('+d(s.max,s.omax,' m')+'), Landung '+fHM(s.end.t)+(BF()&&BF().placeAt?' '+esc(BF().placeAt(s.end.lat,s.end.lon)):'')+(s.shift>1?' – Landeort '+Math.round(s.shift)+' km vom ursprünglichen entfernt':'')+
    (msgs.length?'<br>'+msgs.join('<br>'):'<br>Überhöhung über dem Gelände auf der ganzen Strecke eingehalten.')+'</div>'+
    '<div class="row" style="margin:6px 0"><button class="pri" type="button" data-edapply'+(changed?'':' disabled')+'>Übernehmen: Fahrt, Karte und Profil aktualisieren</button><span class="note">Der gestrichelte violette Weg auf der Karte ist die angepasste Bahn.</span></div>';
}
function overlay(st){
  const M=mapOf(st.sel);if(!M||!M.ov)return;const ov=M.ov,pts=pathOut(st),e=pts[pts.length-1],changed=changedOf(st);
  M.setOverlay({lines:(ov.lines||[]).filter(l=>!l.ed).concat(st.mode&&st.fan?st.fan:[]).concat(changed?[{pts,color:'#7a3fb5',width:3,dash:[7,5],label:'angepasst',ed:1}]:[]),marks:(ov.marks||[]).filter(q=>!q.ed).concat(st.mode&&st.fan?st.fan.filter(l=>l.end.ext).map(l=>({lat:l.end.lat,lon:l.end.lon,label:'Landung '+(l.end.q?'hoch':'tief')+' '+fHM(l.end.t),color:'#18864b',kind:'land',ed:1})):[]).concat(changed?[{lat:e.lat,lon:e.lon,label:'Landung (angepasst) '+fHM(e.t),color:'#7a3fb5',kind:'land',ed:1}]:[])},null);
}
function draw(st){
  if(!st.mode){st.cor=null;st.fan=null}
  const c=$('#'+st.id+'-chart'),t=$('#'+st.id+'-tab'),r=$('#'+st.id+'-res');if(!c)return;
  c.innerHTML=profile(st);if(t)t.innerHTML=tabHtml(st);if(r)r.innerHTML=resHtml(st);
  const hv=$('#'+st.id+'-hv'),dv=$('#'+st.id+'-dv');if(hv)hv.textContent=Math.round(Math.max(...st.plan.alts))+' m';if(dv)dv.textContent=hm(st.plan.alts.length*st.plan.slot);
  const fr=$('#'+st.id+' [data-edfrom]'),to=$('#'+st.id+' [data-edto]'),opt=st.plan.alts.map((_,i)=>'<option value="'+i+'">'+fHM(st.plan.t0+i*st.plan.slot)+'</option>').join('');
  if(fr){fr.innerHTML=opt;fr.value=String(st.from)}if(to){to.innerHTML=opt;to.value=String(st.to)}
  const m=$('#'+st.id+' [data-edmode]'),c1=$('#'+st.id+'-ctl'),c2=$('#'+st.id+'-ctl2'),hint=$('#'+st.id+'-hint');
  if(m){m.textContent=st.mode?'Bearbeiten beenden':'Fahrt bearbeiten';m.setAttribute&&m.setAttribute('aria-pressed',st.mode?'true':'false')}if(c1)c1.hidden=!st.mode;if(c2)c2.hidden=!st.mode;if(hint)hint.hidden=st.mode;
  const si=$('#'+st.id+'-sel');if(si&&st.chk){const a=Math.min(st.from,st.to),b=Math.max(st.from,st.to),c=st.chk[a];si.textContent=a===b?'Abschnitt '+fHM(c.t0)+': '+c.alt+' m'+(c.margin!=null?' · Gelände-Hülle '+Math.round(c.tm)+' m, verlangt '+Math.round(c.need)+' m, Überhöhung '+(c.margin>=0?'+':'−')+Math.abs(Math.round(c.margin))+' m':'')+(c.txt.length?' · '+c.txt.join('; '):''):'Abschnitte '+fHM(c.t0)+' bis '+fHM(st.chk[b].t0+st.plan.slot)+' gewählt'}
  overlay(st);
}
function refresh(st){recompute(st);draw(st)}
/* Korridor ab Abschnitt a: je Abschnitt untere Grenze = verlangte Mindesthöhe (Überhöhung), obere Grenze = höchste Höhe ohne Sperrzone, höchstens 7000 m */
const ceil50=v=>Math.ceil(v/50)*50;
function corridor(st,a){const n=st.plan.alts.length,sl=st.plan.slot,t0=st.plan.t0,A=SET().A||{},mg=A.margin!=null?A.margin:2,TOP=7000,lo=[],hi=[];
  for(let i=0;i<n;i++){const c=st.chk[i],pts=(st.res.pts||[]).filter(p=>!p.desc&&Math.min(n-1,Math.floor((p.t-t0)/sl))===i);
    const l=i<a?st.plan.alts[i]:clamp(ceil50(c&&c.need!=null?c.need:100),100,TOP);let h=TOP;
    if(i>=a&&st.idx&&B.zoneHit&&pts.length){h=l;for(let z=Math.max(l,50);z<=TOP;z+=100){let bad=false;for(const p of pts){const g=B.elev(p.lat,p.lon,false)||0,r=B.zoneHit(st.idx,p.lat,p.lon,z-100,z+100,g,mg,st.F,p.t);if(r.hard){bad=true;break}}if(bad)break;h=z}}
    lo.push(i<a?st.plan.alts[i]:l);hi.push(i<a?st.plan.alts[i]:Math.max(l,h))}
  return{a,lo,hi}}
/* nach dem Loslassen: Abschnitte, die jetzt zu tief sind (die Bahn hat sich verschoben), auf die verlangte Höhe heben, bis alles fahrbar ist */
/* Korridor auf der Karte: Bahnen für gleichmässig verteilte Höhen zwischen Untergrenze und Obergrenze ab dem Klickpunkt, gerechnet im selben Windfeld
   (so sieht man, wohin die Fahrt je nach Höhe führt – tiefster und höchster Fall hervorgehoben) */
function fanOf(st,a){const k=st.cor;if(!k)return[];const out=[],N=5;
  for(let q=0;q<N;q++){const t=q/(N-1),alts=st.plan.alts.map((v,j)=>j<a?v:clamp(r50(k.lo[j]+(k.hi[j]-k.lo[j])*t),100,9000)),res=fly(st.F,Object.assign({},st.plan,{alts})),pts=res.pts.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt})),e=pts[pts.length-1],ext=q===0||q===N-1;
    out.push({pts,color:ext?'#18864b':'#6fbf8e',width:ext?3:1.6,dash:ext?[2,0]:[5,4],label:q===0?'tiefster Korridor':q===N-1?'höchster Korridor':'',ed:1,fan:1,end:{lat:e.lat,lon:e.lon,t:e.t,ext,q}})}
  return out}
function fixup(st,a){for(let k=0;k<4;k++){let ch=false;st.chk.forEach((c,i)=>{if(i>=a&&c.lv===2&&c.need!=null&&!c.air&&c.alt<c.need){const v=Math.min(7000,ceil50(c.need));if(v!==st.plan.alts[i]){st.plan.alts[i]=v;ch=true}}});if(!ch)break;recompute(st)}
  st.base=st.plan.alts.slice();st.cap=Math.max(...st.plan.alts);syncSliders(st)}
function setAlts(st,fn){const a=Math.min(st.from,st.to),b=Math.max(st.from,st.to);for(let i=a;i<=b;i++)st.plan.alts[i]=clamp(r50(fn(st.plan.alts[i])),100,9000);st.base=st.plan.alts.slice();st.cap=Math.max(...st.plan.alts);syncSliders(st)}
function syncSliders(st){const h=$('#'+st.id+' [data-edh]'),d=$('#'+st.id+' [data-edd]');if(h)h.value=String(clamp(Math.round(Math.max(...st.plan.alts)/100)*100,600,7000));if(d)d.value=(st.plan.alts.length*st.plan.slot/36e5).toFixed(2)}
/* Bildschirmposition → Profil-Koordinaten. rc = Rechteck des Profils, beim Aufsetzen des Fingers gemerkt: das SVG wird bei jeder Änderung
   neu gezeichnet, ein altes SVG-Element hätte beim Ziehen die Grösse 0 (dann stürzte die Höhe nach unten ab) */
const rcOf=svg=>{const r=svg&&svg.getBoundingClientRect?svg.getBoundingClientRect():null;return r&&r.width>0&&r.height>0?{left:r.left,top:r.top,width:r.width,height:r.height}:null};
function svgXY(st,rc,e){const G=st.geo;return{x:(e.clientX-rc.left)/rc.width*G.Wd,y:(e.clientY-rc.top)/rc.height*G.Hh}}
function slotAt(st,rc,e){const G=st.geo,{x}=svgXY(st,rc,e),h=(x-G.L)/G.pw*G.hrs;return clamp(Math.floor(h/(st.plan.slot/36e5)),0,st.plan.alts.length-1)}
function zAt(st,rc,e){const G=st.geo,{y}=svgXY(st,rc,e);return G.top*(1-clamp((y-G.Tp)/G.ph,0,1))*FT}

function mount(sel){
  const st=ED[sel];if(!st)return;const el=$('#'+st.id);if(!el)return;
  refresh(st);
  /* Klick auf den Fahrweg in der Karte: dort beginnt die Höhenänderung, der Korridor erscheint im Vertikalprofil */
  const M0=mapOf(sel);if(M0)M0.onRouteGrab=h=>{const q=h&&h.l&&h.l.pts&&h.l.pts[h.i];if(!q||q.t==null||q.t<st.plan.t0||q.t>st.plan.t0+st.plan.alts.length*st.plan.slot+36e5)return null;
    const i=clamp(Math.floor((q.t-st.plan.t0)/st.plan.slot),0,st.plan.alts.length-1);st.mode=true;st.from=st.to=i;st.cor=corridor(st,i);st.fan=fanOf(st,i);
    const k=st.cor,base=st.plan.alts.slice(),a0=base[i],out0=st.res.out;let last=base.slice();M0.gauge={lat:q.lat,lon:q.lon,a0,lo:k.lo[i],hi:k.hi[i],cur:a0};draw(st);M0.draw();
    return{move(dy){const d=-dy*12;for(let j=i;j<base.length;j++)st.plan.alts[j]=clamp(r50(base[j]+d),k.lo[j],k.hi[j]);recompute(st);
        if(st.res.out&&!out0){st.plan.alts=last.slice();recompute(st)}else last=st.plan.alts.slice();st.base=st.plan.alts.slice();st.cap=Math.max(...st.plan.alts);syncSliders(st);M0.gauge.cur=st.plan.alts[i];draw(st);M0.draw()},
      up(){fixup(st,i);st.cor=corridor(st,i);st.fan=fanOf(st,i);M0.gauge=null;refresh(st);M0.draw()}}};
  let drag=null,tmr=null;const later=()=>{clearTimeout(tmr);tmr=setTimeout(()=>refresh(st),180)};
  el.addEventListener('input',e=>{const t=e.target;if(!t||!t.dataset)return;
    if(t.dataset.edh!==undefined){const C=+t.value;st.plan.alts=capPlan(st.base,C);st.cap=C;later()}
    else if(t.dataset.edd!==undefined){const n=Math.max(1,Math.round(+t.value*36e5/st.plan.slot));st.plan.alts=resize(st.plan.alts,n);st.base=st.plan.alts.slice();st.from=Math.min(st.from,n-1);st.to=Math.min(st.to,n-1);later()}});
  el.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;
    if(t.dataset.edfrom!==undefined){st.from=+t.value;if(st.to<st.from)st.to=st.from;draw(st)}
    else if(t.dataset.edto!==undefined){st.to=+t.value;if(st.from>st.to)st.from=st.to;draw(st)}
    else if(t.dataset.edset!==undefined){const v=+t.value;if(isFinite(v)&&v>0){setAlts(st,()=>v);refresh(st)}}
    else if(t.dataset.edz!==undefined){const i=+t.dataset.edz,v=+t.value;if(isFinite(v)&&v>0){st.plan.alts[i]=clamp(r50(v),100,9000);st.base=st.plan.alts.slice();st.cap=Math.max(...st.plan.alts);syncSliders(st);refresh(st)}}});
  el.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target.closest('[data-edmode],[data-edstep],[data-edreset],[data-edapply]'):e.target;if(!t||!t.dataset)return;
    if(t.dataset.edmode!==undefined){st.mode=!st.mode;draw(st)}
    else if(t.dataset.edstep!==undefined){const d=+t.dataset.edstep;setAlts(st,a=>a+d);refresh(st)}
    else if(t.dataset.edreset!==undefined){st.plan.alts=st.orig.alts.slice();st.base=st.plan.alts.slice();st.cap=st.origCap;st.from=st.to=0;syncSliders(st);refresh(st)}
    else if(t.dataset.edapply!==undefined)apply(st)
    });
  el.addEventListener('pointerdown',e=>{const svg=e.target&&e.target.closest?e.target.closest('svg'):null,isR=!!(e.target&&e.target.dataset&&e.target.dataset.routehit!==undefined);if((!st.mode&&!isR)||!svg||!st.geo)return;const rc=rcOf(svg);if(!rc)return;const i=slotAt(st,rc,e);
    if(isR){st.mode=true;st.from=st.to=i;st.cor=corridor(st,i);st.fan=fanOf(st,i);drag={rc,x0:e.clientX,y0:e.clientY,i0:i,moved:false,mode:'trace',a:i,base:st.plan.alts.slice(),z0:zAt(st,rc,e),last:st.plan.alts.slice(),out0:st.res.out};if(el.setPointerCapture&&e.pointerId!=null)try{el.setPointerCapture(e.pointerId)}catch(x){}draw(st);return}
    const inRange=i>=Math.min(st.from,st.to)&&i<=Math.max(st.from,st.to),group0=st.from!==st.to;
    if(e.shiftKey){st.to=Math.max(i,st.from)}else if(!(i>=Math.min(st.from,st.to)&&i<=Math.max(st.from,st.to)))st.from=st.to=i;
    const onH=!!(e.target&&e.target.dataset&&e.target.dataset.handle!==undefined);
    drag={rc,x0:e.clientX,y0:e.clientY,i0:i,moved:false,mode:null,base:st.plan.alts.slice(),z0:zAt(st,rc,e),group:group0&&inRange,sel:!onH&&!inRange};if(el.setPointerCapture&&e.pointerId!=null)try{el.setPointerCapture(e.pointerId)}catch(x){}draw(st)});
  /* Ziehen: bei mehreren gewählten Abschnitten verschiebt sich die ganze Auswahl gemeinsam (Form bleibt), mit einem Abschnitt folgt er dem Zeiger;
     waagrechtes Ziehen auf freier Fläche wählt einen Bereich */
  el.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x0,dy=e.clientY-drag.y0;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;
    if(!drag.mode)drag.mode=drag.sel&&Math.abs(dx)>2*Math.abs(dy)?'sel':'move';
    if(drag.mode==='trace'){const z=zAt(st,drag.rc,e);if(!isFinite(z))return;const d=z-drag.z0,k=st.cor;for(let i=drag.a;i<st.plan.alts.length;i++)st.plan.alts[i]=clamp(r50(drag.base[i]+d),k.lo[i],k.hi[i]);
      recompute(st);if(st.res.out&&!drag.out0){st.plan.alts=drag.last.slice();recompute(st)}else drag.last=st.plan.alts.slice();st.base=st.plan.alts.slice();st.cap=Math.max(...st.plan.alts);syncSliders(st);draw(st);return}
    if(drag.mode==='sel'){const j=slotAt(st,drag.rc,e);st.from=Math.min(drag.i0,j);st.to=Math.max(drag.i0,j);draw(st);return}
    const z=zAt(st,drag.rc,e);if(!isFinite(z))return;
    if(drag.group&&st.from!==st.to){const d=z-drag.z0,a=Math.min(st.from,st.to),b=Math.max(st.from,st.to);for(let i=a;i<=b;i++)st.plan.alts[i]=clamp(r50(drag.base[i]+d),100,9000);st.base=st.plan.alts.slice();st.cap=Math.max(...st.plan.alts);syncSliders(st)}
    else setAlts(st,()=>z);
    recompute(st);draw(st)});
  const up=()=>{if(drag&&drag.mode==='trace'){if(drag.moved){fixup(st,drag.a);st.cor=corridor(st,drag.a);st.fan=fanOf(st,drag.a)}refresh(st)}else if(drag&&drag.moved&&drag.mode!=='sel')refresh(st);drag=null};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
}
function apply(st){
  const r=st.r,BFx=BF(),res=st.res,pts=pathOut(st),s=stats(st),e=pts[pts.length-1],R=Object.assign({},r,{path:pts,t0:st.plan.t0,land:{lat:e.lat,lon:e.lon,t:e.t},end:{lat:e.lat,lon:e.lon,t:e.t},dflown:s.dist,dist:s.dist,dur:e.t-st.plan.t0,maxAlt:s.max,
    title:String(r.title||'Fahrt').replace(/ · angepasst$/,'').replace(/ · \d+ km$/,' · '+Math.round(s.dist)+' km')/* die Distanz im Titel gehört zur neuen Bahn */+' · angepasst',key:String(r.key||'ed').split('|ed')[0]+'|ed'+Date.now()});
  R.src=Object.assign({},r.src||{},{path:pts,t0:st.plan.t0,dist:s.dist});
  /* Bewertung der angepassten Fahrt für den Ablauf (flow.js sysOf): die Rangliste hat nur die ursprüngliche Fahrt bewertet. Hier zählt die Prüfung je Abschnitt
     (Gelände, Luftraum, Wolken, Höhenlimit) – und mindestens «Vorbehalt», weil Landung, Landewind und Gas für die neue Bahn nicht neu bewertet sind (31.12.2026). */
  {const C=st.chk||[],mx=C.reduce((m,c)=>Math.max(m,c.lv||0),0),w=C.find(c=>(c.lv||0)===mx&&c.txt&&c.txt.length);
    R._ed={lv:Math.max(1,mx),why:'Angepasste Fahrt: '+(mx&&w?fHM(w.t0)+' '+w.txt[0]:'Landung, Landewind und Gas selbst prüfen')}}
  try{const T={'#w-detail':'#w-maptitle','#g-detail':'#g-maptitle','#a-detail':'#a-maptitle','#e-detail2':'#e-maptitle'}[st.sel],el=T&&$(T);
    if(el)el.innerHTML='<span class="seltag">Angepasst</span>'+esc(String(R.title).replace(/ · angepasst$/,'')+(/ km$/.test(String(R.title).replace(/ · angepasst$/,''))?'':' · '+Math.round(s.dist)+' km')+' in '+hm(R.dur))}catch(x){}
  const M=mapOf(st.sel);if(M&&BFx&&BFx.showPath)try{BFx.showPath(M,R,Math.round(s.dist)+' km',R.site&&R.site.lat!=null?R.site:{lat:pts[0].lat,lon:pts[0].lon,n:'Start'})}catch(x){}
  if(BFx&&BFx.routeDetail)BFx.routeDetail(R,st.sel);
}
/* Die ganze Fahrt auf eine Höhe legen (David 31.12.2026, im Schritt Wetter › Höhenwind): alle Abschnitte auf z, Bahn im selben Windfeld neu, dann wie «Übernehmen» –
   die gezeigte Fahrt ist danach diese, und Wetter, Luftraum und Entscheidung rechnen mit ihr. Fahrzeit bleibt. → 'ok' | 'out' (verlässt das Windfeld: nichts geändert) | '' (nicht möglich) */
function setAll(sel,z,wind){const st=ED[sel];if(!st||!isFinite(z))return'';st.wind=wind||null;const v=clamp(r50(z),100,9000),old=st.plan.alts.slice(),ob=st.base.slice(),oc=st.cap;
  const fl=st.r.path.filter(q=>!q.desc),tF=(fl.length>1?fl[fl.length-1]:st.r.path[st.r.path.length-1]).t;
  st.plan.alts=st.plan.alts.map(()=>v);st.plan.end=tF;st.base=st.plan.alts.slice();st.cap=v;recompute(st);
  if(st.res.out||!changedOf(st)){const out=st.res.out;st.plan.alts=old;delete st.plan.end;st.wind=null;st.base=ob;st.cap=oc;recompute(st);return out?'out':''}
  apply(st);return'ok'}
root.BWED={rt,rtHtml,section,mount,planFrom,fly,check,capPlan,resize,setAll,ED,SLOT,stats:s=>stats(s)};
})(typeof window!=='undefined'?window:globalThis);
