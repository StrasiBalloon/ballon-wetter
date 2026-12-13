// Alpenüberquerung: Föhn ist nur noch ein Hinweis (massgebend ist die eingehaltene Überhöhung),
// und geht es mit der eingestellten Maximalhöhe nicht oder nur knapp über die Berge, wird eine Alternative «höher» gezeigt.
const path=require('path'),{boot}=require(path.join(__dirname,'..','tools','headless.js')),mock=require('./mock.js');
const wx=(la,lo,z)=>({sp:z<1500?10:z<3000?35:65,dir:350});
let m=null;
globalThis.__fetchText=async url=>{if(!/open-meteo\.com/.test(url))throw new Error('im Test nicht verfügbar');
  if(!m)m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500});const j=m(url),now=Date.now();
  const sh=o=>{if(o&&o.hourly){const d=Math.floor((now-Date.UTC(2026,10,30))/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.time.map(s=>s+'T07:52');o.daily.sunset=o.daily.time.map(s=>s+'T16:43')}}};
  (Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
(async()=>{const H=await boot({wait:2500}),{W,A}=H,P=W.SET.A,St=A.A,$=s=>document.querySelector(s);
  require('vm').runInThisContext(require('fs').readFileSync(path.join(__dirname,'..','edit.js'),'utf8'),{filename:'edit.js'});
  const go=async()=>{St.busy=false;await A.run();if(St.err)throw new Error(St.err)};
  Object.assign(P,{sites:['hasle'],days:2,step:120,maxH:6,clr:300,wk:15,north:true});
  // 1) Maximalhöhe 5000 m reicht bei 65 km/h Gipfelwind nicht → Alternative mit grösserer Maximalhöhe
  P.ceil=5000;await go();let R=St.res;
  const fa=R.filter(r=>!r.ok&&r.alt);
  ok(R.length>2&&R.every(r=>!r.ok)&&fa.length>0,'max. 5000 m: keine Überquerung ('+R.length+' Starts), '+fa.length+' davon mit Alternative');
  ok(fa.every(r=>r.alt.ceil>5000&&r.alt.ceil<=6500&&r.alt.maxAlt<=r.alt.ceil+1&&r.alt.path.length>5&&r.lv===2&&/Alternative höher: mit max\. \d+ m statt 5000 m ist die Überquerung möglich/.test(r.notes.join(' | '))),'Alternative: '+(fa[0]?fa[0].notes[1]:''));
  const hd=$('#a-head').innerHTML;ok(/Kein Fenster erfüllt alle Bedingungen/.test(hd)&&/data-aceil="\d+"/.test(hd)&&!/NaN|undefined/.test(hd),'Kopf zeigt die Alternative mit Knopf «Mit max. … m neu rechnen»');
  // 2) Knopf übernimmt die Höhe und rechnet neu
  const c2=+/data-aceil="(\d+)"/.exec(hd)[1];St.busy=false;$('#t-alpen')._h.click.forEach(f=>f({target:{dataset:{aceil:String(c2)},closest:()=>null}}));
  for(let i=0;i<600&&(St.busy||!St.res);i++)await new Promise(r=>setTimeout(r,100));R=St.res;
  ok(P.ceil===c2&&R.some(r=>r.ok),'Knopf: Maximalhöhe '+c2+' m übernommen, '+R.filter(r=>r.ok).length+' Starts erreichen die Ebene');
  // 3) Föhn: Hinweis, hebt die Stufe nicht mehr
  const r=R.find(x=>x.ok),t=[],d=[];for(let k=-2;k<60;k++){t.push(r.t0+k*36e5);d.push(9.4)}
  St.foehn=null;A.judge(r);const lv0=r.lv;St.foehn={t,d};A.judge(r);
  ok(r.foehn===9.4&&r.lv===lv0&&r.lv<2&&/starker Südföhn \(Lugano–Zürich \+9\.4 hPa\) – Hinweis: Überhöhung über den Bergen eingehalten/.test(r.notes.join(' | ')),'starker Föhn +9.4 hPa: Stufe bleibt '+lv0+' · '+r.notes.filter(x=>/föhn/i.test(x)).join(''));
  ok(r.path.filter(q=>q.mt).slice(2).every(q=>q.alt>=q.tm+q.rq-1),'Überhöhung auf dem ganzen Bergabschnitt eingehalten (verlangt bis '+Math.round(r.rqMax)+' m)');
  // 4) knapp über die Berge → Hinweis, bei genug Spielraum keiner
  const tg=R.filter(x=>x.ok&&x.tight!=null),fr=R.filter(x=>x.ok&&x.tight==null);
  ok(tg.every(x=>P.ceil-x.needMax<A.TIGHT&&/knapp über die Berge: nötig \d+ m, eingestellt max\. \d+ m/.test(x.notes.join(' | ')))&&fr.every(x=>!x.alt&&!/knapp/.test(x.notes.join())&&P.ceil-x.needMax>=A.TIGHT),'knapp: '+tg.length+' Fahrten mit Hinweis, '+fr.length+' mit genug Spielraum ohne');
  // 5) Maximalhöhe 6200 m (seit R-05 wird auch zwischen den Rechenpunkten geprüft, nötig sind jetzt rund 6070 m statt unter 5900 m): es geht, aber knapp → Hinweis und Alternative im Detail, auf der Karte und im Höhenprofil
  /* Seit dem feinen Alpen-Gelände (dem_alpen, Hülle = echte Gipfelhöhe statt Modellgelände + halbe Spanne) ist die nötige Höhe tiefer; die knappe Maximalhöhe wird darum
     aus der nötigen Höhe der Fahrten selbst bestimmt (100 m darüber, auf 100 m gerundet) statt fest 6200 m – geprüft wird derselbe Ablauf «knapp → Alternative». */
  const C=Math.ceil(Math.max(...R.filter(x=>x.ok&&x.needMax>0).map(x=>x.needMax))/100)*100+100;
  P.ceil=C;await go();R=St.res;const k=R.find(x=>x.ok&&x.tight!=null&&x.alt);
  ok(!!k&&k.tight<A.TIGHT&&k.alt.ceil>C&&k.alt.ceil-k.alt.needMax>P.ceil-k.needMax&&new RegExp('knapp über die Berge: nötig \\d+ m, eingestellt max\\. '+C+' m – Alternative höher: mit max\\. \\d+ m statt '+C+' m mehr Spielraum').test(k.notes.join(' | ')),'knapp bei '+C+' m: '+(k?k.notes.filter(x=>/knapp/.test(x)).join(''):'keine Fahrt'));
  if(k){St.sel=k.i;A.render();const ft=$('#a-foot').innerHTML,ln=W.mapA&&W.mapA.ov?W.mapA.ov.lines.filter(l=>!l.iso):[];
    ok(/id="a-alt"/.test(ft)&&/data-aceil="\d+"/.test(ft)&&!/<h3>Höhenprofil<\/h3>/.test(ft)&&!/NaN|undefined/.test(ft),'Detail: Kasten mit Alternative und Knopf, kein eigenes Höhenprofil mehr');
    {const E=globalThis.BWED;if(E){const R=Object.assign(globalThis.BWF.asRoute(k,'t','hot',k.site),{F:St.grid[St.gk],noAlt:true,idx:St.idx}),h=E.section(R,R.F,'#a-detail',{idx:St.idx,ceil:P.ceil,wx:null,air:[],xl:'',xlc:''});ok(/stroke="#7a3fb5"[^>]*stroke-dasharray="6 5"/.test(h)&&/violett gestrichelt = Alternative mit max\. \d+ m/.test(h),'Vertikalprofil zeigt die Alternative violett gestrichelt')}}
    ok(!W.mapA||(ln.length===2&&ln[0].dash&&/Alternative/.test(ln[0].label)),'Karte: Alternative gestrichelt neben dem Fahrweg')}
  console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests «Alternative höher / Föhn» bestanden');process.exit(bad?1:0);
})().catch(e=>{console.log('FAIL Abbruch',e&&e.stack||e);process.exit(1)});
