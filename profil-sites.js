/* Startplätze verwalten – EINE Verwaltung, zwei Orte (David 2.1.2027: «Die ganze Startplatz-Verwaltung soll unter Favoriten laufen, einfach soll es sein»):
   im Reiter «Favoriten» der App (dort liest und schreibt sie BW.SET.sites; saveSet gleicht mit dem Konto ab) und im Einrichtungsablauf von «Mein Profil»
   (Gerätespeicher bw2set). Alle Reiter lesen daraus (SET.sites, im Konto abgeglichen).
   Hinzufügen über Suche (Open-Meteo-Ortssuche), Koordinaten, GPS oder Karte (OpenTopoMap-Kacheln, ohne Kacheln Koordinaten/Suche);
   Höhe automatisch (Open-Meteo Elevation über den eigenen Server); Favorit, Gruppe, Bergstartplatz, Notiz; Import/Export (JSON, GPX, CSV). */
(function(){
'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MAX=300,LSG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},LSS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const getS=()=>{try{return JSON.parse(LSG('bw2set')||'{}')||{}}catch(e){return{}}};
/* in der App: die laufenden Einstellungen; light = nur der Stern hat sich geändert (kein neues Wetter nötig) */
const APP=()=>{const A=window.BW;return A&&A.SET&&typeof A.saveSet==='function'?A:null};
const list=()=>{const A=APP();if(A)return Array.isArray(A.SET.sites)?A.SET.sites:(A.sites?A.sites().filter(s=>s.id!=='cust').map(s=>({id:s.id,n:s.n,lat:s.lat,lon:s.lon,elev:s.elev0!=null?s.elev0:null,fav:s.fav||undefined})):[]);
  const S=getS();return Array.isArray(S.sites)?S.sites:[]};
function save(L,light){const A=APP();
  if(A){A.SET.sites=L.slice(0,MAX);A.saveSet();
    if(light&&A.ST&&A.ST.surf)A.ST.surf.forEach(x=>{const e=L.find(s=>String(s.id)===String(x.id));if(e){x.fav=!!e.fav;x.grp=e.fav?'Favoriten':'Meine Startplätze'}});
    else{if(A.ST)A.ST.surf=null;setTimeout(()=>{try{A.loadRegion&&A.loadRegion()}catch(e){}},0)}
    try{window.BWMF&&window.BWMF.render(true)}catch(e){}draw();return}
  const S=getS();S.sites=L.slice(0,MAX);LSS('bw2set',JSON.stringify(S));draw()}
/* Meldungen (geteilt, importiert) überleben das Neuzeichnen des Reiters */
const MSG={};const msg=(id,t)=>{MSG[id]=t;const o=$('#'+id);if(o)o.textContent=t;if(t)setTimeout(()=>{if(MSG[id]===t)MSG[id]=''},20000)};
const U=window.U,alt=v=>v==null?'–':U?U.fmt('alt',v):Math.round(v)+' m';
const nid=()=>'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
/* Koordinaten: «47.019, 7.656», «47.019 7.656», «47°01′08″N 7°39′22″E» */
function coord(t){t=String(t||'').trim();let m=/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/.exec(t);if(m){const la=+m[1],lo=+m[2];return Math.abs(la)<=90&&Math.abs(lo)<=180?{lat:la,lon:lo}:null}
  const d=[...t.matchAll(/(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*['′]\s*)?(?:(\d+(?:\.\d+)?)\s*["″]\s*)?([NSEOW])/gi)];if(d.length===2){const v=x=>(+x[1]+(+x[2]||0)/60+(+x[3]||0)/3600)*(/[SW]/i.test(x[4])?-1:1);return{lat:v(d[0]),lon:v(d[1])}}return null}
const om=u=>fetch('/api/get?url='+encodeURIComponent(u)).then(r=>r.ok?r.json():Promise.reject(new Error('HTTP '+r.status)));
async function elevAt(lat,lon){try{const j=await om('https://api.open-meteo.com/v1/elevation?latitude='+lat.toFixed(4)+'&longitude='+lon.toFixed(4));return j&&j.elevation?Math.round(j.elevation[0]):null}catch(e){return null}}
async function search(q){const lang=(document.documentElement.lang||'de').slice(0,2),j=await om('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(q)+'&count=8&language='+lang+'&format=json');
  return((j&&j.results)||[]).map(r=>({n:r.name,sub:[r.admin1,r.country].filter(Boolean).join(', '),lat:r.latitude,lon:r.longitude,elev:r.elevation}))}
let ED=null;/* Formular: neuer oder bearbeiteter Platz */
function draw(){const L=list(),el=$('#ps-list');if(!el)return;const me=window.__ME||{};
  const tpl=false;/* Vorlage abgeschafft (David 24.12.2026): jeder pflegt seine eigene Liste */
  el.innerHTML=(L.length?'<div class="pstab">'+L.map((s,i)=>'<div class="psrow'+(s.fav?' fav':'')+'"><button type="button" class="psfav" data-psfav="'+i+'" aria-pressed="'+!!s.fav+'" title="Favorit">'+(s.fav?'★':'☆')+'</button><div class="psn"><b data-noi18n>'+esc(s.n)+'</b>'+(s.berg?' <span class="pstag">Berg</span>':'')+'<br><span class="note">'+(+s.lat).toFixed(5)+', '+(+s.lon).toFixed(5)+' · '+alt(s.elev)+(s.grp?' · '+esc(s.grp):'')+(s.only==='weit'?' · nur Weitfahrt':'')+(s.note?' · '+esc(s.note):'')+'</span></div><button type="button" class="sec" data-psed="'+i+'">ändern</button><button type="button" class="sec" data-psdel="'+i+'" aria-label="löschen">×</button></div>').join('')+'</div>':'<p class="note">Noch keine Startplätze.</p>')+
    '<p class="note">'+L.length+' / '+MAX+' · ★ = in den Reitern zuerst</p>'+
    (tpl?'<p><button type="button" class="sec" id="ps-tpl">Vorlage «Blaser Ballooning Team» übernehmen</button></p>':'');
  for(const k in MSG){const o=$('#'+k);if(o&&MSG[k]&&!o.textContent)o.textContent=MSG[k]}const c=$('#fav-n');if(c)c.textContent='('+L.length+')'}
function form(s){ED=s?Object.assign({},s):{id:nid(),n:'',lat:null,lon:null,elev:null,fav:true};const f=$('#ps-form');f.hidden=false;const more=!!(s&&(s.grp||s.note||s.berg));
  f.innerHTML='<h3>'+(s?'Startplatz ändern':'Neuer Startplatz')+'</h3><div class="pf"><label>Suche (Ort, Flugplatz)<input type="search" id="ps-q" autocomplete="off" placeholder="z. B. Ortsname"></label><label>Koordinaten<input type="text" id="ps-c" placeholder="47.019, 7.656" value="'+(ED.lat!=null?(+ED.lat).toFixed(5)+', '+(+ED.lon).toFixed(5):'')+'"></label></div>'+
    '<div id="ps-res"></div><p><button type="button" class="sec" id="ps-gps">Meine Position (GPS)</button> <button type="button" class="sec" id="ps-mapb">Auf der Karte wählen</button></p><div id="ps-map" class="psmap" hidden></div>'+
    '<div class="pf"><label>Name<input type="text" id="ps-n" maxlength="80" value="'+esc(ED.n)+'"></label></div>'+
    '<label class="sw"><input type="checkbox" id="ps-fv"'+(ED.fav?' checked':'')+'><span><b>Favorit</b> – in den Reitern zuerst</span></label>'+
    '<details class="psmore" id="ps-more"'+(more?' open':'')+'><summary>Mehr: Höhe, Gruppe, Notiz, Bergstartplatz</summary><div class="pf"><label>Höhe (automatisch, änderbar)<input type="text" id="ps-e" inputmode="decimal" value="'+(ED.elev!=null&&U?Math.round(U.to('alt',ED.elev)):ED.elev!=null?ED.elev:'')+'"><span class="note">in '+(U?U.unit('alt'):'m')+'</span></label>'+
    '<label>Gruppe (frei)<input type="text" id="ps-g" maxlength="40" value="'+esc(ED.grp||'')+'" placeholder="z. B. Heimat, Berge"></label><label>Notiz<input type="text" id="ps-no" maxlength="200" value="'+esc(ED.note||'')+'"></label></div>'+
    '<label class="sw"><input type="checkbox" id="ps-bg"'+(ED.berg?' checked':'')+'><span><b>Bergstartplatz</b> – mit Bergregeln (Sektor, nötiges Steigen)</span></label></details>'+
    '<p><button type="button" id="ps-ok" class="pri">Speichern</button> <button type="button" class="sec" id="ps-x">Abbrechen</button> <span class="note" id="ps-m"></span></p>';
  f.scrollIntoView({behavior:'smooth',block:'start'})}
async function setPos(lat,lon,n){ED.lat=+lat;ED.lon=+lon;$('#ps-c').value=(+lat).toFixed(5)+', '+(+lon).toFixed(5);if(n&&!$('#ps-n').value)$('#ps-n').value=n;$('#ps-m').textContent='Höhe wird bestimmt …';
  const e=await elevAt(+lat,+lon);if(e!=null){ED.elev=e;$('#ps-e').value=U?Math.round(U.to('alt',e)):e}$('#ps-m').textContent=e!=null?'':'Höhe nicht verfügbar – bitte selbst eintragen.';mapDraw()}
/* Karte: OpenTopoMap-Kacheln um den Punkt, Tippen setzt den Startplatz; ohne Kacheln bleiben Suche/Koordinaten/GPS */
const MV={lat:46.9,lon:8.2,z:8};
function mapDraw(){const el=$('#ps-map');if(!el||el.hidden)return;if(ED&&ED.lat!=null){MV.lat=ED.lat;MV.lon=ED.lon;MV.z=Math.max(MV.z,12)}const W=el.clientWidth||340,H=260,n=Math.pow(2,MV.z),lr=MV.lat*Math.PI/180;
  const px=(MV.lon+180)/360*n*256,py=(1-Math.log(Math.tan(lr)+1/Math.cos(lr))/Math.PI)/2*n*256,x0=px-W/2,y0=py-H/2;let h='';
  for(let ty=Math.floor(y0/256);ty<=Math.floor((y0+H)/256);ty++)for(let tx=Math.floor(x0/256);tx<=Math.floor((x0+W)/256);tx++){if(ty<0||ty>=n)continue;const xx=((tx%n)+n)%n;h+='<img alt="" src="https://'+'abc'[(tx+ty+3)%3]+'.tile.opentopomap.org/'+MV.z+'/'+xx+'/'+ty+'.png" style="left:'+(tx*256-x0)+'px;top:'+(ty*256-y0)+'px" onerror="this.closest(\'.psmap\').classList.add(\'off\')">'}
  el.style.height=H+'px';el.innerHTML=h+(ED&&ED.lat!=null?'<span class="pspin" style="left:'+(W/2)+'px;top:'+(H/2)+'px">▲</span>':'')+'<div class="psz"><button type="button" data-psz="1">+</button><button type="button" data-psz="-1">−</button></div><p class="psatt">© OpenStreetMap-Mitwirkende, SRTM | © OpenTopoMap (CC-BY-SA)</p><p class="psoff">Karte nicht erreichbar – bitte Suche, Koordinaten oder GPS nutzen.</p>';el.__v={x0,y0,n}}
function mapClick(e){const el=$('#ps-map'),v=el.__v;if(!v||e.target.closest('.psz'))return;const r=el.getBoundingClientRect(),X=v.x0+(e.clientX-r.left),Y=v.y0+(e.clientY-r.top);
  const lon=X/(v.n*256)*360-180,lat=Math.atan(Math.sinh(Math.PI*(1-2*Y/(v.n*256))))*180/Math.PI;MV.lat=lat;MV.lon=lon;setPos(lat,lon)}
document.addEventListener('click',async e=>{const t=e.target;if(!t||!t.closest)return;let b;
  if((b=t.closest('#ps-add'))){form(null);return}
  if((b=t.closest('[data-psed]'))){form(list()[+b.dataset.psed]);return}
  if((b=t.closest('[data-psdel]'))){const L=list(),s=L[+b.dataset.psdel];if(s&&confirm((window.BWT?BWT('Löschen'):'Löschen')+': «'+s.n+'»?')){L.splice(+b.dataset.psdel,1);save(L)}return}
  if((b=t.closest('[data-psfav]'))){const L=list(),s=L[+b.dataset.psfav];if(s){s.fav=!s.fav;save(L,true)}return}
  if((b=t.closest('#ps-tpl'))){const T=(window.__TPL||[]);if(T.length){const L=list();save(L.concat(T.filter(x=>!L.some(y=>y.id===x.id))))}return}
  if((b=t.closest('#ps-x'))){$('#ps-form').hidden=true;ED=null;return}
  if((b=t.closest('#ps-gps'))){if(!navigator.geolocation){$('#ps-m').textContent='Kein GPS in diesem Browser.';return}$('#ps-m').textContent='Warte auf GPS …';navigator.geolocation.getCurrentPosition(p=>setPos(p.coords.latitude,p.coords.longitude),er=>{$('#ps-m').textContent=er.code===1?'GPS nicht erlaubt – in den Einstellungen erlauben.':'Keine Position.'},{enableHighAccuracy:true,timeout:20000});return}
  if((b=t.closest('#ps-mapb'))){const m=$('#ps-map');m.hidden=!m.hidden;mapDraw();return}
  if((b=t.closest('[data-psz]'))){MV.z=Math.max(3,Math.min(16,MV.z+ +b.dataset.psz));mapDraw();return}
  if(t.closest('#ps-map')){mapClick(e);return}
  if((b=t.closest('[data-psr]'))){const r=(window.__PSR||[])[+b.dataset.psr];if(r){$('#ps-res').innerHTML='';if(!$('#ps-n').value)$('#ps-n').value=r.n;setPos(r.lat,r.lon,r.n)}return}
  if((b=t.closest('#ps-ok'))){const n=$('#ps-n').value.trim(),c=coord($('#ps-c').value);if(!n||!c){$('#ps-m').textContent='Bitte Name und Koordinaten angeben.';return}
    const ev=$('#ps-e').value.trim(),e2=ev===''?null:U?U.parse('alt',ev):+ev;const s=Object.assign(ED,{n,lat:+c.lat.toFixed(6),lon:+c.lon.toFixed(6),elev:e2!=null&&isFinite(e2)?Math.round(e2):null,grp:$('#ps-g').value.trim()||undefined,note:$('#ps-no').value.trim()||undefined,fav:$('#ps-fv').checked||undefined,berg:$('#ps-bg').checked||undefined});
    const L=list(),i=L.findIndex(x=>x.id===s.id);if(i>=0)L[i]=s;else{if(L.length>=MAX){$('#ps-m').textContent=(window.BWT?BWT('Obergrenze erreicht'):'Obergrenze erreicht')+' ('+MAX+').';return}L.push(s)}save(L);$('#ps-form').hidden=true;ED=null;return}
  if((b=t.closest('#ps-exj'))){dl('startplaetze.json','application/json',JSON.stringify(list(),null,1));return}
  if((b=t.closest('#ps-exg'))){dl('startplaetze.gpx','application/gpx+xml','<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Balloon Manager" xmlns="http://www.topografix.com/GPX/1/1">\n'+list().map(s=>'<wpt lat="'+s.lat+'" lon="'+s.lon+'">'+(s.elev!=null?'<ele>'+s.elev+'</ele>':'')+'<name>'+esc(s.n)+'</name>'+(s.note?'<desc>'+esc(s.note)+'</desc>':'')+'</wpt>').join('\n')+'\n</gpx>\n');return}
  if((b=t.closest('#ps-exc'))){dl('startplaetze.csv','text/csv','name;lat;lon;elev_m;gruppe;favorit;berg;notiz\n'+list().map(s=>[s.n,s.lat,s.lon,s.elev==null?'':s.elev,s.grp||'',s.fav?1:0,s.berg?1:0,s.note||''].map(x=>String(x).replace(/[;\n]/g,' ')).join(';')).join('\n')+'\n');return}});
function dl(name,type,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
/* Import: JSON (Export dieser Seite), GPX (Wegpunkte), CSV (name;lat;lon;elev …) – Doppelte (gleiche Koordinaten) werden übersprungen */
function parseImport(name,text){const out=[];const add=o=>{if(o&&o.n&&isFinite(+o.lat)&&isFinite(+o.lon)&&Math.abs(+o.lat)<=90&&Math.abs(+o.lon)<=180)out.push({id:nid()+out.length,n:String(o.n).slice(0,80),lat:+(+o.lat).toFixed(6),lon:+(+o.lon).toFixed(6),elev:o.elev!=null&&o.elev!==''&&isFinite(+o.elev)?Math.round(+o.elev):null,grp:o.grp||undefined,note:o.note||undefined,fav:o.fav?true:undefined,berg:o.berg?true:undefined})};
  if(/\.json$/i.test(name)||/^\s*[\[{]/.test(text)){let j;try{j=JSON.parse(text)}catch(e){return out}(Array.isArray(j)?j:j.sites||[]).forEach(add);return out}
  if(/<gpx|<wpt/i.test(text)){for(const m of text.matchAll(/<wpt\b[^>]*lat="([-\d.]+)"[^>]*lon="([-\d.]+)"[^>]*>([\s\S]*?)<\/wpt>/g)){const nm=(/<name>([^<]*)<\/name>/.exec(m[3])||[])[1],el=(/<ele>([^<]*)<\/ele>/.exec(m[3])||[])[1];add({n:nm||'Startplatz',lat:m[1],lon:m[2],elev:el})}return out}
  const rows=text.split(/\r?\n/).filter(x=>x.trim());const sep=rows[0]&&rows[0].includes(';')?';':',';const hd=/lat/i.test(rows[0]||'');for(const r of rows.slice(hd?1:0)){const c=r.split(sep);add({n:c[0],lat:c[1],lon:c[2],elev:c[3],grp:c[4],fav:c[5]==='1',berg:c[6]==='1',note:c[7]})}return out}
document.addEventListener('change',e=>{const t=e.target;if(!t||t.id!=='ps-imp'||!t.files||!t.files[0])return;const f=t.files[0];if(f.size>2e6){$('#ps-im').textContent='Datei zu gross (höchstens 2 MB).';return}
  f.text().then(text=>{const N=parseImport(f.name,text),L=list(),same=(a,b)=>Math.abs(a.lat-b.lat)<1e-4&&Math.abs(a.lon-b.lon)<1e-4,add=N.filter(x=>!L.some(y=>same(x,y)));const room=MAX-L.length;save(L.concat(add.slice(0,room)));
    msg('ps-im',N.length?add.slice(0,room).length+' Startplätze übernommen'+(N.length-add.length?', '+(N.length-add.length)+' doppelt übersprungen':'')+(add.length>room?', '+(add.length-room)+' über der Obergrenze':'')+'.':'Keine Startplätze in der Datei gefunden.');t.value=''})});
let ST=null;document.addEventListener('input',e=>{const t=e.target;if(!t||t.id!=='ps-q')return;clearTimeout(ST);const q=t.value.trim();const c=coord(q);if(c){setPos(c.lat,c.lon);return}if(q.length<3){$('#ps-res').innerHTML='';return}
  ST=setTimeout(async()=>{$('#ps-res').innerHTML='<p class="note">suche …</p>';try{const L=await search(q);window.__PSR=L;$('#ps-res').innerHTML=L.length?L.map((r,i)=>'<button type="button" class="pshit" data-psr="'+i+'"><b>'+esc(r.n)+'</b> <span class="note">'+esc(r.sub)+(r.elev!=null?' · '+alt(r.elev):'')+'</span></button>').join(''):'<p class="note">Nichts gefunden.</p>'}catch(er){$('#ps-res').innerHTML='<p class="note">Ortssuche nicht erreichbar – bitte Koordinaten eingeben.</p>'}},400)});
/* Startplätze als Link teilen (David 30.12.2026): der Link trägt Name, Koordinaten, Höhe und Bergstart der eigenen Plätze – sonst nichts, kein Konto.
   Wer ihn angemeldet öffnet, wird gefragt und bekommt die Plätze dazu (Doppelte nach Koordinaten übersprungen, wie beim Import). */
const b64e=t=>btoa(unescape(encodeURIComponent(t))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),b64d=t=>decodeURIComponent(escape(atob(t.replace(/-/g,'+').replace(/_/g,'/'))));
/* der Link führt immer auf «Mein Profil» (dort wird gefragt und übernommen), auch wenn er im Reiter «Favoriten» erzeugt wird */
function shareLink(){const L=list().map(s=>{const o={n:s.n,lat:+(+s.lat).toFixed(5),lon:+(+s.lon).toFixed(5)};if(s.elev!=null)o.elev=s.elev;if(s.berg)o.berg=1;return o});return location.origin+(APP()?'/profil.html':location.pathname)+'#plaetze='+b64e(JSON.stringify(L))}
function takeLink(hash,ask){const m=/^#plaetze=([A-Za-z0-9_-]+)$/.exec(hash||'');if(!m)return null;let N=[];try{N=parseImport('link.json',b64d(m[1]))}catch(e){return{n:0,add:0}}
  const L=list(),same=(a,b)=>Math.abs(a.lat-b.lat)<1e-4&&Math.abs(a.lon-b.lon)<1e-4,add=N.filter(x=>!L.some(y=>same(x,y))).slice(0,Math.max(0,MAX-L.length));
  if(add.length&&(ask||confirm)(add.length+' Startplätze aus dem Link übernehmen?\n\n'+add.map(x=>x.n).slice(0,12).join('\n')))save(L.concat(add));else if(add.length)return{n:N.length,add:0,no:true};return{n:N.length,add:add.length}}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('#ps-share');if(!b)return;const u=shareLink();if(!list().length){msg('ps-sh','Noch keine Startplätze.');return}
  const done=t=>msg('ps-sh',t);if(navigator.share)navigator.share({title:'Balloon Manager – Startplätze',url:u}).then(()=>done('Geteilt.')).catch(()=>{});
  else if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(()=>done('Link kopiert.')).catch(()=>done(u));else done(u)});
/* erst nach der Anmeldung (profil.html ruft fromLink); wer nicht angemeldet ist, bekommt den Link nach dem Anmelden beim nächsten Besuch des Profils */
function fromLink(){try{let h=location.hash;if(!/^#plaetze=/.test(h)){h=sessionStorage.getItem('bwPl')||''}try{sessionStorage.removeItem('bwPl')}catch(e){}const r=takeLink(h);if(r){history.replaceState(null,'',location.pathname+'#startplaetze');msg('ps-sh',r.add?r.add+' Startplätze übernommen.':r.no?'Nichts übernommen.':r.n?'Alle Startplätze aus dem Link sind schon vorhanden.':'Der Link enthält keine Startplätze.')}}catch(e){}}
window.BWPS={draw,list,save,coord,parseImport,shareLink,takeLink,fromLink};
draw();
})();
