/* Ballon-Wetter v2 – Rechenkern (ohne DOM, in Node testbar). Exportiert als globales B. */
(function(root){
'use strict';
const R=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/* ---------- Geometrie ----------
   Windrichtung d = Richtung, AUS der der Wind kommt (Grad, 0 = Nord, 90 = Ost).
   uv() liefert die Driftkomponenten in m/s: u nach Osten, v nach Norden (also WOHIN die Luft strömt). */
const uv=(kmh,d)=>{const m=kmh/3.6;return[-m*Math.sin(d*R),-m*Math.cos(d*R)]};
const heading=(u,v)=>(Math.atan2(u,v)/R+360)%360;                 /* Kurs, wohin es geht */
/* Längendifferenz über die Datumsgrenze auf −180…180 (G-05); fern davon bleibt der Wert exakt gleich */
const dLon=x=>x>180?x-360:x<-180?x+360:x;
const dist=(a,b,c,d)=>Math.hypot(dLon(d-b)*Math.cos((a+c)/2*R)*111.32,(c-a)*111.32); /* km */
/* Distanz auf dem WGS84-Ellipsoid (Vincenty) in km – so werten FAI und Gordon Bennett; Rückfall auf Grosskreis bei fehlender Konvergenz */
function distG(lat1,lon1,lat2,lon2){const a=6378137,f=1/298.257223563,b=a*(1-f),L=dLon(lon2-lon1)*R,U1=Math.atan((1-f)*Math.tan(lat1*R)),U2=Math.atan((1-f)*Math.tan(lat2*R));
  const sU1=Math.sin(U1),cU1=Math.cos(U1),sU2=Math.sin(U2),cU2=Math.cos(U2);let lam=L,it=0,sS,cS,sig,cA2,c2m;
  do{const sl=Math.sin(lam),cl=Math.cos(lam);sS=Math.sqrt((cU2*sl)**2+(cU1*sU2-sU1*cU2*cl)**2);if(sS===0)return 0;cS=sU1*sU2+cU1*cU2*cl;sig=Math.atan2(sS,cS);
    const sA=cU1*cU2*sl/sS;cA2=1-sA*sA;c2m=cA2?cS-2*sU1*sU2/cA2:0;const C=f/16*cA2*(4+f*(4-3*cA2)),lp=lam;lam=L+(1-C)*f*sA*(sig+C*sS*(c2m+C*cS*(-1+2*c2m*c2m)));if(Math.abs(lam-lp)<1e-12)break}while(++it<200);
  if(it>=200){const p1=lat1*R,p2=lat2*R,h=Math.sin((p2-p1)/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(L/2)**2;return 2*6371.0088*Math.asin(Math.sqrt(h))}
  const u2=cA2*(a*a-b*b)/(b*b),A=1+u2/16384*(4096+u2*(-768+u2*(320-175*u2))),Bq=u2/1024*(256+u2*(-128+u2*(74-47*u2)));
  const ds=Bq*sS*(c2m+Bq/4*(cS*(-1+2*c2m*c2m)-Bq/6*c2m*(-3+4*sS*sS)*(-3+4*c2m*c2m)));return b*A*(sig-ds)/1000}
const bearing=(a,b,c,d)=>(Math.atan2(dLon(d-b)*Math.cos((a+c)/2*R),c-a)/R+360)%360;
const ROSE=['N','NNO','NO','ONO','O','OSO','SO','SSO','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const rose=d=>ROSE[Math.round((((d%360)+360)%360)/22.5)%16];
const angDiff=(a,b)=>{let d=Math.abs(a-b)%360;return d>180?360-d:d};
/* Position um (u,v) m/s über dt Sekunden verschieben */
function advance(lat,lon,u,v,dt){const la=lat+v*dt/111320;let lo=lon+u*dt/(111320*Math.cos((lat+la)/2*R));if(lo>=180)lo-=360;else if(lo<-180)lo+=360;return[la,lo]}
function pip(p,lat,lon){/* p: [[lon,lat],...] */let ins=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const xi=p[i][0],yi=p[i][1],xj=p[j][0],yj=p[j][1];if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)ins=!ins}return ins}

/* ---------- Open-Meteo ---------- */
/* E4: Abdeckung der Regionalmodelle als gemeinsame Tabelle für alle Reiter (Wetterkarte, Region, Gebirge): [Süd, Nord, West, Ost]; nicht aufgeführt = weltweit.
   Werte wie bisher in wxmap.js. Weitere Regionalmodelle (HRRR, HRDPS, JMA MSM, UKMO 2 km, HARMONIE …) erst mit geprüftem Gebiet aufnehmen (docs/weltweit.md). */
const MODCOV={icon_d2:[43.2,58.0,-3.9,20.3],meteofrance_arome_france:[37.5,55.4,-12,16],icon_eu:[29.5,70.5,-23.5,62.5],meteofrance_arpege_europe:[20,72,-32,42]};
/* deckt Modell id das Rechteck [Süd, Nord, West, Ost] ganz ab? */
function modelCovers(id,b){const a=MODCOV[id];if(!a)return true;return b[0]>=a[0]&&b[1]<=a[1]&&b[2]>=a[2]&&b[3]<=a[3]}
const TZ='Europe/Zurich';/* Rückfall, wenn kein Startort bekannt ist */
/* ---------- Anzeige-Zeitzone (Wunsch David 14.12.2026): alle Uhrzeiten in der Ortszeit des Startorts, im Profil wahlweise UTC.
   Nur Anzeige und Eingabe – gerechnet wird weiter in UTC-Millisekunden. Z.site: Zone des Startorts der gerade gezeichneten Ansicht
   (ST.ltz in app.js zeigt hierher), Z.fb: Rückfall (gewählte Fahrt im Ablauf), Z.utc: Profil «Zeiten anzeigen in: UTC».
   Zone aus den Koordinaten: Open-Meteo liefert sie mit jedem Bodenwetter-Abruf (timezone=auto) – zoneAt nimmt den nächsten bekannten Ort. */
const Z={utc:false,site:null,fb:null,pts:[]};
/* Ergebnis je Zone merken: ein neues Intl.DateTimeFormat je Aufruf kostete beim Ziehen im Höhenprofil spürbar Zeit (jede Uhrzeit fragt die Zone ab) */
const OKTZ=new Map(),okTz=tz=>{if(!tz||typeof tz!=='string'||tz==='GMT')return false;let r=OKTZ.get(tz);if(r===undefined){try{new Intl.DateTimeFormat('en',{timeZone:tz});r=true}catch(e){r=false}if(OKTZ.size<200)OKTZ.set(tz,r)}return r};
function zone(tz){if(Z.utc)return'UTC';if(okTz(tz))return tz;if(okTz(Z.site))return Z.site;let f=null;try{f=Z.fb&&Z.fb()}catch(e){}return okTz(f)?f:TZ}
function zoneLearn(lat,lon,tz){if(!okTz(tz)||!isFinite(+lat)||!isFinite(+lon))return;if(Z.pts.some(p=>Math.abs(p[0]-lat)<1e-3&&Math.abs(p[1]-lon)<1e-3))return;Z.pts.push([+lat,+lon,tz]);if(Z.pts.length>400)Z.pts.shift()}
/* Zone am Ort (Startplatz): eigene Angabe s.tz, sonst nächster bekannter Ort bis 150 km, sonst null */
function zoneAt(s){if(!s)return null;if(okTz(s.tz))return s.tz;const la=+s.lat,lo=+s.lon;if(!isFinite(la)||!isFinite(lo))return null;let b=null,bd=150;
  for(const p of Z.pts){const d=111*Math.hypot(p[0]-la,(p[1]-lo)*Math.cos(la*Math.PI/180));if(d<bd){bd=d;b=p[2]}}return b||zoneGuess(la,lo)}
/* grober Rückfall ohne Abruf (bevor Open-Meteo die Zone geliefert hat): Europa nach Ländergruppen, USA nach Längengrad, sonst volle Stunden nach Längengrad */
function zoneGuess(la,lo){if(la>34&&la<72&&lo>-11&&lo<41){if(lo<-6.2&&la<42.2&&la>36.8)return'Europe/Lisbon';if(la>49.8&&lo<1.8&&!(la<51.2&&lo>1.2))return la>51.4&&lo<-5.4&&la<55.4?'Europe/Dublin':'Europe/London';
    if(lo>=20&&la>=59.6)return la>65.5&&lo<23.6?'Europe/Stockholm':la>69&&lo<28.5?'Europe/Oslo':'Europe/Helsinki';
    if(lo>=21&&la>=53.9&&la<59.7)return'Europe/Riga';if(lo>=22&&la<48.3&&la>39.6)return lo<28.1&&la>41.2?'Europe/Bucharest':la<41.8?'Europe/Athens':'Europe/Sofia';
    if(lo>=28&&la>=44)return'Europe/Kyiv';return'Europe/Zurich'}
  if(la>24&&la<50&&lo>-125&&lo<-66){return lo>-87.5?'America/New_York':lo>-101?'America/Chicago':lo>-114.5?(la<37&&lo<-109?'America/Phoenix':'America/Denver'):'America/Los_Angeles'}
  const h=Math.round(lo/15);return h===0?'UTC':'Etc/GMT'+(h>0?'-':'+')+Math.abs(h)}
/* Zone einer Fahrt: eigene Angabe, Startplatz, erster Punkt des Wegs (mehrtägige Gasfahrt: immer die Zone des Startorts) */
function zoneOf(r){if(!r)return null;if(okTz(r.tz))return r.tz;const s=r.site||{};return zoneAt(s)||(r.path&&r.path[0]&&zoneAt(r.path[0]))||(r.src&&r.src!==r?zoneOf(r.src):null)||(r.lat!=null?zoneAt(r):null)}
/* f mit der Zone tz zeichnen (tz leer: bisherige Zone behalten) */
function zrun(tz,f){const l=Z.site;Z.site=tz||l;try{return f()}finally{Z.site=l}}
/* für Rechnung und Gruppierung (Wochenende, Tag einer Fahrt): Ortszeit des Startorts, nie UTC – die Profil-Einstellung ändert keine Ergebnisse */
function zcalc(tz){return okTz(tz)?tz:okTz(Z.site)?Z.site:TZ}
function zfmtC(t,o,tz){try{return new Intl.DateTimeFormat('de-CH',Object.assign({timeZone:zcalc(tz)},o)).format(new Date(t))}catch(e){return''}}
const fmtCache={};
function zfmt(t,o,tz){const z=zone(tz),k=z+JSON.stringify(o||{});try{const f=fmtCache[k]||(fmtCache[k]=new Intl.DateTimeFormat('de-CH',Object.assign({timeZone:z},o)));return f.format(new Date(t))}catch(e){return new Date(t).toISOString().slice(11,16)}}
/* «14:55», bei UTC «14:55 Z» (bare: ohne Z, für Achsen) */
function zhm(t,tz,bare){return zfmt(t,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'},tz)+(Z.utc&&!bare?' Z':'')}
/* Stunde/Minute/Wochentag/Datum in der Anzeigezone (Ersatz für getHours() usw.) */
function zparts(t,tz){const z=zone(tz);let P;try{P=new Intl.DateTimeFormat('en-GB',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',weekday:'short',hourCycle:'h23'}).formatToParts(new Date(t))}catch(e){const d=new Date(t);return{y:d.getUTCFullYear(),mo:d.getUTCMonth()+1,d:d.getUTCDate(),h:d.getUTCHours(),mi:d.getUTCMinutes(),s:d.getUTCSeconds(),wd:d.getUTCDay()}}
  const g=k=>+(P.find(p=>p.type===k)||{}).value;return{y:g('year'),mo:g('month'),d:g('day'),h:g('hour')%24,mi:g('minute'),s:g('second'),wd:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf((P.find(p=>p.type==='weekday')||{}).value)}}
/* Versatz der Zone zur Zeit t in ms */
function zoff(t,tz){const p=zparts(t,tz);return Date.UTC(p.y,p.mo-1,p.d,p.h,p.mi,p.s)-Math.floor(t/1000)*1000}
/* Eingabe lesen: Wandzeit (Jahr, Monat 1–12, Tag, Stunde, Minute) in der Anzeigezone → ms. Sommerzeit-Lücke: die Zeit danach */
function zms(y,mo,d,h,mi,tz){const w=Date.UTC(y,mo-1,d,h||0,mi||0);const t=w-zoff(w,tz);return w-zoff(t,tz)}
/* «2026-12-14» + «13:00» in der Anzeigezone → ms (NaN bei falscher Eingabe) */
function zinput(ds,hm,tz){const a=/^(\d{4})-(\d\d)-(\d\d)$/.exec(String(ds||'')),b=/^(\d{1,2}):(\d\d)$/.exec(String(hm||'00:00'));return a&&b?zms(+a[1],+a[2],+a[3],+b[1],+b[2],tz):NaN}
/* Tag (JJJJ-MM-TT) in der Anzeigezone */
function zday(t,tz){const p=zparts(t,tz);return p.y+'-'+String(p.mo).padStart(2,'0')+'-'+String(p.d).padStart(2,'0')}
/* Wandzeit «JJJJ-MM-TTTHH:MM» am Startort (Zone tz, nie die Anzeige-UTC) → ms – für Ortszeit-Texte der Wetterdaten (Sonnenaufgang usw.) */
function zwall(s,tz){const m=/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(String(s||''));if(!m)return NaN;const u=Z.utc;Z.utc=false;try{return zms(+m[1],+m[2],+m[3],+m[4],+m[5],zcalc(tz))}finally{Z.utc=u}}
/* Kurzname der Zone («MEZ», «MESZ», «WEZ», «GMT-7») zur Zeit t */
function zabbr(t,tz){if(Z.utc)return'UTC';try{const P=new Intl.DateTimeFormat('de-CH',{timeZone:zone(tz),timeZoneName:'short'}).formatToParts(new Date(t||Date.now()));return(P.find(p=>p.type==='timeZoneName')||{}).value||''}catch(e){return''}}
const devTz=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){return''}};
/* gleiche Uhrzeiten wie das Gerät (Januar und Juli)? */
const sameAsDev=z=>{const d=devTz();if(z===d)return true;try{return[Date.UTC(2026,0,15,12),Date.UTC(2026,6,15,12)].every(t=>new Intl.DateTimeFormat('en',{timeZone:z,hour:'2-digit',minute:'2-digit',day:'2-digit'}).format(t)===new Intl.DateTimeFormat('en',{timeZone:d||'UTC',hour:'2-digit',minute:'2-digit',day:'2-digit'}).format(t))}catch(e){return false}};
/* einmal je Ansicht: «Zeiten: Ortszeit Lissabon, WEZ» bzw. «Zeiten: UTC»; leer, wenn die Zone die des Geräts ist */
function zoneTxt(name,tz,t){const z=zone(tz);if(Z.utc)return'Zeiten: UTC';if(sameAsDev(z))return'';const a=zabbr(t,tz);return'Zeiten: Ortszeit'+(name?' '+String(name).split(' (')[0]:'')+(a?', '+a:'')}
/* G-08: Bodenwetter und Profil je Ort in der Zeitzone des Ortes abfragen (Fenster, Sonnenauf-/-untergang, Abend). Für Plätze in der Schweiz ist das Europe/Zurich wie bisher. */
const TZQ='auto';
function qs(p){return Object.entries(p).filter(([k,v])=>v!==undefined&&v!==null).map(([k,v])=>k+'='+encodeURIComponent(v).replace(/%2C/g,',')).join('&')}
function extractJSON(v,d=0){
  if(d>12||v==null)return null;
  if(typeof v==='string'){
    const i=v.search(/[\[{]/);if(i<0)return null;
    const e=Math.max(v.lastIndexOf(']'),v.lastIndexOf('}'));if(e<i)return null;
    try{return extractJSON(JSON.parse(v.slice(i,e+1)),d+1)}catch(_){return null}
  }
  if(Array.isArray(v)){
    if(v.length&&v[0]&&typeof v[0]==='object'&&(v[0].hourly||v[0].elevation!==undefined))return v;
    for(const x of v){const r=extractJSON(x,d+1);if(r)return r}return null;
  }
  if(typeof v==='object'){
    if(v.hourly||Array.isArray(v.elevation)||Array.isArray(v.elements)||(v.error===true&&v.reason))return v;
    for(const k of Object.keys(v)){const r=extractJSON(v[k],d+1);if(r)return r}
  }
  return null;
}
function parseOM(j){
  return(Array.isArray(j)?j:[j]).map(r=>{
    const off=r.utc_offset_seconds||0,o={lat:r.latitude,lon:r.longitude,elev:r.elevation,h:r.hourly,daily:r.daily,prof:{},cprof:{},tz:r.timezone};
    zoneLearn(r.latitude,r.longitude,r.timezone);
    o.t=r.hourly.time.map(s=>Date.parse(s+':00Z')-off*1000);
    o.hIdx={};r.hourly.time.forEach((s,i)=>o.hIdx[s]=i);
    return o;
  });
}
const AGL=[10,80,120,180];
const SURF=['temperature_2m','dew_point_2m','relative_humidity_2m','precipitation','cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high','visibility','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cape','freezing_level_height','wind_speed_120m','wind_direction_120m','wind_speed_850hPa','wind_direction_850hPa','wind_speed_700hPa','wind_direction_700hPa','pressure_msl','temperature_850hPa','temperature_700hPa'];
const PL_PROF=[950,925,900,850,800,750,700,650,600,550,500,450,400];
const PL_REG=[950,925,900,850,800,700,600];
const PL_ALP=[950,900,850,800,700,600,500,400];
const windVars=pl=>[].concat(...AGL.map(a=>['wind_speed_'+a+'m','wind_direction_'+a+'m']),...pl.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa']));
const FC='https://api.open-meteo.com/v1/forecast?';
function urlSurface(sites){return FC+qs({latitude:sites.map(s=>s.lat).join(','),longitude:sites.map(s=>s.lon).join(','),hourly:SURF.join(','),daily:'sunrise,sunset',forecast_days:8,wind_speed_unit:'kmh',timezone:TZQ})}
function urlProfile(s){return FC+qs({latitude:s.lat,longitude:s.lon,hourly:windVars(PL_PROF).concat(PL_PROF.map(p=>'cloud_cover_'+p+'hPa'),['freezing_level_height','cloud_cover_low','cloud_cover_mid','cloud_cover_high']).join(','),forecast_days:8,wind_speed_unit:'kmh',timezone:TZQ})}
function urlField(pts,model,pl,fd){return FC+qs({latitude:pts.map(p=>p[0]).join(','),longitude:pts.map(p=>p[1]).join(','),hourly:windVars(pl).concat(pl.map(p=>'cloud_cover_'+p+'hPa')).join(','),models:model&&model!=='best_match'?model:undefined,forecast_days:fd||8,wind_speed_unit:'kmh',timezone:'GMT'})}
const FOG_PL=[1000,975,950,925,900,850];
function urlLanding(pts){return FC+qs({latitude:pts.map(p=>p[0]).join(','),longitude:pts.map(p=>p[1]).join(','),hourly:['temperature_2m','dew_point_2m','relative_humidity_2m','visibility','cloud_cover_low','precipitation','wind_speed_10m','wind_gusts_10m','wind_direction_10m'].concat(...FOG_PL.map(p=>['relative_humidity_'+p+'hPa','geopotential_height_'+p+'hPa'])).join(','),forecast_days:8,wind_speed_unit:'kmh',timezone:'GMT'})}

/* ---------- meteoblue Forecast API (Pakete profilewind-1h + profileheight-1h, je Abruf ein Punkt) ---------- */
const PL_MB=[950,900,850,800,750,700,650,600,550,500];
function mbUrl(lat,lon,key,domain){return'https://my.meteoblue.com/packages/profilewind-1h_profileheight-1h?'+qs({lat,lon,domain:domain||undefined,tz:'UTC',timeformat:'timestamp_utc',windSpeedUnit:'km/h',forecastDays:7,format:'json',apikey:key})}
/* Vergleich mit meteoblue: Trajektorien-Seite von meteoblue für genau diesen Ort (nur ein Link, kein Abruf, keine Credits) */
function mbWebUrl(lat,lon,lang){const p={de:'de/wetter',fr:'fr/meteo'}[lang]||'en/weather';return'https://www.meteoblue.com/'+p+'/aviation/trajectories/'+Math.abs(lat).toFixed(3)+(lat<0?'S':'N')+Math.abs(lon).toFixed(3)+(lon<0?'W':'E')}
function mbFind(v,d){d=d||0;if(d>12||v==null)return null;
  if(typeof v==='string'){const i=v.indexOf('{');if(i<0)return null;const e=v.lastIndexOf('}');if(e<i)return null;try{return mbFind(JSON.parse(v.slice(i,e+1)),d+1)}catch(_){return null}}
  if(Array.isArray(v)){for(const x of v){const r=mbFind(x,d+1);if(r)return r}return null}
  if(typeof v==='object'){if(v.data_1h||v.error_message||(v.error===true))return v;for(const k of Object.keys(v)){const r=mbFind(v[k],d+1);if(r)return r}}
  return null}
function mbParse(j,lat,lon){
  const D=j&&j.data_1h;if(!D||!D.time)throw{code:'mb',message:(j&&(j.error_message||j.message))||'Antwort ohne Profildaten'};
  const t=D.time.map(x=>typeof x==='number'?(x<1e11?x*1000:x):Date.parse(String(x).replace(' ','T')+(String(x).length<=16?':00Z':'')));
  const h={};let n=0;
  for(const p of PL_MB){const sp=D['windspeedprofile_'+p+'_mb'],dr=D['winddirectionprofile_'+p+'_mb'],g=D['heightprofile_'+p+'_mb'];
    if(sp&&dr&&g){h['wind_speed_'+p+'hPa']=sp;h['wind_direction_'+p+'hPa']=dr;h['geopotential_height_'+p+'hPa']=g;n++}}
  if(!n)throw{code:'mb',message:'Antwort ohne Wind- oder Höhenprofil (Paket nicht freigeschaltet?)'};
  const m=j.metadata||{};
  return{lat:m.latitude!=null?m.latitude:lat,lon:m.longitude!=null?m.longitude:lon,elev:m.height!=null?m.height:0,t,h,prof:{},cprof:{},run:m.modelrun_utc};
}

/* meteoblue Paket air-1h: Thermik, Grenzschicht, Gewitter, Quellwolken, Nullgradgrenze (eigener Abruf – fehlt das Paket im Schlüssel, bleibt der Rest unberührt) */
function mbAirUrl(lat,lon,key){return'https://my.meteoblue.com/packages/air-1h?'+qs({lat,lon,tz:'UTC',timeformat:'timestamp_utc',forecastDays:7,format:'json',apikey:key})}
const hPa2m=p=>p==null||!(p>0)?null:Math.round(44330*(1-Math.pow(p/1013.25,0.1903)));
function mbAirParse(j){const D=j&&j.data_1h;if(!D||!D.time)throw{code:'mb',message:(j&&(j.error_message||j.message))||'Antwort ohne Daten (Paket air nicht freigeschaltet?)'};
  const t=D.time.map(x=>typeof x==='number'?(x<1e11?x*1000:x):Date.parse(String(x).replace(' ','T')+(String(x).length<=16?':00Z':''))),g=k=>Array.isArray(D[k])?D[k]:[];
  if(!g('boundarylayerheight').length&&!g('thunderstorm_probability').length)throw{code:'mb',message:'Paket air ohne Werte'};
  return{t,blh:g('boundarylayerheight'),up:g('convectiveupdraftvelocity'),dth:g('dry_thermal_height'),ts:g('thunderstorm_probability'),cape:g('cape'),li:g('liftedindex'),ccb:g('convectivecloudbase_pressure').map(hPa2m),cct:g('convectivecloudtop_pressure').map(hPa2m),fl:g('freezinglevelheight'),soar:g('soaring_height')}}
/* Tag auswerten: Thermik an/aus (Aufwind ≥ 1 m/s oder Grenzschicht ≥ 900 m), Gewitter, Quellwolken, Nullgrad */
function airDay(A,t0,t1,sr,ss){const ix=[];for(let i=0;i<A.t.length;i++)if(A.t[i]>=t0&&A.t[i]<t1)ix.push(i);if(!ix.length)return null;
  const th=i=>(A.up[i]!=null&&A.up[i]>=1)||(A.up[i]==null&&A.blh[i]!=null&&A.blh[i]>=900),day=ix.filter(i=>A.t[i]>=sr&&A.t[i]<=ss),on=day.filter(th);
  const mx=(a,l)=>{let b=null,bi=null;for(const i of l)if(a[i]!=null&&(b==null||a[i]>b)){b=a[i];bi=i}return[b,bi]},mn=(a,l)=>{let b=null;for(const i of l)if(a[i]!=null&&(b==null||a[i]<b))b=a[i];return b};
  const [tsx,tsi]=mx(A.ts,ix),[upx,upi]=mx(A.up,day),[blx]=mx(A.blh,day),[cpx]=mx(A.cape,ix),noon=day.length?day[Math.floor(day.length/2)]:ix[0];
  return{thOn:on.length?A.t[on[0]]:null,thOff:on.length?A.t[on[on.length-1]]+3600000:null,ts:tsx,tsT:tsi!=null?A.t[tsi]:null,up:upx,blh:blx,cape:cpx,li:mn(A.li,ix),ccb:upi!=null?A.ccb[upi]:null,cct:upi!=null?A.cct[upi]:null,fl:A.fl[noon]}}

/* ---------- Windprofile ---------- */
function profAt(p,z){/* p: [[z,u,v],...] aufsteigend; linear, ausserhalb konstant */
  if(!p.length)return[0,0];
  if(z<=p[0][0])return[p[0][1],p[0][2]];
  for(let i=1;i<p.length;i++)if(z<=p[i][0]){const a=p[i-1],b=p[i],w=(z-a[0])/((b[0]-a[0])||1);return[a[1]+(b[1]-a[1])*w,a[2]+(b[2]-a[2])*w]}
  const l=p[p.length-1];return[l[1],l[2]];
}
function scal(p,z){if(!p.length)return 0;if(z<=p[0][0])return p[0][1];for(let i=1;i<p.length;i++)if(z<=p[i][0]){const a=p[i-1],b=p[i],w=(z-a[0])/((b[0]-a[0])||1);return a[1]+(b[1]-a[1])*w}return p[p.length-1][1]}
/* Profil eines Punktes zur Stunde i: bodennahe Winde (10/80/120/180 m ü. Grund) + Druckflächen darüber */
function buildProfile(S,i,pl){
  const pts=[],e=S.elev||0;let top=0;
  for(const a of AGL){const sp=S.h['wind_speed_'+a+'m'],dr=S.h['wind_direction_'+a+'m'];if(sp&&dr&&sp[i]!=null&&dr[i]!=null){pts.push([e+a].concat(uv(sp[i],dr[i])));top=a}}
  const minG=e+Math.max(60,top+50);let npl=0;
  for(const p of pl){const g=S.h['geopotential_height_'+p+'hPa'],sp=S.h['wind_speed_'+p+'hPa'],dr=S.h['wind_direction_'+p+'hPa'];
    if(g&&sp&&dr&&g[i]!=null&&sp[i]!=null&&dr[i]!=null&&g[i]>minG){pts.push([g[i]].concat(uv(sp[i],dr[i])));npl++}}
  pts.sort((a,b)=>a[0]-b[0]);pts.npl=npl;return pts;
}
function siteProfile(S,i){return S.prof[i]||(S.prof[i]=buildProfile(S,i,PL_PROF))}
function windS(S,t,z){const f=clamp((t-S.t[0])/3600000,0,S.t.length-1.001),i=f|0,w=f-i;const a=profAt(siteProfile(S,i),z),b=profAt(siteProfile(S,i+1),z);return[a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w]}
function cloudProf(S,i){if(S.cprof[i])return S.cprof[i];const pts=[];for(const p of PL_PROF){const g=S.h['geopotential_height_'+p+'hPa'],c=S.h['cloud_cover_'+p+'hPa'];if(g&&c&&g[i]!=null&&c[i]!=null&&g[i]>(S.elev||0)+30)pts.push([g[i],c[i]])}pts.sort((a,b)=>a[0]-b[0]);return S.cprof[i]=pts}
function cloudS(S,t,z){const f=clamp((t-S.t[0])/3600000,0,S.t.length-1.001),i=f|0,w=f-i;const a=scal(cloudProf(S,i),z),b=scal(cloudProf(S,i+1),z);return a+(b-a)*w}

/* ---------- Räumliches Windfeld ----------
   rows[iy][ix] = geparste Open-Meteo-Punkte. Je Punkt und Stunde eine Tabelle u,v auf festen MSL-Höhen (DZ-Schritte).
   valid[i] = 1, wenn alle Punkte zur Stunde i ein Profil mit mindestens einer Druckfläche haben. */
/* NZ: Tabellenhöhe des Felds. Bis 1.1.2027 71 Stufen (0–7000 m); seit 2.1.2027 78 (0–7700 m), damit «Höhe durchgehen» bis FL250 (7620 m) eigene Werte hat
   (David 2.1.2027). Die Stufen bis 7000 m sind dieselben wie vorher. */
const DZ=100,NZ=78;
/* Stützpunkte eines Profils (Höhe Z, Werte U und – falls vorhanden – V, je n Stück) aufsteigend nach Höhe ordnen, gleiche Höhen in der bisherigen Reihenfolge –
   wie vorher Array.sort((a,b)=>a[0]-b[0]). Fast immer liegen sie schon richtig (Druckflächen von unten nach oben): dann geschieht nichts. */
function sort3(Z,U,V,n){let s=true;for(let j=1;j<n;j++)if(Z[j]<Z[j-1]){s=false;break}if(s)return;
  const p=[];for(let j=0;j<n;j++)p.push([Z[j],U[j],V?V[j]:0]);p.sort((a,b)=>a[0]-b[0]);for(let j=0;j<n;j++){Z[j]=p[j][0];U[j]=p[j][1];if(V)V[j]=p[j][2]}}
function buildField(rows,lats,lons,pl){
  const S0=rows[0][0],nh=S0.t.length,F={t0:S0.t[0],nh,tEnd:S0.t[nh-1],lats,lons,tab:[],e:[],valid:new Uint8Array(nh).fill(1)};
  const NS=AGL.length+pl.length+8,ZS=new Float64Array(NS),US=new Float64Array(NS),VS=new Float64Array(NS);
  rows.forEach((row,iy)=>{F.tab[iy]=[];F.e[iy]=[];row.forEach((S,ix)=>{
    const tb=new Float32Array(nh*NZ*2),el=S.elev||0,H=S.h;F.e[iy][ix]=el;
    /* Rechenzeit (31.12.2026): die Datenreihen je Punkt einmal heraussuchen (vorher je Stunde und Höhe über zusammengesetzte Namen), die Stützpunkte in festen
       Zahlenfeldern halten statt in vielen kleinen Listen, nur sortieren, wenn sie nicht schon aufsteigend liegen, und die NZ festen Höhen in EINEM Durchgang durch
       das Profil legen (vorher suchte profAt/scal für jede Höhe wieder von unten). Dieselben Stützpunkte in derselben Reihenfolge, dieselbe Formel (uv, profAt, scal) –
       das Feld ist bitgleich (test/t_feldgleich.mjs vergleicht mit dem alten Weg über buildProfile/profAt/scal). */
    const AG=[],PG=[];for(const a of AGL){const sp=H['wind_speed_'+a+'m'],dr=H['wind_direction_'+a+'m'];if(sp&&dr)AG.push([a,sp,dr])}
    const GEO=pl.map(q=>H['geopotential_height_'+q+'hPa']);pl.forEach((q,n)=>{const g=GEO[n],sp=H['wind_speed_'+q+'hPa'],dr=H['wind_direction_'+q+'hPa'];if(g&&sp&&dr)PG.push([g,sp,dr])});
    for(let i=0;i<nh;i++){let n=0,top=0,npl=0;
      for(let a=0;a<AG.length;a++){const q=AG[a],sp=q[1][i],dr=q[2][i];if(sp!=null&&dr!=null){const m=sp/3.6;ZS[n]=el+q[0];US[n]=-m*Math.sin(dr*R);VS[n]=-m*Math.cos(dr*R);n++;top=q[0]}}
      const minG=el+Math.max(60,top+50);
      for(let a=0;a<PG.length;a++){const q=PG[a],g=q[0][i],sp=q[1][i],dr=q[2][i];if(g!=null&&sp!=null&&dr!=null&&g>minG){const m=sp/3.6;ZS[n]=g;US[n]=-m*Math.sin(dr*R);VS[n]=-m*Math.cos(dr*R);n++;npl++}}
      if(!npl||n<2)F.valid[i]=0;if(!n)continue;
      sort3(ZS,US,VS,n);
      const o=i*NZ*2,z0=ZS[0];let j=1;
      for(let k=0;k<NZ;k++){const z=k*DZ;let u,v;if(z<=z0){u=US[0];v=VS[0]}else{while(j<n&&!(z<=ZS[j]))j++;
          if(j<n){const w=(z-ZS[j-1])/((ZS[j]-ZS[j-1])||1);u=US[j-1]+(US[j]-US[j-1])*w;v=VS[j-1]+(VS[j]-VS[j-1])*w}else{u=US[n-1];v=VS[n-1]}}
        tb[o+k*2]=u;tb[o+k*2+1]=v}}
    F.tab[iy][ix]=tb;
    /* Wolkenbedeckung je Höhe (aus cloud_cover_<p>hPa, falls abgefragt) */
    {const CC=pl.map(q=>H['cloud_cover_'+q+'hPa']);if(CC.some(c=>c)){F.cl=F.cl||[];F.cl[iy]=F.cl[iy]||[];const cb=new Uint8Array(nh*NZ),L=[];pl.forEach((q,n)=>{if(GEO[n]&&CC[n])L.push([GEO[n],CC[n]])});
      for(let i=0;i<nh;i++){let n=0;for(let a=0;a<L.length;a++){const g=L[a][0][i],c=L[a][1][i];if(g!=null&&c!=null){ZS[n]=g;US[n]=c;n++}}
        if(n){sort3(ZS,US,null,n);const o=i*NZ,z0=ZS[0];let j=1;
          for(let k=0;k<NZ;k++){const z=k*DZ;let v;if(z<=z0)v=US[0];else{while(j<n&&!(z<=ZS[j]))j++;v=j<n?US[j-1]+(US[j]-US[j-1])*((z-ZS[j-1])/((ZS[j]-ZS[j-1])||1)):US[n-1]}cb[o+k]=Math.round(v)}}}
      F.cl[iy][ix]=cb}}
    /* Lufttemperatur je Höhe (Eco Flight): bodennah aus temperature_2m/80m/120m/180m, darüber aus temperature_<p>hPa */
    {const TT=pl.map(q=>H['temperature_'+q+'hPa']);if(TT.some(c=>c)){F.tt=F.tt||[];F.tt[iy]=F.tt[iy]||[];const tb2=new Int16Array(nh*NZ),L=[],LA=[];pl.forEach((q,n)=>{if(GEO[n]&&TT[n])L.push([GEO[n],TT[n]])});
      for(const a of [2,80,120,180]){const v=H['temperature_'+a+'m'];if(v)LA.push([a,v])}
      /* F.ttv[i]=0: zu dieser Stunde fehlt an mindestens einem Punkt das Temperaturprofil (Datenlücke) – die Gas-Rechnung fällt dann ehrlich zurück */
      if(!F.ttv)F.ttv=new Uint8Array(nh).fill(1);
      for(let i=0;i<nh;i++){let n=0;for(let a=0;a<LA.length;a++){const v=LA[a][1][i];if(v!=null){ZS[n]=el+LA[a][0];US[n]=v;n++}}
        const top=n?ZS[n-1]:el;for(let a=0;a<L.length;a++){const g=L[a][0][i],c=L[a][1][i];if(g!=null&&c!=null&&g>top+50){ZS[n]=g;US[n]=c;n++}}
        if(n<2)F.ttv[i]=0;
        if(n){sort3(ZS,US,null,n);const o=i*NZ,z0=ZS[0];let j=1;
          for(let k=0;k<NZ;k++){const z=k*DZ;let v;if(z<=z0)v=US[0];else{while(j<n&&!(z<=ZS[j]))j++;v=j<n?US[j-1]+(US[j]-US[j-1])*((z-ZS[j-1])/((ZS[j]-ZS[j-1])||1)):US[n-1]}tb2[o+k]=Math.round(v*10)}}}
      F.tt[iy][ix]=tb2}}
    /* C-01 (17.12.2026): Höhe der Druckflächen je Punkt und Stunde (m MSL, NaN = fehlt) – für Luftraumgrenzen in FL (B.presZ) */
    {const ps=pl.filter(q=>S.h['geopotential_height_'+q+'hPa']).sort((a,b)=>b-a);if(ps.length>=2){if(!F.gpl)F.gpl=ps;if(F.gpl===ps||F.gpl.join()===ps.join()){F.gp=F.gp||[];F.gp[iy]=F.gp[iy]||[];
      const gb=new Float32Array(nh*ps.length).fill(NaN),GA=ps.map(q=>S.h['geopotential_height_'+q+'hPa']),np=ps.length;for(let i=0;i<nh;i++)for(let j=0;j<np;j++){const v=GA[j][i];if(v!=null&&isFinite(v))gb[i*np+j]=v}F.gp[iy][ix]=gb}}}
  })});
  let a=-1,b=-1;for(let i=0;i<nh;i++)if(F.valid[i]){if(a<0)a=i;b=i}
  F.tv0=a<0?Infinity:F.t0+a*3600000;F.tv1=b<0?-Infinity:F.t0+b*3600000;
  return F;
}
/* Wind (u,v in m/s) am Ort/Höhe/Zeit: bilinear im Raum, linear in Zeit und Höhe.
   Bodennah (<300 m ü. Grund) wird geländefolgend interpoliert, ab 1500 m ü. Grund auf gleicher MSL-Höhe, dazwischen gleitend. */
/* Mischfeld (Strasi): gewichtete Modelle, Bodenkorrektur (Faktor, Richtungsdrehung) klingt bis 600 m über Grund aus */
function blendWind(F,lat,lon,z,t){
  let u=0,v=0,W=0,f=clamp(1-(z-F.elev)/600,0,1);const bk=F.bucket?F.bucket(t):0;
  /* Fahrten: die Bodenkorrektur stammt von Stationen am Startort und gilt nur dort (voll bis 30 km, ausgeklungen bei 60 km) */
  if(f>0&&F.near)f*=clamp(1-(dist(lat,lon,F.near.lat,F.near.lon)-30)/30,0,1);
  /* R-06: die Einzelmodelle OHNE die globale Korrektur B.CORR – windF wendet sie auf das Mischfeld genau einmal an (vorher doppelt: k², 2·dd).
     F.corrTwice (nur Gasballon, Entscheid Eigentümer: Gas bleibt wie auf main) behält das alte Verhalten. */
  for(const p of F.blend){if(t<p.F.tv0-3600000||t>p.F.tv1+3600000)continue;const w=F.corrTwice?windF(p.F,lat,lon,z,t):windF0(p.F,lat,lon,z,t);let a=w[0],b=w[1];
    if(f>0&&p.corr){const cb=p.corr.b[bk],k=1+(cb.k-1)*f,sp=Math.hypot(a,b)*k,th=Math.atan2(a,b)+cb.dd*f*R;a=sp*Math.sin(th);b=sp*Math.cos(th)}
    u+=p.share*a;v+=p.share*b;W+=p.share}
  return W?[u/W,v/W]:[0,0];
}
/* Windscherung: liefert eine Funktion (z0,z1) → grösste Windänderung (Vektor, km/h) über 300 m zwischen z0 und z1 an diesem Ort/Zeitpunkt.
   Damit steigt/sinkt die Rechnung nicht durch Scherschichten (z. B. von 20 auf 150 km/h), die Turbulenz bringen. */
function shearFn(F,lat,lon,t,zLo,zHi){const st=150,z0=Math.floor(zLo/st)*st,n=Math.max(2,Math.ceil((zHi-z0)/st)+3),W=[];let C=null;
  const w=k=>W[k]||(W[k]=(C||(C=windCol(F,lat,lon,t)))(z0+k*st));
  return(a,b)=>{const lo=Math.min(a,b),hi=Math.max(a,b);if(hi-lo<1)return 0;let m=0;const k0=Math.max(0,Math.floor((lo-z0)/st)),k1=Math.min(n,Math.ceil((hi-z0)/st));
    for(let k=k0;k+2<=Math.max(k1,k0+2);k++){const p=w(k),q=w(k+2);m=Math.max(m,Math.hypot(q[0]-p[0],q[1]-p[1])*3.6)}return m}}
/* Wind mit optionaler Korrektur aus nachgerechneten Fahrten (B.CORR={k,dd}: Faktor Stärke, Drehung in Grad, im Uhrzeigersinn) */
const CORR={k:1,dd:0,on:false};
function windF(F,lat,lon,z,t){const w=windF0(F,lat,lon,z,t);if(!CORR.on||!w)return w;const sp=Math.hypot(w[0],w[1])*CORR.k,th=Math.atan2(w[0],w[1])+CORR.dd*R;return[sp*Math.sin(th),sp*Math.cos(th)]}
function windF0(F,lat,lon,z,t){
  if(F.blend)return blendWind(F,lat,lon,z,t);
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih;
  const y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1);
  const e00=F.e[iy][ix],e01=F.e[iy][x1],e10=F.e[y1][ix],e11=F.e[y1][x1];
  const eI=(e00*(1-wx)+e01*wx)*(1-wy)+(e10*(1-wx)+e11*wx)*wy,agl=z-eI,wt=agl<=300?1:agl>=1500?0:(1500-agl)/1200;
  let u=0,v=0;
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){
    const yy=a?y1:iy,xx=b?x1:ix,wab=(a?wy:1-wy)*(b?wx:1-wx);if(wab===0)continue;
    const tb=F.tab[yy][xx],zi=z+(F.e[yy][xx]-eI)*wt,fz=clamp(zi/DZ,0,NZ-1.001),iz=fz|0,wz=fz-iz;
    for(let c=0;c<2;c++){const k0=((ih+c)*NZ+iz)*2,w=wab*(c?wh:1-wh);
      u+=(tb[k0]*(1-wz)+tb[k0+2]*wz)*w;v+=(tb[k0+1]*(1-wz)+tb[k0+3]*wz)*w}
  }
  return[u,v];
}
/* Wolkenbedeckung (%) am Ort/Höhe (m MSL)/Zeit; 0, wenn das Feld keine Wolkendaten hat */
/* Lufttemperatur (°C) am Ort/Höhe/Zeit aus F.tt, null wenn nicht abgefragt */
function tempF(F,lat,lon,z,t){
  if(F.blend)F=F.blend[0].F;if(!F.tt)return null;
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih,zk=clamp(z/DZ,0,NZ-1.001),k=zk|0,wk=zk-k;
  const y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1),h1=Math.min(ih+1,F.nh-1);let c=0,W=0;
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){const wab=(a?wy:1-wy)*(b?wx:1-wx);if(!wab)continue;const row=F.tt[a?y1:iy];const cb=row&&row[b?x1:ix];if(!cb)continue;
    const v=(h,kk)=>cb[h*NZ+kk];const lo=v(ih,k)*(1-wh)+v(h1,k)*wh,hi=v(ih,k+1)*(1-wh)+v(h1,k+1)*wh;c+=wab*(lo*(1-wk)+hi*wk);W+=wab}
  return W?c/W/10:null;
}
/* Temperatursäule (Gasballon, 16.12.2026): an festem Ort und Zeitpunkt einmal die Zelle und Zeitgewichte rechnen;
   liefert z → °C wie tempF (bis auf Rundung), NaN wo keine Werte. null ohne F.tt. Je 100-m-Stufe zwischengespeichert. */
function tempCol(F,lat,lon,t){if(F.blend)F=F.blend[0].F;if(!F.tt)return null;
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih,h0=ih*NZ,h1=Math.min(ih+1,F.nh-1)*NZ;
  const y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1),C=[];let W=0;
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){const wab=(a?wy:1-wy)*(b?wx:1-wx);if(!wab)continue;const row=F.tt[a?y1:iy];const cb=row&&row[b?x1:ix];if(!cb)continue;C.push(wab,cb);W+=wab}
  if(!W)return z=>NaN;const n=C.length,w0=1-wh,iW=1/(W*10);
  const A=[],at=k=>{let c=A[k];if(c!==undefined)return c;c=0;for(let i=0;i<n;i+=2){const cb=C[i+1];c+=C[i]*(cb[h0+k]*w0+cb[h1+k]*wh)}return A[k]=c*iW};
  return z=>{const zk=clamp(z/DZ,0,NZ-1.001),k=zk|0,wk=zk-k;return at(k)*(1-wk)+at(k+1)*wk}}
function cloudF(F,lat,lon,z,t){
  if(F.blend)F=F.blend[0].F;if(!F.cl)return 0;
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih,k=clamp(Math.round(z/DZ),0,NZ-1);
  const y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1);let c=0;
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){const wab=(a?wy:1-wy)*(b?wx:1-wx);if(!wab)continue;const row=F.cl[a?y1:iy];const cb=row&&row[b?x1:ix];if(!cb)continue;
    c+=wab*(cb[ih*NZ+k]*(1-wh)+cb[Math.min(ih+1,F.nh-1)*NZ+k]*wh)}
  return c;
}
/* Rechenzeit (Alpen, 16.12.): Säulen an einem festen Ort und Zeitpunkt. Der waagrechte Teil (Zelle, Gewichte, Zeit) wird einmal gerechnet,
   je Höhe dann genau dieselben Rechenschritte in derselben Reihenfolge wie windF/cloudF – die Werte sind bitgleich. */
function windCol(F,lat,lon,t){if(F.blend||CORR.on)return z=>windF(F,lat,lon,z,t);
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih;
  const y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1);
  const e00=F.e[iy][ix],e01=F.e[iy][x1],e10=F.e[y1][ix],e11=F.e[y1][x1];
  const eI=(e00*(1-wx)+e01*wx)*(1-wy)+(e10*(1-wx)+e11*wx)*wy,C=[];
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){const yy=a?y1:iy,xx=b?x1:ix,wab=(a?wy:1-wy)*(b?wx:1-wx);if(wab===0)continue;C.push({tb:F.tab[yy][xx],de:F.e[yy][xx]-eI,w0:wab*(1-wh),w1:wab*wh})}
  const k0=ih*NZ*2,k1=(ih+1)*NZ*2;
  return z=>{const agl=z-eI,wt=agl<=300?1:agl>=1500?0:(1500-agl)/1200;let u=0,v=0;
    for(const q of C){const tb=q.tb,zi=z+q.de*wt,fz=clamp(zi/DZ,0,NZ-1.001),iz=fz|0,wz=fz-iz;
      let k=k0+iz*2,w=q.w0;u+=(tb[k]*(1-wz)+tb[k+2]*wz)*w;v+=(tb[k+1]*(1-wz)+tb[k+3]*wz)*w;
      k=k1+iz*2;w=q.w1;u+=(tb[k]*(1-wz)+tb[k+2]*wz)*w;v+=(tb[k+1]*(1-wz)+tb[k+3]*wz)*w}
    return[u,v]}}
function cloudCol(F,lat,lon,t){if(F.blend)F=F.blend[0].F;if(!F.cl){const f=()=>0;f.none=1;return f}
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih,h0=ih*NZ,h1=Math.min(ih+1,F.nh-1)*NZ;
  const y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1),C=[];
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){const wab=(a?wy:1-wy)*(b?wx:1-wx);if(!wab)continue;const row=F.cl[a?y1:iy];const cb=row&&row[b?x1:ix];if(!cb)continue;C.push(wab,cb)}
  const M=new Float64Array(NZ).fill(NaN);
  return z=>{const k=clamp(Math.round(z/DZ),0,NZ-1);let c=M[k];if(c===c)return c;c=0;for(let i=0;i<C.length;i+=2){const cb=C[i+1];c+=C[i]*(cb[h0+k]*(1-wh)+cb[h1+k]*wh)}M[k]=c;return c}}
/* wie cloudBlock, mit einer Säule von cloudCol am Ausgangspunkt */
function cloudBlockC(col,zFrom,zTo,o){if(!o)return false;if(col(zTo)>=o.cov)return true;if(!(zFrom!=null&&Math.abs(zTo-zFrom)>40))return false;if(col.none)return 0>o.thru;
  const a=Math.min(zFrom,zTo),b=Math.max(zFrom,zTo);let m=0;for(let z=a;z<=b;z+=50)if(col(z)>=o.cov)m+=50;return m>o.thru}
/* Wolkendicke (m), die beim Steigen/Sinken von z0 auf z1 durchfahren wird (Bedeckung ≥ cov %) */
function cloudThru(F,lat,lon,z0,z1,t,cov){if(!F.cl&&!(F.blend&&F.blend[0].F.cl))return 0;const a=Math.min(z0,z1),b=Math.max(z0,z1);let m=0;for(let z=a;z<=b;z+=50)if(cloudF(F,lat,lon,z,t)>=cov)m+=50;return m}
/* Prüfregel für alle Rechnungen: Fahrhöhe wolkenfrei, Durchsteigen höchstens thru m Wolke */
function cloudBlock(F,lat,lon,zFrom,zTo,t,o){if(!o)return false;if(cloudF(F,lat,lon,zTo,t)>=o.cov)return true;return zFrom!=null&&Math.abs(zTo-zFrom)>40&&cloudThru(F,lat,lon,zFrom,zTo,t,o.cov)>o.thru}
const fieldCovers=(F,t0,t1)=>t0>=F.tv0-1&&t1<=F.tv1+3600000;
function fieldOutside(F,lat,lon){return lat<F.lats[0]||lat>F.lats[F.lats.length-1]||lon<F.lons[0]||lon>F.lons[F.lons.length-1]}

/* ---------- Trajektorie auf konstanter Höhe (Mittelpunktverfahren, 2-min-Schritte) ---------- */
function traj(wind,lat0,lon0,z,t0,durMin,stepMin){
  const st=stepMin||2,dt=st*60;let lat=lat0,lon=lon0;const path=[{lat,lon,min:0}];
  for(let m=st;m<=durMin+1e-6;m+=st){
    const t=t0+(m-st)*60000,w1=wind(lat,lon,z,t),mid=advance(lat,lon,w1[0],w1[1],dt/2),w2=wind(mid[0],mid[1],z,t+dt*500),n=advance(lat,lon,w2[0],w2[1],dt);
    lat=n[0];lon=n[1];path.push({lat,lon,min:m});
  }
  return path;
}
/* Standardfahrt: tief fahren (geländefolgend) -> steigen -> oben bleiben -> sinken bis Boden. 30-s-Schritte.
   P: lowMin, lowAgl (m ü. Grund), top (m MSL), holdMin, climb, sink (m/s). ground(lat,lon) -> m MSL oder null. */
function flight(wind,ground,lat0,lon0,elev0,t0,P){
  /* E4: fehlt Gelände, rechnet die Fahrt mit der Starthöhe weiter, ist aber als «Geländedaten fehlen» markiert (path.nodem) */
  let nod=0;const dt=30,gnd=(a,b)=>{const g=ground?ground(a,b):null;if(g==null&&ground)nod++;return g==null?elev0:g};
  let lat=lat0,lon=lon0,alt=elev0+5,s=0,ph=0,hold=0;const path=[{lat,lon,alt,min:0,ph:0,g:elev0}];
  for(let k=0;k<720;k++){
    const g=gnd(lat,lon);let tgt,rate;
    if(ph===0){tgt=g+P.lowAgl;rate=alt<tgt?Math.min(P.climb,2.5):Math.min(P.sink,2.5);if(s>=P.lowMin*60)ph=1}
    if(ph===1){tgt=Math.max(P.top,g+P.lowAgl);rate=P.climb;if(alt>=tgt-1){ph=2;hold=0}}
    if(ph===2){tgt=alt;rate=0;hold+=dt;if(hold>P.holdMin*60)ph=3}
    if(ph===3){tgt=g;rate=P.sink}
    const na=alt<tgt?Math.min(tgt,alt+rate*dt):Math.max(tgt,alt-rate*dt),zm=(alt+na)/2,t=t0+s*1000;
    const w1=wind(lat,lon,zm,t),mid=advance(lat,lon,w1[0],w1[1],dt/2),w2=wind(mid[0],mid[1],zm,t+dt*500),n=advance(lat,lon,w2[0],w2[1],dt);
    lat=n[0];lon=n[1];alt=na;s+=dt;const g2=gnd(lat,lon);if(alt<g2)alt=g2;
    path.push({lat,lon,alt,min:s/60,ph,g:g2});
    /* gelandet, sobald der Boden erreicht ist – auch wenn das Gelände am Ende des 30-s-Schritts tiefer liegt. Vorher lief die Fahrt sonst am fallenden Hang weiter, teils über eine halbe Stunde (26.12.2026) */
    if(ph===3&&(alt<=g2+1||na<=g+1)){path[path.length-1].alt=g2;break}
  }
  if(nod)path.nodem=nod;
  return path;
}
/* Modellvergleich: Endpunkte je Höhe, grösster Abstand, Urteil 0 einig / 1 mässig / 2 uneinig */
/* nLv: nur die ersten nLv Höhen zählen fürs Gesamturteil (die hohen Stufen sind Zusatzinfo) */
function compare(models,lat0,lon0,alts,t0,durMin,nLv){
  const rows=alts.map(z=>{
    const ends=models.map(m=>{const p=traj((a,b,c,d)=>windF(m.F,a,b,c,d),lat0,lon0,z,t0,durMin),e=p[p.length-1];return{id:m.id,ref:!!m.ref,path:p,e,d:dist(lat0,lon0,e.lat,e.lon),br:bearing(lat0,lon0,e.lat,e.lon)}});
    /* Wolken: höchste Bedeckung entlang der Wege auf dieser Höhe */
    /* Vergleichsmodelle (ref, z. B. meteoblue) stehen in ends, zählen aber weder für Wolken noch für Streuung, Richtungsspanne und Urteil */
    let cl=0;for(let q=0;q<ends.length;q++){if(ends[q].ref)continue;const F=models[q].F;for(const pp of ends[q].path)cl=Math.max(cl,cloudF(F,pp.lat,pp.lon,z,t0+(pp.min||0)*60000))}
    const cal=ends.filter(x=>!x.ref);let sep=0,dsp=0;for(let a=0;a<cal.length;a++)for(let c=a+1;c<cal.length;c++){sep=Math.max(sep,dist(cal[a].e.lat,cal[a].e.lon,cal[c].e.lat,cal[c].e.lon));if(cal[a].d>1.5&&cal[c].d>1.5)dsp=Math.max(dsp,angDiff(cal[a].br,cal[c].br))}
    const mean=cal.reduce((s,x)=>s+x.d,0)/(cal.length||1);
    const lv=cal.length<2?1:sep<=Math.max(3,0.35*mean)?0:sep<=Math.max(6,0.7*mean)?1:2;
    return{z,ends,sep,mean,dsp,lv,cl};
  });
  return{rows,lv:rows.slice(0,nLv||rows.length).reduce((m,r)=>Math.max(m,r.lv),0)};
}
function shear(S,i){const p=siteProfile(S,i),hd=[0,300,600,1000,1500].map(a=>{const w=profAt(p,(S.elev||0)+10+a);return{h:heading(w[0],w[1]),s:Math.hypot(w[0],w[1])*3.6}});let mx=0;for(const a of hd)for(const b of hd)if(a.s>3&&b.s>3)mx=Math.max(mx,angDiff(a.h,b.h));return mx}

/* ---------- Go / Achtung / No-Go ---------- */
/* Temperatur-DIFFERENZ in Texten (Taupunktabstand, Spread, Inversion): Wortverbinder vor «°C» – U.text rechnet das in °F nur ×9/5 um, ohne +32 (units.js) */
const DC=' \u2060°C';
const TH0={wGo:14,wNo:22,gGo:22,gNo:32,pGo:0.05,pNo:0.3,visGo:5,visNo:1.5,capeGo:300,capeNo:800,spread:1,fv:4,mClr:300,mRateGo:1.5,mRateNo:5,mHiGo:30,mHiNo:45,mOut:25};
/* ---------- Bergstartplätze: fahrbare Richtung (Fahrtrichtung = wohin der Ballon fährt, im Uhrzeigersinn von–bis) ---------- */
const MTN0={
  /* Räbloch (früher als «Schangnau» geführt – derselbe Platz, David 16.12.2026) */
  raebloch:{sec:[310,10],ok:'NNW entlang der Emme (Eggiwil – Signau)',risk:'nach O/SO Hohgant und Schrattenflue, nach S/SW Honegg und Thunersee'},
  entlebuch:{sec:[0,70],ok:'N bis NO talauswärts Richtung Wolhusen/Luzern',risk:'nach S/SO Brienzer Rothorn und Schrattenflue',chk:1},
  soerenberg:{sec:[270,10],ok:'W bis N Richtung Flühli, Schangnau und Entlebuch',risk:'nach S Brienzer Rothorn, nach O/SO Giswilerstock und Glaubenbielen'},
  thun:{sec:[300,30],ok:'NW bis N durchs Aaretal Richtung Bern',risk:'nach S/SO Niesen, Stockhorn und Berner Oberland',chk:1},
  interlaken:{sec:[235,290],ok:'W/SW über den Thunersee',risk:'nach S Jungfraugebiet, nach N Harder/Augstmatthorn',chk:1},
  adelboden:{sec:[330,30],ok:'N durchs Engstligental Richtung Frutigen',risk:'nach S Wildstrubel und Gletscher, seitlich steile Flanken',chk:1},
  gstaad:{sec:[250,320],ok:'W bis NW durchs Saanenland Richtung Château-d’Oex',risk:'nach S/SO Glacier 3000 und Wildhorn',chk:1}};
const HZ_D=[1.5,3,5,7,10,14];
/* Gelände je 15°-Richtung (0 = N) in 1,5/3/5/7/10/14 km, Copernicus-DEM 90 m über die Open-Meteo-Elevation-API, Stand 03.12.2026 */
const HZ0={"raebloch": "1085 992 1151 1122 734 877;1159 1129 1102 1120 886 952;1296 1217 1045 851 1037 1051;1187 1321 995 827 1028 1047;1239 975 899 1286 1336 1046;1049 1010 1235 1534 1515 1022;958 1245 1303 1489 1557 1378;895 1178 1079 1391 1251 1574;894 949 1006 1178 1324 1213;919 961 1353 1767 1248 566;911 1169 1477 1797 1559 566;903 1215 1947 1512 1513 768;933 1119 1357 1459 1348 960;903 1296 1127 1364 1771 1612;870 1335 1159 1368 1421 1756;848 1152 1399 965 1180 1144;898 1176 1199 1266 972 1025;950 1119 992 961 903 846;978 951 1130 1048 1001 1054;993 909 1105 1060 916 1079;998 992 943 804 1006 842;1064 941 801 900 944 809;978 866 905 968 948 703;1028 934 975 1006 834 850", "entlebuch": "648 732 744 739 636 549;710 684 690 637 678 619;718 777 885 751 723 770;745 966 1001 761 810 730;802 913 856 583 510 540;864 917 858 885 804 746;873 987 934 998 1244 1327;902 1039 1170 1145 1691 1447;962 1014 1110 1263 1459 1162;875 947 1064 1138 1537 1278;808 806 1025 1649 1648 1211;769 923 1061 1232 1710 1581;837 972 1273 1267 1628 1328;759 908 1151 1520 1032 1037;712 770 784 757 1476 1480;684 722 720 804 795 827;790 999 1032 1037 1056 1154;875 824 980 999 1036 1006;819 866 1013 1071 1203 1241;840 929 1037 1214 1014 976;833 897 975 1008 984 848;905 687 907 1001 896 776;834 739 818 846 815 651;787 786 697 806 764 558", "thun": "573 638 761 793 700 658;581 621 794 998 833 902;658 602 888 861 1058 1131;713 769 697 847 991 1022;859 841 850 712 940 1030;917 1004 1021 988 959 1085;885 866 1100 1147 1221 1403;784 936 1029 1202 1404 1855;656 795 903 1028 1138 1241;594 585 558 558 558 558;562 558 558 558 616 975;560 558 558 687 644 1343;562 561 642 609 878 2337;564 563 597 660 951 1114;566 566 678 651 1561 925;568 572 646 673 1903 1197;568 575 638 690 1408 1635;565 567 630 692 924 1483;562 577 622 668 784 1171;561 560 609 611 769 1064;559 556 549 587 571 929;557 550 545 578 641 530;561 554 605 543 530 744;568 626 760 595 654 627", "interlaken": "1231 1089 1117 1336 1793 1007;1015 1590 1260 1610 1691 1021;788 1116 1543 1568 1461 1076;611 721 1159 1460 1378 1905;564 566 566 566 566 566;565 566 566 694 1293 1532;568 591 786 1635 2073 2049;569 776 1457 2137 2238 2107;571 735 1726 1780 1087 941;574 1052 1981 1039 1911 1624;575 991 1336 655 1414 1950;579 675 644 1598 1218 854;576 604 1294 2051 1769 2395;618 785 1196 1778 2210 2385;638 1092 1427 1548 1643 1748;562 573 795 1297 1184 1461;558 559 562 595 1208 893;571 568 558 558 573 732;581 637 607 807 558 630;628 922 1081 1618 818 558;949 1034 1503 1561 1430 1185;1193 964 1506 1631 1419 871;1337 861 1365 1840 1421 1250;1291 847 1419 1561 1294 1268", "adelboden": "1720 1662 1951 2134 1516 1046;1606 1559 1454 1688 1933 2125;1427 1241 1081 1009 865 832;1295 1223 1380 1625 912 1736;1180 1443 1811 2061 1129 1709;1226 1607 2058 2360 1320 2182;1288 1723 2256 1702 1277 1962;1346 1641 2326 1553 2614 2859;1505 1497 2648 2116 2394 2298;1461 1872 2670 2034 2286 2381;1394 1901 2364 2321 2263 1892;1292 1515 2094 2407 2396 1748;1288 1450 1903 2109 2570 2724;1421 1790 2350 2209 2838 2581;1435 1649 1840 2097 1519 2802;1412 1563 1704 1911 1087 1864;1455 1727 1900 1787 1065 1866;1613 1513 2089 2033 1044 2237;1791 1655 2381 1911 1134 1428;1950 1916 2187 2036 1576 1022;1912 2223 1944 1832 2316 1410;1815 2030 1836 1759 1347 1838;1735 1754 2102 1858 1337 1470;1703 1678 2314 2334 2180 1309", "gstaad": "1131 1216 1607 1778 1318 1328;1174 1238 1354 1765 1752 1458;1262 1441 1350 1294 1624 1084;1416 1745 1654 1372 1040 1583;1533 1826 1786 1772 1246 2056;1457 1595 1684 1593 1001 1972;1271 1275 1501 1714 1647 2031;1164 1366 1820 1642 1552 1176;1168 1645 1784 2013 1717 1327;1118 1344 2020 1841 1924 2080;1119 1369 1256 1305 1788 2790;1136 1588 1602 1456 1725 2445;1058 1318 1533 1455 1487 2092;1088 1066 1194 1212 1754 1706;1277 1370 1508 1912 1595 1865;1395 1656 1666 1763 1449 2142;1407 1425 1527 1840 1792 1693;1363 1311 1666 1879 1580 1389;1242 1606 1333 1154 1057 1518;1133 1077 1004 1152 1330 1427;1031 1006 1277 1277 1616 1645;1021 1133 1526 1617 1388 1251;1062 1437 1355 1471 1859 1012;1093 1397 1852 1790 1624 938"};
for(const k in HZ0)if(MTN0[k])MTN0[k].hz=HZ0[k].split(';').map(r=>r.split(' ').map(Number));
   /* km – Abstände der Geländeprobe je 15°-Richtung */
const inSec=(h,a,b)=>a<=b?h>=a&&h<=b:h>=a||h<=b;
const secOut=(h,a,b)=>inSec(h,a,b)?0:Math.min(angDiff(h,a),angDiff(h,b));
function driftAt(S,idx){
  const h=S.h;let u=0,v=0,n=0;
  for(const i of idx.slice(0,2))for(const[ks,kd,w]of[['wind_speed_120m','wind_direction_120m',0.5],['wind_speed_850hPa','wind_direction_850hPa',0.5]]){
    const sp=h[ks]&&h[ks][i],d=h[kd]&&h[kd][i];if(sp==null||d==null)continue;const q=uv(sp,d);u+=q[0]*w;v+=q[1]*w;n+=w}
  if(!n)return null;u/=n;v/=n;
  const hi=idx.map(i=>h.wind_speed_700hPa&&h.wind_speed_700hPa[i]).filter(x=>x!=null),hd=idx.map(i=>h.wind_direction_700hPa&&h.wind_direction_700hPa[i]).filter(x=>x!=null);
  return{hd:heading(u,v),sp:Math.hypot(u,v)*3.6,hi:hi.length?Math.max.apply(null,hi):null,hiDir:hd.length?hd[0]:null};
}
/* Prüft Fahrtrichtung gegen den sicheren Sektor, Hindernisse in Fahrtrichtung (Steigrate bis zur Überhöhung) und Höhenwind/Föhn */
function mtnCheck(S,idx,th){
  const c=S.mtn;if(!c||!c.sec)return null;
  const D=driftAt(S,idx);if(!D)return null;
  let lv=0;const why=[],up=(l,t)=>{lv=Math.max(lv,l);why.push(t)};
  const dir=rose(D.hd),okTxt=c.ok?' (fahrbar: '+c.ok+')':'';
  if(D.sp<4)up(1,'kaum Fahrwind ('+Math.round(D.sp)+' km/h) – Richtung unbestimmt, Ballon bleibt im Tal');
  else{const o=secOut(D.hd,c.sec[0],c.sec[1]);
    if(o>(th.mOut||25))up(2,'Fahrtrichtung '+dir+' ins Gebirge'+okTxt);
    else if(o>0)up(1,'Fahrtrichtung '+dir+' knapp ausserhalb des sicheren Sektors'+okTxt)}
  let obs=null;
  if(S.hz&&D.sp>=2){const k0=Math.round(D.hd/15)%24;
    for(const k of[(k0+23)%24,k0,(k0+1)%24]){const row=S.hz[k];if(!row)continue;
      row.forEach((e,j)=>{if(e==null)return;const need=e+(th.mClr||300)-(S.elev||0);if(need<=0)return;
        const sec=HZ_D[j]/Math.max(D.sp,3)*3600,rate=need/sec;
        if(!obs||rate>obs.rate)obs={rate,e,d:HZ_D[j],need,hd:k*15}})}
    if(obs){const t='Gelände '+Math.round(obs.e)+' m in '+String(obs.d).replace('.',',')+' km Richtung '+rose(obs.hd)+' – nötig '+obs.rate.toFixed(1).replace('.',',')+' m/s Steigen auf '+Math.round(obs.e+(th.mClr||300))+' m';
      if(obs.rate>(th.mRateNo||3))up(2,t);else if(obs.rate>(th.mRateGo||1.5))up(1,t)}}
  if(D.hi!=null){const foehn=D.hiDir!=null&&D.hiDir>=140&&D.hiDir<=230;
    if(D.hi>(th.mHiNo||45))up(2,(foehn?'Föhnlage: ':'')+'Höhenwind 3000 m '+Math.round(D.hi)+' km/h – Lee, Rotoren');
    else if(D.hi>(th.mHiGo||30))up(1,(foehn?'Föhn möglich: ':'')+'Höhenwind 3000 m '+Math.round(D.hi)+' km/h');}
  return{lv,why,hd:D.hd,sp:D.sp,hi:D.hi,obs};
}
/* Fehlende Ampelwerte (R-03): nie als 0 werten. Liste der fehlenden Werte in m.nd; Stufe mindestens 1 («Daten fehlen», nie Grün).
   Grenzwerte und Regeln bleiben gleich. th.nd===false schaltet das ab (nur Gasballon: dort bleibt alles wie bisher). */
const ND=[['wind','Bodenwind'],['gust','Böen'],['precip','Niederschlag'],['vis','Sicht'],['cape','CAPE'],['spread','Taupunktabstand']];
const noVal=v=>v==null||(typeof v==='number'&&!isFinite(v));
/* Nebelregel (David 29.12.2026: Nebel-Gelb kam zu oft). Vorher: Taupunktabstand unter dem Grenzwert ODER tiefe Wolken ab 80 %.
   Jetzt nur noch zwei klare Fälle:
   – Bodennebel: Taupunktabstand unter dem Grenzwert (Vorgabe 1,0 °C) UND schwacher Wind (höchstens FOG_W km/h; mehr Wind durchmischt die Luft);
   – Hochnebel: tiefe Wolken ab 80 % UND Taupunktabstand unter Grenzwert + FOG_HN °C (Basis rund 125 m je Grad, also unter rund 375 m über Grund).
   Eine Wolkendecke weiter oben ist kein Nebel. Fehlt der Taupunktabstand, gilt die tiefe Decke weiter als Hochnebel (unbekannt ist nie «frei»).
   strasiwx-calc.js führt dieselbe Regel (fogLv) – t_nebelregel.mjs prüft, dass beide gleich urteilen. */
const FOG_W=12,FOG_HN=2;
/* gespeicherte Grenzwerte: die alte Vorgabe 1,5 °C wird einmal auf die neue 1,0 °C gesetzt (Merker fv); ein selbst gewählter anderer Wert bleibt */
/* fv 3/4 (David 31.12.2026: «die Steigrate kann auch 5 m/s sein»): «Berg: nötiges Steigen» rot ab 5 m/s statt 3 – wer noch die alte Vorgabe hat, bekommt die neue.
   Gelb bleibt bei 1,5 m/s: fv 3 hatte während rund zwei Stunden auch Gelb auf 3 m/s gesetzt (mein Fehler, die Gelände-Warnung am Bergstart fiel damit weg) – fv 4 nimmt das zurück. */
function thFix(st){const o=Object.assign({},TH0,st||{}),fv=st&&+st.fv||0;if(st&&fv<2&&st.spread===1.5)o.spread=1;if(st&&fv<3&&st.mRateNo===3)o.mRateNo=5;if(st&&fv===3&&st.mRateGo===3&&st.mRateNo===5)o.mRateGo=1.5;o.fv=4;return o}
/* Gelernt (m.fogK, 0 bis 1, aus /api/camfog über strasiwx.js): zeigten die Webcams der Gegend bei den letzten Nebelwarnungen meist keinen Nebel,
   rechnet die Regel mit grösserem Taupunktabstand (+FOG_LS °C je Anteil) und weniger tiefer Decke – begrenzt (Anteil höchstens CAM_KMAX): ein klarer Nebelfall bleibt gelb. raw = ohne Gelerntes. */
const FOG_LS=1.5,FOG_LC=0.3,CAM_KMAX=0.5,CAM_MIN=5,CAM_FA=0.6,CAM_N0=12;
function fogK(c){const n=c&&Array.isArray(c.f)?c.f[0]+c.f[1]:0,fa=n>0?c.f[1]/n:0;return n>=CAM_MIN&&fa>=CAM_FA?{k:Math.min(CAM_KMAX,fa*n/(n+CAM_N0)),p:Math.round(fa*100),n:Math.round(n)}:null}
function fogRule(m0,th,raw){const k=raw?0:(m0.fogK||0),m=k?Object.assign({},m0,{spread:m0.spread!=null?m0.spread+FOG_LS*k:m0.spread,cl:m0.cl!=null?m0.cl*(1-FOG_LC*k):m0.cl}):m0;const sp=m.spread,lim=th.spread,cg=th.clGo!=null?th.clGo:80,low=m.cl!=null&&m.cl>=cg;
  if(low&&(sp==null||sp<lim+FOG_HN))return{k:'hn',txt:'Hochnebel möglich (tiefe Wolken '+Math.round(m.cl)+' %'+(sp!=null?', Basis rund '+Math.max(0,Math.round(sp*125/50)*50)+' m über Grund':'')+')'};
  if(sp!=null&&sp<lim&&!(m.wind>FOG_W))return{k:'bn',txt:'Nebelgefahr (Taupunktabstand '+sp.toFixed(1)+DC+', schwacher Wind)'};
  return null}
function judge(m,th){
  let lv=0;const why=[],up=(l,t)=>{lv=Math.max(lv,l);why.push(t)};
  if(m.wind>th.wNo)up(2,'Bodenwind '+Math.round(m.wind)+' km/h');else if(m.wind>th.wGo)up(1,'Bodenwind '+Math.round(m.wind)+' km/h');
  if(m.gust>th.gNo)up(2,'Böen '+Math.round(m.gust)+' km/h');else if(m.gust>th.gGo)up(1,'Böen '+Math.round(m.gust)+' km/h');
  if(m.precip>th.pNo)up(2,'Niederschlag '+m.precip.toFixed(1)+' mm');else if(m.precip>th.pGo)up(1,'Niederschlag '+m.precip.toFixed(1)+' mm');
  if(m.vis!=null&&!(m.noFog&&!(m.precip>th.pGo))){if(m.vis<th.visNo*1000)up(2,'Sicht '+(m.vis/1000).toFixed(1)+' km');else if(m.vis<th.visGo*1000)up(1,'Sicht '+(m.vis/1000).toFixed(1)+' km')}
  if(m.cape>th.capeNo)up(2,'Gewitterneigung (CAPE '+Math.round(m.cape)+')');else if(m.cape>th.capeGo)up(1,'CAPE '+Math.round(m.cape));
  {const f=m.noFog?null:fogRule(m,th);if(f)up(1,f.txt)}
  if(th.nd===false)return{lv,why};
  const nd=ND.filter(([k,l])=>noVal(m[k])||(m.nd&&m.nd.includes(l))).map(x=>x[1]);
  if(nd.length)up(1,'Daten fehlen: '+nd.join(', '));
  return{lv,why,nd};
}
function evalWin(S,d,win,th,now){
  if(!S.daily||!S.daily.time[d])return null;
  const date=S.daily.time[d],sr=S.daily.sunrise&&S.daily.sunrise[d],ss=S.daily.sunset&&S.daily.sunset[d];
  /* Audit C 17.12.2026: ohne Sonnenauf-/untergang (Polartag/-nacht, Lücke im Modell) kein Fenster statt Absturz */
  if(typeof sr!=='string'||typeof ss!=='string'||sr.length<16||ss.length<16)return null;
  const srH=+sr.slice(11,13)+(+sr.slice(14,16)>30?1:0),ssH=+ss.slice(11,13);
  const hrs=win==='am'?[srH,srH+1,srH+2]:[ssH-3,ssH-2,ssH-1];
  const idx=hrs.map(h=>S.hIdx[date+'T'+String(h).padStart(2,'0')+':00']).filter(i=>i!=null);
  if(!idx.length)return null;
  const g=k=>idx.map(i=>S.h[k]?S.h[k][i]:null).filter(x=>!noVal(x)),mx=k=>{const a=g(k);return a.length?Math.max.apply(null,a):null},mn=k=>{const a=g(k);return a.length?Math.min.apply(null,a):null};
  const pr=g('precipitation');
  const m={idx,hrs,date,sr,ss,start:S.t[idx[0]],end:S.t[idx[idx.length-1]]+3600000,wind:mx('wind_speed_10m'),gust:mx('wind_gusts_10m'),precip:pr.length?pr.reduce((a,b)=>a+b,0):null,
    cl:mx('cloud_cover_low'),cc:mx('cloud_cover'),vis:mn('visibility'),cape:mx('cape'),dir:S.h.wind_direction_10m?S.h.wind_direction_10m[idx[0]]:null};
  const sp=idx.filter(i=>S.h.temperature_2m&&S.h.dew_point_2m&&!noVal(S.h.temperature_2m[i])&&!noVal(S.h.dew_point_2m[i])).map(i=>S.h.temperature_2m[i]-S.h.dew_point_2m[i]);m.spread=sp.length?Math.min.apply(null,sp):null;
  /* fehlt ein Wert in einer Stunde des Fensters, gilt er als fehlend (das Maximum der übrigen Stunden könnte zu tief sein) */
  m.nd=[['wind_speed_10m','Bodenwind'],['wind_gusts_10m','Böen'],['precipitation','Niederschlag'],['visibility','Sicht'],['cape','CAPE']].filter(([k])=>g(k).length<idx.length).map(x=>x[1]);
  if(sp.length<idx.length)m.nd.push('Taupunktabstand');
  m.past=m.end<(now||Date.now());
  /* was das Modell allein zu Nebel sagt (für den Abgleich mit den Webcams); danach dürfen klare Webcams am Fahrtag die Nebelwarnung aufheben (webcam.js: m.noFog) */
  {const cf=root.B&&root.B.camFog,L=cf&&!m.past?fogK(cf(S)):null;if(L){m.fogK=L.k;m.camL=L}}
  m.fogM=!!fogRule(m,th,true)||(m.vis!=null&&m.vis<th.visGo*1000&&!(m.precip>th.pGo));
  {const hk=root.B&&root.B.evalHook;if(hk&&hk.pre&&!m.past)try{hk.pre(S,m)}catch(e){}}
  const j=judge(m,th);m.lv=j.lv;m.why=j.why;m.nd=j.nd||[];
  const M=mtnCheck(S,idx,th);if(M){m.drift=M;m.lv=Math.max(m.lv,M.lv);m.why=m.why.concat(M.why)}
  /* Morgenfenster: nehmen Wind oder Böen in der Stunde NACH dem Fenster über den Grenzwert zu, landet ein später Start darin – gelb, an jedem Planungstag (29.12.2026) */
  if(win==='am'&&!m.past){const i=idx[idx.length-1]+1,g=S.h.wind_gusts_10m?S.h.wind_gusts_10m[i]:null,w=S.h.wind_speed_10m?S.h.wind_speed_10m[i]:null,gx=!noVal(g)&&g>th.gGo&&(m.gust==null||g>m.gust),wx=!noVal(w)&&w>th.wGo&&(m.wind==null||w>m.wind);
    if(gx||wx){m.after={gust:g,wind:w,t:S.t[i]};m.lv=Math.max(m.lv,1);m.why=m.why.concat([(gx?'Böen nehmen zu: '+Math.round(g):'Bodenwind nimmt zu: '+Math.round(w))+' km/h ab '+zhm(S.t[i],S.tz,true)+' – früh starten'])}}
  /* Webcams am Fahrtag (webcam.js): Nebel auf den Bildern verschärft das Fenster (klare Bilder heben die Nebelwarnung vorher auf, siehe m.noFog) */
  {const hk=root.B&&root.B.evalHook;if(hk&&hk.win&&!m.past)try{hk.win(S,m)}catch(e){}}
  /* Strasi-Ampel (strasiwx.js): zweite Bewertung mit den aus Messstationen gelernten Korrekturen – die Modell-Ampel (m.lv) bleibt unverändert.
     Was Gebirge oder Webcams über die Wetterwerte hinaus verschärfen, gilt auch für Strasi (nie milder als diese). */
  {const sw=root.B&&root.B.strasiWx;if(sw&&!m.past)try{const s=sw(S,m,th,judge);if(s){if(m.lv>j.lv&&s.lv<m.lv){s.lv=m.lv;s.cap=true;const X=root.BWSWX;if(X&&X.text)X.text(s)}s.base=m.lv;{const X=root.BWSWX;if(X&&X.text)X.text(s)}m.strasi=s}}catch(e){}}
  return m;
}
/* Wind und Böen NACH dem Start bis zur Landung (David 29.12.2026: Böen in der Planung, nicht erst am Fahrtag). Die Ampel sah bisher nur die Startstunde;
   nehmen die Böen während der Fahrt zu, zählte das nicht. Quelle ist die Bodenprognose des Startplatzes – für die Landung in der Gegend ein guter Anhalt,
   bei langen Fahrten nur ein Hinweis (cap = höchste Stufe). → null (nichts über dem Grenzwert oder keine Zunahme) oder { lv, gust, wind, t, txt } */
function gustSpan(S,t0,t1,th,cap){if(!S||!S.t||!S.t.length||!(t1>t0)||!S.h)return null;const n=S.t.length,h=S.h,G=h.wind_gusts_10m||[],Wd=h.wind_speed_10m||[];
  const i0=Math.round((t0-S.t[0])/3600000),i1=Math.min(n-1,Math.ceil((t1-S.t[0])/3600000));if(i0<0||i0>=n)return null;
  let g=null,w=null,ig=-1,iw=-1;for(let i=i0+1;i<=i1;i++){if(!noVal(G[i])&&(g==null||G[i]>g)){g=G[i];ig=i}if(!noVal(Wd[i])&&(w==null||Wd[i]>w)){w=Wd[i];iw=i}}
  const g0=noVal(G[i0])?null:G[i0],w0=noVal(Wd[i0])?null:Wd[i0],gl=g==null||!(g0==null||g>g0)?0:g>th.gNo?2:g>th.gGo?1:0,wl=w==null||!(w0==null||w>w0)?0:w>th.wNo?2:w>th.wGo?1:0;
  let lv=Math.max(gl,wl);if(!lv)return null;if(cap!=null)lv=Math.min(lv,cap);const byG=gl>=wl,t=S.t[byG?ig:iw];
  return{lv,gust:g,wind:w,t,txt:'Bis zur Landung '+(byG?'Böen '+Math.round(g):'Bodenwind '+Math.round(w))+' km/h um '+zhm(t,S.tz,true)+' (Prognose am Startplatz)'}}
/* Steuerbereich (David 30.12.2026, aus seiner zweiten App): die Spanne der Fahrtrichtungen von 250 ft über dem Startplatz bis 3000 ft über Grund – oder bis top.
   windZ(z) → [u,v] in m/s auf Höhe z (m ü. M.); Höhen mit weniger als 2 kt Wind zählen nicht. → null oder { span (Grad), from, to (Kurs, im Uhrzeigersinn), n, list:[{ft,hd,kmh}] } */
const STEER_FT=[250,500,750,1000,1500,2000,2500,3000];
function steerRange(windZ,elev,top){const L=[],e0=elev||0,Z=STEER_FT.map(ft=>({ft,z:e0+ft*0.3048}));
  /* mit Obergrenze top (m ü. M., David 30.12.2026: Region bis FL100, übrige Reiter bis zur eingestellten max. Fahrthöhe): über 3000 ft Grund weiter in 1000-ft-Schritten, die Obergrenze selbst zählt mit */
  if(top!=null&&isFinite(top)){let ft=4000;for(;e0+ft*0.3048<top-150;ft+=1000)Z.push({ft,z:e0+ft*0.3048});if(top>Z[Z.length-1].z+1)Z.push({ft:Math.round((top-e0)/0.3048),z:top});while(Z.length>1&&Z[Z.length-1].z>top+1)Z.pop()}
  for(const q of Z){const ft=q.ft;let w=null;try{w=windZ(q.z)}catch(e){}if(!w||noVal(w[0])||noVal(w[1]))continue;const sp=Math.hypot(w[0],w[1]);if(sp<1.03)continue;L.push({ft,hd:heading(w[0],w[1]),kmh:sp*3.6})}
  if(!L.length)return null;const H=L.map(x=>x.hd).sort((a,b)=>a-b);let gap=-1,gi=0;for(let i=0;i<H.length;i++){const g=i<H.length-1?H[i+1]-H[i]:H[0]+360-H[i];if(g>gap){gap=g;gi=i}}
  const from=H[(gi+1)%H.length],to=H[gi];return{span:Math.round(360-gap),from,to,n:L.length,list:L,top:Z[Z.length-1].z}}
/* Thermikzeit, eine Schätzung (30.12.2026): Thermik gilt als wahrscheinlich, sobald sich der Boden seit dem Morgenminimum um THERM_DT °C erwärmt hat
   und weniger als THERM_CC % Bewölkung herrscht, oder CAPE THERM_CAPE J/kg erreicht. → { from, to } (Zeitstempel der ersten und letzten solchen Stunde
   zwischen Sonnenauf- und -untergang) oder { none:true }; null ohne Daten. Geht nicht in die Ampel ein. */
const THERM_DT=4,THERM_CC=75,THERM_CAPE=150;
function thermik(S,d){if(!S||!S.daily||!S.daily.time||!S.daily.time[d]||!S.h||!S.h.temperature_2m)return null;const date=S.daily.time[d],sr=S.daily.sunrise&&S.daily.sunrise[d],ss=S.daily.sunset&&S.daily.sunset[d];if(!sr||!ss)return null;
  const h0=+sr.slice(11,13),h1=+ss.slice(11,13),ix=[];for(let h=Math.max(0,h0-1);h<=h1;h++){const i=S.hIdx[date+'T'+String(h).padStart(2,'0')+':00'];if(i!=null)ix.push(i)}if(ix.length<3)return null;
  const T=S.h.temperature_2m,CC=S.h.cloud_cover||[],CP=S.h.cape||[];let tmin=null;for(const i of ix.slice(0,3))if(!noVal(T[i])&&(tmin==null||T[i]<tmin))tmin=T[i];if(tmin==null)return null;
  let from=null,to=null;for(const i of ix){if(noVal(T[i]))continue;const on=(T[i]-tmin>=THERM_DT&&!(CC[i]>=THERM_CC))||CP[i]>=THERM_CAPE;if(on){if(from==null)from=S.t[i];to=S.t[i]}}
  return from==null?{none:true}:{from,to:to+3600000}}
/* Nur Wind und Böen einer Stunde gegen zwei Grenzen (gelb ab wGo/gGo, rot ab wNo/gNo) – für Reiter, die sonst kein Bodenwetter werten (Eco: Start; Gas: Landung).
   → null (ausserhalb der Prognose, keine Werte) oder { lv, wind, gust, t, what:'Böen'|'Bodenwind'|'', val } */
function windAt(S,t,th){if(!S||!S.t||!S.t.length||!S.h||t>S.t[S.t.length-1]+3600000||t<S.t[0]-3600000)return null;const i=clamp(Math.round((t-S.t[0])/3600000),0,S.t.length-1),g=S.h.wind_gusts_10m?S.h.wind_gusts_10m[i]:null,w=S.h.wind_speed_10m?S.h.wind_speed_10m[i]:null;
  if(noVal(g)&&noVal(w))return null;const gl=noVal(g)?0:g>th.gNo?2:g>th.gGo?1:0,wl=noVal(w)?0:w>th.wNo?2:w>th.wGo?1:0,lv=Math.max(gl,wl),byG=gl>=wl;
  return{lv,wind:noVal(w)?null:w,gust:noVal(g)?null:g,t:S.t[i],what:lv?(byG?'Böen':'Bodenwind'):'',val:lv?Math.round(byG?g:w):null}}
function evalHour(S,t,th){
  if(!S||t>S.t[S.t.length-1]+3600000||t<S.t[0]-3600000)return null;
  const i=clamp(Math.round((t-S.t[0])/3600000),0,S.t.length-1),h=S.h;
  const v=k=>h[k]?h[k][i]:null,sp=noVal(v('temperature_2m'))||noVal(v('dew_point_2m'))?null:h.temperature_2m[i]-h.dew_point_2m[i];
  const m={wind:v('wind_speed_10m'),gust:v('wind_gusts_10m'),precip:v('precipitation'),vis:v('visibility'),cape:th.nd===false?(h.cape?h.cape[i]:0):v('cape'),spread:th.nd===false?(h.temperature_2m&&h.dew_point_2m?h.temperature_2m[i]-h.dew_point_2m[i]:null):sp,dir:v('wind_direction_10m')};
  Object.assign(m,judge(m,th));m.cll=h.cloud_cover_low?h.cloud_cover_low[i]:null;const M=mtnCheck(S,[i],th);if(M){m.drift=M;m.lv=Math.max(m.lv,M.lv);m.why=m.why.concat(M.why)}
  return m;
}

/* Wetter einer gerechneten Fahrt in Kurzform (für beobachtete Fahrten: Vergleich «warum hat es sich geändert»):
   s = Start, l = Landeort, a = unterwegs (Wind aus der Bahn: Mittel, Maximum, Richtung woher, mittlere Höhe), fo = Föhn-Druckdifferenz */
function tripWx(r){if(!r)return null;const o={},R=(x,n)=>x==null||!isFinite(x)?null:+(+x).toFixed(n||0);
  if(r.sv)o.s={w:R(r.sv.wind),g:R(r.sv.gust),d:R(r.sv.dir),p:R(r.sv.precip,1),v:r.sv.vis!=null?R(r.sv.vis/1000,1):null,c:R(r.sv.cll)};
  if(r.wx)o.l={w:R(r.wx.wind),g:R(r.wx.gust),d:R(r.wx.dir),p:R(r.wx.precip,1),v:r.wx.vis!=null?R(r.wx.vis/1000,1):null,c:R(r.wx.cl),f:r.wx.fog?r.wx.fog.lv||0:0,ft:r.wx.fog&&r.wx.fog.lv?String(r.wx.fog.txt||'').slice(0,80):''};
  const p=(r.ok&&r.path?r.path:[]).filter(q=>!q.desc);if(p.length>2){let km=0,mx=0,al=0,n=0;for(let i=1;i<p.length;i++){const d=dist(p[i-1].lat,p[i-1].lon,p[i].lat,p[i].lon),h=(p[i].t-p[i-1].t)/36e5;if(!(h>0))continue;km+=d;mx=Math.max(mx,d/h);al+=p[i].alt||0;n++}
    const e=p[p.length-1],T=(e.t-p[0].t)/36e5,k=Math.cos(p[0].lat*Math.PI/180),br=(Math.atan2((e.lon-p[0].lon)*k,e.lat-p[0].lat)*180/Math.PI+360)%360;if(T>0&&n)o.a={sp:R(km/T),mx:R(mx),d:R((br+180)%360),alt:R(al/n/100)*100}}
  if(r.foehn!=null)o.fo=R(r.foehn,1);return Object.keys(o).length?o:null}
/* ---------- Ranglisten (Top 10): höchstens 2 Fenster je Tag und Startplatz ----------
   rows: schon sortiert und gefiltert (beste zuerst). Behält die Reihenfolge; je (Kalendertag in der Zeitzone des Startplatzes, Startplatz)
   sind die ersten 2 sichtbar, weitere hängen am zweiten («+ n weitere Fenster an diesem Tag»). Listenlänge 10 bei einem Tag, je weiterem
   abgefragten Tag +5, höchstens 30 (o.days = abgefragte Tage; sonst aus o.all bzw. rows gezählt). Reine Auswahl – nichts wird gerechnet oder bewertet.
   Startplatz-Schlüssel nach Lage (Regionen haben je Startzeit eine eigene id). Zeitzone: site.tz, sonst Europe/Zurich. */
const dayFmt={};
function dayOf(t,tz){tz=tz||'Europe/Zurich';try{const f=dayFmt[tz]||(dayFmt[tz]=new Intl.DateTimeFormat('sv',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}));return f.format(new Date(t))}catch(e){return new Date(t).toISOString().slice(0,10)}}
function pickTop(rows,o){o=o||{};const site=o.site||(r=>r.site),tOf=o.t||(r=>r.t0),key=r=>{const s=site(r)||{};return dayOf(tOf(r),s.tz)+'|'+(s.lat!=null?(+s.lat).toFixed(3)+','+(+s.lon).toFixed(3):s.id)};
  const nd=o.days||new Set((o.all||rows).map(r=>{const s=site(r)||{};return dayOf(tOf(r),s.tz)})).size||1,limit=Math.min(30,10+5*Math.max(0,nd-1));
  const G=new Map(),list=[];for(const r of rows){const k=key(r),g=G.get(k)||{n:0,last:null};G.set(k,g);
    if(g.n<2){g.n++;if(list.length<limit){const e={r,more:[]};list.push(e);g.last=e}}else if(g.last)g.last.more.push(r)}
  return{list,limit,days:nd}}
/* ---------- Sonne ---------- */
/* E4: Der Tag wird nach der Ortszeit gewählt (Zeitzone genähert: Länge/15 h). Vorher galt der UTC-Tag: in Amerika lieferte ein Abend nach
   00 UTC schon den Sonnenuntergang von morgen (Landung nach Sonnenuntergang galt als zulässig), an der Datumsgrenze einen Tag daneben.
   Zwischen 30° W und 30° O bleibt es beim UTC-Tag – Schweiz und Europa rechnen bitgleich wie bisher. utcDay=true: alter Weg (Gasballon, Entscheid). */
function sunTimes(t,lat,lon,utcDay){
  const d=new Date(t+(utcDay||Math.abs(lon)<30?0:Math.round(lon/15)*36e5)),day0=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),doy=Math.floor((day0-Date.UTC(d.getUTCFullYear(),0,0))/864e5);
  const Bq=(360/365*(doy-81))*R,et=9.87*Math.sin(2*Bq)-7.53*Math.cos(Bq)-1.5*Math.sin(Bq),dec=23.45*R*Math.sin(Bq);
  const c=(Math.sin(-0.833*R)-Math.sin(lat*R)*Math.sin(dec))/(Math.cos(lat*R)*Math.cos(dec));
  const H=Math.acos(clamp(c,-1,1))/R,noon=720-4*lon-et;
  /* Audit C 17.12.2026: Polartag (c < −1, Sonne geht nicht unter) bzw. Polarnacht (c > 1) kennzeichnen – rise/set sind dann nur Tagesgrenzen bzw. Mittag */
  const o={rise:day0+(noon-4*H)*60000,set:day0+(noon+4*H)*60000};if(c<-1)o.polar='day';else if(c>1)o.polar='night';return o;
}
/* Sonnenzeiten am Ortstag d (0 = heute) des Ortes, gezählt wie W.dayIn (B.zday in der Zone des Ortes). Audit C 17.12.2026: sunTimes(now+d·24 h) lieferte
   zwischen Mitternacht und 01:00 (Sommer 02:00) Ortszeit den Vortag – «heute» war leer und «morgen» rechnete den heutigen Tag. */
function sunDay(now,d,lat,lon,tz){tz=tz||zoneAt({lat,lon});const s=zday(now,tz),D=new Date(Date.parse(s+'T12:00:00Z')+(d||0)*864e5).toISOString().slice(0,10);return sunTimes(dayNoon(D,lon,okTz(tz)?tz:null),lat,lon)}

/* ---------- Nebel / Hochnebel am Landeort ---------- */
function fogAt(P,i,minBase){
  /* Audit C 17.12.2026: fehlende Felder ohne Absturz lesen; fehlt «tiefe Wolken», gilt sie als unbekannt (vorher 0 % → «nebelfrei») */
  const h=P.h||{},g=k=>h[k]?h[k][i]:null,e=P.elev||0,vis=g('visibility'),t=g('temperature_2m'),td=g('dew_point_2m'),rh0=g('relative_humidity_2m'),cl0=g('cloud_cover_low'),clN=noVal(cl0),cl=clN?0:cl0,spread=t-td;
  if((vis!=null&&vis<1000)||(rh0>=98&&spread<0.6))return{lv:2,short:'Nebel',base:0,txt:'Bodennebel'+(vis!=null?' (Sicht '+Math.round(vis)+' m)':'')};
  /* R-03: ohne Feuchte oder Temperatur/Taupunkt lässt sich Nebel nicht ausschliessen – nie «nebelfrei» */
  if(noVal(rh0)||noVal(t)||noVal(td))return{lv:1,short:'Daten fehlen',base:null,nd:true,txt:'Nebeldaten fehlen (Feuchte/Taupunkt) – Nebel nicht beurteilbar'};
  let base=null,pH=2,pR=rh0;
  if(rh0>=94)base=Math.max(0,spread*125);
  else for(const p of FOG_PL){
    const g=h['geopotential_height_'+p+'hPa'],rh=h['relative_humidity_'+p+'hPa'];if(!g||!rh||g[i]==null||rh[i]==null)continue;
    const agl=g[i]-e;if(agl<=5)continue;
    if(rh[i]>=94){base=pH+(agl-pH)*(94-pR)/((rh[i]-pR)||1);break}
    pH=agl;pR=rh[i];
  }
  if(base!=null&&clN&&base<minBase+100)return{lv:1,short:'Daten fehlen',base,nd:true,txt:'Nebeldaten fehlen (tiefe Wolken) – Basis feucht ≈ '+Math.round(base/10)*10+' m über Grund, Nebel/Hochnebel nicht beurteilbar'};
  if(base!=null&&cl>=50){
    const b10=Math.round(base/10)*10;
    if(base<minBase)return{lv:2,short:'Stratus '+b10+' m',base,txt:'tiefe Wolkendecke, Basis ≈ '+b10+' m über Grund (unter '+minBase+' m)'};
    if(base<minBase+100)return{lv:1,short:'Hochnebel knapp '+b10+' m',base,txt:'Hochnebel, Basis ≈ '+b10+' m über Grund (knapp über dem Minimum)'};
    return{lv:0,short:'Hochnebel '+b10+' m',base,txt:'Hochnebel, Basis ≈ '+b10+' m über Grund – in Ordnung'};
  }
  if(vis!=null&&vis<3000&&rh0>=92)return{lv:1,short:'Dunst '+(vis/1000).toFixed(1)+' km',base,txt:'Dunst/Nebelschwaden, Sicht '+(vis/1000).toFixed(1)+' km'};
  return{lv:0,short:'frei',base,txt:'nebelfrei'};
}
/* schlechtester Wert von 1 h vor bis 1 h nach Landung + Bodenwind zur Landezeit */
function landingWx(P,t,minBase){
  if(!P||t>P.t[P.t.length-1]+3600000)return null;
  const ix=x=>clamp(Math.round((x-P.t[0])/3600000),0,P.t.length-1);let w=null;
  for(const dh of[-1,0,1]){const f=fogAt(P,ix(t+dh*3600000),minBase);if(!w||f.lv>w.lv)w=f}
  const i=ix(t),g=k=>P.h&&P.h[k]?P.h[k][i]:null;return{fog:w,wind:g('wind_speed_10m'),gust:g('wind_gusts_10m'),dir:g('wind_direction_10m'),precip:g('precipitation'),cl:g('cloud_cover_low'),vis:g('visibility')};
}

/* ---------- Gelände ----------
   Statische Raster (dem.json: ICON-D2 ~2 km, ICON-EU ~7 km Modellgelände) + nachgeladene feine Kacheln (Open-Meteo Elevation, 90-m-DEM). */
const DEM={grids:[],fine:new Map(),FL:[0.01,0.005,0.0025],ver:0};
function gridVal(g,lat,lon){
  const fy=(lat-g.lat0)/g.dlat,fx=(lon-g.lon0)/g.dlon;if(fy<0||fx<0||fy>g.ny-1||fx>g.nx-1)return null;
  const iy=Math.min(fy|0,g.ny-2),ix=Math.min(fx|0,g.nx-2),wy=fy-iy,wx=fx-ix,z=g.z,k=iy*g.nx+ix,a=z[k],b=z[k+1],c=z[k+g.nx],d=z[k+g.nx+1];
  if(a<-900||b<-900||c<-900||d<-900)return null;
  return(a*(1-wx)+b*wx)*(1-wy)+(c*(1-wx)+d*wx)*wy;
}
const fineKey=(L,ty,tx)=>L*1e10+(ty+50000)*1e5+(tx+50000);
function fineTileOf(L,lat,lon){const s=DEM.FL[L];return[Math.floor(lat/(10*s)),Math.floor(lon/(15*s))]}
function fineTilePts(L,ty,tx){const s=DEM.FL[L],la=[],lo=[];for(let i=0;i<10;i++)for(let j=0;j<10;j++){la.push(+((ty*10+i+0.5)*s).toFixed(5));lo.push(+((tx*10+j+0.5)*s*1.5).toFixed(5))}return{la,lo}}
function fineGet(L,iy,ix){const ty=Math.floor(iy/10),tx=Math.floor(ix/10),a=DEM.fine.get(fineKey(L,ty,tx));return a?a[(iy-ty*10)*10+(ix-tx*10)]:null}
function fineVal(L,lat,lon){
  const s=DEM.FL[L],gy=lat/s-0.5,gx=lon/(1.5*s)-0.5,iy=Math.floor(gy),ix=Math.floor(gx),wy=gy-iy,wx=gx-ix;
  const a=fineGet(L,iy,ix),b=fineGet(L,iy,ix+1),c=fineGet(L,iy+1,ix),d=fineGet(L,iy+1,ix+1);
  if(a!=null&&b!=null&&c!=null&&d!=null)return(a*(1-wx)+b*wx)*(1-wy)+(c*(1-wx)+d*wx)*wy;
  const n=fineGet(L,Math.round(gy),Math.round(gx));return n==null?null:n;
}
/* ---------- Feines Gelände viewfinderpanoramas.org (Jonathan de Ferranti): Alpen 1" (a), Europa 3" (e), Teilstücke 0,1° (demv.js lädt sie) ----------
   DEM.vfIdx = {a:Set, e:Set} vorhandene 1°-Kacheln je Stufe, DEM.vf = Map «Stufe+Kachel/Teilstück» → {la1 (Nordrand), lo0 (Westrand), d (Punktabstand °), n, z}.
   Die Fahrtsuche (terrMax, segEnv, elev(…,false)) bleibt beim eingebauten Raster mit der Hülle ±2 Zellen – das ist der Spielraum für die Prognose-Abweichung.
   Fein gerechnet werden: Gelände unter dem Fahrweg (elevV), die Korridor-Hülle eng um den Fahrweg (hullC) und die Sicherheitsprüfung (terrSafe). Gasballon unverändert (DEM.noAlp). */
DEM.vf=new Map();DEM.vfIdx=null;
const vfTile=(la,lo)=>(la>=0?'N':'S')+String(Math.abs(la)).padStart(2,'0')+(lo>=0?'E':'W')+String(Math.abs(lo)).padStart(3,'0');
function vfLevel(lat,lon){const I=DEM.vfIdx;if(!I||DEM.noAlp)return null;const t=vfTile(Math.floor(lat),Math.floor(lon));return I.a.has(t)?'a':I.e.has(t)?'e':null}
/* Teilstück am Ort (geladen) oder null; iy/ix: Index des Teilstücks (0,1°-Raster), damit Randpunkte eindeutig sind */
function vfAt(iy,ix){if(!DEM.vfIdx||DEM.noAlp)return null;const la=Math.floor(iy/10),lo=Math.floor(ix/10),t=vfTile(la,lo),L=DEM.vfIdx.a.has(t)?'a':DEM.vfIdx.e.has(t)?'e':null;if(!L)return null;
  return DEM.vf.get(L+t+'/'+((iy-la*10)*10+(ix-lo*10)))||null}
function vfVal(lat,lon){if(!DEM.vf.size||DEM.noAlp)return null;const c=vfAt(Math.floor(lat*10+1e-9),Math.floor(lon*10+1e-9));if(!c)return null;
  const n=c.n,fy=clamp((c.la1-lat)/c.d,0,n-1),fx=clamp((lon-c.lo0)/c.d,0,n-1),iy=Math.min(fy|0,n-2),ix=Math.min(fx|0,n-2),wy=fy-iy,wx=fx-ix,z=c.z,k=iy*n+ix,a=z[k],b=z[k+1],e=z[k+n],f=z[k+n+1];
  if(a===-32768||b===-32768||e===-32768||f===-32768){const v=z[Math.round(fy)*n+Math.round(fx)];return v===-32768?null:v}
  return(a*(1-wx)+b*wx)*(1-wy)+(e*(1-wx)+f*wx)*wy}
/* alle feinen Punkte im Rechteck [a,b]×[c,d] → fn(h,lat,lon); false, wenn ein nötiges Teilstück fehlt (nicht geladen oder ausserhalb) */
function vfRect(a,b,c,d,fn){if(!DEM.vf.size||DEM.noAlp)return false;for(let iy=Math.floor(a*10+1e-9);iy<=Math.floor(b*10-1e-9);iy++)for(let ix=Math.floor(c*10+1e-9);ix<=Math.floor(d*10-1e-9);ix++){const C=vfAt(iy,ix);if(!C)return false;
    const n=C.n,r0=Math.max(0,Math.ceil((C.la1-b)/C.d-1e-9)),r1=Math.min(n-1,Math.floor((C.la1-a)/C.d+1e-9)),c0=Math.max(0,Math.ceil((c-C.lo0)/C.d-1e-9)),c1=Math.min(n-1,Math.floor((d-C.lo0)/C.d+1e-9));
    for(let r=r0;r<=r1;r++){const la=C.la1-r*C.d,o=r*n;for(let q=c0;q<=c1;q++){const v=C.z[o+q];if(v!==-32768)fn(v,la,C.lo0+q*C.d)}}}return true}
/* Korridor-Hülle: höchster feiner Punkt im Umkreis R (Meter) – entlang des Fahrwegs abgetastet ergibt das die Hülle ±R quer zur Bahn. null = feines Gelände fehlt dort. */
function hullC(lat,lon,rm){const dl=rm/111320,cs=Math.max(0.05,Math.cos(lat*R)),dlo=dl/cs,R2=rm*rm;let m=-1e9;const v0=vfVal(lat,lon);if(v0==null)return null;
  const ok=vfRect(lat-dl,lat+dl,lon-dlo,lon+dlo,(h,a,b)=>{if(h<=m)return;const y=(a-lat)*111320,x=(b-lon)*111320*cs;if(y*y+x*x<=R2)m=h});return ok?Math.max(m,v0):null}
/* höchster bzw. tiefster feiner Punkt im Umkreis R mit Lage (Prüfpunkte, Protokoll) */
function vfPeak(lat,lon,rm,low){const dl=rm/111320,cs=Math.max(0.05,Math.cos(lat*R)),dlo=dl/cs;let best=null;
  const ok=vfRect(lat-dl,lat+dl,lon-dlo,lon+dlo,(h,a,b)=>{const y=(a-lat)*111320,x=(b-lon)*111320*cs;if(y*y+x*x>rm*rm)return;if(!best||(low?h<best.h:h>best.h))best={h,lat:a,lon:b}});return ok?best:null}
/* Gelände unter dem Fahrweg: fein, wo geladen, sonst wie die Fahrtsuche (eingebaute Raster) */
function elevV(lat,lon){const v=vfVal(lat,lon);return v!=null?v:elev(lat,lon,false)}
/* Sicherheitsprüfung Gelände entlang eines Fahrwegs P [{t,lat,lon,alt}] mit feinem Gelände (alle ~100 m):
   - in der Luft = zwischen dem ersten und letzten Punkt mehr als 30 m über Grund (Start und Landung zählen nicht); davor und danach zählt nur eine Bahn mehr als 30 m unter dem Gelände;
   - hit: in der Luft tiefer als das Gelände im Umkreis rHit (Standard 100 m) – echtes Hindernis an der Bahn (Warnung);
   - low: in der Luft unter der Korridor-Hülle ±rHull (Standard 400 m) – Hänge nahe der Bahn (Hinweis).
   Rückgabe {n, miss (Punkte ohne feines Gelände), hit:[{t,alt,T,lat,lon}], low:[…]} – miss > 0: nicht vollständig beurteilbar (Aufrufer bleibt beim bisherigen Hinweis). */
function terrSafe(P,o){o=o||{};const rHit=o.rHit||100,rHull=o.rHull||400,st=(o.step||100)/1000,S=[];if(!P||!P.length)return{n:0,miss:0,hit:[],low:[]};
  for(let i=0;i<P.length;i++){const p=P[i],q=P[i+1];S.push(p);if(!q)break;const m=Math.ceil(dist(p.lat,p.lon,q.lat,q.lon)/st);for(let k=1;k<m;k++){const f=k/m;S.push({t:p.t+(q.t-p.t)*f,lat:p.lat+(q.lat-p.lat)*f,lon:p.lon+(q.lon-p.lon)*f,alt:p.alt+(q.alt-p.alt)*f})}}
  let miss=0;const G=S.map(s=>{const g=vfVal(s.lat,s.lon);if(g==null)miss++;return g});let i0=-1,i1=-1;S.forEach((s,i)=>{if(G[i]!=null&&s.alt>G[i]+30){if(i0<0)i0=i;i1=i}});
  const hit=[],low=[];if(miss||i0<0)return{n:S.length,miss,hit,low};
  /* Bahn deutlich unter dem Gelände (mehr als 30 m) zählt überall als Hindernis – auch vor dem ersten bzw. nach dem letzten Punkt in der Luft (Weg endet im Hang statt auf einer Landung) */
  S.forEach((s,i)=>{if(!((i<i0&&!(S[i+1].alt>s.alt+0.5))||(i>i1&&!(s.alt<S[i-1].alt-0.5))))return;if(s.alt<G[i]-30)hit.push({t:s.t,alt:s.alt,T:G[i],lat:s.lat,lon:s.lon})});/* nicht beim Steigen nach dem Start bzw. Sinken zur Landung (dort setzt der Ballon eben früher auf) */
  for(let i=i0;i<=i1;i++){const s=S[i],H=hullC(s.lat,s.lon,rHit);if(H==null){miss++;continue}if(s.alt<H){hit.push({t:s.t,alt:s.alt,T:H,lat:s.lat,lon:s.lon});continue}
    /* o.rOf(t): Korridorbreite aus der Modellstreuung (Pfad der Fahrtsuche, FCR) – breiter als rHull: Hülle aus den Höchstwert-Kacheln (fcHull), sonst ±rHull */
    const rr=o.rOf?o.rOf(s.t):null,wide=rr!=null&&rr>rHull;if(s.alt>=G[i]+(wide?rr:rHull)*3)continue;/* weit über Grund: Hänge im Korridor erreichen die Bahn erst ab ~70° Neigung – Rechenzeit sparen */
    let W=hullC(s.lat,s.lon,rHull);if(W==null){miss++;continue}let wr=rHull;if(wide){const F=fcHull(s.lat,s.lon,rr);if(F!=null&&F>W){W=F;wr=rr}}if(s.alt<W)low.push({t:s.t,alt:s.alt,T:W,lat:s.lat,lon:s.lon,r:wr})}
  return{n:S.length,miss,hit,low}}
/* ---------- Korridor-Hülle aus feinem Gelände für Fahrtsuche und Bewertung (17.12.2026, Auftrag David: «für alle umbauen») ----------
   Grundlage: Höchstwert-Kacheln (Stufe m, demv.js/tools/dem-vfp.js): je 1°-Kachel 400×400 Zellen zu 0,0025° (~280 × 190 m), je Zelle der höchste
   30-m- (Alpen 1") bzw. 90-m-Punkt (Europa 3"). DEM.mt = Map Kachel → {z, la, lo, lv:{Radius→Feld}}.
   Gelände = fein und OHNE Zuschlag (Entscheid David 17.12.: «die Höhen stimmen gut und die Korridore sind exakt»): wo m-Kacheln da sind, ersetzt
   fcHull(lat, lon, r) die grobe Hülle terrMax (±2 Zellen à 0,02° = 3–4 km plus halbe Reliefspanne beim Modellgelände). Der Spielraum steckt nicht mehr pauschal
   im Gelände, sondern im KORRIDOR: höchster Punkt im Quadrat ±r um den Ort (Zellen ganz, also eher etwas mehr als r).
   Korridorbreite r = Unsicherheit der WINDBAHN, nicht des Geländes: grösster Abstand der übrigen Modelle (ICON, ECMWF, GFS, Strasi-Mischfeld – dieselben Felder wie
   «Steuerplan in anderen Modellen») zur gerechneten Bahn zum gleichen Zeitpunkt, mit demselben Steuerplan nachgefahren (o.ens, je Rechenpunkt mitgeführt: B.ensStep).
     FCR.R0  = 400 m Mindestbreite: der Korridor ±400 m (HULL_M), mit dem Profil und Sicherheitsprüfung seit e6042ce arbeiten – auch bei gleichen Modellen bleibt ein Rand.
     FCR.RFB = 4000 m Ersatz, wenn die Streuung fehlt (nur ein Modell geladen, Überwachung/Widget ohne Modellfelder, Vorausschau-Felder): so breit wie die bisherige
              Hülle (±2 Zellen à 0,02° = 2,2–4,4 km) – also nie enger als bisher, nur mit echten statt geglätteten Gipfeln.   [von David bestätigt 17.12.2026]
     FCR.RCAP = 10 000 m Obergrenze: streuen die Modelle weiter, gilt der höchste Punkt im Quadrat ±10 km (die Bahn ist dann ohnehin nur grob bekannt).   [von David bestätigt 17.12.2026]
   Mindestabstand über Grund wie bisher (o.clr, Überhöhung wk × Kammwind, Startphase): unverändert, nur die Hülle darunter ist fein.
   Fehlen m-Kacheln (nicht geladen, ausserhalb, offline) oder Nachbarkacheln für den Rand: genau das bisherige Verhalten (terrMax, segEnv, envBound, terr4 wie vorher).
   DEM.noFc = 1 schaltet ab (interner Rückfall, Vergleiche). DEM.fcR = Radius für die laufende Prüfung (Meter), null = FC.RFB. */
const FCR={R0:400,RFB:4000,RCAP:10000,RS:2000,LV:[400,600,800,1000,1500,2000,3000,4000,6000,8000,10000],MC:400};
DEM.mt=new Map();DEM.fcR=null;DEM.noFc=0;
const fcOn=()=>DEM.mt.size>0&&!DEM.noFc;
/* Feld für Radius r (eine der Stufen FCR.LV): Maximum über ±wy Zellen (Breite) und ±wx Zellen (Länge, am polnahen Rand gerechnet = eher mehr), Nachbarkacheln für den Rand;
   fehlt eine nötige Nachbarkachel, bleiben die betroffenen Zellen leer (−32768 → bisheriges Verhalten dort). Max-Filter getrennt nach Zeilen und Spalten (van Herk). */
function fcLevel(T,r){let L=T.lv[r];if(L)return L;const M=FCR.MC,cs=Math.cos(Math.max(Math.abs(T.la),Math.abs(T.la+1))*R),wy=Math.ceil(r/(111320/M)),wx=Math.ceil(r/(111320*cs/M));
  const PY=M+2*wy,PX=M+2*wx,P=new Int16Array(PY*PX).fill(-32768),nb=(dy,dx)=>DEM.mt.get(vfTile(T.la+dy,T.lo+dx));
  for(let y=0;y<PY;y++){const gy=y-wy,ty=gy<0?1:gy>=M?-1:0,ry=gy-(ty===1?-M:ty===-1?M:0);/* Zeile 0 = Nordrand: gy<0 liegt in der Kachel nördlich (la+1) */
    for(let x=0;x<PX;x++){const gx=x-wx,tx=gx<0?-1:gx>=M?1:0,rx=gx-tx*M,K=ty||tx?nb(ty,tx):T;if(!K)continue;P[y*PX+x]=K.z[ry*M+rx]}}
  /* Lücke im Fenster → Ergebnis leer (nicht beurteilbar); sonst Maximum. Zuerst Zeilen (±wx), dann Spalten (±wy). */
  const NO=-32768,H=new Int16Array(PY*M);
  const run=(src,len,w,get,put)=>{const pre=new Int16Array(len),suf=new Int16Array(len),bad=new Int32Array(len+1),k=2*w+1;
    for(let i=0;i<len;i++){const v=get(i);bad[i+1]=bad[i]+(v===NO?1:0);pre[i]=i%k===0?v:Math.max(pre[i-1],v)}
    for(let i=len-1;i>=0;i--){const v=get(i);suf[i]=(i%k===k-1||i===len-1)?v:Math.max(suf[i+1],v)}
    for(let c=w;c<len-w;c++){const a=c-w,b=c+w;put(c-w,bad[b+1]-bad[a]?NO:Math.max(suf[a],pre[b]))}};
  for(let y=0;y<PY;y++)run(P,PX,wx,i=>P[y*PX+i],(c,v)=>{H[y*M+c]=v});
  L=new Int16Array(M*M);let mx=-32768;for(let x=0;x<M;x++)run(H,PY,wy,i=>H[i*M+x],(c,v)=>{L[c*M+x]=v;if(v>mx)mx=v});
  /* Blockmaxima (20×20 Zellen = 0,05°) für die Vorprüfung fcBound */
  const BQ=20,NB=M/BQ,bm=new Int16Array(NB*NB).fill(-32768);for(let y=0;y<M;y++)for(let x=0;x<M;x++){const v=L[y*M+x],k=((y/BQ)|0)*NB+((x/BQ)|0);if(v===-32768||bm[k]===32767)bm[k]=32767;else if(v>bm[k])bm[k]=v}
  L.max=mx;L.bm=bm;T.lv[r]=L;return L}
const fcLv=r=>{const R1=Math.min(FCR.RCAP,Math.max(FCR.R0,r==null?FCR.RFB:r));for(const v of FCR.LV)if(v>=R1)return v;return FCR.RCAP};
/* Zelle (Kachel, Zeile, Spalte) am Ort */
function fcCell(lat,lon){const la=Math.floor(lat),lo=Math.floor(lon),T=DEM.mt.get(vfTile(la,lo));if(!T)return null;const M=FCR.MC;
  return{T,r:Math.min(M-1,Math.max(0,Math.floor((la+1-lat)*M))),c:Math.min(M-1,Math.max(0,Math.floor((lon-lo)*M)))}}
/* Korridor-Hülle am Ort mit Radius r (Meter; null = DEM.fcR bzw. Ersatz) – null, wenn feines Gelände dort fehlt */
function fcHull(lat,lon,r){if(!fcOn())return null;const C=fcCell(lat,lon);if(!C)return null;const v=fcLevel(C.T,fcLv(r===undefined?DEM.fcR:r))[C.r*FCR.MC+C.c];return v===-32768?null:v}
/* höchster feiner Punkt in der Zelle selbst (Gelände auf der Bahn, Schranke für elev) */
function fcCellMax(lat,lon){if(!fcOn())return null;const C=fcCell(lat,lon);if(!C)return null;const v=C.T.z[C.r*FCR.MC+C.c];return v===-32768?null:v}
/* alle 0,0025°-Zellen, die der Abschnitt berührt (Amanatides-Woo): cb(T, M, f0, f1); null, sobald eine Zelle ohne feines Gelände ist (Aufrufer rechnet dann wie bisher) */
function fcSeg(la0,lo0,la1,lo1,cb){if(!fcOn())return null;const M=FCR.MC,L=fcLv(DEM.fcR),fy0=-la0*M,fx0=lo0*M,dy=-(la1-la0)*M,dx=(lo1-lo0)*M;
  let iy=Math.floor(fy0),ix=Math.floor(fx0);const iy1=Math.floor(fy0+dy),ix1=Math.floor(fx0+dx),sy=dy>0?1:-1,sx=dx>0?1:-1,tdy=dy?Math.abs(1/dy):Infinity,tdx=dx?Math.abs(1/dx):Infinity;
  let ty=dy?((dy>0?iy+1-fy0:fy0-iy)*tdy):Infinity,tx=dx?((dx>0?ix+1-fx0:fx0-ix)*tdx):Infinity,t=0;const C=[];
  for(let it=0;it<200000;it++){const last=iy===iy1&&ix===ix1,tn=last?1:Math.min(1,tx,ty),la=Math.floor(-iy/M-1e-12),lo=Math.floor(ix/M),T=DEM.mt.get(vfTile(la,lo));if(!T)return null;
    const k=(iy+(la+1)*M)*M+(ix-lo*M),h=fcLevel(T,L)[k],g=T.z[k];if(h===-32768||g===-32768)return null;
    C.push(h,g,t,tn);if(last||t>=1){C.done=1;break}
    if(tx<ty){t=tx;tx+=tdx;ix+=sx}else{t=ty;ty+=tdy;iy+=sy}}
  /* erst wenn alle Zellen fein bekannt sind, prüfen – sonst ganz wie bisher (keine gemischte Prüfung eines Abschnitts) */
  if(!C.done)return null;for(let i=0;i<C.length;i+=4)if(cb(C[i],C[i+1],C[i+2],C[i+3])===false)return false;return true}
/* obere Schranke der Korridor-Hülle in einem Rechteck (Vorprüfung): Höchstwert der Stufe je berührter Kachel; null, wenn eine Kachel fehlt */
function fcBound(a,b,c,d){const Lr=fcLv(DEM.fcR),M=FCR.MC,BQ=20,NB=M/BQ;let m=-1e9;
  for(let la=Math.floor(a);la<=Math.floor(b);la++)for(let lo=Math.floor(c);lo<=Math.floor(d);lo++){const T=DEM.mt.get(vfTile(la,lo));if(!T)return null;const L=fcLevel(T,Lr);
    const r0=Math.max(0,Math.floor((la+1-Math.min(b,la+1))*M/BQ)),r1=Math.min(NB-1,Math.floor((la+1-Math.max(a,la))*M/BQ)),c0=Math.max(0,Math.floor((Math.max(c,lo)-lo)*M/BQ)),c1=Math.min(NB-1,Math.floor((Math.min(d,lo+1)-lo)*M/BQ));
    for(let y=r0;y<=r1;y++)for(let x=c0;x<=c1;x++){const v=L.bm[y*NB+x];if(v===32767||v===-32768)return null;if(v>m)m=v}}
  return m}
/* Modellstreuung je Rechenpunkt: dieselbe Höhe in den übrigen Modellfeldern o.ens nachfahren (Positionen en je Modell); r = grösster Abstand zur Bahn (Meter), mind. FCR.R0.
   Ohne o.ens (nur ein Modell): null = Ersatz FCR.RFB. */
/* st = {a, climb} im Startschritt: die Modelle fahren denselben Steigverlauf in denselben START_NS Teilschritten wie startStep. Vorher fuhren sie mit dem Wind der mittleren
   Höhe – das ergab schon mit ein und demselben Modell eine scheinbare Streuung von 2–3 km, die als Korridorbreite weitergetragen wurde (gefunden 31.12.2026 am Fall Toblach). */
function ensStep(o,n,z,dt,lat,lon,st){const E=o&&o.ens;if(!E||!E.length)return null;const P=n.en||E.map(()=>[n.lat,n.lon]),en=[];let r=0;
  const up=st&&st.a>n.alt,al=st?f=>up?Math.min(st.a,n.alt+st.climb*dt*f):n.alt+(st.a-n.alt)*f:null,h=dt/START_NS;
  for(let k=0;k<E.length;k++){const p=P[k];let q=p;try{if(st){let la=p[0],lo=p[1];for(let j=0;j<START_NS;j++){const w=windF(E[k],la,lo,al((j+0.5)/START_NS),n.t+j*h*1000+h*500),g=advance(la,lo,w[0],w[1],h);la=g[0];lo=g[1]}q=[la,lo]}else{const w=windF(E[k],p[0],p[1],z,n.t+dt*500);q=advance(p[0],p[1],w[0],w[1],dt)}}catch(e){}if(!(q[0]===q[0]))q=p;en.push(q);const d=dist(lat,lon,q[0],q[1])*1000;if(d>r)r=d}
  return{en,r:Math.min(FCR.RCAP,Math.max(FCR.R0,r))}}
/* Korridorbreite entlang einer fertigen Bahn aus den nachgefahrenen Modellbahnen (Detailansicht «Steuerplan in anderen Modellen»): je Punkt grösster Abstand zum Modellpunkt
   zur gleichen Zeit, mind. FCR.R0 – für terrSafe mit wachsendem Korridor */
function ensSpread(P,others){return P.map(p=>{let r=0;for(const e of others||[]){const Q=e&&e.pts;if(!Q||!Q.length)continue;let q=Q[Q.length-1];for(let i=1;i<Q.length;i++)if(Q[i].t>=p.t){const a=Q[i-1],b=Q[i],f=b.t>a.t?Math.min(1,Math.max(0,(p.t-a.t)/(b.t-a.t))):1;q={lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f};break}
  if(Q[0].t>p.t)q=Q[0];const d=dist(p.lat,p.lon,q.lat,q.lon)*1000;if(d>r)r=d}return Math.min(FCR.RCAP,Math.max(FCR.R0,r))})}
function elev(lat,lon,fine){
  if(fine!==false&&DEM.vf.size){const v=vfVal(lat,lon);if(v!=null)return v}
  if(fine!==false&&DEM.fine.size)for(let L=DEM.FL.length-1;L>=0;L--){const v=fineVal(L,lat,lon);if(v!=null)return v}
  for(const g of DEM.grids){if(g.alp&&DEM.noAlp)continue;/* Gasballon rechnet unverändert ohne das Alpen-Raster */const v=gridVal(g,lat,lon);if(v!=null)return v}
  return null;
}
/* konservative Geländehülle: Maximum im Umkreis von ±2 Rasterzellen (~4 km) plus halbe Reliefspanne dort –
   das Modellgelände glättet Gipfel um mehrere hundert Meter, die Spanne ist ein Mass dafür. */
/* Gelände für tiefes Fahren (Eco Flight): höchster der vier umliegenden Rasterpunkte des feinsten Rasters – weniger vorsichtig als terrMax,
   das für Alpenüberquerungen zusätzlich ±2 Zellen und die halbe Reliefspanne aufschlägt */
/* Zwischenspeicher je Rasterzelle (R-05: viele Prüfpunkte je Rechenschritt): terrMax hängt bei den Rastern ohne Interpolation nur von der Zelle ab.
   Gilt, solange DEM.grids (Feld, Länge, ver) gleich bleibt; die Werte selbst ändern sich dadurch nicht. */
const TC={a:null,n:-1,v:-1,m:new Map()};
function tcOk(){if(TC.a!==DEM.grids||TC.n!==DEM.grids.length||TC.v!==DEM.ver){TC.a=DEM.grids;TC.n=DEM.grids.length;TC.v=DEM.ver;TC.m.clear();if(typeof TW!=='undefined')TW.clear()}if(TC.m.size>400000)TC.m.clear()}
function terr4(lat,lon){
  if(fcOn()){const v=fcHull(lat,lon);if(v!=null)return v}
  for(const g of DEM.grids){if(g.mx){const v=gridVal(g,lat,lon);if(v!=null)return v;continue}
    const fy=(lat-g.lat0)/g.dlat,fx=(lon-g.lon0)/g.dlon;if(fy<0||fx<0||fy>g.ny-1||fx>g.nx-1)continue;const iy=Math.min(fy|0,g.ny-2),ix=Math.min(fx|0,g.nx-2),k=iy*g.nx+ix,z=g.z;
    const a=z[k],b=z[k+1],c=z[k+g.nx],d=z[k+g.nx+1];if(a<-900||b<-900||c<-900||d<-900)continue;return Math.max(a,b,c,d)}
  return null;
}
function terrMax(lat,lon){
  if(fcOn()){const v=fcHull(lat,lon);if(v!=null)return v}
  tcOk();let gi=-1;
  for(const g of DEM.grids){gi++;
    if(g.coarse){/* grobe Raster: eu2 ist schon Maximum-gefiltert, die Länder-Raster nehmen den höchsten der vier umliegenden Punkte */
      if(g.mx){const v=gridVal(g,lat,lon);if(v!=null)return v;continue}
      const fy=(lat-g.lat0)/g.dlat,fx=(lon-g.lon0)/g.dlon;if(fy<0||fx<0||fy>g.ny-1||fx>g.nx-1)continue;const iy=Math.min(fy|0,g.ny-2),ix=Math.min(fx|0,g.nx-2),k=iy*g.nx+ix,z=g.z;
      const ck=gi*1e9+k,cv=TC.m.get(ck);if(cv!==undefined){if(cv===null)continue;return cv}
      const c=[z[k],z[k+1],z[k+g.nx],z[k+g.nx+1]];if(c.some(v=>v<-900)){TC.m.set(ck,null);continue}const mv=Math.max(...c);TC.m.set(ck,mv);return mv}
    const cy=Math.round((lat-g.lat0)/g.dlat),cx=Math.round((lon-g.lon0)/g.dlon);if(cy<0||cx<0||cy>=g.ny||cx>=g.nx)continue;
    const ck=gi*1e9+5e8+cy*g.nx+cx,cv=TC.m.get(ck);if(cv!==undefined){if(cv===null)continue;return cv}
    let m=-1e9,lo=1e9,bad=false;const r=g.dlat<0.03?2:1;
    /* zx (Alpen-Raster): höchster 90-m-Wert je Zelle statt Mittelwert – für die Hülle; Spanne gegen den Mittelwert */
    for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){if(y<0||x<0||y>=g.ny||x>=g.nx)continue;const i=y*g.nx+x,v=g.z[i],vx=g.zx?g.zx[i]:v;if(v<-900||vx<-900){bad=true;continue}if(vx>m)m=vx;if(v<lo)lo=v}
    /* zx ist der echte Höchstwert (90 m) – der Spannen-Aufschlag glich nur die Glättung des Modellgeländes aus und entfällt dort */
    if(m>-1e8&&!bad){const mv=g.zx?m:m+0.5*(m-lo);TC.m.set(ck,mv);return mv}TC.m.set(ck,null);
  }
  return null;
}

/* G2-02: liegt der Punkt nur in einem groben Raster (Länder-Raster 0,25° ohne Zuschlag, Europa eu2 0,1°×0,15°) und ist das Gelände dort bewegt (Spanne der 4×4 umliegenden Punkte ≈ 0,75° über
   COARSE_RELIEF), ist der Geländeabstand nicht beurteilbar – Gipfel zwischen den Punkten fehlen (in der Analogie bis 1679 m zu tief). Feine Raster gehen vor. */
const COARSE_RELIEF=500;
function coarseRough(lat,lon){for(const g of DEM.grids){const fy=(lat-g.lat0)/g.dlat,fx=(lon-g.lon0)/g.dlon;if(fy<0||fx<0||fy>g.ny-1||fx>g.nx-1)continue;if(!g.coarse){const v=g.z[Math.round(fy)*g.nx+Math.round(fx)];if(v<-900)continue;return false}/* auch eu2 (mx, 0,1°×0,15°): Gipfel dort 300–800 m zu tief (Grossglockner 3023 statt 3798 m) */
  const iy=Math.min(fy|0,g.ny-2),ix=Math.min(fx|0,g.nx-2);let hi=-1e9,lo=1e9;for(let y=iy-1;y<=iy+2;y++)for(let x=ix-1;x<=ix+2;x++){if(y<0||x<0||y>=g.ny||x>=g.nx)continue;const v=g.z[y*g.nx+x];if(v<-900)continue;if(v>hi)hi=v;if(v<lo)lo=v}return hi-lo>COARSE_RELIEF}
  return false}
/* Punkte ZWISCHEN zwei Rechenpunkten für die Geländeprüfung (ohne Anfang und Ende): [lat, lon, Anteil 0…1].
   Abstand = halbe Rasterweite des Geländerasters am Ort, höchstens 1 km, mindestens 200 m – so fällt kein Rasterpunkt zwischen zwei Prüfungen durch.
   cell=1 (nur für terrMax, das ohnehin ±1–2 Zellen um den Punkt abdeckt): eine Rasterweite, höchstens 2 km. */
function terrStepKm(lat,lon){for(const g of DEM.grids){const fy=(lat-g.lat0)/g.dlat,fx=(lon-g.lon0)/g.dlon;if(fy<0||fx<0||fy>g.ny-1||fx>g.nx-1)continue;return clamp(Math.min(g.dlat*111.2,g.dlon*111.2*Math.cos(lat*R))/2,0.2,1)}return 1}
function segSamples(la0,lo0,la1,lo1,cell){const n=Math.ceil(dist(la0,lo0,la1,lo1)/(cell?Math.min(2,terrStepKm(la0,lo0)*2):terrStepKm(la0,lo0))),out=[];for(let i=1;i<n;i++){const f=i/n;out.push([la0+(la1-la0)*f,lo0+(lo1-lo0)*f,f])}return out}

/* Grobe Vorprüfung (R-05, Rechenzeit): obere Schranke für terrMax UND terr4 in einem Rechteck um einen Abschnitt, aus Blockmaxima (4×4 Zellen) des Rasters.
   Nur wenn das Rechteck ganz in einem Raster liegt, kein früheres Raster es berührt und keine Lücke drin ist – sonst null (dann fein prüfen). */
const BLK=4,BLKC=typeof WeakMap!=='undefined'?new WeakMap():null;
function blocks(g){let b=BLKC&&BLKC.get(g);if(b)return b;const ny=Math.ceil(g.ny/BLK),nx=Math.ceil(g.nx/BLK),mx=new Float32Array(ny*nx).fill(-1e9),mn=new Float32Array(ny*nx).fill(1e9),bad=new Uint8Array(ny*nx);
  for(let y=0;y<g.ny;y++)for(let x=0;x<g.nx;x++){const i=y*g.nx+x,v=g.z[i],vx=g.zx?g.zx[i]:v,k=((y/BLK)|0)*nx+((x/BLK)|0);if(v<-900||vx<-900){bad[k]=1;continue}if(vx>mx[k])mx[k]=vx;if(v<mn[k])mn[k]=v}
  b={ny,nx,mx,mn,bad};if(BLKC)BLKC.set(g,b);return b}
function envBound(la0,lo0,la1,lo1){const a=Math.min(la0,la1),b=Math.max(la0,la1),c=Math.min(lo0,lo1),d=Math.max(lo0,lo1);
  if(fcOn())return fcBound(a,b,c,d);/* feine Hülle: eigene Schranke (null = keine Vorprüfung, dann Zelle für Zelle) */
  for(const g of DEM.grids){const y0=(a-g.lat0)/g.dlat,y1=(b-g.lat0)/g.dlat,x0=(c-g.lon0)/g.dlon,x1=(d-g.lon0)/g.dlon;
    if(y1<0||x1<0||y0>g.ny-1||x0>g.nx-1)continue;/* berührt dieses Raster nicht */
    if(y0<0||x0<0||y1>g.ny-1||x1>g.nx-1)return null;/* nur teilweise drin */
    const r=g.coarse?1:(g.dlat<0.03?2:1)+1,Q=blocks(g),by0=Math.max(0,Math.floor(y0)-r)/BLK|0,by1=Math.min(g.ny-1,Math.ceil(y1)+r)/BLK|0,bx0=Math.max(0,Math.floor(x0)-r)/BLK|0,bx1=Math.min(g.nx-1,Math.ceil(x1)+r)/BLK|0;
    let M=-1e9,m=1e9;for(let y=by0;y<=by1;y++)for(let x=bx0;x<=bx1;x++){const k=y*Q.nx+x;if(Q.bad[k])return null;if(Q.mx[k]>M)M=Q.mx[k];if(Q.mn[k]<m)m=Q.mn[k]}
    return g.coarse||g.zx?M:M+0.5*(M-m)}
  return null}

/* Strenge Geländeschranke entlang eines Abschnitts (G-R-03): ALLE Rasterzellen, die der Abschnitt berührt, in genau der Zuordnung von terrMax
   (feine Raster: nächste Zelle mit ±r-Fenster und halber Reliefspanne; grobe Raster: umgebende Zelle, höchster Eckpunkt). cb(T,M,f0,f1) je Zelle:
   T = terrMax in dieser Zelle (bei interpolierten mx-Rastern der höchste Eckpunkt, also eine obere Schranke), M = höchster Rohwert dort (Schranke für elev),
   f0…f1 = Anteil des Abschnitts in der Zelle. Rückgabe false (cb hat abgebrochen), true, oder null (kein einzelnes Raster deckt den Abschnitt; Lücke). */
const TW=new Map();
function tmCell(gi,g,cy,cx){const ck=gi*1e9+5e8+cy*g.nx+cx;let w=TW.get(ck);if(w!==undefined)return w;let m=-1e9,lo=1e9,bad=false;const r=g.dlat<0.03?2:1;
  for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){if(y<0||x<0||y>=g.ny||x>=g.nx)continue;const i=y*g.nx+x,v=g.z[i],vx=g.zx?g.zx[i]:v;if(v<-900||vx<-900){bad=true;continue}if(vx>m)m=vx;if(v<lo)lo=v}
  w=m>-1e8&&!bad?{T:g.zx?m:m+0.5*(m-lo),M:m}:null;if(TW.size>400000)TW.clear();TW.set(ck,w);return w}
function segEnv(la0,lo0,la1,lo1,cb){if(fcOn()){const r=fcSeg(la0,lo0,la1,lo1,cb);if(r!=null)return r}tcOk();
  const a=Math.min(la0,la1),b=Math.max(la0,la1),c=Math.min(lo0,lo1),d=Math.max(lo0,lo1);let G=null,gi=-1;
  for(const g of DEM.grids){gi++;const y0=(a-g.lat0)/g.dlat,y1=(b-g.lat0)/g.dlat,x0=(c-g.lon0)/g.dlon,x1=(d-g.lon0)/g.dlon;if(y1<0||x1<0||y0>g.ny-1||x0>g.nx-1)continue;
    if(y0<0||x0<0||y1>g.ny-1||x1>g.nx-1)return null;G=g;break}
  if(!G)return null;const g=G,fine=!g.coarse&&!g.mx,sh=fine?0.5:0,NY=fine?g.ny:g.ny-1,NX=fine?g.nx:g.nx-1,ci=(v,n)=>Math.max(0,Math.min(n-1,Math.floor(v)));
  const fy0=(la0-g.lat0)/g.dlat+sh,fx0=(lo0-g.lon0)/g.dlon+sh,dy=(la1-la0)/g.dlat,dx=(lo1-lo0)/g.dlon;
  let iy=ci(fy0,NY),ix=ci(fx0,NX);const iy1=ci(fy0+dy,NY),ix1=ci(fx0+dx,NX),sy=dy>0?1:-1,sx=dx>0?1:-1,tdy=dy?Math.abs(1/dy):Infinity,tdx=dx?Math.abs(1/dx):Infinity;
  let ty=dy?((dy>0?Math.floor(fy0)+1-fy0:fy0-Math.floor(fy0))*tdy):Infinity,tx=dx?((dx>0?Math.floor(fx0)+1-fx0:fx0-Math.floor(fx0))*tdx):Infinity,t=0;
  for(let it=0;it<100000;it++){const last=iy===iy1&&ix===ix1,tn=last?1:Math.min(1,tx,ty);let T,M;
    if(fine){const w=tmCell(gi,g,iy,ix);if(!w)return null;T=w.T;M=w.M}
    else{const k=iy*g.nx+ix,z=g.z,p=z[k],q=z[k+1],r=z[k+g.nx],u=z[k+g.nx+1];if(p<-900||q<-900||r<-900||u<-900)return null;T=M=Math.max(p,q,r,u)}
    if(cb(T,M,t,tn)===false)return false;if(last||t>=1)return true;
    if(tx<ty){t=tx;tx+=tdx;ix=Math.max(0,Math.min(ix+sx,NX-1))}else{t=ty;ty+=tdy;iy=Math.max(0,Math.min(iy+sy,NY-1))}}
  return null}

/* Exakte Zellfolge für terr4 (Eco, R-05): alle Rasterzellen, die der Abschnitt schneidet (Amanatides-Woo), je Zelle der höchste der vier Eckpunkte
   (ohne die Zellen der beiden Rechenpunkte) und der Anteil t, an dem der Abschnitt die Zelle betritt. fn(höhe,t,lat,lon) → false bricht ab (Konflikt). Rückgabe true/false, oder null, wenn das
   Raster dafür nicht passt (dann wie bisher mit Punkten prüfen). Gleicher Wert wie terr4 an jedem Punkt der Strecke, ohne Lücken. */
function segCells4(la0,lo0,la1,lo1,fn){if(fcOn()){const r=fcSeg(la0,lo0,la1,lo1,(T,M,f0,f1)=>fn(T,f0,la0+(la1-la0)*f0,lo0+(lo1-lo0)*f0));if(r!=null)return r}const a=Math.min(la0,la1),b=Math.max(la0,la1),c=Math.min(lo0,lo1),d=Math.max(lo0,lo1);let G=null;
  for(const g of DEM.grids){const y0=(a-g.lat0)/g.dlat,y1=(b-g.lat0)/g.dlat,x0=(c-g.lon0)/g.dlon,x1=(d-g.lon0)/g.dlon;if(y1<0||x1<0||y0>g.ny-1||x0>g.nx-1)continue;
    if(g.mx||y0<0||x0<0||y1>g.ny-1||x1>g.nx-1)return null;G=g;break}
  if(!G)return null;const g=G,z=g.z,fy0=(la0-g.lat0)/g.dlat,fx0=(lo0-g.lon0)/g.dlon,dy=(la1-la0)/g.dlat,dx=(lo1-lo0)/g.dlon;
  let iy=Math.min(fy0|0,g.ny-2),ix=Math.min(fx0|0,g.nx-2);const iy1=Math.min(((la1-g.lat0)/g.dlat)|0,g.ny-2),ix1=Math.min(((lo1-g.lon0)/g.dlon)|0,g.nx-2);
  const sy=dy>0?1:-1,sx=dx>0?1:-1,tdy=dy?Math.abs(1/dy):Infinity,tdx=dx?Math.abs(1/dx):Infinity;
  let ty=dy?((dy>0?Math.floor(fy0)+1-fy0:fy0-Math.floor(fy0))*tdy):Infinity,tx=dx?((dx>0?Math.floor(fx0)+1-fx0:fx0-Math.floor(fx0))*tdx):Infinity,t=0;
  /* erste und letzte Zelle sind die der Rechenpunkte – dort prüft der Aufrufer schon (terr4 am Punkt) */
  for(let it=0;it<100000;it++){if(iy===iy1&&ix===ix1)return true;
    if(it>0){const k=iy*g.nx+ix,p=z[k],q=z[k+1],r=z[k+g.nx],u=z[k+g.nx+1];if(p<-900||q<-900||r<-900||u<-900)return null;
      if(fn(Math.max(p,q,r,u),t,la0+(la1-la0)*t,lo0+(lo1-lo0)*t)===false)return false}
    if(tx<ty){t=tx;tx+=tdx;ix=Math.max(0,Math.min(ix+sx,g.nx-2))}else{t=ty;ty+=tdy;iy=Math.max(0,Math.min(iy+sy,g.ny-2))}if(t>1)return true}
  return null}

/* wie segCells4, aber mit den Zellen der Rechenpunkte und dem Anteil f0…f1 je Zelle (Startphase Eco) */
function segCells4All(la0,lo0,la1,lo1,cb){if(fcOn()){const r=fcSeg(la0,lo0,la1,lo1,(T,M,f0,f1)=>cb(T,f0,f1));if(r!=null)return r}const a=Math.min(la0,la1),b=Math.max(la0,la1),c=Math.min(lo0,lo1),d=Math.max(lo0,lo1);let G=null;
  for(const g of DEM.grids){const y0=(a-g.lat0)/g.dlat,y1=(b-g.lat0)/g.dlat,x0=(c-g.lon0)/g.dlon,x1=(d-g.lon0)/g.dlon;if(y1<0||x1<0||y0>g.ny-1||x0>g.nx-1)continue;
    if(g.mx||y0<0||x0<0||y1>g.ny-1||x1>g.nx-1)return null;G=g;break}
  if(!G)return null;const g=G,z=g.z,fy0=(la0-g.lat0)/g.dlat,fx0=(lo0-g.lon0)/g.dlon,dy=(la1-la0)/g.dlat,dx=(lo1-lo0)/g.dlon;
  let iy=Math.min(fy0|0,g.ny-2),ix=Math.min(fx0|0,g.nx-2);const iy1=Math.min(((la1-g.lat0)/g.dlat)|0,g.ny-2),ix1=Math.min(((lo1-g.lon0)/g.dlon)|0,g.nx-2);
  const sy=dy>0?1:-1,sx=dx>0?1:-1,tdy=dy?Math.abs(1/dy):Infinity,tdx=dx?Math.abs(1/dx):Infinity;
  let ty=dy?((dy>0?Math.floor(fy0)+1-fy0:fy0-Math.floor(fy0))*tdy):Infinity,tx=dx?((dx>0?Math.floor(fx0)+1-fx0:fx0-Math.floor(fx0))*tdx):Infinity,t=0;
  for(let it=0;it<100000;it++){const last=iy===iy1&&ix===ix1,tn=last?1:Math.min(1,tx,ty),k=iy*g.nx+ix,p=z[k],q=z[k+1],r=z[k+g.nx],u=z[k+g.nx+1];if(p<-900||q<-900||r<-900||u<-900)return null;
    if(cb(Math.max(p,q,r,u),t,tn)===false)return false;if(last||t>=1)return true;
    if(tx<ty){t=tx;tx+=tdx;ix=Math.max(0,Math.min(ix+sx,g.nx-2))}else{t=ty;ty+=tdy;iy=Math.max(0,Math.min(iy+sy,g.ny-2))}}
  return null}

/* ---------- Italien / flaches Gelände ---------- */
const CREST=[[6.62,45.12],[6.80,45.82],[7.17,45.87],[7.66,45.98],[7.87,45.94],[8.03,46.10],[8.15,46.25],[8.38,46.46],[8.47,46.30],[8.60,46.12],[8.85,46.07],[9.03,45.83],[9.12,46.04],[9.25,46.45],[9.33,46.50],[9.60,46.30],[9.90,46.38],[10.05,46.25],[10.13,46.42],[10.45,46.55],[10.47,46.86],[10.73,46.79],[11.10,46.91],[11.32,46.98],[11.51,47.00],[11.75,47.03],[12.04,47.09],[12.21,47.07],[12.30,46.90],[12.37,46.74],[12.72,46.63],[12.94,46.60],[13.28,46.56],[13.71,46.52]];
const TICINO=[[8.38,46.46],[8.47,46.25],[8.60,46.12],[8.72,46.10],[8.85,46.07],[8.78,45.99],[8.90,45.83],[9.04,45.82],[9.09,45.90],[9.02,45.96],[9.12,46.04],[9.08,46.12],[9.25,46.23],[9.16,46.30],[9.25,46.45],[9.0,46.62],[8.5,46.55]];
function crestLat(lon){const Bd=CREST;if(lon<Bd[0][0]||lon>Bd[Bd.length-1][0])return null;for(let i=1;i<Bd.length;i++)if(lon<=Bd[i][0]){const a=Bd[i-1],b=Bd[i],w=(lon-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*w}return null}
const isIt=(lat,lon)=>{const b=crestLat(lon);return b!=null&&lat<b&&!pip(TICINO,lat,lon)};
/* Maske "flaches Gelände in Italien" + Abstandsfeld (km; innerhalb negativ = Tiefe in der Ebene) */
function buildPlain(o){const side=o.side||isIt;/* E5: o.side(lat,lon) = Zielseite des Gebirges; Standard Alpen (Italien südlich des Kamms) */
  const g={lat0:o.lat0,lon0:o.lon0,dlat:0.04,dlon:0.06};g.ny=Math.round((o.lat1-o.lat0)/g.dlat)+1;g.nx=Math.round((o.lon1-o.lon0)/g.dlon)+1;
  const flat=new Uint8Array(g.ny*g.nx),lakes=o.lakes||[];
  /* Seen, die in Natural Earth fehlen (Lago Maggiore Südteil, Varese/Comabbio/Monate, Viverone, Candia, Orta): grobe Sperrkästen */
  const LB=[[45.70,46.02,8.46,8.74],[45.74,45.86,8.62,8.80],[45.39,45.45,8.00,8.07],[45.31,45.34,7.89,7.93],[45.74,45.88,8.36,8.44]];
  const inLake=(la,lo)=>LB.some(b=>la>=b[0]&&la<=b[1]&&lo>=b[2]&&lo<=b[3])||lakes.some(l=>la>=l.b[0]&&la<=l.b[1]&&lo>=l.b[2]&&lo<=l.b[3]&&pip(l.q,la,lo));
  for(let y=0;y<g.ny;y++)for(let x=0;x<g.nx;x++){
    const la=g.lat0+y*g.dlat,lo=g.lon0+x*g.dlon,e=elev(la,lo,false);if(e==null||e>o.maxElev||!side(la,lo)||inLake(la,lo))continue;
    let ok=true;for(const dy of[-0.05,0,0.05])for(const dx of[-0.07,0,0.07]){const v=elev(la+dy,lo+dx,false);if(v==null||v>o.maxElev+100||e-v>120)ok=false}
    if(ok)flat[y*g.nx+x]=1;
  }
  /* Abstand zur nächsten Zelle der anderen Art: Zellen je Zeile; Zeilen, deren Breitenabstand allein schon grösser ist als das bisherige Minimum,
     können nichts Kleineres liefern (hypot ≥ |Δlat|) und werden übersprungen – gleiches Minimum, viel weniger Rechnung (Rechenzeit Alpen, 16.12.) */
  let nF=0;const RF=[],RN=[];for(let y=0;y<g.ny;y++){const a=[],b=[];for(let x=0;x<g.nx;x++)(flat[y*g.nx+x]?(nF++,a):b).push(g.lon0+x*g.dlon);RF.push(a);RN.push(b)}
  const D=new Float32Array(g.ny*g.nx),SAFE=1+1e-9;
  for(let y=0;y<g.ny;y++)for(let x=0;x<g.nx;x++){const la=g.lat0+y*g.dlat,lo=g.lon0+x*g.dlon,k=Math.cos(la*R),rows=flat[y*g.nx+x]?RN:RF;let m=1e9;
    for(let s=0;;s++){let any=false;for(const yy of s?[y-s,y+s]:[y]){if(yy<0||yy>=g.ny)continue;const dy=(g.lat0+yy*g.dlat)-la;if(Math.abs(dy)>m*SAFE)continue;any=true;
        for(const plo of rows[yy]){const d=Math.hypot(dy,(plo-lo)*k);if(d<m)m=d}}
      if(!any||(y-s<=0&&y+s>=g.ny-1))break}
    D[y*g.nx+x]=flat[y*g.nx+x]?-Math.min(m*111.32,25):Math.min(m*111.32,999)}
  g.flat=flat;g.D=D;g.n=nF;g.box=[o.lat0,o.lat1,o.lon0,o.lon1];
  return plainFns(g);
}
/* Abfragen auf der Flachland-Maske (auch im Rechen-Helfer alpw.js aus den übertragenen Feldern neu gebaut) */
function plainFns(g){const flat=g.flat,D=g.D,b=g.box;
  g.isFlat=(la,lo)=>{const y=Math.round((la-g.lat0)/g.dlat),x=Math.round((lo-g.lon0)/g.dlon);return y>=0&&x>=0&&y<g.ny&&x<g.nx&&flat[y*g.nx+x]===1};
  g.d=(la,lo)=>{const y=clamp(Math.round((la-g.lat0)/g.dlat),0,g.ny-1),x=clamp(Math.round((lo-g.lon0)/g.dlon),0,g.nx-1);return D[y*g.nx+x]};
  g.inside=(la,lo)=>la>=b[0]&&la<=b[1]&&lo>=b[2]&&lo<=b[3];
  return g;
}

/* ---------- Luftraum ---------- */
const CATS=[['A','Klasse A (TMA/CTA Mailand) – liegt über der ganzen Ebene, Standard: ignorieren','off'],['P','Verbotszonen (P)','hard'],['MIL','Malpensa / Linate / Bergamo (CTR, ATZ) – einzeln unten einstellbar','hard'],['CTR','übrige Kontrollzonen & ATZ (Freigabe nötig)','warn'],['TMA','TMA/CTA Klasse C/D (Freigabe nötig)','warn'],['R','Beschränkungszonen / TSA / TRA','warn'],['MATZ','militärische Flugplatzzonen','warn'],['Q','Gefahrenzonen (zeitweise aktiv)','off'],['E','Klasse E (Funk/Transponder)','off']];
/* Grosse Flughäfen Norditaliens einzeln einstellbar (Kontrollzone / ATZ): Schlüssel AP_<IATA> in cat; ohne Eintrag gilt die Kategorie */
const APS=[['MXP','Mailand Malpensa',/MALPENSA/i,'hard'],['LIN','Mailand Linate',/LINATE/i,'hard'],['BGY','Bergamo Orio al Serio',/BERGAMO|ORIO AL SERIO/i,'hard'],['TRN','Turin Caselle',/TORINO|CASELLE/i,'warn'],['VRN','Verona Villafranca',/VERONA|VILLAFRANCA/i,'warn'],
  ['VBS','Brescia Montichiari',/BRESCIA|MONTICHIARI/i,'warn'],['VCE','Venedig Tessera',/VENEZIA|TESSERA/i,'warn'],['TSF','Treviso',/TREVISO/i,'warn'],['TRS','Triest Ronchi',/TRIESTE|RONCHI/i,'warn'],['AVB','Aviano (Militär)',/AVIANO/i,'warn'],['BLQ','Bologna',/BOLOGNA/i,'warn'],['GOA','Genua',/GENOVA/i,'warn'],['PMF','Parma',/PARMA/i,'warn'],['CUF','Cuneo',/CUNEO/i,'warn']];
const apOf=z=>{if(!z||!(z.k==='MIL'||z.k==='CTR'))return null;for(const a of APS)if(a[2].test(z.n||''))return a[0];return null};
/* ---------- DABS: aktive Sperrgebiete der Schweiz (Auftrag David 26.12.2026) ----------
   LS-R- und LS-D-Gebiete gelten nur, wenn das Tagesbulletin (dabs.json, tools/dabs.js) sie zur Zeit der Durchfahrt als aktiv nennt.
   dabsState(z,t): true = aktiv laut DABS, false = nicht aktiv (Bulletin für diesen Tag vollständig gelesen und Gebiet zu dieser Zeit nicht genannt),
   null = unbekannt (Bulletin noch nicht erschienen oder nicht vollständig lesbar) – dann bleibt das Gebiet wie bisher in der Prüfung; undefined = keine DABS-Zone.
   Segelflugzonen (LSRGS) sind ohne Nennung nicht «aus»: sie fallen nur weg, wenn das DABS sie als DEACTIVATED nennt.
   Je Gebiet ein gemeinsames Objekt {a,w,off,k}: später geladene Bulletins wirken auch in schon gebauten Zonenlisten; die Rechen-Helfer bekommen eine Kopie. */
const DBS={reg:new Map(),k:[],days:{},temp:[],items:[],cb:[],n:0};
const dabsKey=z=>{if(!z||(z.k!=='R'&&z.k!=='Q')||(z.cc&&z.cc!=='CH'))return'';const m=/^LS-?([RD])-?((?:GS)?\d+[A-Z]?)(?=\s|$)/.exec(z.n||'');return m?'LS'+m[1]+m[2]:''};
const dabsReg=a=>{let r=DBS.reg.get(a);if(!r)DBS.reg.set(a,r={a,w:[],off:[],k:DBS.k});return r};
const dabsRef=z=>{if(!z)return null;if(z._d)return z._d;const a=dabsKey(z);return a?dabsReg(a):null};
const dabsIn=(L,t)=>{for(const x of L)if(t>=x[0]&&t<=x[1])return true;return false};
function dabsState(z,t){const r=dabsRef(z);if(!r)return undefined;if(t==null||!isFinite(t))return null;if(dabsIn(r.w,t))return true;
  if(r.tmp)return false;if(/^LSRGS/.test(r.a))return dabsIn(r.off,t)?false:null;return dabsIn(r.k,t)?false:null}
const dabsOff=(z,t)=>dabsState(z,t)===false;
/* Hinweis für Listen: {on:true|null, txt}; null, wenn die Zone nichts mit dem DABS zu tun hat. t0…t1 = Durchfahrt */
function dabsNote(z,t0,t1){const r=dabsRef(z);if(!r)return null;const w=r.w.filter(x=>x[1]>=t0&&x[0]<=(t1==null?t0:t1));
  if(w.length)return{on:true,txt:'aktiv laut DABS '+w.map(x=>zhm(x[0])+'–'+zhm(x[1])).join(', ')};if(/^LSRGS/.test(r.a))return null;return{on:null,txt:'Aktivierung noch offen (DABS für diesen Tag fehlt)'}}
/* Bulletins übernehmen: je Tag die neuste Ausgabe. Nur Dateien im neuen Format (f:2) mit voll:true gelten als vollständig. */
function dabsSet(files){const by={};for(const j of files||[]){if(!j||!Array.isArray(j.items)||!j.date)continue;const o=by[j.date];if(!o||(+j.version||0)>(+o.version||0)||((+j.version||0)===(+o.version||0)&&String(j.stand)>String(o.stand)))by[j.date]=j}
  for(const r of DBS.reg.values()){r.w.length=0;r.off.length=0}DBS.k.length=0;DBS.days={};DBS.temp=[];DBS.items=[];
  for(const d of Object.keys(by).sort()){const j=by[d],t0=Date.parse(d+'T00:00:00Z'),voll=j.f===2&&j.voll===true;DBS.days[d]={version:j.version,stand:j.stand,voll};if(voll)DBS.k.push([t0,t0+864e5]);
    for(const it of j.items){const f=Date.parse(it.from),e=Date.parse(it.to);if(!(e>f))continue;DBS.items.push(it);if(it.a){const r=dabsReg(it.a);(it.aus?r.off:r.w).push([f,e]);continue}
      if(it.aus||!(it.r<100))continue;const tx=it.txt||'',k=/R-AREA|PROHIBITED/.test(tx)?'R':/D-AREA|FRNG|FIRING/.test(tx)?'Q':/\b(?:TMA|CTR)\b[^.]*\bACT/.test(tx)?'TMA':null;if(!k)continue;
      /* zeitweiliges Gebiet ohne Eintrag in den Luftraumdaten: Umriss aus der Meldung, sonst Kreis um den Mittelpunkt */
      let z=DBS.temp.find(q=>q._d.a==='#'+it.id);if(z){z._d.w.push([f,e]);continue}
      const pts=it.p&&it.p.length>=3?it.p.slice():Array.from({length:36},(_,i)=>{const w=i*10*R;return[+(it.lon+it.r/111.32/Math.cos(it.lat*R)*Math.sin(w)).toFixed(4),+(it.lat+it.r/110.57*Math.cos(w)).toFixed(4)]});
      const la=pts.map(p=>p[1]),lo=pts.map(p=>p[0]),g=(q,hi)=>q&&q.m!=null?q:hi?{m:99999}:{m:0,agl:true},l=g(it.lo),h=g(it.hi,true),nm=(/(?:TEMPO\s+)?[RD]-AREA\s+(?!ESTABLISHED|ACT)([A-Z0-9/-]+(?:\s(?!ESTABLISHED|ACT|DUE|WI)[A-Z0-9/-]+)?)/.exec(tx)||[])[1]||(/^([A-Z-]+ (?:TEMPO )?(?:MIL )?(?:TMA|CTR)(?: SECT \d+)?)/.exec(tx)||[])[1]||it.id;
      DBS.temp.push({n:nm+' (DABS '+it.id+')',cl:'UNC',ty:k==='R'?'TEMPO R':k==='Q'?'TEMPO D':'TMA',k,f:l.m,c:h.m,fa:l.agl?1:0,ca:h.agl?1:0,fl:(l.fl?1:0)|(h.fl?2:0),cc:'CH',b:[Math.min(...la),Math.max(...la),Math.min(...lo),Math.max(...lo)],pts,_d:{a:'#'+it.id,tmp:1,w:[[f,e]],off:[],k:[]}})}}
  DBS.n++;for(const f of DBS.cb)try{f()}catch(e){}}
const dabsTemp=()=>DBS.temp,dabsOn=f=>DBS.cb.push(f),dabsAdd=zs=>DBS.temp.length&&zs&&!zs.some(z=>z._d&&z._d.tmp)?zs.concat(DBS.temp):zs;
function prepZones(zones,cat,margin,ceil){
  const out=[];zones=dabsAdd(zones);
  for(const z of zones){const ap=apOf(z),dr=dabsRef(z);let sev=(ap&&cat['AP_'+ap])||cat[z.k]||'off',dq=0;if(sev==='off'){if(!dr||/^LSRGS/.test(dr.a))continue;sev='warn';dq=1}/* laut DABS aktive Gebiete zählen auch, wenn die Kategorie sonst ausgeschaltet ist */if(z.f-(zFl(z,false)!=null?FL_SKIP:0)>=ceil&&!z.fa)continue;
    const dl=margin/111.32,dn=margin/(111.32*Math.cos(46*R));out.push(Object.assign({},z,{sev,bi:[z.b[0]-dl,z.b[1]+dl,z.b[2]-dn,z.b[3]+dn],_flf:zFl(z,false),_flc:zFl(z,true)},dr?{_d:dr,_dq:dq}:null))}
  return out;
}
/* Zone zu dieser Zeit ohne Belang: laut DABS nicht aktiv, oder ausgeschaltete Kategorie und nicht als aktiv bestätigt */
const zOff=(z,t)=>{const s=dabsState(z,t);return s===false||(!!z._dq&&s!==true)};
function buildIndex(zs){const m=new Map();for(const z of zs){const b=z.bi;for(let a=Math.floor(b[0]*4);a<=Math.floor(b[1]*4);a++)for(let o=Math.floor(b[2]*4);o<=Math.floor(b[3]*4);o++){const k=a*100000+o;let l=m.get(k);if(!l){l=[];m.set(k,l)}l.push(z)}}return m}
const EMPTY=[];
const zonesAt=(idx,lat,lon)=>idx.get(Math.floor(lat*4)*100000+Math.floor(lon*4))||EMPTY;
/* Rechenzeit (Alpen, 16.12.): Punkt-in-Polygon für Lufträume über ein Raster je Polygon (bei Bedarf gefüllt, bleibt für die Sitzung).
   Eine Rasterzelle (um PG_EPS vergrössert), die keine Polygonkante berührt, liegt ganz innen oder ganz aussen – dort gilt das Ergebnis von pip()
   für die Zellmitte. Zellen mit Kante: wie bisher pip(). Ausserhalb der Polygon-Box ist pip() immer false (gerade Zahl von Kreuzungen).
   Ergebnis wie pip(), nur schneller. */
const PG=typeof WeakMap!=='undefined'?new WeakMap():null,PG_EPS=1e-7,PG_N=40;
function pgGrid(p){let G=PG.get(p);if(G)return G;let y0=1e9,y1=-1e9,x0=1e9,x1=-1e9;for(const q of p){if(q[1]<y0)y0=q[1];if(q[1]>y1)y1=q[1];if(q[0]<x0)x0=q[0];if(q[0]>x1)x1=q[0]}
  const cy=Math.max((y1-y0)/PG_N,0.004),cx=Math.max((x1-x0)/PG_N,0.006),ny=Math.max(1,Math.ceil((y1-y0)/cy)),nx=Math.max(1,Math.ceil((x1-x0)/cx));
  G={y0,y1,x0,x1,cy,cx,ny,nx,c:new Uint8Array(ny*nx)};PG.set(p,G);return G}
/* berührt die Strecke (ax,ay)-(bx,by) das Rechteck? (im Zweifel ja) */
function pgHit(ax,ay,bx,by,X0,Y0,X1,Y1){if(Math.max(ax,bx)<X0||Math.min(ax,bx)>X1||Math.max(ay,by)<Y0||Math.min(ay,by)>Y1)return false;
  const dx=bx-ax,dy=by-ay,s=(x,y)=>dx*(y-ay)-dy*(x-ax),a=s(X0,Y0),b=s(X1,Y0),c=s(X0,Y1),d=s(X1,Y1),e=1e-12;
  return!((a>e&&b>e&&c>e&&d>e)||(a<-e&&b<-e&&c<-e&&d<-e))}
function pipZ(p,lat,lon){if(!PG||p.length<8)return pip(p,lat,lon);const G=pgGrid(p);
  if(lat<G.y0||lat>G.y1||lon<G.x0-PG_EPS||lon>G.x1+PG_EPS)return false;
  const iy=Math.min(G.ny-1,Math.max(0,Math.floor((lat-G.y0)/G.cy))),ix=Math.min(G.nx-1,Math.max(0,Math.floor((lon-G.x0)/G.cx))),k=iy*G.nx+ix;let st=G.c[k];
  if(!st){const Y0=G.y0+iy*G.cy-PG_EPS,Y1=G.y0+(iy+1)*G.cy+PG_EPS,X0=G.x0+ix*G.cx-PG_EPS,X1=G.x0+(ix+1)*G.cx+PG_EPS;st=0;
    for(let i=0,j=p.length-1;i<p.length;j=i++)if(pgHit(p[j][0],p[j][1],p[i][0],p[i][1],X0,Y0,X1,Y1)){st=3;break}
    if(!st)st=pip(p,(Y0+Y1)/2,(X0+X1)/2)?2:1;G.c[k]=st}
  return st===3?pip(p,lat,lon):st===2}
function inZ(z,lat,lon,m){
  if(lat<z.bi[0]||lat>z.bi[1]||lon<z.bi[2]||lon>z.bi[3])return false;
  if(pipZ(z.pts,lat,lon))return true;if(!(m>0))return false;
  const dl=m/111.32,dn=m/(111.32*Math.cos(lat*R)),q=0.707;
  return pipZ(z.pts,lat+dl,lon)||pipZ(z.pts,lat-dl,lon)||pipZ(z.pts,lat,lon+dn)||pipZ(z.pts,lat,lon-dn)||pipZ(z.pts,lat+dl*q,lon+dn*q)||pipZ(z.pts,lat+dl*q,lon-dn*q)||pipZ(z.pts,lat-dl*q,lon+dn*q)||pipZ(z.pts,lat-dl*q,lon-dn*q);
}
/* ---------- Luftraumgrenzen in Flugflächen (C-01, Entscheid David 17.12.2026) ----------
   Eine Flugfläche ist eine Druckfläche (Standarddruck 1013,25 hPa), keine feste Höhe. Bei tiefem Druck und Kälte liegt sie bis ≈ 300 m tiefer als nach Normatmosphäre.
   - Mit Modell: Höhe der Druckfläche p(FL) am Ort und zur Zeit aus den Druckflächen des Windfelds (F.gp), dazu 100 m Sicherheitsmarge in die ungünstige Richtung
     (FL-Untergrenze gilt 100 m tiefer, FL-Obergrenze 100 m höher).
   - Ohne Modelldruck (kein Feld, keine Zeit, Druckfläche ausserhalb der Modellflächen): KONSERVATIVER ERSATZ Normatmosphäre −300 m (Untergrenze) / +300 m (Obergrenze).
   - Kennzeichen: neue Luftraumdaten (oa.js, ab 17.12.2026) tragen je Zone fl = Bitmaske (1 = Untergrenze FL, 2 = Obergrenze FL, 0 = keine).
     Alte Daten ohne fl: eine Grenze über Meer, die genau einer Flugfläche entspricht (round(n·30,48 m)) und nicht unter der Übergangshöhe des Landes liegt
     (CH 7000 ft, DE 5000 ft, sonst vorsichtig 3000 ft), KANN eine FL sein – dann gilt die ungünstigere von Meereshöhe und FL-Rechnung. */
const FL_SKIP=700/* m: so weit kann eine FL-Grenze samt Marge höchstens von der Normatmosphäre abweichen (QNH 950 hPa und −25 K ≈ −600 m) */,FL_M=30.48,FL_TA={CH:7000,DE:5000},FL_DEF_TA=3000,FL_MG=100,FL_ISA_MG=300;
const FLP=new Map(),flP=fl=>{let v=FLP.get(fl);if(v===undefined){v=1013.25*Math.pow(1-2.25577e-5*fl*100*0.3048,5.25588);FLP.set(fl,v)}return v};
/* Höhe (m MSL) der Druckfläche p (hPa) am Ort/Zeit aus F.gp (oder F = Funktion (p,lat,lon,t) → m, z. B. Wetter entlang der Fahrt); null ohne Daten oder weiter als 1000 m ausserhalb der Modellflächen */
function presZ(F,lat,lon,t,p){if(typeof F==='function'){const v=F(p,lat,lon,t);return v!=null&&isFinite(v)?v:null}if(!F||t==null||!(p>0))return null;if(F.blend)F=F.blend[0].F;if(!F||!F.gp||!F.gpl)return null;
  if(t<F.t0-3600000||t>F.t0+(F.nh-1)*3600000+3600000)return null;
  const ny=F.lats.length,nx=F.lons.length;
  const fy=ny>1?clamp((lat-F.lats[0])/(F.lats[1]-F.lats[0]),0,ny-1.001):0,iy=fy|0,wy=fy-iy;
  const fx=nx>1?clamp((lon-F.lons[0])/(F.lons[1]-F.lons[0]),0,nx-1.001):0,ix=fx|0,wx=fx-ix;
  const fh=clamp((t-F.t0)/3600000,0,F.nh-1.001),ih=fh|0,wh=fh-ih,y1=Math.min(iy+1,ny-1),x1=Math.min(ix+1,nx-1),h1=Math.min(ih+1,F.nh-1);
  const A=presSlice(F,p,ih),Bq=presSlice(F,p,h1),k00=iy*nx+ix,k01=iy*nx+x1,k10=y1*nx+ix,k11=y1*nx+x1;
  const a=(A[k00]*(1-wx)+A[k01]*wx)*(1-wy)+(A[k10]*(1-wx)+A[k11]*wx)*wy,b=(Bq[k00]*(1-wx)+Bq[k01]*wx)*(1-wy)+(Bq[k10]*(1-wx)+Bq[k11]*wx)*wy,z=a*(1-wh)+b*wh;
  return z===z?z:null}
/* Höhe der Druckfläche p je Rasterpunkt zu einer Stunde (NaN = keine Daten), einmal je Feld, Druck und Stunde gerechnet (Rechenzeit Alpen) */
function presSlice(F,p,ih){const C=F._ps||(F._ps=new Map()),key=p*1000+ih;let S=C.get(key);if(S)return S;
  const P=F.gpl,np=P.length,lp=Math.log(p),ny=F.lats.length,nx=F.lons.length;S=new Float32Array(ny*nx).fill(NaN);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const row=F.gp[y],gb=row&&row[x];if(!gb)continue;const o=ih*np;let lo=-1,hi=-1;/* P absteigend (Druck), Höhe aufsteigend */
    for(let j=0;j<np;j++){if(!isFinite(gb[o+j]))continue;if(P[j]>=p)lo=j;else if(hi<0)hi=j}
    let j0,j1;if(lo>=0&&hi>=0){j0=lo;j1=hi}else{const v=[];for(let j=0;j<np;j++)if(isFinite(gb[o+j]))v.push(j);if(v.length<2)continue;if(lo<0){j0=v[0];j1=v[1]}else{j0=v[v.length-2];j1=v[v.length-1]}}
    const l0=Math.log(P[j0]),l1=Math.log(P[j1]),zz=gb[o+j0]+(gb[o+j1]-gb[o+j0])*(lp-l0)/((l1-l0)||1e-9);
    if(lo<0&&zz<gb[o+j0]-1000||hi<0&&zz>gb[o+j1]+1000)continue;S[y*nx+x]=zz}
  if(C.size>4000)C.clear();C.set(key,S);return S}
/* Druckspalte eines Wetterpunkts (geparster Open-Meteo-Punkt mit geopotential_height_<p>hPa): (p,lat,lon,t) → m MSL zur nächsten Stunde; null ohne Druckflächen */
function siteP(S){if(!S||!S.h||!S.t||!S.t.length)return null;const ps=PL_PROF.concat(PL_MB,PL_ALP).filter((q,i,A)=>A.indexOf(q)===i&&S.h['geopotential_height_'+q+'hPa']).sort((a,b)=>b-a);if(ps.length<2)return null;
  return(p,lat,lon,t)=>{const i=clamp(Math.round((t-S.t[0])/3600000),0,S.t.length-1),L=[];for(const q of ps){const v=S.h['geopotential_height_'+q+'hPa'][i];if(v!=null&&isFinite(v))L.push([q,v])}if(L.length<2)return null;
    let j=0;while(j<L.length-2&&L[j+1][0]>=p)j++;const a=L[j],b=L[j+1],z=a[1]+(b[1]-a[1])*(Math.log(p)-Math.log(a[0]))/(Math.log(b[0])-Math.log(a[0]));
    return z<L[0][1]-1000||z>L[L.length-1][1]+1000?null:z}}
/* FL-Nummer der Grenze (hi=false Untergrenze, true Obergrenze) oder null; .amb = alte Daten, nur vielleicht FL */
function zFl(z,hi){const k=hi?'_flc':'_flf';if(z[k]!==undefined)return z[k];let r=null;const v=hi?z.c:z.f,agl=hi?z.ca:z.fa;
  if(!agl&&v>0&&v<90000){const n=Math.round(v/FL_M);if(z.fl!=null){if(z.fl&(hi?2:1))r=n}
    else if(Math.round(n*FL_M)===v&&n*100>=(FL_TA[z.cc]||FL_DEF_TA))r=-n}/* negativ = nur vielleicht FL (alte Daten) */
  try{z[k]=r}catch(e){}return r}
/* geometrische Grenze (m MSL) mit Marge; ground für AGL-Grenzen; F,t optional (ohne: Normatmosphäre ±300 m) */
function zLim(z,hi,ground,F,lat,lon,t){const v=hi?z.c:z.f;if(hi?z.ca:z.fa)return ground+v;const n=zFl(z,hi);if(n==null)return v;
  return zLimP(v,hi,n,presZ(F,lat,lon,t,flP(Math.abs(n))))}
function zLimP(v,hi,n,pz){const fl=Math.abs(n),g=pz!=null?pz+(hi?FL_MG:-FL_MG):Math.round(fl*FL_M)+(hi?FL_ISA_MG:-FL_ISA_MG);
  return n<0?(hi?Math.max(v,g):Math.min(v,g)):g}
/* Rechenzeit: je zoneHit-Aufruf (fester Ort und Zeit) jede Flugfläche nur einmal über den Modelldruck (ohne Speicheranlage je Aufruf) */
const ZMK=new Int32Array(64),ZMV=new Float64Array(64);let ZMN=0;
function flZm(F,lat,lon,t,fl){for(let i=0;i<ZMN;i++)if(ZMK[i]===fl){const v=ZMV[i];return v===v?v:null}const v=presZ(F,lat,lon,t,flP(fl));if(ZMN<64){ZMK[ZMN]=fl;ZMV[ZMN++]=v==null?NaN:v}return v}
/* Anzeige einer Grenze: «FL95 (heute ≈ 2'780 m / 9'120 ft)»; null, wenn keine FL (dann zeigt der Aufrufer wie bisher). F,t optional. */
function zLimFl(z,hi,F,lat,lon,t){const n=zFl(z,hi);if(n==null)return null;const fl=Math.abs(n),pz=presZ(F,lat,lon,t,flP(fl)),q=x=>String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g,"'");
  return(n<0?'FL'+fl+'?':'FL'+fl)+(pz!=null?' (heute ≈ '+q(pz)+' m / '+q(Math.round(pz/0.3048/10)*10)+' ft)':'')}
/* Zonen, die die Höhenspanne lo..hi am Ort schneiden: {hard:Zone|null, warn:[Zonen]}; Puffer nur für harte Zonen.
   F,t (optional): Windfeld und Zeit für FL-Grenzen (ohne: Normatmosphäre ±300 m). */
const NOHIT=Object.freeze({hard:null,warn:EMPTY});/* gemeinsames Ergebnis «nichts getroffen» – nur lesen */
function zoneHit(idx,lat,lon,lo,hi,ground,margin,F,t){
  const zl=zonesAt(idx,lat,lon);if(zl===EMPTY)return NOHIT;let hard=null,warn=EMPTY;ZMN=0;
  for(let zi=0;zi<zl.length;zi++){const z=zl[zi],bi=z.bi;/* Rechenzeit (31.12.2026): zuerst das Rechteck der Zone – dieselbe Prüfung, mit der inZ ohnehin beginnt */if(lat<bi[0]||lat>bi[1]||lon<bi[2]||lon>bi[3])continue;if(z._d&&zOff(z,t))continue;let fl=z.fa?ground+z.f:z.f,ch=z.ca?ground+z.c:z.c;let nf=z._flf,nc=z._flc;if(nf===undefined)nf=zFl(z,false);if(nc===undefined)nc=zFl(z,true);
    /* die genaue FL-Höhe nur, wo sie über Treffer oder Nicht-Treffer entscheidet: liegt die Spanne mehr als 500 m von der Normatmosphären-Grenze weg, ist das Ergebnis klar */
    if(nf!=null){if(hi<fl-FL_SKIP)continue;if(hi<=fl+FL_SKIP)fl=zLimP(z.f,false,nf,flZm(F,lat,lon,t,nf<0?-nf:nf))}
    if(nc!=null){if(lo>ch+FL_SKIP)continue;if(lo>=ch-FL_SKIP)ch=zLimP(z.c,true,nc,flZm(F,lat,lon,t,nc<0?-nc:nc))}
    if(hi<fl||lo>ch)continue;
    if(z.sev==='hard'){if(inZ(z,lat,lon,margin)){hard=z;break}}else if(inZ(z,lat,lon,0)){if(warn===EMPTY)warn=[];warn.push(z)}}
  return hard===null&&warn===EMPTY?NOHIT:{hard,warn};
}

/* ---------- Alpenüberquerung: Strahlsuche über die Höhenwahl ----------
   o: {F, lat, lon, elev, t0, maxH, ceil, clr, margin, desc (m/s), sun:{set}, sunBuf (min), K, plain, idx}
   Schritt 10 min; Höhenänderung je Schritt −900…+900 m (±1,5 m/s). */
function descend(o,n){
  const step=300,drop=o.desc*step;let lat=n.lat,lon=n.lon,alt=n.alt,t=n.t;const pts=[],warn=new Set();let why='';
  for(let k=0;k<80;k++){
    const g0=elev(lat,lon,false);if(g0==null){why='Abstieg ausserhalb der Geländedaten';break}
    let na=alt-drop,frac=1;
    const w=windF(o.F,lat,lon,Math.max(g0,alt-drop/2),t),p=advance(lat,lon,w[0],w[1],step),g1=elev(p[0],p[1],false);
    if(g1==null){why='Abstieg ausserhalb der Geländedaten';break}
    if(na<=g1){frac=clamp((alt-g1)/((alt-g1)+(g1-na)||1),0.05,1);na=g1}
    const q=frac<1?advance(lat,lon,w[0],w[1],step*frac):p,g=frac<1?(elev(q[0],q[1],false)||g1):g1;if(frac<1)na=g;
    /* R-05: Gelände zwischen den 5-min-Punkten (25 m Toleranz für das geglättete Modellgelände beim Aufsetzen) */
    if(segSamples(lat,lon,q[0],q[1]).some(s=>{const gs=elev(s[0],s[1],false);return gs!=null&&alt+(na-alt)*s[2]<gs-25})){why='Abstieg trifft Gelände (Grat oder Hang zwischen zwei Rechenpunkten)';lat=q[0];lon=q[1];break}
    const hit=zoneHit(o.idx,q[0],q[1],na,alt,g,o.margin,o.F,t+step*1000*frac);
    if(hit.hard){why='Abstieg durch '+hit.hard.n;lat=q[0];lon=q[1];break}
    hit.warn.forEach(z=>warn.add(z.n));
    lat=q[0];lon=q[1];t+=step*1000*frac;alt=na;
    pts.push({lat,lon,alt,t,desc:true});
    if(frac<1||alt<=g+1)break;
  }
  const e=pts.length?pts[pts.length-1]:n;let ok=!why;
  if(ok&&!o.plain.isFlat(e.lat,e.lon)){ok=false;why=isIt(e.lat,e.lon)?'Landung nicht in flachem Gelände':'Landung nicht in Italien'}
  return{ok,why,pts,end:e,warn:[...warn],depth:-o.plain.d(e.lat,e.lon)};
}
/* ---------- Vorausschauende Bewertung (Leistungsfahrten) ----------
   potential(): rechnet auf einem groben Raster rückwärts in der Zeit aus, welcher Endwert von jedem Ort zu jeder Zeit noch erreichbar ist,
   wenn man ab dort die Höhen optimal wählt (alle Höhen frei wählbar, ohne Ballast/Gas – also eine optimistische Obergrenze).
   term(lat,lon,t) = Wert, wenn man hier jetzt endet (z. B. Distanz zum Start, wenn Landung möglich), sonst NaN.
   Die Strahlsuche bewertet ihre Fahrten dann nach dem erreichbaren Endwert statt nach der bisher gemachten Strecke –
   Warten in langsamer Schicht und späteres Wechseln in einen starken Wind wird dadurch nicht mehr zu früh gestrichen. */
/* Dieselbe Rechnung in zwei Gangarten (29.12.2026, «Seite reagiert nicht» bei der Gasfahrt über 7 Tage: die Vorausschau blockierte den Bildschirm bis 13 s am Stück):
   potGen ist der eine Rechenweg; potential() lässt ihn am Stück laufen (Rechen-Helfer, Tests, kurze Fälle), potentialA() in Scheiben von ~40 ms mit Pausen für den Bildschirm.
   Ergebnis bitgleich. hooks.enter/leave umrahmen jede Scheibe (z. B. Gelände-Schalter nur während der Rechnung setzen), hooks.stop() bricht ab (wirft). */
function potential(F,o){const g=potGen(F,o);let r=g.next();while(!r.done)r=g.next();return r.value}
async function potentialA(F,o,hooks){const h=hooks||{},g=potGen(F,o);let r;
  for(;;){if(h.stop)h.stop();if(h.enter)h.enter();try{const t=Date.now();do{r=g.next()}while(!r.done&&Date.now()-t<40)}finally{if(h.leave)h.leave()}
    if(r.done)return r.value;await new Promise(z=>setTimeout(z,0))}}
function* potGen(F,o){
  const T0=Date.now(),stepMs=o.dtH*3600000,dtS=o.dtH*3600,t0=o.t0,t1=Math.max(t0+stepMs,o.t1),nT=Math.max(2,Math.ceil((t1-t0)/stepMs)+1);
  const la0=F.lats[0],la1=F.lats[F.lats.length-1],lo0=F.lons[0],lo1=F.lons[F.lons.length-1],ry=o.res,rx=o.res/Math.cos((la0+la1)/2*R);
  const ny=Math.max(2,Math.floor((la1-la0)/ry)+1),nx=Math.max(2,Math.floor((lo1-lo0)/rx)+1),N=ny*nx,LA=new Float32Array(N),LO=new Float32Array(N),G=new Float32Array(N);
  for(let y=0;y<ny;y++){for(let x=0;x<nx;x++){const c=y*nx+x;LA[c]=la0+y*ry;LO[c]=lo0+x*rx;G[c]=o.ground?(o.ground(LA[c],LO[c])||0):0}if((y&15)===15)yield}
  const V=[];for(let k=0;k<nT;k++)V.push(new Float32Array(N).fill(NaN));
  const Q={la0,lo0,ry,rx,ny,nx},ip=(A,lat,lon)=>potIp(Q,A,lat,lon);
  for(let k=nT-1;k>=0;k--){const t=t0+k*stepMs,A=V[k],Nx=k<nT-1?V[k+1]:null;
    for(let c=0;c<N;c++){let b=o.term(LA[c],LO[c],t);
      if(Nx)for(const z of o.levels){if(z<G[c])continue;const w=windF(F,LA[c],LO[c],z,t),m=advance(LA[c],LO[c],w[0],w[1],dtS/2),w2=windF(F,m[0],m[1],z,t+stepMs/2),p=advance(LA[c],LO[c],w2[0],w2[1],dtS);if(o.block&&o.block(p[0],p[1]))continue;const v=ip(Nx,p[0],p[1]);if(v===v&&!(v<=b))b=v}
      A[c]=b;if((c&255)===255)yield}}
  return potMk(Object.assign(Q,{ms:Date.now()-T0,nT,N,t0,stepMs,V}));
}
function potIp(Q,A,lat,lon){const la0=Q.la0,lo0=Q.lo0,ry=Q.ry,rx=Q.rx,ny=Q.ny,nx=Q.nx;const fy=(lat-la0)/ry,fx=(lon-lo0)/rx;if(!(fy>=0&&fx>=0&&fy<=ny-1&&fx<=nx-1))return NaN;const y=Math.min(ny-2,Math.floor(fy)),x=Math.min(nx-2,Math.floor(fx)),dy=fy-y,dx=fx-x;
    let s=0,w=0;const q=(v,ww)=>{if(ww>0&&v===v){s+=v*ww;w+=ww}};q(A[y*nx+x],(1-dy)*(1-dx));q(A[y*nx+x+1],(1-dy)*dx);q(A[(y+1)*nx+x],dy*(1-dx));q(A[(y+1)*nx+x+1],dy*dx);return w>0.15?s/w:NaN}
/* Ergebnis von potential() aus seinen Daten Q (auch im Rechen-Helfer alpw.js aus den übertragenen Feldern) */
function potMk(Q){const nT=Q.nT,t0=Q.t0,stepMs=Q.stepMs,V=Q.V;return{ms:Q.ms,nT,N:Q.N,t0,stepMs,Q,at(lat,lon,t){const k=Math.min(nT-1,Math.max(0,Math.ceil((t-t0)/stepMs-0.01)));return potIp(Q,V[k],lat,lon)}}}
/* Vorausschau nach Bedarf (31.12.2026, David: «es muss schneller gerechnet werden … aber nicht deswegen ungenauer»).
   Dieselbe Rechnung wie potGen, Zelle für Zelle bitgleich – aber nur für die Zellen und Zeiten, die eine Fahrt wirklich braucht: der Wert einer Zelle hängt
   nur von den Zellen ab, die der Wind von dort einen Zeitschritt später erreicht. Vom Startplatz aus ist das ein Kegel; der Rest des Rasters (bei der Gasfahrt
   über Europa oft mehr als die Hälfte) wurde bisher mitgerechnet und nie gelesen.
   o wie bei potential(). Statt o.term gehen o.termS(la,lo) (ortsfester Teil, einmal je Zelle gleich beim Anlegen – Land, Insel, Gebirge, Entfernung) und
   o.termT(la,lo,t) (zeitabhängige Sperre: false = jetzt keine Landung, z. B. Nacht). Gelände und ortsfester Teil entstehen sofort (hooks.enter/leave wie bei potentialA),
   die Windkorrektur B.CORR wird beim Anlegen festgehalten – so ist gleichgültig, WANN eine Zelle gerechnet wird.
   at() rechnet Fehlendes nach; warmS(seeds) bzw. warmA(seeds,stop) (in Scheiben von ~40 ms mit Pausen für den Bildschirm) rechnen den Kegel ab den Startpunkten vor;
   fill() rechnet alles (Vergleich mit potential in test/t_potbedarf.mjs). */
function potLazy(F,o,hooks){
  const T0=Date.now(),h=hooks||{},stepMs=o.dtH*3600000,dtS=o.dtH*3600,t0=o.t0,t1=Math.max(t0+stepMs,o.t1),nT=Math.max(2,Math.ceil((t1-t0)/stepMs)+1);
  const la0=F.lats[0],la1=F.lats[F.lats.length-1],lo0=F.lons[0],lo1=F.lons[F.lons.length-1],ry=o.res,rx=o.res/Math.cos((la0+la1)/2*R);
  const ny=Math.max(2,Math.floor((la1-la0)/ry)+1),nx=Math.max(2,Math.floor((lo1-lo0)/rx)+1),N=ny*nx,LA=new Float32Array(N),LO=new Float32Array(N),G=new Float32Array(N),S=o.termS?new Float64Array(N):null;
  const C0={on:CORR.on,k:CORR.k,dd:CORR.dd},LV=o.levels,V=[],D=[],Q={la0,lo0,ry,rx,ny,nx},ST={n:0,warm:0,all:N*nT};let cs=null,inW=false;
  /* Umgebung wie beim Anlegen: Windkorrektur von damals, Gelände-Schalter des Aufrufers */
  const cin=()=>{cs={on:CORR.on,k:CORR.k,dd:CORR.dd};Object.assign(CORR,C0);if(h.enter)h.enter()},cout=()=>{try{if(h.leave)h.leave()}finally{Object.assign(CORR,cs);cs=null}};
  cin();try{for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const c=y*nx+x;LA[c]=la0+y*ry;LO[c]=lo0+x*rx;G[c]=o.ground?(o.ground(LA[c],LO[c])||0):0;if(S)S[c]=o.termS(LA[c],LO[c])}}finally{cout()}
  const row=k=>V[k]||(D[k]=new Uint8Array(N),V[k]=new Float32Array(N).fill(NaN));
  const kOf=t=>Math.min(nT-1,Math.max(0,Math.ceil((t-t0)/stepMs-0.01)));
  const term=(c,t)=>S?(S[c]===S[c]&&(!o.termT||o.termT(LA[c],LO[c],t))?S[c]:NaN):o.term(LA[c],LO[c],t);
  /* Ziele einer Zelle: je Höhenstufe der Punkt, den der Wind in einem Zeitschritt erreicht (Mittelpunktsverfahren wie potGen; windCol = windF, test/t_perfgleich.mjs) */
  const tg=(k,c)=>{const P=[];if(k>=nT-1)return P;const t=t0+k*stepMs,la=LA[c],lo=LO[c],g=G[c],col=windCol(F,la,lo,t);
    for(let i=0;i<LV.length;i++){const z=LV[i];if(z<g)continue;const w=col(z),m=advance(la,lo,w[0],w[1],dtS/2),w2=windF(F,m[0],m[1],z,t+stepMs/2),p=advance(la,lo,w2[0],w2[1],dtS);if(o.block&&o.block(p[0],p[1]))continue;P.push(p[0],p[1])}return P};
  /* erste noch nicht gerechnete Eckzelle, die potIp an diesem Punkt liest (−1: alle da oder Punkt ausserhalb) */
  const miss=(k,lat,lon)=>{const fy=(lat-la0)/ry,fx=(lon-lo0)/rx;if(!(fy>=0&&fx>=0&&fy<=ny-1&&fx<=nx-1))return-1;const y=Math.min(ny-2,Math.floor(fy)),x=Math.min(nx-2,Math.floor(fx)),i=y*nx+x,d=D[k];
    if(!d)return i;return!d[i]?i:!d[i+1]?i+1:!d[i+nx]?i+nx:!d[i+nx+1]?i+nx+1:-1};
  /* eine Zelle samt allem, wovon sie abhängt (Tiefensuche mit eigenem Stapel, höchstens nT tief; jede Zelle wird genau einmal gerechnet) */
  function* gen(k0,c0){row(k0);if(D[k0][c0])return;const st=[{k:k0,c:c0,P:tg(k0,c0),i:0}];
    while(st.length){const f=st[st.length-1],k=f.k,P=f.P;let dep=-1;
      if(k<nT-1){row(k+1);for(;f.i<P.length;f.i+=2){dep=miss(k+1,P[f.i],P[f.i+1]);if(dep>=0)break}}
      if(dep>=0){st.push({k:k+1,c:dep,P:tg(k+1,dep),i:0});continue}
      let b=term(f.c,t0+k*stepMs);
      if(k<nT-1){const Nx=V[k+1];for(let i=0;i<P.length;i+=2){const v=potIp(Q,Nx,P[i],P[i+1]);if(v===v&&!(v<=b))b=v}}
      V[k][f.c]=b;D[k][f.c]=1;st.pop();ST.n++;if(inW)ST.warm++;if((ST.n&63)===0)yield}}
  const solve=(k,c)=>{const own=!cs;if(own)cin();try{const g=gen(k,c);while(!g.next().done);}finally{if(own)cout()}};
  function* warm(seeds){for(const s of seeds||[]){const k=kOf(s.t);for(;;){const m=miss(k,s.lat,s.lon);if(m<0)break;yield*gen(k,m)}}}
  const P={ms:Date.now()-T0,nT,N,t0,stepMs,lazy:true,stat:ST,Q:Object.assign(Q,{nT,N,t0,stepMs,V}),
    at(lat,lon,t){const k=kOf(t);for(;;){const m=miss(k,lat,lon);if(m<0)break;solve(k,m)}return potIp(Q,row(k),lat,lon)},
    warmS(seeds){cin();inW=true;try{const g=warm(seeds);while(!g.next().done);}finally{inW=false;cout()}return P},
    async warmA(seeds,stop){const g=warm(seeds);let r;for(;;){if(stop)stop();cin();inW=true;try{const t=Date.now();do{r=g.next()}while(!r.done&&Date.now()-t<40)}finally{inW=false;cout()}if(r.done)return P;await new Promise(z=>setTimeout(z,0))}},
    fill(){for(let k=nT-1;k>=0;k--){row(k);for(let c=0;c<N;c++)if(!D[k][c])solve(k,c)}return P}};
  return P;
}
/* Auswahl für die Strahlsuche: 60 % nach Bewertung, der Rest so, dass verschiedene Taktiken (Höhenband × Richtung) überleben */
function diversePick(arr,K,sc,band,sc2){if(arr.length<=K)return arr.sort((a,b)=>sc(b)-sc(a));
  const S=new Set(),out=[],seen=new Map(),add=c=>{if(S.has(c))return false;S.add(c);out.push(c);const b=band(c);seen.set(b,(seen.get(b)||0)+1);return true};
  const A=arr.slice().sort((a,b)=>sc(b)-sc(a));
  if(sc2){/* je ein gutes Drittel nach Vorausschau und nach bisher gemachter Strecke – so geht keine der beiden Strategien verloren */
    const n1=Math.ceil(K*0.35);for(let i=0;i<A.length&&out.length<n1;i++)add(A[i]);
    const A2=arr.slice().sort((a,b)=>sc2(b)-sc2(a));for(let i=0;i<A2.length&&out.length<2*n1;i++)add(A2[i])}
  else for(let i=0;i<A.length&&out.length<Math.ceil(K*0.6);i++)add(A[i]);
  for(let i=0;i<A.length&&out.length<K;i++){const c=A[i];if(S.has(c))continue;const b=band(c);if((seen.get(b)||0)<2)add(c)}
  for(let i=0;i<A.length&&out.length<K;i++)add(A[i]);
  return out}
/* Steuerplan nachfahren: feste Höhen je Zeitabschnitt (segs [{t0,t1,z}]) im Windfeld abfahren – für „was kostet ein Wechsel 1 h früher/später“ */
function replay(F,lat,lon,segs,tEnd){let t=segs[0].t0;const dt=600,pts=[{lat,lon,t}];
  while(t<tEnd){const s=segs.find(q=>t>=q.t0&&t<q.t1)||segs[segs.length-1],w=windF(F,lat,lon,s.z,t),m=advance(lat,lon,w[0],w[1],dt/2),w2=windF(F,m[0],m[1],s.z,t+dt*500),p=advance(lat,lon,w2[0],w2[1],dt);
    if(fieldOutside(F,p[0],p[1]))return{lat,lon,t,out:true,pts};lat=p[0];lon=p[1];t+=dt*1000;pts.push({lat,lon,t,alt:s.z})}
  return{lat,lon,t,pts}}
/* ---------- Startphase (die ersten 30 min, G-R-01/02) ----------
   Der Ballon startet am Boden und steigt höchstens mit «Berg: nötiges Steigen» (Grenzwert mRateNo, Standard 3 m/s; dieselbe Grenze wie beim Bergstart).
   Höhe im Abschnitt: beim Steigen so schnell wie erlaubt bis zur geplanten Höhe, dann gleich; beim Sinken linear.
   - Bis 1,5 km vom Start (erster Ring der Bergstart-Prüfung): Höhe über dem Start ≥ Anstieg des Modellgeländes (kein Bodenkontakt am Hang).
   - Weiter weg: Höhe ≥ Gelände-Hülle terrMax + Abstand, geprüft in jeder berührten Rasterzelle (segEnv). Der Abstand wächst mit der Höhe der Hülle über
     dem Startplatz: 0 auf Starthöhe, voller Mindestabstand clr ab 150 m darüber. Ein echtes Hindernis voraus, das höher liegt als die erreichbare Höhe
     minus Abstand, wird so sicher erkannt; Gelände auf Höhe des Startplatzes ist kein Hindernis (Steigflug nach dem Start).
   mode '4': Eco – statt terrMax der höchste der vier Eckpunkte (terr4), wie sonst im Eco. */
const START_R0=1.5;
function startCfg(o,alt0,climb){const g=elev(o.lat,o.lon,false);return{lat:o.lat,lon:o.lon,elev:o.elev,alt0,gS:g==null?o.elev:g,clr:o.clr,t0:o.t0,climb:climb||o.climb||TH0.mRateNo||3,fail:null,failA:null,cnt:{a:0,b:0,c:0},relax:false,cur:null}}
/* Entscheid David 31.12.2026: in der Startphase ist der Gelände-Korridor höchstens FCR.RS = 2 km breit. Vorher galt auch hier die volle Modellstreuung (bis 10 km) –
   ein Talstart (Toblach: Gipfel 2923 m im Umkreis von 6 km) war damit fast immer «nicht beurteilbar». Weniger Sicherheitsrand, dafür wird die Startphase beurteilt.
   Gilt nur mit feinem Gelände (sonst spielt DEM.fcR keine Rolle) und nur für die Startphasen-Prüfung; nach der Startphase bleibt der Korridor wie bisher. */
function startPhase(S,n,a,lat,lon,dt,mode){const f0=DEM.fcR;if(DEM.mt.size&&!DEM.noFc)DEM.fcR=Math.min(f0==null?FCR.RFB:f0,FCR.RS);try{return startPhase0(S,n,a,lat,lon,dt,mode)}finally{DEM.fcR=f0}}
function startPhase0(S,n,a,lat,lon,dt,mode){
  const up=a>n.alt,altAt=f=>up?Math.min(a,n.alt+S.climb*dt*f):n.alt+(a-n.alt)*f,tAt=f=>(n.t-S.t0)/1000+dt*f,dL=(la,lo)=>dist(S.lat,S.lon,la,lo);
  const pt=f=>[n.lat+(lat-n.lat)*f,n.lon+(lon-n.lon)*f];
  /* G2-01/03: jede Verwerfung bekommt eine Klasse – a «nicht fahrbar» (Bahn unter dem Modellgelände selbst bzw. am Hang in Startnähe),
     b «unter der Gelände-Hülle» (über dem Modellgelände, aber unter möglichen Gipfeln der Umgebung), c «Abstand nicht nachweisbar» (über der Hülle, Abstand zu klein).
     Die Regel selbst bleibt; S.relax (zweiter Lauf) lässt b und c durch und merkt sie (S.cur), damit die Fahrt als «nicht beurteilbar» gezeigt werden kann.
     Für die Meldung zählt die knappste Verwerfung, bei der der Ballon schon mit voller Rate stieg (lim) – nicht die mit dem höchsten Bedarf. */
  S.cur=null;
  const fail=(cls,h,f,T,M,al)=>{const q=pt(f),d=dL(q[0],q[1]),tt=Math.max(1,tAt(f)),e={cls,h,d,rate:(h-S.alt0)/tt,T:T==null?h:T,M:M==null?h:M,al,lim:up&&al<a-1,min:tt/60};/* fein = Hülle aus dem feinen Gelände (30/90 m) im Korridor ±r: dann ist nicht das Gelände grob, sondern die Bahn nur auf ±r bekannt (31.12.2026) */if(DEM.mt.size&&!DEM.noFc){e.fq=q;e.fr=DEM.fcR}S.cnt[cls]++;
    const bt=x=>!x||(e.lim&&!x.lim)||(e.lim===x.lim&&(e.lim?e.rate<x.rate:e.rate>x.rate));if(bt(S.fail))S.fail=e;if(cls==='a'&&bt(S.failA))S.failA=e;
    /* Entscheid David 13.12.: Klasse c (über der Hülle, Abstand zu klein) ist gelb zulässig; Klasse b nur im zweiten Lauf (nicht beurteilbar) */
    /* gelb zulässig nur, wo die Hülle aus feinem Gelände mit echten Höchstwerten stammt (dem_alpen, zx): über dem Modellgelände (dem.json) liegt der Hohgant 102 m über der Hülle */
    if(cls==='c'&&!zxAt(q[0],q[1])){cls=e.cls='c0'}
    if(cls==='c'||(S.relax&&(cls==='b'||cls==='c0'))){if(!S.cur||h-al>S.cur.h-S.cur.al)S.cur=e;return true}return false};
  /* nahe am Start: Bodenfreiheit gegenüber dem Modellgelände (relativ zum Modellgelände am Start), alle halbe Rasterweite */
  const dn=dL(n.lat,n.lon),de=dL(lat,lon),near=Math.min(dn,de)>START_R0+dist(n.lat,n.lon,lat,lon)?[]:segSamples(n.lat,n.lon,lat,lon).concat([[n.lat,n.lon,0],[lat,lon,1]]);
  for(const q of near){if(dL(q[0],q[1])>START_R0)continue;const g=elev(q[0],q[1],false);if(g==null)return noDem(S,q);if(altAt(q[2])-S.elev<g-S.gS)return fail('a',S.elev+g-S.gS,q[2],null,null,altAt(q[2]))}
  const piece=(T,M,f0,f1)=>{const p0=pt(f0),p1=pt(f1),d0=dL(p0[0],p0[1]),d1=dL(p1[0],p1[1]);if(Math.max(d0,d1)<=START_R0)return true;
    let fa=f0,fb=f1;if(d0<START_R0)fa=f0+(f1-f0)*clamp((START_R0-d0)/((d1-d0)||1),0,1);else if(d1<START_R0)fb=f0+(f1-f0)*clamp((d0-START_R0)/((d0-d1)||1),0,1);
    const need=T+S.clr*clamp((T-S.alt0)/150,0,1),al=Math.min(altAt(fa),altAt(fb));if(al>=need)return true;/* Modellgelände auf der Bahn selbst (nicht das Fenster-Maximum der Zelle) */const ev=f=>{const q=pt(f),g=elev(q[0],q[1],false);return g==null?T:g},m=Math.min(T,Math.max(ev(fa),ev(fb),ev((fa+fb)/2)));return al<m?fail('a',m,fa,T,m,al):fail(al<T?'b':'c',need,fa,T,m,al)};
  if(mode==='4'){const r=segCells4All(n.lat,n.lon,lat,lon,(T,f0,f1)=>piece(T,T,f0,f1));if(r!=null)return r}
  else{const r=segEnv(n.lat,n.lon,lat,lon,piece);if(r!=null)return r}
  /* Rückfall (Abschnitt über zwei Raster): dicht abtasten */
  const tf=mode==='4'?terr4:terrMax;let prev=0;for(const q of segSamples(n.lat,n.lon,lat,lon).concat([[lat,lon,1]])){const T=tf(q[0],q[1]);if(T==null)return noDem(S,q);const g=elev(q[0],q[1],false);if(!piece(T,g==null?T:g,prev,q[2]))return false;prev=q[2]}return true}
/* G2-04: ein Schritt der Startphase in START_NS Teilschritten – Wind der jeweils erreichten Höhe (Steigen höchstens S.climb, Sinken linear) und Startphasen-Prüfung
   je Teilstück. Rückgabe {lat,lon,sx} (sx = knappste erleichterte Stelle im zweiten Lauf) oder null (verworfen). Windfeldrand prüft der Aufrufer wie bisher. */
const START_NS=5;
function startStep(F,S,n,a,dt,mode){const up=a>n.alt,h=dt/START_NS,al=f=>up?Math.min(a,n.alt+S.climb*dt*f):n.alt+(a-n.alt)*f;let la=n.lat,lo=n.lon,sx=null;
  for(let j=0;j<START_NS;j++){const t=n.t+j*h*1000,w=windF(F,la,lo,al((j+0.5)/START_NS),t+h*500),p=advance(la,lo,w[0],w[1],h);
    if(S&&!startPhase(S,{lat:la,lon:lo,alt:al(j/START_NS),t},up?a:al((j+1)/START_NS),p[0],p[1],h,mode))return null;if(S&&S.cur&&(!sx||S.cur.h-S.cur.al>sx.h-sx.al))sx=S.cur;la=p[0];lo=p[1]}
  return{lat:la,lon:lo,sx}}
/* G2-10: Ortsmittag eines Kalendertags (YYYY-MM-DD) – für Sonnenzeiten des richtigen Tags auch nahe der Datumsgrenze (statt «Tag + 12:00 UTC») */
function dayNoon(day,lon,tz){let t=Date.parse(day+'T12:00:00Z')-(+lon||0)/15*3600000;if(tz)try{const L=x=>new Date(x).toLocaleDateString('sv',{timeZone:tz});for(let k=0;k<2&&L(t)!==day;k++)t+=L(t)>day?-864e5:864e5}catch(e){}return t}/* tz: Zeitzone des Ortes (gedrehte Datumsgrenze, z. B. Samoa) */
/* E4: ohne Geländedaten wird nie gerechnet – der Abschnitt gilt als nicht fahrbar und die Stelle wird gemerkt (Meldung «Geländedaten fehlen»). */
function noDem(S,q){if(S){S.nodem=(S.nodem||0)+1;if(!S.nodemAt)S.nodemAt=[+q[0].toFixed(3),+q[1].toFixed(3)]}return false}
function demWhy(o){const p=o&&o.nodemAt;return'Geländedaten fehlen'+(p?' bei '+p[0]+', '+p[1]:'')+' – ohne Gelände wird nicht gerechnet'}
function startWhy(S){const f=S.relax?S.failA:S.fail;if(!f)return'Startphase: kein zulässiger Weg in den ersten 30 min';const c=' – nötig '+Math.max(0,f.rate).toFixed(1)+' m/s Steigen, eingestellt höchstens '+S.climb.toFixed(1)+' m/s («Berg: nötiges Steigen»)';
  if(f.cls==='a')return'Gelände in Windrichtung steigt schneller als der Ballon: Modellgelände '+Math.round(f.M)+' m nach '+f.d.toFixed(1)+' km, Bahn dort höchstens '+Math.round(f.al)+' m'+c;
  return nbText(f)+c}
/* G2-01/03: Text für «Startphase mit den vorhandenen Geländedaten nicht beurteilbar» (Klassen b und c) – nennt Hülle, Bahn und Abstand, keinen Geländeanstieg */
function nbText(f){if(f.cls==='g')return'Gelände nur grob bekannt (Punktraster 0,25° im Gebirge) – Geländeabstand nicht beurteilbar, nicht geprüft'+(f.d!=null?' (ab '+f.d.toFixed(0)+' km)':'');if(f.r)return'Startphase nicht beurteilbar: Bahn nur auf ±'+(f.r/1000).toFixed(f.r<1000?1:0)+' km bekannt ('+'Wettermodelle streuen'+'), '+(f.cls==='b'?'höchster Punkt in diesem Korridor '+Math.round(f.T)+' m nach '+f.d.toFixed(1)+' km, Bahn dort '+Math.round(f.al)+' m':
  'Bahn '+Math.round(f.al)+' m über dem höchsten Punkt im Korridor '+Math.round(f.T)+' m nach '+f.d.toFixed(1)+' km, Abstand '+Math.round(f.al-f.T)+' m statt verlangt '+Math.round(f.h-f.T)+' m');
  return'Startphase mit den vorhandenen Geländedaten nicht beurteilbar (Gelände nur grob bekannt): '+(f.cls==='b'?'mögliche Gipfel in der Umgebung (Gelände-Hülle) bis '+Math.round(f.T)+' m nach '+f.d.toFixed(1)+' km, Bahn dort '+Math.round(f.al)+' m, Modellgelände '+Math.round(f.M)+' m':
  'Bahn '+Math.round(f.al)+' m über der Gelände-Hülle '+Math.round(f.T)+' m nach '+f.d.toFixed(1)+' km, Abstand '+Math.round(f.al-f.T)+' m statt verlangt '+Math.round(f.h-f.T)+' m nicht nachweisbar')}
/* Ergebnis des zweiten Laufs (S.relax) als «nicht beurteilbar» kennzeichnen: nie ok, nie vorausgewählt; nb = knappste Stelle des Wegs (Klasse, Hülle, Bahn, Abstand, nötiges Steigen) */
function nbMark(q,r,S){q.ok=false;q.nb=Object.assign({},q.nbx,{climb:S.climb});delete q.nbx;{const f=q.nb;if(f.fq){const lv=fcLv(f.fr);if(fcHull(f.fq[0],f.fq[1],lv)!=null)f.r=lv;delete f.fq;delete f.fr}}q.why=nbText(q.nb)+' – nötig '+Math.max(0,q.nb.rate).toFixed(1)+' m/s Steigen, eingestellt '+S.climb.toFixed(1)+' m/s';q.whyStrict=r.why;return q}
function nbWorst(c,cls){let w=null;for(let n=c;n;n=n.par)if(n.sx&&(!cls||n.sx.cls===cls)&&(!w||n.sx.h-n.sx.al>w.h-w.al))w=n.sx;return w}
/* Punkt in feinem Gelände mit echten Höchstwerten (Alpen-Raster dem_alpen, geladen)? */
function zxAt(lat,lon){for(const g of DEM.grids){const y=Math.round((lat-g.lat0)/g.dlat),x=Math.round((lon-g.lon0)/g.dlon);if(y<0||x<0||y>=g.ny||x>=g.nx)continue;const v=g.z[y*g.nx+x];if(v<-900)continue;return!!g.zx}return false}
/* Ergebnis eines Laufs abschliessen: Weg mit Klasse b → «nicht beurteilbar» (nb); nur Klasse c → zulässig, aber spWarn (Ampel höchstens gelb) */
function spFinish(q,r,S){const b=q.nbx&&(nbWorst(q._best,'b')||nbWorst(q._best,'c0')),c=q._best&&nbWorst(q._best,'c');delete q._best;delete q.nbx;if(b){q.nbx=b;return nbMark(q,r,S)}if(c)q.spWarn=Object.assign({},c,{climb:S.climb});return q}
function spWarnTxt(w){return'Startphase: Abstand zum Gelände '+Math.round(w.al-w.T)+' m statt '+Math.round(w.h-w.T)+' m – nötiges Steigen '+Math.max(0,w.rate).toFixed(1)+' m/s (eingestellt '+w.climb.toFixed(1)+' m/s)'}
/* R-05/G-R-03: ab der Startphase Gelände-Hülle + Überhöhung in jeder berührten Rasterzelle (Höhe linear; über flachem Gelände der Rohwert statt der Hülle) */
function segFull(o,F,pl,n,a,lat,lon,dt){const wk=o.wk==null?15:o.wk,lo=Math.min(a,n.alt);const ub=envBound(n.lat,n.lon,lat,lon);if(ub!=null&&lo>=ub+1500)return true;
  const chk=(T,M,f0,f1)=>{const al=Math.min(n.alt+(a-n.alt)*f0,n.alt+(a-n.alt)*f1),fm=(f0+f1)/2,la=n.lat+(lat-n.lat)*fm,lg=n.lon+(lon-n.lon)*fm;
    if(pl.isFlat(la,lg))return al>=M+o.clr;if(al<T+o.clr)return false;if(al>=T+1500)return true;const ws=windF(F,la,lg,T,n.t+dt*500);return al>=T+Math.min(1500,Math.max(o.clr,Math.hypot(ws[0],ws[1])*3.6*wk))};
  const r=segEnv(n.lat,n.lon,lat,lon,chk);if(r!=null)return r;
  let prev=0;for(const s of segSamples(n.lat,n.lon,lat,lon).concat([[lat,lon,1]])){const T=terrMax(s[0],s[1]),g=elev(s[0],s[1],false);if(T==null)return noDem(o,s);if(!chk(T,g==null?T:g,prev,s[2]))return false;prev=s[2]}return true}
/* G2-01: zweiter Lauf, wenn die Startphase Fahrten verworfen hat und keine zulässige Fahrt übrig ist – Klassen b/c gelten dann als befahrbar, die Fahrt
   kommt aber nur als «nicht beurteilbar» (nb, ok=false) zurück. Ein Weg ganz ohne Erleichterung hat alle Regeln erfüllt und bleibt zulässig. */
function simulate(o){const f0=DEM.fcR;try{return simulate1(o)}finally{DEM.fcR=f0}}
/* Rechenzeit (31.12.2026): der zweite Lauf unterscheidet sich vom ersten nur dort, wo die Startphase eine Verwerfung der Klassen b oder c gesehen hat.
   Gab es nur Klasse a (Bahn unter dem Gelände selbst), rechnet er Schritt für Schritt dasselbe und liefert dasselbe – er entfällt. */
function simulate1(o){const r=simulate0(o,false);if(r.ok)return spFinish(r,r,r.SP);if(!r.spFail||o.noRelax/* nur zulässige Ergebnisse gefragt (Alternativen, alps.js altPass) */){delete r._best;return r}if(r.SP&&r.SP.cnt&&!r.SP.cnt.b&&!r.SP.cnt.c&&!r.SP.nodem){PERF.skip2++;delete r._best;return r}const q=simulate0(o,true);if(!q.ok){delete q._best;return relaxNo(r,q)}return spFinish(q,r,q.SP)}
/* zweiter Lauf erfolglos: Ergebnis des ersten Laufs, die Meldung sagt dazu, dass es auch mit der Erleichterung nicht ginge */
function relaxNo(r,q){if(q.why&&q.why!==r.why&&r.SP&&r.SP.fail&&r.SP.fail.cls!=='a')r.why+=' · auch mit Gelände-Hülle ausser Acht: '+q.why;return r}
const PERF={s0:0,s2:0,skip2:0};/* Zähler für tools/perf_alpen.js: Läufe, zweite Läufe, eingesparte zweite Läufe */
function simulate0(o,relax){
  PERF.s0++;if(relax)PERF.s2++;o.nodem=0;o.nodemAt=null;
  const F=o.F,dt=600,pl=o.plain,sunSet=o.sunSet,tLim=Math.min(o.t0+o.maxH*3600000,sunSet-o.sunBuf*60000),N=Math.floor((tLim-o.t0)/600000);
  const root={lat:o.lat,lon:o.lon,alt:o.elev+10,t:o.t0,par:null,pen:0,d:pl.d(o.lat,o.lon),mx:o.elev+10};root.s=root.d;
  let beam=[root];const cand=[];let best=root,pruneT=0,pruneZ=0,pruneC=0,pruneS=0,pruneO=0;let died=null;
  /* Gelände ab dem Start (R-04, G-R-01/02) und zwischen den Rechenpunkten (R-05, G-R-03): B.startPhase / B.segFull, strenge Schranke über alle Zellen */
  const SP=startCfg(o,o.elev+10);SP.relax=!!relax;const fullOk=(n,a,lat,lon)=>segFull(o,F,pl,n,a,lat,lon,dt);
  for(let k=1;k<=N;k++){
    const nx=new Map(),pT0=pruneT,pC0=pruneC,pO0=pruneO;
    for(const n of beam){
      let last=null;/* Startphase: Steigen bis zur eingestellten Steigrate (SP.climb), sonst wie bisher höchstens ±900 m je 10 min */
      const jUp=k<=3?Math.max(3,Math.floor(SP.climb*dt/300+1e-9)):3;
      for(let j=-3;j<=jUp;j++){
        const a=clamp(n.alt+j*300,o.elev+10,o.ceil);if(a===last)continue;last=a;
        if(o.shear&&a!==n.alt){const sf=n.sf||(n.sf=shearFn(F,n.lat,n.lon,n.t,o.elev,o.ceil));if(sf(n.alt,a)>o.shear){pruneS=(pruneS||0)+1;continue}}
        /* G2-04: Startphase (k ≤ 3) in Teilschritten mit dem Wind der erreichten Höhe und der Startphasen-Regel je Teilstück */
        /* Korridorbreite (feines Gelände, FCR): bis zum neuen Punkt die des Vorgängers, danach der grössere Wert aus Vorgänger und Modellstreuung am neuen Punkt */
        DEM.fcR=n.r!=null?n.r:o.ens&&o.ens.length?FCR.R0:null;
        let p,sx=null;if(k<=3){const st=startStep(F,SP,n,a,dt,'max');if(!st){pruneT++;continue}if(st.out){pruneO++;continue}p=[st.lat,st.lon];sx=st.sx}
        else{const w=(n.wc||(n.wc=windCol(F,n.lat,n.lon,n.t+dt*500)))((n.alt+a)/2);p=advance(n.lat,n.lon,w[0],w[1],dt)}const lat=p[0],lon=p[1];
        if(!pl.inside(lat,lon)){pruneO++;continue}
        const es=fcOn()?ensStep(o,n,(n.alt+a)/2,dt,lat,lon,k<=3?{a,climb:SP.climb}:null):null;if(es)DEM.fcR=Math.max(es.r,n.r||0);
        if(o.cloud&&(cloudBlockC(n.cc||(n.cc=cloudCol(F,n.lat,n.lon,n.t)),n.alt,a,o.cloud)||cloudF(F,lat,lon,a,n.t+dt*1000)>=o.cloud.cov)){pruneC=(pruneC||0)+1;continue}
        const g=elev(lat,lon,false);if(g==null){noDem(o,[lat,lon]);continue}
        const flat=pl.isFlat(lat,lon),tm=flat?g:(terrMax(lat,lon)||g);
        /* Überhöhung über Bergen wächst mit dem Wind auf Gipfelhöhe (Turbulenz, Lee): wk m je km/h (Standard 15), mind. clr, max. 1500 m */
        let rq=o.clr,tw=0;if(!flat){const ws=windF(F,lat,lon,tm,n.t+dt*500);tw=Math.hypot(ws[0],ws[1])*3.6;rq=Math.min(1500,Math.max(o.clr,tw*(o.wk==null?15:o.wk)))}
        if(k>=3&&a<tm+rq){pruneT++;continue}
        
        if(k>3&&!fullOk(n,a,lat,lon)){pruneT++;continue}
        const hit=zoneHit(o.idx,lat,lon,Math.min(n.alt,a),Math.max(n.alt,a),g,o.margin,F,n.t+dt*1000);
        if(hit.hard){pruneZ++;continue}
        const exc=a-(tm+rq);let pen=n.pen+(hit.warn.length?3:0)+(a>4500?(a-4500)/1000*0.3:0)+(k>=3&&exc>300?(exc-300)/1000*0.25:0);
        /* Rechenzeit (31.12.2026): den Knoten nur anlegen, wenn er seine Zelle gewinnt – gleiche Rechnung, weniger Abfall für die Speicherbereinigung */
        const d=pl.d(lat,lon),pv=o.pot?o.pot.at(lat,lon,n.t+dt*1000):NaN,s1=d+pen,sp1=(pv===pv?Math.min(d,Math.max(0,-pv)):d)+pen;
        const key=((Math.round(lat*30)+10000)*20000+Math.round(lon*22)+10000)*100+Math.round(a/600)+50,old=nx.get(key);/* gleiche Zellen wie früher der Text «lat|lon|höhe», ohne Zeichenketten */
        if(!old||sp1+s1<old.sp+old.s)nx.set(key,{lat,lon,alt:a,t:n.t+dt*1000,par:n,pen,d,s:s1,sp:sp1,mx:Math.max(n.mx,a),sx,wn:hit.warn.length?hit.warn.map(z=>z.n):null,tw,rq,tm,mt:!flat,en:es?es.en:null,r:es?es.r:n.r});
      }
    }
    if(!nx.size){if(k>3&&(pruneT||pruneC>pC0||pruneO>pO0))died={min:(k-1)*10,alt:Math.max.apply(null,beam.map(b=>b.alt)),T:pruneT-pT0,C:pruneC-pC0,O:pruneO-pO0};break}
    beam=diversePick([...nx.values()],o.K||120,n=>-n.sp,n=>Math.round(n.alt/900)+'|'+Math.floor(bearing(o.lat,o.lon,n.lat,n.lon)/45),o.pot?n=>-n.s:null);
    beam.sort((a,b)=>a.s-b.s);
    if(beam[0].d<best.d)best=beam[0];
    let c=0;for(const n of beam){if(n.d<=6){cand.push(n);if(++c>=40)break}}
  }
  /* Landekandidaten: Abstieg rechnen, beste zulässige Landung wählen */
  let chosen=null,land=null,bc=1e9,tried=0;const reasons={};
  cand.sort((a,b)=>a.s-b.s);
  for(const c of cand){if(++tried>2500)break;DEM.fcR=c.r!=null?c.r:null;const L=descend(o,c);
    if(L.ok&&L.end.t>tLim){L.ok=false;L.why=L.end.t>sunSet-o.sunBuf*60000?'Landung zu spät (Sonnenuntergang)':'maximale Fahrzeit überschritten'}
    if(!L.ok){reasons[L.why]=(reasons[L.why]||0)+1;continue}
    const cost=c.pen+L.warn.length*2+(L.end.t-o.t0)/3600000+Math.max(0,c.mx-4000)/1000*0.5-Math.min(L.depth,10)*0.15;
    if(cost<bc){bc=cost;chosen=c;land=L}}
  const ok=!!chosen;let why='';
  if(!ok){chosen=best;land={pts:[],end:best,warn:[],ok:false};
    const top=Object.entries(reasons).sort((a,b)=>b[1]-a[1])[0];
    /* G-R-07: stirbt der Strahl vor Gelände, das stimmt «flaches Gelände nicht erreicht» nicht – genau sagen */
    why=top?top[0]:died&&died.O>died.T+died.C?'Weg endet nach '+died.min+' min am Rand des Rechengebiets (Wind treibt daran vorbei)':died&&died.C?(died.T?'Weg endet nach '+died.min+' min zwischen Wolken und Bergen: in genügender Höhe Wolken, darunter zu wenig Abstand zum Gelände':'Weg endet nach '+died.min+' min: kein wolkenfreier Weg (Wolken in Fahrhöhe)'):died?'Weg endet nach '+died.min+' min vor dem Gelände: Gelände-Hülle + Überhöhung zwischen den Rechenpunkten '+(died.alt>=o.ceil-1?'höher als die eingestellte Höchsthöhe '+Math.round(o.ceil)+' m':'höher als erreichbar (höchste Fahrt '+Math.round(died.alt)+' m, Steigen höchstens 900 m je 10 min)'):(best.d>6?'flaches Gelände in Italien nicht erreicht (noch '+Math.round(best.d)+' km)':'keine zulässige Landung gefunden');
    if(beam.length===0||best===root)why=pruneC>pruneT+pruneZ+pruneS?'kein wolkenfreier Weg (Wolken in Fahrhöhe)':pruneS>pruneT+pruneZ?'nur durch starke Windscherung (Turbulenz) möglich':SP.fail?startWhy(SP):'kein zulässiger Weg (Gelände/Luftraum/Windfeld)'}
  if(!ok&&(o.nodem||SP.nodem))why=demWhy(SP.nodem?SP:o)+' · '+why;
  const path=[];for(let n=chosen;n;n=n.par){path.push({lat:n.lat,lon:n.lon,alt:n.alt,t:n.t,wn:n.wn,tw:n.tw,rq:n.rq,tm:n.tm,mt:n.mt});if(n.r!=null)path[path.length-1].fr=n.r;}path.reverse();
  land.pts.forEach(p=>path.push(p));
  const warns=new Set(land.warn);path.forEach(p=>{if(p.wn)p.wn.forEach(x=>warns.add(x))});
  for(let i=0;i<path.length;i++){const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],s=(b.t-a.t)/1000||1;path[i].u=(b.lon-a.lon)*111320*Math.cos(path[i].lat*R)/s;path[i].v=(b.lat-a.lat)*111320/s;path[i].it=isIt(path[i].lat,path[i].lon)}
  const e=path[path.length-1],itN=path.find(p=>p.it),mtP=path.filter(p=>p.mt);
  return{needMax:mtP.length?Math.max.apply(null,mtP.map(p=>p.tm+p.rq)):0,twMax:mtP.length?Math.max.apply(null,mtP.map(p=>p.tw)):0,rqMax:mtP.length?Math.max.apply(null,mtP.map(p=>p.rq)):0,topMax:mtP.length?Math.max.apply(null,mtP.map(p=>p.tm)):0,t0:o.t0,ok,why,path,end:e,sunSet,tLim,warns:[...warns],maxAlt:Math.max.apply(null,path.map(p=>p.alt)),dur:e.t-o.t0,itAfter:itN?itN.t-o.t0:null,dBest:best.d,depth:ok?land.depth:null,
    dflown:path.reduce((s,p,i)=>i?s+dist(path[i-1].lat,path[i-1].lon,p.lat,p.lon):0,0),pastData:e.t>F.tv1+3600000,stats:{cand:cand.length,pruneT,pruneZ,pruneC,pruneS},spFail:!!SP.fail,spA:!!SP.failA,SP,nbx:ok?nbWorst(chosen):null,_best:ok?chosen:null};
}
/* mehrere Spuren in einer GPX-Datei (z. B. Trajektorien je Modell); Punkte {lat,lon,alt (m) oder ft,t} */
function gpxMulti(name,tracks){
  const x=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])),al=p=>Math.round(p.alt!=null?p.alt:p.ft!=null?p.ft*0.3048:0);
  const tm=p=>p.t!=null&&isFinite(p.t)?'<time>'+new Date(p.t).toISOString()+'</time>':'';
  const t0=tracks[0]&&tracks[0].path[0],wp=(p,n)=>'<wpt lat="'+p.lat.toFixed(5)+'" lon="'+p.lon.toFixed(5)+'"><ele>'+al(p)+'</ele>'+tm(p)+'<name>'+x(n)+'</name></wpt>';
  return'<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Balloon Manager" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>'+x(name)+'</name></metadata>'+(t0?wp(t0,'Start'):'')+
    tracks.map(tr=>{const e=tr.path[tr.path.length-1];return wp(e,'Landung '+tr.name)}).join('')+
    tracks.map(tr=>'<trk><name>'+x(tr.name)+'</name><trkseg>'+tr.path.map(p=>'<trkpt lat="'+p.lat.toFixed(5)+'" lon="'+p.lon.toFixed(5)+'"><ele>'+al(p)+'</ele>'+tm(p)+'</trkpt>').join('')+'</trkseg></trk>').join('')+'</gpx>';
}
function gpx(name,path){
  const x=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const a=path[0],e=path[path.length-1],wp=(p,n)=>`<wpt lat="${p.lat.toFixed(5)}" lon="${p.lon.toFixed(5)}"><ele>${Math.round(p.alt)}</ele><time>${new Date(p.t).toISOString()}</time><name>${n}</name></wpt>`;
  return'<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Ballon-Wetter Hasle v2" xmlns="http://www.topografix.com/GPX/1/1">'+wp(a,'Start')+wp(e,'Landung')+'<trk><name>'+x(name)+'</name><trkseg>'+
    path.map(p=>`<trkpt lat="${p.lat.toFixed(5)}" lon="${p.lon.toFixed(5)}"><ele>${Math.round(p.alt)}</ele><time>${new Date(p.t).toISOString()}</time></trkpt>`).join('')+'</trkseg></trk></gpx>';
}

/* ---------- OSM-Detailkacheln ---------- */
function dp(pts,tol){/* Douglas-Peucker auf flachem [lat,lon,lat,lon…] */
  const n=pts.length/2;if(n<3)return pts;const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;const st=[[0,n-1]];
  while(st.length){const s=st.pop(),a=s[0],b=s[1],ax=pts[a*2+1]*0.69,ay=pts[a*2],dx=pts[b*2+1]*0.69-ax,dy=pts[b*2]-ay,l2=dx*dx+dy*dy||1e-14;let md=0,mi=-1;
    for(let i=a+1;i<b;i++){const px=pts[i*2+1]*0.69-ax,py=pts[i*2]-ay;let t=(px*dx+py*dy)/l2;t=t<0?0:t>1?1:t;const d=Math.hypot(px-t*dx,py-t*dy);if(d>md){md=d;mi=i}}
    if(md>tol){keep[mi]=1;st.push([a,mi],[mi,b])}}
  const o=[];for(let i=0;i<n;i++)if(keep[i])o.push(pts[i*2],pts[i*2+1]);return o;
}
const r5=x=>Math.round(x*1e5)/1e5;
/* Abfragegruppen je Detailstufe; Reihenfolge = Reihenfolge der "out count"-Trenner */
const OSM_LV={
  mid:{dlat:0.1,dlon:0.15,tol:0.00012,groups:[['road2','way["highway"~"^(secondary|tertiary|unclassified)$"]'],['rail','way["railway"~"^(rail|narrow_gauge|light_rail)$"]'],['stream','way["waterway"~"^(stream|canal)$"]'],['powmin','way["power"="minor_line"]'],['forest','way["landuse"="forest"];way["natural"="wood"]'],['resid','way["landuse"~"^(residential|industrial|commercial)$"]'],['water','way["natural"="water"]'],['pl','node["place"~"^(village|hamlet|suburb)$"]'],['peak','node["natural"="peak"]']]},
  near:{dlat:0.03,dlon:0.045,tol:0.00003,groups:[['road3','way["highway"~"^(residential|living_street|service|road)$"]'],['track','way["highway"~"^(track|path|footway|cycleway|bridleway)$"]'],['bld','way["building"]'],['pow','way["power"="line"]'],['powmin','way["power"="minor_line"]'],['ditch','way["waterway"~"^(ditch|drain)$"]'],['pl','node["place"~"^(hamlet|isolated_dwelling|farm|locality|neighbourhood)$"]']]}
};
function osmTile(lv,lat,lon){const c=OSM_LV[lv];return[Math.floor(lat/c.dlat+1e-9),Math.floor(lon/c.dlon+1e-9)]}
function osmBox(lv,ty,tx){const c=OSM_LV[lv];return[+(ty*c.dlat).toFixed(4),+(tx*c.dlon).toFixed(4),+((ty+1)*c.dlat).toFixed(4),+((tx+1)*c.dlon).toFixed(4)]}
function osmUrl(lv,ty,tx){
  const b=osmBox(lv,ty,tx).join(','),c=OSM_LV[lv];let q='[out:json][timeout:25];';
  for(const g of c.groups){const node=/^node/.test(g[1]);q+='('+g[1].split(';').map(s=>s+'('+b+');').join('')+');'+(node?'out;':'out ids geom qt;')+'out count;'}
  return'https://overpass.osm.ch/api/interpreter?data='+encodeURIComponent(q);
}
function osmParse(lv,j){
  const c=OSM_LV[lv],out={};let gi=0;c.groups.forEach(g=>out[g[0]]=out[g[0]]||[]);
  for(const e of j.elements||[]){
    if(e.type==='count'){gi++;continue}
    const g=c.groups[gi];if(!g)break;
    if(e.type==='node'){const t=e.tags||{};if(t.name)out[g[0]].push([t.name,r5(e.lat),r5(e.lon),t.ele?Math.round(parseFloat(t.ele))||0:0,t.place||''])}
    else if(e.type==='way'&&e.geometry){let seg=[];const segs=[seg];for(const p of e.geometry){if(p)seg.push(r5(p.lat),r5(p.lon));else if(seg.length){seg=[];segs.push(seg)}}
      for(const s of segs)if(s.length>=4)out[g[0]].push(g[0]==='bld'?(s.length>12?dp(s,c.tol):s):dp(s,c.tol))}
  }
  return out;
}
/* api.openstreetmap.org map.json (für Italien, sehr kleine Ausschnitte): nodes/ways mit Tags */
function osmParseApi(j){
  const nodes=new Map(),out={road2:[],road3:[],track:[],rail:[],stream:[],bld:[],pow:[],powmin:[],forest:[],resid:[],water:[],pl:[],mw:[],pr:[]};
  for(const e of j.elements||[])if(e.type==='node'){nodes.set(e.id,e);const t=e.tags;if(t&&t.name&&t.place)out.pl.push([t.name,r5(e.lat),r5(e.lon),0,t.place])}
  for(const e of j.elements||[]){if(e.type!=='way'||!e.tags)continue;const t=e.tags;let k=null;
    if(t.highway)k=/^(motorway|trunk)/.test(t.highway)?'mw':/^primary/.test(t.highway)?'pr':/^(secondary|tertiary|unclassified)/.test(t.highway)?'road2':/^(residential|living_street|service|road)$/.test(t.highway)?'road3':/^(track|path|footway|cycleway|bridleway)$/.test(t.highway)?'track':null;
    else if(t.railway==='rail')k='rail';else if(t.power==='line')k='pow';else if(t.power==='minor_line')k='powmin';else if(t.building)k='bld';else if(t.waterway)k='stream';
    else if(t.landuse==='forest'||t.natural==='wood')k='forest';else if(/^(residential|industrial|commercial)$/.test(t.landuse||''))k='resid';else if(t.natural==='water')k='water';
    if(!k)continue;const s=[];for(const id of e.nodes||[]){const n=nodes.get(id);if(n)s.push(r5(n.lat),r5(n.lon))}if(s.length>=4)out[k].push(s)}
  return out;
}

root.B={ZTOP:(NZ-1)*DZ,sunDay,presZ,siteP,flP,zFl,zLim,zLimFl,FL_MG,FL_ISA_MG,tempCol,MODCOV,modelCovers,DC,startCfg,startPhase,startWhy,dayNoon,spFinish,spWarnTxt,nbText,nbMark,coarseRough,COARSE_RELIEF,nbWorst,relaxNo,startStep,START_NS,noDem,demWhy,segFull,START_R0,pickTop,dayOf,terrStepKm,segSamples,envBound,segCells4,segEnv,APS,apOf,mbAirUrl,mbAirParse,airDay,hPa2m,CORR,windF0,distG,blendWind,flight,PL_MB,mbUrl,mbWebUrl,mbFind,mbParse,R,clamp,uv,heading,dist,bearing,rose,angDiff,advance,pip,TZ,qs,extractJSON,parseOM,AGL,SURF,PL_PROF,PL_REG,PL_ALP,urlSurface,urlProfile,urlField,urlLanding,
  profAt,scal,buildProfile,siteProfile,windS,cloudS,buildField,potential,potentialA,potLazy,potMk,plainFns,diversePick,replay,shearFn,windF,tempF,cloudF,cloudThru,cloudBlock,windCol,cloudCol,cloudBlockC,fieldCovers,fieldOutside,traj,compare,shear,TH0,fogRule,fogK,thFix,gustSpan,windAt,steerRange,thermik,FOG_W,FOG_HN,MTN0,HZ_D,inSec,driftAt,mtnCheck,judge,evalWin,evalHour,sunTimes,fogAt,landingWx,tripWx,
  DEM,FCR,PERF,fcHull,fcCellMax,fcSeg,fcBound,fcLevel,ensStep,ensSpread,gridVal,vfLevel,vfVal,vfRect,hullC,vfPeak,elevV,terrSafe,fineKey,fineTileOf,fineTilePts,elev,terrMax,terr4,gpxMulti,isIt,buildPlain,CATS,prepZones,buildIndex,zonesAt,inZ,pipZ,zoneHit,zOff,dabsState,dabsOff,dabsNote,dabsSet,dabsTemp,dabsOn,dabsAdd,dabsKey,DABS:DBS,descend,simulate,gpx,dp,OSM_LV,osmTile,osmBox,osmUrl,osmParse,osmParseApi};
Object.assign(root.B,{evalHook:{},Z,TZ0:TZ,zone,zrun,zcalc,zfmtC,zoneAt,zoneOf,zoneLearn,zfmt,zhm,zparts,zms,zinput,zday,zwall,zabbr,zoneGuess,zoneTxt,devTz});Object.defineProperty(root.B,'TZ',{get:()=>zone(),enumerable:true,configurable:true});
})(typeof window!=='undefined'?window:globalThis);
