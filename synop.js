/* Grosswetterlage: Bodendruck (Isobaren), Hoch/Tief, Höhenströmung 500 hPa, Föhndiagramm.
   Ein Druckfeld über Europa (3 Abrufe), geladen erst beim Öffnen der Alpenüberquerung. */
(function(){
'use strict';
const W=window.BW,B=window.B,$=s=>document.querySelector(s),esc=W.esc;
const G={lats:[],lons:[]};for(let la=34;la<=62;la+=2)G.lats.push(la);for(let lo=-16;lo<=30;lo+=2)G.lons.push(lo);
const ALP=[46.5,9.0];
const S={F:null,busy:false,err:'',ti:null,at:0,map:null};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/* Kartenausschnitt: Bereich der gerechneten Fahrt (gewählte Route, sonst alle gültigen), zwei Zoomstufen weiter aussen (Kantenlänge ×4),
   begrenzt auf das geladene Druckfeld. Ohne Fahrt: Europa. Neu gesetzt wird nur, wenn sich der Bereich ändert – eigenes Zoomen bleibt erhalten. */
const EU={minLat:37,maxLat:60,minLon:-12,maxLon:26};
function rideBox(res,sel){
  const A=window.BWA&&window.BWA.A;if(res===undefined){res=A&&A.res;sel=A&&A.sel}
  if(!res||!res.length)return null;let L=res.filter(r=>r&&r.path&&r.path.length>1);const one=L.filter(r=>r.i===sel);if(one.length)L=one;else{const ok=L.filter(r=>r.ok);if(ok.length)L=ok}
  let a=90,b=-90,c=180,d=-180;for(const r of L)for(const p of r.path){if(!isFinite(p.lat)||!isFinite(p.lon))continue;a=Math.min(a,p.lat);b=Math.max(b,p.lat);c=Math.min(c,p.lon);d=Math.max(d,p.lon)}
  if(a>b||c>d)return null;const cl=(a+b)/2,co=(c+d)/2,h=Math.max(b-a,0.5)*2,w=Math.max(d-c,0.7)*2;
  const La=G.lats,Lo=G.lons;return{minLat:Math.max(cl-h,La[0]),maxLat:Math.min(cl+h,La[La.length-1]),minLon:Math.max(co-w,Lo[0]),maxLon:Math.min(co+w,Lo[Lo.length-1])}}
async function load(force){
  if(S.busy)return;if(S.F&&!force&&Date.now()-S.at<3*36e5)return;S.busy=true;S.err='';render();
  try{
    const model=undefined,fd=6,rows=[];/* immer das Standardmodell: Regionalmodelle decken Europa nicht ab */
    for(let i=0;i<G.lats.length;i+=5)rows.push(G.lats.slice(i,i+5));
    const parts=await Promise.all(rows.map(ls=>{const la=[],lo=[];for(const a of ls)for(const o of G.lons){la.push(a);lo.push(o)}
      return W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:la.join(','),longitude:lo.join(','),hourly:'pressure_msl',models:model,forecast_days:fd,timezone:'GMT'}),undefined,'Grosswetterlage – Bodendruck')}));
    const pts=[].concat(...parts.map(j=>B.parseOM(j)));if(pts.length!==G.lats.length*G.lons.length)throw new Error('Druckfeld unvollständig');
    const t=pts[0].t,nx=G.lons.length,ny=G.lats.length,p=t.map((_,k)=>{const a=new Float32Array(nx*ny);for(let i=0;i<pts.length;i++){const v=pts[i].h.pressure_msl[k];a[i]=v==null?NaN:v}return a});
    let up=null;try{const U=B.parseOM(await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:ALP[0],longitude:ALP[1],hourly:'wind_speed_500hPa,wind_direction_500hPa,wind_speed_700hPa,wind_direction_700hPa,temperature_850hPa',models:model,forecast_days:fd,wind_speed_unit:'kmh',timezone:'GMT'}),undefined,'Grosswetterlage – Höhenströmung'))[0];up=U}catch(e){}
    S.F={t,p,nx,ny,up};S.at=Date.now();if(S.ti==null||S.ti>=t.length)S.ti=idxAt(Date.now()+3*36e5);
  }catch(e){S.err=W.errText?W.errText(e):String(e)}
  S.busy=false;render();
}
const idxAt=t=>{const F=S.F;if(!F)return 0;return clamp(Math.round((t-F.t[0])/36e5),0,F.t.length-1)};
/* Druck an einem Punkt (bilinear) */
function pAt(k,lat,lon){const F=S.F,fy=clamp((lat-G.lats[0])/2,0,F.ny-1.001),fx=clamp((lon-G.lons[0])/2,0,F.nx-1.001),iy=fy|0,ix=fx|0,wy=fy-iy,wx=fx-ix,a=F.p[k],g=(y,x)=>a[y*F.nx+x];
  return g(iy,ix)*(1-wy)*(1-wx)+g(iy,ix+1)*(1-wy)*wx+g(iy+1,ix)*wy*(1-wx)+g(iy+1,ix+1)*wy*wx}
/* Feld glätten: Catmull-Rom, 4-fach feiner */
function fine(a,nx,ny,f){const cr=(p0,p1,p2,p3,t)=>0.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t);
  const NX=(nx-1)*f+1,NY=(ny-1)*f+1,tmp=new Float32Array(NX*ny),out=new Float32Array(NX*NY);
  for(let y=0;y<ny;y++)for(let X=0;X<NX;X++){const x=Math.min(nx-2,(X/f)|0),t=X/f-x,g=i=>a[y*nx+clamp(i,0,nx-1)];tmp[y*NX+X]=cr(g(x-1),g(x),g(x+1),g(x+2),t)}
  for(let Y=0;Y<NY;Y++){const y=Math.min(ny-2,(Y/f)|0),t=Y/f-y;for(let X=0;X<NX;X++){const g=i=>tmp[clamp(i,0,ny-1)*NX+X];out[Y*NX+X]=cr(g(y-1),g(y),g(y+1),g(y+2),t)}}
  return{a:out,nx:NX,ny:NY}}
/* Isolinien (Marching Squares), zu Linienzügen verkettet */
function contours(k,step,box,fld){const F=fld||{a:S.F.p[k],nx:S.F.nx,ny:S.F.ny,lat0:G.lats[0],lon0:G.lons[0],d:2},f=fld&&fld.f||4,R=fine(F.a,F.nx,F.ny,f),a=R.a,NX=R.nx,NY=R.ny,dl=F.d/f,LA0=F.lat0,LO0=F.lon0;let mn=1e9,mx=-1e9;for(const v of a){if(v<mn)mn=v;if(v>mx)mx=v}
  const out=[];
  for(let lv=Math.ceil(mn/step)*step;lv<=mx;lv+=step){const segs=[];
    for(let y=0;y<NY-1;y++)for(let x=0;x<NX-1;x++){
      if(box){const la=LA0+y*dl,lo=LO0+x*dl;if(la<box[0]-dl||la>box[1]||lo<box[2]-dl||lo>box[3])continue}
      const v0=a[y*NX+x],v1=a[y*NX+x+1],v2=a[(y+1)*NX+x+1],v3=a[(y+1)*NX+x];if(v0!==v0||v1!==v1||v2!==v2||v3!==v3)continue;
      const c=(v0>=lv?1:0)|(v1>=lv?2:0)|(v2>=lv?4:0)|(v3>=lv?8:0);if(c===0||c===15)continue;
      const e=i=>{/* Kante i: 0 unten(v0-v1) 1 rechts(v1-v2) 2 oben(v3-v2) 3 links(v0-v3) */
        if(i===0)return[x+(lv-v0)/(v1-v0),y];if(i===1)return[x+1,y+(lv-v1)/(v2-v1)];if(i===2)return[x+(lv-v3)/(v2-v3),y+1];return[x,y+(lv-v0)/(v3-v0)]};
      const T={1:[[3,0]],2:[[0,1]],3:[[3,1]],4:[[1,2]],5:[[3,2],[0,1]],6:[[0,2]],7:[[3,2]],8:[[2,3]],9:[[0,2]],10:[[0,3],[1,2]],11:[[1,2]],12:[[1,3]],13:[[0,1]],14:[[3,0]]}[c];
      for(const s of T)segs.push([e(s[0]),e(s[1])])}
    /* verketten */
    const key=p=>Math.round(p[0]*1000)+'|'+Math.round(p[1]*1000),M=new Map();segs.forEach((s,i)=>{for(const p of s){const kk=key(p);(M.get(kk)||M.set(kk,[]).get(kk)).push(i)}});
    const used=new Uint8Array(segs.length);
    for(let i=0;i<segs.length;i++){if(used[i])continue;used[i]=1;const line=[segs[i][0],segs[i][1]];
      for(const dir of[1,0]){for(;;){const end=dir?line[line.length-1]:line[0],c2=(M.get(key(end))||[]).find(j=>!used[j]);if(c2==null)break;used[c2]=1;const s=segs[c2],nxt=key(s[0])===key(end)?s[1]:s[0];dir?line.push(nxt):line.unshift(nxt)}}
      if(line.length>=4)out.push({lv,pts:line.map(p=>({lat:LA0+p[1]*dl,lon:LO0+p[0]*dl}))})}}
  return out}
/* Hoch- und Tiefdruckkerne */
function centers(k,fld){const F=fld||{a:S.F.p[k],nx:S.F.nx,ny:S.F.ny,lat0:G.lats[0],lon0:G.lons[0],d:2},a=F.a,res=[];
  for(let y=1;y<F.ny-1;y++)for(let x=1;x<F.nx-1;x++){const v=a[y*F.nx+x];let hi=true,lo=true;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(!dx&&!dy)continue;const yy=y+dy,xx=x+dx;if(yy<0||xx<0||yy>=F.ny||xx>=F.nx)continue;const w=a[yy*F.nx+xx];if(w>=v)hi=false;if(w<=v)lo=false}
    if(hi&&v>=1015)res.push({k:'H',p:v,lat:F.lat0+y*F.d,lon:F.lon0+x*F.d});if(lo&&v<=1012)res.push({k:'T',p:v,lat:F.lat0+y*F.d,lon:F.lon0+x*F.d})}
  return res}
const AREAS=[[54,62,-16,-4,'westlich von Schottland'],[49,60,-11,2,'über den Britischen Inseln'],[54,62,2,16,'über Südskandinavien / Nordsee'],[54,62,16,30,'über dem Baltikum'],[42,49,-16,-2,'über der Biskaya'],[34,44,-16,-4,'über Portugal / Azorenraum'],[36,44,-4,4,'über Spanien'],[43,49,-2,6,'über Frankreich'],[47,55,5,15,'über Deutschland'],[45,48,5,15,'über den Alpen'],[47,55,15,30,'über Polen / Osteuropa'],[40,47,15,30,'über dem Balkan'],[40,45.5,6,15,'über Norditalien / Golf von Genua'],[34,40,4,20,'über dem zentralen Mittelmeer'],[34,40,20,30,'über dem östlichen Mittelmeer']];
const area=c=>{let best=null,bd=1e9;for(const A of AREAS){const d=Math.hypot(c.lat-(A[0]+A[1])/2,(c.lon-(A[2]+A[3])/2)*0.65);if(c.lat>=A[0]&&c.lat<=A[1]&&c.lon>=A[2]&&c.lon<=A[3]&&d<bd){bd=d;best=A[4]}}return best||'am Kartenrand'};
/* Lage in Worten */
function lage(k){const F=S.F,t=F.t[k],pA=pAt(k,ALP[0],ALP[1]),dp=pAt(k,45.5,9.2)-pAt(k,47.4,8.5),C=centers(k),up=F.up,ui=up?clamp(Math.round((t-up.t[0])/36e5),0,up.t.length-1):0;
  const sp5=up?up.h.wind_speed_500hPa[ui]:null,d5=up?up.h.wind_direction_500hPa[ui]:null,sp7=up?up.h.wind_speed_700hPa[ui]:null,d7=up?up.h.wind_direction_700hPa[ui]:null;
  let name,lv=0;const why=[];
  if(sp5!=null&&d5!=null){const r=B.rose(d5),sec=(Math.round(d5/45)%8+8)%8;
    if(sp5<30)name=pA>=1020?'Flache Hochdrucklage':pA<=1008?'Flache Tiefdrucklage':'Flache Druckverteilung';
    else name=['Nordlage','Nordostlage (Bise)','Ostlage (Bise)','Südostlage','Südlage','Südwestlage','Westlage','Nordwestlage'][sec];
    why.push('Höhenströmung 500 hPa aus '+r+' mit '+Math.round(sp5)+' km/h'+(sp7!=null?', 700 hPa aus '+B.rose(d7)+' mit '+Math.round(sp7)+' km/h':''));
    /* Eignung für die Überquerung Nord → Süd */
    const north=Math.cos(d7!=null?d7*Math.PI/180:d5*Math.PI/180);
    if(north>0.5)why.push('nördliche Strömung trägt über den Kamm nach Süden');else if(north<-0.3){why.push('südliche Strömung – Überquerung nach Süden kaum möglich');lv=2}else{why.push('Strömung quer zum Alpenkamm – Überquerung nur mit passender Höhenschicht');lv=Math.max(lv,1)}
    if(sp7!=null&&sp7>80){why.push('starker Wind auf Kammhöhe');lv=Math.max(lv,1)}}
  else name=pA>=1020?'Hochdruckeinfluss':pA<=1008?'Tiefdruckeinfluss':'Lage ohne Höhenwind-Daten';
  const fo=Math.abs(dp)>=8?'starker ':Math.abs(dp)>=4?'':null;if(fo!=null){why.push(fo+(dp>0?'Südföhn':'Nordföhn')+' ('+(dp>0?'+':'')+dp.toFixed(1)+' hPa Süd − Nord)');lv=Math.max(lv,Math.abs(dp)>=8?2:1)}
  const H=C.filter(c=>c.k==='H').sort((a,b)=>b.p-a.p)[0],T=C.filter(c=>c.k==='T').sort((a,b)=>a.p-b.p)[0];
  return{t,name,lv,why,pA,dp,H,T,C,sp5,d5,sp7,d7}}
function overlay(k,opt){opt=opt||{};const step=opt.step||4,iso=contours(k,step,opt.box).map(c=>({pts:c.pts,iso:true,isoLabel:String(c.lv),width:c.lv%(step*5)===0||c.lv===1016?1.9:1.1,color:c.lv>=1016?'#1f5fbf':'#b3392b'}));
  const marks=opt.noHL?[]:centers(k).map(c=>({lat:c.lat,lon:c.lon,kind:'hl',hl:c.k,label:Math.round(c.p)+''}));return{lines:iso,marks}}
/* Föhndiagramm: Druckdifferenz Süd − Nord über die Zeit */
function foehnSvg(){const F=S.F;if(!F)return'';const n=F.t.length,Wd=Math.max(560,Math.min(900,(window.innerWidth||900)-40)),Hh=150,L=40,R=10,T=14,Bm=24,d=[];for(let k=0;k<n;k++)d.push(pAt(k,45.5,9.2)-pAt(k,47.4,8.5));
  const m=Math.max(10,Math.ceil(Math.max(...d.map(Math.abs))/2)*2),X=k=>L+(Wd-L-R)*k/(n-1),Y=v=>T+(Hh-T-Bm)*(m-v)/(2*m);
  let s='<div class="chartx"><svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart" role="img" aria-label="Föhndiagramm">';
  const band=(a,b,c)=>'<rect x="'+L+'" y="'+Y(b)+'" width="'+(Wd-L-R)+'" height="'+(Y(a)-Y(b))+'" fill="'+c+'"/>';
  s+=band(8,m,'rgba(207,46,34,.16)')+band(4,8,'rgba(224,165,44,.18)')+band(-4,4,'rgba(24,134,75,.12)')+band(-8,-4,'rgba(224,165,44,.18)')+band(-m,-8,'rgba(207,46,34,.16)');
  for(const v of[-8,-4,0,4,8])s+='<line x1="'+L+'" x2="'+(Wd-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--line)" stroke-width="'+(v?0.6:1.2)+'"/><text x="'+(L-5)+'" y="'+(Y(v)+4)+'" text-anchor="end" font-size="11" fill="var(--mut)">'+(v>0?'+':'')+v+'</text>';
  s+='<text x="'+(L+5)+'" y="'+(T+11)+'" font-size="11" fill="var(--mut)">Südföhn ↑ (hPa Süd − Nord)</text><text x="'+(L+5)+'" y="'+(Hh-Bm-5)+'" font-size="11" fill="var(--mut)">Nordföhn ↓</text>';
  for(let k=0;k<n;k++){const D=new Date(F.t[k]);if(D.getHours()===0){s+='<line x1="'+X(k)+'" x2="'+X(k)+'" y1="'+T+'" y2="'+(Hh-Bm)+'" stroke="var(--line)"/><text x="'+(X(k)+4)+'" y="'+(Hh-8)+'" font-size="11" fill="var(--mut)">'+esc(W.fDay(F.t[k]))+'</text>'}}
  s+='<polyline fill="none" stroke="var(--fg)" stroke-width="2.2" stroke-linejoin="round" points="'+d.map((v,k)=>X(k).toFixed(1)+','+Y(v).toFixed(1)).join(' ')+'"/>';
  if(S.ti!=null)s+='<line x1="'+X(S.ti)+'" x2="'+X(S.ti)+'" y1="'+T+'" y2="'+(Hh-Bm)+'" stroke="var(--acc)" stroke-width="2"/><circle cx="'+X(S.ti)+'" cy="'+Y(d[S.ti])+'" r="4.5" fill="var(--acc)"/>';
  for(let k=0;k<n;k+=3)s+='<rect data-syt="'+k+'" x="'+(X(k)-(Wd-L-R)/(n-1)*1.5)+'" y="'+T+'" width="'+((Wd-L-R)/(n-1)*3)+'" height="'+(Hh-T-Bm)+'" fill="transparent" style="cursor:pointer"><title>'+esc(W.fDH(F.t[k]))+': '+(d[k]>0?'+':'')+d[k].toFixed(1)+' hPa</title></rect>';
  return s+'</svg></div>'}
function render(){const el=$('#a-syn');if(!el)return;const F=S.F;
  if(!F){el.innerHTML='<div class="card"><h2>Grosswetterlage</h2>'+(S.err?'<div class="box l1">Druckfeld nicht geladen: '+esc(S.err)+' <button data-syload="1">nochmal</button></div>':'<div class="note">'+(S.busy?'Lade Bodendruck über Europa …':'Wird beim Öffnen geladen.')+'</div>')+'</div>';return}
  const k=S.ti,L=lage(k),days=[];for(let i=0;i<F.t.length;i++){const D=new Date(F.t[i]);if(D.getHours()===12)days.push(i)}
  if(!$('#a-synmap')){el.innerHTML='<div class="card"><h2>Grosswetterlage <span id="a-synt" class="note"></span></h2><div id="a-synsum"></div><div id="a-synbtn" class="row" style="margin:6px 0"></div><div id="a-synmap" class="vmap synmap"></div><div class="note">Blau = hoher Druck, rot = tiefer Druck, Linien alle 4 hPa. Enge Linien = viel Wind.</div><h3>Föhn: Druckunterschied Süd − Nord</h3><div id="a-synf"></div><div class="note">Grün = ruhig, gelb = Föhn ab 4 hPa, rot = starker Föhn ab 8 hPa. Antippen = Zeitpunkt für die Karte.</div></div>';
    try{S.map=new window.VMap($('#a-synmap'),{eu:true});S.fitKey='';}catch(e){S.map=null}}
  if(S.map){const b=rideBox(),key=b?[b.minLat,b.maxLat,b.minLon,b.maxLon].map(x=>x.toFixed(2)).join(','):'eu';if(key!==S.fitKey){S.fitKey=key;try{S.map.fit(b||EU)}catch(e){}}}
  $('#a-synt').textContent='· '+W.fDH(L.t);
  $('#a-synsum').innerHTML='<div class="box l'+L.lv+'"><b>'+esc(L.name)+'</b> · Druck über den Alpen '+Math.round(L.pA)+' hPa'+(L.H?' · Hoch '+Math.round(L.H.p)+' hPa '+esc(area(L.H)):'')+(L.T?' · Tief '+Math.round(L.T.p)+' hPa '+esc(area(L.T)):'')+'<br>'+esc(L.why.join(' · '))+'</div>';
  $('#a-synbtn').innerHTML=days.map(i=>'<button data-syt="'+i+'"'+(Math.abs(i-k)<12?' class="pri"':'')+'>'+esc(W.fDay(F.t[i]))+'</button>').join('')+'<span class="note">Uhrzeit:</span>'+[6,9,12,15,18].map(h=>{const base=k-((new Date(F.t[k]).getHours()));const i=clamp(base+h,0,F.t.length-1);return'<button data-syt="'+i+'"'+(i===k?' class="pri"':'')+'>'+h+' h</button>'}).join('');
  $('#a-synf').innerHTML=foehnSvg();
  if(S.map){try{S.map.resize();S.map.setOverlay(overlay(k),null,'syn')}catch(e){}}
}
function setTime(t){if(!S.F)return;S.ti=idxAt(t);render()}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-syt],[data-syload]');if(!b)return;if(b.dataset.syload){load(true);return}S.ti=+b.dataset.syt;render();
  if(window.BWA&&window.BWA.render&&window.BWA.A&&window.BWA.A.res)try{window.BWA.render()}catch(_){}});
window.BWSYN={fine,area,S,G,load,render,rideBox,lage,overlay,contours,centers,pAt,setTime,foehnSvg,idxAt};
})();
