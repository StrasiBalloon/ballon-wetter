/* Wetterkarte: Bodendruck (Isobaren, H/T), Wind als Windpfeile in vier Höhen, Wolken, Niederschlag – animiert, mit der gewählten Fahrt.
   Feld 1,5° über Europa oder rund um einen Startplatz (weltweit), 72 h stündlich. Geladen erst beim Öffnen des Reiters. */
(function(){
'use strict';
const W=window.BW,B=window.B,$=s=>document.querySelector(s),esc=W.esc,Y=()=>window.BWSYN;
const D=1.5,HRS=72,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const LEV=[['10','Boden (10 m)',0],['850','1500 m (850 hPa)',1500],['700','3000 m (700 hPa)',3000],['500','5500 m (500 hPa)',5500]];
const BASE=['pressure_msl','cloud_cover','precipitation','wind_speed_10m','wind_direction_10m'];
const M={F:{},key:'eu',busy:false,err:'',ti:0,lev:'10',auto:true,lay:{iso:true,wind:true,cloud:true,rain:true},res:0.25,cv:{},radar:null,play:null,route:'',map:null,pt:null,fitKey:''};
const SEL=[['#a-detail','Alpenüberquerung'],['#w-detail','Weitfahrt'],['#g-detail','Gasballon'],['#e-detail2','Eco Flight']];
const routes=()=>{const o=[];const g=window.BWF&&window.BWF.DETget;if(g)for(const[s,n]of SEL){const r=g(s);if(r&&r.path&&r.path.length>1)o.push({s,n,r})}return o};
const curRoute=()=>{const R=routes();return(R.find(x=>x.s===M.route)||{}).r||null};
const rAlt=q=>q.alt!=null?q.alt:(q.ft||0)*0.3048;
function posAt(r,t){const p=r.path;if(t<p[0].t||t>p[p.length-1].t)return null;for(let i=1;i<p.length;i++)if(p[i].t>=t){const a=p[i-1],b=p[i],w=(t-a.t)/Math.max(1,b.t-a.t);return{lat:a.lat+(b.lat-a.lat)*w,lon:a.lon+(b.lon-a.lon)*w,alt:rAlt(a)+(rAlt(b)-rAlt(a))*w}}return null}
/* Ausschnitt: Europa grob (ca. 165 km) oder fein (ab ca. 25 km) um den Startplatz bzw. um die ganze Fahrt */
function gridOf(){if(M.key==='eu')return{k:'eu',lat0:34,lon0:-15,ny:20,nx:21,d:D,dlon:2.25,step:4};
  let la,lo,span=0;const r=M.key==='route'?curRoute():null;
  if(r){let a=90,b=-90,c=180,d=-180;for(const q of r.path){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}la=(a+b)/2;lo=(c+d)/2;span=Math.max(b-a,(d-c)*Math.cos(la*Math.PI/180))}
  else{const S=W.S1&&W.Q&&W.S1(W.Q.site),c=W.SET.cust;if(S){la=S.lat;lo=S.lon}else if(c){la=+c.lat;lo=+c.lon}else return{k:'eu',lat0:34,lon0:-15,ny:20,nx:21,d:D,dlon:2.25,step:4}}
  const N=21,d=r?clamp(Math.ceil((span+0.6)/(N-1)/M.res)*M.res,M.res,1.5):M.res,dl=Math.round(d/Math.max(0.3,Math.cos(la*Math.PI/180))/0.125)*0.125;
  const dl2=Math.max(dl,d),la0=clamp(Math.round((la-d*(N-1)/2)/d)*d,-88,88-d*(N-1)),lo0=Math.round((lo-dl2*(N-1)/2)/dl2)*dl2;return{k:'f'+d+'|'+la0+'|'+lo0,lat0:la0,lon0:lo0,ny:N,nx:N,d,dlon:dl2,step:d<=0.5?1:2,fine:true}}
const F=()=>M.F[gridOf().k];
async function fetchVars(G,vars,label){const rows=[];for(let y=0;y<G.ny;y+=4)rows.push(y);const dlon=G.dlon||D;
  const parts=await Promise.all(rows.map(y0=>{const la=[],lo=[];for(let y=y0;y<Math.min(G.ny,y0+4);y++)for(let x=0;x<G.nx;x++){la.push(+(G.lat0+y*G.d).toFixed(4));lo.push(+((((G.lon0+x*dlon)+540)%360)-180).toFixed(4))}
    return W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:la.join(','),longitude:lo.join(','),hourly:vars.join(','),forecast_hours:HRS,wind_speed_unit:'kmh',timezone:'GMT'}),undefined,label)}));
  const pts=[].concat(...parts.map(j=>B.parseOM(j)));if(pts.length!==G.nx*G.ny)throw new Error('Wetterfeld unvollständig ('+pts.length+' von '+G.nx*G.ny+' Punkten)');return pts}
function store(Fd,pts,vars){const n=pts.length,nt=Fd.t.length;for(const v of vars){const a=new Float32Array(nt*n);for(let i=0;i<n;i++){const h=pts[i].h[v]||[];for(let k=0;k<nt;k++){const x=h[k];a[k*n+i]=x==null?NaN:x}}Fd.v[v]=a}}
async function load(force){const G=gridOf();if(M.busy)return;if(M.F[G.k]&&!force&&Date.now()-M.F[G.k].at<2*36e5){render();return}M.busy=true;M.err='';render();
  try{const pts=await fetchVars(G,BASE,'Wetterkarte – Druck, Wind, Wolken, Regen');const t=pts[0].t.slice(0,HRS),Fd={t,nx:G.nx,ny:G.ny,lat0:G.lat0,lon0:G.lon0,d:G.d,dlon:G.dlon||G.d,step:G.step||4,v:{},at:Date.now()};store(Fd,pts,BASE);M.F[G.k]=Fd;
    M.ti=clamp(Math.round((Date.now()-t[0])/36e5),0,t.length-1);const r=curRoute();if(r)M.ti=clamp(Math.round((r.path[0].t-t[0])/36e5),0,t.length-1)}
  catch(e){M.err=W.errText?W.errText(e):String(e)}
  M.busy=false;render();if(F()&&M.lev!=='10')upper(M.lev);if(F())for(const l of LAYS)if(M.lay[l[0]]&&l[2])await need(l[2])}
async function upper(lev){const Fd=F();if(!Fd||lev==='10'||Fd.v['wind_speed_'+lev+'hPa']||Fd.up===lev)return;Fd.up=lev;render();
  try{const vars=['wind_speed_'+lev+'hPa','wind_direction_'+lev+'hPa'],pts=await fetchVars(gridOf(),vars,'Wetterkarte – Wind '+lev+' hPa');store(Fd,pts,vars)}catch(e){M.err=W.errText?W.errText(e):String(e)}
  Fd.up=null;render()}
/* Zusatz-Ebenen: Variablen erst laden, wenn die Ebene eingeschaltet wird */
const LAYS=[['wind','Windpfeile',null],['windc','Windstärke farbig',null],['gust','Böen am Boden',['wind_gusts_10m','temperature_2m']],['iso','Isobaren',null],['cloud','Wolken gesamt',null],['cl','tiefe Wolken',['cloud_cover_low','cloud_cover_mid','cloud_cover_high']],['cm','mittlere Wolken',['cloud_cover_low','cloud_cover_mid','cloud_cover_high']],['ch','hohe Wolken',['cloud_cover_low','cloud_cover_mid','cloud_cover_high']],
  ['rain','Regen (Modell)',null],['radar','Regenradar jetzt (gemessen)',null],['vis','Sicht / Nebel',['visibility','cape','freezing_level_height']],['cape','Gewitter (CAPE)',['visibility','cape','freezing_level_height']],['frz','Nullgradgrenze',['visibility','cape','freezing_level_height']],['temp','Temperatur am Boden',['wind_gusts_10m','temperature_2m']]];
/* Schichten der Wetterkarte: Gruppen, Kurzname, Symbol (ICAO-nah) und ein Satz Erklärung für Mouseover/Antippen */
const LGRP=[['Wind',['wind','windc','gust']],['Druck',['iso']],['Wolken',['cloud','cl','cm','ch']],['Niederschlag',['rain','radar']],['Gefahren',['vis','cape']],['Temperatur',['frz','temp']]];
const LSV={barb:'<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(50 12 12)"><path d="M12 3v18M12 3l7-2.400M12 6.500l7-2.400"/></g>',ok:n=>'<circle cx="12" cy="12" r="8" fill="'+(n===4?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.800"/>'+(n===4?'':'<text x="12" y="16" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">'+n+'</text>')};
const LINF={wind:['Pfeile',LSV.barb,'Windfiederung: Schaft zeigt, woher der Wind kommt. Kurzer Strich 5 kt, langer 10 kt, Dreieck 50 kt.'],
  windc:['Stärke','<path d="M3 16c3-6 6-6 9 0s6 6 9 0" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M3 9c3-6 6-6 9 0s6 6 9 0" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" opacity=".45"/>','Windstärke als Farbfläche: gelb ab 30, orange ab 50, rot ab 75 km/h.'],
  gust:['Böen','<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(50 12 12)"><path d="M12 3v18M12 10.500l7-2.400"/><path d="M12 2.500l7 2-7 2z" fill="currentColor"/></g>','Stärkste Böen am Boden (10 m) in der gewählten Stunde.'],
  iso:['Isobaren','<path d="M3 8c5-4 13-4 18 0M3 13c5-4 13-4 18 0M3 18c5-4 13-4 18 0" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>','Linien gleichen Luftdrucks am Boden, mit Hoch (H) und Tief (T). Eng beieinander = viel Wind.'],
  cloud:['gesamt',LSV.ok(4),'Gesamtbedeckung: alle Wolkenstockwerke zusammen.'],cl:['tief',LSV.ok('L'),'Tiefe Wolken (bis etwa 2000 m): Stratus, Hochnebel, Quellwolken – entscheidend für Start und Landung.'],
  cm:['mittel',LSV.ok('M'),'Mittelhohe Wolken (etwa 2000–6000 m).'],ch:['hoch',LSV.ok('H'),'Hohe Wolken (über etwa 6000 m): Schleier, für die Fahrt meist ohne Belang.'],
  rain:['Modell','<circle cx="7" cy="12" r="3" fill="currentColor"/><circle cx="17" cy="12" r="3" fill="currentColor"/>','Niederschlag laut Wettermodell für die gewählte Stunde.'],
  radar:['Radar','<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M12 12l5.500-5.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.800" fill="currentColor"/>','Regenradar: gemessener Niederschlag jetzt – unabhängig von der Zeitleiste.'],
  vis:['Nebel','<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>','Sicht am Boden: dunkel = unter 1 km (Nebel).'],
  cape:['Gewitter','<path d="M5 5h13M8 5v15M18 5l-6 7 5 7.500m0 0-4-.8m4 .8.500-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>','Gewitterneigung (CAPE): je kräftiger die Farbe, desto mehr Energie für Schauer und Gewitter.'],
  frz:['0 °C','<text x="12" y="16.500" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">0°</text>','Höhe der Nullgradgrenze – darüber ist in Wolken Vereisung möglich.'],
  temp:['Boden','<path d="M12 4v10" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/><circle cx="12" cy="17" r="3.400" fill="currentColor"/>','Temperatur 2 m über Boden.']};
async function need(vars){const Fd=F();if(!Fd||!vars||Fd.v[vars[0]]||Fd.ld===vars[0])return;Fd.ld=vars[0];draw();
  try{store(Fd,await fetchVars(gridOf(),vars,'Wetterkarte – Zusatzebenen'),vars)}catch(e){M.err=W.errText?W.errText(e):String(e)}Fd.ld=null;render()}
async function radar(){if(M.radar&&Date.now()-M.radar.at<5*60000)return;try{const j=await (await fetch('https://api.rainviewer.com/public/weather-maps.json')).json(),p=j.radar&&j.radar.past,f=p&&p[p.length-1];if(!f)throw new Error('keine Radarbilder');M.radar={at:Date.now(),t:f.time*1000,u:j.host+f.path+'/256/{z}/{x}/{y}/2/1_1.png'}}catch(e){M.radar={at:Date.now(),err:'Regenradar hier nicht erreichbar'}}draw()}
/* Farbverläufe: [Wert, r, g, b, Deckkraft] */
const RAMP={cloud:[[20,125,135,150,0],[50,125,135,150,.3],[100,115,125,140,.62]],cl:[[20,95,110,135,0],[60,95,110,135,.4],[100,85,100,125,.72]],cm:[[20,140,145,155,0],[100,140,145,155,.55]],ch:[[20,235,240,250,0],[100,235,240,250,.6]],
  rain:[[0.08,140,200,245,0],[0.2,140,200,245,.4],[0.7,60,140,235,.55],[2,20,70,200,.65],[5,150,40,170,.72],[12,220,40,90,.78]],
  windc:[[8,60,180,90,0],[15,60,180,90,.3],[30,190,200,40,.42],[50,240,160,30,.5],[75,225,70,40,.56],[110,150,40,170,.62]],
  vis:[[900,70,75,85,.75],[3000,110,115,125,.55],[6000,150,155,165,.3],[10000,170,175,185,0]],
  cape:[[150,240,220,60,0],[400,240,200,40,.4],[1000,240,130,30,.55],[2000,220,50,40,.65],[3500,150,40,170,.7]],
  temp:[[-25,90,40,160,.45],[-10,40,90,220,.45],[0,60,180,220,.42],[10,90,190,90,.4],[20,235,210,60,.42],[30,235,120,40,.48],[40,200,40,40,.5]]};
function ramp(R,v){if(!(v===v))return null;if(v<=R[0][0])return R[0];if(v>=R[R.length-1][0])return R[R.length-1];for(let i=1;i<R.length;i++)if(v<=R[i][0]){const a=R[i-1],b=R[i],w=(v-a[0])/(b[0]-a[0]);return[v,a[1]+(b[1]-a[1])*w,a[2]+(b[2]-a[2])*w,a[3]+(b[3]-a[3])*w,a[4]+(b[4]-a[4])*w]}return null}
const Rr=Math.PI/180,myd=lat=>Math.log(Math.tan(Math.PI/4+lat*Rr/2))/Rr,imyd=y=>(2*Math.atan(Math.exp(y*Rr))-Math.PI/2)/Rr;
/* weiches Rasterbild einer Ebene in Mercator-Zeilen (wird von der Karte gestreckt und geglättet) */
function image(Fd,key,a,R){const f=8,Wp=(Fd.nx-1)*f+1,Hp=(Fd.ny-1)*f+1,lat1=Fd.lat0+(Fd.ny-1)*Fd.d,y0=myd(Fd.lat0),y1=myd(lat1);
  let cv=M.cv[key];if(!cv||cv.width!==Wp||cv.height!==Hp){cv=document.createElement('canvas');cv.width=Wp;cv.height=Hp;M.cv[key]=cv}const cx=cv.getContext('2d'),im=cx.createImageData(Wp,Hp),dt=im.data;
  for(let j=0;j<Hp;j++){const fy=clamp((imyd(y1-(y1-y0)*j/(Hp-1))-Fd.lat0)/Fd.d,0,Fd.ny-1.0001),iy=fy|0,wy=fy-iy;
    for(let i=0;i<Wp;i++){const fx=Math.min(i/f,Fd.nx-1.0001),ix=fx|0,wx=fx-ix,v=a[iy*Fd.nx+ix]*(1-wy)*(1-wx)+a[iy*Fd.nx+ix+1]*(1-wy)*wx+a[(iy+1)*Fd.nx+ix]*wy*(1-wx)+a[(iy+1)*Fd.nx+ix+1]*wy*wx,c=ramp(R,v),o=(j*Wp+i)*4;
      if(c&&c[4]>0){dt[o]=c[1];dt[o+1]=c[2];dt[o+2]=c[3];dt[o+3]=Math.round(c[4]*255)}}}
  cx.putImageData(im,0,0);return{cv,lat0:Fd.lat0,lat1,lon0:Fd.lon0,lon1:Fd.lon0+(Fd.nx-1)*Fd.dlon}}
const vk=(lev,w)=>lev==='10'?'wind_'+w+'_10m':'wind_'+w+'_'+lev+'hPa';
/* Wert an einem Punkt (bilinear), Wind über u/v */
function at(Fd,v,k,lat,lon){const a=Fd.v[v];if(!a)return null;const n=Fd.nx*Fd.ny,fy=(lat-Fd.lat0)/Fd.d,fx=(lon-Fd.lon0)/Fd.dlon;if(fy<0||fx<0||fy>Fd.ny-1||fx>Fd.nx-1)return null;
  const iy=Math.min(Fd.ny-2,fy|0),ix=Math.min(Fd.nx-2,fx|0),wy=fy-iy,wx=fx-ix,g=(y,x)=>a[k*n+y*Fd.nx+x];return g(iy,ix)*(1-wy)*(1-wx)+g(iy,ix+1)*(1-wy)*wx+g(iy+1,ix)*wy*(1-wx)+g(iy+1,ix+1)*wy*wx}
function windAt(Fd,lev,k,lat,lon){const n=Fd.nx*Fd.ny,S=Fd.v[vk(lev,'speed')],Dd=Fd.v[vk(lev,'direction')];if(!S||!Dd)return null;const fy=(lat-Fd.lat0)/Fd.d,fx=(lon-Fd.lon0)/Fd.dlon;if(fy<0||fx<0||fy>Fd.ny-1||fx>Fd.nx-1)return null;
  const iy=Math.min(Fd.ny-2,fy|0),ix=Math.min(Fd.nx-2,fx|0),wy=fy-iy,wx=fx-ix;let u=0,v=0;for(const[y,x,w]of[[iy,ix,(1-wy)*(1-wx)],[iy,ix+1,(1-wy)*wx],[iy+1,ix,wy*(1-wx)],[iy+1,ix+1,wy*wx]]){const i=k*n+y*Fd.nx+x,r=Dd[i]*Math.PI/180;u+=w*S[i]*Math.sin(r);v+=w*S[i]*Math.cos(r)}
  const sp=Math.hypot(u,v);return sp===sp?{sp,dir:(Math.atan2(u,v)*180/Math.PI+360)%360}:null}
const slice=(Fd,v,k)=>{const n=Fd.nx*Fd.ny;return Fd.v[v].subarray(k*n,(k+1)*n)};
const rainCol=mm=>mm>=5?'rgba(150,40,170,.62)':mm>=2?'rgba(20,60,190,.58)':mm>=0.7?'rgba(40,120,225,.5)':mm>=0.25?'rgba(90,170,240,.42)':'rgba(140,200,245,.32)';
function overlay(k){const Fd=F(),ov={lines:[],marks:[],barbs:[],barbGap:46};if(!Fd)return ov;const L=M.lay;
  ov.images=[];ov.tiles=[];const img=(lay,v,rk)=>{if(L[lay]&&Fd.v[v])ov.images.push(image(Fd,lay,slice(Fd,v,k),RAMP[rk||lay]))};
  img('temp','temperature_2m');img('windc',vk(M.lev,'speed'));if(L.gust&&Fd.v.wind_gusts_10m)ov.images.push(image(Fd,'gust',slice(Fd,'wind_gusts_10m',k),RAMP.windc));
  img('ch','cloud_cover_high');img('cm','cloud_cover_mid');img('cl','cloud_cover_low');img('cloud','cloud_cover');img('vis','visibility');img('cape','cape');img('rain','precipitation');
  if(L.radar&&M.radar&&M.radar.u)ov.tiles.push({u:M.radar.u,max:7,alpha:0.75});
  if(L.frz&&Fd.v.freezing_level_height&&Y()){const sx=Fd.dlon/Fd.d;for(const c of Y().contours(null,Fd.d<=0.5?250:500,null,{a:slice(Fd,'freezing_level_height',k),nx:Fd.nx,ny:Fd.ny,lat0:Fd.lat0,lon0:Fd.lon0,d:Fd.d}))ov.lines.push({pts:c.pts.map(q=>({lat:q.lat,lon:Fd.lon0+(q.lon-Fd.lon0)*sx})),iso:true,isoLabel:'0° '+c.lv+' m',width:1.4,color:'#0aa3c2'})}
  if(L.iso&&Y()){const fld={a:slice(Fd,'pressure_msl',k),nx:Fd.nx,ny:Fd.ny,lat0:Fd.lat0,lon0:Fd.lon0,d:Fd.d};
    /* Längengitter kann gestreckt sein (hohe Breiten): Linien danach umrechnen */
    const sx=Fd.dlon/Fd.d,fix=q=>({lat:q.lat,lon:Fd.lon0+(q.lon-Fd.lon0)*sx});
    for(const c of Y().contours(null,Fd.step,null,fld))ov.lines.push({pts:sx===1?c.pts:c.pts.map(fix),iso:true,isoLabel:String(c.lv),width:c.lv%(Fd.step*5)===0?1.9:1.1,color:c.lv>=1016?'#1f5fbf':'#b3392b'});
    if(Fd.step>=4)for(const c of Y().centers(null,fld))ov.marks.push({lat:c.lat,lon:fix(c).lon,kind:'hl',hl:c.k,label:Math.round(c.p)+''})}
  if(L.wind){const S=Fd.v[vk(M.lev,'speed')],Dd=Fd.v[vk(M.lev,'direction')],n=Fd.nx*Fd.ny;if(S&&Dd)for(let y=0;y<Fd.ny;y++)for(let x=0;x<Fd.nx;x++){const i=k*n+y*Fd.nx+x;if(S[i]===S[i])ov.barbs.push({lat:Fd.lat0+y*Fd.d,lon:Fd.lon0+x*Fd.dlon,sp:S[i],dir:Dd[i]})}
    /* beim Hineinzoomen Zwischenpunkte, damit die Karte nicht leer wirkt */
    if(S&&Dd&&M.map&&M.map.s>=60)for(let y=0;y<Fd.ny-1;y++)for(let x=0;x<Fd.nx-1;x++){const la=Fd.lat0+(y+0.5)*Fd.d,lo=Fd.lon0+(x+0.5)*Fd.dlon,w=windAt(Fd,M.lev,k,la,lo);if(w)ov.barbs.push({lat:la,lon:lo,sp:w.sp,dir:w.dir})}}
  const r=curRoute();if(r){const t=Fd.t[k],p=r.path.map(q=>({lat:q.lat,lon:q.lon})),b=posAt(r,t),e=r.path[r.path.length-1];ov.lines.push({pts:p,color:'#111',width:3.2});
    ov.marks.push({lat:r.path[0].lat,lon:r.path[0].lon,label:'Start '+W.fHM(r.path[0].t),color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung '+W.fHM(e.t),color:'#18864b',kind:'land'});
    if(b)ov.marks.push({lat:b.lat,lon:b.lon,label:'Ballon '+W.fHM(t)+' · '+Math.round(b.alt/100)*100+' m',color:'#e30613',kind:'land'})}
  if(M.pt)ov.marks.push({lat:M.pt.lat,lon:M.pt.lon,label:'Punkt',color:'#8e44ad',kind:'land'});
  return ov}
const levFor=alt=>alt<900?'10':alt<2200?'850':alt<4200?'700':'500';
function info(k){const Fd=F();if(!Fd)return'';const t=Fd.t[k],r=curRoute(),b=r&&posAt(r,t),q=M.pt||b;let h='';
  const line=(nm,la,lo)=>{const p=at(Fd,'pressure_msl',k,la,lo),c=at(Fd,'cloud_cover',k,la,lo),rr=at(Fd,'precipitation',k,la,lo);if(p==null)return'<div class="note">'+esc(nm)+': ausserhalb des Kartenfelds.</div>';
    const ws=LEV.map(L=>{const w=windAt(Fd,L[0],k,la,lo);return w?'<span class="wxw'+(L[0]===M.lev?' on':'')+'"><b>'+L[1].split(' (')[0]+'</b> '+Math.round(w.sp)+' km/h ('+Math.round(w.sp/1.852)+' kt) aus '+B.rose(w.dir)+'</span>':''}).filter(Boolean).join('');
    return'<div class="wxpt"><b>'+esc(nm)+'</b> · '+la.toFixed(2)+'°, '+lo.toFixed(2)+'° · Druck '+Math.round(p)+' hPa · Wolken '+Math.round(c)+' % · Regen '+(rr>=0.05?rr.toFixed(1)+' mm/h':'keiner')+'<div class="wxws">'+ws+'</div></div>'};
  if(b)h+=line('Ballon um '+W.fHM(t)+' auf '+Math.round(b.alt/100)*100+' m',b.lat,b.lon);else if(r)h+='<div class="note">Die Fahrt läuft von '+esc(W.fDH(r.path[0].t))+' bis '+esc(W.fDH(r.path[r.path.length-1].t))+' – Zeit dorthin schieben, dann zeigt die Karte den Ballon.</div>';
  if(M.pt)h+=line('Gewählter Punkt',M.pt.lat,M.pt.lon);else h+='<div class="note">Karte antippen = Werte für diesen Punkt in allen Höhen.</div>';
  return h}
function setT(k){const Fd=F();if(!Fd)return;M.ti=clamp(k,0,Fd.t.length-1);const r=curRoute(),b=r&&posAt(r,Fd.t[M.ti]);if(M.auto&&b){const l=levFor(b.alt);if(l!==M.lev){M.lev=l;upper(l)}}draw()}
/* Start der Wetterkarte: Ausschnitt rund 200 km um den gewählten Startplatz (sonst Hasle) */
function box200(){let c=null;try{const q=W.Q&&W.Q.site;c=q==='cust'?W.SET.cust:(typeof W.sites==='function'?W.sites():Array.isArray(W.sites)?W.sites:[]).find(x=>x.id===q)}catch(e){}if(!c||!isFinite(c.lat))c=W.HASLE&&isFinite(W.HASLE.lat)?W.HASLE:{lat:47.02,lon:7.65};
  const hl=100/111,hw=100/(111*Math.cos(c.lat*Math.PI/180));return{minLat:c.lat-hl,maxLat:c.lat+hl,minLon:c.lon-hw,maxLon:c.lon+hw}}
function draw(){const Fd=F();if(!Fd)return;const k=M.ti,sl=$('#x-sl');if(sl&&+sl.value!==k)sl.value=k;const tt=$('#x-time');if(tt)tt.textContent=W.fDH(Fd.t[k]);
  const lv=$('#x-lev');if(lv)lv.value=M.auto&&curRoute()?'auto':M.lev;const ln=$('#x-levn');if(ln)ln.textContent=M.auto&&curRoute()?'→ '+(LEV.find(l=>l[0]===M.lev)||LEV[0])[1]:'';
  const up=$('#x-up');if(up)up.textContent=Fd.up?'Lade Höhenwind '+Fd.up+' hPa …':Fd.ld?'Lade Zusatzebene …':M.lay.radar&&M.radar?(M.radar.err||'Radar gemessen '+W.fHM(M.radar.t)+' (RainViewer)'):(M.lev!=='10'&&!Fd.v[vk(M.lev,'speed')]?'Höhenwind fehlt':'');
  const pi=$('#x-info');if(pi)pi.innerHTML=info(k);
  const gi=$('#x-grid');if(gi)gi.textContent='Raster: ca. '+Math.round(Fd.d*111)+' km · Isobaren alle '+Fd.step+' hPa · '+(Fd.d<=0.5?'feines Regionalmodell, zeigt auch Täler und Schauer grob':'Übersicht der Grosswetterlage')+'.';
  const db=$('#x-days');if(db){const ds=[];for(let i=0;i<Fd.t.length;i++)if(new Date(Fd.t[i]).getHours()===12)ds.push(i);db.innerHTML=ds.map(i=>'<button data-xt="'+i+'"'+(Math.abs(i-k)<12?' class="pri"':'')+'>'+esc(W.fDay(Fd.t[i]))+'</button>').join('')}
  if(M.map)try{const r=curRoute(),G=gridOf(),fk=G.k+'|'+(r?M.route+r.t0:''),bb=r&&!G.fine?(()=>{let a=90,b=-90,c=180,d=-180;for(const q of r.path){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}return{minLat:a-3,maxLat:b+3,minLon:c-4.5,maxLon:d+4.5}})():!G.fine?box200():{minLat:Fd.lat0+2*Fd.d,maxLat:Fd.lat0+(Fd.ny-3)*Fd.d,minLon:Fd.lon0+2*Fd.dlon,maxLon:Fd.lon0+(Fd.nx-3)*Fd.dlon};
    if(fk!==M.fitKey){M.fitKey=fk;M.map.setOverlay(overlay(k),bb,fk)}else M.map.setOverlay(overlay(k))}catch(e){}}
function render(){const el=$('#x-main');if(!el)return;const Fd=F();
  if(!$('#x-map')){el.innerHTML='<div class="card"><div class="grid2 stepgrid"><label>Wind in Höhe<select id="x-lev"><option value="auto">wie der Ballon (folgt der Fahrt)</option>'+LEV.map(l=>'<option value="'+l[0]+'">'+l[1]+'</option>').join('')+'</select></label>'+
      '<label>Fahrt einblenden<select id="x-route"></select></label><label>Ausschnitt<select id="x-key"><option value="eu">Europa (Übersicht, ca. 165 km)</option><option value="site">fein um den Startplatz (ca. 25 km)</option><option value="route">fein um die Fahrt</option></select></label><label>Feinheit im feinen Ausschnitt<select id="x-res"><option value="0.25">ca. 28 km (550 km breit)</option><option value="0.125">ca. 14 km (280 km breit)</option><option value="0.0625">ca. 7 km (140 km breit)</option></select></label></div>'+
      '<div class="wxlay2">'+LGRP.map(g=>'<div class="lyg"><span class="lyh">'+g[0]+'</span>'+g[1].map(k=>{const l=LAYS.find(x=>x[0]===k),i=LINF[k];return'<label class="lyc" data-tip="'+esc('<b>'+l[1]+'</b><br>'+i[2])+'"><input type="checkbox" data-xlay="'+k+'"'+(M.lay[k]?' checked':'')+'><span class="lyb"><svg viewBox="0 0 24 24" aria-hidden="true">'+i[1]+'</svg>'+i[0]+'</span></label>'}).join('')+'</div>').join('')+'</div><div class="row" style="margin:2px 0">'+'<span class="note" id="x-levn"></span><span class="note" id="x-up"></span></div>'+
      '<div id="x-msg"></div><div class="row wxtime"><button id="x-play" class="pri">▶ Abspielen</button><button data-xstep="-1">◀ 1 h</button><b id="x-time"></b><button data-xstep="1">1 h ▶</button><span id="x-days" class="row"></span></div>'+
      '<input type="range" id="x-sl" min="0" max="'+(HRS-1)+'" step="1" value="0" style="width:100%">'+
      '<div id="x-map" class="vmap wxmap"></div>'+
      '<div class="legend"><span>Windpfeile: Schaft zeigt, woher der Wind kommt · kurzer Strich 5 kt · langer 10 kt · Dreieck 50 kt · ○ windstill</span><span><i class="sw" style="background:rgba(115,125,140,.7)"></i>Wolken</span><span><i class="sw" style="background:rgba(140,200,245,.7)"></i>Regen schwach</span><span><i class="sw" style="background:rgba(20,70,200,.75)"></i>mässig</span><span><i class="sw" style="background:rgba(150,40,170,.8)"></i>stark</span><span><i class="sw" style="background:rgba(190,200,40,.7)"></i>Wind 30</span><span><i class="sw" style="background:rgba(240,160,30,.75)"></i>50</span><span><i class="sw" style="background:rgba(225,70,40,.8)"></i>75 km/h</span><span><i class="sw" style="background:rgba(70,75,85,.8)"></i>Sicht unter 1 km</span><span>Isobaren blau hoch / rot tief · türkis = Nullgradgrenze</span></div>'+
      '<div class="note" id="x-grid"></div><div id="x-info"></div></div>';
    try{M.map=new window.VMap($('#x-map'),{eu:true});M.map.fit(box200());M.map.onMark=q=>{M.pt={lat:q.lat,lon:q.lon};draw()};
      /* Wetter-Ebenen auch im Einschub der Karte */
      if(M.map.addLayers)M.map.addLayers(LAYS.filter(l=>LINF[l[0]]).map(l=>{const k=l[0];return{k,label:l[1],tip:LINF[k][2],icon:LINF[k][1],get:()=>!!M.lay[k],set:on=>{M.lay[k]=on;const cb=document.querySelector('[data-xlay="'+k+'"]');if(cb)cb.checked=on;if(on&&l[2])need(l[2]);if(on&&k==='radar')radar();draw()}}}))}catch(e){M.map=null}}
  const R=routes();if(M.route&&!R.some(x=>x.s===M.route))M.route='';
  $('#x-route').innerHTML='<option value="">keine</option>'+R.map(x=>'<option value="'+x.s+'"'+(x.s===M.route?' selected':'')+'>'+esc(x.n+' · '+((x.r.title||'').split(' · ').slice(-3).join(' · ')||W.fDH(x.r.t0)))+'</option>').join('');
  $('#x-key').value=M.key;{const xr=$('#x-res');if(xr)xr.value=String(M.res)}
  $('#x-msg').innerHTML=M.err?'<div class="box l1">Wetterkarte nicht geladen: '+esc(M.err)+' <button data-xload="1">nochmal</button></div>':M.busy?'<div class="note">Lade Wetterfeld (6 Abrufe) …</div>':!Fd?'<div class="note">Noch nicht geladen. <button data-xload="1">Wetterkarte laden</button></div>':(R.length?'':'<div class="note">Tipp: In Alpenüberquerung, Weitfahrt, Eco oder Gasballon eine Fahrt antippen – sie erscheint dann hier auf der Wetterkarte und der Ballon läuft mit der Zeit mit.</div>');
  if(M.map)try{M.map.resize()}catch(e){}
  draw()}
function stop(){if(M.play){clearInterval(M.play);M.play=null;const b=$('#x-play');if(b)b.textContent='▶ Abspielen'}}
function show(sel){/* aus einem anderen Reiter: Fahrt auf der Wetterkarte zeigen */M.route=sel;M.auto=true;M.key='route';M.pt=null;M.fitKey='';const r=curRoute(),Fd=F();if(r&&Fd)M.ti=clamp(Math.round((r.path[0].t-Fd.t[0])/36e5),0,Fd.t.length-1);try{location.hash='wetter'}catch(e){}}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;const go=t.closest('[data-wxshow]');if(go){show(go.dataset.wxshow);return}
  if(!t.closest('#t-wetter'))return;
  if(t.closest('#x-play')){if(M.play){stop();return}const Fd=F();if(!Fd)return;t.closest('#x-play').textContent='❚❚ Pause';M.play=setInterval(()=>{const Fd2=F();if(!Fd2||$('#t-wetter').hidden){stop();return}const r=curRoute();let a=0,b=Fd2.t.length-1;if(r){a=clamp(Math.floor((r.path[0].t-Fd2.t[0])/36e5)-2,0,b);b=clamp(Math.ceil((r.path[r.path.length-1].t-Fd2.t[0])/36e5)+2,a+1,b)}setT(M.ti>=b?a:M.ti+1)},650);return}
  const st=t.closest('[data-xstep]');if(st){stop();setT(M.ti+ +st.dataset.xstep);return}
  const xt=t.closest('[data-xt]');if(xt){stop();setT(+xt.dataset.xt);return}
  if(t.closest('[data-xload]')){load(true);return}});
document.addEventListener('input',e=>{const t=e.target;if(t&&t.id==='x-sl'){stop();setT(+t.value)}});
document.addEventListener('change',e=>{const t=e.target;if(!t)return;
  if(t.id==='x-lev'){if(t.value==='auto'){M.auto=true;setT(M.ti)}else{M.auto=false;M.lev=t.value;upper(M.lev);draw()}}
  else if(t.id==='x-route'){M.route=t.value;M.fitKey='';const r=curRoute(),Fd=F();if(r&&Fd){M.auto=true;setT(clamp(Math.round((r.path[0].t-Fd.t[0])/36e5),0,Fd.t.length-1))}else draw();if(M.key==='route')load()}
  else if(t.id==='x-key'){M.key=t.value;M.fitKey='';M.pt=null;load()}
  else if(t.id==='x-res'){M.res=+t.value;M.fitKey='';if(M.key==='eu')M.key='site';load()}
  else if(t.dataset&&t.dataset.xlay){const k=t.dataset.xlay;M.lay[k]=t.checked;const L=LAYS.find(l=>l[0]===k);if(t.checked&&L&&L[2])need(L[2]);if(t.checked&&k==='radar')radar();draw()}});
window.BWX={LAYS,need,image,ramp,RAMP,M,load,render,overlay,info,setT,show,routes,gridOf,windAt,at,F,posAt,levFor,upper};
})();
