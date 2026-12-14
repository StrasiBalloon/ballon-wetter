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
window.BWMV={fromField,html,wind,cloud};
})();
