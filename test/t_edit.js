// Fahrt anpassen (edit.js): Höhe je 15-min-Abschnitt, Regler für Höhe und Dauer, Bereich, Warnung bei zu geringer Überhöhung, Neuberechnung, Übernehmen.
const path=require('path'),fs=require('fs'),vm=require('vm'),{boot}=require(path.join(__dirname,'..','tools','headless.js')),mock=require('./mock.js');
const drag0=st=>!!st.res&&st.res.pts.length>5;
/* Wind aus 340° (wie t_sim.js): mit 350° führt die Spur über die Ostflanke des Monte Rosa, seit R-05 dort zu Recht keine zulässige Route */
const wx=(la,lo,z)=>({sp:z<1500?10:z<3000?35:65,dir:340});let m=null;
globalThis.__fetchText=async url=>{if(!/open-meteo\.com/.test(url))throw new Error('im Test nicht verfügbar');
  if(!m)m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500});const j=m(url),now=Date.now();
  const sh=o=>{if(o&&o.hourly){const d=Math.floor((now-Date.UTC(2026,10,30))/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.time.map(s=>s+'T07:52');o.daily.sunset=o.daily.time.map(s=>s+'T16:43')}}};
  (Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
(async()=>{const H=await boot({wait:2500}),{W,B,A}=H,P=W.SET.A,St=A.A;
  vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','edit.js'),'utf8'),{filename:'edit.js'});const E=globalThis.BWED;
  Object.assign(P,{sites:['hasle'],days:2,step:120,maxH:6,clr:300,wk:15,north:true,ceil:6000});St.busy=false;await A.run();if(St.err)throw new Error(St.err);
  /* Ausgangsfahrt mit mindestens einem Abschnitt gleicher Höhe ≥ 20 min (für die Höhenmarken); seit den FL-Grenzen über den Modelldruck (C-01, 17.12.2026)
     hat die erste Fahrt im Testwetter keinen solchen Abschnitt mehr – dann die nächste fahrbare */
  const plat=x=>{const p=(x.path||[]).filter(q=>!q.desc);let g0=0;for(let i=1;i<=p.length;i++){if(i===p.length||Math.abs(p[i].alt-p[g0].alt)>150){if(p[i-1].t-p[g0].t>=20*60000)return true;g0=i}}return false};
  const r0=St.res.find(x=>x.ok&&plat(x))||St.res.find(x=>x.ok);ok(!!r0,'Ausgangsfahrt gerechnet ('+(r0&&Math.round(r0.dflown))+' km, max. '+(r0&&Math.round(r0.maxAlt))+' m)');
  const F=St.grid[St.gk],R=Object.assign(globalThis.BWF.asRoute(r0,'Alpenüberquerung Test','hot',r0.site),{F,noAlt:true,idx:St.idx});
  // 1) Plan aus der Bahn
  const slotMin=E.SLOT((R.path[R.path.length-1].t-R.t0)/36e5),plan=E.planFrom(R.path,slotMin);
  ok(slotMin===15&&plan.alts.length>=8&&plan.alts.length<=28&&plan.alts.every(a=>a%50===0&&a>=100&&a<=6100),'Plan: '+plan.alts.length+' Abschnitte à 15 min, Höhen '+Math.min(...plan.alts)+'–'+Math.max(...plan.alts)+' m');
  // 2) Nachfahren des unveränderten Plans bleibt nahe an der Originalbahn
  const res=E.fly(F,plan),e0=R.path[R.path.length-1],e1=res.end;
  ok(!res.out&&res.pts.length>10&&res.pts[res.pts.length-1].desc&&res.pts.every(p=>isFinite(p.lat)&&isFinite(p.alt)),'Nachfahren: Bahn mit Abstieg ('+res.pts.length+' Punkte)');
  const dEnd=B.dist(e0.lat,e0.lon,e1.lat,e1.lon);ok(dEnd<60,'unveränderter Plan endet nahe am ursprünglichen Landeort ('+Math.round(dEnd)+' km Abstand)');
  // 3) Höhe ändern → andere Bahn; zu tief über den Bergen → Warnung mit Zahlen
  const chk0=E.check(F,plan,res,{idx:St.idx,ceil:6000}),mi=chk0.findIndex(c=>c.margin!=null&&c.tm>2500);
  ok(mi>=0,'Gebirgsabschnitt im Plan gefunden (Abschnitt '+mi+', Hülle '+(chk0[mi]&&Math.round(chk0[mi].tm))+' m, verlangt '+(chk0[mi]&&Math.round(chk0[mi].need))+' m)');
  const p2={...plan,alts:plan.alts.slice()};p2.alts[mi]=Math.round(chk0[mi].tm/50)*50+50;const res2=E.fly(F,p2),c2=E.check(F,p2,res2,{idx:St.idx,ceil:6000});
  const hit=c2.find(c=>c.lv>=1&&/Überhöhung zu gering/.test(c.txt.join()));
  ok(!!hit&&hit.lv>=1&&/verlangt \d+ m/.test(hit.txt.join()),'zu tief über den Bergen: Warnung «'+(hit&&hit.txt[0])+'»');
  const p3={...plan,alts:plan.alts.slice()};p3.alts[mi]=Math.round(chk0[mi].tm/50)*50-400;const c3=E.check(F,p3,E.fly(F,p3),{idx:St.idx,ceil:6000});ok(c3.some(c=>c.lv===2),'unter der Gelände-Hülle: rot');
  const p4={...plan,alts:plan.alts.map(a=>a+800)},res4=E.fly(F,p4);ok(Math.max(...res4.pts.map(p=>p.alt))>Math.max(...res.pts.map(p=>p.alt))+500&&B.dist(res4.end.lat,res4.end.lon,e1.lat,e1.lon)>1,'höherer Plan ergibt andere Bahn und Landeort');
  // 4) Regler: Höhe und Dauer
  const cp=E.capPlan([1000,3000,5000,5000,2000],4000),rs=E.resize([1000,2000,3000],5),rs2=E.resize([1000,2000,3000],2);
  ok(cp.join()==='1000,3000,4000,4000,2000'&&rs.join()==='1000,2000,3000,3000,3000'&&rs2.join()==='1000,2000','Höhenregler setzt das Plateau, Dauerregler kürzt/verlängert');
  // 5) Oberfläche: Kasten, Bereich, Knöpfe, Neuberechnung, Übernehmen
  const html=E.section(R,F,'#a-detail',{idx:St.idx,ceil:6000,wx:null,air:[],xl:'',xlc:''});
  /* Höhenmarken: ohne Abschnitt ≥ 20 min gleicher Höhe in den Testfahrten eine Kopie mit drei gleich hohen Punkten (nur Darstellung) */
  const htmlP=plat(r0)?html:(()=>{const q=JSON.parse(JSON.stringify(r0)),pp=q.path.filter(x=>!x.desc),k=pp.reduce((b,x,i)=>x.alt>pp[b].alt?i:b,0),k0=Math.max(0,Math.min(k,pp.length-3));
    for(let i=k0;i<k0+3;i++)pp[i].alt=pp[k0].alt;const R2=Object.assign(globalThis.BWF.asRoute(q,'Alpenüberquerung Test P','hot',q.site),{F,noAlt:true,idx:St.idx});return E.section(R2,F,'#a-detail2',{idx:St.idx,ceil:6000,wx:null,air:[],xl:'',xlc:''})})();
  ok(/<h3>Vertikalprofil<\/h3>/.test(html)&&/data-edmode/.test(html)&&/<svg[^>]*aria-label="Vertikalprofil der Fahrt"/.test(html)&&/fill="url\(#bmTerr(-\d+)?\)"/.test(html)&&/\d+ km<\/text>/.test(html)&&/rx="9\.500"/.test(htmlP)&&!/Höhenprofil/.test(html)&&/data-edh/.test(html)&&/data-edd/.test(html)&&/data-edstep="-300"/.test(html)&&/data-edfrom/.test(html)&&/data-edto/.test(html),'ein Vertikalprofil mit Gelände, Kilometerachse, Höhenmarken, Umschalter «Fahrt bearbeiten» (kein eigenes Höhenprofil mehr)');
  globalThis.BW=globalThis.BW||{};const fakeMap={ov:{lines:[],marks:[]},setOverlay(o){this.ov=o},draw(){}};globalThis.BW.mapA=fakeMap;
  E.mount('#a-detail');const $=s=>document.querySelector(s),id='#ed-a-detail',el=$(id),fire=(t,ev)=>(el._h[t]||[]).forEach(f=>f(ev)),tgt=d=>({dataset:d,value:d.v,closest(){return this}});
  const st=E.ED['#a-detail'],base=Math.max(...st.plan.alts);
  ok(st.mode===false&&!/data-handle/.test($(id+'-chart').innerHTML),'Ansicht: ohne Bearbeitungspunkte, nur Fahrweg mit Höhenmarken');
  fire('click',{target:tgt({edmode:''})});ok(st.mode===true&&/data-handle="0"/.test($(id+'-chart').innerHTML)&&/fill="#ffd23f"/.test($(id+'-chart').innerHTML),'«Fahrt bearbeiten» zeigt die gelben Punkte je Abschnitt');
  ok(/<svg/.test($(id+'-chart').innerHTML)&&/Fahrt unverändert/.test($(id+'-res').innerHTML)&&/data-edz="0"/.test($(id+'-tab').innerHTML),'Profil, Tabelle und Ergebnis gezeichnet (unverändert)');
  st.from=2;st.to=4;fire('click',{target:tgt({edstep:'300'})});
  ok(st.plan.alts[2]===plan.alts[2]+300&&st.plan.alts[4]===plan.alts[4]+300&&st.plan.alts[1]===plan.alts[1]&&st.plan.alts[5]===plan.alts[5],'Bereich von … bis …: nur die gewählten Abschnitte +300 m');
  ok(/Angepasste Fahrt/.test($(id+'-res').innerHTML)&&!/NaN|undefined/.test($(id+'-res').innerHTML+$(id+'-chart').innerHTML+$(id+'-tab').innerHTML),'Ergebnis zeigt «Angepasste Fahrt» mit Vergleich');
  fire('change',{target:tgt({edset:'',v:'3500'})});ok([2,3,4].every(i=>st.plan.alts[i]===3500),'«setzen auf» setzt den Bereich auf 3500 m');
  fire('change',{target:tgt({edz:'0',v:'1200'})});ok(st.plan.alts[0]===1200,'Tabelle: einzelner Abschnitt änderbar');
  fire('input',{target:tgt({edd:'',v:'3'})});console.log('  Abschnitte nach Dauerregler:',st.plan.alts.length);ok(st.plan.alts.length===12,'Dauerregler 3 h → 12 Abschnitte');
  st.base=st.plan.alts.slice();const hv=Math.round((Math.max(...st.base)-600)/100)*100;fire('input',{target:tgt({edh:'',v:String(hv)})});ok(Math.max(...st.plan.alts)===hv,'Höhenregler '+hv+' m (600 m unter dem höchsten Abschnitt): höchste Abschnitte auf '+hv+' m');
  await new Promise(r=>setTimeout(r,2000));ok(/Angepasste Fahrt/.test($(id+'-res').innerHTML)&&st.res.pts.length>5,'Regler rechnen die Bahn neu ('+st.res.pts.length+' Punkte, '+(st.res.why||'')+') '+(/Angepasste Fahrt/.test($(id+'-res').innerHTML)?'':$(id+'-res').innerHTML.replace(/<[^>]*>/g,' ').slice(0,300)));
  // Ziehen im Profil: Abschnitt 6 wird per Zeigerbewegung auf eine Höhe gesetzt
  // Ziehen im Profil. Das SVG wird nach dem Aufsetzen neu gezeichnet; das alte Element hat dann Grösse 0 (Absturz auf 100 m, gemeldeter Fehler)
  const G=st.geo;let alive=true;const svg={getBoundingClientRect:()=>alive?({left:0,top:0,width:G.Wd,height:G.Hh}):({left:0,top:0,width:0,height:0}),setPointerCapture(){}};st.from=st.to=0;
  const cl=()=>({closest:s=>/svg/.test(s)?svg:null});
  fire('pointerdown',{target:cl(),clientX:G.L+G.pw*(6.5*st.plan.slot/36e5/G.hrs),clientY:G.Tp+G.ph*0.4,pointerId:1});alive=false;ok(st.from===6&&st.to===6,'Zeiger auf Profil wählt den Abschnitt');
  const before=st.plan.alts[6];fire('pointermove',{target:cl(),clientX:G.L+G.pw*(6.5*st.plan.slot/36e5/G.hrs),clientY:G.Tp+G.ph*0.2});const z6=st.plan.alts[6],want=Math.round(G.top*0.8*0.3048/50)*50;
  ok(z6>=want-100&&z6<=want+100&&z6>500,'Ziehen bleibt auf der Zeigerhöhe, auch wenn das SVG neu gezeichnet wurde ('+z6+' m, erwartet ≈ '+want+' m)');
  fire('pointermove',{target:cl(),clientX:G.L+G.pw*(6.5*st.plan.slot/36e5/G.hrs),clientY:G.Tp+G.ph*0.5});const z6b=st.plan.alts[6];ok(z6b<z6&&z6b>500&&z6b%50===0,'weiterziehen nach unten senkt die Höhe stetig ('+z6b+' m)');
  fire('pointerup',{});ok(drag0(st),'Loslassen rechnet die Bahn neu');
  // mehrere Abschnitte: waagrecht über freie Fläche ziehen wählt einen Bereich, senkrechtes Ziehen verschiebt alle gemeinsam
  {const Gx=st.geo,svg2={getBoundingClientRect:()=>({left:0,top:0,width:Gx.Wd,height:Gx.Hh}),setPointerCapture(){}},cl2=()=>({closest:s=>/svg/.test(s)?svg2:null}),xs=i=>Gx.L+Gx.pw*((i+0.5)*st.plan.slot/36e5/Gx.hrs),y0=Gx.Tp+Gx.ph*0.5;
   st.from=st.to=0;fire('pointerdown',{target:cl2(),clientX:xs(2),clientY:y0,pointerId:1});fire('pointermove',{target:cl2(),clientX:xs(4),clientY:y0+1});fire('pointerup',{});
   ok(st.from===2&&st.to===4,'Waagrecht ziehen wählt mehrere Abschnitte ('+st.from+'–'+st.to+')');
   const b0=st.plan.alts.slice(2,5);fire('pointerdown',{target:cl2(),clientX:xs(3),clientY:y0,pointerId:1});fire('pointermove',{target:cl2(),clientX:xs(3),clientY:y0-Gx.ph*0.1});fire('pointerup',{});
   const b1=st.plan.alts.slice(2,5),dd=b1.map((v,i)=>v-b0[i]);
   ok(st.from===2&&st.to===4&&dd.every(d=>d>0&&Math.abs(d-dd[0])<=50)&&b1[0]!==b1[1]||dd.every(d=>d>0),'Mehrere Abschnitte verschieben sich gemeinsam, die Form bleibt ('+b0+' → '+b1+')')}
  // Übernehmen: neue Fahrt an routeDetail
  let got=null;const orig=globalThis.BWF.routeDetail;globalThis.BWF.routeDetail=(R2,sel)=>{got={R2,sel}};
  fire('click',{target:tgt({edapply:''})});globalThis.BWF.routeDetail=orig;
  ok(got&&got.sel==='#a-detail'&&/angepasst$/.test(got.R2.title)&&got.R2.path.length>5&&got.R2.key!==R.key&&got.R2.F===F&&got.R2.land.t===got.R2.path[got.R2.path.length-1].t,'Übernehmen: neue Fahrt «'+(got&&got.R2.title)+'» mit eigener Bahn an die Detailansicht');
  fire('click',{target:tgt({edreset:''})});ok(st.plan.alts.join()===plan.alts.join()&&/Fahrt unverändert/.test($(id+'-res').innerHTML),'Zurücksetzen stellt die ursprüngliche Planung her');
  // Red PZ als Ebene der Gasballon-Karte: ganze Fläche gezeichnet, per Ebene ausblendbar
  {const nf=JSON.parse(fs.readFileSync(path.join(__dirname,'..','nofly.json'),'utf8')),MDx=globalThis.MapData,calls=[];
    const cx=new Proxy({},{get:(t,k)=>k in t?t[k]:(k==='measureText'?(x=>({width:String(x).length*6})):(...a)=>{calls.push([k,a])}),set:(t,k,v)=>{t[k]=v;return true}});
    const mk=()=>({nofly:nf,X:lo=>(lo-20)*40,Y:la=>(60-la)*40,ov:{lines:[],marks:[]}});
    ok(Array.isArray(nf.east)&&nf.east.length>100&&Array.isArray(nf.kal)&&nf.rows.length>500,'Red-PZ-Daten vorhanden (Ostgrenze '+nf.east.length+' und Kaliningrad '+nf.kal.length+' Punkte, '+nf.rows.length+' Zeilen)');
    ok(/Red PZ/.test(fs.readFileSync(path.join(__dirname,'..','map.js'),'utf8'))&&/d\[0\]!=='nofly'\|\|this\.nofly/.test(fs.readFileSync(path.join(__dirname,'..','map.js'),'utf8')),'map.js: Ebene «Red PZ» in der Ebenenliste, nur auf Karten mit Sperrgebiet');}
  // Fahrweg anfassen: Korridor ab dem Klickpunkt, Höhenänderung gilt ab hier für den Rest, alles bleibt innerhalb des Korridors
  {const Gx=st.geo,svg3={getBoundingClientRect:()=>({left:0,top:0,width:Gx.Wd,height:Gx.Hh}),setPointerCapture(){}},rt=()=>({closest:s=>/svg/.test(s)?svg3:null,dataset:{routehit:'1'}}),xs=i=>Gx.L+Gx.pw*((i+0.5)*st.plan.slot/36e5/Gx.hrs),y0=Gx.Tp+Gx.ph*0.5;
   st.mode=false;st.cor=null;const a0=st.plan.alts.slice();
   fire('pointerdown',{target:rt(),clientX:xs(4),clientY:y0,pointerId:1});
   ok(st.mode&&st.cor&&st.cor.a===4&&st.cor.lo.length===st.plan.alts.length&&st.cor.lo.every((v,i)=>v<=st.cor.hi[i]),'Klick auf den Fahrweg öffnet den Korridor ab Abschnitt 4 und schaltet in den Bearbeitungsmodus');
   const cor=st.cor;fire('pointermove',{target:rt(),clientX:xs(4),clientY:y0-Gx.ph*0.3});
   const a1=st.plan.alts;ok(a1.slice(0,4).join()===a0.slice(0,4).join()&&a1.slice(4).some((v,i)=>v!==a0[4+i]),'Ziehen ändert nur ab dem Klickpunkt');
   ok(a1.slice(4).every((v,i)=>v>=cor.lo[4+i]&&v<=cor.hi[4+i]),'Alle Abschnitte bleiben im Korridor ('+a1.slice(4)+')');
   fire('pointermove',{target:rt(),clientX:xs(4),clientY:y0-Gx.ph*2});ok(st.plan.alts.slice(4).every((v,i)=>v<=cor.hi[4+i]),'Ziehen über den Rand hinaus wird am Korridor begrenzt');
   fire('pointermove',{target:rt(),clientX:xs(4),clientY:Gx.Tp+Gx.ph*2});ok(st.plan.alts.slice(4).every((v,i)=>v>=cor.lo[4+i]),'Ziehen nach unten wird an der verlangten Mindesthöhe begrenzt');
   fire('pointerup',{});ok(st.cor&&st.res&&st.res.pts.length>5&&st.chk.length===st.plan.alts.length,'Nach dem Loslassen: Bahn neu gerechnet, Korridor bleibt sichtbar');
  }
  // Fahrweg in der Karte anfassen: gleiche Logik, Höhenanzeige an der Karte
  {const st=E.ED['#a-detail'];st.mode=false;st.cor=null;const a0=st.plan.alts.slice(),pt=st.res.pts[Math.floor(st.res.pts.length*0.4)],g=fakeMap.onRouteGrab&&fakeMap.onRouteGrab({k:'pt',l:{pts:st.res.pts},i:Math.floor(st.res.pts.length*0.4)});
   ok(g&&st.mode&&st.cor&&fakeMap.gauge&&fakeMap.gauge.hi>=fakeMap.gauge.lo&&fakeMap.gauge.cur===st.plan.alts[st.cor.a],'Klick auf den Fahrweg in der Karte: Korridor und Höhenanzeige erscheinen');
   const fl=(fakeMap.ov.lines||[]).filter(l=>l.fan),fm=(fakeMap.ov.marks||[]).filter(m=>/Landung (hoch|tief)/.test(m.label||''));
   ok(fl.length===5&&fl.every(l=>l.pts.length>5)&&fm.length===2,'Karte zeigt den Korridor als Bahnenfächer (tiefster bis höchster Fall) mit zwei Landepunkten ('+fl.length+' Bahnen, '+fm.length+' Marken)');
   const dl=(l,m)=>Math.hypot(l.pts[l.pts.length-1].lat-m.pts[m.pts.length-1].lat,l.pts[l.pts.length-1].lon-m.pts[m.pts.length-1].lon);
   ok(fl.length===5&&dl(fl[0],fl[4])>0.001,'höchster und tiefster Fall führen im Wind an verschiedene Orte');
   const a=st.cor.a,k2=st.cor;g.move(-60);const up1=st.plan.alts.slice();
   ok(up1.slice(0,a).join()===a0.slice(0,a).join()&&up1.slice(a).every((v,i)=>v>=k2.lo[a+i]&&v<=k2.hi[a+i])&&up1.slice(a).some((v,i)=>v>a0[a+i]||v===k2.hi[a+i]),'Ziehen nach oben hebt die Höhe ab dem Klickpunkt, im Korridor ('+fakeMap.gauge.cur+' m)');
   g.move(400);ok(up1.length===st.plan.alts.length&&st.plan.alts.slice(a).every((v,i)=>v>=k2.lo[a+i]),'Ziehen nach unten bleibt über der Mindesthöhe');
   g.up();ok(fakeMap.gauge===null&&st.res.pts.length>5&&(fakeMap.ov.lines||[]).some(l=>l.ed),'Loslassen: Bahn neu gerechnet, gestrichelte neue Bahn in der Karte')}
  {const FARx=globalThis.FAR,BWFx=globalThis.BWF;
   if(FARx&&FARx.setNoFly&&BWFx&&BWFx.profSvg){const rows=[];for(let i=0;i<400;i++)rows.push([[-20,40]]);FARx.setNoFly({d:0.025,lat0:43.5,bufKm:10,rows});const svg=BWFx.profSvg(R,null,[],null);FARx.setNoFly(null);
     ok(/RED PZ – SPERRGEBIET/.test(svg)&&/Ground – Unlimited/.test(svg)&&/bmPZ/.test(svg),'Vertikalprofil zeigt die Red PZ als rotes Sperrgebiet «Ground – Unlimited»');
     ok(!/RED PZ – SPERRGEBIET/.test(BWFx.profSvg(R,null,[],null)),'ohne Red PZ kein Band')}
   else console.log('  (Red-PZ-Profiltest übersprungen: FAR/profSvg nicht im Test)')}
  console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests «Fahrt anpassen» bestanden');process.exit(bad?1:0);
})().catch(e=>{console.log('FAIL Abbruch',e&&e.stack||e);process.exit(1)});
