/* Balloon Manager – Strasi-Ampel (David 25.12.2026): zweite Ampel neben der Modell-Ampel, aus dem Abgleich der Modelle mit den Wetterstationen (Europa).
   Holt je Startplatz die Stationen im Umkreis (/api/strasiwx), rechnet die Korrektur (strasiwx-calc.js) und hängt sich in die Fensterbewertung ein
   (B.strasiWx → evalWin legt das Ergebnis in e.strasi ab). Anzeige: kleine Ampel «S» neben der Modell-Ampel und ein Satz, warum Strasi anders sieht.
   Ausserhalb Europas gibt es vorerst kein Strasi – dann erscheint nichts. Die Modell-Ampel wird nie verändert. */
(function(){
'use strict';
const B=window.B,C=window.BWSWX;if(!B||!C)return;
const K={},esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const key=s=>(+s.lat).toFixed(2)+','+(+s.lon).toFixed(2),lang=()=>String(document.documentElement.lang||'de').slice(0,2),MAXAGE=30*60000;
let cbT=0;
/* Stationen für die Startplätze holen (je Ort höchstens alle 30 min); cb wird einmal gerufen, sobald etwas Neues da ist */
function need(sites,cb){if(!Array.isArray(sites))return;const now=Date.now();
  for(const s of sites){if(!s||!isFinite(+s.lat)||!isFinite(+s.lon))continue;const k=key(s),c=K[k];if(c&&(c.busy||now-c.at<MAXAGE))continue;
    if(!C.inEU(+s.lat,+s.lon)){K[k]={at:now,eu:false};continue}
    K[k]={at:now,busy:true,K:c&&c.K||null,eu:true};
    fetch('/api/strasiwx?lat='+(+s.lat).toFixed(3)+'&lon='+(+s.lon).toFixed(3),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
      K[k]={at:Date.now(),eu:!j||j.eu!==false,K:j&&j.eu&&Array.isArray(j.st)&&j.st.length?C.combine(j.st,j.at):null};
      if(K[k].K&&cb){clearTimeout(cbT);cbT=setTimeout(()=>{try{cb()}catch(e){}},150)}}).catch(()=>{K[k]={at:Date.now()-MAXAGE+120000,eu:true,K:c&&c.K||null}})}}
/* Einhängen in evalWin (core.js): bewertet das Fenster mit den korrigierten Werten neu */
B.strasiWx=(S,m,th,judge)=>{const c=S&&K[key(S._raw||S)];if(!c||!c.K)return null;return C.apply(m,th,c.K,judge,lang())};
const hm=t=>{try{return new Date(t).toLocaleTimeString(lang()==='de'?'de-CH':lang()==='fr'?'fr-CH':'en-GB',{hour:'2-digit',minute:'2-digit'})}catch(e){return''}};
/* kleine Ampel neben der Modell-Ampel */
function badge(e){const s=e&&e.strasi;if(!s||e.past)return'';return'<span class="slamp l'+s.lv+(s.same?'':' dif')+'" data-noi18n title="'+esc(s.lamp+': '+s.txt+' · '+s.src)+'" role="img" aria-label="'+esc(s.lamp+': '+s.txt)+'">S</span>'}
/* Begründung unter der Kopfkarte */
function note(e){const s=e&&e.strasi;if(!s||e.past)return'';return'<div class="strasi-why l'+s.lv+(s.same?'':' dif')+'" data-noi18n><span class="slamp l'+s.lv+'">S</span><span><b>'+esc(s.lamp)+':</b> '+esc(s.txt)+'.<small>'+esc(s.src)+(s.at?' · '+esc(s.stand)+' '+hm(s.at):'')+' · '+esc(s.hint)+'</small></span></div>'}
const euSite=s=>!!s&&C.inEU(+s.lat,+s.lon);
window.BWSW={need,badge,note,euSite,K};
})();
