/* Balloon Manager – gespeicherte Fahrten: Fahrt speichern und überwachen lassen, Nachrechnungen automatisch auf dem Server ablegen,
   Strasi-Lernmodell (Windkorrektur aus allen nachgerechneten Fahrten) laden und in jede Rechnung einbeziehen.
   Läuft nur mit eigener Anmeldung (BWK.me()). */
(function(){
'use strict';
if(typeof fetch!=='function'||typeof document==='undefined'||location.protocol==='file:')return;
const $=s=>document.querySelector(s),W=window.BW,B=window.B,me=()=>window.BWK&&window.BWK.me&&window.BWK.me();
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json()};
const sumOf=r=>({ok:!!r.ok,lv:r.lv==null?(r.ok?0:2):r.lv,end:r.end?{lat:+r.end.lat.toFixed(4),lon:+r.end.lon.toFixed(4)}:null,dist:Math.round(r.dflown||r.dist||0),dur:Math.round((r.dur||0)/60000),maxAlt:Math.round(r.maxAlt||0),warns:(r.warns||[]).slice(0,12).map(x=>String(x).slice(0,160))});
/* Arten beobachteter Fahrten: Alpenüberquerung und Weitfahrt (ab Hasle oder eigenem Startplatz) */
const KIND={alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight'},SELK={'#a-detail':'alpen','#w-detail':'weit','#e-detail2':'eco'},SKEYS=['A','far','eco','th','hot','std','cloud','lift'];
function pick(kind){if(kind==='eco'){const st=window.BWE&&window.BWE.ST;return st&&st.res&&st.sel!=null?st.res.find(x=>x.i===st.sel):null}if(kind==='weit'){const st=window.BWF&&window.BWF.weitSt&&window.BWF.weitSt();return st&&st.res&&st.sel!=null?st.res[st.sel]:null}const A=window.BWA&&window.BWA.A;return A&&A.res?A.res.find(x=>x.i===A.sel):null}
async function save(sel){const msg=$('#crew-'+sel.slice(1)),say=t=>{if(msg)msg.textContent=t};
  try{if(!me())return say('Bitte zuerst anmelden.');const kind=SELK[sel]||'',r=kind?pick(kind):null;if(!r||!r.ok||!r.path||!r.site)return say('Keine Fahrt gewählt.');
    const S=W.SET,e=r.path[r.path.length-1],d=window.BWF.DETget(sel)||{},set={};SKEYS.forEach(k=>{if((k==='far'&&kind!=='weit')||(k==='eco'&&kind!=='eco'))return;set[k]=S[k]||null});
    const trip={kind,title:(kind==='alpen'&&d.title)||(KIND[kind]+' ab '+r.site.n),t0:r.t0,t1:(r.end&&r.end.t)||e.t,site:{id:r.site.id,n:r.site.n,lat:r.site.lat,lon:r.site.lon,elev0:r.site.elev0},
      set:JSON.parse(JSON.stringify(set)),sum:sumOf(r),path:window.BWP.enc(r)};
    say('Speichere …');const j=await post('/api/trips',{action:'save',watch:true,trip});
    if(!j.ok)return say(j.reason||'Speichern nicht möglich');
    if(msg)msg.innerHTML='Die Fahrt wird beobachtet: Sie wird alle 12 Stunden neu gerechnet; bei einer wesentlichen Änderung bekommst du eine E-Mail. <a href="fahrten.html">Meine Fahrten</a>'}
  catch(e){say('Server nicht erreichbar')}}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-tripsave]');if(b){save(b.dataset.tripsave)}});

/* Nachrechnung eigener Spuren automatisch ablegen (nur Vergleichswerte je Abschnitt, nicht die Spur) */
async function nachSave(R,model){try{if(!me()||!me().feat||!R||!R.out||!R.out.length)return null;
    const j=await post('/api/nach',{name:R.set&&R.set.name,model,gas:!!R.gas,tot:R.tot,bands:R.bands,tracks:R.out.map(o=>({id:o.tr.id,t0:o.tr.t0,t1:o.tr.t1,dist:o.tr.dist,seg:o.seg.map(x=>[x.z,x.t,x.as,x.ms,x.ah,x.mh])}))});
    const el=$('#nach-saved');if(el)el.textContent=j.ok?'Auf dem Server gespeichert'+(j.mail?' – das Ergebnis ist per E-Mail unterwegs':'')+'. Es fliesst beim nächsten wöchentlichen Lauf in das Strasi-Modell ein.':(j.reason||'');return j}catch(e){return null}}

/* Strasi-Lernmodell: gilt für alle Rechnungen, solange keine eigene Korrektur aus dem Reiter «Nachrechnen» aktiv ist */
const L={learn:null,on:false};
function apply(){const x=L.learn,S=W&&W.SET;if(!x||!B||!B.CORR||!S)return;const own=S.corr&&S.corr.on;L.on=false;
  if(!own&&S.learnOff!==true&&x.use&&isFinite(x.kEff)&&isFinite(x.ddEff)){B.CORR.k=x.kEff;B.CORR.dd=x.ddEff;B.CORR.on=true;L.on=true}
  const el=$('#learn-note');if(el){el.hidden=false;const pc=Math.round((x.kEff-1)*100);
    el.innerHTML='Strasi-Lernmodell: '+(x.flights||0)+' nachgerechnete Fahrten, '+(x.n||0)+' Abschnitte'+(x.use?' · Windkorrektur '+(pc>=0?'+':'')+pc+' %, '+(x.ddEff>=0?'+':'')+(+x.ddEff).toFixed(1)+'°'+(L.on?' (aktiv in allen Rechnungen)':own?' (nicht aktiv: eigene Korrektur aus «Nachrechnen» gilt)':' (ausgeschaltet)'):' · noch zu wenig Daten für eine Korrektur')+
      ' <button type="button" class="lnk" data-learntgl="1">'+(S.learnOff===true?'einschalten':'ausschalten')+'</button>'}}
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('[data-learntgl]')){const S=W.SET;S.learnOff=S.learnOff===true?false:true;if(S.learnOff&&L.on){B.CORR.on=false;B.CORR.k=1;B.CORR.dd=0}W.saveSet();apply()}});
function load(n){if(!me()){if((n||0)<8)setTimeout(()=>load((n||0)+1),2500);return}if(!me().feat)return;fetch('/api/learn',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(j&&j.learn){L.learn=j.learn;apply()}}).catch(()=>{})}
setTimeout(()=>load(0),2500);

/* ---------- Beobachtete Fahrt ansehen, neu rechnen, vergleichen (#trip=<id>) ----------
   Karte: alle Fassungen der Fahrt – die neuste kräftig, ältere blasser. Tabelle: gespeicherte Fassung gegen die neuste, je Wert eine Ampel
   (grün = gleich geblieben oder besser, gelb = spürbar anders, rot = deutlich schlechter/anders) und eine Gesamtbewertung. */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LC=['#18864b','#e0a800','#cf2e22'],dot=l=>'<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:'+LC[l]+';margin-right:6px;vertical-align:-1px"></span>';
const good=s=>!!(s&&s.ok&&s.lv<2),lvOf=s=>!s||!s.ok?2:Math.min(2,s.lv||0),word=s=>lvOf(s)===2?'nicht fahrbar':lvOf(s)===1?'fahrbar mit Vorbehalt':'fahrbar';
const hm=m=>Math.floor(m/60)+':'+String(Math.round(m%60)).padStart(2,'0')+' h',fDT=t=>new Date(t).toLocaleString('de-CH',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const AIR=/Luftraum|CTR|TMA|CTA|Sperr|Gefahren|\bLS-?[RDP]|\bLI-?[RDP]|Zone/i;
/* Vergleich zweier Fassungen → Zeilen {n, a, b, d, l} und Gesamt-Ampel */
function compare(a,b){const rows=[],la=lvOf(a),lb=lvOf(b),pct=(x,y)=>x?Math.round((y-x)/x*100):0,sg=v=>(v>0?'+':'')+v;
  rows.push({n:'Bewertung',a:word(a),b:word(b),d:lb>la?'verschlechtert':lb<la?'verbessert':'gleich',l:lb>la?2:0});
  if(good(a)&&good(b)){let p=pct(a.dist,b.dist);rows.push({n:'Strecke',a:a.dist+' km',b:b.dist+' km',d:sg(p)+' %',l:Math.abs(p)>25?2:Math.abs(p)>10?1:0});
    p=pct(a.dur,b.dur);rows.push({n:'Fahrzeit',a:hm(a.dur),b:hm(b.dur),d:sg(p)+' %',l:Math.abs(p)>25?2:Math.abs(p)>10?1:0});
    const dz=b.maxAlt-a.maxAlt;rows.push({n:'Grösste Höhe',a:a.maxAlt+' m',b:b.maxAlt+' m',d:sg(dz)+' m',l:Math.abs(dz)>1000?2:Math.abs(dz)>400?1:0});
    if(a.end&&b.end){const d=Math.round(B.dist(a.end.lat,a.end.lon,b.end.lat,b.end.lon));rows.push({n:'Landeort',a:a.end.lat.toFixed(2)+'°N '+a.end.lon.toFixed(2)+'°E',b:b.end.lat.toFixed(2)+'°N '+b.end.lon.toFixed(2)+'°E',d:d+' km verschoben',l:d>30?2:d>10?1:0})}}
  const wa=(a&&a.warns)||[],wb=(b&&b.warns)||[],nw=wb.filter(x=>!wa.includes(x)),gone=wa.filter(x=>!wb.includes(x));
  rows.push({n:'Warnungen',a:String(wa.length),b:String(wb.length),d:(nw.length?nw.length+' neu':'')+(nw.length&&gone.length?', ':'')+(gone.length?gone.length+' weggefallen':'')||'gleich',l:nw.some(x=>AIR.test(x))?2:nw.length?1:0,more:nw});
  const ch=Math.max(...rows.map(r=>r.l));return{rows,ch,all:Math.max(lb,ch),lb}}
const TV={t:null,busy:false,msg:''};
function tvDraw(){const t=TV.t,ov=$('#tripview');if(!t||!ov)return;const vs=(t.vers&&t.vers.length?t.vers:[{at:t.created,sum:t.sum,path:t.path,by:'save'}]),v0=vs[0],v1=vs[vs.length-1],C=compare(v0.sum,v1.sum),one=vs.length<2;
  const past=t.t0<Date.now(),who=b=>b==='auto'?'automatisch':b==='user'?'von dir':'gespeichert';
  ov.innerHTML='<div class="card"><div class="row" style="margin-bottom:8px"><a class="btnlink" href="fahrten.html">← Meine Fahrten</a><button id="tv-close">zur App</button></div><h2>'+esc(t.title)+'</h2><div class="note">Start '+fDT(t.t0)+' ab '+esc(t.site.n)+' · gespeichert '+fDT(t.created)+(t.last?' · zuletzt neu gerechnet '+fDT(t.last):'')+'</div>'+
    '<div class="row" style="margin:10px 0"><button class="pri" id="tv-run"'+(TV.busy||past?' disabled':'')+'>Jetzt mit dem neusten Wetter neu rechnen</button><span class="note" id="tv-msg">'+esc(TV.msg||(past?'Die Startzeit ist vorbei – neu rechnen ist nicht mehr möglich.':''))+'</span></div>'+
    '<div class="box l'+C.all+'" style="margin:8px 0">'+dot(C.all)+'<b>Gesamtbewertung: '+(one?word(v1.sum):C.all===2?(good(v1.sum)?'fahrbar, aber deutlich verändert – Plan neu prüfen':'nicht fahrbar'):C.all===1?(C.ch===1?'fahrbar, spürbar verändert':'fahrbar mit Vorbehalt'):'fahrbar, Plan stabil')+'</b>'+
      (one?'<div class="note">Noch keine Neuberechnung. Nach dem ersten Lauf steht hier der Vergleich mit der gespeicherten Fassung.</div>':'<div class="note">Neuster Stand ('+fDT(v1.at)+', '+who(v1.by)+') gegenüber der gespeicherten Fassung ('+fDT(v0.at)+').</div>')+'</div>'+
    '<div id="trip-map" style="height:60vh"></div><div class="note">Kräftig blau = neuste Fassung · blasser = ältere Fassungen (je älter, desto blasser) · fehlt eine Linie, war die Fahrt in dieser Fassung nicht fahrbar.</div>'+
    (one?'':'<h3>Vergleich</h3><div class="tw"><table><tr><th></th><th>Gespeichert</th><th>Neu</th><th>Änderung</th></tr>'+C.rows.map(r=>'<tr><td>'+dot(r.l)+'<b>'+r.n+'</b></td><td>'+esc(r.a)+'</td><td>'+esc(r.b)+'</td><td>'+esc(r.d)+'</td></tr>').join('')+'</table></div>'+
      (C.rows[C.rows.length-1].more.length?'<div class="note">Neue Warnungen: '+C.rows[C.rows.length-1].more.map(esc).join(' · ')+'</div>':'')+
      '<div class="note">Ampel je Zeile: grün = gleich oder nur wenig anders (bis 10 %, Landeort bis 10 km, Höhe bis 400 m) · gelb = spürbar anders · rot = stark anders (über 25 %, Landeort über 30 km, Höhe über 1000 m), schlechtere Bewertung oder neue Luftraumwarnung.</div>')+
    '<h3>Alle Fassungen</h3><div class="tw"><table><tr><th>Gerechnet</th><th></th><th>Bewertung</th><th>Strecke</th><th>Fahrzeit</th><th>Grösste Höhe</th><th>Landeort</th></tr>'+vs.slice().reverse().map(v=>{const s=v.sum||{};return'<tr><td>'+fDT(v.at)+'</td><td>'+who(v.by)+'</td><td>'+dot(lvOf(s))+word(s)+'</td><td>'+(good(s)?s.dist+' km':'–')+'</td><td>'+(good(s)?hm(s.dur):'–')+'</td><td>'+(good(s)?s.maxAlt+' m':'–')+'</td><td>'+(good(s)&&s.end?s.end.lat.toFixed(2)+'°N '+s.end.lon.toFixed(2)+'°E':'–')+'</td></tr>'}).join('')+'</table></div>'+
    '<div class="note">Planungshilfe aus der Wetterprognose – die Entscheidung über die Fahrt liegt beim Piloten.</div></div>';
  $('#tv-close').onclick=()=>{ov.remove();history.replaceState(null,'',location.pathname)};$('#tv-run').onclick=tvRun;
  setTimeout(()=>{try{const lines=[],all=[];const PAL=['#c9dcea','#a9cbe3','#86b8dc','#5fa3d4','#3a92cf'];
      vs.forEach((v,i)=>{let p=null;try{p=v.path?window.BWP.dec(v.path):null}catch(e){}if(!p||p.length<2)return;const last=i===vs.length-1;all.push(...p);
        lines.push({pts:p,color:last?'#008bd2':PAL[Math.max(0,PAL.length-(vs.length-1-i))]||PAL[0],width:last?3.8:1.8,label:last?'Neu '+fDT(v.at):(i===0?'Gespeichert':'')})});
      if(!all.length)return;const pn=lines[lines.length-1].pts,p0=lines[0].pts,e1=pn[pn.length-1],e0=p0[p0.length-1],marks=[{lat:pn[0].lat,lon:pn[0].lon,label:'Start',color:'#18864b'},{lat:e1.lat,lon:e1.lon,label:'Landung neu',color:'#c0392b',kind:'land'}];
      if(lines.length>1)marks.push({lat:e0.lat,lon:e0.lon,label:'Landung gespeichert',color:'#8fa3b5',kind:'land'});
      const M=new window.VMap($('#trip-map'),{eu:true});M.setOverlay({lines,marks},window.boundsOf(all,0.3,0.2),'trip')}catch(err){}},300)}
async function tvRun(){const t=TV.t;if(!t||TV.busy)return;const A=window.BWA,S=W.SET,P=S.A,zd=x=>new Date(x).toLocaleDateString('sv',{timeZone:'Europe/Zurich'}),d=Math.round((Date.parse(zd(t.t0))-Date.parse(zd(Date.now())))/864e5);
  if(d<0||t.t0<Date.now()){TV.msg='Die Startzeit ist vorbei.';return tvDraw()}if(d>7){TV.msg='Der Start liegt noch ausserhalb der Prognose (über 7 Tage) – später nochmals.';return tvDraw()}
  /* mit den Einstellungen der gespeicherten Fahrt rechnen – deine aktuellen Einstellungen danach unverändert zurücklegen */
  const keep={};SKEYS.forEach(k=>{keep[k]=S[k]===undefined?undefined:JSON.stringify(S[k])});
  const inPlace=(k,v)=>{if(S[k]&&typeof S[k]==='object'&&v&&typeof v==='object'){for(const q of Object.keys(S[k]))delete S[k][q];Object.assign(S[k],v)}else S[k]=v};
  TV.busy=true;TV.msg='Lade neustes Wetter und rechne neu … das dauert bis zu einer Minute.';tvDraw();let err='';
  try{const ts=t.set||{},day={when:'day',dayOff:d,days:d+1};let res,step;
    ['th','hot','std','cloud','lift'].forEach(k=>{if(ts[k])S[k]=JSON.parse(JSON.stringify(ts[k]))});
    if(t.kind==='weit'){const F=S.far;if(ts.A&&ts.A.cat!=null)S.A.cat=ts.A.cat;Object.assign(F,JSON.parse(JSON.stringify(ts.far||{})),day,{mode:'weit'});
      if(t.site.id==='cust')F.cust={n:t.site.n,lat:t.site.lat,lon:t.site.lon};else delete F.cust;
      const st=window.BWF.weitSt();st.busy=false;await window.BWF.runWeit();if(st.err)throw new Error(st.err);res=st.res||[];step=(+F.step||60)*60000}
    else if(t.kind==='eco'){const E=S.eco,st=window.BWE.ST;Object.assign(E,JSON.parse(JSON.stringify(ts.eco||{})),day,{mode:'days',lat:t.site.lat,lon:t.site.lon,name:t.site.n});
      st.busy=false;await window.BWE.run();if(st.err)throw new Error(st.err);res=st.res||[];step=(+E.step||60)*60000}
    else{Object.assign(P,JSON.parse(JSON.stringify(ts.A||{})),day,{sites:[t.site.id]});if(t.site.id==='cust')P.cust={n:t.site.n,lat:t.site.lat,lon:t.site.lon};
      A.A.busy=false;await A.run();if(A.A.err)throw new Error(A.A.err);res=(A.A.res||[]).filter(x=>x.site&&x.site.id===t.site.id);step=(+P.step||60)*60000}
    const r=res.filter(x=>Math.abs(x.t0-t.t0)<=step/2).sort((x,y)=>Math.abs(x.t0-t.t0)-Math.abs(y.t0-t.t0))[0];
    const sum=r?sumOf(r):{ok:false,lv:2,end:null,dist:0,dur:0,maxAlt:0,warns:['zu dieser Startzeit ist kein Start mehr möglich']},path=r&&r.ok&&r.path&&r.path.length>1?window.BWP.enc(r):'';
    if(r&&!r.ok&&r.why)sum.warns=[String(r.why).slice(0,160)];
    const j=await post('/api/trips',{action:'update',id:t.id,sum,path,t1:path?r.path[r.path.length-1].t:null});if(!j.ok)throw new Error(j.reason||'Speichern nicht möglich');TV.t=j.trip;TV.msg='Neu gerechnet '+fDT(Date.now())+'.'}
  catch(e){err=W.errText?W.errText(e):String(e&&e.message||e)}
  finally{SKEYS.forEach(k=>{if(keep[k]===undefined)delete S[k];else inPlace(k,JSON.parse(keep[k]))});try{W.saveSet()}catch(e){}TV.busy=false;if(err)TV.msg='Neu rechnen nicht möglich: '+err;tvDraw()}}
async function tripView(n){const m=/#trip=([a-f0-9]+)/.exec(location.hash);if(!m)return;if(!me()){if((n||0)<10)setTimeout(()=>tripView((n||0)+1),700);return}
  try{const j=await(await fetch('/api/trips',{cache:'no-store'})).json(),t=(j.trips||[]).find(x=>x.id===m[1]);let ov=$('#tripview');if(!ov){ov=document.createElement('div');ov.id='tripview';ov.style.cssText='position:fixed;inset:0;z-index:9000;overflow:auto;background:var(--bg,#f2f6fa);padding:10px';document.body.appendChild(ov)}
    if(!t){ov.innerHTML='<div class="card"><h2>Fahrt nicht gefunden</h2><p class="note">Sie wurde gelöscht oder ist abgelaufen.</p><a class="btnlink" href="fahrten.html">← Meine Fahrten</a></div>';return}
    TV.t=t;TV.msg='';tvDraw();
    /* neuer Wetterlauf seit der letzten Fassung (älter als 3 Stunden): beim Öffnen von selbst neu rechnen und neu bewerten */
    {const vs=t.vers||[],at=Math.max(t.last||0,vs.length?vs[vs.length-1].at:t.created||0);TV.auto=TV.auto||{};
      if(!TV.auto[t.id]&&KIND[t.kind]&&t.t0>Date.now()&&Date.now()-at>3*36e5&&window.BWA){TV.auto[t.id]=1;setTimeout(tvRun,400)}}}catch(e){}}
setTimeout(()=>tripView(0),1200);window.addEventListener('hashchange',()=>tripView(0));
window.BWTRIP={save,nachSave,sumOf,L,apply,compare,tripView,TV};
})();
