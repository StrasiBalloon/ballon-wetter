/* Meine Standardfahrt (Region, Ansicht «Standardfahrt»): einrichten, aus nachgerechneten Fahrten lernen (Wunsch David 14.12.2026).
   Einstellungen (im Konto, sync.js): SET.std = die Werte der Rechnung (unverändert genutzt von app.js), SET.stdMode = 'own' | 'learn' | null,
   SET.stdRuns = Kennwerte je nachgerechneter Fahrt (höchstens 20, ohne Spur und ohne Ort: {at, d, lowMin, lowAgl, top, holdMin, climb, sink}),
   SET.stdLearnOff = Lernen aus, SET.stdOffer = Angebot an bestehende Konten gezeigt. Überschrieben wird SET.std NIE still: ab 3 gültigen Fahrten
   ein Vorschlag mit «übernehmen» oder «behalten».
   Schätzregeln (fachliche Annahme, von David zu bestätigen) – siehe estimate(). Läuft in der App (window.BW) und im Profil (localStorage bw2set). */
(function(root){
'use strict';
const T=s=>root.BWT?root.BWT(s):s,U=()=>root.U,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const STD0={lowMin:22,lowAgl:120,top:2750,holdMin:8,climb:4.5,sink:5.5};
const KEYS=['lowMin','lowAgl','top','holdMin','climb','sink'];
/* Felder: [Schlüssel, Name, Frage, Einheitstyp (units.js) oder Text] */
const FLD=[['lowMin','Tief fahren','Wie lange fährst du am Anfang tief?','min'],['lowAgl','Höhe tief','Wie hoch über Grund fährst du dabei?','alt'],
  ['top','Reisehöhe','Auf welche Höhe (über Meer) steigst du dann?','alt'],['holdMin','oben bleiben','Wie lange bleibst du oben?','min'],
  ['climb','Steigen','Wie schnell steigst du typisch?','m/s'],['sink','Sinken','Wie schnell sinkst du typisch?','m/s']];
const MINR=3,MAXR=20;
/* ---------- Speicher ---------- */
function S(){if(root.BW&&root.BW.SET)return root.BW.SET;try{return JSON.parse(localStorage.getItem('bw2set')||'{}')||{}}catch(e){return{}}}
function save(s){if(root.BW&&root.BW.SET&&root.BW.saveSet){root.BW.saveSet();return}try{localStorage.setItem('bw2set',JSON.stringify(s))}catch(e){}}
const std=s=>Object.assign({},STD0,s.std||{});

/* ---------- Schätzung aus einer Spur ----------
   Regeln: 1) Spur 30–120 min, keine Lücke über 120 s, Höhen −100…7000 m, kein Höhensprung über 15 m/s → sonst verworfen (mit Grund).
   2) Höhe über 30 s geglättet (Median); Gelände je Punkt (B.elev), ohne Gelände: tiefster Punkt von Start/Landung.
   3) Start = erster, Landung = letzter Punkt mit mehr als 30 m über Grund. Tiefe Phase = ab Start bis zum Beginn des Steigens, nach dem die Höhe
      erstmals 60 s lang über max(350 m über Grund, Hälfte der Reisehöhe über Grund) liegt; «Höhe tief» = Median über Grund darin.
   4) Reisehöhe = 90-%-Wert der Höhe (über Meer) im Flug; «oben bleiben» = Zeit innerhalb 150 m unter der Reisehöhe.
   5) Steigen/Sinken = Median der 60-s-Vertikalgeschwindigkeiten über +0,5 bzw. unter −0,5 m/s (Ausreisser über 8 m/s verworfen).
   Gerundet: Zeit 1 min, Höhe tief 10 m, Reisehöhe 50 m, Steigen/Sinken 0,1 m/s. */
const med=a=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
const pct=(a,q)=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y);return b[Math.min(b.length-1,Math.max(0,Math.round(q*(b.length-1))))]};
function estimate(pts,ground){const P=(pts||[]).filter(p=>p&&isFinite(p.t)&&isFinite(p.alt)).sort((a,b)=>a.t-b.t);
  if(P.length<20)return{ok:false,why:'zu wenige Punkte'};
  const D=(P[P.length-1].t-P[0].t)/60000;if(D<30||D>120)return{ok:false,why:'Dauer '+Math.round(D)+' min (zählt nur 30–120 min)',dur:D};
  for(let i=1;i<P.length;i++){const dt=(P[i].t-P[i-1].t)/1000;if(dt>120)return{ok:false,why:'Lücke von '+Math.round(dt)+' s in der Spur'};if(dt>0&&Math.abs(P[i].alt-P[i-1].alt)/dt>15)return{ok:false,why:'unplausibler Höhensprung'}}
  if(P.some(p=>p.alt<-100||p.alt>7000))return{ok:false,why:'unplausible Höhe'};
  const H=P.map((p,i)=>{const w=[];for(let k=i;k>=0&&P[i].t-P[k].t<=15000;k--)w.push(P[k].alt);for(let k=i+1;k<P.length&&P[k].t-P[i].t<=15000;k++)w.push(P[k].alt);return med(w)});
  const gf=typeof ground==='function'?ground:null,g0=Math.min(P[0].alt,P[P.length-1].alt),G=P.map(p=>{const e=gf?gf(p.lat,p.lon):null;return e!=null&&isFinite(e)?e:g0});
  const A=H.map((h,i)=>h-G[i]);let i0=A.findIndex(a=>a>30),i1=A.length-1;while(i1>0&&A[i1]<=30)i1--;
  if(i0<0||i1-i0<10)return{ok:false,why:'kein Flug erkennbar'};
  const FH=H.slice(i0,i1+1),top=pct(FH,0.9),topAgl=top-med(G.slice(i0,i1+1)),thr=Math.max(350,topAgl/2);
  let iL=i1;for(let i=i0;i<=i1;i++){if(A[i]>thr){let k=i;while(k<=i1&&A[k]>thr&&P[k].t-P[i].t<60000)k++;if(k>i1||P[k].t-P[i].t>=60000){iL=i;break}}}
  /* Beginn des Steigens: von dort zurück, solange es über 30 s mit mehr als 0,5 m/s steigt */
  for(;;){let k=iL;while(k>i0&&P[iL].t-P[k].t<30000)k--;if(k<=i0||P[iL].t-P[k].t<20000||(H[iL]-H[k])/((P[iL].t-P[k].t)/1000)<=0.5)break;iL=k}
  const lowMin=(P[iL].t-P[i0].t)/60000,lowA=med(A.slice(i0,Math.max(i0+1,iL)));
  let hold=0;for(let i=i0+1;i<=i1;i++)if(H[i]>=top-150)hold+=(P[i].t-P[i-1].t)/60000;
  const vs=[];for(let i=i0,k=i0;i<=i1;i++){while(k<i1&&P[k].t-P[i].t<60000)k++;const dt=(P[k].t-P[i].t)/1000;if(dt>=30)vs.push((H[k]-H[i])/dt)}
  const up=vs.filter(v=>v>0.5&&v<=8),dn=vs.filter(v=>v<-0.5&&v>=-8).map(v=>-v);
  const r=(v,s)=>v==null?null:Math.round(v/s)*s;
  return{ok:true,d:Math.round(D),lowMin:r(lowMin,1),lowAgl:r(lowA,10),top:r(top,50),holdMin:r(hold,1),climb:up.length>=3?+r(med(up),0.1).toFixed(1):null,sink:dn.length>=3?+r(med(dn),0.1).toFixed(1):null}}

/* ---------- Lernen und Vorschlag ---------- */
function learn(tracks,ground){const s=S();if(s.stdLearnOff===true)return{added:0,res:[]};const res=[];let added=0;
  for(const tr of tracks||[]){const e=estimate(tr.pts,ground);res.push(e);if(!e.ok)continue;
    const k={at:Date.now(),d:e.d};for(const x of KEYS)k[x]=e[x];(s.stdRuns=s.stdRuns||[]).push(k);added++}
  if(added){s.stdRuns=s.stdRuns.slice(-MAXR);save(s)}return{added,res}}
const TOL={lowMin:3,lowAgl:30,top:100,holdMin:3,climb:0.5,sink:0.5};
function suggest(){const s=S(),R=(s.stdRuns||[]);if(R.length<MINR)return null;const cur=std(s),out={},diff=[];
  for(const k of KEYS){const v=med(R.map(r=>r[k]).filter(x=>x!=null&&isFinite(x)));if(v==null)continue;const rv=k==='climb'||k==='sink'?+v.toFixed(1):k==='top'?Math.round(v/50)*50:Math.round(v);out[k]=rv;if(Math.abs(rv-cur[k])>=TOL[k])diff.push(k)}
  return diff.length?{n:R.length,v:out,diff}:null}
function fmtV(k,v){const f=FLD.find(x=>x[0]===k),u=f[3];if(v==null)return'–';if(u==='alt')return U()?U().fmt('alt',v):Math.round(v)+' m';if(u==='m/s')return(+v).toFixed(1)+' m/s';return Math.round(v)+' min'}
function suggestHtml(){const g=suggest();if(!g)return'';const cur=std(S());
  return'<div class="box l0 stdsug" data-stdsug="1"><b>'+T('Aus deinen')+' '+g.n+' '+T('Fahrten')+':</b> '+g.diff.map(k=>T(FLD.find(x=>x[0]===k)[1])+' '+fmtV(k,g.v[k])+' '+T('statt')+' '+fmtV(k,cur[k])).join(' · ')+
    '<div class="row" style="margin-top:6px"><button type="button" data-stdtake="1">'+T('übernehmen')+'</button><button type="button" class="sec" data-stdkeep="1">'+T('behalten')+'</button></div></div>'}
function take(){const g=suggest();if(!g)return false;const s=S();s.std=Object.assign({},std(s),s.std||{});for(const k of g.diff)s.std[k]=g.v[k];s.stdKeep=null;save(s);return true}
/* «behalten»: Vorschlag ausblenden, bis eine neue Fahrt dazukommt */
function keep(){const s=S();s.stdKeep=(s.stdRuns||[]).length;save(s)}
const sugOpen=()=>{const s=S();return!!suggest()&&s.stdKeep!==(s.stdRuns||[]).length};

/* ---------- Formular (Einrichtung, Profil) ---------- */
function toU(k,v){const u=FLD.find(x=>x[0]===k)[3];return u==='alt'&&U()?Math.round(U().to('alt',v)):v}
function fromU(k,t){const u=FLD.find(x=>x[0]===k)[3];if(u==='alt'&&U()){const v=U().parse('alt',t);return v==null?null:Math.round(v)}const v=parseFloat(String(t).replace(',','.'));return isFinite(v)?v:null}
const unitTxt=k=>{const u=FLD.find(x=>x[0]===k)[3];return u==='alt'?(U()?U().unit('alt'):'m')+(k==='lowAgl'?' '+T('über Grund'):' '+T('über Meer')):u}
function formHtml(){const s=S(),v=std(s),m=s.stdMode||'';
  let h='<div class="stdway" role="radiogroup"><label><input type="radio" name="stdway" value="own"'+(m==='own'?' checked':'')+'> <b>'+T('Selbst eintragen')+'</b></label>'+
    '<label><input type="radio" name="stdway" value="learn"'+(m==='learn'?' checked':'')+'> <b>'+T('Standardwerte nehmen und aus meinen Fahrten lernen')+'</b><br><small class="note">'+T('Die App schätzt deine Werte aus nachgerechneten Fahrten (30–120 min) und schlägt sie vor – sie überschreibt nie selbst.')+'</small></label></div>'+
    '<div class="stdf"'+(m==='own'?'':' data-dim="1"')+'>'+FLD.map(f=>'<label class="stdq"><span>'+T(f[2])+'</span><span class="stdin"><input type="text" inputmode="decimal" data-stdf="'+f[0]+'" value="'+toU(f[0],v[f[0]])+'"> '+esc(unitTxt(f[0]))+'</span></label>').join('')+'</div>';
  return h}
function saveForm(root0){const s=S(),r=(root0||document).querySelector('input[name=stdway]:checked');let ch=0;if(r){s.stdMode=r.value;ch++}
  if(!r||r.value==='own'){s.std=Object.assign({},std(s),s.std||{});(root0||document).querySelectorAll('[data-stdf]').forEach(i=>{const v=fromU(i.dataset.stdf,i.value);if(v!=null&&v>0&&v!==s.std[i.dataset.stdf]){s.std[i.dataset.stdf]=v;ch++}})}
  if(ch)save(s);return ch}
/* Profil: gelernte Fahrten mit «entfernen», Lernen aus/ein */
function learnedHtml(){const s=S(),R=s.stdRuns||[];
  let h='<h3>'+T('Gelernt aus Nachrechnen')+'</h3><label><input type="checkbox" data-stdlearn="1"'+(s.stdLearnOff===true?'':' checked')+'> '+T('Aus nachgerechneten Fahrten lernen')+'</label>';
  if(!R.length)return h+'<p class="note">'+T('Noch keine Fahrt gelernt. Nachrechnen (Reiter «Nachrechnen», eigene GPX-Spur, 30–120 min) – gespeichert werden nur die Kennwerte, keine Spur und kein Ort.')+'</p>';
  h+='<div class="tw"><table class="stdrt"><tr><th>'+T('Datum')+'</th><th>'+T('Dauer')+'</th>'+FLD.map(f=>'<th>'+esc(T(f[1]))+'</th>').join('')+'<th></th></tr>'+
    R.map((r,i)=>'<tr><td>'+new Date(r.at).toLocaleDateString('de-CH')+'</td><td>'+r.d+' min</td>'+KEYS.map(k=>'<td>'+fmtV(k,r[k])+'</td>').join('')+'<td><button type="button" class="sec" data-stddel="'+i+'">'+T('entfernen')+'</button></td></tr>').join('')+'</table></div>';
  h+=R.length<MINR?'<p class="note">'+T('Vorschlag ab 3 Fahrten')+' ('+R.length+'/3).</p>':(sugOpen()?suggestHtml():'<p class="note">'+T('Deine Standardfahrt passt zu deinen Fahrten.')+'</p>');
  return h}
function del(i){const s=S();if(!s.stdRuns)return;s.stdRuns.splice(i,1);save(s)}
function setLearn(on){const s=S();s.stdLearnOff=on?false:true;save(s)}
/* Klicks (Profil und App) */
if(root.document)document.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;
  const tk=t.closest('[data-stdtake]'),kp=t.closest('[data-stdkeep]'),dl=t.closest('[data-stddel]');
  if(tk){take();refresh();return}if(kp){keep();refresh();return}if(dl){del(+dl.dataset.stddel);refresh();return}});
if(root.document)document.addEventListener('change',e=>{const t=e.target;if(!t)return;if(t.dataset&&t.dataset.stdlearn){setLearn(t.checked);refresh()}
  if(t.name==='stdway'){const f=t.closest('.stdbox,#stdfahrt,body').querySelector('.stdf');if(f){if(t.value==='own')f.removeAttribute('data-dim');else f.setAttribute('data-dim','1')}}});
const HOOK=[];function refresh(){for(const f of HOOK)try{f()}catch(e){}}
root.BWSTD={STD0,FLD,KEYS,estimate,learn,suggest,suggestHtml,sugOpen,take,keep,formHtml,saveForm,learnedHtml,del,setLearn,onChange:f=>HOOK.push(f),refresh,med};
})(typeof window!=='undefined'?window:globalThis);
