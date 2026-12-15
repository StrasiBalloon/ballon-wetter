/* Register «Modelle» im Reiter Wetter: EINE Vergleichstabelle für die gewählte Fahrt, gleich in allen Fahrreitern (Wunsch David 14.12.2026).
   Je Zeile ein Modell (die Modelle, die der Modellvergleich der App schon lädt), dazu Strasi (Bodenwind-Korrektur bzw. an Stationen
   gewichtetes Mischfeld) als eigene Zeile. Spalten: Ampel, Wind am Start, Wind auf Fahrthöhe, Landeort · Distanz, Wolken tief, Lauf.
   Die Zeile der Rechnung der Fahrt ist markiert, Abweichungen dazu (Richtung > 30°, Stärke > 10 km/h) dezent hervorgehoben.
   Reine Darstellung aus bereits geladenen Feldern – rechnet nichts Neues, ruft nichts ab. Einheiten über units.js. */
(function(){
'use strict';
const B=window.B,T=s=>window.BWT?window.BWT(s):s,U=()=>window.U,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fW=ms=>U()?U().fmt('wind',ms):Math.round(ms*3.6)+' km/h',fD=km=>U()?U().fmt('dist',km,{dec:0}):Math.round(km)+' km';
const MISS='<span class="note">'+T('Daten fehlen')+'</span>';
/* Wind aus einem Feld: {ms, from} oder null */
function wind(F,lat,lon,z,t){try{const w=F&&B.windF(F,lat,lon,z,t);if(!w||!isFinite(w[0])||!isFinite(w[1]))return null;return{ms:Math.hypot(w[0],w[1]),from:(B.heading(w[0],w[1])+180)%360}}catch(e){return null}}
function cloud(F,lat,lon,z,t){try{if(!F||(!F.cl&&!F.blend))return null;const c=B.cloudF(F,lat,lon,z,t);return c!=null&&isFinite(c)?c:null}catch(e){return null}}
/* Kennwerte einer Fahrt aus einem Feld: Start (l0, g0 = Gelände), Fahrthöhe (pm = Punkt zur Fahrtmitte); gas: «Wind am Start» auf der ersten Fahrhöhe */
function fromField(F,o){const l0=o.l0,pm=o.pm,z0=o.gas?o.z0:o.g0+10;
  return{g:wind(F,l0.lat,l0.lon,z0,l0.t),w:wind(F,pm.lat,pm.lon,pm.alt,pm.t),cl:cloud(F,l0.lat,l0.lon,o.g0+500,l0.t)}}
const dDir=(a,b)=>Math.abs(((a-b)%360+540)%360-180);
function wCell(x,ref){if(!x)return MISS;const dev=ref&&(dDir(x.from,ref.from)>30&&x.ms>1.5&&ref.ms>1.5||Math.abs(x.ms-ref.ms)*3.6>10);
  return'<span'+(dev?' class="mvdev" title="'+esc(T('weicht ab'))+'"':'')+'>'+(x.ms<0.5?T('still'):B.rose(x.from)+' '+fW(x.ms))+'</span>'}
/* rows: [{n, sel, strasi, lv, g, w, land:{txt,d,off}, dir:{to,d}, cl, run, err, note}] ; o.gas: Gas-Fahrt (Wind am Start = auf Fahrthöhe) */
function html(rows,o){o=o||{};const ref=rows.find(r=>r.sel)||null,lamp=lv=>'<span class="lamp l'+(lv==null?'x':lv)+'"></span>';
  const head=['Modell','Ampel',o.gas?'Wind Start (Fahrthöhe)':'Bodenwind Start','Wind auf Fahrthöhe',o.region?'Richtung · Distanz':'Landeort · Distanz','Wolken tief','Lauf'];
  return'<div class="tw mvgl"><table><tr>'+head.map(h=>'<th>'+esc(T(h))+'</th>').join('')+'</tr>'+rows.map(r=>{
    if(r.err)return'<tr'+(r.strasi?' class="mvstr"':'')+'><th>'+esc(T(r.n))+'</th><td colspan="6" class="note">'+esc(r.err)+'</td></tr>';
    const ld=r.land?esc(r.land.txt)+' · <b>'+fD(r.land.d)+'</b>'+(r.land.off!=null&&!r.sel?' <span class="note">('+fD(r.land.off)+' '+T('vom Plan')+')</span>':''):MISS;
    const cl=r.cl==null?MISS:'<span'+(ref&&ref.cl!=null&&Math.abs(r.cl-ref.cl)>=30&&!r.sel?' class="mvdev"':'')+'>'+Math.round(r.cl)+' %</span>';
    return'<tr class="'+(r.sel?'mvsel':'')+(r.strasi?' mvstr':'')+'"><th>'+esc(T(r.n))+(r.sel?' <small class="mvtag">'+T('Fahrt')+'</small>':'')+(r.note?'<br><small class="note">'+esc(r.note)+'</small>':'')+'</th><td>'+lamp(r.lv)+'</td><td>'+(r.g===undefined?'–':wCell(r.g,r.sel?null:ref&&ref.g))+'</td><td>'+(r.w===undefined?'–':wCell(r.w,r.sel?null:ref&&ref.w))+'</td><td>'+(r.land===undefined?'–':ld)+'</td><td>'+(r.cl===undefined?'–':cl)+'</td><td class="note">'+(r.run?esc(r.run):'–')+'</td></tr>'}).join('')+
    '</table></div><div class="note mvleg">'+T('Markiert: Modell der gewählten Fahrt')+' · <span class="mvdev">'+T('hervorgehoben')+'</span> = '+T('Richtung über 30° oder Stärke über 10 km/h anders')+(o.gas?' · '+T('Gas: Wind am Start auf der ersten Fahrthöhe'):'')+'</div>'}
/* ---------- Karte im Register «Modelle» (Wunsch David 15.12.2026): je Modell die Bahn in den Modellfarben der Region-Karte, Start, Landepunkt
   mit Schild «GFS 12 km», Legende; die Bahn der gewählten Fahrt kräftig, die anderen dünner. Antippen einer Linie: Modell, Landeort, Distanz, Wind auf
   Fahrthöhe (map.js, l.info). Daten: was der Modellvergleich schon rechnet (Region: renderTraj, sonst far.js robust) – kein Abruf. ---------- */
const MC={icon_d2:'#18864b',icon_eu:'#235fb5',icon_seamless:'#18864b',ICON:'#18864b',ecmwf_ifs025:'#cf2e22',ECMWF:'#cf2e22',gfs_seamless:'#b97a00',GFS:'#b97a00',mb:'#7b3fb5',strasi:'#c2185b',Strasi:'#c2185b',plan:'#008bd2'};
const colOf=(id,n)=>MC[id]||MC[String(n||'').split(/[\s(-]/)[0]]||(/^ICON/.test(n)?MC.ICON:'#5b6573');
const short=n=>String(n||'').replace(/\s*\(.*$/,'');
const DATA={},MAPS={};
/* key: 'region' oder Fahrtdetail-Selektor; cfg {start:{lat,lon,n}, tracks:[{id,n,pts:[{lat,lon,t,alt}],sel,d,land,w}]} */
function set(key,cfg){DATA[key]=cfg;mount(key)}
function hostOf(key){return document.querySelector('.mvmap[data-mvmap="'+key+'"]')}
function mount(key){const H=hostOf(key),c=DATA[key];if(!H||!c||!window.VMap)return;if(!H.getClientRects().length)return;
  let m=MAPS[key];if(!m||m.host!==H||!H.querySelector('canvas')){H.innerHTML='';m=MAPS[key]=new window.VMap(H,{eu:true});m._mvKey=''}
  const tr=c.tracks.filter(x=>x.pts&&x.pts.length>1),lines=tr.map(x=>({pts:x.pts,color:x.col||colOf(x.id,x.n),width:x.sel?4.6:2.2,dash:x.strasi?[8,4]:null,label:short(x.n)+(x.sel?' · '+T('Fahrt'):''),
      info:(x.land?esc(T('Landeort'))+': '+esc(x.land)+'<br>':'')+(x.d!=null?esc(T('Distanz'))+' '+fD(x.d)+'<br>':'')+(x.w?esc(T('Wind auf Fahrthöhe'))+' '+(x.w.ms<0.5?T('still'):B.rose(x.w.from)+' '+fW(x.w.ms)):'')}));
  /* gewählte Fahrt zuletzt (oben) zeichnen */
  lines.sort((a,b)=>a.width-b.width);
  const marks=[{lat:c.start.lat,lon:c.start.lon,label:T('Start')+(c.start.n?' '+c.start.n:''),color:'#1b2733'}].concat(tr.map(x=>{const e=x.pts[x.pts.length-1];return{lat:e.lat,lon:e.lon,label:short(x.n)+(x.d!=null?' '+fD(x.d):''),color:x.col||colOf(x.id,x.n)}}));
  let a=90,b=-90,cc=180,d=-180;for(const x of tr)for(const q of x.pts){if(q.lat<a)a=q.lat;if(q.lat>b)b=q.lat;if(q.lon<cc)cc=q.lon;if(q.lon>d)d=q.lon}
  if(a>b){a=b=c.start.lat;cc=d=c.start.lon}const pad=Math.max(0.02,(b-a)*0.15),padL=Math.max(0.03,(d-cc)*0.15),bb={minLat:a-pad,maxLat:b+pad,minLon:cc-padL,maxLon:d+padL};
  const fk=key+'|'+(c.key||'');m.resize();m.setOverlay({lines,marks},bb,fk);m._mvKey=fk}
function mountAll(){for(const k in DATA)try{mount(k)}catch(e){}}
/* Rahmen: Karte, Legende, darunter die Tabelle als einklappbare Zusammenfassung (standardmässig zu) */
function card(key,title,tracks,tableHtml){const leg=tracks.filter(x=>x.pts&&x.pts.length>1).map(x=>'<span class="mvlg'+(x.sel?' on':'')+'"><i style="background:'+(x.col||colOf(x.id,x.n))+'"></i>'+esc(short(T(x.n)))+(x.d!=null?' <span class="note">'+fD(x.d)+'</span>':'')+'</span>').join('');
  return'<h3>'+esc(title)+'</h3><div class="mvmap" data-mvmap="'+esc(key)+'"></div><div class="mvlegs">'+leg+'</div><div class="note">'+esc(T('Kräftig: Modell der gewählten Fahrt. Linie antippen: Landeort, Distanz, Wind.'))+'</div>'+
    '<details class="mvtab"><summary>'+esc(T('Zusammenfassung als Tabelle'))+'</summary>'+tableHtml+'</details>'}
window.BWMV={fromField,html,wind,cloud,set,mount,mountAll,card,colOf,DATA};
})();
