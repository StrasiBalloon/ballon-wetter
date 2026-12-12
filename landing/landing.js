/* Einstiegsseite: Umschalter Monat/Jahr, weiche Einblendungen, Filme erst sichtbar abspielen, Demo «Schieb den Ballon durch die Schichten».
   Keine Tracker, keine Abrufe ausser den eigenen Filmen. Bei «weniger Bewegung»: keine Filme, keine Einblendungen. */
(function(){
var rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches),IO=window.IntersectionObserver;
/* Laufzeit und Währung: alle Preise stehen in der Seite (data-v / data-vc), Umschalten ohne Netzabruf; Währung gemerkt (Vorgabe CHF) */
var PER='y',CUR='CHF';try{var c0=localStorage.getItem('bmCur');if(/^(CHF|EUR|USD)$/.test(c0||''))CUR=c0}catch(e){}
function show(){document.querySelectorAll('[data-per]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.per===PER?'true':'false')});document.querySelectorAll('[data-cur]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.cur===CUR?'true':'false')});
  document.querySelectorAll('.per').forEach(function(e){e.textContent=e.getAttribute('data-'+PER)});document.querySelectorAll('.cu').forEach(function(e){e.textContent=CUR});
  document.querySelectorAll('[data-v]').forEach(function(e){try{e.textContent=JSON.parse(e.getAttribute('data-v'))[CUR][PER]}catch(x){}});document.querySelectorAll('[data-vc]').forEach(function(e){try{e.textContent=JSON.parse(e.getAttribute('data-vc'))[CUR]}catch(x){}})}
document.querySelectorAll('[data-per]').forEach(function(b){b.addEventListener('click',function(){PER=b.dataset.per;show()})});
document.querySelectorAll('[data-cur]').forEach(function(b){b.addEventListener('click',function(){CUR=b.dataset.cur;try{localStorage.setItem('bmCur',CUR)}catch(e){}show()})});
if(CUR!=='CHF')show();
/* Einblendungen */
var rv=document.querySelectorAll('.rv');
if(rm||!IO)rv.forEach(function(e){e.classList.add('vis')});
else{var o=new IO(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.classList.add('vis');o.unobserve(x.target)}})},{rootMargin:'0px 0px -8% 0px'});rv.forEach(function(e){o.observe(e)})}
/* Filme: Quelle erst setzen, wenn sichtbar; ausserhalb anhalten */
var vs=document.querySelectorAll('.loop video');
if(!rm&&IO&&vs.length){var vo=new IO(function(es){es.forEach(function(x){var v=x.target;
  if(x.isIntersecting){if(!v.dataset.ld){v.dataset.ld=1;var wm=!!(v.canPlayType&&v.canPlayType('video/webm; codecs="vp9"'));v.src=wm?v.dataset.webm:v.dataset.mp4;v.addEventListener('playing',function(){v.classList.add('on')})}var p=v.play&&v.play();if(p&&p.catch)p.catch(function(){})}
  else if(v.pause)v.pause()})},{threshold:.25});vs.forEach(function(v){vo.observe(v)})}
/* Demo «Schieb den Ballon durch die Schichten»: erfundene Windschichten (Höhe m, woher °, km/h), Fahrt 90 min auf der gewählten Höhe.
   Karte: OpenTopoMap-Kacheln (einzige Ausnahme von «nichts von fremden Servern»), erst geladen, wenn die Demo sichtbar wird.
   Fällt der Kachelabruf aus, bleibt die gezeichnete Landschaft (Rückfall). */
var dm=document.getElementById('demo');if(!dm)return;
var L=JSON.parse(dm.getAttribute('data-layers')),T=JSON.parse(dm.getAttribute('data-t')||'{}'),S0=(dm.getAttribute('data-start')||'47.6,10').split(',').map(Number),NS='http://www.w3.org/2000/svg';
var r=document.getElementById('dr'),ov=document.getElementById('dov'),pf=document.getElementById('dpf'),tl=document.getElementById('dtiles'),att=document.getElementById('datt');
var W=640,H=420,z=+r.value,anim=null;
/* Fahrt in Metern (Ost, Nord); daraus Zoomstufe und Lage des Starts so, dass der ganze Fächer ins Bild passt */
function pathM(h){var x=0,y=0,P=[[0,0]];for(var m=0;m<90;m+=10){var w=wAt(h),d=(w[1]+180+m*0.25)*Math.PI/180,mm=w[2]/3.6*600;x+=Math.sin(d)*mm;y+=Math.cos(d)*mm;P.push([x,y])}return P}
var bx=[0,0,0,0];for(var hq=300;hq<=3500;hq+=100)pathM(hq).forEach(function(p){bx[0]=Math.min(bx[0],p[0]);bx[1]=Math.max(bx[1],p[0]);bx[2]=Math.min(bx[2],p[1]);bx[3]=Math.max(bx[3],p[1])});
/* gebrochene Zoomstufe: Fächer füllt ~85 % des Bildes; Kacheln der ganzen Stufe darunter, entsprechend vergrössert */
var M0=156543.03*Math.cos(S0[0]*Math.PI/180),Zf=Math.min(11,Math.log2(Math.min(W*0.85*M0/Math.max(1,bx[1]-bx[0]),H*0.82*M0/Math.max(1,bx[3]-bx[2])))),Z=Math.floor(Zf),TS=256*Math.pow(2,Zf-Z);
var mpp=M0/Math.pow(2,Zf),SX=(W-(bx[1]-bx[0])/mpp)/2-bx[0]/mpp,SY=(H-(bx[3]-bx[2])/mpp)/2+bx[3]/mpp;
function wAt(h){if(h<=L[0][0])return L[0];for(var i=1;i<L.length;i++)if(h<=L[i][0]){var a=L[i-1],b=L[i],f=(h-a[0])/(b[0]-a[0]),d=((b[1]-a[1]+540)%360)-180;return[h,(a[1]+f*d+360)%360,a[2]+f*(b[2]-a[2])]}return L[L.length-1]}
function el(n,at,p){var e=document.createElementNS(NS,n);for(var k in at)e.setAttribute(k,at[k]);p.appendChild(e);return e}
function clr(p){while(p.firstChild)p.removeChild(p.firstChild)}
/* Farbe nach Windstärke (wie in der App: ruhig grün → stark rot) */
function col(k){return k<12?'#2e9d5b':k<22?'#8fbf2f':k<32?'#e0b000':k<45?'#ec7a1c':'#d63a2f'}
/* Fahrt 90 min in 10-min-Schritten, Pixel der Karte (Wind dreht leicht mit der Zeit) */
function path(h){return pathM(h).map(function(p){return[SX+p[0]/mpp,SY-p[1]/mpp]})}
function pts(P){return P.map(function(p){return p[0].toFixed(1)+','+p[1].toFixed(1)}).join(' ')}
function balloon(p,x,y,s){var g=el('g',{transform:'translate('+x+' '+y+') scale('+(s||1)+')'},p);el('path',{d:'M0 -22 c-9 0 -14 7 -14 14 c0 9 8 15 11 20 h6 c3 -5 11 -11 11 -20 c0 -7 -5 -14 -14 -14z',fill:'#008bd2',stroke:'#fff','stroke-width':1.5},g);el('rect',{x:-3.5,y:13,width:7,height:6,rx:1,fill:'#8a6136'},g);return g}
var Y=function(h){return 395-(h-300)/3200*360},Hh=function(y){return Math.max(300,Math.min(3500,Math.round((300+(395-y)/360*3200)/50)*50))};
function prof(){clr(pf);el('rect',{x:0,y:0,width:220,height:420,rx:14,fill:'#f4f8fc'},pf);
  for(var h=500;h<=3500;h+=500){var y=Y(h);el('line',{x1:46,x2:214,y1:y,y2:y,stroke:'#d5e2ee'},pf);el('text',{x:40,y:y+4,'font-size':12,'text-anchor':'end',fill:'#56657a'},pf).textContent=h===3500?h+' m':h}
  for(var hz=450;hz<=3450;hz+=300){var w=wAt(hz),yy=Y(hz),a=(w[1]+180)*Math.PI/180,len=12+w[2]*0.55,cx=100,dx=Math.sin(a)*len/2,dy=-Math.cos(a)*len/2,c=col(w[2]),act=Math.abs(hz-z)<160,g=el('g',{opacity:act?1:.75},pf);
    el('line',{x1:cx-dx,y1:yy-dy,x2:cx+dx,y2:yy+dy,stroke:c,'stroke-width':act?5:3.5,'stroke-linecap':'round'},g);
    var hx=cx+dx,hy=yy+dy,ux=dx/(len/2),uy=dy/(len/2);el('path',{d:'M'+hx+' '+hy+' l'+(-ux*8-uy*5)+' '+(-uy*8+ux*5)+' M'+hx+' '+hy+' l'+(-ux*8+uy*5)+' '+(-uy*8-ux*5),stroke:c,'stroke-width':act?4:3,fill:'none','stroke-linecap':'round'},g);
    el('text',{x:214,y:yy+4,'font-size':10.5,'text-anchor':'end',fill:'#56657a'},g).textContent=Math.round(w[2])}
  el('line',{x1:46,x2:214,y1:Y(z),y2:Y(z),stroke:'#008bd2','stroke-width':2,'stroke-dasharray':'4 3'},pf);balloon(pf,165,Y(z)+2,1.15);
  pf.setAttribute('aria-valuenow',z);pf.setAttribute('aria-valuetext',z+' m')}
function map(){clr(ov);if(anim){cancelAnimationFrame(anim);anim=null}
  for(var q=500;q<=3500;q+=500)if(Math.abs(q-z)>120)el('polyline',{points:pts(path(q)),fill:'none',stroke:col(wAt(q)[2]),'stroke-opacity':.55,'stroke-width':2.5,'stroke-dasharray':'2 5','stroke-linecap':'round'},ov);
  var P=path(z),c=col(wAt(z)[2]);el('polyline',{points:pts(P),fill:'none',stroke:'#fff','stroke-width':9,'stroke-linecap':'round','stroke-linejoin':'round','stroke-opacity':.9},ov);el('polyline',{points:pts(P),fill:'none',stroke:c,'stroke-width':5,'stroke-linecap':'round','stroke-linejoin':'round'},ov);
  for(var i=3;i<P.length;i+=3)el('circle',{cx:P[i][0],cy:P[i][1],r:4,fill:'#fff',stroke:c,'stroke-width':2.5},ov);
  el('path',{d:'M'+SX+' '+(SY-12)+' l9 16 h-18z',fill:'#18864b',stroke:'#fff','stroke-width':2},ov);
  var b=balloon(ov,0,0,1.2),e=P[P.length-1];
  if(rm){b.setAttribute('transform','translate('+e[0]+' '+(e[1]-8)+') scale(1.2)');return}
  var t0=null,D=4200,seg=P.length-1;function step(ts){if(t0==null)t0=ts;var f=((ts-t0)%(D+900))/D;if(f>1)f=1;var k=Math.min(seg-1,Math.floor(f*seg)),u=f*seg-k,x=P[k][0]+(P[k+1][0]-P[k][0])*u,y=P[k][1]+(P[k+1][1]-P[k][1])*u;b.setAttribute('transform','translate('+x+' '+(y-8)+') scale(1.2)');anim=requestAnimationFrame(step)}
  if(window.requestAnimationFrame)anim=requestAnimationFrame(step)}
function stats(){var w=wAt(z),P=path(z),e=P[P.length-1],km=0;for(var i=1;i<P.length;i++)km+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1])*mpp/1000;
  var to=(Math.atan2(e[0]-SX,-(e[1]-SY))*180/Math.PI+360)%360,s=function(id,v){var x=document.getElementById(id);if(x)x.textContent=v};
  s('dz',z+' m');s('dw',Math.round(w[1])+'°');s('ds',Math.round(w[2])+' km/h');s('dd',Math.round(km)+' km '+(T.to||'→')+' '+Math.round(to)+'°')}
function draw(){r.value=z;prof();map();stats()}
function setZ(v){v=Math.max(300,Math.min(3500,Math.round(v/50)*50));if(v!==z){z=v;draw()}}
r.addEventListener('input',function(){setZ(+r.value)});
/* Ballon im Höhenprofil ziehen oder antippen; Tastatur (Pfeile) */
var drag=false;function yOf(ev){var b=pf.getBoundingClientRect();return (ev.clientY-b.top)/b.height*420}
pf.addEventListener('pointerdown',function(ev){drag=true;try{pf.setPointerCapture(ev.pointerId)}catch(e){}setZ(Hh(yOf(ev)));ev.preventDefault&&ev.preventDefault()});
pf.addEventListener('pointermove',function(ev){if(drag)setZ(Hh(yOf(ev)))});
pf.addEventListener('pointerup',function(){drag=false});pf.addEventListener('pointercancel',function(){drag=false});
pf.addEventListener('keydown',function(ev){var k=ev.key;if(k==='ArrowUp'||k==='ArrowRight'){setZ(z+100);ev.preventDefault&&ev.preventDefault()}else if(k==='ArrowDown'||k==='ArrowLeft'){setZ(z-100);ev.preventDefault&&ev.preventDefault()}});
draw();
/* Kacheln: erst wenn die Demo sichtbar ist; scheitert eine, bleibt die gezeichnete Landschaft */
function tiles(){if(!tl||tl.dataset.ld)return;tl.dataset.ld=1;var n=Math.pow(2,Z),lat=S0[0]*Math.PI/180,px=(S0[1]+180)/360*n*TS,py=(1-Math.log(Math.tan(lat)+1/Math.cos(lat))/Math.PI)/2*n*TS,x0=px-SX,y0=py-SY,bad=false,ok=0,need=0;
  for(var ty=Math.floor(y0/TS);ty<=Math.floor((y0+H)/TS);ty++)for(var tx=Math.floor(x0/TS);tx<=Math.floor((x0+W)/TS);tx++){need++;(function(tx,ty){var im=document.createElement('img');im.alt='';im.decoding='async';im.width=256;im.height=256;
    im.style.left=((tx*TS-x0)/W*100)+'%';im.style.top=((ty*TS-y0)/H*100)+'%';im.style.width=(TS/W*100)+'%';im.style.height=(TS/H*100)+'%';
    im.onload=function(){if(bad)return;ok++;if(ok===need){tl.classList.add('on');dm.classList.add('topo');if(att)att.hidden=false}};im.onerror=function(){bad=true;tl.classList.remove('on');dm.classList.add('nomap')};
    im.src='https://'+'abc'[(tx+ty)%3]+'.tile.opentopomap.org/'+Z+'/'+tx+'/'+ty+'.png';tl.appendChild(im)})(tx,ty)}}
if(IO){var to=new IO(function(es){es.forEach(function(x){if(x.isIntersecting){tiles();to.disconnect()}})},{rootMargin:'200px'});to.observe(dm)}
})();
