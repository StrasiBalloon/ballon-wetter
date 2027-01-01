/* Balloon Manager – Reiter «Ziel» (David 1.1.2027): Rückwärtsplanung. Man gibt an, WO und WANN man landen will und wie lange die Fahrt dauern soll –
   die App sagt, von wo man starten muss. Rechnung in zielcore.js (ohne Seite, getestet in test/t_zielkern.mjs).
   Wind: dieselben Modelle wie im Reiter Region (Windfeld um das Ziel), gemischt nach dem Strasi-Modell – also mit den Messstationen am Ziel gewichtet und
   am Boden korrigiert. Kein meteoblue (Entscheid David 27.12.2026).
   Seit 1.1.2027 abends (David: «gezeigt bekommen, wann man absteigen muss», Zwischenpunkte, «die Talwinde nutzen – ein Absteigen aus grosser Höhe macht da wenig Sinn»):
   - Fahrt in Abschnitten: oben anfahren, rechtzeitig absteigen, tief zum Ziel («Anflug im Tal»). Der Ablauf nennt Uhrzeit und Ort jedes Höhenwechsels.
   - Zwischenpunkte auf der Karte: die Fahrt führt dort durch; je Abschnitt sucht die Rechnung die Höhe, deren Wind zum nächsten Punkt trägt.
   - Talwind: bodennah (bis 300 m über Grund, gleitend bis 600 m) gilt der feine Bodenwind aus ICON-CH (1–2 km, MeteoSchweiz über Open-Meteo, nur 10-m-Wind
     verfügbar). Das ist eine Annahme: in 100–300 m über Grund ist der Talwind oft stärker als am Boden. Abschaltbar; fehlt ICON-CH, rechnen die Modelle allein.
   - Startpunkt am Berg: die Rechnung nimmt den nächsten Talboden (ZIEL.valley) und plant von dort neu.
   Ergebnis: je Fahrhöhe ein Startpunkt (Linie = kürzere/längere Fahrt), der Umriss des Startgebiets, die eigenen Startplätze darin, der Ablauf und die Seitenansicht. */
(function(){
'use strict';
const W=window.BW,B=window.B,ZC=window.ZIEL;if(!W||!B||!ZC)return;
const SET=W.SET,esc=s=>W.esc(s),$=s=>document.querySelector(s);
SET.ziel=Object.assign({tgt:null,day:1,hm:'09:00',dur:60,maxAlt:3000,app:30,appAgl:300,tal:true,wps:[]},SET.ziel||{});if(!Array.isArray(SET.ziel.wps))SET.ziel.wps=[];
const ST={busy:false,msg:'',err:'',res:null,sel:null,pend:null};
const Un=()=>window.U,isFt=()=>!!(Un()&&Un().unit&&Un().unit('alt')==='ft');
const fA=z=>Un()?Un().fmt('alt',z,{dec:0}):Math.round(z)+' m',fW=ms=>Un()?Un().fmt('wind',ms):Math.round(ms*3.6)+' km/h',fKm=k=>Un()?Un().fmt('dist',k,{dec:k<10?1:0}):(k<10?k.toFixed(1):Math.round(k))+' km';
const COL=['#235fb5','#18864b','#b97a00','#d9641a','#cf2e22','#8e24aa','#5d2a86','#00838f','#6d4c41','#444b55'],SELC='#c2185b',WPC='#6a1b9a';
const DUR=[30,45,60,90,120,180],APP=[0,15,30,45,60],CLIMB=2,SINK=2,TAL_LO=300,TAL_HI=600,WPMAX=3;
const ALT=()=>isFt()?[5000,6500,8000,10000,13000,16000].map(f=>Math.round(f*0.3048)):[1500,2000,2500,3000,4000,5000];
const AGL=()=>isFt()?[500,1000,1500,2000].map(f=>Math.round(f*0.3048)):[150,300,450,600];
const tz=()=>{const T=SET.ziel.tgt;return T?(T.tz||B.zoneAt(T)||null):null};
const tArr=()=>{const Q=SET.ziel,z=tz();return B.zwall(B.zday(Date.now()+(+Q.day||0)*864e5,z)+'T'+(/^\d\d:\d\d$/.test(Q.hm)?Q.hm:'09:00'),z)};
const place=(lat,lon)=>{try{return window.BWF&&window.BWF.placeTxt?String(window.BWF.placeTxt(lat,lon)||''):''}catch(e){return''}};
const short=n=>String(n||'').split(' (')[0],fHM=t=>W.fHM(Math.round(t/60000)*60000);
/* Eigene Startplätze (Profil) samt denen der Vorlage; ohne Doppelte */
function mySites(){const L=[],add=(n,lat,lon,elev)=>{lat=+lat;lon=+lon;if(!isFinite(lat)||!isFinite(lon)||L.some(q=>Math.abs(q.lat-lat)<1e-4&&Math.abs(q.lon-lon)<1e-4))return;L.push({n:short(n),lat,lon,elev:elev!=null&&isFinite(+elev)?+elev:null})};
  (Array.isArray(SET.sites)?SET.sites:[]).forEach(s=>{if(s&&!s.only)add(s.n,s.lat,s.lon,s.elev)});try{(W.sites?W.sites():[]).forEach(s=>add(s.n,s.lat,s.lon,s.elev0))}catch(e){}return L}
/* Zwischenpunkte in Flugrichtung: der vom Ziel entfernteste zuerst */
function wpsFlight(){const T=SET.ziel.tgt;if(!T)return[];return SET.ziel.wps.map((w,i)=>({lat:+w.lat,lon:+w.lon,i})).filter(w=>isFinite(w.lat)&&isFinite(w.lon)).sort((a,b)=>B.dist(T.lat,T.lon,b.lat,b.lon)-B.dist(T.lat,T.lon,a.lat,a.lon))}

/* ---------- Talwind: feines Feld des Bodenwinds (ICON-CH, 10 m) um das Ziel ---------- */
async function chField(tgt,half,fd){const n=8,sy=half/n/111.32,sx=sy/Math.cos(tgt.lat*Math.PI/180),lats=[],lons=[];for(let k=-n;k<=n;k++){lats.push(+(tgt.lat+k*sy).toFixed(4));lons.push(+(tgt.lon+k*sx).toFixed(4))}
  const pts=[];for(const a of lats)for(const b of lons)pts.push([a,b]);const CK=[];for(let i=0;i<pts.length;i+=60)CK.push(pts.slice(i,i+60));
  const url=P=>'https://api.open-meteo.com/v1/forecast?latitude='+P.map(p=>p[0]).join(',')+'&longitude='+P.map(p=>p[1]).join(',')+'&hourly=wind_speed_10m,wind_direction_10m&models=meteoswiss_icon_seamless&forecast_days='+Math.min(5,fd)+'&wind_speed_unit=kmh&timezone=GMT';
  const S=[].concat(...await Promise.all(CK.map(P=>W.om(url(P),undefined,'Ziel').then(B.parseOM))));if(S.length!==pts.length||!S[0].t||S[0].t.length<2)return null;
  const t=S[0].t,nh=t.length,N=pts.length,u=new Float32Array(N*nh),v=new Float32Array(N*nh),ny=lats.length,nx=lons.length,dt=t[1]-t[0];let good=0;
  S.forEach((s,i)=>{const sp=(s.h&&s.h.wind_speed_10m)||[],dd=(s.h&&s.h.wind_direction_10m)||[];for(let k=0;k<nh;k++){const a=sp[k],d=dd[k];if(a==null||d==null){u[i*nh+k]=NaN;v[i*nh+k]=NaN}else{const m=a/3.6,r=d*Math.PI/180;u[i*nh+k]=-m*Math.sin(r);v[i*nh+k]=-m*Math.cos(r);good++}}});
  if(good<N*nh*0.2)return null;
  /* Wert am Ort zur Zeit: [u,v,Gewicht am Rand] – am Rand des feinen Felds klingt der Talwind über zwei Maschen aus */
  const at=(lat,lon,tt)=>{const fy=(lat-lats[0])/(lats[1]-lats[0]),fx=(lon-lons[0])/(lons[1]-lons[0]),ft=(tt-t[0])/dt;if(!(fy>=0&&fx>=0&&fy<=ny-1&&fx<=nx-1&&ft>=0&&ft<=nh-1))return null;
    const iy=Math.min(ny-2,fy|0),ix=Math.min(nx-2,fx|0),it=Math.min(nh-2,ft|0),wy=fy-iy,wx=fx-ix,wt=ft-it;let U0=0,V0=0;
    for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++){const o=((iy+a)*nx+ix+b)*nh+it+c,x=u[o];if(x!==x)return null;const w=(a?wy:1-wy)*(b?wx:1-wx)*(c?wt:1-wt);U0+=w*x;V0+=w*v[o]}
    return[U0,V0,Math.max(0,Math.min(1,Math.min(fy,fx,ny-1-fy,nx-1-fx)/2))]};
  return{at,half}}
/* Wind mit Talwind-Schicht: bis TAL_LO über Grund der Bodenwind des feinen Felds, bis TAL_HI gleitend zum Modellwind, darüber nur die Modelle */
const talOf=(base,CH,ground)=>!CH?base:(lat,lon,z,t)=>{const w=base(lat,lon,z,t);if(!w)return w;const g=ground(lat,lon);if(g==null||!isFinite(g))return w;const agl=z-g;if(agl>=TAL_HI)return w;
  const c=CH.at(lat,lon,t);if(!c)return w;const f=(agl<=TAL_LO?1:(TAL_HI-agl)/(TAL_HI-TAL_LO))*c[2];return[w[0]+(c[0]-w[0])*f,w[1]+(c[1]-w[1])*f]};

/* Talboden zum Startpunkt – nur mit feinem Gelände (30 bis 90 m, über /api/dem): die eingebauten groben Raster kennen keine Täler und würden Scheintäler liefern.
   Feines Gelände wird nur nachgeladen, wo das vorhandene schon Berge zeigt (mindestens 250 m Höhenunterschied im Umkreis von 3 km). */
async function talPoint(S,ground,say){const c=Math.cos(S.lat*Math.PI/180);let mn=Infinity,mx=-Infinity;
  for(let a=0;a<=8;a++){const r=a<8?3:0,an=a*Math.PI/4,g=ground(S.lat+r*Math.cos(an)/111.32,S.lon+r*Math.sin(an)/(111.32*c));if(g!=null&&isFinite(g)){if(g<mn)mn=g;if(g>mx)mx=g}}
  if(!(mx-mn>=250))return null;
  if(B.vfVal(S.lat,S.lon)==null&&window.BWDEM&&window.BWDEM.around){if(say)say('Lade feines Gelände am Startpunkt …');try{await window.BWDEM.around(S.lat,S.lon,0.07)}catch(e){}}
  if(B.vfVal(S.lat,S.lon)==null)return null;
  return ZC.valley(ground,S.lat,S.lon)}

/* Meldung aus der Planung (kein Ladefehler): wird ohne den Vorsatz «Fehler beim Laden» gezeigt */
const planErr=m=>{const e=new Error(m);e.plan=true;return e};
/* ---------- Rechnung ---------- */
async function run(){if(ST.busy)return;const Q=SET.ziel,T=Q.tgt;if(!T){ST.err='Zuerst ein Ziel wählen.';render();return}
  try{W.newAct&&W.newAct('ziel')}catch(e){}
  ST.busy=true;const JB=W.jobStart(ST),ck=()=>W.jobLive(JB),say=t=>{if(!JB.c){ST.msg=t;render()}};ST.err='';ST.errs=null;ST.res=null;ST.sel=null;say('Lade Gelände …');
  try{
    try{if(window.BWF&&window.BWF.ensureDemAround)await window.BWF.ensureDemAround(T.lat,T.lon,say)}catch(e){}ck();
    const g0=B.elev(T.lat,T.lon),tgt={lat:+T.lat,lon:+T.lon,elev:g0!=null?g0:(T.elev!=null?+T.elev:500),n:T.n};
    const tA=tArr();if(!isFinite(tA))throw planErr('Ankunftszeit nicht lesbar.');if(tA<Date.now())throw planErr('Die Ankunft liegt in der Vergangenheit – bitte einen späteren Tag oder eine spätere Zeit wählen.');
    const D=+Q.dur||60,d0=Math.max(20,D-30),d1=D+30,f=d1<=75?1:d1<=135?2:3,Ds=[];for(let d=d0;d<=d1+1e-6;d+=10)Ds.push(d);if(!Ds.includes(D))Ds.push(D);Ds.sort((a,b)=>a-b);
    const zMax=Math.max(+Q.maxAlt||3000,tgt.elev+400),RG=W.regGrid(),lats=RG.dy.map(d=>+(tgt.lat+d*f).toFixed(4)),lons=RG.dx.map(d=>+(tgt.lon+d*f).toFixed(4));
    const pl=zMax>3900?[950,925,900,850,800,700,600,500,400]:B.PL_REG,fd=tA-Date.now()<2*864e5?3:8;/* nur zwei Längen: so trifft ein anderer Ankunftstag meist die schon geladenen Daten */
    const wps=wpsFlight(),wpFar=wps.length?B.dist(tgt.lat,tgt.lon,wps[0].lat,wps[0].lon):0;
    say('Lade den Höhenwind der Modelle …');
    /* Talwind gleichzeitig laden; scheitert er (Gebiet, Zeitraum, Tarif), rechnen die Modelle allein */
    const chP=Q.tal!==false?chField(tgt,Math.min(30,Math.max(16,wpFar+6)),fd).catch(()=>null):Promise.resolve(null);
    const mods=(W.modelsAt?W.modelsAt({lat:tgt.lat,lon:tgt.lon}):W.MODELS).filter(m=>m[0]!=='mb'),flds={},errs=[];
    await Promise.all(mods.map(async m=>{try{const F=await W.fetchField(lats,lons,m[0],pl,false,fd,'Ziel');if(F.tv0===Infinity)errs.push([m[1],'keine Höhenwinde']);else if(!B.fieldCovers(F,tA-(d1+30)*60000,tA))errs.push([m[1],'reicht nicht bis zur Ankunft']);else flds[m[0]]=F}catch(e){if(e&&e.cancel)throw e;errs.push([m[1],W.errText?W.errText(e):String(e&&e.message||e)])}}));ck();
    const ids=Object.keys(flds);if(!ids.length){ST.errs=errs;throw new Error('Kein Windfeld für diese Ankunftszeit.')}
    const CH=await chP;ck();
    /* Strasi am Ziel: Modelle nach Trefferquote an den Messstationen gewichtet, Bodenkorrektur bis 600 m über Grund */
    say('Gewichte die Modelle mit den Messstationen am Ziel …');let X=null;try{X=await W.strasiSite({lat:tgt.lat,lon:tgt.lon,elev:tgt.elev})}catch(e){}ck();
    let parts=((X&&X.mods)||[]).filter(m=>flds[m.id]&&m.share>0).map(m=>({F:flds[m.id],id:m.id,share:m.share,corr:m.corr||null}));
    if(!parts.length)parts=ids.map(id=>({F:flds[id],id,share:1,corr:null}));{const sw=parts.reduce((a,p)=>a+p.share,0);parts.forEach(p=>p.share/=sw)}
    const F0=parts[0].F,FB={blend:parts,elev:tgt.elev,near:{lat:tgt.lat,lon:tgt.lon},bucket:window.Strasi&&window.Strasi.bucket,lats:F0.lats,lons:F0.lons,tv0:Math.max.apply(null,parts.map(p=>p.F.tv0)),tv1:Math.min.apply(null,parts.map(p=>p.F.tv1)),single:false};
    const ground=(lat,lon)=>B.elev(lat,lon),mOf=F=>(lat,lon,z,t)=>B.fieldOutside(F0,lat,lon)||t<F.tv0-1||t>F.tv1+3600000?null:B.windF(F,lat,lon,z,t),wOf=F=>talOf(mOf(F),CH,ground),wind=wOf(FB);
    const step=isFt()?152.4:100,L=ZC.levels(tgt.elev,zMax,step,10),O={climb:CLIMB,sink:SINK},rows=[],blocked=[];let cut=0;
    /* Nie durch den Berg (David 1.1.2027): eine Fahrt, die auf Fahrhöhe ans Gelände kommt (unter 30 m) oder irgendwo unter dem Gelände läge, wird nicht angeboten. */
    const bad=r=>!!(r&&(r.hit||ZC.thru(r,ground)));
    /* feste Abschnitte vor dem Ziel: über die Zwischenpunkte – oder, ohne Zwischenpunkte, der Anflug tief im Tal */
    const A=+Q.app||0,zA=Math.round((tgt.elev+(+Q.appAgl||300))/step)*step;let rest=[],wpInfo=[];
    if(wps.length){say('Suche die Höhen über die Zwischenpunkte …');await new Promise(r=>setTimeout(r,0));const Lw=[];for(let z=Math.ceil((tgt.elev+100)/step)*step;z<=zMax+1e-6&&Lw.length<45;z+=step)Lw.push(z);
      const c=ZC.chain(wind,ground,tgt,tA,wps,Lw,d1-10);if(!c)throw planErr('Ein Zwischenpunkt liegt ausserhalb des Rechengebiets.');
      if(c.used>D-12)throw planErr('Die Strecke über die Zwischenpunkte dauert schon '+Math.round(c.used)+' min – bitte eine längere Fahrtdauer wählen.');
      rest=c.legs.map(l=>({z:l.z,min:l.min}));wpInfo=c.legs.map(l=>({lat:wps[l.wp].lat,lon:wps[l.wp].lon,z:l.z,min:l.min,miss:l.miss,hit:l.hit}))}
    else if(A>0&&zA<zMax-step)rest=[{z:zA,min:A}];
    const sumR=rest.reduce((a,l)=>a+l.min,0),sinkL=rest.length?Math.max(0,(rest[rest.length-1].z-tgt.elev)/SINK)/60:0;
    /* Startpunkt für Reisehöhe z und Fahrtdauer d: tiefe Höhen (bis zur Anflughöhe) fahren die ganze Strecke tief */
    const one=(w,z,d)=>{if(!rest.length||(!wps.length&&z<=zA+1))return ZC.seek(w,ground,tgt,tA,z,d,O);const m1=d-sumR-sinkL;return m1<3?null:ZC.seekL(w,ground,tgt,tA,{z,min:m1},rest,O)};
    for(let i=0;i<L.length;i++){say('Fahrhöhe '+(i+1)+' von '+L.length+' wird gerechnet …');await new Promise(r=>setTimeout(r,0));ck();const z=L[i],pts=[];let mid=null;
      for(const d of Ds){const r=one(wind,z,d);if(r){pts.push({lat:r.site.lat,lon:r.site.lon,d});if(d===D)mid=r}}
      if(!mid){cut++;continue}
      /* Gelände im Weg: zuerst den Anflug höher legen (tiefste freie Anflughöhe), sonst ohne tiefen Anflug direkt absteigen. Hilft beides nicht, entfällt die Höhe. */
      let restZ=rest,appUp=null;
      if(bad(mid)&&!wps.length&&rest.length&&z>zA+1){
        for(let zz=zA+step;zz<z-1;zz+=step){const m1=D-A-Math.max(0,(zz-tgt.elev)/SINK)/60;if(m1<3)break;const c=ZC.seekL(wind,ground,tgt,tA,{z,min:m1},[{z:zz,min:A}],O);if(c&&!bad(c)){mid=c;restZ=[{z:zz,min:A}];appUp={z:zz};break}}
        if(bad(mid)){const c=ZC.seek(wind,ground,tgt,tA,z,D,O);if(c&&!bad(c)){mid=c;restZ=[];appUp={direct:true}}}}
      /* Streuung: derselbe Startpunkt je Einzelmodell – je näher beisammen, desto verlässlicher die Höhe */
      const per=[];for(const p of parts){if(parts.length<2)break;const r=one(wOf(p.F),z,D);if(r)per.push({id:p.id,lat:r.site.lat,lon:r.site.lon,km:B.dist(mid.site.lat,mid.site.lon,r.site.lat,r.site.lon)})}
      /* Startpunkt am Berg: den nächsten Talboden nehmen (David 1.1.2027) und von dort neu planen – zuerst mit dieser Reisehöhe, sonst mit freien Höhen.
         Erreicht die Fahrt das Ziel von keinem Talboden auf 2 km, bleibt der berechnete Punkt stehen und wird als «am Berg» gekennzeichnet. */
      let fl=mid,tal=null,berg=false;const V=await talPoint(mid.site,ground,say);ck();
      if(V){const site={lat:V.lat,lon:V.lon,elev:V.elev},SO={levels:[z],durMin:d0,durMax:d1,climb:CLIMB,sink:SINK,tol:300},SA=Object.assign({},SO,{levels:L});
        let q=ZC.solveL(wind,ground,site,tgt,tA,wps.length||z>zA+1?restZ:[],SO);
        if(!q||q.none||q.miss>=500||bad(q))for(const c of[restZ.length?ZC.solveL(wind,ground,site,tgt,tA,restZ,SA):null,wps.length?null:ZC.solve(wind,ground,site,tgt,tA,SA)])if(c&&!c.none&&(!q||q.none||(bad(c)!==bad(q)?!bad(c):c.miss<q.miss)))q=c;
        if(q&&!q.none&&q.miss<2000&&!bad(q)){q.site=site;fl=q;tal={km:V.km,drop:V.drop,lat:mid.site.lat,lon:mid.site.lon}}else berg=true}
      if(bad(fl)){blocked.push({z,top:Math.max.apply(null,fl.path.map(p=>p.g!=null&&isFinite(p.g)?p.g:-1e9))});continue}
      const km=B.dist(tgt.lat,tgt.lon,fl.site.lat,fl.site.lon);let len=0;for(let k=1;k<fl.path.length;k++)len+=B.dist(fl.path[k-1].lat,fl.path[k-1].lon,fl.path[k].lat,fl.path[k].lon);
      rows.push({z,pts,r:fl,tal,berg,appUp,km,br:B.bearing(tgt.lat,tgt.lon,fl.site.lat,fl.site.lon),ms:len*1000/Math.max(60,fl.dur*60),per,spread:per.length?Math.max.apply(null,per.map(q=>q.km)):null,
        lv:tal?(fl.miss<500?0:1):berg?1:fl.minAgl!=null&&fl.minAgl<150?1:0})}
    if(!rows.length&&blocked.length)throw planErr('Bis '+fA(zMax)+' führt jede Fahrt durch Gelände (auf dem Weg bis '+fA(Math.max.apply(null,blocked.map(b=>b.top)))+') – bitte eine grössere Höchste Fahrhöhe oder eine andere Fahrtdauer wählen.');
    if(!rows.length)throw planErr(cut?'Für diese Fahrtdauer liegt der Startpunkt auf jeder Höhe ausserhalb des Rechengebiets oder unter dem Gelände – bitte eine kürzere Fahrt oder eine andere Höchsthöhe wählen.':'Keine Fahrhöhe zwischen Gelände und Höchsthöhe.');
    const all=[].concat(...rows.map(r=>r.pts)),H=ZC.hull(all);
    /* eigene Startplätze im oder am Startgebiet: bester Plan – mit den festen Abschnitten, sonst mit einer oder zwei freien Höhen */
    say('Prüfe deine Startplätze …');await new Promise(r=>setTimeout(r,0));ck();
    const near=mySites().map(s=>({s,d:ZC.hullDist(H,s.lat,s.lon)})).filter(x=>x.d<=8&&!B.fieldOutside(F0,x.s.lat,x.s.lon)).sort((a,b)=>a.d-b.d).slice(0,6),own=[],ownBad=[];
    for(const x of near){const e=B.elev(x.s.lat,x.s.lon),site={lat:x.s.lat,lon:x.s.lon,elev:e!=null?e:(x.s.elev!=null?x.s.elev:tgt.elev),n:x.s.n},SO={levels:L,durMin:d0,durMax:d1,climb:CLIMB,sink:SINK,tol:300};
      let r=rest.length?ZC.solveL(wind,ground,site,tgt,tA,rest,SO):null;if(!r||r.none||(!wps.length&&r.miss>=500)){const q=wps.length?null:ZC.solve(wind,ground,site,tgt,tA,SO);if(q&&!q.none&&(!r||r.none||q.miss<r.miss))r=q}
      if(r&&!r.none){if(bad(r))ownBad.push(site.n);else own.push({site,r,lv:r.miss<500?0:r.miss<2000?1:2})}}
    own.sort((a,b)=>a.lv-b.lv||a.r.miss-b.r.miss);
    const res={tgt,tA,D,d0,d1,rows,H,own,ownBad,blocked,cut,errs,rest,wps:wpInfo,zA,app:wps.length?0:(rest.length?A:0),tal:CH?{half:CH.half}:null,talAsk:Q.tal!==false,
      strasi:X?{n:X.nSt||0,stn:(X.stn||[]).slice(0,4),from:X.from||''}:null,mods:parts.map(p=>({id:p.id,n:(mods.find(m=>m[0]===p.id)||[0,p.id])[1],share:p.share})),ext:Math.round(RG.ext*f),wind,ch:null};
    /* Vorauswahl: ein eigener Startplatz, der passt (das kann man sofort brauchen) – sonst die verlässlichste Höhe */
    ST.res=res;ST.sel=own.length&&own[0].lv<2?{k:'own',i:0}:{k:'row',i:bestRow(res)};ST.busy=false;ST.msg='';render();
    chLoad(res,fd).then(()=>{if(ST.res===res)render()}).catch(()=>{});
  }catch(e){if(JB.c||(e&&e.cancel))return;ST.busy=false;ST.msg='';ST.err=e&&e.plan?e.message:W.errText?W.errText(e):String(e&&e.message||e);render()}}
/* Vorauswahl: die Höhe, auf der die Modelle am besten übereinstimmen und das Gelände frei ist; bei Gleichstand die tiefere */
function bestRow(R){let b=0,bs=Infinity;R.rows.forEach((r,i)=>{const s=(r.lv*100)+(r.spread!=null?r.spread:3)+i*0.05;if(s<bs){bs=s;b=i}});return b}
/* Bodenwind ICON-CH (1–2 km) am Ziel zur Ankunft und an jedem Startpunkt zur Startzeit; daneben der Bodenwind der Rechnung. Im feinen Talwind-Feld ist das
   derselbe Wind (keine Abweichung); Startpunkte ausserhalb rechnen bodennah mit den Modellen – dort zeigt die Abweichung einen möglichen Talwind. */
async function chLoad(R,fd){const P=[[R.tgt.lat,R.tgt.lon,R.tA,R.tgt.elev]].concat(R.rows.map(r=>[r.r.site.lat,r.r.site.lon,r.r.t0,r.r.site.elev]),R.own.map(o=>[o.site.lat,o.site.lon,o.r.t0,o.site.elev]));
  const u='https://api.open-meteo.com/v1/forecast?latitude='+P.map(p=>p[0].toFixed(4)).join(',')+'&longitude='+P.map(p=>p[1].toFixed(4)).join(',')+'&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&models=meteoswiss_icon_seamless&forecast_days='+Math.min(5,fd)+'&wind_speed_unit=kmh&timezone=GMT';
  let S;try{S=B.parseOM(await W.om(u,undefined,'Ziel'))}catch(e){R.ch={none:true};return}
  if(!S||S.length!==P.length){R.ch={none:true};return}
  const at=(s,t)=>{if(!s||!s.t||!s.h)return null;let i=-1,bd=5400000;for(let k=0;k<s.t.length;k++){const d=Math.abs(s.t[k]-t);if(d<bd){bd=d;i=k}}if(i<0)return null;const v=s.h.wind_speed_10m&&s.h.wind_speed_10m[i],dd=s.h.wind_direction_10m&&s.h.wind_direction_10m[i],gu=s.h.wind_gusts_10m&&s.h.wind_gusts_10m[i];return v==null||dd==null?null:{ms:v/3.6,dd,gu:gu!=null?gu/3.6:null}};
  const cmp=(p,s)=>{const c=at(s,p[2]);if(!c)return null;const w=R.wind(p[0],p[1],p[3]+10,p[2]);if(w){c.cms=Math.hypot(w[0],w[1]);c.cdd=(Math.atan2(-w[0],-w[1])/Math.PI*180+360)%360;const da=Math.abs(((c.dd-c.cdd)%360+540)%360-180);c.off=(Math.max(c.ms,c.cms)>=2&&da>60)||Math.abs(c.ms-c.cms)>3}return c};
  const o={tgt:cmp(P[0],S[0]),rows:R.rows.map((r,i)=>cmp(P[1+i],S[1+i])),own:R.own.map((x,i)=>cmp(P[1+R.rows.length+i],S[1+R.rows.length+i]))};
  R.ch=o.tgt||o.rows.some(Boolean)?o:{none:true}}

/* ---------- Anzeige ---------- */
function dayOpts(){const z=tz()||undefined,now=Date.now(),wd=['So','Mo','Di','Mi','Do','Fr','Sa'];return[0,1,2,3,4,5,6].map(d=>{const t=B.zparts(now+d*864e5,z);return'<option value="'+d+'"'+(d===(+SET.ziel.day||0)?' selected':'')+'>'+(d===0?'Heute ':d===1?'Morgen ':'')+wd[t.wd]+' '+String(t.d).padStart(2,'0')+'.'+String(t.mo).padStart(2,'0')+'.</option>'}).join('')}
function render(){const z=tz();return z?B.zrun(z,render0):render0()}
function render0(){const el=$('#z-head');if(!el)return;const Q=SET.ziel,T=Q.tgt,A=ALT(),G=AGL(),nW=Q.wps.length,sel=(a,b)=>Math.abs(a-b)<60?' selected':'',OP=W.ST.open||{};
  let h='<div class="card zin"><h2>Wo und wann willst du landen?</h2>'+W.pickBox('ziel')+
    '<div class="grid2 stepgrid zgrid"><label>Ankunft am <select data-zq="day" data-num="1">'+dayOpts()+'</select></label><label>Ortszeit am Ziel <input type="time" data-zq="hm" value="'+esc(Q.hm)+'" step="300"></label>'+
    '<label>Fahrtdauer <select data-zq="dur" data-num="1">'+DUR.map(x=>'<option value="'+x+'"'+(x===+Q.dur?' selected':'')+'>'+x+' min</option>').join('')+'</select></label>'+
    '<label>Höchste Fahrhöhe <select data-zq="maxAlt" data-num="1">'+A.map(x=>'<option value="'+x+'"'+sel(x,Q.maxAlt)+'>'+fA(x)+'</option>').join('')+'</select></label>'+
    '<label>Anflug im Tal <select data-zq="app" data-num="1"'+(nW?' disabled title="Mit Zwischenpunkten bestimmt der letzte Punkt den Anflug"':'')+'>'+APP.map(x=>'<option value="'+x+'"'+(x===(+Q.app||0)?' selected':'')+'>'+(x?x+' min tief':'direkt')+'</option>').join('')+'</select></label></div>'+
    '<details class="more zmore" data-open="zielMore"'+(OP.zielMore?' open':'')+'><summary>Weitere Einstellungen</summary><div class="grid2 stepgrid zgrid"><label>Anflughöhe über dem Ziel <select data-zq="appAgl" data-num="1">'+G.map(x=>'<option value="'+x+'"'+(Math.abs(x-(+Q.appAgl||300))<30?' selected':'')+'>'+fA(x)+'</option>').join('')+'</select></label>'+
      '<label class="zchk"><input type="checkbox" data-zq="tal" data-bool="1"'+(Q.tal!==false?' checked':'')+'> <span>Talwind: bodennah mit ICON-CH rechnen</span></label></div></details>'+
    '<div class="row" style="margin-top:10px"><button type="button" id="z-run" class="pri"'+(ST.busy||!T?' disabled':'')+'>Startgebiet berechnen</button>'+(ST.busy?W.stopBtn('z-stop'):'')+(!T?'<span class="note">Zuerst ein Ziel wählen.</span>':'')+'</div>'+
    (ST.busy&&ST.msg?'<div class="note zmsg" role="status">'+esc(ST.msg)+'</div>':'')+(ST.err?'<div class="box l2" role="alert"><div>'+esc(ST.err)+'</div>'+errList(ST.errs)+'</div>':'')+'</div>';
  el.innerHTML=h;resHtml();draw()}
const rose=d=>B.rose(d),errList=E=>(E||[]).map(e=>'<div class="note"><span data-noi18n>'+esc(e[0])+'</span>: <span>'+esc(e[1])+'</span></div>').join('');
function chTxt(c){if(!c)return'';return'<span class="zch'+(c.off?' off':'')+'">aus '+rose(c.dd)+' '+fW(c.ms)+(c.gu!=null&&c.gu>c.ms+1.5?' <span class="note">Böen '+fW(c.gu)+'</span>':'')+'</span>'}
/* Ablauf: was wann zu tun ist – vor allem, wann und wo abgestiegen wird */
/* Steig- bzw. Sinkrate eines Höhenwechsels, immer in m/s (David 1.1.2027: «Steig- bzw. Sinkraten eingeblendet haben in m/s») */
const fVs=v=>v?(v>0?'↑ ':'↓ ')+Math.abs(v).toFixed(1)+' m/s':'';
function stepsHtml(r,R){const E=ZC.events(r,R.tgt);return'<ol class="zsteps">'+E.map(e=>{const pl=e.k==='ab'||e.k==='auf'?place(e.lat,e.lon):'';
    const tx=e.k==='start'?'<span>Start</span> · <span>steigen auf '+fA(e.z)+'</span>':e.k==='ab'?'<b>absteigen auf '+fA(e.z)+'</b>':e.k==='auf'?'<b>steigen auf '+fA(e.z)+'</b>':e.k==='ldg'?'<b>absteigen zur Landung</b>':'<span>Landung</span>';
    return'<li class="zs-'+e.k+'"><time>'+esc(fHM(e.t))+'</time><span class="zst">'+tx+(e.vs?' <span class="zvs">'+fVs(e.vs)+'</span>':'')+(e.km!=null&&e.km>=0.3?' · <span>'+fKm(e.km)+' vor dem Ziel</span>':'')+(pl?' · <span class="note">'+esc(pl)+'</span>':'')+'</span></li>'}).join('')+'</ol>'}
/* Seitenansicht: Gelände unter der Fahrt, Fahrhöhe, Höhenwechsel mit Uhrzeit */
function sideSvg(r,R){const P=r.path;if(!P||P.length<3)return'';const host=$('#z-res'),W0=Math.max(300,Math.min(900,((host&&host.clientWidth)||720)-46)),H0=200,ml=54,mr=10,mt=36,mb=24,X=[0];
  for(let i=1;i<P.length;i++)X.push(X[i-1]+B.dist(P[i-1].lat,P[i-1].lon,P[i].lat,P[i].lon));
  const tot=Math.max(0.3,X[X.length-1]),G=P.map(p=>p.g!=null&&isFinite(p.g)?p.g:R.tgt.elev),zLo=Math.floor((Math.min.apply(null,G)-60)/100)*100,zHi=Math.ceil((Math.max.apply(null,P.map(p=>p.alt))+100)/100)*100;
  const x=k=>ml+(W0-ml-mr)*k/tot,y=z=>mt+(H0-mt-mb)*(1-(z-zLo)/(zHi-zLo)),n1=v=>v.toFixed(1);
  const terr='M'+n1(x(0))+','+n1(y(zLo))+P.map((p,i)=>'L'+n1(x(X[i]))+','+n1(y(G[i]))).join('')+'L'+n1(x(tot))+','+n1(y(zLo))+'Z',line=P.map((p,i)=>(i?'L':'M')+n1(x(X[i]))+','+n1(y(p.alt))).join('');
  /* Achsen: Höhe und Strecke in der gewählten Einheit */
  const uA=isFt()?0.3048:1,spanU=(zHi-zLo)/uA,stA=[100,200,500,1000,2000,5000].find(s=>spanU/s<=4.5)||5000;let ax='';
  for(let v=Math.ceil(zLo/uA/stA)*stA;v*uA<=zHi+1;v+=stA)ax+='<line class="ax" x1="'+ml+'" x2="'+(W0-mr)+'" y1="'+n1(y(v*uA))+'" y2="'+n1(y(v*uA))+'"/><text x="'+(ml-6)+'" y="'+n1(y(v*uA)+4)+'" text-anchor="end">'+fA(v*uA)+'</text>';
  const uD=Un()&&Un().to?Un().to('dist',1):1,totU=tot*uD,stD=[0.5,1,2,5,10,20,50].find(s=>totU/s<=7)||100,uN=Un()&&Un().unit?Un().unit('dist'):'km';
  for(let v=0;v<=totU+1e-6;v+=stD)ax+='<text x="'+n1(x(v/uD))+'" y="'+(H0-7)+'" text-anchor="'+(v===0?'start':'middle')+'">'+(stD<1?v.toFixed(1):v)+(v+stD>totU+1e-6?' '+uN:'')+'</text>';
  /* Höhenwechsel */
  const E=ZC.events(r,R.tgt),multi=E.some(e=>e.k==='ab'||e.k==='auf'),ix=t=>{let b=0;for(let i=1;i<P.length;i++)if(Math.abs(P[i].t-t)<Math.abs(P[b].t-t))b=i;return b};let ev='';
  E.forEach(e=>{const i=ix(e.t),xe=x(X[i]),ye=y(P[i].alt),top=e.k==='start'||e.k==='land'?13:27,an=e.k==='start'?'start':e.k==='land'||e.k==='ldg'?'end':xe<W0*0.25?'start':xe>W0*0.75?'end':'middle';
    /* «absteigen zur Landung» nur beschriften, wenn es der einzige Abstieg ist – sonst drängen sich die Texte am rechten Rand (die Uhrzeit steht im Ablauf) */
    const tx=e.k==='start'?'Start '+fHM(e.t):e.k==='land'?'Landung '+fHM(e.t):e.k==='ldg'?(multi?'':'▼ '+fHM(e.t)):(e.k==='ab'?'▼ ':'▲ ')+fA(e.z)+' · '+fHM(e.t);
    ev+='<line class="ev" x1="'+n1(xe)+'" x2="'+n1(xe)+'" y1="'+(tx?top+4:n1(ye-14))+'" y2="'+n1(ye)+'"/><circle class="ec" cx="'+n1(xe)+'" cy="'+n1(ye)+'" r="3.2"/>'+(tx?'<text class="et" x="'+n1(xe)+'" y="'+top+'" text-anchor="'+an+'">'+esc(tx)+'</text>':'');
    /* Rate an der Flanke: Mitte des Höhenwechsels; beim Steigen rechts unter der Linie, beim Sinken links darunter (dort ist Luft) */
    if(e.vs){const up=e.vs>0;let j=i;while(j<P.length-1&&(up?P[j+1].alt>P[j].alt+0.5:P[j+1].alt<P[j].alt-0.5))j++;
      if(j>i){const xm=(x(X[i])+x(X[j]))/2,ym=(y(P[i].alt)+y(P[j].alt))/2,right=up?xm<W0*0.72:xm<W0*0.22;ev+='<text class="vs" x="'+n1(xm+(right?7:-7))+'" y="'+n1(ym+(up===right?12:-5))+'" text-anchor="'+(right?'start':'end')+'">'+fVs(e.vs)+'</text>'}}});
  return'<svg class="zside" viewBox="0 0 '+W0+' '+H0+'" width="'+W0+'" height="'+H0+'" role="img" aria-label="Seitenansicht">'+ax+'<path class="tr" d="'+terr+'"/><path class="fl" d="'+line+'"/>'+ev+'</svg>'}
function resHtml(){const el=$('#z-res');if(!el)return;const R=ST.res;if(!R){el.innerHTML='';return}
  const S=ST.sel||{k:'row',i:0},CH=R.ch&&!R.ch.none?R.ch:null,chT=CH&&CH.tgt,OP=W.ST.open||{};
  let h='<div class="card zres"><h2>Hier starten</h2><div class="zsum">Landung <b>'+esc(W.fDH(R.tA))+'</b> · <b data-noi18n>'+esc(R.tgt.n||'Ziel')+'</b> · Fahrt <b>'+R.D+' min</b></div>';
  /* eigene Startplätze zuerst – das ist die Antwort, die man sofort brauchen kann */
  if(R.own.length){h+='<h3>Deine Startplätze</h3><div class="zown">'+R.own.map((o,i)=>{const on=S.k==='own'&&S.i===i,c=CH&&CH.own[i];
      return'<button type="button" class="zcard l'+o.lv+(on?' on':'')+'" data-zown="'+i+'" aria-pressed="'+on+'">'+W.lamp(o.lv)+'<span class="zc1"><b data-noi18n>'+esc(o.site.n)+'</b><span>Start <b>'+esc(fHM(o.r.t0))+'</b> · '+Math.round(o.r.dur)+' min · '+o.r.legs.map(l=>fA(l.z)).join(' → ')+'</span>'+
        '<span class="note">landet '+(o.r.miss<1000?Math.round(o.r.miss/10)*10+' m':fKm(o.r.miss/1000))+' neben dem Ziel'+(c&&c.off?' · Bodenwind weicht ab':'')+'</span></span></button>'}).join('')+'</div>'}
  else if(!(R.ownBad||[]).length)h+='<div class="note">Keiner deiner Startplätze liegt im Startgebiet. Die Karte zeigt, wo du starten müsstest.</div>';
  if((R.ownBad||[]).length)h+='<div class="note zblk">Gelände im Weg – von hier nicht fahrbar: <span data-noi18n>'+R.ownBad.map(esc).join(', ')+'</span></div>';
  h+='<h3>Startpunkt je Fahrhöhe</h3><div class="tw"><table class="ztab"><tr><th>Höhe</th><th>Start</th><th>Wind</th><th>Modelle</th><th></th></tr>'+R.rows.map((r,i)=>{const on=S.k==='row'&&S.i===i,pl=place(r.r.site.lat,r.r.site.lon);
      return'<tr data-zrow="'+i+'" tabindex="0" role="button" aria-pressed="'+on+'"'+(on?' class="sel"':'')+'><td><span class="zdot" style="background:'+COL[i%COL.length]+'"></span><b>'+fA(r.z)+'</b></td><td>'+fKm(r.km)+' '+rose(r.br)+(r.tal?' <span class="ztag">Tal</span>':r.berg?' <span class="ztag b">am Berg</span>':'')+(pl?' <span class="note zpl">'+esc(pl)+'</span>':'')+'</td><td>'+fW(r.ms)+'</td><td>'+(r.spread!=null?'± '+fKm(r.spread):'–')+'</td><td>'+W.lamp(r.lv)+'</td></tr>'}).join('')+'</table></div>';
  if((R.blocked||[]).length)h+='<div class="note zblk">Gelände im Weg – nicht fahrbar: <span>'+R.blocked.map(b=>fA(b.z)).join(', ')+'</span></div>';
  /* gewählte Fahrt: Ablauf mit «wann absteigen», Seitenansicht, Bodenwind */
  const cur=S.k==='own'?R.own[S.i]:R.rows[S.i],r=cur&&cur.r;
  if(r){const site=S.k==='own'?cur.site:r.site,c=CH&&(S.k==='own'?CH.own[S.i]:CH.rows[S.i]),pl=S.k==='own'?site.n:place(site.lat,site.lon),off=R.wps.map((w,i)=>({i,d:ZC.passDist(r,w)})).filter(q=>q.d>700);
    h+='<div class="zsel"><div><b>Start '+esc(fHM(r.t0))+'</b>'+(pl?' · <span'+(S.k==='own'?' data-noi18n':'')+'>'+esc(pl)+'</span>':'')+' · '+site.lat.toFixed(4)+', '+site.lon.toFixed(4)+' · '+fA(site.elev)+'</div>'+
      stepsHtml(r,R)+sideSvg(r,R)+
      (S.k==='row'&&cur.tal?'<div class="ztal">Startpunkt ins Tal verlegt: '+fKm(cur.tal.km)+' vom berechneten Punkt, '+fA(cur.tal.drop)+' tiefer.'+(r.miss>=150?' <span>Von dort landet die Fahrt '+(r.miss<1000?Math.round(r.miss/10)*10+' m':fKm(r.miss/1000))+' neben dem Ziel.</span>':'')+'</div>':
        S.k==='row'&&cur.berg?'<div class="box l1 zwarn">Der Startpunkt liegt am Berg. Von keinem Talboden in der Nähe erreicht die Fahrt das Ziel auf 2 km – andere Höhe oder Fahrtdauer wählen.</div>':'')+
      (S.k==='row'&&cur.appUp?'<div class="ztal">'+(cur.appUp.direct?'Ohne tiefen Anflug: im Tal ist Gelände im Weg.':'Anflug höher als eingestellt: auf '+fA(cur.appUp.z)+', weil tiefer Gelände im Weg ist.')+'</div>':'')+
      (r.minAgl!=null?'<div class="note">über Grund mindestens '+fA(Math.max(0,r.minAgl))+'</div>':'')+
      off.map(q=>'<div class="box l1 zwarn">Zwischenpunkt '+(q.i+1)+' wird um '+fKm(q.d/1000)+' verfehlt – kein Wind führt genau dorthin.</div>').join('')+
      (c||chT?'<div class="zwind"><span class="note">Bodenwind ICON-CH</span> '+(c?'Start '+chTxt(c):'')+(c&&chT?' · ':'')+(chT?'Ziel '+chTxt(chT):'')+'</div>':'')+
      ((c&&c.off)||(chT&&chT.off)?'<div class="box l1 zwarn">Der Bodenwind im feinen Modell weicht von der Rechnung ab – Talwind möglich. Start und Landung vor Ort prüfen.</div>':'')+
      '<div class="row" style="margin-top:8px"><button type="button" class="pri" data-zreg="1">Diesen Start in «Region» prüfen</button></div></div>'}
  /* Herkunft und Grenzen – kurz, ausklappbar */
  h+='<details class="more" data-open="zielSrc"'+(OP.zielSrc?' open':'')+'><summary>Womit gerechnet wurde</summary><div class="note">'+
    '<div>Modelle: '+R.mods.map(m=>esc(m.n)+' '+Math.round(m.share*100)+' %').join(' · ')+'</div>'+
    '<div>'+(R.strasi&&R.strasi.n?'Strasi am Ziel: '+R.strasi.n+' Messstationen'+(R.strasi.stn.length?' (<span data-noi18n>'+R.strasi.stn.map(esc).join(', ')+'</span>)':'')+', Bodenwind korrigiert.':'Keine Messstation in der Nähe des Ziels – Modelle gleich gewichtet, ohne Bodenkorrektur.')+'</div>'+
    (R.tal?'<div>Talwind: bis 300 m über Grund gilt der Bodenwind aus ICON-CH, im Umkreis von '+fKm(R.tal.half)+' um das Ziel. Darüber bis 600 m gleitend die Modelle.</div><div>Der Wind in 100 bis 300 m über Grund ist oft stärker als am Boden – den Absteigepunkt mit Reserve lesen.</div>':
      R.talAsk?'<div>Bodenwind ICON-CH als Feld nicht verfügbar – der Anflug ist mit den Modellen gerechnet.</div>':'<div>Talwind ausgeschaltet – der Anflug ist mit den Modellen gerechnet.</div>')+
    (R.wps.length?'<div>'+R.wps.map((w,i)=>'Zwischenpunkt '+(i+1)+': '+fA(w.z)).join(' · ')+'</div>':R.app?'<div>Anflug: die letzten '+R.app+' min auf '+fA(R.zA)+'.</div>':'')+
    '<div>Keine Fahrt führt durch Gelände: auf Fahrhöhe bleiben mindestens 30 m über Grund, sonst entfällt die Höhe.</div>'+
    '<div>'+(R.ch?(R.ch.none?'Bodenwind ICON-CH: für diesen Ort oder diese Zeit nicht verfügbar.':'Bodenwind ICON-CH geladen.'):'Bodenwind ICON-CH wird geladen …')+'</div>'+
    (R.rows.some(r=>r.tal)?'<div>Startpunkte am Berg sind auf den nächsten Talboden verlegt (flach und tiefer als die Umgebung, bis 6 km entfernt).</div>':'')+
    '<div>Rechengebiet ± '+fKm(R.ext)+' um das Ziel, Steigen und Sinken je '+CLIMB+' m/s.</div>'+(R.cut?'<div>'+R.cut+' Höhen ohne Startpunkt – ausserhalb des Gebiets oder unter dem Gelände.</div>':'')+
    (R.errs.length?'<div>Nicht dabei:</div>'+errList(R.errs):'')+
    '<div>Planungshilfe: Luftraum, Wolken, Böen und Landefeld prüfst du für den gewählten Start im Reiter «Region».</div></div></details></div>';
  el.innerHTML=h}
/* Zwischenpunkte unter der Karte: setzen (Karte antippen), entfernen */
function wpHtml(){const el=$('#z-wp');if(!el)return;const T=SET.ziel.tgt;if(!T){el.innerHTML='';return}const L=wpsFlight(),P=ST.pend;
  el.innerHTML=(L.length?'<span class="note">Zwischenpunkte</span>'+L.map((w,k)=>{const pl=place(w.lat,w.lon);return'<span class="chip zwc"><b>'+(k+1)+'</b> <span>'+esc(pl||w.lat.toFixed(3)+', '+w.lon.toFixed(3))+'</span><button type="button" data-zwdel="'+w.i+'" title="Zwischenpunkt entfernen" aria-label="Zwischenpunkt entfernen">×</button></span>'}).join(''):'')+
    (P&&L.length<WPMAX?'<button type="button" class="pri" data-zwadd="1">Als Zwischenpunkt setzen</button>':L.length<WPMAX?'<span class="note">Karte antippen, um einen Zwischenpunkt zu setzen – die Fahrt führt dort durch.</span>':'')}
function draw(){const M=W.mapZ;if(!M)return;const T=SET.ziel.tgt,R=ST.res,mc=$('#z-mapc');if(mc)mc.hidden=!T;wpHtml();if(!T)return;
  const lines=[],marks=[],tg={lat:+T.lat,lon:+T.lon},WP=wpsFlight();let pts=[tg].concat(WP),key='z|'+tg.lat+','+tg.lon+'|'+WP.length;
  if(R){const S=ST.sel||{k:'row',i:0};
    if(R.H.length>2)lines.push({pts:R.H.concat([R.H[0]]),color:'#555',width:1.6,dash:[6,5]});
    /* Wo starten? (David 1.1.2027: «nicht ganz ersichtlich, wo man starten soll») – je Höhe EIN deutlicher Startpunkt mit der Höhe daneben, der gewählte Start gross und grün
       mit Schild «Start hh:mm». Die Linie je Höhe (kürzere bis längere Fahrt) ist nur noch dünne Nebensache. Punkt oder Linie antippen wählt diese Höhe. */
    R.rows.forEach((r,i)=>{const on=S.k==='row'&&S.i===i,c=COL[i%COL.length];if(r.pts.length>1)lines.push({pts:r.pts,color:c,width:1.5,zrow:i});
      if(!on)marks.push({lat:r.r.site.lat,lon:r.r.site.lon,kind:'dot',r:6.5,color:c,label:fA(r.z),flip:true,pick:true,zrow:i});pts=pts.concat(r.pts);pts.push(r.r.site)});
    const cur=S.k==='own'?R.own[S.i]:R.rows[S.i];
    if(cur&&cur.r){lines.push({pts:cur.r.path.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt})),color:SELC,width:4});
      if(S.k==='row'){marks.push({lat:cur.r.site.lat,lon:cur.r.site.lon,color:'#18864b',big:true,pill:true,flip:true,label:'Start '+fHM(cur.r.t0)});if(cur.tal)marks.push({lat:cur.tal.lat,lon:cur.tal.lon,kind:'dot',color:'#777',label:'berechnet',flip:true});(cur.per||[]).forEach(q=>marks.push({lat:q.lat,lon:q.lon,kind:'dot',color:'#777',label:(R.mods.find(m=>m.id===q.id)||{n:q.id}).n}))}
      /* Höhenwechsel auf der Karte: wo abgestiegen bzw. gestiegen wird */
      ZC.events(cur.r,R.tgt).forEach(e=>{if(e.k==='ab'||e.k==='auf')marks.push({lat:e.lat,lon:e.lon,kind:'dot',color:SELC,label:(e.k==='ab'?'▼ ':'▲ ')+fA(e.z)+' '+fHM(e.t),flip:true});else if(e.k==='ldg'&&e.km>=1)marks.push({lat:e.lat,lon:e.lon,kind:'dot',color:SELC,label:'▼ '+fHM(e.t),flip:true})})}
    R.own.forEach((o,i)=>{const on=S.k==='own'&&S.i===i;marks.push({lat:o.site.lat,lon:o.site.lon,color:o.lv===0?'#18864b':o.lv===1?'#b97a00':'#c62828',label:on?'Start '+fHM(o.r.t0)+' · '+o.site.n:o.site.n,big:on,pill:on,flip:true,zown:i});pts.push(o.site)});
    key+='|'+R.tA+'|'+R.D+'|'+R.rows.length}
  WP.forEach((w,k)=>marks.push({lat:w.lat,lon:w.lon,kind:'dot',color:WPC,label:'Punkt '+(k+1),flip:true}));
  marks.push({lat:tg.lat,lon:tg.lon,kind:'land',color:'#c62828',label:/^Ziel\b/.test(short(T.n))?short(T.n):'Ziel '+short(T.n),flip:true});
  try{M.resize();M.setOverlay({lines,marks},R?window.boundsOf(pts,0.06,0.25):WP.length?window.boundsOf(pts,0.08,0.4):window.boundsOf([{lat:tg.lat-0.25,lon:tg.lon-0.35},{lat:tg.lat+0.25,lon:tg.lon+0.35}],0,0),key)}catch(e){}
  ansHtml();
  const lg=$('#z-leg');if(lg){const ds=R?[].concat(...R.rows.map(r=>r.pts.map(p=>p.d))):[],d0=ds.length?Math.min(...ds):0,d1=ds.length?Math.max(...ds):0;
    lg.innerHTML=R?'<span><i class="zlt"></i> Start</span><span><i class="zld" style="background:'+COL[0]+'"></i> Start bei anderer Höhe</span>'+(d1>d0?'<span><i class="zl" style="border-top:2px solid '+COL[0]+'"></i> '+d0+'–'+d1+' min Fahrt</span>':'')+
      '<span><i class="zl" style="border-top:2px dashed #555"></i> Startgebiet</span><span><i class="zl" style="border-top:4px solid '+SELC+'"></i> gewählte Fahrt</span>':''}}
/* Antwort in einer Zeile direkt über der Karte: wann und wo starten */
function ansHtml(){const el=$('#z-ans');if(!el)return;const R=ST.res,S=ST.sel||{k:'row',i:0},cur=R&&(S.k==='own'?R.own[S.i]:R.rows[S.i]),r=cur&&cur.r;if(!r){el.innerHTML='';el.hidden=true;return}
  /* Die Idee der Fahrt (David 1.1.2027: «sollte immer gut sichtbar sein»): Start → Fahrhöhe → Höhenwechsel mit Uhrzeit → Landung; bleibt beim Scrollen unter den Reitern stehen */
  const site=S.k==='own'?cur.site:r.site,pl=S.k==='own'?site.n:place(site.lat,site.lon),E=ZC.events(r,R.tgt),ar='<span class="zar" aria-hidden="true">→</span>';el.hidden=false;
  el.innerHTML='<div class="zidea-in"><div class="zflow"><span class="zfs"><i class="zlt"></i><b>Start '+esc(fHM(r.t0))+'</b></span>'+ar+'<span>'+fA(r.legs[0].z)+'</span>'+
    E.filter(e=>e.k==='ab'||e.k==='auf').map(e=>ar+'<span class="zfc">'+(e.k==='ab'?'▼':'▲')+' '+esc(fHM(e.t))+' '+fA(e.z)+'</span>').join('')+ar+'<span class="zfs"><b>Landung '+esc(fHM(r.land.t))+'</b></span></div>'+
    '<div class="zwhere">'+(pl?'<span'+(S.k==='own'?' data-noi18n':'')+'>'+esc(pl)+'</span> · ':'')+'<span class="zco">'+site.lat.toFixed(4)+', '+site.lon.toFixed(4)+'</span></div></div>'}

/* ---------- Bedienung ---------- */
const reset=()=>{ST.res=null;ST.sel=null;ST.err='';ST.errs=null};
/* nach einer Änderung an den Zwischenpunkten gleich neu rechnen, wenn schon ein Ergebnis da war (die Wetterdaten sind geladen) */
function wpChanged(){const had=!!(ST.res||ST.err);W.saveSet();ST.pend=null;try{if(W.mapZ){W.mapZ.mark=null;W.mapZ.draw()}}catch(e){}reset();render();if(had&&!ST.busy)run()}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.zq)return;const k=t.dataset.zq;SET.ziel[k]=t.dataset.bool?!!t.checked:t.dataset.num?+t.value:t.value;W.saveSet();reset();render()});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('#z-run')){run();return}
  if(t.closest('#z-stop')){W.jobCancel(ST,'ziel');render();return}
  if(t.closest('[data-zwadd]')){const P=ST.pend;if(P&&SET.ziel.wps.length<WPMAX){SET.ziel.wps.push({lat:P.lat,lon:P.lon});wpChanged()}return}
  const wd=t.closest('[data-zwdel]');if(wd){SET.ziel.wps.splice(+wd.dataset.zwdel,1);wpChanged();return}
  const r=t.closest('[data-zrow]');if(r&&ST.res){ST.sel={k:'row',i:+r.dataset.zrow};resHtml();draw();return}
  const o=t.closest('[data-zown]');if(o&&ST.res){ST.sel={k:'own',i:+o.dataset.zown};resHtml();draw();return}
  if(t.closest('[data-zreg]')&&ST.res){const R=ST.res,S=ST.sel||{k:'row',i:0},cur=S.k==='own'?R.own[S.i]:R.rows[S.i];if(!cur)return;const site=S.k==='own'?cur.site:cur.r.site;
    /* eigener Startplatz: in Region genau diesen wählen; freier Startpunkt: als gewählten Ort übernehmen */
    const same=x=>x.id!=='cust'&&Math.abs(x.lat-site.lat)<1e-4&&Math.abs(x.lon-site.lon)<1e-4,own=S.k==='own'&&(W.sites?W.sites():[]).find(same);
    try{if(own){W.Q.site=own.id;W.Q.hour=null;if((W.ST.surf||[]).some(same)){W.renderRegion();if(W.ensureSite)W.ensureSite()}else{W.ST.surf=null;W.loadRegion()}}
      else W.setCust(site.lat,site.lon,S.k==='own'?site.n:(place(site.lat,site.lon)||'Start für '+short(R.tgt.n)))}catch(x){}
    const b=document.querySelector('#tabs button[data-tab="region"]');if(b)b.click()}});
document.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const r=e.target&&e.target.closest&&e.target.closest('tr[data-zrow]');if(r){e.preventDefault();r.click()}});
function boot(){const h=$('#z-map');if(!h||!window.VMap)return;try{W.mapZ=new window.VMap(h,{eu:true})}catch(e){return}
  /* Karte antippen = möglicher Zwischenpunkt (wird erst mit «Als Zwischenpunkt setzen» übernommen) */
  W.mapZ.onMark=q=>{if(!SET.ziel.tgt||!q)return;ST.pend={lat:+(+q.lat).toFixed(5),lon:+(+q.lon).toFixed(5)};wpHtml()};
  const pick=s=>{const c=ST.sel||{k:'row',i:0};if(!ST.res||(c.k===s.k&&c.i===s.i))return false;ST.sel=s;resHtml();draw();return true};
  W.mapZ.onLinePick=l=>l&&l.zrow!=null?pick({k:'row',i:l.zrow}):false;
  W.mapZ.onMarkPick=m=>m&&m.zrow!=null?pick({k:'row',i:m.zrow}):m&&m.zown!=null?pick({k:'own',i:m.zown}):false;
  W.pkRegister('ziel',{map:()=>null,cur:()=>SET.ziel.tgt||null,set:(n,lat,lon)=>{SET.ziel.tgt={n:String(n||'Ziel').replace(/^(Eigener )?Startplatz\b/,'Ziel'),lat,lon};SET.ziel.wps=[];ST.pend=null;reset()},del:()=>{SET.ziel.tgt=null;SET.ziel.wps=[];ST.pend=null;reset()},render});
  render()}
window.BWZ={ST,run,render,draw,tArr,mySites,wpsFlight};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else setTimeout(boot,0);
})();
