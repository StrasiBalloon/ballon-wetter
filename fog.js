/* Nebel in der Region: Höhe der Nebelschicht, nebelfreie Gebiete (Karte) und Startplätze im Umkreis von 50 km.
   Modell im Raster von rund 8 km; die Karte verfeinert auf rund 1 km mit dem Höhenmodell: Nebel füllt die Täler bis zur Obergrenze, Hügel darüber sind frei. */
(function(){
'use strict';
const W=window.BW,B=window.BC||window.B;
const R_KM=50,N=15,SPAN=54,FINE=1.2,PL=[1000,975,950,925,900,875,850,825,800,750,700],SAT=93,DRY=88;
const FOG={},esc=s=>W.esc(s),r10=x=>Math.round(x/10)*10;
function url(pts,fd){return'https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:pts.map(p=>p[0].toFixed(4)).join(','),longitude:pts.map(p=>p[1].toFixed(4)).join(','),
  hourly:['temperature_2m','dew_point_2m','relative_humidity_2m','visibility','cloud_cover_low'].concat(...PL.map(p=>['relative_humidity_'+p+'hPa','temperature_'+p+'hPa','geopotential_height_'+p+'hPa'])).join(','),
  forecast_days:String(fd),timezone:'GMT'}).toString()}
/* Punkte im Kreis um den Startplatz (≈ 8 km Abstand) */
function grid(S){const dl=SPAN/111/((N-1)/2),dn=dl/Math.cos(S.lat*Math.PI/180),pts=[];
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const la=S.lat+(y-(N-1)/2)*dl,lo=S.lon+(x-(N-1)/2)*dn;if(B.dist(S.lat,S.lon,la,lo)<=R_KM+4)pts.push([la,lo])}
  return{pts,dl,dn}}
/* Nebelschicht an einem Punkt und einer Stunde: Basis und Obergrenze in m ü. M. */
function layer(P,i,elev){
  const h=P.h,e=elev!=null?elev:(P.elev||0),g=k=>h[k]?h[k][i]:null;
  const rh2=g('relative_humidity_2m'),t2=g('temperature_2m'),td=g('dew_point_2m'),vis=g('visibility'),cl=g('cloud_cover_low')||0;
  const L=[{z:(P.elev||0)+2,rh:rh2}];for(const p of PL){const z=g('geopotential_height_'+p+'hPa'),rh=g('relative_humidity_'+p+'hPa');if(z!=null&&rh!=null&&z>(P.elev||0)+20)L.push({z,rh})}
  L.sort((a,b)=>a.z-b.z);
  /* Audit C 17.12.2026: ohne jede Feuchteangabe (Boden und Druckflächen) ist der Punkt nicht beurteilbar – nie «frei» (R-03) */
  if(!L.some(l=>l.rh!=null)&&!(vis!=null&&vis<1000))return{lv:1,nd:true};
  const ground=(vis!=null&&vis<1000)||(rh2>=97&&t2-td<1);
  let k=L.findIndex(l=>l.rh>=SAT);
  if(k<0){if(!ground)return{lv:0};return{lv:2,base:P.elev||0,top:(P.elev||0)+100,flach:true,ground:true}}
  if(k>0&&cl<40&&!ground)return{lv:0};
  const base=k===0||ground?(P.elev||0):L[k-1].z+(L[k].z-L[k-1].z)*(SAT-L[k-1].rh)/((L[k].rh-L[k-1].rh)||1);
  let top=null;for(let j=k+1;j<L.length;j++)if(L[j].rh<DRY){top=L[j-1].z+(L[j].z-L[j-1].z)*(L[j-1].rh-DRY)/((L[j-1].rh-L[j].rh)||1);break}
  const minB=(W.SET.A&&W.SET.A.fogBase)||200;
  if(top!=null&&e>=top+30)return{lv:0,base,top,above:true};
  const agl=Math.max(0,base-e);
  return{lv:agl<minB?2:agl<minB+100?1:0,base,top,ground:ground||k===0,deep:top==null};
}
function worst(P,ts,elev){let w=null;for(const t of ts){const i=Math.round((t-P.t[0])/3600000);if(i<0||i>=P.t.length)continue;const f=layer(P,i,elev);if(!w||f.lv>w.lv||(f.lv===w.lv&&f.top>w.top))w=f}return w||{lv:0}}
const med=a=>{a=a.slice().sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:null},q=(a,p)=>{a=a.slice().sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(a.length*p))]:null};
/* Nebelgefahr im gewählten Fenster? */
function risk(ev){if(!ev)return false;const th=W.SET.th;return!!B.fogRule(ev,th)||(ev.vis!=null&&ev.vis<(th.visGo||5)*1000)}
function key(S,fd){return S.id+'|'+S.lat.toFixed(3)+'|'+S.lon.toFixed(3)+'|'+fd}
async function load(S,fd){const k=key(S,fd);if(FOG[k])return FOG[k];
  const G=grid(S),P=[];FOG[k]={busy:true,G};
  try{for(let i=0;i<G.pts.length;i+=60){const ch=G.pts.slice(i,i+60);B.parseOM(await W.om(url(ch,fd),undefined,'Region')).forEach((x,j)=>P.push(Object.assign(x,{lat:ch[j][0],lon:ch[j][1]})))}
    FOG[k]={P,G,at:Date.now()}}catch(e){FOG[k]={err:W.errText(e),G}}
  W.renderRegion();return FOG[k]}
function place(lat,lon){const L=(window.MapData&&window.MapData.labels)||[];let b=null,bd=9;
  for(const l of L){if(l.k!=='pl'&&l.k!=='peak'&&l.k!=='pass')continue;const d=B.dist(lat,lon,l.lat,l.lon);if(d<bd){bd=d;b=l}}return b?b.t:''}
/* Auswertung für Startplatz S und Fenster ev */
function analyse(S,ev){
  const fd=Math.min(8,(W.Q.day||0)+2),F=FOG[key(S,fd)];if(!F||!F.P)return F||null;
  const ts=[];for(let t=ev.start;t<ev.end;t+=3600000)ts.push(t);
  const cells=F.P.map(P=>Object.assign({lat:P.lat,lon:P.lon,elev:P.elev},worst(P,ts)));
  const fogC=cells.filter(c=>c.top!=null&&!c.flach),tops=fogC.map(c=>c.top),bases=cells.filter(c=>c.base!=null&&c.lv>0).map(c=>c.base);
  const near=(lat,lon)=>{let b=null,bd=1e9;for(const P of F.P){const d=B.dist(lat,lon,P.lat,P.lon);if(d<bd){bd=d;b=P}}return b};
  /* Startplätze im Umkreis */
  const alts=(W.ST.surf||[]).filter(s=>s.id!==S.id).map(s=>({s,d:B.dist(S.lat,S.lon,s.lat,s.lon)})).filter(x=>x.d<=R_KM)
    .map(x=>{const P=near(x.s.lat,x.s.lon),f=worst(P,ts,x.s.elev),e=B.evalWin(x.s,W.Q.day||0,W.Q.win,W.SET.th);return Object.assign(x,{f,e})})
    .sort((a,b)=>a.f.lv-b.f.lv||((a.e&&a.e.lv)||0)-((b.e&&b.e.lv)||0)||a.d-b.d);
  /* nebelfreie Gebiete ohne Startplatz: freie Punkte, nächstgelegene je Richtung */
  const free=cells.filter(c=>c.lv===0).map(c=>Object.assign(c,{d:B.dist(S.lat,S.lon,c.lat,c.lon),b:B.bearing(S.lat,S.lon,c.lat,c.lon)}));
  const dirs={};for(const c of free.sort((a,b)=>a.d-b.d)){const r=B.rose(c.b);if(!dirs[r]&&c.d>3)dirs[r]=c}
  /* Startplatz: ab wann frei? */
  const P0=near(S.lat,S.lon);let clearAt=null;
  for(let t=ev.start;t<=ev.start+10*3600000;t+=3600000){if(worst(P0,[t],S.elev).lv===0){clearAt=t;break}}
  return{cells,F,site:worst(P0,ts,S.elev),top:med(tops),topLo:q(tops,.25),topHi:q(tops,.75),base:med(bases),nFog:cells.filter(c=>c.lv===2).length,n:cells.length,
    alts,free:Object.values(dirs).sort((a,b)=>a.d-b.d).slice(0,4),clearAt}}
/* Landeraum: Endpunkte der Trajektorien des gewählten Starts. Schätzung, wie sicher dort nebelfrei gelandet werden kann. */
function landing(S,A){const G=W.ST.gpxR;if(!G||G.site!==S.id||!G.tracks||!G.tracks.length||!A||!A.F||!A.F.P)return null;
  const ends=G.tracks.map(t=>t.path[t.path.length-1]).filter(Boolean);if(!ends.length)return null;const t=Math.max(...ends.map(e=>e.t)),ts=[Math.floor(t/36e5)*36e5,Math.floor(t/36e5)*36e5+36e5];
  const lat=ends.reduce((a,e)=>a+e.lat,0)/ends.length,lon=ends.reduce((a,e)=>a+e.lon,0)/ends.length,far=ends.filter(e=>B.dist(S.lat,S.lon,e.lat,e.lon)>R_KM+5).length;
  const near=A.F.P.filter(P=>ends.some(e=>B.dist(e.lat,e.lon,P.lat,P.lon)<=9));if(!near.length||far>ends.length/2)return{lat,lon,t,p:null,n:0,out:true};
  let free=0,knapp=0;for(const P of near){const f=worst(P,ts);if(f.lv===0)free++;else if(f.lv===1)knapp++}
  const fr=(free+0.5*knapp)/near.length,p=Math.round(Math.max(5,Math.min(90,8+82*fr))/5)*5;return{lat,lon,t,p,n:near.length,free,knapp,ends:ends.length}}
/* Nebelstart Schweiz: VRV-L Art. 24 (Untergrenze höchstens 200 m über dem Startplatz, Schicht höchstens 300 m dick, darüber Sichtflugbedingungen, nur Luftraum G), Art. 29 (Transponder), VABFP Art. 53 (Berechtigung) */
function legal(S,ev,A){const f=A.site,el=S.elev||0,baseAgl=f.ground||f.base==null?0:Math.max(0,f.base-el),thick=f.top!=null?Math.max(0,f.top-Math.max(f.base||el,el)):null;
  const mid=ev.idx&&S.h.cloud_cover_mid?Math.max(...ev.idx.map(i=>S.h.cloud_cover_mid[i]||0)):null;
  let zone=null;try{const top=f.top!=null?f.top:el+500;for(const z of(window.MapData&&window.MapData.zonesAll)||[]){if(!z.b||S.lat<z.b[0]||S.lat>z.b[1]||S.lon<z.b[2]||S.lon>z.b[3]||!B.pip(z.pts,S.lat,S.lon))continue;const fl=B.zLim?B.zLim(z,false,el):(+z.f||0)+(+z.fa===1?el:0);/* FL-Untergrenze vorsichtig (C-01) */if(fl<=top+50&&(/^[A-D]$/.test(z.cl||'')||/CTR|TMA|CTA/.test(z.ty||''))){zone=z;break}}}catch(e){}
  const c=[{t:'Untergrenze höchstens 200 m über dem Startplatz',v:'≈ '+r10(baseAgl)+' m',ok:baseAgl<=200},
    {t:'Nebelschicht höchstens 300 m dick',v:thick!=null?'≈ '+r10(thick)+' m':'Obergrenze im Modell nicht erkennbar',ok:thick!=null?thick<=300:false},
    {t:'Über dem Nebel Sichtflugbedingungen',v:f.deep?'keine klare Obergrenze':mid!=null?'mittelhohe Wolken '+Math.round(mid)+' %':'–',ok:!f.deep&&(mid==null||mid<50)},
    {t:'Luftraum Klasse G bis über den Nebel',v:zone?zone.n+' beginnt darunter':'keine Kontrollzone über dem Startplatz',ok:!zone}];
  return{c,ok:c.every(x=>x.ok)}}
/* Nebelmodell für das gewählte Fenster, falls schon geladen: Lage des Startplatzes (lv 2 = im Nebel) – sonst null */
function siteNow(S,ev){try{if(!S||!ev||!risk(ev))return null;const F=FOG[key(S,Math.min(8,(W.Q.day||0)+2))];if(!F||!F.P)return null;const A=analyse(S,ev);return A&&A.site?A.site:null}catch(e){return null}}
/* Feinraster (~1,2 km): Nebelschicht der umliegenden Modellpunkte gewichtet übertragen, Lage über/unter der Schicht mit dem echten Gelände */
const FC=new Map();
function fine(S,A){const ck=A.F.at+'|'+S.lat+'|'+S.lon+'|'+A.cells.map(c=>c.lv+':'+Math.round(c.top||0)).join(',');if(FC.has(ck))return FC.get(ck);
  const C=A.cells,cs=Math.cos(S.lat*Math.PI/180),dl=FINE/111,dn=dl/cs,n=Math.ceil(R_KM/FINE),minB=(W.SET.A&&W.SET.A.fogBase)||200,out=[];
  for(let y=-n;y<=n;y++)for(let x=-n;x<=n;x++){if((x*x+y*y)*FINE*FINE>R_KM*R_KM)continue;const lat=S.lat+y*dl,lon=S.lon+x*dn;
    const nb=C.map(c=>{const a=(c.lat-lat)*111,b=(c.lon-lon)*111*cs;return[a*a+b*b,c]}).sort((p,q)=>p[0]-q[0]).slice(0,4);
    let sw=0,fw=0,gw=0,tw=0,tv=0,bw=0,bv=0,ew=0,deep=0;
    for(const[d2,c]of nb){const w=1/(d2+4);sw+=w;ew+=w*(c.elev||0);if(c.base!=null){fw+=w;bv+=w*c.base;bw+=w;if(c.ground||c.flach)gw+=w;if(c.top!=null){tv+=w*c.top;tw+=w}else if(c.deep)deep+=w}}
    let lv=0,ab=false;
    if(fw/sw>=0.5){let e=null;try{e=B.elev(lat,lon)}catch(_){}if(e==null)e=ew/sw;
      const top=tw>deep?tv/tw:null;
      if(top!=null&&e>=top+30){lv=0;ab=true}
      else if(gw/fw>=0.5)lv=2;
      else{const agl=Math.max(0,bv/bw-e);lv=agl<minB?2:agl<minB+100?1:0}}
    out.push({lat,lon,dlat:dl,dlon:dn,color:lv===2?'rgba(150,156,168,.70)':lv===1?'rgba(235,175,45,.42)':ab?'rgba(255,214,90,.22)':'rgba(30,160,85,.14)'})}
  if(FC.size>6)FC.clear();FC.set(ck,out);return out}
function cellsFor(S,ev){if(!S||!ev||!risk(ev))return null;const A=analyse(S,ev);if(!A||!A.cells)return null;const G=A.F.G;
  let cells;try{cells=fine(S,A)}catch(e){cells=null}
  if(!cells||!cells.length)cells=A.cells.map(c=>({lat:c.lat,lon:c.lon,dlat:G.dl,dlon:G.dn,color:c.lv===2?'rgba(150,156,168,.68)':c.lv===1?'rgba(235,175,45,.40)':'rgba(30,160,85,.16)'}));
  return{cells,
    circle:{lat:S.lat,lon:S.lon,km:R_KM},marks:(()=>{const L=landing(S,A);return L&&L.p!=null?[{lat:L.lat,lon:L.lon,kind:'land',color:L.p>=70?'#18864b':L.p>=40?'#d49a00':'#cf2e22',label:'Landeraum '+W.fHM(L.t)+': nebelfrei ca. '+L.p+' %'}]:[]})()}}
function html(S,ev){
  if(!S||!ev)return'';
  if(ev.noFog)return'<div class="box l0" style="margin:4px 2px 10px">Nebel '+W.fDay(ev.start)+' '+(W.Q.win==='am'?'Morgen':'Abend')+': Webcams zeigen keinen Nebel – Nebelwarnung des Modells aufgehoben.</div>';
  if(!risk(ev))return'<div class="note" style="margin:4px 2px 10px">Nebel '+W.fDay(ev.start)+' '+(W.Q.win==='am'?'Morgen':'Abend')+': keine Nebelgefahr.'+(ev.camL&&B.fogRule(ev,W.SET.th,true)?' Gelernt: bei '+ev.camL.p+' % der letzten '+ev.camL.n+' Nebelwarnungen zeigten die Webcams hier keinen Nebel.':'')+'</div>';
  const fd=Math.min(8,(W.Q.day||0)+2),k=key(S,fd);
  const hd='<div class="card"><h2>Nebel · '+W.fDay(ev.start)+' '+(W.Q.win==='am'?'Morgen':'Abend')+'</h2>';
  if(!FOG[k]){load(S,fd);return hd+'<div class="note">Nebelgefahr – lade Nebelschicht im Umkreis von '+R_KM+' km …</div></div>'}
  if(FOG[k].busy)return hd+'<div class="note">Lade Nebelschicht im Umkreis von '+R_KM+' km …</div></div>';
  if(FOG[k].err)return hd+'<div class="box l1">Nebeldaten nicht geladen: '+esc(FOG[k].err)+'</div></div>';
  const A=analyse(S,ev),f=A.site,hm=W.fHM;
  const lvTxt=x=>x.nd?'Nebeldaten fehlen':x.above?'über dem Nebel':x.lv===2?(x.ground?'Nebel am Boden':'Decke tief, Basis '+r10(Math.max(0,x.base-(x.elev!=null?x.elev:0)))+' m ü. G.'):x.lv===1?'knapp':x.base!=null&&x.top!=null?'Hochnebel darüber':'frei';
  let h='<div class="card"><h2>Nebel · '+W.fDay(ev.start)+' '+(W.Q.win==='am'?'Morgen':'Abend')+'</h2>';
  if(A.top==null&&!A.nFog){h+='<div class="box l0">Im Umkreis von '+R_KM+' km kein Nebel im Modell (nur feuchte Luft).</div>'}
  else{
    h+='<div class="box l'+f.lv+'"><b>'+esc(S.n.split(' (')[0])+': '+(f.nd?'Nebeldaten fehlen – nicht beurteilbar':f.above?'über dem Nebel':f.lv===2?'im Nebel':f.lv===1?'knapp unter der Nebeldecke':'nebelfrei')+'</b>'+
      (A.top!=null?' · Nebelobergrenze ≈ <b>'+r10(A.top)+' m ü. M.</b>'+(A.topHi-A.topLo>=60?' ('+r10(A.topLo)+'–'+r10(A.topHi)+' m)':''):(A.nFog?' · flacher Bodennebel (≈ 100 m dick)':''))+
      (A.base!=null&&A.base>(S.elev||0)+30?' · Basis ≈ '+r10(A.base)+' m ü. M.':'')+
      (f.lv>0&&A.clearAt&&A.clearAt>ev.start?' · frei ab ≈ '+hm(A.clearAt):f.lv>0&&!A.clearAt?' · löst sich bis Mittag kaum auf':'')+'</div>';
    if(f.lv>=1&&!f.above&&!f.nd){const Lg=legal(S,ev,A),Ld=landing(S,A),pl=Ld&&Ld.p!=null?Ld.p:null,lv=!Lg.ok?2:pl==null?1:pl>=70?0:pl>=40?1:2;
      h+='<div class="box l'+lv+'"><b>Nebelstart (Durchstoss): '+(!Lg.ok?'nach den Vorgaben nicht zulässig':pl==null?'zulässig, Landeraum noch offen':pl>=70?'zulässig, nebelfreie Landung wahrscheinlich':pl>=40?'zulässig, nebelfreie Landung unsicher':'zulässig, aber Landeraum voraussichtlich im Nebel')+'</b>'+
        '<div class="fogchk">'+Lg.c.map(x=>'<div><span class="'+(x.ok?'fok':'fno')+'">'+(x.ok?'✔':'✘')+'</span> '+esc(x.t)+': <b>'+esc(x.v)+'</b></div>').join('')+'</div>'+
        (Ld?(Ld.p!=null?'<div class="fogp"><b>Nebelfreie Landung: ca. '+Ld.p+' %</b> · Landeraum der Trajektorien um '+hm(Ld.t)+': '+Ld.free+' von '+Ld.n+' Rasterpunkten frei'+(Ld.knapp?', '+Ld.knapp+' knapp':'')+'</div>':'<div class="fogp">Landeraum liegt ausserhalb des Nebelrasters ('+R_KM+' km) – Nebel dort nicht geprüft.</div>'):'<div class="fogp">Landeraum: erst sichtbar, wenn die Trajektorien gerechnet sind.</div>')+
        '<div class="note">Vorgaben: VRV-L Art. 24 und 29, VABFP Art. 53. Zusätzlich nötig: Nebelstartberechtigung, Transponder Mode S, Abflugverfahren nach Luftfahrthandbuch. Die Prozentzahl ist eine Schätzung aus einem Modell; Hochnebel wird oft unterschätzt – Webcams und Stationen im Landeraum prüfen.</div></div>'}
    h+='<div class="note">Nebelfrei: '+A.cells.filter(c=>c.lv===0).length+' von '+A.n+' Punkten im Umkreis '+R_KM+' km. Karte (Raster ca. 1 km, mit Gelände): grün = frei, hellgelb = über der Nebeldecke (Sonne), gelb = knapp, grau = Nebel.</div>';
  }
  if(A.alts.length)h+='<div class="tw"><table><tr><th></th><th>Startplatz im Umkreis</th><th>Distanz</th><th>Höhe</th><th>Nebel</th><th>Fenster</th></tr>'+
    A.alts.map(x=>'<tr><td>'+W.lamp(x.f.lv)+'</td><td><b>'+esc(x.s.n.split(' (')[0])+'</b></td><td>'+x.d.toFixed(0)+' km '+B.rose(B.bearing(S.lat,S.lon,x.s.lat,x.s.lon))+'</td><td>'+Math.round(x.s.elev||0)+' m</td><td>'+
      esc(lvTxt(Object.assign({elev:x.s.elev},x.f)))+'</td><td>'+(x.e?W.lamp(x.e.lv,0,x.e.nd)+' '+W.rN(x.e.wind)+'/'+W.rN(x.e.gust)+' km/h':'–')+'</td></tr>').join('')+'</table></div>';
  else h+='<div class="note">Kein weiterer Startplatz im Umkreis von '+R_KM+' km.</div>';
  if(A.free.length&&f.lv>0)h+='<div class="note"><b>Nebelfreie Gebiete:</b> '+A.free.map(c=>{const p=place(c.lat,c.lon);return(p?esc(p)+' ':'')+'('+c.d.toFixed(0)+' km '+B.rose(c.b)+', '+Math.round(c.elev)+' m'+(c.above?', über dem Nebel':'')+')'}).join(' · ')+'</div>';
  h+='<div class="note">Modelle unterschätzen Hochnebel oft – Webcams und Stationen prüfen.</div></div>';
  return h}
window.BWFOG={siteNow,landing,legal,risk,layer,load,analyse,cellsFor,html,grid,url,R_KM,FOG};
})();
