/* Balloon Manager – «Fahrt verfolgen», Erweiterung NUR für den Betreiber. track.js lädt diese Datei erst, nachdem der Server
   das Konto als Betreiber bestätigt hat; für alle anderen wird sie nie geladen, nichts davon steht im DOM.
   Archiv aller beendeten Fahrten: Jahr → Monat → Tag (neueste zuerst, Zähler je Gruppe), Filter Pilot und Ballonart,
   Öffnen im selben Fenster; Löschen fremder Fahrten nur mit Grund (protokolliert). Server: functions/api/track/archive.js */
(function(){
'use strict';
const root=window;
/* Archiv: Tage {JJJJ-MM-TT:n} → Jahre und Monate mit Zählern, neueste zuerst */
function archTree(days){const Y={};for(const d of Object.keys(days||{})){const y=d.slice(0,4),m=d.slice(0,7);Y[y]=Y[y]||{n:0,m:{}};Y[y].n+=days[d];Y[y].m[m]=Y[y].m[m]||{n:0,d:[]};Y[y].m[m].n+=days[d];Y[y].m[m].d.push(d)}
  return Object.keys(Y).sort().reverse().map(y=>({y,n:Y[y].n,m:Object.keys(Y[y].m).sort().reverse().map(m=>({m,n:Y[y].m[m].n,d:Y[y].m[m].d.sort().reverse()}))}))}
root.BWTKA=function(A){
/* Stile des Archivs (nur hier, nicht in track.js) */
if(!document.getElementById('tk-css-adm')){const st=document.createElement('style');st.id='tk-css-adm';st.textContent='.tk-v .tk-arch{border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--card);margin:0 0 16px}.tk-v .tk-arch>h2{display:flex;align-items:center;gap:8px;font-size:16px;margin:0 0 8px}.tk-v .tk-adm{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#fff;background:#003a75;border-radius:6px;padding:2px 7px}.tk-v .tk-af{display:flex;gap:8px;flex-wrap:wrap}.tk-v .tk-af input{flex:1;min-width:140px;padding:9px 11px;border:1px solid var(--line);border-radius:9px;font-size:16px;background:var(--card);color:var(--fg)}.tk-v .tk-af select{padding:8px;border-radius:9px}.tk-v .tk-ay>summary,.tk-v .tk-am>summary{cursor:pointer;font-weight:800;padding:8px 2px;display:flex;gap:8px;align-items:center}.tk-v .tk-ay>summary{font-size:16px;border-bottom:1px solid var(--line)}.tk-v .tk-am{margin-left:6px}.tk-v .tk-am>summary{font-size:14.5px}.tk-v .tk-aday h4{margin:8px 0 4px 6px;font-size:12.5px;color:var(--mut);display:flex;gap:6px;align-items:center}.tk-v .tk-ar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;align-items:center;margin:0 0 4px 6px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;text-decoration:none;color:inherit;font-size:13.5px;font-variant-numeric:tabular-nums}.tk-v .tk-ar:hover{border-color:var(--b1t,var(--b1))}.tk-v .tk-ar b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tk-v .tk-ar span:nth-child(3),.tk-v .tk-ar span:nth-child(4){display:none}.tk-v .tk-afl{font-size:13.5px}';document.head.appendChild(st)}
const {S,api,msg,why,esc,$,clk,ago,nf,p2,dlgClose,loadList}=A,app=A.app;
/* ----- Archiv aller beendeten Fahrten (nur Betreiber): Jahr → Monat → Tag, neueste zuerst, Filter Pilot und Typ ----- */
const AR={days:null,mon:{},open:{},ty:'',pid:null,pname:'',plist:null,busy:false};
const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const aget=async q=>{const r=await fetch('/api/track/archive?'+q,{cache:'no-store'});const j=await r.json().catch(()=>({code:'other'}));if(!r.ok)throw j;return j};
function archShell(){return'<section class="tk-arch"><h2>Archiv aller Fahrten <span class="tk-n" id="tk-an">'+(AR.days?Object.values(AR.days).reduce((a,b)=>a+b,0):'…')+'</span><span class="tk-adm">Admin</span></h2>'+
  '<div class="tk-af"><input type="search" id="tk-aq" placeholder="Pilot filtern …" autocomplete="off" aria-label="Pilot filtern" value="'+esc(AR.pname)+'"><select id="tk-aty" aria-label="Ballonart"><option value="">alle Ballone</option><option value="hot"'+(AR.ty==='hot'?' selected':'')+'>Heissluft</option><option value="gas"'+(AR.ty==='gas'?' selected':'')+'>Gas</option></select></div><div id="tk-ah" class="tk-fh" hidden></div><div id="tk-at"></div></section>'}
const aRow=x=>'<a class="tk-ar" href="#ride='+x.id+'" data-open="'+x.id+'"><b>'+esc(x.p||'–')+'</b><span>'+clk(x.t)+'</span><span>'+(x.ty==='gas'?'Gas':'Heissluft')+'</span><span>'+(x.dur!=null?ago(x.dur):'–')+'</span><span>'+(x.km!=null?nf(x.km,1)+' km':'–')+'</span></a>';
const dayKey=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Zurich'});
function byDay(L){const G={};for(const x of L){const d=x.d||dayKey(x.t);(G[d]||(G[d]=[])).push(x)}
  return Object.keys(G).sort().reverse().map(d=>'<div class="tk-aday"><h4>'+new Date(d+'T12:00:00').toLocaleDateString('de-CH',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'})+' <span class="tk-n">'+G[d].length+'</span></h4>'+G[d].map(aRow).join('')+'</div>').join('')}
async function archDraw(){const el=$('#tk-at');if(!el)return;
  if(AR.pid){if(!AR.plist){el.innerHTML='<p class="note">Lade …</p>';try{AR.plist=await aget('pid='+encodeURIComponent(AR.pid)+(AR.ty?'&ty='+AR.ty:''))}catch(e){el.innerHTML='<p class="note">'+esc(why(e))+'</p>';return}}
    const P=AR.plist;el.innerHTML='<p class="tk-afl">Pilot <b>'+esc(AR.pname)+'</b> · '+P.total+' Fahrten im Fahrtenbuch <button type="button" class="tk-lk" data-aclr="1">Filter aufheben</button></p>'+(P.rides.length?byDay(P.rides):'<p class="note">Keine beendeten Fahrten.</p>')+(P.next!=null?'<button type="button" class="sec tk-more" data-amore="pid">Weitere laden</button>':'');return}
  if(!AR.days){el.innerHTML='<p class="note">Lade …</p>';try{AR.days=(await aget('days=1')).days||{}}catch(e){el.innerHTML='<p class="note">'+esc(why(e))+'</p>';return}const n=$('#tk-an');if(n)n.textContent=Object.values(AR.days).reduce((a,b)=>a+b,0)}
  const T=archTree(AR.days),now=new Date(),cy=String(now.getFullYear()),cm=cy+'-'+p2(now.getMonth()+1);
  if(!T.length){el.innerHTML='<p class="note">Noch keine beendeten Fahrten im Archiv.</p>';return}
  el.innerHTML=T.map((Y,yi)=>{const oy=AR.open[Y.y]!=null?AR.open[Y.y]:Y.y===cy||yi===0;return'<details class="tk-ay" data-ay="'+Y.y+'"'+(oy?' open':'')+'><summary>'+Y.y+' <span class="tk-n">'+Y.n+'</span></summary>'+
    Y.m.map((M,mi)=>{const om=AR.open[M.m]!=null?AR.open[M.m]:M.m===cm||(yi===0&&mi===0);const D=AR.mon[M.m+'|'+AR.ty];
      return'<details class="tk-am" data-am="'+M.m+'"'+(om?' open':'')+'><summary>'+MON[+M.m.slice(5)-1]+' <span class="tk-n">'+M.n+'</span></summary><div class="tk-amc">'+(D?(D.rides.length?byDay(D.rides):'<p class="note">Keine Fahrten mit diesem Filter.</p>')+(D.next!=null?'<button type="button" class="sec tk-more" data-amore="'+M.m+'">Weitere laden</button>':''):'<p class="note">Lade …</p>')+'</div></details>'}).join('')+'</details>'}).join('');
  for(const d of el.querySelectorAll('details.tk-am[open]'))monLoad(d.dataset.am);
  el.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{const k=d.dataset.ay||d.dataset.am;AR.open[k]=d.open;if(d.open&&d.dataset.am)monLoad(d.dataset.am)}))}
async function monLoad(m,more){const k=m+'|'+AR.ty;if(AR.busy||(AR.mon[k]&&!more))return;AR.busy=true;try{const cur=more&&AR.mon[k]?AR.mon[k].next:0,j=await aget('month='+m+'&cursor='+cur+(AR.ty?'&ty='+AR.ty:''));
    AR.mon[k]=more&&AR.mon[k]?{rides:AR.mon[k].rides.concat(j.rides),next:j.next,total:j.total}:j}catch(e){AR.mon[k]={rides:[],next:null,total:0}}AR.busy=false;archDraw()}
let AQT=0;
A.app.addEventListener('input',e=>{if(e.target.id!=='tk-aq')return;clearTimeout(AQT);const q=e.target.value.trim(),h=$('#tk-ah');if(q.length<2){if(h){h.hidden=true;h.innerHTML=''}return}
  AQT=setTimeout(async()=>{try{const j=await aget('q='+encodeURIComponent(q));if(h){h.hidden=false;h.innerHTML=(j.hits||[]).length?j.hits.map(x=>'<button type="button" class="tk-hit" data-apid="'+x.id+'" data-name="'+esc(x.name)+'">'+esc(x.name)+'</button>').join(''):'<span class="note">Kein Pilot gefunden.</span>'}}catch(err){if(h){h.hidden=false;h.innerHTML='<span class="note">'+esc(why(err))+'</span>'}}},300)});
A.app.addEventListener('change',e=>{if(e.target.id!=='tk-aty')return;AR.ty=e.target.value;AR.plist=null;archDraw()});
A.app.addEventListener('click',async e=>{const t=e.target.closest&&e.target.closest('[data-apid],[data-aclr],[data-amore]');if(!t)return;
  if(t.dataset.apid){AR.pid=t.dataset.apid;AR.pname=t.dataset.name;AR.plist=null;const h=$('#tk-ah');if(h){h.hidden=true;h.innerHTML=''}archDraw();return}
  if(t.dataset.aclr){AR.pid=null;AR.pname='';AR.plist=null;const q=$('#tk-aq');if(q)q.value='';archDraw();return}
  if(t.dataset.amore==='pid'){try{const j=await aget('pid='+encodeURIComponent(AR.pid)+'&cursor='+AR.plist.next+(AR.ty?'&ty='+AR.ty:''));AR.plist={rides:AR.plist.rides.concat(j.rides),next:j.next,total:j.total}}catch(err){}archDraw();return}
  monLoad(t.dataset.amore,true)});

S.ext={list(){const el=$('#tk-x1');if(!el)return;el.innerHTML=archShell();archDraw()},
  bar(r){return'<div class="tk-own"><details class="tk-adv"><summary>Betreiber</summary><p class="note">Ansehen und exportieren. Löschen nur, wenn nötig (Datenschutz) – mit Grund, wird protokolliert.</p><div class="tk-ob"><button type="button" class="sec" data-adel="1">Fahrt löschen …</button></div></details></div>'}};
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-adel]');if(!b||!S.ride)return;const r=S.ride;
  const w=prompt('Fremde Fahrt endgültig löschen – Grund (wird protokolliert):','');if(!w||w.trim().length<3)return;
  try{const j=await api('/api/track',{action:'del',id:r.id,why:w.trim()});if(!j.ok)return msg(why(j));dlgClose();AR.days=null;AR.mon={};loadList()}catch(_){}});
S.ext.list();if(S.ride&&$('#tk-live'))try{A.drawRide&&A.drawRide()}catch(e){}
};
root.BWTKA.archTree=archTree;
})();
