/* Balloon Manager – Reiter «Ziel» (Rückwärtsplanung, David 1.1.2027: «wir geben das Ziel an und er sagt mir, wo ich starten muss»).
   Reine Rechnung ohne Seite und ohne Netz – läuft im Browser (window.ZIEL) und in Node (Tests).
   back()  : Rückwärtsbahn auf gleichbleibender Höhe – wo muss der Ballon x Minuten vor der Ankunft sein? (Mittelpunktsverfahren wie B.traj, nur gegen den Wind)
   fly()   : Vorwärtsfahrt vom Startplatz: Steigen, Abschnitte auf Fahrhöhe (mit Höhenwechsel), Sinken bis zum Boden – liefert den Landepunkt
   solve() : bester Plan von einem Startplatz zum Ziel (eine Höhe oder zwei Höhen nacheinander), Landung zur gewünschten Zeit; Mass ist der Abstand Landepunkt–Ziel
   hull()  : Umriss der Startfläche (konvexe Hülle der Rückwärtspunkte)
   wind(lat,lon,z,t) → [u,v] in m/s oder null (ausserhalb des Windfelds); ground(lat,lon) → m ü. M. oder null. Höhen in m ü. M., Zeiten in ms. */
(function(root){
'use strict';
const B=root.B,R=Math.PI/180;
const km=(a,b,c,d)=>B.dist(a,b,c,d);
function back(wind,lat,lon,z,tEnd,durMin,stepMin){const st=stepMin||2,dt=st*60;let la=lat,lo=lon;const p=[{lat:la,lon:lo,min:0,t:tEnd}];
  for(let m=st;m<=durMin+1e-6;m+=st){const t=tEnd-(m-st)*60000,w1=wind(la,lo,z,t);if(!w1){p.cut=true;break}
    const mid=B.advance(la,lo,-w1[0],-w1[1],dt/2),w2=wind(mid[0],mid[1],z,t-dt*500);if(!w2){p.cut=true;break}
    const n=B.advance(la,lo,-w2[0],-w2[1],dt);la=n[0];lo=n[1];p.push({lat:la,lon:lo,min:m,t:tEnd-m*60000})}
  return p}
/* Vorwärtsfahrt. st {lat,lon,elev}; legs [{z,min}] – die Minuten zählen ab dem Abheben (das Steigen auf die erste Höhe ist im ersten Abschnitt enthalten);
   danach sinkt der Ballon bis zum Boden. o: climb, sink (m/s, Vorgabe 2), dt (s, Vorgabe 30), elevEnd (Bodenhöhe, falls das Gelände fehlt).
   Ergebnis: path [{lat,lon,alt,t,g}], land {lat,lon,alt,t}, dur (min), minAgl (kleinster Abstand zum Gelände auf Fahrhöhe), out (Windfeld verlassen), hit (Gelände auf Fahrhöhe). */
function fly(wind,ground,st,t0,legs,o){o=o||{};const dt=o.dt||30,cl=o.climb||2,sk=o.sink||2,fb=o.elevEnd!=null?o.elevEnd:st.elev;
  const gnd=(a,b)=>{const g=ground?ground(a,b):null;return g==null||!isFinite(g)?fb:g},total=legs.reduce((a,l)=>a+l.min*60,0);
  let lat=st.lat,lon=st.lon,alt=st.elev,t=t0,s=0,li=0,lt=0,minAgl=Infinity,hit=false,out=false,land=null;const path=[{lat,lon,alt,t,g:st.elev}];
  for(let k=0;k<2880;k++){const cruise=s<total-1e-6;let tgt=-1e9;
    if(cruise){while(li<legs.length-1&&lt>=legs[li].min*60-1e-6){lt-=legs[li].min*60;li++}tgt=legs[li].z}
    const dz=tgt>alt?Math.min(cl*dt,tgt-alt):-Math.min(sk*dt,alt-tgt),w1=wind(lat,lon,alt,t);if(!w1){out=true;break}
    const mid=B.advance(lat,lon,w1[0],w1[1],dt/2),w2=wind(mid[0],mid[1],alt+dz/2,t+dt*500);if(!w2){out=true;break}
    const n=B.advance(lat,lon,w2[0],w2[1],dt),a1=alt+dz,g=gnd(n[0],n[1]);
    if(!cruise&&a1<=g){/* gelandet: den letzten Schritt anteilig bis zum Boden */
      const f=alt-a1>1e-6?Math.max(0,Math.min(1,(alt-g)/(alt-a1))):1;land={lat:lat+(n[0]-lat)*f,lon:lon+(n[1]-lon)*f,alt:g,t:t+dt*1000*f};path.push({lat:land.lat,lon:land.lon,alt:g,t:land.t,g});break}
    lat=n[0];lon=n[1];alt=a1;t+=dt*1000;s+=dt;if(cruise)lt+=dt;
    /* Abstand zum Gelände: auf Fahrhöhe immer, im Steigen ab der 3. Minute (am Startplatz selbst ist er naturgemäss 0) */
    if(cruise&&(Math.abs(alt-tgt)<1||s>180)){const agl=alt-g;if(agl<minAgl)minAgl=agl;if(agl<(o.minAgl!=null?o.minAgl:30))hit=true}
    path.push({lat,lon,alt,t,g})}
  if(!land&&!out){const e=path[path.length-1];land={lat:e.lat,lon:e.lon,alt:e.alt,t:e.t};out=true}
  return{path,land,dur:land?(land.t-t0)/60000:null,minAgl:isFinite(minAgl)?minAgl:null,out,hit}}
/* Plan ausführen, Startzeit so legen, dass die Landung auf tArr fällt (der Wind ändert sich in wenigen Minuten kaum: einmal schätzen, einmal nachziehen) */
function plan(wind,ground,site,tgt,tArr,legs,o){const D=legs.reduce((a,l)=>a+l.min,0)+Math.max(0,(legs[legs.length-1].z-tgt.elev)/((o&&o.sink)||2))/60;
  let t0=tArr-D*60000,r=fly(wind,ground,site,t0,legs,o);if(!r.land||r.out)return null;
  const sh=tArr-r.land.t;if(Math.abs(sh)>45000){t0+=sh;r=fly(wind,ground,site,t0,legs,o);if(!r.land||r.out)return null}
  r.t0=t0;r.legs=legs;r.miss=km(r.land.lat,r.land.lon,tgt.lat,tgt.lon)*1000;return r}
/* Startpunkt für EINE Höhe: von wo muss ein Ballon abheben, der auf z fährt und nach D Minuten (ganze Fahrt, mit Steigen und Sinken) zur Zeit tArr am Ziel landet?
   Erste Schätzung ist die Rückwärtsbahn auf z; dann wird der Startpunkt um den Landefehler verschoben, bis die Vorwärtsfahrt das Ziel trifft (Steigen und Sinken
   gehen durch andere Windschichten – die reine Rückwärtsbahn liegt deshalb oft einige hundert Meter daneben). Ergebnis wie plan(), dazu site {lat,lon,elev}; null = nicht möglich. */
function seek(wind,ground,tgt,tArr,z,D,o){o=o||{};const cl=o.climb||2,sk=o.sink||2,O=Object.assign({},o,{elevEnd:tgt.elev}),b=back(wind,tgt.lat,tgt.lon,z,tArr,D,2);if(b.cut)return null;
  let lat=b[b.length-1].lat,lon=b[b.length-1].lon,best=null;
  for(let it=0;it<7;it++){const g=ground?ground(lat,lon):null,el=g==null||!isFinite(g)?tgt.elev:g;if(z<el+(o.minUp!=null?o.minUp:100))break;
    const site={lat,lon,elev:el},r=plan(wind,ground,site,tgt,tArr,[{z,min:Math.max((z-el)/cl/60+2,D-Math.max(0,(z-tgt.elev)/sk)/60)}],O);if(!r)break;
    r.site=site;r.z=z;if(!best||r.miss<best.miss)best=r;if(r.miss<(o.tol||40))break;
    lat+=tgt.lat-r.land.lat;lon+=tgt.lon-r.land.lon}
  return best&&best.miss<(o.maxMiss||1500)?best:null}
/* ---- Fahrt in Abschnitten (2.1.2027, David: «gezeigt bekommen, wann man absteigen muss», Zwischenpunkte, Talwind nutzen statt aus grosser Höhe absteigen) ----
   Ein Abschnitt = Fahrhöhe z für min Minuten; der erste enthält das Steigen, nach dem letzten sinkt der Ballon zum Ziel. */
/* Rückwärts von P (Zeit tP) zu einem Zwischenpunkt Wp: auf welcher Höhe führt der Wind von Wp nach P, und wie lange dauert das?
   Je Höhe die Rückwärtsbahn, gewählt wird die, die dem Zwischenpunkt am nächsten kommt (Gelände auf der Strecke zählt nur, wenn es keine freie Höhe gibt). */
function legTo(wind,ground,P,tP,Wp,levels,maxMin){let best=null;const gW=ground?ground(Wp.lat,Wp.lon):null;
  for(const z of levels){if(gW!=null&&isFinite(gW)&&z<gW+50)continue;const b=back(wind,P.lat,P.lon,z,tP,maxMin,1);let bd=Infinity,bi=-1,hit=false;
    for(let i=2;i<b.length;i++){const d=km(b[i].lat,b[i].lon,Wp.lat,Wp.lon);if(d<bd){bd=d;bi=i}}
    if(bi<0)continue;if(ground)for(let i=2;i<=bi;i+=2){const g=ground(b[i].lat,b[i].lon);if(g!=null&&isFinite(g)&&z<g+30){hit=true;break}}
    const c={z,min:b[bi].min,miss:bd*1000,hit,t:b[bi].t,edge:!!b.cut&&bi===b.length-1};
    if(!best||(c.hit!==best.hit?!c.hit:c.miss<best.miss-1))best=c}
  return best}
/* Kette rückwärts über alle Zwischenpunkte (wps in Flugrichtung): liefert die festen Abschnitte ab dem ersten Zwischenpunkt, in Flugrichtung */
function chain(wind,ground,tgt,tArr,wps,levels,maxMin){let P={lat:tgt.lat,lon:tgt.lon},tP=tArr,used=0;const legs=[];
  for(let i=wps.length-1;i>=0;i--){const c=legTo(wind,ground,P,tP,wps[i],levels,Math.max(10,maxMin-used));if(!c)return null;legs.unshift({z:c.z,min:c.min,wp:i,miss:c.miss,hit:c.hit});used+=c.min;P={lat:wps[i].lat,lon:wps[i].lon};tP=c.t}
  return{legs,used,t:tP}}
/* Startpunkt für eine Fahrt in Abschnitten: erste Strecke frei (first {z,min}), danach die festen Abschnitte rest. Wie seek(): Schätzung rückwärts, dann den
   Startpunkt um den Landefehler verschieben, bis die Vorwärtsfahrt das Ziel trifft. */
function seekL(wind,ground,tgt,tArr,first,rest,o){o=o||{};const cl=o.climb||2,O=Object.assign({},o,{elevEnd:tgt.elev}),legs=[first].concat(rest||[]);
  let lat=tgt.lat,lon=tgt.lon,t=tArr;for(let i=legs.length-1;i>=0;i--){const b=back(wind,lat,lon,legs[i].z,t,legs[i].min,2);if(b.cut)return null;const e=b[b.length-1];lat=e.lat;lon=e.lon;t=e.t}
  let best=null;
  for(let it=0;it<7;it++){const g=ground?ground(lat,lon):null,el=g==null||!isFinite(g)?tgt.elev:g;if(first.z<el+(o.minUp!=null?o.minUp:100)||first.min<(first.z-el)/cl/60+2)break;
    const site={lat,lon,elev:el},r=plan(wind,ground,site,tgt,tArr,legs.map(l=>({z:l.z,min:l.min})),O);if(!r)break;
    r.site=site;r.z=first.z;if(!best||r.miss<best.miss)best=r;if(r.miss<(o.tol||40))break;lat+=tgt.lat-r.land.lat;lon+=tgt.lon-r.land.lon}
  return best&&best.miss<(o.maxMiss||1500)?best:null}
/* Eigener Startplatz mit festen Abschnitten danach: erste Höhe und Dauer so, dass die Landung dem Ziel am nächsten kommt */
function solveL(wind,ground,site,tgt,tArr,rest,o){const L=o.levels.filter(z=>z>=site.elev+(o.minUp!=null?o.minUp:100)),sk=o.sink||2,cl=o.climb||2,O=Object.assign({},o,{elevEnd:tgt.elev});if(!L.length)return null;
  const d0=Math.max(15,o.durMin||30),d1=Math.max(d0,o.durMax||90),sumR=rest.reduce((a,l)=>a+l.min,0),zl=rest.length?rest[rest.length-1].z:null;let best=null,n=0;
  for(const z of L)for(let D=d0;D<=d1+1e-6;D+=5){const m1=D-sumR-Math.max(0,((zl==null?z:zl)-tgt.elev)/sk)/60;if(m1<(z-site.elev)/cl/60+2)continue;
    const r=plan(wind,ground,site,tgt,tArr,[{z,min:m1}].concat(rest.map(l=>({z:l.z,min:l.min}))),O);n++;if(r&&(!best||(!!r.hit!==!!best.hit?!r.hit:r.miss<best.miss)))best=r}
  if(!best)return{n,none:true};best.n=n;best.kind=1+rest.length;return best}
/* Was wann zu tun ist: Start, jeder Höhenwechsel (ab = absteigen, auf = steigen), Beginn des Abstiegs zur Landung (ldg), Landung – mit Ort und Abstand zum Ziel.
   «Wann muss ich absteigen?» ist der Eintrag ab bzw. ldg. */
function events(r,tgt){const P=r.path,at=t=>{let b=P[0];for(const p of P)if(Math.abs(p.t-t)<Math.abs(b.t-t))b=p;return b};
  /* vs: Steig- bzw. Sinkrate des Höhenwechsels, der bei t beginnt – aus der gerechneten Bahn gemessen (grösster Schritt des Wechsels), m/s, + steigen, − sinken */
  const vs=(t,up)=>{let b=0;for(let i=1;i<P.length;i++)if(Math.abs(P[i].t-t)<Math.abs(P[b].t-t))b=i;let v=0,idle=0;
    for(let i=Math.max(1,b);i<P.length;i++){const dt=(P[i].t-P[i-1].t)/1000;if(!(dt>0))continue;const q=(P[i].alt-P[i-1].alt)/dt;if(up?q>0.05:q<-0.05){if(Math.abs(q)>Math.abs(v))v=q}else if(v||++idle>4)break}return v};
  const E=[{k:'start',t:r.t0,lat:P[0].lat,lon:P[0].lon,z:r.legs[0].z,vs:vs(r.t0,true)}];let m=0;
  for(let i=0;i<r.legs.length;i++){m+=r.legs[i].min;const t=r.t0+m*60000,p=at(t),nx=r.legs[i+1],k=nx?(nx.z<r.legs[i].z?'ab':'auf'):'ldg';E.push({k,t,lat:p.lat,lon:p.lon,from:r.legs[i].z,z:nx?nx.z:null,km:km(p.lat,p.lon,tgt.lat,tgt.lon),vs:vs(t,k==='auf')})}
  E.push({k:'land',t:r.land.t,lat:r.land.lat,lon:r.land.lon});return E}
/* Führt die Bahn durch Gelände? (David 1.1.2027: «Klar sollte sein, dass es nie durch den Berg gehen kann».) Jeder Bahnpunkt und zwei Zwischenpunkte je Schritt
   werden gegen das Gelände geprüft – auch im Steigen nach dem Start und im Sinken zur Landung. Start- und Landepunkt liegen am Boden; tol (5 m) fängt Rundung dort ab. */
function thru(r,ground,tol){const P=r&&r.path,m=tol!=null?tol:5;if(!P||P.length<2)return false;
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];for(const f of[1/3,2/3,1]){if(f===1&&i===P.length-1)break;
    const g=ground(a.lat+(b.lat-a.lat)*f,a.lon+(b.lon-a.lon)*f);if(g!=null&&isFinite(g)&&a.alt+(b.alt-a.alt)*f<g-m)return true}}return false}
/* kleinster Abstand der Fahrt zu einem Punkt (m) – wie genau ein Zwischenpunkt getroffen wird */
function passDist(r,p){let d=Infinity;for(const q of r.path)d=Math.min(d,km(q.lat,q.lon,p.lat,p.lon));return d*1000}
/* Startpunkt am Berg → nächster Talboden (David 1.1.2027: «Wenn der Startplatz auf einem Berg liegt, das nächste Tal nehmen – gerade in den Bergen
   wichtig, dass man einen Startplatz im Tal hat»). Das Gelände wird im Umkreis (6 km, alle 300 m) abgetastet.
   «Am Berg» ist ein Punkt, wenn das Gelände im Umkreis mindestens 300 m Höhenunterschied hat UND der Punkt am Hang liegt (über 80 m Unterschied zu den
   Nachbarn) oder höher als seine Umgebung in 1.5 km (Kuppe, Rücken, Hochfläche). Ein flacher Punkt, der tiefer liegt als seine Umgebung, ist ein Talboden –
   auch in einem hoch gelegenen Seitental – und bleibt.
   Talboden = flache Stelle (höchstens 60 m Unterschied zu den Nachbarn), tiefer als ihre Umgebung in 1.5 km und mindestens 50 m unter dem Punkt; gewählt wird
   die nächste. Ergebnis {lat,lon,elev,km,drop} oder null (kein Berg, kein Gelände, kein Talboden in Reichweite). */
function valley(ground,lat,lon,o){o=o||{};const R0=o.km||6,st=o.step||0.3,n=Math.round(R0/st),c=Math.cos(lat*R),N=2*n+1,E=new Float32Array(N*N);let mn=Infinity,mx=-Infinity;
  for(let iy=0;iy<N;iy++)for(let ix=0;ix<N;ix++){const dy=(iy-n)*st,dx=(ix-n)*st;let e=NaN;if(dx*dx+dy*dy<=R0*R0+1e-9){const g=ground(lat+dy/111.32,lon+dx/(111.32*c));if(g!=null&&isFinite(g)){e=g;if(g<mn)mn=g;if(g>mx)mx=g}}E[iy*N+ix]=e}
  const g0=E[n*N+n];if(g0!==g0||!(mx-mn>=(o.relief||300)))return null;
  /* Hangmass (Unterschied in der 3×3-Umgebung) und Lage zur Umgebung (Punkt minus Mittel eines Rings in 1.5 km; positiv = höher als die Umgebung) */
  const k=Math.max(2,Math.round(1.5/st)),kd=Math.round(k*0.7071),RING=[[k,0],[-k,0],[0,k],[0,-k],[kd,kd],[kd,-kd],[-kd,kd],[-kd,-kd]];
  const rough=(iy,ix)=>{let lo=Infinity,hi=-Infinity;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const y=iy+a,x=ix+b;if(y<0||x<0||y>=N||x>=N)return NaN;const q=E[y*N+x];if(q!==q)return NaN;if(q<lo)lo=q;if(q>hi)hi=q}return hi-lo};
  const tpi=(iy,ix)=>{let sum=0,m=0;for(const r of RING){const y=iy+r[0],x=ix+r[1];if(y<0||x<0||y>=N||x>=N)continue;const q=E[y*N+x];if(q===q){sum+=q;m++}}return m>=5?E[iy*N+ix]-sum/m:NaN};
  const r0=rough(n,n),t0=tpi(n,n);if(!(r0>(o.steep||80)||t0>(o.top||40)))return null;
  let best=null;
  for(let iy=1;iy<N-1;iy++)for(let ix=1;ix<N-1;ix++){const e=E[iy*N+ix];if(e!==e||e>g0-(o.drop||50))continue;const rr=rough(iy,ix);if(!(rr<=(o.flat||60)))continue;const t=tpi(iy,ix);if(!(t<=-(o.low||30)))continue;
    const dy=(iy-n)*st,dx=(ix-n)*st,d=Math.hypot(dx,dy);if(!best||d<best.km)best={lat:lat+dy/111.32,lon:lon+dx/(111.32*c),elev:e,km:d,drop:g0-e}}
  return best}
/* Bester Plan von einem Startplatz. o: levels [m ü. M., aufsteigend], durMin/durMax (min, ganze Fahrt), climb, sink, elevEnd (= Höhe des Ziels).
   Gesucht wird in zwei Stufen: jede Höhe allein über alle Dauern; dann die besten Höhen paarweise nacheinander (beide Reihenfolgen), Anteil und Dauer verfeinert.
   Ein Plan mit Gelände auf Fahrhöhe (hit) zählt nur, wenn es keinen ohne gibt. */
function solve(wind,ground,site,tgt,tArr,o){const L=o.levels.filter(z=>z>=site.elev+(o.minUp!=null?o.minUp:100)),sk=o.sink||2,cl=o.climb||2,O=Object.assign({},o,{elevEnd:tgt.elev});if(!L.length)return null;
  const d0=Math.max(15,o.durMin||30),d1=Math.max(d0,o.durMax||90),Ds=[];for(let d=d0;d<=d1+1e-6;d+=5)Ds.push(d);if(Ds[Ds.length-1]<d1-1e-6)Ds.push(d1);
  /* Reisezeit aus der ganzen Fahrtdauer: abzüglich Sinken aus der letzten Höhe; mindestens so lang wie das Steigen */
  const cruise=(D,zEnd,zUp)=>Math.max((zUp-site.elev)/cl/60+2,D-Math.max(0,(zEnd-tgt.elev)/sk)/60);
  const better=(a,b)=>!b||(!!a.hit!==!!b.hit?!a.hit:a.miss<b.miss);
  let best=null,n=0;const single=[];
  for(const z of L){let bz=null;for(const D of Ds){const r=plan(wind,ground,site,tgt,tArr,[{z,min:cruise(D,z,z)}],O);n++;if(r&&better(r,bz))bz=r}if(bz){bz.kind=1;single.push(bz);if(better(bz,best))best=bz}}
  if(!best)return{n,none:true};
  const one=best;
  if(best.miss>(o.tol||300)&&L.length>1){
    /* Kandidaten für zwei Höhen: die drei besten Einzelhöhen und ihre Nachbarn */
    const top=single.slice().sort((a,b)=>a.miss-b.miss).slice(0,3).map(r=>r.legs[0].z),S=new Set();for(const z of top){const i=L.indexOf(z);[i-2,i-1,i,i+1,i+2].forEach(j=>{if(j>=0&&j<L.length)S.add(L[j])})}
    const C=[...S].sort((a,b)=>a-b),two=(za,zb,D,f)=>{const c=cruise(D,zb,za),m1=Math.max(3,c*f),m2=Math.max(3,c-m1);n++;return plan(wind,ground,site,tgt,tArr,[{z:za,min:m1},{z:zb,min:m2}],O)};
    let b2=null,par=null;
    for(const za of C)for(const zb of C){if(za===zb)continue;for(const D of Ds.filter((_,i)=>i%2===0||Ds.length<4))for(const f of[0.25,0.5,0.75]){const r=two(za,zb,D,f);if(r&&better(r,b2)){b2=r;par={za,zb,D,f}}}}
    if(b2){/* verfeinern: Anteil und Dauer abwechselnd in kleiner werdenden Schritten */
      let sf=0.125,sd=5;for(let it=0;it<7;it++){let imp=false;
        for(const[df,dd]of[[sf,0],[-sf,0],[0,sd],[0,-sd]]){const f=Math.max(0.08,Math.min(0.92,par.f+df)),D=Math.max(d0,Math.min(d1,par.D+dd));if(f===par.f&&D===par.D)continue;const r=two(par.za,par.zb,D,f);if(r&&better(r,b2)){b2=r;par={za:par.za,zb:par.zb,D,f};imp=true}}
        if(!imp){sf/=2;sd/=2}}
      b2.kind=2;if(better(b2,best)&&b2.miss<best.miss*0.8)best=b2}}
  best.n=n;best.one={z:one.legs[0].z,miss:one.miss,dur:one.dur};return best}
/* konvexe Hülle (Andrew) von Punkten {lat,lon}; gerechnet in km um den Schwerpunkt, zurück als [{lat,lon}] im Umlaufsinn */
function hull(P){if(!P||P.length<3)return(P||[]).slice();const la0=P.reduce((a,p)=>a+p.lat,0)/P.length,c=Math.cos(la0*R),Q=P.map(p=>({x:p.lon*c,y:p.lat,p})).sort((a,b)=>a.x-b.x||a.y-b.y);
  const cr=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x),lo=[],up=[];
  for(const q of Q){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],q)<=0)lo.pop();lo.push(q)}
  for(let i=Q.length-1;i>=0;i--){const q=Q[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],q)<=0)up.pop();up.push(q)}
  lo.pop();up.pop();return lo.concat(up).map(q=>({lat:q.p.lat,lon:q.p.lon}))}
function inHull(H,lat,lon){if(!H||H.length<3)return false;return B.pip(H.map(p=>[p.lon,p.lat]),lat,lon)}
/* Abstand eines Punkts zur Hülle in km (0 = innen): kleinster Abstand zu einer Kante */
function hullDist(H,lat,lon){if(!H||!H.length)return Infinity;if(inHull(H,lat,lon))return 0;const c=Math.cos(lat*R)*111.32;let d=Infinity;
  for(let i=0;i<H.length;i++){const a=H[i],b=H[(i+1)%H.length],ax=(a.lon-lon)*c,ay=(a.lat-lat)*111.32,bx=(b.lon-lon)*c,by=(b.lat-lat)*111.32,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/l)):0,x=ax+dx*t,y=ay+dy*t;d=Math.min(d,Math.hypot(x,y))}
  return d}
/* Fahrhöhen zwischen Boden und Höchsthöhe: unten ab 150 m über dem höheren von Ziel und Startgelände, Schritt so, dass es höchstens nMax Stufen sind */
function levels(elev,zMax,step,nMax){const z0=Math.ceil((elev+150)/step)*step,L=[];let st=step;while((zMax-z0)/st+1>(nMax||14))st+=step;for(let z=z0;z<=zMax+1e-6;z+=st)L.push(z);return L}
const ZIEL={back,fly,plan,seek,seekL,solve,solveL,legTo,chain,events,passDist,thru,valley,hull,inHull,hullDist,levels};
root.ZIEL=ZIEL;if(typeof module!=='undefined'&&module.exports)module.exports=ZIEL;
})(typeof window!=='undefined'?window:globalThis);
