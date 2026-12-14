/* Balloon Manager – «Fahrt verfolgen», Seite track.html: die EINE Ansicht einer Live-Fahrt für alle, die sie sehen dürfen.
   Übersicht: laufende und beendete Fahrten (gestartet wird in der App: «Fahrt starten» im Fahrtdetail, in «Meine Fahrten» oder im Reiter Live-Cockpit).
   Live-Ansicht (#ride=<id>, für Link-Besucher #v=<Schlüssel>): GPS-Status, Kacheln je Ballonart (Gas: Ballast; Heissluft: Gas/Hülle nur wenn gesendet),
   Bordwerte nur soweit das Gerät sie liefert, Karte mit Plan, Spur, Modellbahnen (ICON/ECMWF/GFS/Strasi), Soll/Ist, Modelle gegen Ist, Wind gemessen
   gegen Modell, Landeort-Prognosen, Profile, GPX/KML. Die Analyse rechnet das sendende Gerät (live.js) und legt sie auf den Server; hier wird nur angezeigt.
   Zugang: alle Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat (Server prüft), und – nur für eine Fahrt, nur ansehen, ohne Konto –
   wer vom Piloten den Ansichts-Link (#v=<Schlüssel>) bekommt. Die reinen Funktionen stehen in window.BWTK (Test: test/t_page.js). */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const R=Math.PI/180;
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
/* Kernzahlen im Fenster: Reihenfolge je Ballonart (Gas: Ballast gleich nach der Höhe) */
function coreNums(type,P,ride){const l=P[P.length-1]||ride.last||{},mo=motion(P)||{},vz=vario(P),st=stats(P),N=[];
  N.push(['Höhe',l.a!=null?nf(l.a)+' m':'–',l.a!=null?nf(l.a/0.3048)+' ft':'']);
  const rb=l.rb!=null?l.rb:ride.rb;if(type==='gas')N.push(['Restballast',rb!=null?nf(rb)+' kg':'–',(ride.drops||[]).length?(ride.drops.length+' Abwürfe'):'']);
  N.push(['Fahrt',mo.kmh!=null?nf(mo.kmh,mo.kmh<10?1:0)+' km/h':'–',mo.hd!=null?'Kurs'+crs(mo.hd):'']);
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

/* ---------- Seite track.html ---------- */
if(typeof document==='undefined'||typeof document.getElementById!=='function'||!document.getElementById('tk-app'))return;
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
if(/[?&]embed=1/.test(location.search))document.documentElement.classList.add('embed');
const app=$('#tk-app'),msgEl=$('#msg');
const msg=(t,c)=>{msgEl.className='msg '+(c||'err');msgEl.textContent=t||''};
const S={rides:[],ride:null,pts:[],since:0,map:null,fitted:false,poll:null,tick:null,tok:'',vl:'',vk:null,ana:null,anaAt:0};
const api=async(u,b)=>{const r=await fetch(u,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'});
  if(r.status===401){location.href='/login.html?r='+encodeURIComponent(location.pathname+location.hash);throw new Error('login')}const j=await r.json().catch(()=>({error:true,code:r.status>=500?'store':'other'}));if(r.status===403&&j.code==='track'){noAccess();throw new Error('track')}return j};
function noAccess(){stop();stopList();if(DLG)DLG.hidden=true;app.innerHTML='<div class="card"><h1>Nicht freigeschaltet</h1><p>'+esc(why('track'))+' Wer vom Piloten einen Ansichts-Link hat, öffnet ihn direkt.</p><p><a href="/">Zur App</a></p></div>'}
function stop(){if(S.poll)clearInterval(S.poll);if(S.tick)clearInterval(S.tick);S.poll=S.tick=null}
function stopList(){if(S.lpoll)clearInterval(S.lpoll);if(S.ltick)clearInterval(S.ltick);S.lpoll=S.ltick=null}
/* Fenster mit allen Daten einer Fahrt (Vollbild auf dem Handy), schliessbar mit ✕, ESC oder Zurück */
let DLG=null;const box=()=>S.vk||!DLG?app:DLG.querySelector('.tk-dlgc');
function dlgOpen(){if(!DLG){DLG=document.createElement('div');DLG.className='tk-dlg';DLG.setAttribute('role','dialog');DLG.setAttribute('aria-modal','true');DLG.innerHTML='<div class="tk-dlgw"><button type="button" class="tk-x" aria-label="Schliessen" data-close="1">✕</button><div class="tk-dlgc"></div></div>';document.body.appendChild(DLG);
    DLG.addEventListener('click',e=>{if(e.target===DLG||(e.target.closest&&e.target.closest('[data-close]')))dlgClose()})}
  DLG.hidden=false;document.documentElement.classList.add('tk-modal')}
function dlgClose(){if(rideId()){if(S.fromList)history.back();else{history.replaceState(null,'',location.pathname+location.search);route()}}}
function dlgHide(){stop();if(DLG){DLG.hidden=true;DLG.querySelector('.tk-dlgc').innerHTML=''}document.documentElement.classList.remove('tk-modal');S.ride=null;S.map=null}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&DLG&&!DLG.hidden)dlgClose()});
const rideId=()=>{const m=/[#&]ride=([a-f0-9]{16})/.exec(location.hash);return m?m[1]:null};
/* Ansichts-Link: #v=<Fahrt>.<Schlüssel> – ohne Konto, nur diese Fahrt, nur lesend */
const viewKey=()=>{const m=/[#&]v=([a-f0-9]{16}\.[a-f0-9]{40})/.exec(location.hash);return m?m[1]:null};
const lamp=l=>'<span class="tk-l l'+l+'"></span>';
const NOTE='<div class="tk-foot"><h2>Datenschutz</h2>'+[
  ['Wer sieht mit?','Alle Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat, sehen laufende und beendete Fahrten mit allen Daten. Der Betreiber kann zur Betreuung des Dienstes Fahrten einsehen.'],
  ['Ansichts-Link','Wer vom Piloten den Link bekommt, sieht nur diese eine Fahrt – ohne Konto, nur lesend. Der Pilot kann ihn jederzeit widerrufen (Fenster › Mehr).'],
  ['Wie lange wird gespeichert?','Beendete Fahrten bleiben dauerhaft im Fahrtenbuch, mit allen Punkten in voller Auflösung (höchstens 500 je Konto; ist es voll, läuft die älteste nach 30 Tagen ab, mit Hinweis). Nicht beendete Fahrten werden 30 Tage nach der Landung gelöscht.'],
  ['Löschen','Jede eigene Fahrt kannst du jederzeit löschen (Fenster › Mehr › Löschen); beim Löschen des Kontos gehen alle Fahrten mit. Der Lerneintrag für das Strasi-Modell bleibt nur als anonyme Vergleichswerte.']
].map(x=>'<details><summary>'+x[0]+'</summary><p>'+x[1]+'</p></details>').join('')+'</div>';
const MCOL={icon_seamless:'#e67e22',ecmwf_ifs025:'#8e44ad',gfs_seamless:'#2e8b57',strasi:'#c2185b'};

/* ----- Übersicht: eine Zeile je Fahrt mit den ersten Fakten; Tipp öffnet das Fenster ----- */
async function list(){if(S.lpoll)return;await loadList();S.lpoll=setInterval(loadList,15000);S.ltick=setInterval(drawCount,1000)}
async function loadList(){let j;try{j=await api('/api/track')}catch(e){return}if(!S.favLoaded)await favLoad();if(!j.rides){msg(why(j));return}S.rides=j.rides;if(j.admin&&!S.extLd){S.extLd=1;const sc=document.createElement('script');sc.src='track-admin.js';sc.onload=()=>{try{root.BWTKA&&root.BWTKA(I)}catch(e){}};document.head.appendChild(sc)}msg('');drawList()}
/* Status einer Zeile: gross und sofort erkennbar – LIVE (rot, pulsierend), Signal alt (gelb), gelandet, beendet, geplant */
function stPill(r,now){const g=BWTK.group(r,now),fx=BWTK.fixState(r.last,now);
  if(r.status==='live')return'<span class="tk-st st-live'+(fx.lv?' old':'')+'"><i class="tk-dot"></i>LIVE</span>';
  if(r.status==='landed'&&g==='live')return'<span class="tk-st st-landed">GELANDET</span>';
  if(g==='plan')return'<span class="tk-st st-plan">GEPLANT</span>';return'<span class="tk-st st-ended">BEENDET</span>'}
function row(r){const now=Date.now(),g=BWTK.group(r,now),fx=BWTK.fixState(r.last,now),N=BWTK.rowNums(r,now),sym=MapSym(r.type,r.col,38);
  const sub=[r.site||r.title,TYW[r.type]].filter(Boolean).map(esc).join(' · ');
  const when=g==='plan'?'<span class="tk-cd" data-cd="'+r.t0+'">'+BWTK.countdown(r.t0,now)+'</span>':r.status==='live'&&r.last?'<span class="tk-ago'+(fx.lv?' old':'')+'">letzter Punkt vor <span data-ago="'+r.last.t+'">'+BWTK.ago(now-r.last.t)+'</span></span>':'';
  return'<div class="tk-row g-'+g+'"><a class="tk-ra" href="#ride='+r.id+'" data-open="'+r.id+'" aria-label="'+esc((r.pilot||'Pilot')+' – '+(r.title||'Fahrt')+' öffnen')+'"></a><span class="tk-sym">'+sym+'</span>'+
    '<span class="tk-rm"><span class="tk-rh"><b class="tk-pi" style="--pc:'+(r.col||'#008bd2')+'">'+esc(r.pilot||'–')+'</b>'+stPill(r,now)+'</span><span class="tk-rt">'+sub+'</span>'+when+'</span>'+star(r)+
    (N.length&&g!=='plan'?'<span class="tk-nums">'+N.map(x=>'<span><b>'+esc(x[1])+'</b><small>'+x[0]+'</small></span>').join('')+'</span>':'')+'</div>'}
const SECT=[['live','Live jetzt'],['done','Beendet'],['plan','Geplant']];
function drawList(){const now=Date.now(),R0=BWTK.orderRides(S.rides),G={plan:[],live:[],done:[]};for(const r of R0)G[BWTK.group(r,now)].push(r);
  const fq=$('#tk-fq'),fqv=fq?fq.value:'',foc=document.activeElement===fq,emb=document.documentElement.classList.contains('embed');
  const sec=(k,t)=>{const L=G[k];if(!L.length&&k!=='live')return'';const lim=k==='done'&&!(S.more&&S.more.done)?5:999;
    return'<section class="tk-sec s-'+k+'"><h2>'+(k==='live'&&L.length?'<i class="tk-dot"></i>':'')+t+' <span class="tk-n">'+L.length+'</span></h2>'+
      (L.length?L.slice(0,lim).map(row).join('')+(L.length>lim?'<button type="button" class="sec tk-more" data-more="'+k+'">Alle '+L.length+' zeigen</button>':''):
        '<div class="tk-empty"><span class="tk-esym">'+MapSym('hot','#8a94a3',44)+'</span><p><b>Gerade ist niemand in der Luft.</b><br>Wer startet, erscheint hier sofort.</p><a class="tk-go" href="/#live"'+(emb?' target="_top"':'')+'>Live starten</a></div>')+'</section>'};
  app.innerHTML='<h1 class="tk-h1">Fahrt verfolgen</h1>'+(S.vk?'':pbarHtml())+SECT.map(x=>sec(x[0],x[1])).join('')+'<div id="tk-x1"></div>'+NOTE;if(S.ext&&S.ext.list)S.ext.list();
  {const f=$('#tk-fq');if(f){f.value=fqv;if(foc){f.focus();try{f.setSelectionRange(fqv.length,fqv.length)}catch(e){}}if(S.hits)hitsDraw()}}}
app.addEventListener('click',e=>{const m=e.target.closest&&e.target.closest('[data-more]');if(m){S.more=S.more||{};S.more[m.dataset.more]=true;drawList()}});
function drawCount(){const now=Date.now();document.querySelectorAll('[data-cd]').forEach(el=>{el.textContent=BWTK.countdown(+el.dataset.cd,now)});document.querySelectorAll('[data-ago]').forEach(el=>{el.textContent=BWTK.ago(now-+el.dataset.ago)})}
app.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-open]');if(a)S.fromList=true});
/* Favoriten: Stern beim Piloten (Liste, Fenster) und kleine Liste mit Suche. Ein Stern = Push beim Start jeder neuen Fahrt dieses Piloten (einmal je Fahrt). */
async function favLoad(){S.favLoaded=true;try{const r=await fetch('/api/track/push',{cache:'no-store'});const j=await r.json();if(j&&!j.error){S.favs=j.favs||[];S.pushPub=j.pub;S.pushMail=j.mail;S.pushStale=!!j.stale;pushSync()}}catch(e){S.favs=[]}}
/* beim Öffnen: hat dieses Gerät schon die Erlaubnis, das Abo still mit dem Server abgleichen (alter Schlüssel / vom Pushdienst abgelehnt → neu abonnieren) */
async function pushSync(){try{if(!S.pushPub||!(root.Notification&&Notification.permission==='granted'))return;const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration(),sub=reg&&reg.pushManager?await reg.pushManager.getSubscription():null;if(!sub&&!S.pushStale)return;if(sub&&sameKey(sub,S.pushPub)&&!S.pushStale)return;const r=await pushEnsure(S.pushPub,{stale:S.pushStale});S.pushStale=false;if(r.renewed){S.favMsg=why('renewed');if(typeof drawList==='function'&&!S.ride)drawList()}}catch(e){}}
const isFav=id=>(S.favs||[]).some(f=>f.id===id);
function star(r){if(!r.pid||r.mine||S.vk)return'';const on=isFav(r.pid);return'<button type="button" class="tk-star'+(on?' on':'')+'" data-star="'+r.pid+'" data-name="'+esc(r.pilot||'')+'" aria-pressed="'+on+'" title="'+(on?'Aus «Meine Piloten» entfernen':'Zu «Meine Piloten» hinzufügen')+'">'+(on?'★':'☆')+'</button>'}
/* «Meine Piloten»: Leiste oben – Live-Piloten links (roter Punkt), danach alphabetisch; «＋» öffnet die Suche */
function pbarHtml(){const F=BWTK.chipOrder(S.favs||[]);
  return'<nav class="tk-pbar" aria-label="Meine Piloten"><div class="tk-chips">'+F.map(f=>'<button type="button" class="tk-chip'+(f.live?' on':'')+'" data-pchip="'+f.id+'" data-ride="'+(f.ride||'')+'" style="--pc:'+(f.col||'#008bd2')+'">'+(f.live?'<i class="tk-dot"></i>':'')+'<span>'+esc(f.name)+'</span>'+(f.push?'':'<i class="tk-mute" title="Push aus">🔕</i>')+'</button>').join('')+
    '<button type="button" class="tk-chip tk-add" data-padd="1" aria-expanded="'+(!!S.addOpen)+'" aria-label="Piloten hinzufügen">＋'+(F.length?'':' <span>Piloten hinzufügen</span>')+'</button></div>'+
    (S.addOpen?'<div class="tk-fs"><input type="search" id="tk-fq" placeholder="Pilot suchen …" autocomplete="off" aria-label="Pilot suchen"><div id="tk-fh" class="tk-fh" hidden></div></div>':'')+(S.favMsg?'<p class="note tk-fm">'+esc(S.favMsg)+'</p>':'')+'</nav>'}
/* kleines Blatt zu einem Piloten (offline): letzte Fahrt, Push je Pilot, Entfernen – Esc/Zurück schliesst (#p=<id>) */
const pilotId=()=>{const m=/[#&]p=([a-f0-9]{16})/.exec(location.hash);return m?m[1]:null};
let SH=null;
async function sheetOpen(id){if(!SH){SH=document.createElement('div');SH.className='tk-shw';SH.innerHTML='<div class="tk-sheet" role="dialog" aria-modal="true" aria-label="Pilot"><button type="button" class="tk-x" data-shx="1" aria-label="Schliessen">✕</button><div class="tk-shc"></div></div>';document.body.appendChild(SH);
    SH.addEventListener('click',e=>{if(e.target===SH||(e.target.closest&&e.target.closest('[data-shx]')))history.back()})}
  SH.hidden=false;const c=SH.querySelector('.tk-shc');c.innerHTML='<p class="note">Lade …</p>';
  let j;try{j=await api('/api/track/push',{action:'pilot',id})}catch(e){return}if(pilotId()!==id)return;if(!j.ok){c.innerHTML='<p class="note">'+esc(why(j))+'</p>';return}
  const L=j.last,N=L?[['Datum',fD8(L.t)],['Fahrzeit',L.dur!=null?ago(L.dur):'–'],['Strecke',L.dist?nf(L.dist,1)+' km':'–'],['max. Höhe',L.maxA!=null?nf(L.maxA)+' m':'–']]:[];
  c.innerHTML='<div class="tk-shh"><span class="tk-sym">'+MapSym(L?L.type:'hot',j.col,36)+'</span><b class="tk-pi" style="color:'+j.col+'">'+esc(j.name)+'</b></div>'+
    (L?'<a class="tk-shl" href="#ride='+L.id+'" data-shride="'+L.id+'"><span class="tk-rt">Letzte Fahrt · '+esc(L.title)+'</span><span class="tk-nums">'+N.map(x=>'<span><b>'+esc(x[1])+'</b><small>'+x[0]+'</small></span>').join('')+'</span></a>':'<p class="note">Noch keine beendete Fahrt.</p>')+
    '<label class="tk-tog"><input type="checkbox" data-fpush="'+j.id+'"'+(j.push?' checked':'')+'><span>🔔 Push bei Live-Start</span></label>'+
    '<button type="button" class="sec tk-rm2" data-prm="'+j.id+'">Entfernen</button>'}
function sheetHide(){if(SH){SH.hidden=true;SH.querySelector('.tk-shc').innerHTML=''}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&SH&&!SH.hidden)history.back()});
app.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('[data-pchip],[data-padd]');if(!c)return;
  if(c.dataset.padd){S.addOpen=!S.addOpen;S.hits=null;drawList();const f=$('#tk-fq');if(f)f.focus();return}
  if(c.dataset.ride){S.fromList=true;location.hash='ride='+c.dataset.ride;return}
  S.fromList=true;location.hash='p='+c.dataset.pchip});
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-shride]');if(!a)return;e.preventDefault();sheetHide();history.replaceState(null,'',location.pathname+location.search+'#ride='+a.dataset.shride);route()});
document.addEventListener('change',async e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.fpush)return;const on=t.checked;
  try{const j=await api('/api/track/push',{action:'fpush',id:t.dataset.fpush,on});if(!j.ok){t.checked=!on;return}if(on){const m=await pushOn();S.favMsg=m}await favLoad();drawList()}catch(_){t.checked=!on}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-prm]');if(!b)return;
  try{const j=await api('/api/track/push',{action:'follow',id:b.dataset.prm,on:false});if(j.ok){await favLoad();history.back();drawList()}}catch(_){}});
let FQT=0;
app.addEventListener('input',e=>{if(e.target.id!=='tk-fq')return;clearTimeout(FQT);const q=e.target.value.trim();if(q.length<2){S.hits=null;hitsDraw();return}
  FQT=setTimeout(async()=>{try{const r=await fetch('/api/track/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'search',q})});const j=await r.json().catch(()=>({code:'other'}));S.hits=j.hits||[];S.hitErr=j.hits?'':why(j);hitsDraw()}catch(err){S.hits=[];S.hitErr=why('net');hitsDraw()}},300)});
function hitsDraw(){const el=$('#tk-fh');if(!el)return;const H=S.hits;if(!H){el.hidden=true;el.innerHTML='';return}el.hidden=false;
  el.innerHTML=H.length?H.map(h=>'<button type="button" class="tk-hit" data-star="'+h.id+'" data-name="'+esc(h.name)+'" data-add="1">'+(isFav(h.id)||h.fav?'★':'☆')+' '+esc(h.name)+'</button>').join(''):'<span class="note">'+esc(S.hitErr||'Kein Pilot gefunden.')+'</span>'}
async function pushOn(){/* Erlaubnis und Abo auf diesem Gerät (beim ersten Stern) */
  if(!S.pushPub)await favLoad();const r=await pushEnsure(S.pushPub,{ask:true,stale:S.pushStale});S.pushStale=false;return r.ok?(r.renewed?why('renewed'):''):why(r.code)}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-star]');if(!b)return;e.preventDefault();e.stopPropagation();const id=b.dataset.star,on=b.dataset.add?true:!isFav(id);
  try{const r=await fetch('/api/track/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'follow',id,on})});const j=await r.json().catch(()=>({code:'other'}));if(!j.ok){S.favMsg=why(j);drawList();return}}catch(err){S.favMsg=why('net');drawList();return}
  S.favMsg='';if(on){const m=await pushOn();S.favMsg=m;S.addOpen=false}S.hits=null;await favLoad();drawList();if(S.ride&&$('#tk-live'))drawRide()},true);
const MapSym=(t,c,px)=>root.MapData&&root.MapData.balloonSvg?root.MapData.balloonSvg(t,px||30,c):'';

/* ----- Live-Ansicht ----- */
async function open(id){stop();S.pts=[];S.since=0;S.ride=null;S.map=null;S.fitted=false;S.ana=null;S.anaAt=0;S.rid=id;S.tok='';S.vl='';if(!S.vk)dlgOpen();
  box().innerHTML='<p class="note">Lade Fahrt …</p>';await pull(id,true);if(!S.ride)return;S.poll=setInterval(()=>pull(id),15000);S.tick=setInterval(()=>{drawStatus();},1000)}
async function pull(id,first){let j;const q='since='+S.since+'&ana='+(S.anaAt||0);
  try{if(S.vk){const r=await fetch('/api/track/view?'+q,{cache:'no-store',headers:{'x-bm-view':S.vk}});j=await r.json().catch(()=>({reason:'Antwort nicht lesbar'}))}else j=await api('/api/track?ride='+id+'&'+q)}
  catch(e){if(e.message!=='login'&&e.message!=='track'&&S.ride)drawStatus('Keine Verbindung – nächster Versuch in 15 s');return}
  if(S.rid!==id&&!S.vk)return;
  if(!j.ride){box().innerHTML='<div class="card"><h2>'+(S.vk?'Link nicht gültig':'Fahrt nicht gefunden')+'</h2><p class="note">'+esc(why(j))+'</p></div>';stop();return}
  const plan=S.ride&&S.ride.plan;S.ride=j.ride;if(!j.ride.plan)S.ride.plan=plan||[];if(j.ride.ana){S.ana=j.ride.ana;S.anaAt=j.ride.anaAt||0}S.learn=j.ride.learn||S.learn||null;
  S.pts=BWTK.merge(S.pts,j.pts||[]);S.since=S.pts.length?S.pts[S.pts.length-1].s:S.since;
  if(first||!$('#tk-live'))drawRide();else{drawStatus();drawTiles();drawMap();drawProf();drawFacts();drawAna()}}
const planPath=()=>{const r=S.ride;return r.plan&&r.plan.length>1?r.plan:S.ana&&S.ana.path&&S.ana.path.length>1?S.ana.path:[]};
/* Fenster einer Fahrt: Kopf (Pilot, Status, Schliessen) · Karte · Kernzahlen · Plan/Modelle/Strasi · Profile · Bordwerte · Export.
   Verwaltung nur für den Eröffner, als schmale Leiste unter dem Kopf; Teilen-Link klein. */
function drawRide(){const r=S.ride,V=!!r.view,gas=r.type==='gas';
  const own=r.mine?'<div class="tk-own"><div class="tk-ob">'+(r.status==='live'?'<button type="button" class="sec" data-x="land">Landung melden</button>':'')+(r.status!=='ended'?'<button type="button" class="sec" data-x="end">Fahrt beenden</button>':'<button type="button" class="sec" data-x="reopen">Wieder öffnen</button>')+
      (r.status!=='ended'?'<button type="button" class="tk-lk" data-x="share" title="Ansichts-Link: diese Fahrt ohne Konto ansehen, nur lesend">🔗 Link teilen</button>':'')+'</div>'+
      '<details class="tk-adv"><summary>Mehr</summary><div class="tk-ob">'+(r.viewLink?'<button type="button" class="sec" data-x="unview" title="Link sofort sperren">Link widerrufen</button>':'')+''+(r.status!=='ended'?'<button type="button" class="sec" data-x="arch" title="Archiv: ohne Ablauf aufbewahren">'+(r.arch?'Aus dem Archiv':'Ins Archiv')+'</button>':'')+'<button type="button" class="sec" data-x="del">Löschen</button>'+(r.status!=='ended'?'<button type="button" class="sec" data-x="token" title="Für ein anderes Gerät statt des Handys">Geräte-Token</button>':'')+'</div>'+
      (r.status!=='ended'?'<p class="note">Fremdgerät: <code>'+esc(location.origin)+'/api/track/ingest</code> · <code>Authorization: Bearer &lt;Token&gt;</code></p>':'')+'<div id="tk-tok"></div></details><div id="tk-vl"></div></div>':!V&&S.ext&&S.ext.bar?S.ext.bar(r):'';
  box().innerHTML='<div id="tk-live" class="tk-'+(gas?'gas':'hot')+'"><div class="tk-hd"><span class="tk-sym">'+MapSym(r.type,r.col,40)+'</span><div class="tk-hm"><div class="tk-rh"><b class="tk-pi" style="--pc:'+(r.col||'#008bd2')+'">'+esc(r.pilot||'Pilot')+'</b><span id="tk-st">'+stPill(r,Date.now())+'</span>'+star(r)+'</div>'+
      '<div class="tk-sub">'+[r.title,r.site&&r.site!==r.title?r.site:'',TYW[r.type],r.tStart?'Start '+fDT(r.tStart,r.tz):'geplant '+fDT(r.t0,r.tz)].filter(Boolean).map(esc).join(' · ')+(V?' · <i>Ansicht über den Link des Piloten</i>':'')+'</div>'+zNote(r)+'</div></div>'+
    own+'<div id="tk-fix" class="tk-fix"></div>'+
    '<div class="tk-mapc"><div id="tk-map" class="vmap"></div><div class="tk-leg"><span><i style="background:linear-gradient(90deg,#1f6fd1,#d13b1f)"></i>Spur (Farbe = Höhe)</span><span><i class="ds"></i>Plan</span><span><i style="background:#c2185b"></i>Strasi</span><span><i style="background:#e67e22"></i>ICON</span><span><i style="background:#8e44ad"></i>ECMWF</span><span><i style="background:#2e8b57"></i>GFS</span>'+(gas?'<span><i style="background:#e0a800"></i>Ballast</span>':'')+'</div></div>'+
    '<div id="tk-nums" class="tk-nums tk-big"></div><div id="tk-si"></div><div id="tk-ana"></div>'+
    '<section class="card"><h2>Profile</h2><div id="tk-prof"></div></section>'+
    '<details class="card tk-bord"'+(root.innerWidth>700?' open':'')+'><summary><h2>Bordwerte</h2></summary><div id="tk-tiles" class="tk-tiles"></div><div id="tk-facts"></div><div id="tk-sun" class="note"></div></details>'+
    '<p class="tk-exp">Spur speichern: <button type="button" class="tk-lk" data-x="gpx">GPX</button> · <button type="button" class="tk-lk" data-x="kml">KML</button></p></div>';
  drawStatus();drawTiles();drawFacts();drawProf();drawAna();setTimeout(drawMap,30);if(S.tok)tokBox();if(S.vl)vlBox()}
function drawStatus(extra){const el=$('#tk-fix');if(!el||!S.ride)return;const r=S.ride,l=S.pts[S.pts.length-1]||r.last,fx=BWTK.fixState(l,Date.now());
  const st=$('#tk-st');if(st)st.innerHTML=stPill(Object.assign({},r,{last:l}),Date.now());
  el.className='tk-fix l'+(r.status==='ended'||r.status==='landed'?0:fx.lv);
  el.innerHTML=lamp(r.status==='ended'||r.status==='landed'?0:fx.lv)+(r.status==='plan'?'Noch keine Position'+(r.t0>Date.now()?' · Start '+BWTK.countdown(r.t0,Date.now()):''):r.status==='ended'?'Fahrt beendet'+(r.ended?' '+fDT(r.ended):''):fx.txt)+(r.landed?' · Landung '+(r.landed.how==='auto'?'erkannt':r.landed.how==='manuell'?'gemeldet':r.landed.how==='gerät'?'vom Gerät gemeldet':'')+' '+clk(r.landed.t):'')+(r.hops?' · '+r.hops+' Zwischenlandung(en)':'')+(r.mine&&r.note?'<br><small>'+esc(r.note)+'</small>':'')+(extra?' · '+esc(extra):'')}
function drawTiles(){const el=$('#tk-tiles');if(!el)return;el.innerHTML=BWTK.tilesOf(S.ride.type,S.pts,S.ride).filter(t=>t.h!=='Fahrt').map(t=>'<div class="tk-t"><h3>'+t.h+'</h3>'+t.r.map(x=>'<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div>').join('')}
const tile=(h,rows)=>'<div class="tk-t"><h3>'+h+'</h3>'+rows.map(x=>'<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div>';
function drawFacts(){const n=$('#tk-nums');if(n)n.innerHTML=BWTK.coreNums(S.ride.type,S.pts,S.ride).map(x=>'<span><small>'+x[0]+'</small><b>'+esc(x[1])+'</b>'+(x[2]?'<em>'+esc(x[2])+'</em>':'')+'</span>').join('');
  const el=$('#tk-facts');if(!el)return;const r=S.ride,st=BWTK.stats(S.pts);
  el.innerHTML='<div class="tk-tiles">'+tile('Spur',[['Ballon',TYW[r.type]||'–'],['Start',st.t0?fDT(st.t0):'–'],['Punkte',String(S.pts.length)]])+
    (r.landed?tile('Landung',[['Zeit',fDT(r.landed.t)],['Ort',r.landed.la.toFixed(4)+'°N '+r.landed.lo.toFixed(4)+'°E'],['Höhe',r.landed.a!=null?nf(r.landed.a)+' m':'–']]):'')+'</div>'}
function drawProf(){const el=$('#tk-prof');if(!el)return;const r=S.ride,a=BWTK.profSvg(S.pts,{key:'a',plan:planPath(),drops:r.type==='gas'?r.drops:null,unit:'m ü. M.',label:'Höhenprofil'}),b=r.type==='gas'?BWTK.profSvg(S.pts,{key:'rb',drops:r.drops,unit:'kg Restballast',h:150,label:'Restballast'}):'',c=r.type!=='gas'&&S.pts.some(p=>p.fu!=null)?BWTK.profSvg(S.pts,{key:'fu',unit:'% Gasvorrat',h:150,label:'Gasvorrat'}):'';
  el.innerHTML=(a?'<h3>Höhe</h3>'+a+'<div class="note">Blau gefahren · grau gestrichelt geplant'+(r.type==='gas'?' · rot Ballastabwurf':'')+'</div>':'<p class="note">Noch keine Höhendaten.</p>')+(b?'<h3>Restballast</h3>'+b:'')+(c?'<h3>Gasvorrat</h3>'+c:'')}
/* Analyse des sendenden Geräts: Planung, Soll/Ist, Modelle gegen Ist, Landeorte, Wind, Strasi */
function drawAna(){const el=$('#tk-ana');if(!el)return;const A=S.ana,r=S.ride,l=S.pts[S.pts.length-1],P=planPath();let h='';
  {const sie=$('#tk-si');if(sie&&!A)sie.innerHTML=''}
  if(!A)h='<div class="card"><h2>Plan und Modelle</h2><p class="note">'+(r.status==='plan'||!S.pts.length?'Die Analyse kommt, sobald das sendende Gerät die ersten Punkte hat.':'Das sendende Gerät rechnet Plan, Modelle und Strasi alle paar Minuten und legt sie hier ab – noch keine Analyse angekommen.')+'</p></div>';
  else{const src=A.src;let si='<div class="card"><h2>Plan: Soll gegen Ist</h2>'+(src?'<div class="box l0"><b>'+(src.kind==='saved'?'Planung: gespeichert vom '+fDT(src.at):src.kind==='plan'?'Planung: Plan aus dem Fahrtdetail':'Planung: jetzt neu gerechnet '+fDT(src.at)+' ab dem ersten Punkt')+'</b>'+(src.kind==='saved'&&src.vers?' · '+src.vers+(src.vers===1?' Fassung':' Fassungen'):'')+' · Analyse vom '+clk(A.at)+' (sendendes Gerät)</div>':'')+(A.err?'<p class="note">Hinweis: '+esc(A.err)+'</p>':'');
    const x=l&&P.length>1?BWTK.crossTrack(P,l.la,l.lo):null;h=si;si='';
    if(x){const dz=l.a!=null&&x.alt!=null?l.a-x.alt:null,dm=x.t?(l.t-x.t)/60000:null,lv=x.d>10?2:x.d>3?1:0;
      h+='<div class="tk-k"><div class="tk-s l'+lv+'"><small>Abstand zur Bahn</small><b>'+nf(x.d,x.d<10?1:0)+' km</b><span>'+(x.d<0.05?'auf der Bahn':x.side+' der Bahn')+(x.off?' · ausserhalb des Plans':'')+'</span></div><div class="tk-s"><small>Soll-Höhe hier</small><b>'+(x.alt!=null?nf(x.alt)+' m':'–')+'</b><span>'+(dz==null?'':Math.abs(dz)<30?'auf Soll-Höhe':(dz>0?'+':'−')+nf(Math.abs(dz))+' m '+(dz>0?'zu hoch':'zu tief'))+'</span></div><div class="tk-s"><small>Zeit gegen Plan</small><b>'+(dm==null?'–':Math.abs(dm)<1?'±0':nf(Math.abs(dm))+' min')+'</b><span>'+(dm==null?'':Math.abs(dm)<1?'im Plan':dm>0?'hinter Plan':'vor Plan')+'</span></div></div>'}
    h+='</div>';const sie=$('#tk-si');if(sie){sie.innerHTML=h;h=''}
    const ids=Object.keys(A.models||{}),pe=P[P.length-1],cur=r.landed?{la:r.landed.la,lo:r.landed.lo}:l;
    if(ids.length){h+='<div class="card"><h2>Modellvergleich und Strasi</h2><div class="tw"><table><tr><th>Modell</th><th>Landung mit Steuerplan</th><th>↔ Plan</th><th>↔ '+(r.landed?'echte Landung':'Ist')+'</th><th>Wind Ist gegen Modell</th><th>Restfahrt mit Live-Korrektur</th></tr>'+
      ids.map(id=>{const m=A.models[id],e=m.e,c=m.corr,d=(a,b)=>BWTK.distKm({la:a.lat,lo:a.lon},{la:b.lat!=null?b.lat:b.la,lo:b.lon!=null?b.lon:b.lo});
        return'<tr><td><b style="color:'+(MCOL[id]||'#333')+'">'+esc(m.n)+'</b></td><td>'+(e?(e.out?'verlässt das Feld':e.lat.toFixed(3)+'°N '+e.lon.toFixed(3)+'°E'):'–')+'</td><td>'+(e&&!e.out&&pe?nf(d(e,pe))+' km':'–')+'</td><td>'+(e&&!e.out&&cur?nf(d(e,cur),1)+' km':'–')+'</td>'+
          '<td>'+(c?(Math.abs(c.dd)<3?'±0°':(c.dd>0?'+':'−')+nf(Math.abs(c.dd))+'°')+' · '+(c.k>=1?'+':'−')+nf(Math.abs(c.k-1)*100)+' %':'–')+'</td><td>'+(m.rest?m.rest.lat.toFixed(3)+'°N '+m.rest.lon.toFixed(3)+'°E'+(l?' · '+nf(d(m.rest,l))+' km':''):'–')+'</td></tr>'}).join('')+'</table></div>';
      const NM={icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',gfs_seamless:'GFS'};
      if(A.weights)h+='<div class="note"><b>Strasi-Mischfeld:</b> '+A.weights.map(q=>(NM[q.id]||q.id)+' '+Math.round(q.share*100)+' %'+(q.live&&Math.abs(q.live-1)>=0.01?' (live ×'+q.live.toFixed(2)+')':'')+(q.prior&&Math.abs(q.prior-1)>=0.01?' (gelernt ×'+q.prior.toFixed(2)+')':'')).join(', ')+'. Strasi lernt während der Fahrt mit: das Modell, das den gemessenen Wind gerade am besten trifft, bekommt mehr Gewicht (ab 20 ruhigen Messungen).</div>';
      if(A.live)h+='<div class="note">Gemessen gegen Modell bisher: '+Object.keys(A.live).filter(k=>NM[k]).map(k=>NM[k]+' '+nf(A.live[k].ve,1)+' km/h Fehler ('+A.live[k].n+')').join(' · ')+'</div>';
      h+='<div class="note">'+(S.learn?'Lerneintrag für das Strasi-Modell: Stand '+clk(S.learn.at)+', '+S.learn.n+' Abschnitte (Version '+S.learn.ver+') – fliesst beim nächsten wöchentlichen Lauf ein, auch wenn die Fahrt abbricht.':'Der Lerneintrag für das Strasi-Modell entsteht, sobald genug ruhige Messungen da sind, und wird laufend aktualisiert.')+'</div></div>'}
    if(A.lands&&A.lands.length)h+='<div class="card"><h2>Landeort-Prognosen</h2><div class="tw"><table><tr><th>Prognose</th><th>Landeort</th><th>Strecke · Dauer</th><th>von hier</th></tr>'+A.lands.map(x=>'<tr><td>'+esc(x.n)+'</td><td>'+(x.lat!=null?x.lat.toFixed(3)+'°N '+x.lon.toFixed(3)+'°E':'–')+'</td><td>'+(x.dist!=null?nf(x.dist)+' km · '+Math.floor(x.dur/60)+':'+p2(x.dur%60)+' h':x.ist?'':x.ok===false?'nicht fahrbar':'–')+'</td><td>'+(x.lat!=null&&l?nf(BWTK.distKm({la:x.lat,lo:x.lon},l),1)+' km':'–')+'</td></tr>').join('')+'</table></div></div>';
    if(A.wind)h+='<div class="card"><h2>Wind: gemessen gegen Modell</h2><p><b>'+esc(A.wind.txt)+'</b></p><div class="tw"><table><tr><th>Höhe m</th><th>gemessen</th><th>Modell ('+esc((A.models[A.wind.ref]||{}).n||'')+')</th><th>Abweichung</th><th>Güte</th></tr>'+A.wind.rows.map(w=>'<tr><td>'+nf(w[0])+'–'+nf(w[0]+100)+'</td><td>'+String(w[1]%360).padStart(3,'0')+'° · '+w[2]+' km/h</td><td>'+(w[3]!=null?String(w[3]%360).padStart(3,'0')+'° · '+w[4]+' km/h':'–')+'</td><td class="'+(w[8]!=null?'lv'+w[8]:'')+'">'+(w[5]!=null?(w[5]>0?'+':'')+w[5]+'° · '+(w[6]>0?'+':'')+w[6]+' km/h':'–')+'</td><td>'+(w[7]<0.3?'unsicher':w[7]<0.7?'mittel':'gut')+'</td></tr>').join('')+'</table></div><div class="note">Aus der Drift der Spur je 100-m-Band. Messungen beim Steigen oder Sinken über 2.5 m/s, bei ungenauem GPS oder beim Beschleunigen zählen wenig oder gar nicht.</div></div>'}
  el.innerHTML=h}
let BASE=false;function base(){if(BASE||!root.MapData||!root.MapData.setBaseEU)return;BASE=true;fetch('basemap_eu.json').then(r=>r.ok?r.json():null).then(j=>{if(j)root.MapData.setBaseEU(j)}).catch(()=>{})}
function drawMap(){const host=$('#tk-map');if(!host||!root.VMap)return;base();try{if(!S.map)S.map=new root.VMap(host,{eu:true});
  const r=S.ride,lines=[],marks=[],P=S.pts.map(p=>({lat:p.la,lon:p.lo,alt:p.a,t:p.t})),PP=planPath(),A=S.ana;
  if(PP.length>1){lines.push({pts:PP,color:'#5b6b82',width:2.6,dash:[8,6],label:'Plan'});const e=PP[PP.length-1];marks.push({lat:e.lat,lon:e.lon,label:'Plan: Landung',color:'#8fa3b5',kind:'land'})}
  if(A&&A.models)for(const id of Object.keys(A.models)){const m=A.models[id];if(m.pts&&m.pts.length>1){lines.push({pts:m.pts,color:MCOL[id]||'#888',width:id==='strasi'?3:2.2,dash:id==='strasi'?[10,4]:[6,5],label:m.n});if(m.e&&!m.e.out)marks.push({lat:m.e.lat,lon:m.e.lon,label:m.n,color:MCOL[id]||'#888'})}
    if(m.rest&&m.rest.pts&&m.rest.pts.length>1)lines.push({pts:m.rest.pts,color:MCOL[id]||'#888',width:1.6,dash:[2,4]})}
  if(P.length>1)lines.push({pts:P,colorFn:p=>BWTK.altCol(p.alt),width:4,label:'Spur'});
  if(P.length)marks.push({lat:P[0].lat,lon:P[0].lon,label:'Start '+clk(P[0].t),color:'#18864b'});
  if(r.type==='gas')for(const d of r.drops||[])marks.push({lat:d.la,lon:d.lo,label:'Ballast '+clk(d.t)+(d.kg?' · '+d.kg+' kg':''),color:'#e0a800'});
  if(r.landed)marks.push({lat:r.landed.la,lon:r.landed.lo,label:'Landung '+clk(r.landed.t),color:'#c0392b',kind:'land'});
  else if(P.length){const e=P[P.length-1];marks.push({lat:e.lat,lon:e.lon,label:(r.pilot?r.pilot+' · ':'')+(e.alt!=null?nf(e.alt)+' m':clk(e.t)),color:r.col||'#008bd2',kind:r.type==='gas'?'gas':'hot'})}
  const all=PP.concat(P);let bnd=null;if(!S.fitted&&all.length&&root.boundsOf){bnd=root.boundsOf(all,0.05,0.15);S.fitted=true}
  S.map.setOverlay({lines,marks},bnd,bnd?'tk'+(r.id||'v'):undefined)}catch(e){host.textContent='Karte nicht darstellbar: '+String(e&&e.message||e).slice(0,80)}
  const sun=$('#tk-sun'),l=S.pts[S.pts.length-1]||planPath()[0];if(sun&&l&&root.B&&root.B.sunTimes){const la=l.la!=null?l.la:l.lat,lo=l.lo!=null?l.lo:l.lon,s=root.B.sunTimes(Date.now(),la,lo);if(s&&s.rise)sun.textContent='Sonne heute an der '+(S.pts.length?'letzten Position':'Startstelle')+': Aufgang '+clk(s.rise)+', Untergang '+clk(s.set)+'.'}}
function save(name,text,type){try{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},500)}catch(e){msg('Speichern nicht möglich')}}
const fname=ext=>(S.ride.type==='gas'?'gasfahrt-':'heissluftfahrt-')+String(S.ride.title||'').toLowerCase().replace(/[^a-z0-9äöü]+/g,'-').replace(/^-|-$/g,'').slice(0,40)+'-'+new Date(S.pts.length?S.pts[0].t:S.ride.t0).toISOString().slice(0,10)+'.'+ext;
function vlBox(){const el=$('#tk-vl');if(!el)return;el.innerHTML='<div class="tk-tokb"><code id="tk-vlu">'+esc(S.vl)+'</code><div class="btns">'+(navigator.share?'<button type="button" data-x="share2">Teilen</button>':'')+'<button type="button" class="sec" data-x="copy">Link kopieren</button><button type="button" class="sec" data-x="unview">Widerrufen</button></div></div>'}
function tokBox(){const el=$('#tk-tok');if(el)el.innerHTML='<div class="tk-tokb"><b>Token – nur jetzt sichtbar:</b><code>'+esc(S.tok)+'</code><div class="btns"><button type="button" class="sec" data-x="tokcopy">Kopieren</button></div></div>'}
const lsKey=id=>{try{const o=JSON.parse(localStorage.getItem('bwLive')||'{}');return o&&o.ride===id&&o.vkey?o.vkey:''}catch(e){return''}};
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-x]');if(!b||!S.ride)return;const x=b.dataset.x,r=S.ride;
  if(x==='gpx')return save(fname('gpx'),BWTK.gpx(r,S.pts),'application/gpx+xml');if(x==='kml')return save(fname('kml'),BWTK.kml(r,S.pts),'application/vnd.google-earth.kml+xml');
  if(x==='share2'){try{await navigator.share({title:r.title,text:'Fahrt live verfolgen: '+r.title,url:S.vl})}catch(_){}return}
  if(x==='tokcopy'){try{await navigator.clipboard.writeText(S.tok);msg('Token kopiert.','ok')}catch(_){prompt('Token',S.tok)}return}
  if(x==='copy'){try{await navigator.clipboard.writeText(S.vl);msg('Link kopiert.','ok')}catch(_){prompt('Ansichts-Link',S.vl)}return}
  if(x==='share'){const k=lsKey(r.id);if(k&&r.viewLink){S.vl=location.origin+location.pathname+'#v='+k;vlBox();return}if(r.viewLink&&!confirm('Neuen Link erzeugen? Der bisherige wird ungültig.'))return}
  if(x==='unview'&&!confirm('Link widerrufen? Wer ihn hat, sieht die Fahrt danach nicht mehr.'))return;
  if(x==='del'&&!confirm('Diese Fahrt mit allen Punkten endgültig löschen?'))return;if(x==='end'&&!confirm('Fahrt beenden? Danach nimmt sie keine Punkte mehr an.'))return;if(x==='land'&&!confirm('Landung jetzt melden (letzte Position)?'))return;
  try{const j=await api('/api/track',{action:x==='share'?'view':x,id:r.id,on:x==='arch'?!r.arch:undefined});if(!j.ok)return msg(why(j));
    if(x==='del'){dlgClose();loadList();return}if(x==='token'){S.tok=j.token;tokBox();msg('Token erzeugt.','ok');return}
    if(x==='share'){S.vl=location.origin+location.pathname+'#v='+j.key;try{const o=JSON.parse(localStorage.getItem('bwLive')||'{}');if(o&&o.ride===r.id){o.vkey=j.key;localStorage.setItem('bwLive',JSON.stringify(o))}}catch(_){}
      S.ride=Object.assign(j.ride,{plan:j.ride.plan||r.plan});drawRide();if(navigator.share){try{await navigator.share({title:r.title,text:'Fahrt live verfolgen: '+r.title,url:S.vl})}catch(_){}}else{try{await navigator.clipboard.writeText(S.vl);msg('Link erzeugt und kopiert.','ok')}catch(_){msg('Link erzeugt.','ok')}}return}
    S.tok='';S.vl='';S.ride=Object.assign(j.ride,{plan:j.ride.plan||r.plan});drawRide();msg('Gespeichert.','ok')}catch(_){}});
/* Liste immer (auch bei genau einer Live-Fahrt); #ride=<id> öffnet zusätzlich das Fenster dieser Fahrt (Push-Tipp, Lesezeichen) */
function route(){msg('');S.vk=viewKey();if(S.vk){open(S.vk.split('.')[0]);return}list();const pid=pilotId();if(pid){sheetOpen(pid);return}else sheetHide();const id=rideId();if(id){if(id!==S.rid||!DLG||DLG.hidden)open(id)}else{dlgHide();S.rid=null;S.fromList=false}}
const I={S,api,msg,why,esc,$,app,clk,ago,nf,p2,dlgClose,loadList,drawList,drawRide};
window.addEventListener('hashchange',route);route();
})();
