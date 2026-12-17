/* Balloon Manager – «Fahrt verfolgen»: EINE Ansicht ohne Fenster im Fenster, im Reiter Live-Cockpit (index.html) und als Seite track.html.
   Breit: links die Liste (Live jetzt, Geplant, Beendet; Filter «Alle»/«Meine Piloten»), rechts eine grosse Karte mit allen Live-Ballonen.
   Schmal (Handy): Karte oben, darunter die gewählte Fahrt mit ihren Werten, darunter die Liste. Ein Tipp in der Liste ODER auf einen Ballon
   in der Karte wählt die Fahrt: Karte folgt ihr (Spur, Plan, Modellbahnen), darunter Kernzahlen und einklappbar Plan/Modelle, Profile, Bordwerte.
   Auswahl in der Adresse: App /#live&f=<id>, Seite track.html#ride=<id>; für Link-Besucher track.html#v=<Schlüssel>. «Zurück» stellt die vorige Auswahl her.
   Gewählte Fahrt: GPS-Status, Kacheln je Ballonart (Gas: Ballast; Heissluft: Gas/Hülle nur wenn gesendet),
   Bordwerte nur soweit das Gerät sie liefert, Karte mit Plan, Spur, Modellbahnen (ICON/ECMWF/GFS/Strasi), Soll/Ist, Modelle gegen Ist, Wind gemessen
   gegen Modell, Landeort-Prognosen, Profile, GPX/KML. Die Analyse rechnet das sendende Gerät (live.js) und legt sie auf den Server; hier wird nur angezeigt.
   Zugang: alle Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat (Server prüft), und – nur für eine Fahrt, nur ansehen, ohne Konto –
   wer vom Piloten den Ansichts-Link (#v=<Schlüssel>) bekommt. Die reinen Funktionen stehen in window.BWTK (Test: test/t_page.js). */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const R=Math.PI/180;
/* Landeort als Ortsname («12 km NO von Burgdorf») wie in der App (far.js placeTxt, Wunsch David 16.12.2026); auf track.html ohne far.js aus den
   Ortsnamen der Grundkarte (map.js MapData.labels, nächster grösserer Ort im Umkreis 50 km). Ohne Ortsdaten Koordinaten. */
const plc=(la,lo)=>{try{if(root.BWF&&root.BWF.placeTxt)return String(root.BWF.placeTxt(la,lo))}catch(_){}const Bc=root.B,L=(root.MapData&&root.MapData.labels)||[];let b=null,bs=1e9,bd=0;
  if(Bc&&Bc.dist)for(const l of L){if(l.k!=='pl')continue;const d=Bc.dist(la,lo,l.lat,l.lon);if(d>50)continue;const w=l.need!=null?(l.need<=60?0.3:l.need<=150?0.5:l.need<=300?0.8:1):([0.3,0.5,0.8,1][l.r]||1),sc=Math.max(d,0.5)*w;if(sc<bs){bs=sc;b=l;bd=d}}
  return b?(bd<3?'bei '+b.t:Math.round(bd)+' km '+Bc.rose(Bc.bearing(b.lat,b.lon,la,lo))+' von '+b.t):la.toFixed(3)+'°N '+lo.toFixed(3)+'°E'};
const distKm=(a,b)=>{const x=(b.lo-a.lo)*Math.cos((a.la+b.la)/2*R)*111.32,y=(b.la-a.la)*111.32;return Math.hypot(x,y)};
const nf=(v,n)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('de-CH',{minimumFractionDigits:n||0,maximumFractionDigits:n||0});
const p2=n=>String(n).padStart(2,'0');
/* Uhrzeiten in der Ortszeit des Startorts der Fahrt (r.tz, beim Anlegen mitgegeben) bzw. in der App wahlweise UTC (core.js) */
const zr=tz=>{if(tz)return tz;try{return S.ride&&S.ride.tz||null}catch(e){return null}},ZB=()=>root.B&&root.B.zfmt?root.B:null;
const clk=(t,tz)=>{const b=ZB();if(b)return b.zhm(t,zr(tz));const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
const fDT=(t,tz)=>{const b=ZB(),o={weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};return b?b.zfmt(t,o,zr(tz))+(b.Z.utc?' Z':''):new Date(t).toLocaleString('de-CH',o)};
const fD8=(t,tz)=>{const b=ZB(),o={day:'2-digit',month:'2-digit',year:'2-digit'};return b?b.zfmt(t,o,zr(tz)):new Date(t).toLocaleDateString('de-CH',o)};
/* einmal je Ansicht: «Zeiten: Ortszeit …, MEZ» */
const zNote=r=>{const b=ZB();if(!b||!r)return'';const x=b.zoneTxt(r.site||'',zr(r.tz),r.tStart||r.t0);return x?'<div class="note tzn">'+x+'</div>':''};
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
const STW={plan:'geplant',live:'läuft',landed:'gelandet',ended:'beendet'},TYW={hot:'Heissluft',gas:'Gasballon'};
/* Querabstand zur Bahn (wie BWC.crossTrack): nächster Punkt auf dem Polygonzug, Seite in Fahrtrichtung, Soll-Höhe und Soll-Zeit dort */
function crossTrack(path,lat,lon){if(!path||path.length<2)return null;let best=null;const en=(la,lo)=>[(lo-lon)*111320*Math.cos((la+lat)/2*R),(la-lat)*111320];
  for(let i=1;i<path.length;i++){const A=path[i-1],Bp=path[i],a=en(A.lat,A.lon),b=en(Bp.lat,Bp.lon),dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy;let f=L2>0?(-a[0]*dx-a[1]*dy)/L2:0;const raw=f;f=Math.max(0,Math.min(1,f));
    const qx=a[0]+f*dx,qy=a[1]+f*dy,d=Math.hypot(qx,qy);if(!best||d<best.dm){const za=A.alt,zb=Bp.alt;best={dm:d,i,raw,cr:dx*(-a[1])-dy*(-a[0]),alt:za!=null&&zb!=null?za+f*(zb-za):za!=null?za:zb,t:A.t&&Bp.t?A.t+f*(Bp.t-A.t):null}}}
  return{d:best.dm/1000,side:best.cr>0?'links':best.cr<0?'rechts':'auf der Bahn',alt:best.alt,t:best.t,off:(best.i===1&&best.raw<0)||(best.i===path.length-1&&best.raw>1)}}
/* Kacheln je Ballonart: nur Werte, die wirklich gesendet werden (keine leeren Kacheln, kein LiDAR) */
function tilesOf(type,P,ride){const l=P[P.length-1]||{},has=k=>P.some(p=>p[k]!=null),mo=motion(P)||{},vz=vario(P),td=dew(l.T,l.h),T=[];const row=(a,b)=>b==null?null:[a,b];
  T.push({h:'GPS',r:[row('Breite',l.la!=null?l.la.toFixed(5)+'°':null),row('Länge',l.lo!=null?l.lo.toFixed(5)+'°':null),row('GPS-Höhe',l.a!=null?nf(l.a)+' m · '+nf(l.a/0.3048)+' ft':null),row('Fahrt über Grund',mo.kmh!=null?nf(mo.kmh,1)+' km/h':null),row('Kurs',mo.hd!=null?String(Math.round(mo.hd)%360).padStart(3,'0')+'°':null),row('Satelliten',l.n!=null?String(l.n):null),row('Genauigkeit',l.acc!=null?'±'+nf(l.acc)+' m':null),row('Letzter Punkt',l.t?'vor '+ago(Date.now()-l.t):null)]});
  {const st=stats(P);if(P.length>1)T.push({h:'Fahrt',r:[row('Strecke',nf(st.dist,1)+' km'),row('Fahrzeit',ago(((ride.landed&&ride.landed.t)||st.t1)-st.t0)),row('Höchste Höhe',st.maxA!=null?nf(st.maxA)+' m':null)]})}
  T.push({h:type==='gas'?'Vario · Ventil/Ballast':'Vario',r:[row('Steigen/Sinken',vz!=null?(vz>0?'+':'')+nf(vz,1)+' m/s':null),row('Tendenz',vz!=null?varioWord(vz):null)]});
  if(type==='gas')T.push({h:'Ballast',r:[row('Restballast',ride.rb!=null?nf(ride.rb)+' kg':null),row('Abwürfe',(ride.drops||[]).length?String(ride.drops.length)+' · '+nf((ride.drops||[]).reduce((a,d)=>a+(d.kg||0),0))+' kg':null)]});
  else if(has('fu')||has('he'))T.push({h:'Brenner · Hülle',r:[row('Gasvorrat',l.fu!=null?nf(l.fu)+' %':null),row('Hüllentemperatur',l.he!=null?nf(l.he)+' °C':null)]});
  T.push({h:'Bordwerte',r:[row('Temperatur',l.T!=null?nf(l.T,1)+' °C':null),row('Luftdruck',l.p!=null?nf(l.p,1)+' hPa':null),row('Feuchte',l.h!=null?nf(l.h)+' %':null),row('Taupunkt',td!=null?nf(td,1)+' °C':null),row('Spread',td!=null?nf(l.T-td,1)+' °C':null),row('Akku Sender',l.bat!=null?nf(l.bat)+' %':null)]});
  return T.map(t=>({h:t.h,r:t.r.filter(Boolean)})).filter(t=>t.r.length)}
/* Gruppe der Übersicht */
function group(r,now){if(r.status==='plan')return'plan';if(r.status==='live')return'live';if(r.status==='landed'&&now-(r.inAt||r.landed&&r.landed.t||0)<6*36e5)return'live';return'done'}
function stats(pts){let d=0,mx=null,mn=null;for(let i=0;i<pts.length;i++){if(i)d+=distKm(pts[i-1],pts[i]);const z=pts[i].a;if(z!=null){mx=mx==null?z:Math.max(mx,z);mn=mn==null?z:Math.min(mn,z)}}
  return{dist:d,maxA:mx,minA:mn,t0:pts.length?pts[0].t:null,t1:pts.length?pts[pts.length-1].t:null}}
const altCol=z=>z==null?'#8a94a3':'hsl('+Math.round(230-Math.max(0,Math.min(1,z/4500))*230)+',80%,42%)';
const xe=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const iso=t=>new Date(t).toISOString().replace(/\.\d{3}Z$/,'Z');
/* GPX: Spur als trk (mit Zeit, Höhe), geplante Bahn als rte, Abwürfe und Landung als wpt */
function gpx(ride,pts){let s='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Balloon Manager" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>'+xe(ride.title)+'</name><desc>'+(TYW[ride.type]||'Ballon')+'fahrt</desc>'+(pts.length?'<time>'+iso(pts[0].t)+'</time>':'')+'</metadata>\n';
  for(const d of ride.drops||[])s+='<wpt lat="'+d.la+'" lon="'+d.lo+'">'+(d.a!=null?'<ele>'+d.a+'</ele>':'')+'<time>'+iso(d.t)+'</time><name>Ballastabwurf'+(d.kg?' '+d.kg+' kg':'')+'</name></wpt>\n';
  if(ride.landed)s+='<wpt lat="'+ride.landed.la+'" lon="'+ride.landed.lo+'">'+(ride.landed.a!=null?'<ele>'+ride.landed.a+'</ele>':'')+'<time>'+iso(ride.landed.t)+'</time><name>Landung</name></wpt>\n';
  if(ride.plan&&ride.plan.length>1)s+='<rte><name>Plan</name>'+ride.plan.map(p=>'<rtept lat="'+p.lat+'" lon="'+p.lon+'">'+(p.alt!=null?'<ele>'+p.alt+'</ele>':'')+(p.t?'<time>'+iso(p.t)+'</time>':'')+'</rtept>').join('')+'</rte>\n';
  s+='<trk><name>'+xe(ride.title)+'</name><trkseg>\n'+pts.map(p=>'<trkpt lat="'+p.la+'" lon="'+p.lo+'">'+(p.a!=null?'<ele>'+p.a+'</ele>':'')+'<time>'+iso(p.t)+'</time>'+(p.n!=null?'<sat>'+p.n+'</sat>':'')+'</trkpt>').join('\n')+'\n</trkseg></trk>\n</gpx>\n';return s}
/* KML: Spur in absoluter Höhe (für Google Earth als 3D-Linie), Plan gestrichelt in Grau, Start/Landung/Abwürfe als Punkte */
function kml(ride,pts){const ll=(lo,la,a)=>lo+','+la+','+(a!=null?a:0),pm=(n,lo,la,a,st)=>'<Placemark><name>'+xe(n)+'</name>'+(st?'<styleUrl>#'+st+'</styleUrl>':'')+'<Point><altitudeMode>absolute</altitudeMode><coordinates>'+ll(lo,la,a)+'</coordinates></Point></Placemark>\n';
  let s='<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+xe(ride.title)+'</name><description>'+(TYW[ride.type]||'Ballon')+'fahrt</description>\n<Style id="trk"><LineStyle><color>ffd28b00</color><width>3</width></LineStyle></Style><Style id="plan"><LineStyle><color>ff826b5b</color><width>2</width></LineStyle></Style><Style id="drop"><IconStyle><color>ff2257e0</color></IconStyle></Style>\n';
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
/* Reihenfolge der Liste: alphabetisch nach Pilot (de-CH, ohne Gross/Klein), bei gleichem Piloten die jüngste Fahrt zuerst */
function orderRides(L){const k=r=>(r.tStart||r.t0||r.created||0);return(L||[]).slice().sort((a,b)=>String(a.pilot||'').localeCompare(String(b.pilot||''),'de-CH',{sensitivity:'base'})||k(b)-k(a))}
/* erste Fakten einer Zeile, ohne Klick: Zeit seit letztem Punkt, Fahrzeit, Höhe, Geschwindigkeit, Kurs, Vario, Distanz vom Start */
function rowFacts(r,now){const l=r.last,F=[];if(!l)return F;F.push(['letzter Punkt','vor '+ago(now-l.t)]);if(r.tStart)F.push(['Fahrzeit',ago(((r.landed&&r.landed.t)||l.t)-r.tStart)]);
  if(l.a!=null)F.push(['Höhe',nf(l.a)+' m']);if(l.v!=null)F.push(['Fahrt',nf(l.v)+' km/h']);if(l.c!=null)F.push(['Kurs',String(Math.round(l.c)%360).padStart(3,'0')+'°']);if(l.vs!=null)F.push(['Vario',(l.vs>0?'+':'')+nf(l.vs,1)+' m/s']);
  if(r.p0)F.push(['vom Start',nf(distKm(r.p0,l),1)+' km']);return F}
/* Reihenfolge der Leiste «Meine Piloten»: live links, danach alphabetisch (de-CH, ohne Gross/Klein) */
const chipOrder=F=>(F||[]).slice().sort((a,b)=>(!!b.live-!!a.live)||String(a.name||'').localeCompare(String(b.name||''),'de-CH',{sensitivity:'base'}));
/* Zeile: die 4 wichtigsten Zahlen je Zustand und Ballonart (ohne Klick sichtbar) */
const crs=c=>c==null?'':' '+String(Math.round(c)%360).padStart(3,'0')+'°';
function rowNums(r,now){const l=r.last,g=group(r,now),N=[];
  if(g==='plan')return[['Start',r.t0?fDT(r.t0):'–']];
  if(g==='done'){const t0=r.tStart||r.t0;N.push(['Datum',t0?fD8(t0,r.tz):'–']);
    if(r.tStart&&l)N.push(['Fahrzeit',ago(((r.landed&&r.landed.t)||l.t)-r.tStart)]);if(r.dist)N.push(['Strecke',nf(r.dist,1)+' km']);if(r.maxA!=null)N.push(['max. Höhe',nf(r.maxA)+' m']);return N.slice(0,4)}
  if(!l)return N;N.push(['Höhe',l.a!=null?nf(l.a)+' m':'–']);
  if(r.type==='gas'&&(l.rb!=null||r.rb!=null))N.push(['Ballast',nf(l.rb!=null?l.rb:r.rb)+' kg']);else if(l.v!=null)N.push(['Fahrt',nf(l.v)+' km/h']);else if(r.dist)N.push(['Strecke',nf(r.dist,1)+' km']);
  N.push(['Fahrzeit',r.tStart?ago(((r.landed&&r.landed.t)||l.t)-r.tStart):'–']);N.push(['vom Start',r.p0?nf(distKm(r.p0,l),1)+' km':'–']);return N}
/* Kernzahlen der gewählten Fahrt: Reihenfolge je Ballonart (Gas: Ballast gleich nach der Höhe); «letzte Meldung» tickt in der Ansicht */
function coreNums(type,P,ride){const l=P[P.length-1]||ride.last||{},mo=motion(P)||{},vz=vario(P),st=stats(P),N=[];
  N.push(['Höhe',l.a!=null?nf(l.a)+' m':'–',l.a!=null?nf(l.a/0.3048)+' ft':'']);
  const rb=l.rb!=null?l.rb:ride.rb;if(type==='gas')N.push(['Restballast',rb!=null?nf(rb)+' kg':'–',(ride.drops||[]).length?(ride.drops.length+' Abwürfe'):'']);
  N.push(['Fahrt',mo.kmh!=null?nf(mo.kmh,mo.kmh<10?1:0)+' km/h':'–','über Grund']);
  N.push(['Richtung',mo.hd!=null?crs(mo.hd).trim():'–',mo.hd!=null&&root.B&&root.B.rose?'nach '+root.B.rose(mo.hd):'']);
  N.push(['Vario',vz!=null?(vz>0?'+':'')+nf(vz,1)+' m/s':'–',vz!=null?varioWord(vz):'']);
  if(type!=='gas'&&l.fu!=null)N.push(['Gasvorrat',nf(l.fu)+' %','']);
  N.push(['Fahrzeit',st.t0?ago(((ride.landed&&ride.landed.t)||st.t1)-((ride.tStart&&ride.tStart<=st.t0+6e5)?ride.tStart:st.t0)):'–','']);
  N.push(['Strecke',P.length>1?nf(st.dist,1)+' km':'–',ride.p0&&l.la!=null?nf(distKm(ride.p0,l),1)+' km Luftlinie':'']);
  return N}
/* Meldungen zu Push, Favoriten und Live: Code → kurzer Grund mit nächster Handlung (nie «Fehler» oder «HTTP 403»). Die Server-Codes stehen in lib/track.js WHY. */
const MSG={login:'Bitte zuerst anmelden.',verify:'Bitte zuerst deine E-Mail-Adresse bestätigen (Link in der Anmeldemail).',
  track:'Dein Konto ist für Live-Tracking nicht freigeschaltet – bitte beim Betreiber melden.',
  denied:'Benachrichtigungen sind im Browser blockiert – in den Seiteneinstellungen erlauben.',
  perm:'Ohne Erlaubnis keine Nachricht – der Favorit ist trotzdem gespeichert.',
  ios:'Auf dem iPhone: App zuerst zum Home-Bildschirm hinzufügen (iOS 16.4+).',
  unsupported:'Dieses Gerät/Browser unterstützt keine Push-Nachrichten.',
  renewed:'Abo war veraltet, wurde erneuert – bitte nochmals versuchen.',
  subfail:'Das Abo konnte auf diesem Gerät nicht angelegt werden – Seite neu laden und nochmals versuchen.',
  nokeys:'Benachrichtigungen sind auf dem Server noch nicht bereit – bitte später nochmals versuchen.',
  badsub:'Das Abo dieses Geräts ist ungültig – Benachrichtigung aus- und wieder einschalten.',
  net:'Keine Verbindung zum Server – bitte später nochmals versuchen.',
  limit:'Zu viele Suchen – bitte eine Minute warten.',pilot:'Pilot nicht gefunden – vielleicht hat er Live-Tracking abgeschaltet.',
  gone:'Diese Fahrt gibt es nicht mehr – sie wurde gelöscht oder ist abgelaufen.',owner:'Nur der Pilot dieser Fahrt kann das ändern.',
  ended:'Die Fahrt ist beendet – es werden keine Punkte mehr angenommen.',token:'Das Geräte-Token ist ungültig – in «Fahrt verwalten › Erweitert» ein neues erzeugen.',
  locked:'Zu viele Fehlversuche – bitte in 15 Minuten nochmals versuchen.',store:'Der Speicher ist gerade nicht erreichbar – bitte später nochmals versuchen.',
  trip:'Die gespeicherte Fahrt gibt es nicht mehr – bitte in «Meine Fahrten» neu wählen.',maxact:'Zu viele offene Fahrten – bitte zuerst eine beenden oder löschen.',
  nopos:'Noch keine Position – eine Landung kann erst nach dem ersten Punkt gemeldet werden.',early:'Nachrechnen geht erst, wenn die Fahrt beendet ist.',
  action:'Das kennt der Server nicht – bitte die Seite neu laden (veraltete Version).',other:'Das hat nicht geklappt – bitte die Seite neu laden und nochmals versuchen.'};
/* Text zu einer Antwort ({code, reason}), einem Code oder einem Fehlerobjekt; übersetzt, wenn die App eine andere Sprache zeigt */
function why(x){const c=typeof x==='string'?x:x&&x.code;let t=MSG[c]||(x&&typeof x==='object'&&x.reason&&!/^(fehler|error|http)\b/i.test(String(x.reason))?String(x.reason):'')||(x&&x.name==='TypeError'?MSG.net:MSG.other);
  try{if(root.BWT&&root.BWI&&root.BWI.lang!=='de')t=root.BWT(t)}catch(e){}return t}
/* Push auf diesem Gerät sicherstellen: Abo anlegen oder – wenn es zu einem alten Schlüssel gehört oder der Server es verworfen hat – still erneuern.
   ask=false: nie nach der Erlaubnis fragen (Abgleich beim Öffnen). → {ok, renewed} oder {code} */
const u8k=s=>Uint8Array.from(atob(String(s).replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((String(s).length+3)%4)),c=>c.charCodeAt(0));
function sameKey(sub,pub){try{const k=sub&&sub.options&&sub.options.applicationServerKey;if(!k)return true;const a=new Uint8Array(k),b=u8k(pub);return a.length===b.length&&a.every((v,i)=>v===b[i])}catch(e){return true}}
async function pushEnsure(pub,o){o=o||{};const N=root.navigator||{},ios=/iPhone|iPad/.test(N.userAgent||''),pm=root.Notification;
  if(!('serviceWorker' in N)||!('PushManager' in root)||!pm)return{code:ios&&!(root.matchMedia&&root.matchMedia('(display-mode: standalone)').matches)?'ios':'unsupported'};
  if(!pub)return{code:'nokeys'};if(pm.permission==='denied')return{code:'denied'};
  if(pm.permission!=='granted'){if(!o.ask)return{code:'perm'};let p='default';try{p=await pm.requestPermission()}catch(e){}if(p!=='granted')return{code:p==='denied'?'denied':'perm'}}
  try{let reg=await N.serviceWorker.getRegistration();if(!reg)reg=await N.serviceWorker.register('/sw.js');reg=await N.serviceWorker.ready;
    let sub=await reg.pushManager.getSubscription(),renewed=false;
    if(sub&&(!sameKey(sub,pub)||o.stale)){try{await sub.unsubscribe()}catch(e){}sub=null;renewed=true}
    if(!sub){try{sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8k(pub)})}catch(e){return{code:e&&e.name==='NotAllowedError'?'denied':'subfail'}}}
    const post=o.post||(async b=>{const r=await fetch('/api/track/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json().catch(()=>({code:'other'}))});
    const j=await post({action:'sub',sub:sub.toJSON()});if(!j||!j.ok)return{code:(j&&j.code)||'subfail'};return{ok:true,renewed:renewed||!!j.was}}
  catch(e){return{code:e&&e.name==='TypeError'?'net':'subfail'}}}
root.BWTK={chipOrder,MSG,why,pushEnsure,sameKey,rowNums,coreNums,orderRides,rowFacts,crossTrack,tilesOf,TYW,merge,dew,vario,varioWord,motion,ago,fixState,countdown,group,stats,gpx,kml,profSvg,altCol,distKm,STW};

/* Auswahl in der Adresse. App (index.html): #live&f=<id> – wie #fahrten&…; ein «&» im Hash hält auch den App-Start (flow.js) davon ab, auf «Region»
   umzuschalten. Der Reiter-Umschalter (alps.js) kennt nur «#live» als Ganzes: darum liest er beim Laden und bei hashchange kurz «#live»
   (siehe unten), danach steht die Auswahl wieder im Hash. Seite track.html: #ride=<id> (Push-Nachrichten, Lesezeichen, Cockpit-Link), auch #f=<id>. */
function selFrom(search,hash,page){const h=String(hash||'');const m=page?/[#&](?:ride|f)=([a-f0-9]{16})/.exec(h):/^#live&(?:[^#]*&)?f=([a-f0-9]{16})/.exec(h);return m?m[1]:null}
function selUrl(path,search,hash,id,page){if(page)return path+String(search||'')+(id?'#ride='+id:'');
  const q=String(search||'').replace(/^\?/,'').split('&').filter(x=>x&&!/^f=/.test(x));return path+(q.length?'?'+q.join('&'):'')+'#live'+(id?'&f='+id:'')}
/* Ballone auf der Karte: Fahrten der Gruppe «Live» mit Position, nach Filter; Treffer beim Antippen (Symbol steht über dem Punkt, Korb unten) */
function mapRides(L,now,keep){return(L||[]).filter(r=>r.last&&r.last.la!=null&&group(r,now)==='live'&&(!keep||keep(r)))}
function hitMark(M,x,y,X,Y){let best=null,bd=24;for(const m of M||[]){const sx=X(m.lon),sy=Y(m.lat);for(const oy of[0,-12,-24]){const d=Math.hypot(sx-x,sy+oy-y);if(d<bd){bd=d;best=m.rid}}}return best}
Object.assign(root.BWTK,{selFrom,selUrl,mapRides,hitMark});

/* ---------- Ansicht (track.html und Reiter «Live-Cockpit») ---------- */
if(typeof document==='undefined'||typeof document.getElementById!=='function')return;
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const PAGE=!!document.getElementById('tk-app');
if(PAGE&&/[?&]embed=1/.test(location.search))document.documentElement.classList.add('embed');
const TRK=location.origin+'/track.html';
let app=null,msgEl=null,started=false;
const msg=(t,c)=>{if(!msgEl)return;msgEl.className='msg '+(c||'err');msgEl.textContent=t||''};
const S={rides:[],ride:null,pts:[],since:0,map:null,poll:null,lpoll:null,tick:null,tok:'',vl:'',vk:null,ana:null,anaAt:0,sel:null,rid:null,filt:'all',pil:null,pilHtml:'',open:{},marks:[]};
try{if(localStorage.getItem('bwTkF')==='mine')S.filt='mine'}catch(e){}
const api=async(u,b)=>{const r=await fetch(u,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'});
  if(r.status===401){location.href='/login.html?r='+encodeURIComponent(location.pathname+location.search+location.hash);throw new Error('login')}const j=await r.json().catch(()=>({error:true,code:r.status>=500?'store':'other'}));if(r.status===403&&j.code==='track'){noAccess();throw new Error('track')}return j};
function noAccess(){stop();stopList();if(app)app.innerHTML='<div class="card"><h1>Nicht freigeschaltet</h1><p>'+esc(why('track'))+' Wer vom Piloten einen Ansichts-Link hat, öffnet ihn direkt.</p><p><a href="/">Zur App</a></p></div>'}
function stop(){if(S.poll)clearInterval(S.poll);S.poll=null}
function stopList(){if(S.lpoll)clearInterval(S.lpoll);S.lpoll=null}
const rideId=()=>BWTK.selFrom(location.search,location.hash,PAGE);
/* Ansichts-Link: #v=<Fahrt>.<Schlüssel> – ohne Konto, nur diese Fahrt, nur lesend (nur auf track.html) */
const viewKey=()=>{if(!PAGE)return null;const m=/[#&]v=([a-f0-9]{16}\.[a-f0-9]{40})/.exec(location.hash);return m?m[1]:null};
const lamp=l=>'<span class="tk-l l'+l+'"></span>';
const NOTE='<div class="tk-foot"><h2>Datenschutz</h2>'+[
  ['Wer sieht mit?','Alle Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat, sehen laufende und beendete Fahrten mit allen Daten. Der Betreiber kann zur Betreuung des Dienstes Fahrten einsehen.'],
  ['Ansichts-Link','Wer vom Piloten den Link bekommt, sieht nur diese eine Fahrt – ohne Konto, nur lesend. Der Pilot kann ihn jederzeit widerrufen (gewählte Fahrt › Mehr).'],
  ['Wie lange wird gespeichert?','Beendete Fahrten bleiben dauerhaft im Fahrtenbuch, mit allen Punkten in voller Auflösung (höchstens 500 je Konto; ist es voll, läuft die älteste nach 30 Tagen ab, mit Hinweis). Nicht beendete Fahrten werden 30 Tage nach der Landung gelöscht.'],
  ['Löschen','Jede eigene Fahrt kannst du jederzeit löschen (gewählte Fahrt › Mehr › Löschen); beim Löschen des Kontos gehen alle Fahrten mit. Der Lerneintrag für das Strasi-Modell bleibt nur als anonyme Vergleichswerte.']
].map(x=>'<details><summary>'+x[0]+'</summary><p>'+x[1]+'</p></details>').join('')+'</div>';
const MCOL={icon_seamless:'#e67e22',ecmwf_ifs025:'#8e44ad',gfs_seamless:'#2e8b57',strasi:'#c2185b'};
const MapSym=(t,c,px)=>root.MapData&&root.MapData.balloonSvg?root.MapData.balloonSvg(t,px||30,c):'';
const wide=()=>!!(root.matchMedia&&root.matchMedia('(min-width:900px)').matches);
const shown=()=>!!(app&&app.isConnected&&app.getClientRects().length);

/* Stile: hier eingebettet, damit die App (index.html) und track.html dieselbe Ansicht zeigen. Alles unter .tk-v, nichts Globales. */
const CSS=[
'.tk-v{--tk-top:8px;display:flex;flex-direction:column;gap:12px;min-width:0}.tk-v.tk-inapp{--tk-top:60px}',
'.tk-v .tk-main{min-width:0;display:flex;flex-direction:column;gap:10px}.tk-v .tk-side{min-width:0}',
'.tk-v .tk-mapw{position:relative;min-width:0}.tk-v .tk-mapw .vmap{height:max(260px,50vh);min-height:260px;border-radius:12px}.tk-v .tk-mapw .vm-bar .vm-info{display:none}',
'.tk-v .tk-mn{margin:6px 2px 0;font-size:13.5px;color:var(--mut)}.tk-v .tk-mn[hidden]{display:none}.tk-v .tk-mn b{color:var(--fg)}',
'@media(min-width:900px){.tk-v{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);grid-template-areas:"side main";gap:16px;align-items:start}',
' .tk-v .tk-side{grid-area:side;position:sticky;top:var(--tk-top);max-height:calc(100vh - var(--tk-top) - 12px);overflow-y:auto;overscroll-behavior:contain;padding:2px 6px 2px 2px}',
' .tk-v .tk-main{grid-area:main}.tk-v .tk-mapw .vmap{height:min(62vh,640px)}.tk-v.tk-solo{grid-template-columns:minmax(0,1fr);grid-template-areas:"main"}}',
'.tk-v.tk-solo .tk-side{display:none}',
'.tk-v .tk-h1{margin:4px 0 10px;font-size:22px}.tk-v .tk-hh{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:0 0 8px}.tk-v .tk-hh h2{margin:0;font-size:18px}.tk-v .tk-hh a{font-size:13px}',
/* Filter und «Meine Piloten» */
'.tk-v .tk-flt{display:flex;gap:6px;margin:0 0 8px}.tk-v .tk-flt button{flex:1;margin:0;min-height:40px;padding:6px 10px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-weight:700;font-size:14px;box-shadow:none}',
'.tk-v .tk-flt button[aria-pressed=true]{background:var(--b1,#008bd2);border-color:var(--b1,#008bd2);color:#fff}',
'.tk-v .tk-pbar{margin:0 0 12px}.tk-v .tk-chips{display:flex;gap:8px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 2px 6px;scroll-snap-type:x proximity}.tk-v .tk-chips::-webkit-scrollbar{display:none}',
'.tk-v .tk-chip{flex:none;display:inline-flex;align-items:center;gap:7px;min-height:44px;margin:0;padding:6px 14px;border-radius:99px;border:2px solid var(--pc,#008bd2);background:var(--card);color:var(--pc,#008bd2);font-weight:800;font-size:14.5px;scroll-snap-align:start;box-shadow:none;cursor:pointer}',
'.tk-v .tk-chip.on{box-shadow:0 0 0 3px rgba(207,46,34,.18)}.tk-v .tk-chip .tk-dot{width:10px;height:10px}.tk-v .tk-chip span{white-space:nowrap}.tk-v .tk-mute{font-style:normal;font-size:12px;opacity:.8}',
'.tk-v .tk-chip.tk-add{border-style:dashed;border-color:var(--b1t,var(--b1));color:var(--b1t,var(--b1));font-size:20px;padding:4px 14px}.tk-v .tk-chip.tk-add span{font-size:14px;font-weight:700}',
'.tk-v .tk-fs{position:relative;margin-top:6px}.tk-v .tk-fs input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--line);border-radius:9px;font-size:16px;background:var(--card);color:var(--fg)}.tk-v .tk-fh{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:9px;margin-top:4px;background:var(--card)}.tk-v .tk-fh[hidden]{display:none}',
'.tk-v .tk-hit{background:none;color:var(--fg);border:0;border-bottom:1px solid var(--line);text-align:left;margin:0;border-radius:0;font-weight:600;min-height:44px}',
'.tk-v .tk-pp{position:relative;border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--card);margin:6px 0 0}.tk-v .tk-shh{display:flex;align-items:center;gap:10px;margin:0 44px 10px 0}.tk-v .tk-shh .tk-pi{font-size:18px}',
'.tk-v .tk-shl{display:block;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg);text-decoration:none;color:inherit;margin:0 0 10px}.tk-v .tk-shl .tk-nums{grid-template-columns:repeat(4,minmax(0,1fr))}',
'.tk-v .tk-tog{display:flex;align-items:center;gap:10px;min-height:44px;font-weight:700;margin:0 0 8px}.tk-v .tk-tog input{width:22px;height:22px}.tk-v .tk-rm2{width:100%;margin:0;min-height:44px}',
'.tk-v .tk-ppx{position:absolute;top:8px;right:8px;margin:0;min-height:36px;width:36px;padding:0;border-radius:50%;font-size:16px}',
'.tk-v .tk-fm{margin:6px 0 0}',
/* Liste */
'.tk-v .tk-sec{margin:0 0 16px}.tk-v .tk-sec>h2{display:flex;align-items:center;gap:8px;font-size:16px;margin:0 0 8px}.tk-v .tk-n{font-size:12.5px;font-weight:700;background:rgba(127,142,163,.18);color:var(--mut);border-radius:99px;padding:1px 8px}.tk-v .s-live>h2 .tk-n{background:#cf2e22;color:#fff}',
'.tk-v .tk-row{position:relative;display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:2px 10px;align-items:center;border:1px solid var(--line);border-radius:14px;padding:11px 10px 9px;margin:0 0 8px;background:var(--card);box-shadow:0 1px 3px rgba(0,58,117,.06);transition:border-color .15s,box-shadow .15s}',
'.tk-v .tk-row:hover{border-color:var(--b1t,var(--b1));box-shadow:0 3px 12px rgba(0,58,117,.12)}.tk-v .tk-row.g-live{border-left:5px solid #cf2e22}.tk-v .tk-row.g-done{opacity:.92}',
'.tk-v .tk-row.sel{border-color:var(--b1,#008bd2);box-shadow:0 0 0 2px var(--b1,#008bd2);opacity:1}',
'.tk-v .tk-ra{position:absolute;inset:0;border-radius:14px;z-index:1}.tk-v .tk-ra:focus-visible{outline:3px solid var(--b1);outline-offset:2px}',
'.tk-v .tk-star{position:relative;z-index:2;align-self:start;background:none;border:0;color:#b8860b;font-size:24px;line-height:1;padding:0 4px;margin:0;min-height:0;cursor:pointer;box-shadow:none}.tk-v .tk-star.on{color:#e0a800}@media(pointer:coarse){.tk-v .tk-star{min-width:44px;min-height:44px}.tk-v details>summary{min-height:40px}}',
'.tk-v .tk-sym{width:40px;display:flex;justify-content:center}.tk-v .tk-sym svg{display:block}.tk-v .tk-rm{min-width:0}.tk-v .tk-rh{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.tk-v .tk-pi{font-size:16.5px;font-weight:800;color:var(--pc,var(--b1))}',
'.tk-v .tk-rt{display:block;font-size:13px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tk-v .tk-ago{display:block;font-size:12.5px;color:#18864b;font-weight:600}.tk-v .tk-ago.old{color:#b97a00}',
'.tk-v .tk-st{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:800;letter-spacing:.06em;border-radius:99px;padding:3px 10px;line-height:1.2;color:#fff;background:#6b7584}.tk-v .tk-st.st-live{background:#cf2e22}.tk-v .tk-st.st-live.old{background:#a86d00}.tk-v .tk-st.st-landed{background:#18864b}.tk-v .tk-st.st-plan{background:var(--b1,#008bd2)}',
'.tk-v .tk-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#cf2e22;animation:tkb 1s ease-in-out infinite}.tk-v .tk-st .tk-dot{width:8px;height:8px;background:#fff}.tk-v .tk-st.old .tk-dot{animation:none}@keyframes tkb{50%{opacity:.25}}@media(prefers-reduced-motion:reduce){.tk-v .tk-dot{animation:none}}',
'.tk-v .tk-nums{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}.tk-v .tk-nums span{display:flex;flex-direction:column;min-width:0}.tk-v .tk-nums b{font-size:15px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tk-v .tk-nums small{font-size:11px;color:var(--mut)}',
'.tk-v .tk-cd{font-weight:800;color:var(--b2);font-variant-numeric:tabular-nums}.tk-v .tk-row .tk-cd{display:block;font-size:16px;margin-top:2px}@media(prefers-color-scheme:dark){.tk-v .tk-cd{color:var(--b3)}}',
'.tk-v .tk-empty{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border:1px dashed var(--line);border-radius:14px;padding:14px;background:var(--card)}.tk-v .tk-empty p{flex:1;min-width:160px;margin:0;font-size:14px;color:var(--mut)}.tk-v .tk-empty b{color:var(--fg)}.tk-v .tk-esym{opacity:.55}',
'.tk-v .tk-go{display:inline-block;background:var(--b1,#008bd2);color:#fff!important;text-decoration:none;font-weight:700;border-radius:10px;padding:10px 16px}.tk-v .tk-more{width:100%;margin:0}',
'.tk-v .tk-foot{font-size:13px;color:var(--mut);margin:6px 0 16px}.tk-v .tk-foot h2{font-size:15px;margin:0 0 6px;color:var(--fg)}.tk-v .tk-foot details{border-top:1px solid var(--line);padding:7px 2px}.tk-v .tk-foot details:last-child{border-bottom:1px solid var(--line)}.tk-v .tk-foot summary{font-weight:600;cursor:pointer}.tk-v .tk-foot p{margin:6px 0 2px}',
/* gewählte Fahrt */
'.tk-v .tk-det{min-width:0}.tk-v .tk-hint{border:1px dashed var(--line);border-radius:12px;padding:10px 12px;font-size:14px;color:var(--mut);background:var(--card);margin:0}.tk-v .tk-hint b{color:var(--fg)}',
'.tk-v .tk-hd{display:flex;gap:10px;align-items:center;margin:0 0 8px}.tk-v .tk-hm{min-width:0;flex:1}.tk-v .tk-hd .tk-pi{font-size:20px}.tk-v .tk-sub{font-size:13.5px;color:var(--mut);margin-top:2px}',
'.tk-v .tk-desel{flex:none;margin:0;min-height:40px;padding:6px 12px;border-radius:99px;font-size:13.5px;font-weight:700;white-space:nowrap}',
'.tk-v .tk-l{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px;vertical-align:-1px;background:#8a94a3}.tk-v .tk-l.l0{background:#18864b}.tk-v .tk-l.l1{background:#e0a800}.tk-v .tk-l.l2{background:#cf2e22}',
'.tk-v .tk-fix{border:1px solid var(--line);border-left:5px solid #8a94a3;background:var(--card);border-radius:10px;padding:8px 12px;margin:0 0 10px;font-size:14px}.tk-v .tk-fix.l0{border-left-color:#18864b}.tk-v .tk-fix.l1{border-left-color:#e0a800}.tk-v .tk-fix.l2{border-left-color:#cf2e22}',
'.tk-v .tk-big{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px;border:1px solid var(--line);border-radius:14px;padding:10px 12px;margin:0 0 12px;background:var(--card)}.tk-v .tk-big>span{display:flex;flex-direction:column;min-width:0}.tk-v .tk-big small{font-size:12px;color:var(--mut)}.tk-v .tk-big b{font-size:20px;font-variant-numeric:tabular-nums;white-space:nowrap}.tk-v .tk-big em{font-style:normal;font-size:11.5px;color:var(--mut)}',
'@media(max-width:640px){.tk-v .tk-big{grid-template-columns:repeat(3,minmax(0,1fr))}.tk-v .tk-big b{font-size:17px}.tk-v .tk-hd .tk-pi{font-size:18px}}',
'.tk-v .tk-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--mut);margin:6px 2px 0}.tk-v .tk-leg[hidden]{display:none}.tk-v .tk-leg i{display:inline-block;width:16px;height:4px;border-radius:2px;margin-right:5px;vertical-align:middle}.tk-v .tk-leg i.ds{background:repeating-linear-gradient(90deg,#5b6b82 0 5px,transparent 5px 8px)}',
'.tk-v .tk-fold{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:0 12px;margin:0 0 10px}.tk-v .tk-fold>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;min-height:44px}.tk-v .tk-fold>summary::-webkit-details-marker{display:none}',
'.tk-v .tk-fold>summary h2{margin:0;font-size:16px}.tk-v .tk-fold>summary::after{content:"▸";color:var(--b1t,var(--b1));font-size:16px}.tk-v .tk-fold[open]>summary::after{content:"▾"}.tk-v .tk-fold[open]{padding-bottom:10px}.tk-v .tk-fold h3{font-size:14px;margin:10px 0 4px}',
'.tk-v .tk-fold .card{box-shadow:none;border:0;padding:0;margin:0 0 10px;background:none}.tk-v .tk-fold .card h2{font-size:14.5px;margin:10px 0 6px}',
'.tk-v .tk-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}.tk-v .tk-s{padding:8px 10px;border-radius:10px;background:rgba(127,142,163,.10);border-left:4px solid var(--mut)}.tk-v .tk-s.l0{border-color:#18864b}.tk-v .tk-s.l1{border-color:#e0a800}.tk-v .tk-s.l2{border-color:#cf2e22}.tk-v .tk-s small,.tk-v .tk-s span{display:block;font-size:12px;color:var(--mut)}.tk-v .tk-s b{font-size:19px}',
'.tk-v .box{border-left:4px solid var(--mut);background:rgba(127,142,163,.1);padding:8px 10px;border-radius:6px;font-size:13px;margin:8px 0}.tk-v .box.l0{border-left-color:#18864b;background:rgba(24,134,75,.1)}',
'.tk-v .tw{overflow-x:auto}.tk-v td.lv0{color:#18864b}.tk-v td.lv1{color:#b97a00}.tk-v td.lv2{color:#cf2e22}@media(prefers-color-scheme:dark){.tk-v td.lv0{color:#5fd08f}.tk-v td.lv1{color:#f0c040}.tk-v td.lv2{color:#ff8a80}}',
'.tk-v .tk-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:8px 0 10px}.tk-v .tk-t{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.tk-v .tk-t h3{margin:0 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--b1t,var(--b1))}',
'.tk-v .tk-t div{display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-top:1px solid var(--line)}.tk-v .tk-t small{color:var(--mut)}.tk-v .tk-t b{font-variant-numeric:tabular-nums;text-align:right}',
'.tk-v .tk-prof{width:100%;height:auto;display:block}.tk-v .tk-prof text{font-size:11px;fill:var(--mut)}.tk-v .tk-prof .g{stroke:var(--line);stroke-width:1}.tk-v .tk-prof .ln{fill:none;stroke:#008bd2;stroke-width:2.4}.tk-v .tk-prof .pl{fill:none;stroke:#7d8ba0;stroke-width:1.8;stroke-dasharray:7 5}.tk-v .tk-prof .dr{stroke:#cf2e22;stroke-width:1.4;stroke-dasharray:3 3}.tk-v .tk-prof .pt{fill:#003a75}.tk-v .tk-prof .u{font-weight:700}@media(prefers-color-scheme:dark){.tk-v .tk-prof .pt{fill:#8cc4ef}}',
'.tk-v .tk-own{margin:0 0 10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.tk-v .tk-own>#tk-vl{flex-basis:100%}.tk-v .tk-own>#tk-vl:empty{display:none}.tk-v .tk-own .tk-adv[open]{flex-basis:100%}.tk-v .tk-ob{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.tk-v .tk-ob button{margin:0;font-size:13px;padding:6px 11px;min-height:36px}.tk-v .tk-own .tk-adv{font-size:13px}.tk-v .tk-own .tk-adv summary{padding:6px 4px;color:var(--mut);cursor:pointer}',
'.tk-v .tk-lk{background:none!important;border:0!important;color:var(--b1t,var(--b1))!important;padding:4px 6px!important;font-weight:600;text-decoration:underline;min-height:0!important;box-shadow:none!important;margin:0}',
'.tk-v .tk-tokb{margin-top:10px;padding:10px;border-radius:10px;background:rgba(224,168,0,.12)}.tk-v .tk-tokb code{display:block;margin:6px 0;font-size:14px;user-select:all;overflow-wrap:anywhere}.tk-v .btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.tk-v .btns button{margin:0;font-size:14px;padding:8px 12px;min-height:38px}',
'.tk-v .tk-exp{font-size:13px;color:var(--mut)}.tk-v .tzn{margin-top:2px}',
'@media(prefers-color-scheme:dark){.tk-v .tk-pi,.tk-v .tk-chip:not(.tk-add){color:color-mix(in srgb,var(--pc,#5cb8ee) 45%,#fff)}.tk-v .tk-st{background:#5b6472}.tk-v .tk-st.st-live{background:#cf2e22}.tk-v .tk-st.st-landed{background:#18864b}.tk-v .tk-st.st-plan{background:#0a6aa8}.tk-v .tk-st.st-live.old{background:#8a5a00}.tk-v .tk-ago{color:#5fd08f}.tk-v .tk-ago.old{color:#f0c040}}'
].join('\n');
function css(){if(document.getElementById('tk-css'))return;const st=document.createElement('style');st.id='tk-css';st.textContent=CSS;document.head.appendChild(st)}

/* Gerüst: EINE Fläche – Karte und gewählte Fahrt (main), Liste (side). Auf dem Handy untereinander in dieser Reihenfolge. */
function shell(){if(app)return app;css();app=document.createElement('div');app.className='tk-v'+(PAGE?'':' tk-inapp');
  app.innerHTML='<div class="tk-main"><div class="tk-mapw"><div id="tk-map" role="application" aria-label="Karte: Ballone in der Luft"></div><div id="tk-leg" class="tk-leg" hidden></div><p id="tk-mn" class="tk-mn" hidden></p></div><div id="tk-det" class="tk-det"></div></div><div id="tk-side" class="tk-side"></div>'+(PAGE?'':'<div id="tk-msg" class="msg" role="status"></div>');
  msgEl=PAGE?document.getElementById('msg'):app.querySelector('#tk-msg');bind();return app}

/* ----- Liste: eine Zeile je Fahrt mit den ersten Fakten; Tipp wählt sie (Karte folgt, Werte erscheinen) ----- */
async function list(){if(S.lpoll)return;S.lpoll=setInterval(loadList,15000);await loadList()}
async function loadList(){let j;try{j=await api('/api/track')}catch(e){return}if(!S.favLoaded)await favLoad();if(!j.rides){msg(why(j));return}S.rides=j.rides;if(j.admin&&!S.extLd){S.extLd=1;const sc=document.createElement('script');sc.src='track-admin.js';sc.onload=()=>{try{root.BWTKA&&root.BWTKA(I)}catch(e){}};document.head.appendChild(sc)}msg('');drawList();drawMap()}
/* Status einer Zeile: gross und sofort erkennbar – LIVE (rot, pulsierend), Signal alt (gelb), gelandet, beendet, geplant */
function stPill(r,now){const g=BWTK.group(r,now),fx=BWTK.fixState(r.last,now);
  if(r.status==='live')return'<span class="tk-st st-live'+(fx.lv?' old':'')+'"><i class="tk-dot"></i>LIVE</span>';
  if(r.status==='landed'&&g==='live')return'<span class="tk-st st-landed">GELANDET</span>';
  if(g==='plan')return'<span class="tk-st st-plan">GEPLANT</span>';return'<span class="tk-st st-ended">BEENDET</span>'}
const hrefOf=id=>BWTK.selUrl(location.pathname,location.search,location.hash,id,PAGE);
function row(r){const now=Date.now(),g=BWTK.group(r,now),fx=BWTK.fixState(r.last,now),N=BWTK.rowNums(r,now),sym=MapSym(r.type,r.col,34),on=r.id===S.sel;
  const sub=[r.site||r.title,TYW[r.type]].filter(Boolean).map(esc).join(' · ');
  const when=g==='plan'?'<span class="tk-cd" data-cd="'+r.t0+'">'+BWTK.countdown(r.t0,now)+'</span>':r.status==='live'&&r.last?'<span class="tk-ago'+(fx.lv?' old':'')+'">letzter Punkt vor <span data-ago="'+r.last.t+'">'+BWTK.ago(now-r.last.t)+'</span></span>':'';
  return'<div class="tk-row g-'+g+(on?' sel':'')+'" data-rid="'+r.id+'"><a class="tk-ra" href="'+esc(hrefOf(r.id))+'" data-open="'+r.id+'"'+(on?' aria-current="true"':'')+' aria-label="'+esc((r.pilot||'Pilot')+' – '+(r.title||'Fahrt')+(on?' (gewählt)':' wählen'))+'"></a><span class="tk-sym">'+sym+'</span>'+
    '<span class="tk-rm"><span class="tk-rh"><b class="tk-pi" style="--pc:'+(r.col||'#008bd2')+'">'+esc(r.pilot||'–')+'</b>'+stPill(r,now)+'</span><span class="tk-rt">'+sub+'</span>'+when+'</span>'+star(r)+
    (N.length&&g!=='plan'?'<span class="tk-nums">'+N.map(x=>'<span><b>'+esc(x[1])+'</b><small>'+x[0]+'</small></span>').join('')+'</span>':'')+'</div>'}
/* Reihenfolge: Live zuerst, dann Geplant, dann Beendet */
const SECT=[['live','Live jetzt'],['plan','Geplant'],['done','Beendet']];
const keepOf=()=>S.filt==='mine'&&!S.vk?(r=>r.mine||isFav(r.pid)):null;
function drawList(){const side=$('#tk-side');if(!side)return;if(S.vk){side.innerHTML='';return}
  const now=Date.now(),keep=keepOf(),R0=BWTK.orderRides(S.rides).filter(r=>!keep||keep(r)),G={plan:[],live:[],done:[]};for(const r of R0)G[BWTK.group(r,now)].push(r);
  const fq=$('#tk-fq'),fqv=fq?fq.value:'',foc=document.activeElement===fq,emb=document.documentElement.classList.contains('embed');
  const sec=(k,t)=>{const L=G[k];if(!L.length&&k!=='live')return'';const lim=k==='done'&&!(S.more&&S.more.done)?5:999;
    return'<section class="tk-sec s-'+k+'"><h2>'+(k==='live'&&L.length?'<i class="tk-dot"></i>':'')+t+' <span class="tk-n">'+L.length+'</span></h2>'+
      (L.length?L.slice(0,lim).map(row).join('')+(L.length>lim?'<button type="button" class="sec tk-more" data-more="'+k+'">Alle '+L.length+' zeigen</button>':''):
        '<div class="tk-empty"><span class="tk-esym">'+MapSym('hot','#8a94a3',40)+'</span><p><b>'+(keep?'Keiner deiner Piloten ist gerade in der Luft.':'Gerade ist niemand in der Luft.')+'</b><br>Wer startet, erscheint hier und auf der Karte sofort.</p>'+(PAGE?'<a class="tk-go" href="/#live"'+(emb?' target="_top"':'')+'>Live starten</a>':'')+'</div>')+'</section>'};
  const nf2=(S.favs||[]).length;
  side.innerHTML=(PAGE?'<h1 class="tk-h1">Fahrt verfolgen</h1>':'<div class="tk-hh"><h2>Fahrt verfolgen</h2><a href="'+esc(TRK+(S.sel?'#ride='+S.sel:''))+'" target="_blank" rel="noopener">Im eigenen Fenster ↗</a></div>')+
    '<div class="tk-flt" role="group" aria-label="Filter"><button type="button" data-filt="all" aria-pressed="'+(S.filt!=='mine')+'">Alle</button><button type="button" data-filt="mine" aria-pressed="'+(S.filt==='mine')+'">★ Meine Piloten'+(nf2?' ('+nf2+')':'')+'</button></div>'+
    pbarHtml()+SECT.map(x=>sec(x[0],x[1])).join('')+'<div id="tk-x1"></div>'+NOTE;
  if(S.ext&&S.ext.list)S.ext.list();
  {const f=$('#tk-fq');if(f){f.value=fqv;if(foc){f.focus();try{f.setSelectionRange(fqv.length,fqv.length)}catch(e){}}if(S.hits)hitsDraw()}}
  if(!S.sel)drawNone()}
function drawCount(){const now=Date.now();app.querySelectorAll('[data-cd]').forEach(el=>{el.textContent=BWTK.countdown(+el.dataset.cd,now)});app.querySelectorAll('[data-ago]').forEach(el=>{el.textContent=BWTK.ago(now-+el.dataset.ago)})}
/* Favoriten = «Meine Piloten»: Stern beim Piloten (Liste, gewählte Fahrt) und Suche. Ein Stern = Push beim Start jeder neuen Fahrt dieses Piloten (einmal je Fahrt). */
async function favLoad(){S.favLoaded=true;try{const r=await fetch('/api/track/push',{cache:'no-store'});const j=await r.json();if(j&&!j.error){S.favs=j.favs||[];S.pushPub=j.pub;S.pushMail=j.mail;S.pushStale=!!j.stale;pushSync()}}catch(e){S.favs=[]}}
/* beim Öffnen: hat dieses Gerät schon die Erlaubnis, das Abo still mit dem Server abgleichen (alter Schlüssel / vom Pushdienst abgelehnt → neu abonnieren) */
async function pushSync(){try{if(!S.pushPub||!(root.Notification&&Notification.permission==='granted'))return;const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration(),sub=reg&&reg.pushManager?await reg.pushManager.getSubscription():null;if(!sub&&!S.pushStale)return;if(sub&&sameKey(sub,S.pushPub)&&!S.pushStale)return;const r=await pushEnsure(S.pushPub,{stale:S.pushStale});S.pushStale=false;if(r.renewed){S.favMsg=why('renewed');drawList()}}catch(e){}}
const isFav=id=>(S.favs||[]).some(f=>f.id===id);
function star(r){if(!r.pid||r.mine||S.vk)return'';const on=isFav(r.pid);return'<button type="button" class="tk-star'+(on?' on':'')+'" data-star="'+r.pid+'" data-name="'+esc(r.pilot||'')+'" aria-pressed="'+on+'" title="'+(on?'Aus «Meine Piloten» entfernen':'Zu «Meine Piloten» hinzufügen')+'">'+(on?'★':'☆')+'</button>'}
/* «Meine Piloten»: Leiste oben – Live-Piloten links (roter Punkt), danach alphabetisch; «＋» öffnet die Suche; ein Pilot ohne Live-Fahrt zeigt darunter seine Karte (kein Fenster) */
function pbarHtml(){const F=BWTK.chipOrder(S.favs||[]);
  return'<div class="tk-pbar" role="group" aria-label="Meine Piloten"><div class="tk-chips">'+F.map(f=>'<button type="button" class="tk-chip'+(f.live?' on':'')+'" data-pchip="'+f.id+'" data-ride="'+(f.ride||'')+'" style="--pc:'+(f.col||'#008bd2')+'"'+(S.pil===f.id?' aria-expanded="true"':'')+'>'+(f.live?'<i class="tk-dot"></i>':'')+'<span>'+esc(f.name)+'</span>'+(f.push?'':'<i class="tk-mute" title="Push aus">🔕</i>')+'</button>').join('')+
    '<button type="button" class="tk-chip tk-add" data-padd="1" aria-expanded="'+(!!S.addOpen)+'" aria-label="Piloten hinzufügen">＋'+(F.length?'':' <span>Piloten hinzufügen</span>')+'</button></div>'+
    (S.addOpen?'<div class="tk-fs"><input type="search" id="tk-fq" placeholder="Pilot suchen …" autocomplete="off" aria-label="Pilot suchen"><div id="tk-fh" class="tk-fh" hidden></div></div>':'')+
    (S.pil?'<div class="tk-pp" id="tk-pp" aria-label="Pilot"><button type="button" class="sec tk-ppx" data-ppx="1" aria-label="Pilotenkarte schliessen">✕</button><div class="tk-shc">'+(S.pilHtml||'<p class="note">Lade …</p>')+'</div></div>':'')+
    (S.favMsg?'<p class="note tk-fm">'+esc(S.favMsg)+'</p>':'')+'</div>'}
async function pilotOpen(id){S.pil=id;S.pilHtml='';drawList();let j;try{j=await api('/api/track/push',{action:'pilot',id})}catch(e){return}if(S.pil!==id)return;
  if(!j.ok){S.pilHtml='<p class="note">'+esc(why(j))+'</p>';drawList();return}
  const L=j.last,N=L?[['Datum',fD8(L.t)],['Fahrzeit',L.dur!=null?ago(L.dur):'–'],['Strecke',L.dist?nf(L.dist,1)+' km':'–'],['max. Höhe',L.maxA!=null?nf(L.maxA)+' m':'–']]:[];
  S.pilHtml='<div class="tk-shh"><span class="tk-sym">'+MapSym(L?L.type:'hot',j.col,34)+'</span><b class="tk-pi" style="--pc:'+esc(j.col||'#008bd2')+'">'+esc(j.name)+'</b></div>'+
    (L?'<a class="tk-shl" href="'+esc(hrefOf(L.id))+'" data-open="'+L.id+'"><span class="tk-rt">Letzte Fahrt · '+esc(L.title)+'</span><span class="tk-nums">'+N.map(x=>'<span><b>'+esc(x[1])+'</b><small>'+x[0]+'</small></span>').join('')+'</span></a>':'<p class="note">Noch keine beendete Fahrt.</p>')+
    '<label class="tk-tog"><input type="checkbox" data-fpush="'+j.id+'"'+(j.push?' checked':'')+'><span>🔔 Push bei Live-Start</span></label>'+
    '<button type="button" class="sec tk-rm2" data-prm="'+j.id+'">Entfernen</button>';drawList()}
function hitsDraw(){const el=$('#tk-fh');if(!el)return;const H=S.hits;if(!H){el.hidden=true;el.innerHTML='';return}el.hidden=false;
  el.innerHTML=H.length?H.map(h=>'<button type="button" class="tk-hit" data-star="'+h.id+'" data-name="'+esc(h.name)+'" data-add="1">'+(isFav(h.id)||h.fav?'★':'☆')+' '+esc(h.name)+'</button>').join(''):'<span class="note">'+esc(S.hitErr||'Kein Pilot gefunden.')+'</span>'}
async function pushOn(){/* Erlaubnis und Abo auf diesem Gerät (beim ersten Stern) */
  if(!S.pushPub)await favLoad();const r=await pushEnsure(S.pushPub,{ask:true,stale:S.pushStale});S.pushStale=false;return r.ok?(r.renewed?why('renewed'):''):why(r.code)}

/* ----- Auswahl ----- */
/* select: Auswahl ändern und in der Adresse merken (push = neuer Verlaufseintrag, damit «Zurück» die vorige Auswahl zeigt) */
function select(id,o){o=o||{};id=id||null;const u=hrefOf(id);if(u!==location.pathname+location.search+location.hash){try{history[o.replace?'replaceState':'pushState'](null,'',u)}catch(e){}}apply(id)}
function apply(id){id=id||null;if(id===S.sel&&(!id||S.rid===id))return;stop();
  Object.assign(S,{sel:id,rid:id,pts:[],since:0,ride:null,ana:null,anaAt:0,tok:'',vl:'',learn:null,fk:null});
  if(id){$('#tk-det').innerHTML='<p class="tk-hint">Lade Fahrt …</p>';S.poll=setInterval(()=>pull(id),15000);pull(id,true)}
  drawList();drawMap()}
function drawNone(){const d=$('#tk-det');if(!d||S.sel)return;const n=BWTK.mapRides(S.rides,Date.now(),keepOf()).length;
  d.innerHTML=n?'<p class="tk-hint">Tippe auf einen Ballon in der Karte oder auf eine Fahrt in der Liste: die Karte folgt ihm, hier erscheinen seine Werte.</p>':''}
async function pull(id,first){let j;const q='since='+S.since+'&ana='+(S.anaAt||0);
  try{if(S.vk){const r=await fetch('/api/track/view?'+q,{cache:'no-store',headers:{'x-bm-view':S.vk}});j=await r.json().catch(()=>({reason:'Antwort nicht lesbar'}))}else j=await api('/api/track?ride='+id+'&'+q)}
  catch(e){if(e.message!=='login'&&e.message!=='track'&&S.ride)drawStatus('Keine Verbindung – nächster Versuch in 15 s');return}
  if(S.rid!==id)return;
  if(!j.ride){$('#tk-det').innerHTML='<div class="tk-hint"><b>'+(S.vk?'Link nicht gültig':'Fahrt nicht gefunden')+'</b><br>'+esc(why(j))+(S.vk?'':'<br><button type="button" class="sec tk-desel" data-desel="1">Alle Ballone zeigen</button>')+'</div>';stop();S.ride=null;drawMap();return}
  const plan=S.ride&&S.ride.plan;S.ride=j.ride;if(!j.ride.plan)S.ride.plan=plan||[];if(j.ride.ana){S.ana=j.ride.ana;S.anaAt=j.ride.anaAt||0}S.learn=j.ride.learn||S.learn||null;
  S.pts=BWTK.merge(S.pts,j.pts||[]);S.since=S.pts.length?S.pts[S.pts.length-1].s:S.since;
  if(first||!$('#tk-live'))drawRide();else{drawStatus();drawTiles();drawProf();drawFacts();drawAna()}drawMap()}
const planPath=()=>{const r=S.ride;return r.plan&&r.plan.length>1?r.plan:S.ana&&S.ana.path&&S.ana.path.length>1?S.ana.path:[]};
/* Klappteile der gewählten Fahrt: Zustand bleibt beim Neuzeichnen; «Plan und Modelle» auf breiten Schirmen offen */
const fold=(k,t,body,def)=>{const o=S.open[k]!=null?S.open[k]:!!def;return'<details class="tk-fold" data-fold="'+k+'"'+(o?' open':'')+'><summary><h2>'+t+'</h2></summary>'+body+'</details>'};
/* Gewählte Fahrt: Kopf (Pilot, Status, «Alle Ballone») · Verwaltung (nur Eröffner) · GPS-Status · Kernzahlen · Plan/Modelle/Strasi · Profile · Bordwerte · Export.
   Die Karte steht darüber (eine Karte für alles). */
function drawRide(){const r=S.ride,V=!!r.view,gas=r.type==='gas';
  const own=r.mine?'<div class="tk-own"><div class="tk-ob">'+(r.status==='live'?'<button type="button" class="sec" data-x="land">Landung melden</button>':'')+(r.status!=='ended'?'<button type="button" class="sec" data-x="end">Fahrt beenden</button>':'<button type="button" class="sec" data-x="reopen">Wieder öffnen</button>')+
      (r.status!=='ended'?'<button type="button" class="tk-lk" data-x="share" title="Ansichts-Link: diese Fahrt ohne Konto ansehen, nur lesend">🔗 Link teilen</button>':'')+'</div>'+
      '<details class="tk-adv"><summary>Mehr</summary><div class="tk-ob">'+(r.viewLink?'<button type="button" class="sec" data-x="unview" title="Link sofort sperren">Link widerrufen</button>':'')+''+(r.status!=='ended'?'<button type="button" class="sec" data-x="arch" title="Archiv: ohne Ablauf aufbewahren">'+(r.arch?'Aus dem Archiv':'Ins Archiv')+'</button>':'')+'<button type="button" class="sec" data-x="del">Löschen</button>'+(r.status!=='ended'?'<button type="button" class="sec" data-x="token" title="Für ein anderes Gerät statt des Handys">Geräte-Token</button>':'')+'</div>'+
      (r.status!=='ended'?'<p class="note">Fremdgerät: <code>'+esc(location.origin)+'/api/track/ingest</code> · <code>Authorization: Bearer &lt;Token&gt;</code></p>':'')+'<div id="tk-tok"></div></details><div id="tk-vl"></div></div>':!V&&S.ext&&S.ext.bar?S.ext.bar(r):'';
  $('#tk-det').innerHTML='<div id="tk-live" class="tk-'+(gas?'gas':'hot')+'"><div class="tk-hd"><span class="tk-sym">'+MapSym(r.type,r.col,40)+'</span><div class="tk-hm"><div class="tk-rh"><b class="tk-pi" style="--pc:'+(r.col||'#008bd2')+'">'+esc(r.pilot||'Pilot')+'</b><span id="tk-st">'+stPill(r,Date.now())+'</span>'+star(r)+'</div>'+
      '<div class="tk-sub">'+[r.title,r.site&&r.site!==r.title?r.site:'',TYW[r.type],r.tStart?'Start '+fDT(r.tStart,r.tz):'geplant '+fDT(r.t0,r.tz)].filter(Boolean).map(esc).join(' · ')+(V?' · <i>Ansicht über den Link des Piloten</i>':'')+'</div>'+zNote(r)+'</div>'+
      (S.vk?'':'<button type="button" class="sec tk-desel" data-desel="1" title="Auswahl aufheben: alle Ballone auf der Karte">✕ Alle Ballone</button>')+'</div>'+
    own+'<div id="tk-fix" class="tk-fix"></div>'+
    '<div id="tk-nums" class="tk-big"></div>'+
    fold('plan','Plan und Modelle','<div id="tk-si"></div><div id="tk-ana"></div>',wide())+
    fold('prof','Profile','<div id="tk-prof"></div>')+
    fold('bord','Bordwerte','<div id="tk-tiles" class="tk-tiles"></div><div id="tk-facts"></div><div id="tk-sun" class="note"></div>')+
    '<p class="tk-exp">Spur speichern: <button type="button" class="tk-lk" data-x="gpx">GPX</button> · <button type="button" class="tk-lk" data-x="kml">KML</button></p></div>';
  drawStatus();drawTiles();drawFacts();drawProf();drawAna();legend();if(S.tok)tokBox();if(S.vl)vlBox()}
function legend(){const el=$('#tk-leg');if(!el)return;const r=S.ride;if(!r){el.hidden=true;el.innerHTML='';return}el.hidden=false;
  el.innerHTML='<span><i style="background:linear-gradient(90deg,#1f6fd1,#d13b1f)"></i>Spur (Farbe = Höhe)</span><span><i class="ds"></i>Plan</span>'+(S.ana&&S.ana.models?'<span><i style="background:#c2185b"></i>Strasi</span><span><i style="background:#e67e22"></i>ICON</span><span><i style="background:#8e44ad"></i>ECMWF</span><span><i style="background:#2e8b57"></i>GFS</span>':'')+(r.type==='gas'?'<span><i style="background:#e0a800"></i>Ballast</span>':'')}
function drawStatus(extra){const el=$('#tk-fix');if(!el||!S.ride)return;const r=S.ride,l=S.pts[S.pts.length-1]||r.last,fx=BWTK.fixState(l,Date.now());
  const st=$('#tk-st');if(st)st.innerHTML=stPill(Object.assign({},r,{last:l}),Date.now());
  el.className='tk-fix l'+(r.status==='ended'||r.status==='landed'?0:fx.lv);
  el.innerHTML=lamp(r.status==='ended'||r.status==='landed'?0:fx.lv)+(r.status==='plan'?'Noch keine Position'+(r.t0>Date.now()?' · Start '+BWTK.countdown(r.t0,Date.now()):''):r.status==='ended'?'Fahrt beendet'+(r.ended?' '+fDT(r.ended):''):fx.txt)+(r.landed?' · Landung '+(r.landed.how==='auto'?'erkannt':r.landed.how==='manuell'?'gemeldet':r.landed.how==='gerät'?'vom Gerät gemeldet':'')+' '+clk(r.landed.t):'')+(r.hops?' · '+r.hops+' Zwischenlandung(en)':'')+(r.mine&&r.note?'<br><small>'+esc(r.note)+'</small>':'')+(extra?' · '+esc(extra):'')}
function drawTiles(){const el=$('#tk-tiles');if(!el)return;el.innerHTML=BWTK.tilesOf(S.ride.type,S.pts,S.ride).filter(t=>t.h!=='Fahrt').map(t=>'<div class="tk-t"><h3>'+t.h+'</h3>'+t.r.map(x=>'<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div>').join('')}
const tile=(h,rows)=>'<div class="tk-t"><h3>'+h+'</h3>'+rows.map(x=>'<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div>';
/* Kernzahlen: Höhe, (Ballast), Geschwindigkeit, Richtung, Steigen/Sinken, Zeit in der Luft, Distanz – und «Letzte Meldung vor …» (tickt jede Sekunde) */
function drawFacts(){const n=$('#tk-nums'),r=S.ride;if(n){const l=S.pts[S.pts.length-1]||r.last;n.innerHTML=BWTK.coreNums(r.type,S.pts,r).map(x=>'<span><small>'+x[0]+'</small><b>'+esc(x[1])+'</b>'+(x[2]?'<em>'+esc(x[2])+'</em>':'')+'</span>').join('')+
    '<span><small>Letzte Meldung</small><b>'+(l&&l.t?'vor <span data-ago="'+l.t+'">'+BWTK.ago(Date.now()-l.t)+'</span>':'–')+'</b>'+(l&&l.t?'<em>'+clk(l.t)+'</em>':'')+'</span>'}
  const el=$('#tk-facts');if(!el)return;const st=BWTK.stats(S.pts);
  el.innerHTML='<div class="tk-tiles">'+tile('Spur',[['Ballon',TYW[r.type]||'–'],['Start',st.t0?fDT(st.t0):'–'],['Punkte',String(S.pts.length)]])+
    (r.landed?tile('Landung',[['Zeit',fDT(r.landed.t)],['Ort',esc(plc(r.landed.la,r.landed.lo))],['Höhe',r.landed.a!=null?nf(r.landed.a)+' m':'–']]):'')+'</div>'}
function drawProf(){const el=$('#tk-prof');if(!el)return;const r=S.ride,a=BWTK.profSvg(S.pts,{key:'a',plan:planPath(),drops:r.type==='gas'?r.drops:null,unit:'m ü. M.',label:'Höhenprofil'}),b=r.type==='gas'?BWTK.profSvg(S.pts,{key:'rb',drops:r.drops,unit:'kg Restballast',h:150,label:'Restballast'}):'',c=r.type!=='gas'&&S.pts.some(p=>p.fu!=null)?BWTK.profSvg(S.pts,{key:'fu',unit:'% Gasvorrat',h:150,label:'Gasvorrat'}):'';
  el.innerHTML=(a?'<h3>Höhe</h3>'+a+'<div class="note">Blau gefahren · grau gestrichelt geplant'+(r.type==='gas'?' · rot Ballastabwurf':'')+'</div>':'<p class="note">Noch keine Höhendaten.</p>')+(b?'<h3>Restballast</h3>'+b:'')+(c?'<h3>Gasvorrat</h3>'+c:'')}
/* Analyse des sendenden Geräts: Planung, Soll/Ist, Modelle gegen Ist, Landeorte, Wind, Strasi */
function drawAna(){const el=$('#tk-ana');if(!el)return;const A=S.ana,r=S.ride,l=S.pts[S.pts.length-1],P=planPath();let h='';
  {const sie=$('#tk-si');if(sie&&!A)sie.innerHTML=''}
  if(!A)h='<div class="card"><p class="note">'+(r.status==='plan'||!S.pts.length?'Die Analyse kommt, sobald das sendende Gerät die ersten Punkte hat.':'Das sendende Gerät rechnet Plan, Modelle und Strasi alle paar Minuten und legt sie hier ab – noch keine Analyse angekommen.')+'</p></div>';
  else{const src=A.src;let si='<div class="card"><h2>Plan: Soll gegen Ist</h2>'+(src?'<div class="box l0"><b>'+(src.kind==='saved'?'Planung: gespeichert vom '+fDT(src.at):src.kind==='plan'?'Planung: Plan aus dem Fahrtdetail':'Planung: jetzt neu gerechnet '+fDT(src.at)+' ab dem ersten Punkt')+'</b>'+(src.kind==='saved'&&src.vers?' · '+src.vers+(src.vers===1?' Fassung':' Fassungen'):'')+' · Analyse vom '+clk(A.at)+' (sendendes Gerät)</div>':'')+(A.err?'<p class="note">Hinweis: '+esc(A.err)+'</p>':'');
    const x=l&&P.length>1?BWTK.crossTrack(P,l.la,l.lo):null;h=si;si='';
    if(x){const dz=l.a!=null&&x.alt!=null?l.a-x.alt:null,dm=x.t?(l.t-x.t)/60000:null,lv=x.d>10?2:x.d>3?1:0;
      h+='<div class="tk-k"><div class="tk-s l'+lv+'"><small>Abstand zur Bahn</small><b>'+nf(x.d,x.d<10?1:0)+' km</b><span>'+(x.d<0.05?'auf der Bahn':x.side+' der Bahn')+(x.off?' · ausserhalb des Plans':'')+'</span></div><div class="tk-s"><small>Soll-Höhe hier</small><b>'+(x.alt!=null?nf(x.alt)+' m':'–')+'</b><span>'+(dz==null?'':Math.abs(dz)<30?'auf Soll-Höhe':(dz>0?'+':'−')+nf(Math.abs(dz))+' m '+(dz>0?'zu hoch':'zu tief'))+'</span></div><div class="tk-s"><small>Zeit gegen Plan</small><b>'+(dm==null?'–':Math.abs(dm)<1?'±0':nf(Math.abs(dm))+' min')+'</b><span>'+(dm==null?'':Math.abs(dm)<1?'im Plan':dm>0?'hinter Plan':'vor Plan')+'</span></div></div>'}
    h+='</div>';const sie=$('#tk-si');if(sie){sie.innerHTML=h;h=''}
    const ids=Object.keys(A.models||{}),pe=P[P.length-1],cur=r.landed?{la:r.landed.la,lo:r.landed.lo}:l;
    if(ids.length){h+='<div class="card"><h2>Modellvergleich und Strasi</h2><div class="tw"><table><tr><th>Modell</th><th>Landung mit Steuerplan</th><th>↔ Plan</th><th>↔ '+(r.landed?'echte Landung':'Ist')+'</th><th>Wind Ist gegen Modell</th><th>Restfahrt mit Live-Korrektur</th></tr>'+
      ids.map(id=>{const m=A.models[id],e=m.e,c=m.corr,d=(a,b)=>BWTK.distKm({la:a.lat,lo:a.lon},{la:b.lat!=null?b.lat:b.la,lo:b.lon!=null?b.lon:b.lo});
        return'<tr><td><b style="color:'+(MCOL[id]||'#333')+'">'+esc(m.n)+'</b></td><td>'+(e?(e.out?'verlässt das Feld':esc(plc(e.lat,e.lon))):'–')+'</td><td>'+(e&&!e.out&&pe?nf(d(e,pe))+' km':'–')+'</td><td>'+(e&&!e.out&&cur?nf(d(e,cur),1)+' km':'–')+'</td>'+
          '<td>'+(c?(Math.abs(c.dd)<3?'±0°':(c.dd>0?'+':'−')+nf(Math.abs(c.dd))+'°')+' · '+(c.k>=1?'+':'−')+nf(Math.abs(c.k-1)*100)+' %':'–')+'</td><td>'+(m.rest?esc(plc(m.rest.lat,m.rest.lon))+(l?' · '+nf(d(m.rest,l))+' km':''):'–')+'</td></tr>'}).join('')+'</table></div>';
      const NM={icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',gfs_seamless:'GFS'};
      if(A.weights)h+='<div class="note"><b>Strasi-Mischfeld:</b> '+A.weights.map(q=>(NM[q.id]||q.id)+' '+Math.round(q.share*100)+' %'+(q.live&&Math.abs(q.live-1)>=0.01?' (live ×'+q.live.toFixed(2)+')':'')+(q.prior&&Math.abs(q.prior-1)>=0.01?' (gelernt ×'+q.prior.toFixed(2)+')':'')).join(', ')+'. Strasi lernt während der Fahrt mit: das Modell, das den gemessenen Wind gerade am besten trifft, bekommt mehr Gewicht (ab 20 ruhigen Messungen).</div>';
      if(A.live)h+='<div class="note">Gemessen gegen Modell bisher: '+Object.keys(A.live).filter(k=>NM[k]).map(k=>NM[k]+' '+nf(A.live[k].ve,1)+' km/h Fehler ('+A.live[k].n+')').join(' · ')+'</div>';
      h+='<div class="note">'+(S.learn?'Lerneintrag für das Strasi-Modell: Stand '+clk(S.learn.at)+', '+S.learn.n+' Abschnitte (Version '+S.learn.ver+') – fliesst beim nächsten wöchentlichen Lauf ein, auch wenn die Fahrt abbricht.':'Der Lerneintrag für das Strasi-Modell entsteht, sobald genug ruhige Messungen da sind, und wird laufend aktualisiert.')+'</div></div>'}
    if(A.lands&&A.lands.length)h+='<div class="card"><h2>Landeort-Prognosen</h2><div class="tw"><table><tr><th>Prognose</th><th>Landeort</th><th>Strecke · Dauer</th><th>von hier</th></tr>'+A.lands.map(x=>'<tr><td>'+esc(x.n)+'</td><td>'+(x.lat!=null?esc(plc(x.lat,x.lon)):'–')+'</td><td>'+(x.dist!=null?nf(x.dist)+' km · '+Math.floor(x.dur/60)+':'+p2(x.dur%60)+' h':x.ist?'':x.ok===false?'nicht fahrbar':'–')+'</td><td>'+(x.lat!=null&&l?nf(BWTK.distKm({la:x.lat,lo:x.lon},l),1)+' km':'–')+'</td></tr>').join('')+'</table></div></div>';
    if(A.wind)h+='<div class="card"><h2>Wind: gemessen gegen Modell</h2><p><b>'+esc(A.wind.txt)+'</b></p><div class="tw"><table><tr><th>Höhe m</th><th>gemessen</th><th>Modell ('+esc((A.models[A.wind.ref]||{}).n||'')+')</th><th>Abweichung</th><th>Güte</th></tr>'+A.wind.rows.map(w=>'<tr><td>'+nf(w[0])+'–'+nf(w[0]+100)+'</td><td>'+String(w[1]%360).padStart(3,'0')+'° · '+w[2]+' km/h</td><td>'+(w[3]!=null?String(w[3]%360).padStart(3,'0')+'° · '+w[4]+' km/h':'–')+'</td><td class="'+(w[8]!=null?'lv'+w[8]:'')+'">'+(w[5]!=null?(w[5]>0?'+':'')+w[5]+'° · '+(w[6]>0?'+':'')+w[6]+' km/h':'–')+'</td><td>'+(w[7]<0.3?'unsicher':w[7]<0.7?'mittel':'gut')+'</td></tr>').join('')+'</table></div><div class="note">Aus der Drift der Spur je 100-m-Band. Messungen beim Steigen oder Sinken über 2.5 m/s, bei ungenauem GPS oder beim Beschleunigen zählen wenig oder gar nicht.</div></div>'}
  el.innerHTML=h;legend()}

/* ----- Karte: EINE VMap (map.js, nur öffentliche Methoden). Ohne Auswahl alle Live-Ballone (bzw. «Meine Piloten»), mit Auswahl
   zusätzlich Spur, Plan und Modellbahnen der gewählten Fahrt; die Karte folgt ihr (neu eingepasst, wenn sie den Ausschnitt verlässt). */
/* Grundkarte Europa: auf track.html selbst laden; in der App lädt sie die App (alps.js) schon */
let BASE=false;function base(){if(BASE||!PAGE||!root.MapData||!root.MapData.setBaseEU)return;BASE=true;fetch('basemap_eu.json').then(r=>r.ok?r.json():null).then(j=>{if(j)root.MapData.setBaseEU(j)}).catch(()=>{})}
function drawMap(){const host=$('#tk-map');if(!host||!root.VMap)return;base();
  try{if(!S.map){S.map=new root.VMap(host,{eu:true});mapClick(host)}
  const now=Date.now(),lines=[],marks=[],sel=S.sel,r=S.ride&&(S.vk||S.ride.id===sel)?S.ride:null,keep=keepOf();
  const others=S.vk?[]:BWTK.mapRides(S.rides,now,keep).filter(x=>x.id!==sel);
  for(const x of others)marks.push({lat:x.last.la,lon:x.last.lo,label:x.pilot||'Ballon',color:x.col||'#008bd2',kind:x.type==='gas'?'gas':'hot',rid:x.id});
  let bnd=null,key;
  if(r){const P=S.pts.map(p=>({lat:p.la,lon:p.lo,alt:p.a,t:p.t})),PP=planPath(),A=S.ana;
    if(PP.length>1){lines.push({pts:PP,color:'#5b6b82',width:2.6,dash:[8,6],label:'Plan'});const e=PP[PP.length-1];marks.push({lat:e.lat,lon:e.lon,label:'Plan: Landung',color:'#8fa3b5',kind:'land'})}
    if(A&&A.models)for(const id of Object.keys(A.models)){const m=A.models[id];if(m.pts&&m.pts.length>1){lines.push({pts:m.pts,color:MCOL[id]||'#888',width:id==='strasi'?3:2.2,dash:id==='strasi'?[10,4]:[6,5],label:m.n});if(m.e&&!m.e.out)marks.push({lat:m.e.lat,lon:m.e.lon,label:m.n,color:MCOL[id]||'#888'})}
      if(m.rest&&m.rest.pts&&m.rest.pts.length>1)lines.push({pts:m.rest.pts,color:MCOL[id]||'#888',width:1.6,dash:[2,4]})}
    if(P.length>1)lines.push({pts:P,colorFn:p=>BWTK.altCol(p.alt),width:4,label:'Spur'});
    if(P.length)marks.push({lat:P[0].lat,lon:P[0].lon,label:'Start '+clk(P[0].t),color:'#18864b'});
    if(r.type==='gas')for(const d of r.drops||[])marks.push({lat:d.la,lon:d.lo,label:'Ballast '+clk(d.t)+(d.kg?' · '+d.kg+' kg':''),color:'#e0a800'});
    let cur=null;
    if(r.landed)marks.push({lat:r.landed.la,lon:r.landed.lo,label:'Landung '+clk(r.landed.t),color:'#c0392b',kind:'land'});
    else if(P.length){const e=P[P.length-1];cur=e;marks.push({lat:e.lat,lon:e.lon,label:(r.pilot?r.pilot+' · ':'')+(e.alt!=null?nf(e.alt)+' m':clk(e.t)),color:r.col||'#008bd2',kind:r.type==='gas'?'gas':'hot',rid:r.id})}
    /* Ausschnitt: läuft die Fahrt, um den Ballon (rund 13 km); sonst die ganze Spur mit Plan. Eingepasst wird einmal je Auswahl und wieder,
       wenn der Ballon den Ausschnitt verlässt – Zoomen und Verschieben des Nutzers bleiben sonst stehen. */
    if(root.boundsOf){if(cur&&r.status==='live'){bnd=root.boundsOf([cur],0.06,0);const v=S.map.bounds(),mx=(v.maxLon-v.minLon)*0.04,my=(v.maxLat-v.minLat)*0.04;
        if(S.fk==='sel:'+r.id&&cur.lat>v.minLat+my&&cur.lat<v.maxLat-my&&cur.lon>v.minLon+mx&&cur.lon<v.maxLon-mx)bnd=null;else S.fn=(S.fn||0)+1}
      else{const all=PP.concat(P);if(all.length)bnd=root.boundsOf(all,0.05,0.15)}}key='sel:'+(r.id||'v')}
  else if(!sel&&others.length&&root.boundsOf){bnd=root.boundsOf(others.map(x=>({lat:x.last.la,lon:x.last.lo})),0.08,0.25);key='all:'+others.map(x=>x.id).sort().join(',')}
  if(bnd&&key===S.fk&&!(r&&S.fn&&S.fnUsed!==S.fn))bnd=null;
  S.marks=marks.filter(m=>m.rid);
  if(bnd){S.fk=key;S.fnUsed=S.fn;S.map.setOverlay({lines,marks},bnd,key+'#'+(S.fn||0))}else S.map.setOverlay({lines,marks})}catch(e){host.textContent='Karte nicht darstellbar: '+String(e&&e.message||e).slice(0,80)}
  const mn=$('#tk-mn');if(mn){const n=S.vk?1:BWTK.mapRides(S.rides,Date.now(),keepOf()).length,sl=!!S.sel;mn.hidden=!!(n||sl);mn.innerHTML=n||sl?'':'<b>'+(keepOf()?'Keiner deiner Piloten ist gerade in der Luft.':'Gerade ist niemand in der Luft.')+'</b> Sobald jemand live ist, erscheint sein Ballon hier auf der Karte.'}
  const sun=$('#tk-sun'),l=S.ride&&(S.pts[S.pts.length-1]||planPath()[0]);if(sun&&l&&root.B&&root.B.sunTimes){const la=l.la!=null?l.la:l.lat,lo=l.lo!=null?l.lo:l.lon,s=root.B.sunTimes(Date.now(),la,lo);if(s&&s.polar)sun.textContent=s.polar==='day'?'Mitternachtssonne – die Sonne geht heute nicht unter.':'Polarnacht – die Sonne geht heute nicht auf.';else if(s&&s.rise)sun.textContent='Sonne heute an der '+(S.pts.length?'letzten Position':'Startstelle')+': Aufgang '+clk(s.rise)+', Untergang '+clk(s.set)+'.'}}
/* Antippen eines Ballons in der Karte wählt ihn (eigener Klick-Abgriff auf der Zeichenfläche; Verschieben zählt nicht) */
function mapClick(host){const cv=host.querySelector('canvas');if(!cv)return;let d0=null;
  cv.addEventListener('pointerdown',e=>{d0={x:e.clientX,y:e.clientY}});
  cv.addEventListener('click',e=>{if(d0&&Math.hypot(e.clientX-d0.x,e.clientY-d0.y)>6)return;const m=S.map;if(!m||S.vk)return;const b=cv.getBoundingClientRect();
    const id=BWTK.hitMark(S.marks,e.clientX-b.left,e.clientY-b.top,lon=>m.X(lon),lat=>m.Y(lat));if(id&&id!==S.sel)select(id)})}

function save(name,text,type){try{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},500)}catch(e){msg('Speichern nicht möglich')}}
const fname=ext=>(S.ride.type==='gas'?'gasfahrt-':'heissluftfahrt-')+String(S.ride.title||'').toLowerCase().replace(/[^a-z0-9äöü]+/g,'-').replace(/^-|-$/g,'').slice(0,40)+'-'+new Date(S.pts.length?S.pts[0].t:S.ride.t0).toISOString().slice(0,10)+'.'+ext;
function vlBox(){const el=$('#tk-vl');if(!el)return;el.innerHTML='<div class="tk-tokb"><code id="tk-vlu">'+esc(S.vl)+'</code><div class="btns">'+(navigator.share?'<button type="button" data-x="share2">Teilen</button>':'')+'<button type="button" class="sec" data-x="copy">Link kopieren</button><button type="button" class="sec" data-x="unview">Widerrufen</button></div></div>'}
function tokBox(){const el=$('#tk-tok');if(el)el.innerHTML='<div class="tk-tokb"><b>Token – nur jetzt sichtbar:</b><code>'+esc(S.tok)+'</code><div class="btns"><button type="button" class="sec" data-x="tokcopy">Kopieren</button></div></div>'}
const lsKey=id=>{try{const o=JSON.parse(localStorage.getItem('bwLive')||'{}');return o&&o.ride===id&&o.vkey?o.vkey:''}catch(e){return''}};
async function act(b){const x=b.dataset.x,r=S.ride;if(!r)return;
  if(x==='gpx')return save(fname('gpx'),BWTK.gpx(r,S.pts),'application/gpx+xml');if(x==='kml')return save(fname('kml'),BWTK.kml(r,S.pts),'application/vnd.google-earth.kml+xml');
  if(x==='share2'){try{await navigator.share({title:r.title,text:'Fahrt live verfolgen: '+r.title,url:S.vl})}catch(_){}return}
  if(x==='tokcopy'){try{await navigator.clipboard.writeText(S.tok);msg('Token kopiert.','ok')}catch(_){prompt('Token',S.tok)}return}
  if(x==='copy'){try{await navigator.clipboard.writeText(S.vl);msg('Link kopiert.','ok')}catch(_){prompt('Ansichts-Link',S.vl)}return}
  if(x==='share'){const k=lsKey(r.id);if(k&&r.viewLink){S.vl=TRK+'#v='+k;vlBox();return}if(r.viewLink&&!confirm('Neuen Link erzeugen? Der bisherige wird ungültig.'))return}
  if(x==='unview'&&!confirm('Link widerrufen? Wer ihn hat, sieht die Fahrt danach nicht mehr.'))return;
  if(x==='del'&&!confirm('Diese Fahrt mit allen Punkten endgültig löschen?'))return;if(x==='end'&&!confirm('Fahrt beenden? Danach nimmt sie keine Punkte mehr an.'))return;if(x==='land'&&!confirm('Landung jetzt melden (letzte Position)?'))return;
  try{const j=await api('/api/track',{action:x==='share'?'view':x,id:r.id,on:x==='arch'?!r.arch:undefined});if(!j.ok)return msg(why(j));
    if(x==='del'){select(null,{replace:true});loadList();return}if(x==='token'){S.tok=j.token;tokBox();msg('Token erzeugt.','ok');return}
    if(x==='share'){S.vl=TRK+'#v='+j.key;try{const o=JSON.parse(localStorage.getItem('bwLive')||'{}');if(o&&o.ride===r.id){o.vkey=j.key;localStorage.setItem('bwLive',JSON.stringify(o))}}catch(_){}
      S.ride=Object.assign(j.ride,{plan:j.ride.plan||r.plan});drawRide();if(navigator.share){try{await navigator.share({title:r.title,text:'Fahrt live verfolgen: '+r.title,url:S.vl})}catch(_){}}else{try{await navigator.clipboard.writeText(S.vl);msg('Link erzeugt und kopiert.','ok')}catch(_){msg('Link erzeugt.','ok')}}return}
    S.tok='';S.vl='';S.ride=Object.assign(j.ride,{plan:j.ride.plan||r.plan});drawRide();msg('Gespeichert.','ok')}catch(_){}}

/* ----- Bedienung: alles über die eine Fläche (keine Fenster) ----- */
let FQT=0;
function bind(){
  app.addEventListener('click',async e=>{const t=e.target;if(!t||!t.closest)return;
    const st=t.closest('[data-star]');if(st){e.preventDefault();e.stopPropagation();const id=st.dataset.star,on=st.dataset.add?true:!isFav(id);
      try{const r=await fetch('/api/track/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'follow',id,on})});const j=await r.json().catch(()=>({code:'other'}));if(!j.ok){S.favMsg=why(j);drawList();return}}catch(err){S.favMsg=why('net');drawList();return}
      S.favMsg='';if(on){const m=await pushOn();S.favMsg=m;S.addOpen=false}S.hits=null;await favLoad();drawList();if(S.ride&&$('#tk-live'))drawRide();drawMap();return}
    const op=t.closest('[data-open]');if(op){e.preventDefault();if(op.closest('#tk-pp')){S.pil=null;S.pilHtml=''}select(op.dataset.open);if(!wide()){const m=app.querySelector('.tk-main');if(m&&m.scrollIntoView)try{m.scrollIntoView({block:'start',behavior:'smooth'})}catch(_){m.scrollIntoView()}}return}
    if(t.closest('[data-desel]')){select(null);return}
    const fl=t.closest('[data-filt]');if(fl){S.filt=fl.dataset.filt==='mine'?'mine':'all';try{localStorage.setItem('bwTkF',S.filt)}catch(_){}drawList();drawMap();return}
    const mo=t.closest('[data-more]');if(mo){S.more=S.more||{};S.more[mo.dataset.more]=true;drawList();return}
    const c=t.closest('[data-pchip],[data-padd]');if(c){if(c.dataset.padd){S.addOpen=!S.addOpen;S.hits=null;drawList();const f=$('#tk-fq');if(f)f.focus();return}
      if(c.dataset.ride){S.pil=null;S.pilHtml='';select(c.dataset.ride);return}if(S.pil===c.dataset.pchip){S.pil=null;S.pilHtml='';drawList();return}pilotOpen(c.dataset.pchip);return}
    if(t.closest('[data-ppx]')){S.pil=null;S.pilHtml='';drawList();return}
    const pr=t.closest('[data-prm]');if(pr){try{const j=await api('/api/track/push',{action:'follow',id:pr.dataset.prm,on:false});if(j.ok){S.pil=null;S.pilHtml='';await favLoad();drawList();drawMap()}}catch(_){}return}
    const bx=t.closest('[data-x]');if(bx){act(bx);return}});
  app.addEventListener('change',async e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.fpush)return;const on=t.checked;
    try{const j=await api('/api/track/push',{action:'fpush',id:t.dataset.fpush,on});if(!j.ok){t.checked=!on;return}if(on){const m=await pushOn();S.favMsg=m}await favLoad();drawList()}catch(_){t.checked=!on}});
  app.addEventListener('input',e=>{if(e.target.id!=='tk-fq')return;clearTimeout(FQT);const q=e.target.value.trim();if(q.length<2){S.hits=null;hitsDraw();return}
    FQT=setTimeout(async()=>{try{const r=await fetch('/api/track/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'search',q})});const j=await r.json().catch(()=>({code:'other'}));S.hits=j.hits||[];S.hitErr=j.hits?'':why(j);hitsDraw()}catch(err){S.hits=[];S.hitErr=why('net');hitsDraw()}},300)});
  /* Klappteile: Zustand merken (toggle blubbert nicht – darum in der Einfangphase) */
  app.addEventListener('toggle',e=>{const d=e.target;if(d&&d.dataset&&d.dataset.fold)S.open[d.dataset.fold]=d.open},true);
  /* Esc hebt die Auswahl auf (nicht beim Tippen in einem Feld) */
  document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!S.sel||S.vk||!shown())return;const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;select(null)});
  /* Zähler jede Sekunde (kein Abruf) */
  if(!S.tick)S.tick=setInterval(()=>{if(!shown())return;drawCount();if(S.ride)drawStatus()},1000)}

/* ----- Adresse: Zurück/Vor und geteilte Links ----- */
function route(){msg('');S.vk=viewKey();app.classList.toggle('tk-solo',!!S.vk);
  if(S.vk){stopList();$('#tk-side').innerHTML='';if(S.rid!==S.vk.split('.')[0]){S.sel=null;apply(S.vk.split('.')[0])}return}
  list();apply(rideId())}
if(PAGE)window.addEventListener('hashchange',()=>{if(app)route()});
else{/* App: «#live&f=<id>» – dem Reiter-Umschalter (alps.js, hört nach uns auf hashchange und liest beim Start den Hash) kurz «#live» zeigen.
     Beim Laden: Auswahl merken (S.pend), mount() schreibt sie zurück. Bei hashchange: gleich nach allen anderen Zuhörern zurückschreiben. */
  const hide=()=>{if(!/^#live&/.test(location.hash))return null;const id=BWTK.selFrom('',location.hash,false);try{history.replaceState(history.state,'',BWTK.selUrl(location.pathname,location.search,'',null,false))}catch(e){}return id||''};
  {const id=hide();if(id)S.pend=id}
  window.addEventListener('hashchange',()=>{const id=hide();if(id==null)return;setTimeout(()=>{if(location.hash==='#live'&&id){try{history.replaceState(history.state,'',BWTK.selUrl(location.pathname,location.search,'',id,false))}catch(e){}}if(app&&started)apply(id||null)},0)});
  window.addEventListener('popstate',()=>{if(app&&started&&/^#live(&|$)/.test(location.hash))apply(rideId())})}
/* In die App einhängen (live.js, Reiter «Live-Cockpit»): host = #lv-frame. Wiederholte Aufrufe hängen dieselbe Ansicht nur um (Karte bleibt).
   sel: eigene laufende Fahrt vorwählen (einmal je Fahrt, nur ohne Auswahl in der Adresse). */
function mount(host,o){if(!host)return;shell();if(app.parentNode!==host){host.innerHTML='';host.appendChild(app);if(S.map)S.map.resize()}
  if(S.pend){const id=S.pend;S.pend=null;try{history.replaceState(history.state,'',hrefOf(id))}catch(e){}}
  if(!started){started=true;route()}
  const own=o&&o.sel;if(own&&S.auto!==own){S.auto=own;if(!S.sel&&!rideId())select(own,{replace:true})}}
const I={S,api,msg,why,esc,$,get app(){return app},clk,ago,nf,p2,dlgClose:()=>select(null,{replace:true}),loadList,drawList,drawRide};
/* öffentlich: mount (live.js); state/px nur zum Prüfen (Tests) */
root.BWTKV={mount,select:id=>select(id),state:()=>({sel:S.sel,filt:S.filt,rides:S.rides.length,marks:S.marks.map(m=>m.rid),c:S.map?Object.assign({},S.map.c):null,s:S.map?S.map.s:null}),
  px:id=>{const m=S.marks.find(k=>k.rid===id),cv=S.map&&$('#tk-map canvas');if(!m||!cv)return null;const b=cv.getBoundingClientRect();return{x:b.left+S.map.X(m.lon),y:b.top+S.map.Y(m.lat),lat:m.lat,lon:m.lon}}};
if(PAGE){const h=document.getElementById('tk-app');mount(h)}
})();
