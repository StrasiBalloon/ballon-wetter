/* Balloon Manager – gespeicherte Fahrten: Fahrt speichern und überwachen lassen, Nachrechnungen automatisch auf dem Server ablegen,
   Strasi-Lernmodell (Windkorrektur aus allen nachgerechneten Fahrten) laden und in jede Rechnung einbeziehen.
   Läuft nur mit eigener Anmeldung (BWK.me()). */
(function(){
'use strict';
if(typeof fetch!=='function'||typeof document==='undefined'||location.protocol==='file:')return;
const $=s=>document.querySelector(s),W=window.BW,B=window.B,me=()=>window.BWK&&window.BWK.me&&window.BWK.me();
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json()};
const sumOf=r=>({ok:!!r.ok,lv:r.lv==null?2:r.lv,end:r.end?{lat:+r.end.lat.toFixed(4),lon:+r.end.lon.toFixed(4)}:null,dist:Math.round(r.dflown||0),dur:Math.round((r.dur||0)/60000),maxAlt:Math.round(r.maxAlt||0),warns:(r.warns||[]).slice(0,12).map(x=>String(x).slice(0,160))});
async function save(sel){const msg=$('#crew-'+sel.slice(1)),say=t=>{if(msg)msg.textContent=t};
  try{if(!me())return say('Bitte zuerst anmelden.');const A=window.BWA&&window.BWA.A,r=A&&A.res&&A.res.find(x=>x.i===A.sel);if(sel!=='#a-detail'||!r||!r.path)return say('Keine Fahrt gewählt.');
    const S=W.SET,e=r.path[r.path.length-1],d=window.BWF.DETget(sel)||{};
    const trip={kind:'alpen',title:d.title||('Alpenüberquerung ab '+r.site.n),t0:r.t0,t1:e.t,site:{id:r.site.id,n:r.site.n,lat:r.site.lat,lon:r.site.lon,elev0:r.site.elev0},
      set:JSON.parse(JSON.stringify({A:S.A,th:S.th,hot:S.hot||null,std:S.std||null,cloud:S.cloud||null,lift:S.lift||null})),sum:sumOf(r),path:window.BWP.enc(r)};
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
window.BWT={save,nachSave,sumOf,L,apply};
})();
