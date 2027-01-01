/* Balloon Manager – Reiter «Ziel» (David 1.1.2027): Rückwärtsplanung. Man gibt an, WO und WANN man landen will und wie lange die Fahrt dauern soll –
   die App sagt, von wo man starten muss. Rechnung in zielcore.js (ohne Seite, getestet in test/t_zielkern.mjs).
   Wind: dieselben Modelle wie im Reiter Region (Windfeld um das Ziel), gemischt nach dem Strasi-Modell – also mit den Messstationen am Ziel gewichtet und
   am Boden korrigiert. Kein meteoblue (Entscheid David 27.12.2026). Dazu der Bodenwind aus ICON-CH (1–2 km, MeteoSchweiz über Open-Meteo) an Start und Ziel:
   er löst Talwinde auf, die den groben Modellen fehlen – weicht er ab, steht das als Warnung da. Fehlt ICON-CH (Gebiet, Zeitraum, Tarif), fällt nur die Warnung weg.
   Ergebnis: je Fahrhöhe ein Startpunkt (Linie = kürzere/längere Fahrt), der Umriss des Startgebiets, die eigenen Startplätze darin mit Startzeit und Höhen. */
(function(){
'use strict';
const W=window.BW,B=window.B,ZC=window.ZIEL;if(!W||!B||!ZC)return;
const SET=W.SET,esc=s=>W.esc(s),$=s=>document.querySelector(s);
SET.ziel=Object.assign({tgt:null,day:1,hm:'09:00',dur:60,maxAlt:3000},SET.ziel||{});
const ST={busy:false,msg:'',err:'',res:null,sel:null};
const Un=()=>window.U,isFt=()=>!!(Un()&&Un().unit&&Un().unit('alt')==='ft');
const fA=z=>Un()?Un().fmt('alt',z,{dec:0}):Math.round(z)+' m',fW=ms=>Un()?Un().fmt('wind',ms):Math.round(ms*3.6)+' km/h',fKm=k=>Un()?Un().fmt('dist',k,{dec:k<10?1:0}):(k<10?k.toFixed(1):Math.round(k))+' km';
const COL=['#235fb5','#18864b','#b97a00','#d9641a','#cf2e22','#8e24aa','#5d2a86','#00838f','#6d4c41','#444b55'];
const DUR=[30,45,60,90,120,180],CLIMB=2,SINK=2;
const ALT=()=>isFt()?[5000,6500,8000,10000,13000,16000].map(f=>Math.round(f*0.3048)):[1500,2000,2500,3000,4000,5000];
const tz=()=>{const T=SET.ziel.tgt;return T?(T.tz||B.zoneAt(T)||null):null};
const tArr=()=>{const Q=SET.ziel,z=tz();return B.zwall(B.zday(Date.now()+(+Q.day||0)*864e5,z)+'T'+(/^\d\d:\d\d$/.test(Q.hm)?Q.hm:'09:00'),z)};
const place=(lat,lon)=>{try{return window.BWF&&window.BWF.placeTxt?String(window.BWF.placeTxt(lat,lon)||''):''}catch(e){return''}};
const short=n=>String(n||'').split(' (')[0],fHM=t=>W.fHM(Math.round(t/60000)*60000);
/* Eigene Startplätze (Profil) samt denen der Vorlage; ohne Doppelte */
function mySites(){const L=[],add=(n,lat,lon,elev)=>{lat=+lat;lon=+lon;if(!isFinite(lat)||!isFinite(lon)||L.some(q=>Math.abs(q.lat-lat)<1e-4&&Math.abs(q.lon-lon)<1e-4))return;L.push({n:short(n),lat,lon,elev:elev!=null&&isFinite(+elev)?+elev:null})};
  (Array.isArray(SET.sites)?SET.sites:[]).forEach(s=>{if(s&&!s.only)add(s.n,s.lat,s.lon,s.elev)});try{(W.sites?W.sites():[]).forEach(s=>add(s.n,s.lat,s.lon,s.elev0))}catch(e){}return L}

/* ---------- Rechnung ---------- */
async function run(){if(ST.busy)return;const Q=SET.ziel,T=Q.tgt;if(!T){ST.err='Zuerst ein Ziel wählen.';render();return}
  try{W.newAct&&W.newAct('ziel')}catch(e){}
  ST.busy=true;const JB=W.jobStart(ST),ck=()=>W.jobLive(JB),say=t=>{if(!JB.c){ST.msg=t;render()}};ST.err='';ST.errs=null;ST.res=null;ST.sel=null;say('Lade Gelände …');
  try{
    try{if(window.BWF&&window.BWF.ensureDemAround)await window.BWF.ensureDemAround(T.lat,T.lon,say)}catch(e){}ck();
    const g0=B.elev(T.lat,T.lon),tgt={lat:+T.lat,lon:+T.lon,elev:g0!=null?g0:(T.elev!=null?+T.elev:500),n:T.n};
    const tA=tArr();if(!isFinite(tA))throw new Error('Ankunftszeit nicht lesbar.');if(tA<Date.now())throw new Error('Die Ankunft liegt in der Vergangenheit – bitte einen späteren Tag oder eine spätere Zeit wählen.');
    const D=+Q.dur||60,d0=Math.max(20,D-30),d1=D+30,f=d1<=75?1:d1<=135?2:3,Ds=[];for(let d=d0;d<=d1+1e-6;d+=10)Ds.push(d);if(!Ds.includes(D))Ds.push(D);Ds.sort((a,b)=>a-b);
    const zMax=Math.max(+Q.maxAlt||3000,tgt.elev+400),RG=W.regGrid(),lats=RG.dy.map(d=>+(tgt.lat+d*f).toFixed(4)),lons=RG.dx.map(d=>+(tgt.lon+d*f).toFixed(4));
    const pl=zMax>3900?[950,925,900,850,800,700,600,500,400]:B.PL_REG,fd=tA-Date.now()<2*864e5?3:8;/* nur zwei Längen: so trifft ein anderer Ankunftstag meist die schon geladenen Daten */
    say('Lade den Höhenwind der Modelle …');
    const mods=(W.modelsAt?W.modelsAt({lat:tgt.lat,lon:tgt.lon}):W.MODELS).filter(m=>m[0]!=='mb'),flds={},errs=[];
    await Promise.all(mods.map(async m=>{try{const F=await W.fetchField(lats,lons,m[0],pl,false,fd,'Ziel');if(F.tv0===Infinity)errs.push([m[1],'keine Höhenwinde']);else if(!B.fieldCovers(F,tA-(d1+30)*60000,tA))errs.push([m[1],'reicht nicht bis zur Ankunft']);else flds[m[0]]=F}catch(e){if(e&&e.cancel)throw e;errs.push([m[1],W.errText?W.errText(e):String(e&&e.message||e)])}}));ck();
    const ids=Object.keys(flds);if(!ids.length){ST.errs=errs;throw new Error('Kein Windfeld für diese Ankunftszeit.')}
    /* Strasi am Ziel: Modelle nach Trefferquote an den Messstationen gewichtet, Bodenkorrektur bis 600 m über Grund */
    say('Gewichte die Modelle mit den Messstationen am Ziel …');let X=null;try{X=await W.strasiSite({lat:tgt.lat,lon:tgt.lon,elev:tgt.elev})}catch(e){}ck();
    let parts=((X&&X.mods)||[]).filter(m=>flds[m.id]&&m.share>0).map(m=>({F:flds[m.id],id:m.id,share:m.share,corr:m.corr||null}));
    if(!parts.length)parts=ids.map(id=>({F:flds[id],id,share:1,corr:null}));{const sw=parts.reduce((a,p)=>a+p.share,0);parts.forEach(p=>p.share/=sw)}
    const F0=parts[0].F,FB={blend:parts,elev:tgt.elev,near:{lat:tgt.lat,lon:tgt.lon},bucket:window.Strasi&&window.Strasi.bucket,lats:F0.lats,lons:F0.lons,tv0:Math.max.apply(null,parts.map(p=>p.F.tv0)),tv1:Math.min.apply(null,parts.map(p=>p.F.tv1)),single:false};
    const wOf=F=>(lat,lon,z,t)=>B.fieldOutside(F0,lat,lon)||t<F.tv0-1||t>F.tv1+3600000?null:B.windF(F,lat,lon,z,t),wind=wOf(FB),ground=(lat,lon)=>B.elev(lat,lon);
    const L=ZC.levels(tgt.elev,zMax,isFt()?152.4:100,10),O={climb:CLIMB,sink:SINK},rows=[];let cut=0;
    for(let i=0;i<L.length;i++){say('Fahrhöhe '+(i+1)+' von '+L.length+' wird gerechnet …');await new Promise(r=>setTimeout(r,0));ck();const z=L[i],pts=[];let mid=null;
      for(const d of Ds){const r=ZC.seek(wind,ground,tgt,tA,z,d,O);if(r){pts.push({lat:r.site.lat,lon:r.site.lon,d});if(d===D)mid=r}}
      if(!mid){cut++;continue}
      /* Streuung: derselbe Startpunkt je Einzelmodell – je näher beisammen, desto verlässlicher die Höhe */
      const per=[];for(const p of parts){if(parts.length<2)break;const r=ZC.seek(wOf(p.F),ground,tgt,tA,z,D,O);if(r)per.push({id:p.id,lat:r.site.lat,lon:r.site.lon,km:B.dist(mid.site.lat,mid.site.lon,r.site.lat,r.site.lon)})}
      const km=B.dist(tgt.lat,tgt.lon,mid.site.lat,mid.site.lon);let len=0;for(let k=1;k<mid.path.length;k++)len+=B.dist(mid.path[k-1].lat,mid.path[k-1].lon,mid.path[k].lat,mid.path[k].lon);
      rows.push({z,pts,r:mid,km,br:B.bearing(tgt.lat,tgt.lon,mid.site.lat,mid.site.lon),ms:len*1000/Math.max(60,mid.dur*60),per,spread:per.length?Math.max.apply(null,per.map(q=>q.km)):null,lv:mid.hit?2:mid.minAgl!=null&&mid.minAgl<150?1:0})}
    if(!rows.length)throw new Error(cut?'Für diese Fahrtdauer liegt der Startpunkt auf jeder Höhe ausserhalb des Rechengebiets oder unter dem Gelände – bitte eine kürzere Fahrt oder eine andere Höchsthöhe wählen.':'Keine Fahrhöhe zwischen Gelände und Höchsthöhe.');
    const all=[].concat(...rows.map(r=>r.pts)),H=ZC.hull(all);
    /* eigene Startplätze im oder am Startgebiet: bester Plan mit einer oder zwei Höhen */
    say('Prüfe deine Startplätze …');await new Promise(r=>setTimeout(r,0));ck();
    const near=mySites().map(s=>({s,d:ZC.hullDist(H,s.lat,s.lon)})).filter(x=>x.d<=8&&!B.fieldOutside(F0,x.s.lat,x.s.lon)).sort((a,b)=>a.d-b.d).slice(0,6),own=[];
    for(const x of near){const e=B.elev(x.s.lat,x.s.lon),site={lat:x.s.lat,lon:x.s.lon,elev:e!=null?e:(x.s.elev!=null?x.s.elev:tgt.elev),n:x.s.n},r=ZC.solve(wind,ground,site,tgt,tA,{levels:L,durMin:d0,durMax:d1,climb:CLIMB,sink:SINK,tol:300});
      if(r&&!r.none)own.push({site,r,lv:r.hit?2:r.miss<500?0:r.miss<2000?1:2})}
    own.sort((a,b)=>a.lv-b.lv||a.r.miss-b.r.miss);
    const res={tgt,tA,D,d0,d1,rows,H,own,cut,errs,strasi:X?{n:X.nSt||0,stn:(X.stn||[]).slice(0,4),from:X.from||''}:null,mods:parts.map(p=>({id:p.id,n:(mods.find(m=>m[0]===p.id)||[0,p.id])[1],share:p.share})),ext:Math.round(RG.ext*f),wind,ch:null};
    /* Vorauswahl: ein eigener Startplatz, der passt (das kann man sofort brauchen) – sonst die verlässlichste Höhe */
    ST.res=res;ST.sel=own.length&&own[0].lv<2?{k:'own',i:0}:{k:'row',i:bestRow(res)};ST.busy=false;ST.msg='';render();
    chLoad(res,fd).then(()=>{if(ST.res===res)render()}).catch(()=>{});
  }catch(e){if(JB.c||(e&&e.cancel))return;ST.busy=false;ST.msg='';ST.err=W.errText?W.errText(e):String(e&&e.message||e);render()}}
/* Vorauswahl: die Höhe, auf der die Modelle am besten übereinstimmen und das Gelände frei ist; bei Gleichstand die tiefere */
function bestRow(R){let b=0,bs=Infinity;R.rows.forEach((r,i)=>{const s=(r.lv*100)+(r.spread!=null?r.spread:3)+i*0.05;if(s<bs){bs=s;b=i}});return b}
/* Bodenwind ICON-CH (1–2 km) am Ziel zur Ankunft und an jedem Startpunkt zur Startzeit; daneben der Bodenwind der Rechnung */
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
function render0(){const el=$('#z-head');if(!el)return;const Q=SET.ziel,T=Q.tgt,A=ALT();
  let h='<div class="card zin"><h2>Wo und wann willst du landen?</h2>'+W.pickBox('ziel')+
    '<div class="grid2 stepgrid zgrid"><label>Ankunft am <select data-zq="day" data-num="1">'+dayOpts()+'</select></label><label>Ortszeit am Ziel <input type="time" data-zq="hm" value="'+esc(Q.hm)+'" step="300"></label>'+
    '<label>Fahrtdauer <select data-zq="dur" data-num="1">'+DUR.map(x=>'<option value="'+x+'"'+(x===+Q.dur?' selected':'')+'>'+x+' min</option>').join('')+'</select></label>'+
    '<label>Höchste Fahrhöhe <select data-zq="maxAlt" data-num="1">'+A.map(x=>'<option value="'+x+'"'+(Math.abs(x-Q.maxAlt)<60?' selected':'')+'>'+fA(x)+'</option>').join('')+'</select></label></div>'+
    '<div class="row" style="margin-top:10px"><button type="button" id="z-run" class="pri"'+(ST.busy||!T?' disabled':'')+'>Startgebiet berechnen</button>'+(ST.busy?W.stopBtn('z-stop'):'')+(!T?'<span class="note">Zuerst ein Ziel wählen.</span>':'')+'</div>'+
    (ST.busy&&ST.msg?'<div class="note zmsg" role="status">'+esc(ST.msg)+'</div>':'')+(ST.err?'<div class="box l2" role="alert"><div>'+esc(ST.err)+'</div>'+errList(ST.errs)+'</div>':'')+'</div>';
  el.innerHTML=h;resHtml();draw()}
const rose=d=>B.rose(d),errList=E=>(E||[]).map(e=>'<div class="note"><span data-noi18n>'+esc(e[0])+'</span>: <span>'+esc(e[1])+'</span></div>').join('');
function chTxt(c){if(!c)return'';return'<span class="zch'+(c.off?' off':'')+'">aus '+rose(c.dd)+' '+fW(c.ms)+(c.gu!=null&&c.gu>c.ms+1.5?' <span class="note">Böen '+fW(c.gu)+'</span>':'')+'</span>'}
function resHtml(){const el=$('#z-res');if(!el)return;const R=ST.res;if(!R){el.innerHTML='';return}
  const S=ST.sel||{k:'row',i:0},CH=R.ch&&!R.ch.none?R.ch:null,chT=CH&&CH.tgt;
  let h='<div class="card zres"><h2>Hier starten</h2><div class="zsum">Landung <b>'+esc(W.fDH(R.tA))+'</b> · <b data-noi18n>'+esc(R.tgt.n||'Ziel')+'</b> · Fahrt <b>'+R.D+' min</b></div>';
  /* eigene Startplätze zuerst – das ist die Antwort, die man sofort brauchen kann */
  if(R.own.length){h+='<h3>Deine Startplätze</h3><div class="zown">'+R.own.map((o,i)=>{const on=S.k==='own'&&S.i===i,c=CH&&CH.own[i];
      return'<button type="button" class="zcard l'+o.lv+(on?' on':'')+'" data-zown="'+i+'" aria-pressed="'+on+'">'+W.lamp(o.lv)+'<span class="zc1"><b data-noi18n>'+esc(o.site.n)+'</b><span>Start <b>'+esc(fHM(o.r.t0))+'</b> · '+Math.round(o.r.dur)+' min · '+o.r.legs.map(l=>fA(l.z)).join(' → ')+'</span>'+
        '<span class="note">'+(o.r.hit?'Gelände auf Fahrhöhe':'landet '+(o.r.miss<1000?Math.round(o.r.miss/10)*10+' m':fKm(o.r.miss/1000))+' neben dem Ziel')+(c&&c.off?' · Bodenwind weicht ab':'')+'</span></span></button>'}).join('')+'</div>'}
  else h+='<div class="note">Keiner deiner Startplätze liegt im Startgebiet. Die Karte zeigt, wo du starten müsstest.</div>';
  h+='<h3>Startpunkt je Fahrhöhe</h3><div class="tw"><table class="ztab"><tr><th>Höhe</th><th>Start</th><th>Wind</th><th>Modelle</th><th></th></tr>'+R.rows.map((r,i)=>{const on=S.k==='row'&&S.i===i,pl=place(r.r.site.lat,r.r.site.lon);
      return'<tr data-zrow="'+i+'" tabindex="0" role="button" aria-pressed="'+on+'"'+(on?' class="sel"':'')+'><td><span class="zdot" style="background:'+COL[i%COL.length]+'"></span><b>'+fA(r.z)+'</b></td><td>'+fKm(r.km)+' '+rose(r.br)+(pl?' <span class="note zpl">'+esc(pl)+'</span>':'')+'</td><td>'+fW(r.ms)+'</td><td>'+(r.spread!=null?'± '+fKm(r.spread):'–')+'</td><td>'+W.lamp(r.lv)+'</td></tr>'}).join('')+'</table></div>';
  /* gewählte Fahrt */
  const cur=S.k==='own'?R.own[S.i]:R.rows[S.i],r=cur&&cur.r;
  if(r){const site=S.k==='own'?cur.site:r.site,c=CH&&(S.k==='own'?CH.own[S.i]:CH.rows[S.i]),pl=S.k==='own'?site.n:place(site.lat,site.lon);
    h+='<div class="zsel"><div><b>Start '+esc(fHM(r.t0))+'</b>'+(pl?' · <span'+(S.k==='own'?' data-noi18n':'')+'>'+esc(pl)+'</span>':'')+' · '+site.lat.toFixed(4)+', '+site.lon.toFixed(4)+' · '+fA(site.elev)+'</div>'+
      '<div>'+r.legs.map(l=>fA(l.z)).join(' → ')+' · Landung '+esc(fHM(r.land.t))+(r.minAgl!=null?' · über Grund mindestens '+fA(Math.max(0,r.minAgl)):'')+'</div>'+
      (c||chT?'<div class="zwind"><span class="note">Bodenwind ICON-CH</span> '+(c?'Start '+chTxt(c):'')+(c&&chT?' · ':'')+(chT?'Ziel '+chTxt(chT):'')+'</div>':'')+
      ((c&&c.off)||(chT&&chT.off)?'<div class="box l1 zwarn">Der Bodenwind im feinen Modell weicht von der Rechnung ab – Talwind möglich. Start und Landung vor Ort prüfen.</div>':'')+
      '<div class="row" style="margin-top:8px"><button type="button" class="pri" data-zreg="1">Diesen Start in «Region» prüfen</button></div></div>'}
  /* Herkunft und Grenzen – kurz, ausklappbar */
  h+='<details class="more"><summary>Womit gerechnet wurde</summary><div class="note">'+
    '<div>Modelle: '+R.mods.map(m=>esc(m.n)+' '+Math.round(m.share*100)+' %').join(' · ')+'</div>'+
    '<div>'+(R.strasi&&R.strasi.n?'Strasi am Ziel: '+R.strasi.n+' Messstationen'+(R.strasi.stn.length?' (<span data-noi18n>'+R.strasi.stn.map(esc).join(', ')+'</span>)':'')+', Bodenwind korrigiert.':'Keine Messstation in der Nähe des Ziels – Modelle gleich gewichtet, ohne Bodenkorrektur.')+'</div>'+
    '<div>'+(R.ch?(R.ch.none?'Bodenwind ICON-CH: für diesen Ort oder diese Zeit nicht verfügbar.':'Bodenwind ICON-CH geladen.'):'Bodenwind ICON-CH wird geladen …')+'</div>'+
    '<div>Rechengebiet ± '+fKm(R.ext)+' um das Ziel, Steigen und Sinken je '+CLIMB+' m/s.</div>'+(R.cut?'<div>'+R.cut+' Höhen ohne Startpunkt – ausserhalb des Gebiets oder unter dem Gelände.</div>':'')+
    (R.errs.length?'<div>Nicht dabei:</div>'+errList(R.errs):'')+
    '<div>Planungshilfe: Luftraum, Wolken, Böen und Landefeld prüfst du für den gewählten Start im Reiter «Region».</div></div></details></div>';
  el.innerHTML=h}
function draw(){const M=W.mapZ;if(!M)return;const T=SET.ziel.tgt,R=ST.res,mc=$('#z-mapc');if(mc)mc.hidden=!T;if(!T)return;
  const lines=[],marks=[],tg={lat:+T.lat,lon:+T.lon};let pts=[tg],key='z|'+tg.lat+','+tg.lon;
  if(R){const S=ST.sel||{k:'row',i:0};
    if(R.H.length>2)lines.push({pts:R.H.concat([R.H[0]]),color:'#555',width:1.6,dash:[6,5]});
    R.rows.forEach((r,i)=>{const on=S.k==='row'&&S.i===i,c=COL[i%COL.length];if(r.pts.length>1)lines.push({pts:r.pts,color:c,width:on?4:2.4,label:fA(r.z),ticks:r.pts.filter(p=>p.d===R.D).map(p=>({lat:p.lat,lon:p.lon}))});else marks.push({lat:r.r.site.lat,lon:r.r.site.lon,kind:'dot',color:c,label:fA(r.z)});pts=pts.concat(r.pts)});
    const cur=S.k==='own'?R.own[S.i]:R.rows[S.i];
    if(cur&&cur.r){lines.push({pts:cur.r.path.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt})),color:'#c2185b',width:4});if(S.k==='row'){marks.push({lat:cur.r.site.lat,lon:cur.r.site.lon,color:'#18864b',label:'Start '+fHM(cur.r.t0)});(cur.per||[]).forEach(q=>marks.push({lat:q.lat,lon:q.lon,kind:'dot',color:'#777',label:(R.mods.find(m=>m.id===q.id)||{n:q.id}).n}))}}
    R.own.forEach((o,i)=>{marks.push({lat:o.site.lat,lon:o.site.lon,color:o.lv===0?'#18864b':o.lv===1?'#b97a00':'#c62828',label:o.site.n+(S.k==='own'&&S.i===i?' · Start '+fHM(o.r.t0):'')});pts.push(o.site)});
    key+='|'+R.tA+'|'+R.D+'|'+R.rows.length}
  marks.push({lat:tg.lat,lon:tg.lon,kind:'land',color:'#c62828',label:/^Ziel\b/.test(short(T.n))?short(T.n):'Ziel '+short(T.n)});
  try{M.resize();M.setOverlay({lines,marks},R?window.boundsOf(pts,0.06,0.25):window.boundsOf([{lat:tg.lat-0.25,lon:tg.lon-0.35},{lat:tg.lat+0.25,lon:tg.lon+0.35}],0,0),key)}catch(e){}
  const lg=$('#z-leg');if(lg)lg.innerHTML=R?'<span><i class="zl" style="border-top:2px dashed #555"></i> Startgebiet</span><span><i class="zl" style="border-top:3px solid '+COL[0]+'"></i> Startpunkte je Höhe, Punkt = '+R.D+' min</span><span><i class="zl" style="border-top:4px solid #c2185b"></i> gewählte Fahrt</span>':''}

/* ---------- Bedienung ---------- */
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.zq)return;const k=t.dataset.zq;SET.ziel[k]=t.dataset.num?+t.value:t.value;W.saveSet();ST.res=null;ST.sel=null;ST.err='';render()});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('#z-run')){run();return}
  if(t.closest('#z-stop')){W.jobCancel(ST,'ziel');render();return}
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
  W.pkRegister('ziel',{map:()=>null,cur:()=>SET.ziel.tgt||null,set:(n,lat,lon)=>{SET.ziel.tgt={n:String(n||'Ziel').replace(/^(Eigener )?Startplatz\b/,'Ziel'),lat,lon};ST.res=null;ST.sel=null;ST.err=''},del:()=>{SET.ziel.tgt=null;ST.res=null;ST.sel=null},render});
  render()}
window.BWZ={ST,run,render,draw,tArr,mySites};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else setTimeout(boot,0);
})();
