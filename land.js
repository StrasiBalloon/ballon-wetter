/* Ballon-Wetter – Landeraum bewerten (OpenStreetMap über Overpass):
   Entlang der letzten Fahrminuten wird das Gelände in 50-m-Zellen eingeteilt: freie Felder (Acker, Wiese, Weide), Wald, Wasser,
   Siedlung/Industrie, Schutzgebiete, dazu Hochspannungsleitungen (150 m Abstand) und die Zufahrt für die Crew (Strassen, Feldwege).
   Ergebnis: Bewertung des geplanten Landeorts, Anteil freier Flächen im Umkreis 1 km und die besten Landefelder entlang der Bahn. */
(function(){
'use strict';
const B=window.B,W=window.BW,$=s=>document.querySelector(s);
const{esc,fHM}=W;
const OVP=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.osm.ch/api/interpreter'];
const CACHE=new Map();
const DOWN={};
const inClaude=()=>!!(window.claude&&window.claude.use);
/* gültig ist nur eine vollständige Antwort: Overpass meldet Zeitüberschreitung und Überlast als «remark» mit leerer Liste – das ist kein «hier gibt es nichts» */
const good=j=>!!(j&&Array.isArray(j.elements)&&!(j.remark&&/error|timeout|timed out|rate|memory/i.test(j.remark)));
async function getJSON(q){const key=q;if(CACHE.has(key))return CACHE.get(key);let err=null;
  /* Ein Server, der gerade gescheitert ist, kommt 15 min lang erst nach dem anderen dran – sonst kostet jede Abfrage wieder denselben Fehlversuch (bis 40 s).
     Getauscht werden nur die beiden weltweiten Server; overpass.osm.ch (nur Schweiz) bleibt letzter Ausweg. */
  const now=Date.now(),down=u=>DOWN[u]&&now-DOWN[u]<9e5?1:0,ord=OVP.slice(0,2).sort((x,y)=>down(x)-down(y)).concat(OVP.slice(2)),mark=(i,ok)=>{if(ok)delete DOWN[ord[i]];else DOWN[ord[i]]=Date.now()};
  const urls=ord.map(u=>u+'?data='+encodeURIComponent(q));
  const why=t=>/rate_limited|Too Many/i.test(t)?'Server ausgelastet':/timeout|runtime error/i.test(t)?'Zeitüberschreitung':'ungültige Antwort';
  /* zuerst über den Zwischenserver (gemeinsamer Speicher 7 Tage), dann direkt */
  for(let i=0;i<2;i++){const u=urls[i];try{const raw=await W.scrape(u,7*864e5,'OpenStreetMap-Landnutzung für die Landeplatzwahl eines Ballonfahrt-Planungstools abrufen');const j=B.extractJSON(raw&&raw.rawHtml!=null?raw.rawHtml:raw);if(good(j)){mark(i,1);CACHE.set(key,j);return j}mark(i,0);err=(j&&j.remark)?why(j.remark):err||'keine Daten'}catch(e){mark(i,0);err=err||String(e&&e.message||e)}}
  if(!inClaude())for(const u of urls){try{const r=await fetch(u),t=await r.text();if(!r.ok){err='Overpass HTTP '+r.status;continue}let j=null;try{j=JSON.parse(t)}catch(e){err=why(t);continue}if(good(j)){CACHE.set(key,j);return j}err=why(j&&j.remark||'')}catch(e){err='keine Verbindung'}}
  throw{code:'osm',message:'Landnutzung gerade nicht abrufbar (OpenStreetMap: '+err+') – später nochmals'}}

/* Klassen: 0 unbekannt, 1 frei, 2 Wald, 3 Wasser, 4 Siedlung/Industrie, 5 Reben/Obst/Gärten (ungeeignet) */
const CLS=[['unbekannt','#bbb'],['frei','#5cb85c'],['Wald','#2e6b35'],['Wasser','#3a7bd5'],['Siedlung','#a04040'],['Reben/Obst/Gärten','#b08a3c']];
const PRI=[0,1,2,3,4,5],RANK=[0,1,3,5,6,4];/* bei Überlappung gewinnt die höhere Rangzahl */
function classOf(tg){const l=tg.landuse,n=tg.natural;
  if(n==='water'||tg.water||l==='reservoir'||l==='basin'||tg.waterway==='riverbank')return 3;
  if(/^(residential|industrial|commercial|retail|construction|railway|military|cemetery|quarry|landfill|garages)$/.test(l||''))return 4;
  if(l==='forest'||n==='wood'||n==='scrub')return 2;
  if(/^(vineyard|orchard|allotments|plant_nursery)$/.test(l||''))return 5;
  if(/^(farmland|meadow|grass|farmyard|greenfield|village_green|recreation_ground)$/.test(l||'')||/^(grassland|heath)$/.test(n||''))return 1;
  if(/^(wetland|bare_rock|scree|glacier)$/.test(n||''))return 4;
  return -1}
function rings(el){const out=[];if(el.type==='way'&&el.geometry&&el.geometry.length>2)out.push(el.geometry.map(g=>[g.lat,g.lon]));
  if(el.type==='relation'&&el.members)for(const m of el.members)if(m.role!=='inner'&&m.geometry&&m.geometry.length>2)out.push(m.geometry.map(g=>[g.lat,g.lon]));return out}
function pip(R,la,lo){let c=false;for(let i=0,j=R.length-1;i<R.length;j=i++){const a=R[i],b=R[j];if(((a[0]>la)!==(b[0]>la))&&lo<(b[1]-a[1])*(la-a[0])/(b[0]-a[0])+a[1])c=!c}return c}
function segDist(la,lo,a,b){const kx=Math.cos(la*B.R)*111.32,ky=111.32,ax=(a[1]-lo)*kx,ay=(a[0]-la)*ky,bx=(b[1]-lo)*kx,by=(b[0]-la)*ky,dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(ax+t*dx,ay+t*dy)}

function analyse(j,bb,track,end){
  const cs=0.05,la0=bb[0],lo0=bb[1],ky=1/111.32*cs,kx=ky/Math.cos((bb[0]+bb[2])/2*B.R),ny=Math.max(2,Math.ceil((bb[2]-bb[0])/ky)),nx=Math.max(2,Math.ceil((bb[3]-bb[1])/kx));
  const cl=new Int8Array(nx*ny),prot=new Uint8Array(nx*ny),pw=new Uint8Array(nx*ny),rd=new Float32Array(nx*ny).fill(9);
  const polys=[],lines=[],roads=[],protR=[];
  for(const el of j.elements){const tg=el.tags||{};
    if(tg.power==='line'||tg.power==='minor_line'){if(el.geometry)lines.push(el.geometry.map(g=>[g.lat,g.lon]));continue}
    if(tg.highway){if(el.geometry)roads.push({k:tg.highway,p:el.geometry.map(g=>[g.lat,g.lon])});continue}
    if(tg.boundary==='protected_area'||tg.leisure==='nature_reserve'){for(const R of rings(el))protR.push(R);continue}
    const c=classOf(tg);if(c<0)continue;for(const R of rings(el)){let a=90,b=-90,c2=180,d=-180;for(const p of R){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c2=Math.min(c2,p[1]);d=Math.max(d,p[1])}polys.push({c,R,bb:[a,b,c2,d]})}}
  polys.sort((x,y)=>RANK[x.c]-RANK[y.c]);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const la=la0+(y+0.5)*ky,lo=lo0+(x+0.5)*kx,i=y*nx+x;
    for(const P of polys){if(la<P.bb[0]||la>P.bb[1]||lo<P.bb[2]||lo>P.bb[3])continue;if(RANK[P.c]<=RANK[cl[i]])continue;if(pip(P.R,la,lo))cl[i]=P.c}
    for(const R of protR)if(pip(R,la,lo)){prot[i]=1;break}}
  /* Hochspannung: Zellen näher als 150 m; Zufahrt: Abstand zur nächsten Strasse/Feldweg (km) */
  const near=(arr,i,lim)=>{const y=(i/nx)|0,x=i%nx,la=la0+(y+0.5)*ky,lo=lo0+(x+0.5)*kx;let m=9;for(const L of arr)for(let k=1;k<L.length;k++){const d=segDist(la,lo,L[k-1],L[k]);if(d<m){m=d;if(m<lim)return m}}return m};
  const roadPts=roads.map(r=>r.p);
  for(let i=0;i<nx*ny;i++){if(cl[i]!==1)continue;if(lines.length&&near(lines,i,0.15)<0.15)pw[i]=1;rd[i]=near(roadPts,i,0.05)}
  const good=i=>cl[i]===1&&!pw[i]&&!prot[i];
  /* Umkreis 1 km um den Landeort */
  const cnt=[0,0,0,0,0,0];let n1=0,g1=0,p1=0,w1=0;const ey=(end.lat-la0)/ky,ex=(end.lon-lo0)/kx,rr=1/cs;
  for(let y=Math.max(0,Math.floor(ey-rr));y<Math.min(ny,Math.ceil(ey+rr));y++)for(let x=Math.max(0,Math.floor(ex-rr));x<Math.min(nx,Math.ceil(ex+rr));x++){if(Math.hypot(y-ey,x-ex)>rr)continue;const i=y*nx+x;n1++;cnt[cl[i]]++;if(good(i))g1++;if(prot[i])p1++;if(pw[i])w1++}
  const ei=Math.max(0,Math.min(ny-1,Math.floor(ey)))*nx+Math.max(0,Math.min(nx-1,Math.floor(ex)));
  /* Landemöglichkeiten: Abstand jeder freien Zelle zum nächsten Hindernis (Chamfer-Distanz, in Zellen) und Grösse der freien Fläche */
  const D=new Float32Array(nx*ny);for(let i=0;i<nx*ny;i++)D[i]=good(i)?1e6:0;
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=y*nx+x;if(!D[i])continue;if(y)D[i]=Math.min(D[i],D[i-nx]+1);if(x)D[i]=Math.min(D[i],D[i-1]+1);if(y&&x)D[i]=Math.min(D[i],D[i-nx-1]+1.414);if(y&&x<nx-1)D[i]=Math.min(D[i],D[i-nx+1]+1.414)}
  for(let y=ny-1;y>=0;y--)for(let x=nx-1;x>=0;x--){const i=y*nx+x;if(!D[i])continue;if(y<ny-1)D[i]=Math.min(D[i],D[i+nx]+1);if(x<nx-1)D[i]=Math.min(D[i],D[i+1]+1);if(y<ny-1&&x<nx-1)D[i]=Math.min(D[i],D[i+nx+1]+1.414);if(y<ny-1&&x)D[i]=Math.min(D[i],D[i+nx-1]+1.414)}
  /* Grösse der zusammenhängenden freien Fläche je Zelle (ha) */
  const comp=new Int32Array(nx*ny).fill(-1),csz=[];
  for(let i=0;i<nx*ny;i++){if(comp[i]>=0||!good(i))continue;const id=csz.length,q=[i];comp[i]=id;let n=0;while(q.length){const c=q.pop();n++;const y=(c/nx)|0,x=c%nx;for(const[dy,dx]of[[1,0],[-1,0],[0,1],[0,-1]]){const yy=y+dy,xx=x+dx;if(yy<0||xx<0||yy>=ny||xx>=nx)continue;const k=yy*nx+xx;if(comp[k]<0&&good(k)){comp[k]=id;q.push(k)}}}csz.push(n*cs*cs*100)}
  /* entlang der Bahn alle 5 min: nächste Zelle mit mind. 100 m Freiraum rundum (Fläche ab 4 ha) im Umkreis 600 m */
  const fields=[],R0=Math.ceil(0.6/cs),need=0.1/cs;let lastT=-1e18;
  for(const q of track){if(q.t-lastT<5*60000&&q!==track[track.length-1])continue;lastT=q.t;const qy=(q.lat-la0)/ky,qx=(q.lon-lo0)/kx;let bi=-1,bd=1e9;
    for(let y=Math.max(0,Math.floor(qy-R0));y<Math.min(ny,Math.ceil(qy+R0));y++)for(let x=Math.max(0,Math.floor(qx-R0));x<Math.min(nx,Math.ceil(qx+R0));x++){const i=y*nx+x;if(D[i]<need||csz[comp[i]]<4)continue;const d=Math.hypot(y+0.5-qy,x+0.5-qx);if(d<bd){bd=d;bi=i}}
    if(bi<0||bd>R0)continue;const la=la0+(((bi/nx)|0)+0.5)*ky,lo=lo0+((bi%nx)+0.5)*kx;if(fields.some(f=>B.dist(f.lat,f.lon,la,lo)<0.5))continue;
    fields.push({lat:la,lon:lo,ha:csz[comp[bi]],clear:D[bi]*cs*1000,dt:bd*cs,t:q.t,road:rd[bi]})}
  fields.sort((a,b)=>(b.t||0)-(a.t||0));
  const share=n1?g1/n1:0,lv=share>=0.5?0:share>=0.25?1:2;
  return{share,lv,cnt,n1,prot:n1?p1/n1:0,pow:n1?w1/n1:0,endCls:cl[ei],endProt:!!prot[ei],endPow:!!pw[ei],fields:fields.slice(0,6),nPolys:polys.length,nLines:lines.length,nRoads:roads.length}}

/* Bereich: letzte 45 min (Heissluft) bzw. letzte 25 km (Gas) der Bahn, höchstens ~8 × 8 km */
function area(r){const p=r.path,e=p[p.length-1],gas=r.kind==='gas',tr=[];
  for(let k=p.length-1;k>=0;k--){const q=p[k];if(gas?B.dist(q.lat,q.lon,e.lat,e.lon)>25:e.t-q.t>45*60000)break;if(B.dist(q.lat,q.lon,e.lat,e.lon)>8)break;tr.unshift(q)}
  if(tr.length<2)tr.unshift(p[Math.max(0,p.length-2)]);let a=90,b=-90,c=180,d=-180;for(const q of tr){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}
  const m=0.012,mx=0.012/Math.cos(e.lat*B.R);return{bb:[+(a-m).toFixed(4),+(c-mx).toFixed(4),+(b+m).toFixed(4),+(d+mx).toFixed(4)],track:tr,end:e}}
function query(bb){const b=bb.join(',');return'[out:json][timeout:45];('+
  'way["landuse"]('+b+');relation["landuse"]('+b+');way["natural"~"^(wood|water|wetland|scrub|grassland|heath|bare_rock|scree|glacier)$"]('+b+');relation["natural"~"^(wood|water)$"]('+b+');'+
  'way["power"~"^(line|minor_line)$"]('+b+');way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|track|service)$"]('+b+');'+
  'way["boundary"="protected_area"]('+b+');relation["boundary"="protected_area"]('+b+');way["leisure"="nature_reserve"]('+b+');relation["leisure"="nature_reserve"]('+b+');'+
  ');out geom qt;'}
const pct=x=>Math.round(x*100)+' %';
async function render(r,sel){const box=$('#land-'+sel.slice(1));if(!box||!r||!r.path||r.path.length<2)return;
  box.innerHTML='<div class="note">Bewerte den Landeraum (OpenStreetMap) …</div>';
  try{let A=area(r),j=null,X=null,note='';
    /* Ausschnitt um den Landeort: Mitte = Landeort, halbe Kantenlänge km */
    const cut=(km)=>{const e=A.end,dy=km/111.32,dx=dy/Math.cos(e.lat*B.R),bb=[+(e.lat-dy).toFixed(4),+(e.lon-dx).toFixed(4),+(e.lat+dy).toFixed(4),+(e.lon+dx).toFixed(4)],tr=A.track.filter(q=>q.lat>bb[0]&&q.lat<bb[2]&&q.lon>bb[1]&&q.lon<bb[3]);return{bb,track:tr.length>1?tr:[A.end,A.end],end:A.end}};
    /* grosse Abfrage scheitert (Zeitüberschreitung, Überlast) → kleiner Ausschnitt 3 km um den Landeort, damit wenigstens dieser bewertet wird */
    try{j=await getJSON(query(A.bb))}catch(e1){A=cut(3);j=await getJSON(query(A.bb));note='Bewertet ist nur der Umkreis von 3 km um den Landeort (die Abfrage entlang der Bahn kam nicht durch).'}
    X=analyse(j,A.bb,A.track,A.end);
    /* nichts erfasst → einmal mit grösserem Ausschnitt (6 km) nachladen, bevor «keine Daten» gemeldet wird */
    if(!X.nPolys){try{const A2=cut(6),j2=await getJSON(query(A2.bb)),X2=analyse(j2,A2.bb,A2.track,A2.end);if(X2.nPolys){A=A2;X=X2;note='Am Landeort selbst ist in OpenStreetMap wenig erfasst – bewertet ist der Umkreis von 6 km.'}}catch(e2){}}
    r.landQ=X;
    if(!X.nPolys){box.innerHTML='<div class="box l1" style="margin:8px 0"><b>Landeraum:</b> auch im Umkreis von 6 km um den Landeort sind in OpenStreetMap keine Flächen erfasst – selbst prüfen (Karte, Satellitenbild).</div>';return}
    /* Landeort im Meer oder See (keine Landfläche am Punkt): klar sagen statt «unbekannt» */
    const wet=X.endCls!==1&&window.FAR&&window.FAR.isLand&&window.FAR.isLand(A.end.lat,A.end.lon)===false;
    if(wet){box.innerHTML='<div class="box l2" style="margin:8px 0"><b>Landeraum:</b> der geplante Landeort liegt <b>im Wasser oder direkt an der Küste</b> – so nicht landbar. Früher landen oder Höhe/Zeit anpassen.<div class="note">Küstenlinie grob (Natural Earth). Vor Ort beurteilen.</div></div>';return}
    const eT=X.endCls===1&&!X.endProt&&!X.endPow?'freies Feld':X.endPow?'Hochspannungsleitung in der Nähe':X.endProt?'Schutzgebiet':X.endCls===0?'einer Fläche ohne Angabe in OpenStreetMap':CLS[X.endCls][0];
    const mix=[1,2,3,4,5].filter(c=>X.cnt[c]).map(c=>CLS[c][0]+' '+pct(X.cnt[c]/X.n1)).join(', ');
    let h='<div class="box l'+X.lv+'" style="margin:8px 0"><b>Landeraum:</b> geplanter Landeort auf <b>'+esc(eT)+'</b>; im Umkreis 1 km <b>'+pct(X.share)+' gut landbar</b> (frei, ohne Leitung, ausserhalb Schutzgebiet)'+(mix?' – '+esc(mix):'')+
      (X.pow>0?'; Hochspannung im Umkreis':'')+(X.prot>0.05?'; Schutzgebiet '+pct(X.prot):'')+'.';
    if(X.fields.length)h+='<div class="tw" style="margin-top:6px"><table><tr><th>Landefeld</th><th>Fläche / Freiraum</th><th>Bahn vorbei</th><th>Abstand zur Bahn</th><th>Zufahrt</th></tr>'+
      X.fields.map((f,i)=>'<tr><td><a target="_blank" rel="noopener" href="https://www.google.com/maps?q='+f.lat.toFixed(5)+','+f.lon.toFixed(5)+'">Feld '+(i+1)+'</a></td><td>'+Math.round(f.ha)+' ha / '+Math.round(f.clear/10)*10+' m</td><td>'+(f.t?fHM(f.t):'–')+'</td><td>'+Math.round(f.dt*1000)+' m</td><td>'+(f.road<1?'Weg in '+Math.round(f.road*1000/10)*10+' m':'kein Weg in der Nähe')+'</td></tr>').join('')+'</table></div>';
    else h+=' <b>Kein freies Feld ab 4 ha nahe der Bahn gefunden</b> – früher landen oder Höhe/Zeit anpassen.';
    h+='<div class="note">'+(note?esc(note)+' ':'')+'OpenStreetMap, Felder ab 4 ha mit 100 m Freiraum. Vor Ort beurteilen.</div></div>';
    box.innerHTML=h;
    try{const m=({'#w-detail':W.mapW,'#g-detail':W.mapG,'#e-detail2':W.mapE,'#a-detail':W.mapA})[sel];if(m&&m.ov){m.ov.marks=(m.ov.marks||[]).filter(k=>!k.landf).concat(X.fields.map((f,i)=>({lat:f.lat,lon:f.lon,label:'Feld '+(i+1)+' ('+Math.round(f.ha)+' ha)',color:'#2e8b57',landf:1})));m.draw&&m.draw()}}catch(e){}
  }catch(e){box.innerHTML='<div class="note">Landeraum: '+esc(String(e&&e.message||e))+'</div>'}}
window.BWL={render,analyse,area,query,classOf};
})();
