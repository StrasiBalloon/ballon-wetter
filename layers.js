/* Schichten-Baustein «Schieb den Ballon durch die Schichten» – mit den echten Daten der App, wiederverwendbar je Reiter.
   Höhenprofil: Windschichten am Startplatz zur Startzeit aus dem gewählten Modell (Pfeil = wohin der Wind weht, Farbe nach deinen
   Grenzwerten «Höhenwind»), gesperrte Schichten dezent markiert. Gesperrt nach denselben Regeln wie die Rechnungen der App:
   Wolken (B.cloudBlock mit deinen Wolkenregeln, je 50-m-Schicht entlang der Fahrtlinie), Scherung (B.shearFn gegen deine Scherungsgrenze), Luftraum (B.zoneHit, harte Zonen
   deiner Kategorien) – keine eigene Bewertung. Den Ballon zieht man mit Finger/Maus auf die Höhe, Tastatur: Pfeile (±50 m, mit Umschalt ±250 m), Pos1/Ende.
   Die Fahrtlinie rechnet B.traj mit demselben Wind wie die Trajektorien des Reiters (eine Wahrheit); die Karte zeichnet der Reiter (ctx.onPick).
   Höhe, Wind und Distanz in den Einheiten des Nutzers (units.js).
   Aufruf: BWLAY.render(el, ctx) mit ctx = {id, lat, lon, elev, t0, dur, wind(lat,lon,z,t)→[u,v] m/s, F (Windfeld, für Wolken/Scherung), model:{n}, run,
   zMin, zMax, z, th:{go,no} km/h, full:{lat,lon,elev,alt0,t0,dur,climb (m/s),wind(lat,lon,z,t),ground,idx,plan:{end,dist},place(lat,lon),fT(t)} (ganze Fahrt mit der gewählten Höhe statt Punktbahn), cloud, shear, idx, fHM, onPick(z,path), plan:{z,label} (geplante Fahrthöhe, gestrichelt markiert), ground(lat,lon)→m (Gelände, Standard B.elev wie die Rechnung)}.
   BWLAY.mount(host,id,get,{title,open,minMs}): einklappbare Einbindung (standardmässig zu); get() liefert den Kontext oder {miss:'Daten fehlen: …'} (ganzer Satz) → ruhiger Hinweis «Daten fehlen». BWLAY.fromLevels([{z,u,v}]) baut aus Höhenstufen eine Windfunktion (ohne Extrapolation über die Stufen hinaus: die Reiter begrenzen zMin/zMax auf die Daten). */
(function(){
'use strict';
const B=window.B,NS='http://www.w3.org/2000/svg',T=s=>window.BWT?window.BWT(s):s;
const U=()=>window.U,fA=z=>U()?U().fmt('alt',z):Math.round(z)+' m',fW=ms=>U()?U().fmt('wind',ms):Math.round(ms*3.6)+' km/h',fD=km=>U()?U().fmt('dist',km):km.toFixed(1)+' km';
const ST={};/* je Baustein: Zustand (Höhe, Pfade) */
const VW=240,X0=46,X1=232,Y0=18;
/* Höhe des Profils folgt seinem Platz (Wunsch David 15.12.2026 14:46: «darf in der Höhe wie die Karte ausfallen»): viewBox-Höhe je Baustein aus dem Seitenverhältnis */
const vhOf=c=>(ST[c.id]&&ST[c.id].VH)||360,y1Of=c=>vhOf(c)-18;
function el(n,at,p,txt){const e=document.createElementNS(NS,n);for(const k in at)e.setAttribute(k,at[k]);if(txt!=null)e.textContent=txt;if(p)p.appendChild(e);return e}
const fromDeg=(u,v)=>(Math.atan2(-u,-v)*180/Math.PI+360)%360;
/* Bewertung einer Schicht – nur bestehende Regeln der App */
function judge(c,z,path){const why=[];
  if(c.F&&c.cloud&&path.some(p=>B.cloudBlock(c.F,p.lat,p.lon,null,z,c.t0+p.min*60000,c.cloud)))why.push('cloud');
  if(c.F&&c.shear&&!c.F.single){const sf=B.shearFn(c.F,c.lat,c.lon,c.t0,Math.max(0,z-300),z+300);if(sf(z-150,z+150)>c.shear)why.push('shear')}
  if(c.idx&&path.some(p=>{const g=B.elev(p.lat,p.lon,false)||c.elev;return B.zoneHit(c.idx,p.lat,p.lon,z-100,z+100,g,2,c.F,c.t0+p.min*60000).hard}))why.push('air');
  return why}
const WHY={cloud:'Wolken',shear:'Scherung',air:'Luftraum'};
function lvOf(kmh,th){return kmh<=th.go?0:kmh<=th.no?1:2}
function compute(c){const s=ST[c.id];const rows=[],bands=[];
  for(let z=c.zMin;z<=c.zMax+1;z+=250){const w=c.wind(c.lat,c.lon,z,c.t0);if(!w)continue;const ms=Math.hypot(w[0],w[1]);rows.push({z,u:w[0],v:w[1],ms,lv:lvOf(ms*3.6,c.th)})}
  for(let z=c.zMin;z<=c.zMax+1;z+=50){const p=B.traj(c.wind,c.lat,c.lon,z,c.t0,c.dur);const why=judge(c,z,p);if(why.length)bands.push({z,why})}
  s.rows=rows;s.bands=bands}
const Y=(c,z)=>{const y1=y1Of(c);return y1-(z-c.zMin)/Math.max(1,c.zMax-c.zMin)*(y1-Y0)},Zy=(c,y)=>{const y1=y1Of(c);return c.zMin+(y1-y)/(y1-Y0)*(c.zMax-c.zMin)};
function snap(c,z){return Math.max(c.zMin,Math.min(c.zMax,c.zMin+Math.round((z-c.zMin)/50)*50))}
function drawProf(c){const s=ST[c.id],svg=s.svg;while(svg.firstChild)svg.removeChild(svg.firstChild);
  const defs=el('defs',{},svg),pt=el('pattern',{id:'lyh-'+c.id,width:6,height:6,patternUnits:'userSpaceOnUse',patternTransform:'rotate(45)'},defs);el('line',{x1:0,y1:0,x2:0,y2:6,class:'lyhl'},pt);
  for(const b of s.bands)el('rect',{x:X0,y:Y(c,Math.min(c.zMax,b.z+25)),width:X1-X0,height:Math.max(2,Y(c,Math.max(c.zMin,b.z-25))-Y(c,Math.min(c.zMax,b.z+25))),fill:'url(#lyh-'+c.id+')',class:'lyband'},svg);
  const step=(c.zMax-c.zMin)>2500?500:250;for(let z=Math.ceil(c.zMin/step)*step;z<=c.zMax;z+=step){const y=Y(c,z);el('line',{x1:X0,x2:X1,y1:y,y2:y,class:'lygrid'},svg);el('text',{x:X0-4,y:y+4,'text-anchor':'end',class:'lytx'},svg,U()?U().fmt('alt',z,{bare:true}):Math.round(z))}
  el('text',{x:X0-4,y:Y0-6,'text-anchor':'end',class:'lytx'},svg,U()?U().unit('alt'):'m');
  for(const r of s.rows){const y=Y(c,r.z),len=8+Math.min(36,r.ms*3.6*0.6),a=Math.atan2(r.u,r.v),dx=Math.sin(a)*len/2,dy=-Math.cos(a)*len/2,cx=104,g=el('g',{class:'lyar l'+r.lv},svg);
    el('line',{x1:cx-dx,y1:y-dy,x2:cx+dx,y2:y+dy},g);const ux=dx/(len/2),uy=dy/(len/2),hx=cx+dx,hy=y+dy;el('path',{d:'M'+hx+' '+hy+'l'+(-ux*7-uy*4)+' '+(-uy*7+ux*4)+'M'+hx+' '+hy+'l'+(-ux*7+uy*4)+' '+(-uy*7-ux*4)},g);
    el('text',{x:150,y:y+4,class:'lytx'},svg,U()?U().fmt('wind',r.ms,{bare:true}):Math.round(r.ms*3.6))}
  if(c.plan&&c.plan.z!=null&&c.plan.z>=c.zMin&&c.plan.z<=c.zMax){const py=Y(c,c.plan.z),g=el('g',{class:'lyplan'},svg);el('line',{x1:X0,x2:X1,y1:py,y2:py,class:'lyplanl'},g);el('path',{d:'M'+(X0-1)+' '+(py-5)+'l8 5l-8 5z',class:'lyplant'},g);el('text',{x:X0+9,y:py-3,'text-anchor':'start',class:'lytx lyplx'},g,T(c.plan.label||'Fahrthöhe'))}
  s.gl=el('g',{class:'lygnd'},svg);s.glL=el('line',{x1:X0,x2:X1,y1:0,y2:0,class:'lygndl'},s.gl);s.glT=el('text',{x:X1-2,y:0,'text-anchor':'end',class:'lytx'},s.gl,T('Gelände'));
  const y=Y(c,s.z);s.mk=el('g',{class:'lymk',transform:'translate(0 '+y.toFixed(1)+')'},svg);el('line',{x1:X0,x2:X1,y1:0,y2:0,class:'lyline'},s.mk);
  /* gesperrte Schicht auf Höhe des Ballons: schraffierter Rahmen um den ganzen Ballon (sonst stünde er optisch nur mit dem Korb in der dünnen Schicht) – reine Anzeige, Sperre wie bandAt */
  s.cage=el('rect',{x:184,y:-24,width:44,height:46,rx:7,fill:'url(#lyh-'+c.id+')',class:'lycage'},s.mk);s.cage.style.display='none';
  const bg=el('g',{transform:'translate(206 2)'},s.mk);el('path',{d:'M0 -20c-8 0 -13 6 -13 13c0 8 7 13 10 18h6c3 -5 10 -10 10 -18c0 -7 -5 -13 -13 -13z',class:'lybal'},bg);el('rect',{x:-3,y:12,width:6,height:5,rx:1,class:'lybk'},bg);
  svg.setAttribute('aria-valuemin',Math.round(c.zMin));svg.setAttribute('aria-valuemax',Math.round(c.zMax))}
/* dieselbe Liste wie die Schraffur: Schicht genau dieser Höhe (Raster 50 m wie der Regler) */
function bandAt(c,z){const s=ST[c.id];return s.bands.find(b=>Math.abs(b.z-z)<1)}
/* Ganze Fahrt mit dieser Höhe (Wunsch David 15.12.2026 14:18, ctx.full): ab dem echten Start (Ort, Zeit der gewählten Fahrt) mit der Steigrate aus den
   Einstellungen auf die Höhe, dann konstant bis zum Ende der geplanten Fahrtdauer – mit dem zeitabhängigen Windfeld des Reiters (full.wind(lat,lon,z,t)).
   Nur Anzeige: die Rechnung und die Ampel der gewählten Fahrt bleiben unverändert. */
/* Bahn je Höhe merken (Raster 50 m): beim Ziehen über dieselben Höhen wird nichts doppelt gerechnet; dieselbe Rechnung, also bitgleich. Neu je render (Kontext). */
function fullPath(c,z){const s=ST[c.id],pc=s&&s.pc;if(!pc)return pathFull(c.full,z);let p=pc.get(z);if(!p){p=pathFull(c.full,z);if(pc.size>=160)pc.delete(pc.keys().next().value);pc.set(z,p);s.nPath=(s.nPath||0)+1}return p}
function pathFull(F,z){const dt=60,end=F.t0+F.dur*60000,cl=Math.max(0.3,+F.climb||3),W=(a,b,h,t)=>F.wind(a,b,h,t)||[0,0];
  let lat=F.lat,lon=F.lon,alt=F.alt0!=null?F.alt0:F.elev,t=F.t0;const out=[{lat,lon,min:0,t,alt}];
  while(t<end&&Math.abs(alt-z)>1){const w=W(lat,lon,alt,t),n=B.advance(lat,lon,w[0],w[1],dt);lat=n[0];lon=n[1];alt=alt<z?Math.min(z,alt+cl*dt):Math.max(z,alt-cl*dt);t+=dt*1000;out.push({lat,lon,min:(t-F.t0)/60000,t,alt})}
  const rest=Math.max(0,(end-t)/60000);if(rest>=1){const m0=(t-F.t0)/60000,q=B.traj(W,lat,lon,z,t,rest,rest>600?4:2);for(let i=1;i<q.length;i++)out.push({lat:q[i].lat,lon:q[i].lon,min:m0+q[i].min,t:t+q[i].min*60000,alt:z})}
  return out}
function fullTxt(c,p){const F=c.full,e=p[p.length-1],d=B.dist(F.lat,F.lon,e.lat,e.lon),pl=F.place?F.place(e.lat,e.lon):'',ft=F.fT?F.fT(e.t):'',out={};
  out.d=T('Mit')+' '+fA(p.length>1?p[p.length-1].alt:F.elev)+' '+T('die ganze Fahrt')+': '+fD(d)+(d>=1?' '+T('nach')+' '+B.rose(B.bearing(F.lat,F.lon,e.lat,e.lon)):'')+', '+T('Landung')+' '+(pl?pl+' ':'')+ft+'.';
  if(F.plan&&F.plan.end){const pe=F.plan.end,pd=F.plan.dist!=null?F.plan.dist:B.dist(F.lat,F.lon,pe.lat,pe.lon),dd=d-pd,ap=B.dist(e.lat,e.lon,pe.lat,pe.lon);
    out.p=T('Geplante Fahrt')+': '+fD(pd)+(pd>=1?' '+T('nach')+' '+B.rose(B.bearing(F.lat,F.lon,pe.lat,pe.lon)):'')+' · '+T('Unterschied')+' '+(dd>=0?'+':'−')+fD(Math.abs(dd))+', '+T('Landeort')+' '+fD(ap)+(ap>=1?' '+B.rose(B.bearing(pe.lat,pe.lon,e.lat,e.lon)):'')+' '+T('daneben')+'.'}
  const G=F.ground||c.ground||((a,b)=>B.elev(a,b,false));let gMax=-1e9,low=0;const zn=[];
  for(let i=0;i<p.length;i+=2){const q=p[i],g=G(q.lat,q.lon);if(g!=null&&isFinite(g)){if(g>gMax)gMax=g;if(q.alt<g+20&&i>0)low++}
    if(F.idx&&q.alt!=null){try{const h=B.zoneHit(F.idx,q.lat,q.lon,q.alt-100,q.alt+100,g!=null?g:F.elev,2,F.F||c.F,q.t).hard;if(h&&!zn.includes(h.n))zn.push(h.n)}catch(x){}}}
  out.a=zn.length?T('Lufträume auf dieser Bahn')+': '+zn.slice(0,4).join(', ')+(zn.length>4?' …':''):F.idx?T('Keine gesperrten Lufträume auf dieser Bahn.'):'';
  out.g=low?T('Gelände höher als die Fahrhöhe (bis')+' '+fA(gMax)+').':'';
  return out}
function head(c){const s=ST[c.id];const y=Y(c,s.z);if(s.mk)s.mk.setAttribute('transform','translate(0 '+y.toFixed(1)+')');
  const w=c.wind(c.lat,c.lon,s.z,c.t0)||[0,0],ms=Math.hypot(w[0],w[1]),q=k=>s.root.querySelector('[data-ly="'+k+'"]');
  s.svg.setAttribute('aria-valuenow',Math.round(s.z));s.svg.setAttribute('aria-valuetext',fA(s.z)+', '+T('Wind')+' '+fW(ms));
  q('z').textContent=fA(s.z)+' ('+fA(s.z-c.elev).replace(/^/,'+')+' '+T('ü. Grund')+')';
  q('w').innerHTML='<span class="lyw l'+lvOf(ms*3.6,c.th)+'">'+(ms<0.5?T('Windstille'):B.rose(fromDeg(w[0],w[1]))+' '+Math.round(fromDeg(w[0],w[1]))+'° · '+fW(ms))+'</span>'}
function update(c,fire){const s=ST[c.id];const y=Y(c,s.z);if(s.mk)s.mk.setAttribute('transform','translate(0 '+y.toFixed(1)+')');
  const p=c.full?fullPath(c,s.z):B.traj(c.wind,c.lat,c.lon,s.z,c.t0,c.dur),e=p[p.length-1],d=B.dist(c.lat,c.lon,e.lat,e.lon),w=c.wind(c.lat,c.lon,s.z,c.t0)||[0,0],ms=Math.hypot(w[0],w[1]),bd=bandAt(c,s.z);s.path=p;
  s.svg.setAttribute('aria-valuenow',Math.round(s.z));s.svg.setAttribute('aria-valuetext',fA(s.z)+', '+T('Wind')+' '+fW(ms));
  const lv=lvOf(ms*3.6,c.th),q=k=>s.root.querySelector('[data-ly="'+k+'"]');
  q('z').textContent=fA(s.z)+' ('+fA(s.z-c.elev).replace(/^/,'+')+' '+T('ü. Grund')+')';
  q('w').innerHTML='<span class="lyw l'+lv+'">'+(ms<0.5?T('Windstille'):B.rose(fromDeg(w[0],w[1]))+' '+Math.round(fromDeg(w[0],w[1]))+'° · '+fW(ms))+'</span>';
  if(c.full){const x=fullTxt(c,p);q('d').textContent=x.d;const pp=q('p');if(pp){pp.textContent=x.p||'';pp.hidden=!x.p}const aa=q('a');if(aa){aa.textContent=(x.a||'')+(x.g?(x.a?' ':'')+x.g:'');aa.hidden=!(x.a||x.g);aa.classList.toggle('lywarn',!!(x.g||/:/.test(x.a||'')))}}
  else q('d').textContent=c.dur+' min → '+fD(d)+(d>=1?' '+T('nach')+' '+B.rose(B.bearing(c.lat,c.lon,e.lat,e.lon)):'');
  {const G=c.ground||((a,b)=>B.elev(a,b,false)),gs=p.map(q=>G(q.lat,q.lon)).filter(v=>v!=null&&isFinite(v)),gl=q('g');
    if(gs.length&&gl){const lo=Math.min(...gs),hi=Math.max(...gs),gy=Math.max(Y0,Math.min(y1Of(c),Y(c,hi)));s.gl.style.display=hi>=c.zMin&&hi<=c.zMax?'':'none';s.glL.setAttribute('y1',gy.toFixed(1));s.glL.setAttribute('y2',gy.toFixed(1));s.glT.setAttribute('y',(gy-3).toFixed(1));
      gl.textContent=T('Gelände unter der Linie: '+fA(lo)+(hi-lo>=10?' – '+fA(hi):'')+'. Abstand zum höchsten Punkt: '+(s.z-hi>=0?'+':'−')+fA(Math.abs(s.z-hi))+'.')}
    else{s.gl.style.display='none';if(gl)gl.textContent=T('Gelände: Daten fehlen.')}}
  if(s.cage)s.cage.style.display=bd?'':'none';const why=q('why');why.hidden=!bd;if(bd)why.textContent=T('Gesperrt')+': '+bd.why.map(k=>T(WHY[k])).join(', ');
  if(fire&&c.onPick){if(s.raf)cancelAnimationFrame(s.raf);s.raf=requestAnimationFrame(()=>{s.raf=0;c.onPick(s.z,p)})}}
/* ganze Fahrt: Kopf (Ballon, Höhe, Wind) sofort, Bahn und Karte gedrosselt (150 ms) – flüssig beim Ziehen, auch am Handy */
function setZ(c,z){const s=ST[c.id];z=snap(c,z);if(z===s.z)return;s.z=z;if(!c.full){update(c,true);return}
  head(c);const now=Date.now(),go=()=>{s.tt=0;s.tl=Date.now();update(c,true)};if(s.tt)return;const w=150-(now-(s.tl||0));if(w<=0)go();else s.tt=setTimeout(go,w)}
/* Ziehen mit Finger oder Maus (Wunsch David 17.12.2026: «die Karte ist sehr hackelig, das muss flüssig laufen»): höchstens eine Rechnung je Bildschirmbild
   (requestAnimationFrame), dann nur Ballon, Höhe/Wind und die gewählte Bahn in der Karte (Zieh-Ebene, map.js setLive) – Kacheln, Lufträume und Beschriftungen bleiben stehen.
   Texte zur ganzen Fahrt, Gelände-Linie und Lufträume entlang der Bahn kommen, sobald der Finger kurz ruht (220 ms) und beim Loslassen; Loslassen zeichnet alles
   wie bisher (update + onPick), das Ergebnis ist dasselbe wie ohne Ziehen. */
function dragZ(c,z){const s=ST[c.id];z=snap(c,z);if(z===s.z)return;s.z=z;s.nDrag=(s.nDrag||0)+1;head(c);
  const p=c.full?fullPath(c,z):B.traj(c.wind,c.lat,c.lon,z,c.t0,c.dur);s.path=p;
  if(c.onPick)try{c.onPick(z,p)}catch(e){}
  if(s.dt)clearTimeout(s.dt);s.dt=setTimeout(()=>{s.dt=0;if(s.live&&s.c===c)update(c,false)},220)}
function dragEnd(c){const s=ST[c.id];if(!s.live)return;s.live=false;if(s.dt){clearTimeout(s.dt);s.dt=0}update(c,true)}
function fitVH(c,root){const s=ST[c.id],w=root.querySelector('.lysvgw');if(!w||!s.svg)return false;const r=w.getBoundingClientRect();
  if(getComputedStyle(s.svg).position!=='absolute'||r.width<40||r.height<120){if(s.VH!==360){s.VH=360;s.svg.setAttribute('viewBox','0 0 '+VW+' 360');return true}return false}
  const v=Math.max(280,Math.min(1600,Math.round(VW*r.height/r.width)));if(Math.abs(v-(s.VH||360))<8)return false;s.VH=v;s.svg.setAttribute('viewBox','0 0 '+VW+' '+v);return true}
function watch(c,root){const s=ST[c.id];if(s.ro)try{s.ro.disconnect()}catch(e){}if(!window.ResizeObserver)return;const w=root.querySelector('.lysvgw');if(!w)return;
  s.ro=new ResizeObserver(()=>{const cc=s.c||c;if(!s.svg||!s.svg.isConnected)return;if(fitVH(cc,root)){drawProf(cc);update(cc,false)}});s.ro.observe(w)}
function render(root,c){if(!root||!B||!c||!c.wind)return null;const s=ST[c.id]=Object.assign(ST[c.id]||{},{root,pc:new Map(),live:false});if(s.dt){clearTimeout(s.dt);s.dt=0}s.z=snap(c,c.z!=null?c.z:(s.z!=null?s.z:c.zMin+500));
  root.innerHTML='<div class="lywrap"><div class="lysvgw"><svg class="lyprof" viewBox="0 0 '+VW+' '+vhOf(c)+'" role="slider" tabindex="0" aria-label="'+T('Höhenprofil: Ballon nach oben oder unten ziehen')+'"></svg></div>'+
    '<div class="lyinfo"><div class="lyz" data-ly="z"></div><div data-ly="w"></div><div data-ly="d"></div>'+(c.full?'<div class="note" data-ly="p" hidden></div><div class="note lyair" data-ly="a" hidden></div>':'')+'<div class="note lyg2" data-ly="g"></div><div class="lywhy" data-ly="why" hidden></div>'+
    '<div class="note lymodel">'+(c.model&&c.model.n?c.model.n:T('Punktwind am Startplatz'))+(c.run?' · '+T('Lauf')+' '+c.run:'')+' · '+T('Start')+' '+(c.fHM?c.fHM(c.t0):'')+'</div>'+
    (c.cloud||c.shear||c.idx?'<div class="note lyleg"><i class="lysw"></i>'+T('gesperrt nach deinen Regeln')+' ('+[c.cloud?T('Wolken'):null,c.shear?T('Scherung'):null,c.idx?T('Luftraum'):null].filter(Boolean).join(', ')+')</div>':'')+'</div></div>';
  if(s.tt){clearTimeout(s.tt);s.tt=0}s.svg=root.querySelector('svg');fitVH(c,root);compute(c);drawProf(c);update(c,false);watch(c,root);
  /* Lage des Profils nur beim Anfassen messen (kein Layout je Bewegung); Bewegungen sammeln, je Bild höchstens eine verarbeiten */
  let drag=false,pend=null,rq=0,rect=null;const yOf=ev=>{const b=rect||s.svg.getBoundingClientRect();return (ev.clientY-b.top)/b.height*vhOf(c)};
  const tick=()=>{rq=0;if(!drag||pend==null)return;const y=pend;pend=null;dragZ(c,Zy(c,y))};
  s.svg.addEventListener('pointerdown',ev=>{drag=true;rect=s.svg.getBoundingClientRect();try{s.svg.setPointerCapture(ev.pointerId)}catch(e){}if(s.tt){clearTimeout(s.tt);s.tt=0}s.live=true;pend=null;dragZ(c,Zy(c,yOf(ev)));ev.preventDefault()});
  s.svg.addEventListener('pointermove',ev=>{if(!drag)return;pend=yOf(ev);if(!rq)rq=requestAnimationFrame(tick)});
  const up=()=>{if(!drag)return;drag=false;if(rq){cancelAnimationFrame(rq);rq=0}if(pend!=null){const z=snap(c,Zy(c,pend));pend=null;if(z!==s.z){s.z=z;head(c)}}rect=null;dragEnd(c)};
  s.svg.addEventListener('pointerup',up);s.svg.addEventListener('pointercancel',up);s.svg.addEventListener('lostpointercapture',up);
  s.svg.addEventListener('keydown',ev=>{const k=ev.key,st=ev.shiftKey?250:50;let z=null;if(k==='ArrowUp'||k==='ArrowRight'||k==='PageUp')z=s.z+(k==='PageUp'?250:st);else if(k==='ArrowDown'||k==='ArrowLeft'||k==='PageDown')z=s.z-(k==='PageDown'?250:st);else if(k==='Home')z=c.zMin;else if(k==='End')z=c.zMax;
    if(z!=null){setZ(c,z);ev.preventDefault()}});
  return{z:s.z,path:s.path}}
function fromLevels(L){L=L.slice().sort((a,b)=>a.z-b.z);return(la,lo,z)=>{if(!L.length)return null;let i=0;while(i<L.length-1&&L[i+1].z<z)i++;const a=L[i],b=L[Math.min(i+1,L.length-1)];if(z<=a.z||a===b)return[a.u,a.v];if(z>=b.z)return[b.u,b.v];const f=(z-a.z)/(b.z-a.z);return[a.u+(b.u-a.u)*f,a.v+(b.v-a.v)*f]}}
function mount(host,id,get,o){if(!host)return;o=o||{};host._lyget=get;host._lymin=o.minMs||0;
  let d=host.querySelector('details.lydet');
  const go=()=>{const box=host.querySelector('.lybox');if(!box)return;host._lyT=Date.now();let c=null;try{c=host._lyget()}catch(e){c={miss:'Daten fehlen: Fehler beim Aufbau.'}}
    if(!c||!c.wind||!(c.zMax>c.zMin)){box.innerHTML='<div class="note lymiss">'+T(c&&c.miss?c.miss:'Daten fehlen.')+'</div>';return}
    if(!c.id)c.id=id;window.BWLAY.render(box,c)};
  if(!d){host.innerHTML='<details class="lydet"><summary>'+T(o.title||'Schichten: Wind je Höhe')+'</summary><div class="lybox"></div></details>';d=host.querySelector('details.lydet');d.open=!!o.open;d.addEventListener('toggle',()=>{if(d.open)go()});if(d.open)go();return}
  if(d.open&&(!host._lyT||Date.now()-host._lyT>=host._lymin))go()}
/* Karte neben den Schichten (Register «Höhenwind», Wunsch David 15.12.2026): eigene Karte je Schichten-Ansicht – Start, die Bahn der gewählten Höhe
   kräftig (Windpfeile/Schilder über kw), die übrigen Höhen blass als Fächer, Zeitmarken, Lufträume. Linie in der Karte antippen → Profil auf diese Höhe.
   Breit: Profil links (ca. 340 px), Karte rechts; schmal: Karte über dem Profil, mit «Karte ein/aus». Kein Abruf: Linien kommen aus der Rechnung. */
const LM={};
function mapFor(box,id){const card=box.closest('.lycard')||box.parentNode;if(!card)return null;let g=card.querySelector('.lymapw');
  if(!g){g=document.createElement('div');g.className='lymapw';g.innerHTML='<button type="button" class="lnk lymaptg" data-lymaptg="1" aria-pressed="true">'+(window.BWT?window.BWT('Karte ein/aus'):'Karte ein/aus')+'</button><div class="vmap lymap" data-lymap="'+id+'"></div>';card.classList.add('lywithmap');card.appendChild(g)}
  const h=g.querySelector('.lymap');let m=LM[id];if(!m||m.host!==h||!h.querySelector('canvas')){try{m=LM[id]=new window.VMap(h,{eu:true});m._fk=''}catch(e){return null}}
  m.onLinePick=l=>{if(l&&l.z!=null&&!l.sel){window.BWLAY.setZ(id,l.z);return true}return false};return m}
const LMP={};
function repaint(){for(const id in LMP)try{const x=LMP[id];if(x.box.isConnected)paintMap(x.box,id,x.o)}catch(e){}}
function paintMap(box,id,o){if(!box||!window.VMap)return;LMP[id]={box,o};const m=mapFor(box,id);if(!m||!m.host.getClientRects().length)return;
  /* Ausschnitt = die gewählte Bahn (David 31.12.2026: der Ausschnitt folgt der Trajektorie, hinein wie hinaus); ohne gewählte Bahn alle Linien */
  const all=[],hasSel=o.lines.some(l=>l.sel&&l.pts&&l.pts.length>1);for(const l of o.lines)if(!hasSel||l.sel)for(const q of l.pts)all.push(q);if(o.start)all.push(o.start);const b=window.boundsOf?window.boundsOf(all,0.07,0.15):null,fk=o.key||'';
  /* Gasballon: Sperrgebiet Red PZ (Gordon Bennett) auch auf der Karte neben den Schichten (Wunsch David 16.12.2026); lädt nofly.json bei Bedarf einmal nach */
  const F=window.FAR;if(o.nofly&&F){if(F.NOFLY)m.nofly=F.NOFLY;else if(window.BWNOFLY&&!o._nfw){o._nfw=1;window.BWNOFLY().then(j=>{if(j&&j.rows)repaint()})}}else m.nofly=null;
  /* beim Ziehen (ST[id].live): Karte nur neu, wenn sich der feste Teil ändert (sonst bleibt sie stehen, kein Einpassen); gewählte Bahn und ihr Landepunkt auf die Zieh-Ebene */
  const S=ST[id];if(S&&S.live&&m.setLive){const sel=o.lines.filter(l=>l.sel),base=o.lines.filter(l=>!l.sel),ends=sel.map(l=>l.pts[l.pts.length-1]).filter(Boolean),
      isL=k=>ends.some(e=>k.lat===e.lat&&k.lon===e.lon),bm=(o.marks||[]).filter(k=>!isL(k)),lm=(o.marks||[]).filter(isL),B0=m._lyBase,mk=x=>x.map(k=>k.label+'|'+k.lat+'|'+k.lon).join(';');
    if(!B0||B0.key!==fk||B0.lines.length!==base.length||B0.lines.some((l,i)=>l!==base[i])||B0.mk!==mk(bm)||B0.nf!==m.nofly){m._lyBase={key:fk,lines:base,mk:mk(bm),nf:m.nofly};m.setOverlay({lines:base,marks:bm});S.nBase=(S.nBase||0)+1}
    m.setLive({lines:sel,marks:lm});S.nLive=(S.nLive||0)+1;return}
  m._lyBase=null;if(m._live)m.setLive(null);
  /* Grösse nur neu setzen, wenn sie sich geändert hat (neu setzen leert die Leinwand – das war das Flackern beim Ziehen) */
  const hr=m.host.getBoundingClientRect(),rs=m._pendFit||!m.cv.width||Math.abs(hr.width-m.W)>0.5||Math.abs(hr.height-m.H)>0.5;if(rs)m.resize();m.setOverlay({lines:o.lines,marks:o.marks||[]},b,fk);if(!rs)m._settle()}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-lymaptg]');if(!b)return;const g=b.closest('.lymapw'),on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on?'true':'false');g.classList.toggle('lyoff',!on);if(on){const h=g.querySelector('.lymap'),m=LM[h.dataset.lymap];if(m)setTimeout(()=>{m.resize();m.draw()},30)}});
window.BWLAY={repaint,paintMap,LM,mount,fromLevels,render,pathFull,setZ:(id,z)=>{const s=ST[id];if(s&&s.c)setZ(s.c,z)},state:id=>ST[id],live:id=>!!(ST[id]&&ST[id].live)};
/* setZ von aussen (Tests, Echtlauf) braucht den Kontext */
const r0=render;window.BWLAY.render=(root,c)=>{const o=r0(root,c);if(ST[c&&c.id])ST[c.id].c=c;/* Fahrreiter: Karte neben den Schichten gleich zeichnen (Region zeichnet selbst) */if(o&&c&&c.onPick&&c.id!=='region')try{c.onPick(o.z,o.path)}catch(e){}return o};
})();
