/* Balloon Manager – Strasi-Ampel (David 25.12.2026): zweite Ampel neben der Modell-Ampel – Strasis EIGENE Prognose bis 3 Tage voraus (nur Europa).
   Holt je Startplatz die Stationen im Umkreis mit dem Lernstand je Modell (/api/strasiwx) und die Prognose jedes Modells für den Startplatz (Open-Meteo),
   rechnet daraus die Strasi-Prognose (strasiwx-calc.js: je Modell korrigieren, nach Trefferquote gewichten) und hängt sich in die Fensterbewertung ein
   (B.strasiWx → evalWin legt das Ergebnis in e.strasi ab). Anzeige: kleine Ampel «S» neben der Modell-Ampel und ein Satz, warum Strasi anders sieht.
   Ausserhalb Europas und für Fenster später als 3 Tage gibt es kein Strasi – dann erscheint nichts. Die Modell-Ampel wird nie verändert. */
(function(){
'use strict';
const B=window.B,C=window.BWSWX;if(!B||!C)return;
const K={},esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const key=s=>(+s.lat).toFixed(2)+','+(+s.lon).toFixed(2),lang=()=>String(document.documentElement.lang||'de').slice(0,2),MAXAGE=30*60000;
let cbT=0;const FM={},H=3600000,VARS='wind_speed_10m,wind_gusts_10m,precipitation,visibility,temperature_2m,dew_point_2m,cloud_cover_low',MID=C.MODELS.map(x=>x[0]);
const again=cb=>{if(cb){clearTimeout(cbT);cbT=setTimeout(()=>{try{cb()}catch(e){}},150)}};
/* Prognose jedes Modells für die Startplätze: EIN Abruf für alle Plätze in Europa, höchstens alle 30 min */
function models(L,cb){const om=window.BW&&window.BW.om;if(!om||!L.length)return;const now=Date.now(),W=L.filter(s=>{const f=FM[key(s)];return!f||(!f.busy&&now-f.at>MAXAGE)});if(!W.length)return;
  for(const s of W)FM[key(s)]={at:now,busy:true,F:(FM[key(s)]||{}).F||null};
  Promise.resolve(om('https://api.open-meteo.com/v1/forecast?latitude='+W.map(s=>(+s.lat).toFixed(3)).join(',')+'&longitude='+W.map(s=>(+s.lon).toFixed(3)).join(',')+'&hourly='+VARS+'&models='+MID.join(',')+'&forecast_days=4&timeformat=unixtime&timezone=GMT')).then(j=>{if(!Array.isArray(j))j=[j];
    W.forEach((s,k)=>{const h=j[k]&&j[k].hourly,M={};if(h&&Array.isArray(h.time))for(const id of MID){const a=v=>h[v+'_'+id]||[],T2=a('temperature_2m'),TD=a('dew_point_2m');if(!a('wind_speed_10m').some(v=>v!=null))continue;M[id]={t:h.time.map(v=>v*1000),w:a('wind_speed_10m'),g:a('wind_gusts_10m'),p:a('precipitation'),vis:a('visibility'),sp:T2.map((v,n)=>v==null||TD[n]==null?null:v-TD[n]),cl:a('cloud_cover_low')}}
      FM[key(s)]={at:Date.now(),F:Object.keys(M).length?M:null}});again(cb)}).catch(()=>{for(const s of W)FM[key(s)]={at:Date.now()-MAXAGE+120000,F:(FM[key(s)]||{}).F||null}})}
/* Stationen für die Startplätze holen (je Ort höchstens alle 30 min); cb wird einmal gerufen, sobald etwas Neues da ist */
function need(sites,cb){if(!Array.isArray(sites))return;const now=Date.now();
  try{models(sites.filter(s=>s&&isFinite(+s.lat)&&isFinite(+s.lon)&&C.inEU(+s.lat,+s.lon)),cb)}catch(e){}
  for(const s of sites){if(!s||!isFinite(+s.lat)||!isFinite(+s.lon))continue;const k=key(s),c=K[k];try{camOf(k,s,cb)}catch(e){}if(c&&(c.busy||now-c.at<MAXAGE))continue;
    if(!C.inEU(+s.lat,+s.lon)){K[k]={at:now,eu:false};continue}
    K[k]={at:now,busy:true,K:c&&c.K||null,st:c&&c.st||null,sat:c&&c.sat||0,eu:true};
    fetch('/api/strasiwx?lat='+(+s.lat).toFixed(3)+'&lon='+(+s.lon).toFixed(3),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
      const ok=j&&j.eu&&Array.isArray(j.st)&&j.st.length;K[k]={at:Date.now(),eu:!j||j.eu!==false,K:ok?C.combine(j.st.map(x=>({id:x.id,name:x.name,km:x.km,obs:x.obs,now:x.now})),j.at):null,st:ok?j.st:null,sat:ok?j.at:0,KM:{}};
      if(K[k].K)again(cb)}).catch(()=>{K[k]={at:Date.now()-MAXAGE+120000,eu:true,K:c&&c.K||null,st:c&&c.st||null,sat:c&&c.sat||0,KM:{}}})}}
/* Lernstand der Webcams der Gegend (/api/camfog): wie oft war die Nebelwarnung des Modells unnötig. Weltweit, je Platz ein Abruf pro 30 min.
   core.js evalWin holt ihn über B.camFog und rechnet die Nebelregel damit milder (fogK). */
const CAMK={};function camOf(k,s,cb){const c=CAMK[k],now=Date.now();if(c&&(c.busy||now-c.at<MAXAGE))return;CAMK[k]={at:now,busy:true,f:c&&c.f||null};
  fetch('/api/camfog?lat='+(+s.lat).toFixed(3)+'&lon='+(+s.lon).toFixed(3),Object.assign({cache:'no-store',credentials:'same-origin'},typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(8000)}:{})).then(r=>r.ok?r.json():null).then(j=>{const f=j&&Array.isArray(j.f)?j.f:null,ch=JSON.stringify(f)!==JSON.stringify(CAMK[k].f);CAMK[k]={at:Date.now(),f};if(ch&&f&&f[0]+f[1]>0)again(cb)}).catch(()=>{CAMK[k]={at:Date.now()-MAXAGE+120000,f:c&&c.f||null}})}
B.camFog=S=>{const c=S&&CAMK[key(S._raw||S)];return c&&c.f?c:null};
/* Einhängen in evalWin (core.js): bewertet das Fenster mit den korrigierten Werten neu */
/* Lernstand eines Modells für einen Vorlauf (Tag 1–3) an den Stationen dieses Platzes */
function kOf(c,id,b){const q=id+b;if(!c.KM)c.KM={};return c.KM[q]||(c.KM[q]=C.combine(c.st.map(x=>({id:x.id,name:x.name,km:x.km,S:x.M&&x.M[id]&&x.M[id][b]||null})),c.sat))}
B.strasiWx=(S,m,th,judge)=>{const k=S&&key(S._raw||S),c=k&&K[k];if(!c||!c.K||!c.st)return null;
  const lead=(m.start-Date.now())/H,b=C.bucketOf(Math.max(lead,0));if(b<0)return null;
  const F=FM[k]&&FM[k].F,times=(m.idx||[]).map(i=>S.t[i]),mods=F?C.MODELS.filter(x=>F[x[0]]).map(x=>({id:x[0],name:x[1],win:C.winOf(F[x[0]],times),K:kOf(c,x[0],b)})):[];
  const r=C.apply(m,th,c.K,judge,lang(),mods,b+1);if(r)r.agree=C.agree(mods);return r};
const hm=t=>{try{return new Date(t).toLocaleTimeString(lang()==='de'?'de-CH':lang()==='fr'?'fr-CH':'en-GB',{hour:'2-digit',minute:'2-digit'})}catch(e){return''}};
/* kleine Ampel neben der Modell-Ampel */
function badge(e){const s=e&&e.strasi;if(!s||e.past)return'';return'<span class="slamp l'+s.lv+(s.same?'':' dif')+'" data-noi18n title="'+esc(s.lamp+': '+s.txt+' · '+s.src)+'" role="img" aria-label="'+esc(s.lamp+': '+s.txt)+'">S</span>'}
/* Begründung unter der Kopfkarte */
function note(e){const s=e&&e.strasi;if(!s||e.past)return'';return'<div class="strasi-why l'+s.lv+(s.same?'':' dif')+'" data-noi18n><span class="slamp l'+s.lv+'">S</span><span><b>'+esc(s.lamp)+':</b> '+esc(s.txt)+'.<small>'+esc(s.src)+(s.at?' · '+esc(s.stand)+' '+hm(s.at):'')+' · '+esc(s.hint)+'</small></span></div>'}
const euSite=s=>!!s&&C.inEU(+s.lat,+s.lon);
window.BWSW={need,badge,note,euSite,K,FM};
})();
