/* Einstiegsseite: Umschalter Monat/Jahr, weiche Einblendungen, Filme erst sichtbar abspielen, Demo «Schieb den Ballon durch die Schichten».
   Keine Tracker, keine Abrufe ausser den eigenen Filmen. Bei «weniger Bewegung»: keine Filme, keine Einblendungen. */
(function(){
var rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches),IO=window.IntersectionObserver;
function per(k){document.querySelectorAll('[data-per]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.per===k?'true':'false')});
  document.querySelectorAll('.pr b[data-m],.pr .was,.per,.sv[data-m]').forEach(function(e){e.textContent=e.getAttribute('data-'+k)})}
document.querySelectorAll('[data-per]').forEach(function(b){b.addEventListener('click',function(){per(b.dataset.per)})});
/* Einblendungen */
var rv=document.querySelectorAll('.rv');
if(rm||!IO)rv.forEach(function(e){e.classList.add('vis')});
else{var o=new IO(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.classList.add('vis');o.unobserve(x.target)}})},{rootMargin:'0px 0px -8% 0px'});rv.forEach(function(e){o.observe(e)})}
/* Filme: Quelle erst setzen, wenn sichtbar; ausserhalb anhalten */
var vs=document.querySelectorAll('.loop video');
if(!rm&&IO&&vs.length){var vo=new IO(function(es){es.forEach(function(x){var v=x.target;
  if(x.isIntersecting){if(!v.dataset.ld){v.dataset.ld=1;var wm=!!(v.canPlayType&&v.canPlayType('video/webm; codecs="vp9"'));v.src=wm?v.dataset.webm:v.dataset.mp4;v.addEventListener('playing',function(){v.classList.add('on')})}var p=v.play&&v.play();if(p&&p.catch)p.catch(function(){})}
  else if(v.pause)v.pause()})},{threshold:.25});vs.forEach(function(v){vo.observe(v)})}
/* Demo: Windschichten (Höhe m, woher °, km/h), Fahrt 90 min auf gewählter Höhe – alles erfundene Beispieldaten */
var dm=document.getElementById('demo');if(!dm)return;
var L=JSON.parse(dm.getAttribute('data-layers')),T=JSON.parse(dm.getAttribute('data-t')),r=document.getElementById('dr'),ly=document.getElementById('dly'),mp=document.getElementById('dmap'),NS='http://www.w3.org/2000/svg';
function wAt(z){if(z<=L[0][0])return L[0];for(var i=1;i<L.length;i++)if(z<=L[i][0]){var a=L[i-1],b=L[i],f=(z-a[0])/(b[0]-a[0]),d=((b[1]-a[1]+540)%360)-180;return[z,(a[1]+f*d+360)%360,a[2]+f*(b[2]-a[2])]}return L[L.length-1]}
function el(n,at,p){var e=document.createElementNS(NS,n);for(var k in at)e.setAttribute(k,at[k]);(p||ly).appendChild(e);return e}
function path(z){var x=380,y=200,pts=[[x,y]],s=1.15;for(var m=0;m<90;m+=10){var w=wAt(z),dr=(w[1]+180+m*0.25)*Math.PI/180,km=w[2]*10/60;x+=Math.sin(dr)*km*s;y-=Math.cos(dr)*km*s;pts.push([x,y])}return pts}
function draw(){var z=+r.value;document.getElementById('dz').textContent=z;while(ly.firstChild)ly.removeChild(ly.firstChild);while(mp.firstChild)mp.removeChild(mp.firstChild);
  /* links: Schichten mit Pfeilen */
  el('text',{x:18,y:26,'font-size':13,'font-weight':700,fill:'#003a75'}).textContent='m';
  for(var h=500;h<=3500;h+=500){var y=310-(h-300)/3200*270;el('line',{x1:40,x2:210,y1:y,y2:y,stroke:'#c9d8e6','stroke-dasharray':'3 4'});el('text',{x:12,y:y+4,'font-size':11,fill:'#56657a'}).textContent=h}
  for(var hz=400;hz<=3400;hz+=375){var w=wAt(hz),yy=310-(hz-300)/3200*270,a=(w[1]+180)*Math.PI/180,len=10+w[2]*0.7,cx=125,dx=Math.sin(a)*len/2,dy=-Math.cos(a)*len/2,act=Math.abs(hz-z)<190;
    el('line',{x1:cx-dx,y1:yy-dy,x2:cx+dx,y2:yy+dy,stroke:act?'#008bd2':'#8ea3b8','stroke-width':act?4:2.5,'stroke-linecap':'round'});el('circle',{cx:cx+dx,cy:yy+dy,r:act?4.5:3,fill:act?'#008bd2':'#8ea3b8'})}
  var yb=310-(z-300)/3200*270;el('g',{transform:'translate(225 '+(yb-14)+')'}).innerHTML='<ellipse cx="0" cy="0" rx="10" ry="12" fill="#008bd2"/><rect x="-4" y="14" width="8" height="6" fill="#8a6136"/>';
  /* rechts: Karte mit allen Höhen (blass) und der gewählten (kräftig) */
  el('rect',{x:270,y:20,width:270,height:300,rx:12,fill:'#f7fbff',stroke:'#c9d8e6'},mp);
  for(var g=320;g<540;g+=50)el('line',{x1:g,x2:g,y1:24,y2:316,stroke:'#e3edf6'},mp);for(var gy=60;gy<320;gy+=50)el('line',{x1:274,x2:536,y1:gy,y2:gy,stroke:'#e3edf6'},mp);
  for(var q=500;q<=3500;q+=750){var P=path(q);el('polyline',{points:P.map(function(p){return p.join(',')}).join(' '),fill:'none',stroke:'#b8c8d8','stroke-width':2},mp)}
  var Q=path(z);el('polyline',{points:Q.map(function(p){return p.join(',')}).join(' '),fill:'none',stroke:'#008bd2','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round'},mp);
  el('circle',{cx:380,cy:200,r:6,fill:'#18864b'},mp);var e=Q[Q.length-1];el('circle',{cx:e[0],cy:e[1],r:6,fill:'#fff',stroke:'#008bd2','stroke-width':3},mp);
  el('text',{x:528,y:40,'font-size':12,'font-weight':700,fill:'#56657a','text-anchor':'end'},mp).textContent='N ↑';
  var w0=wAt(z),km=0;for(var i=1;i<Q.length;i++)km+=Math.hypot(Q[i][0]-Q[i-1][0],Q[i][1]-Q[i-1][1])/1.15;var to=(w0[1]+180)%360;
  document.getElementById('dout').textContent=T.at+' '+z+' m: '+T.from+' '+Math.round(w0[1])+'°, '+Math.round(w0[2])+' km/h → '+T.after+' ≈ '+Math.round(km)+' km, '+T.east+' '+Math.round(to)+'°'}
r.addEventListener('input',draw);draw();
})();
