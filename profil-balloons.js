/* Mein Profil – Ballone: die EINE Stelle für Ballone und Tragkraft-Daten. Der Reiter Tragkraft und alle Rechnungen lesen daraus
   (Heissluft: SET.hot.custom, Standard: SET.lift.ball/SET.hot.ball; Gas: SET.gas.balloons, Standard: SET.gas.ball – im Konto abgeglichen).
   Eingaben in den gewählten Einheiten (units.js), gespeichert in SI. Vorlagen: «Blaser Ballooning Team» (nur Team/Admin bzw. bestehende Geräte)
   und «eigene Werte»; Herstellervorlagen nur mit belegten Werten (docs/daten-fehlen.md). Jede Vorlage ist überschreibbar. */
(function(){
'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const U=window.U,LSG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},LSS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const getS=()=>{try{return JSON.parse(LSG('bw2set')||'{}')||{}}catch(e){return{}}},put=S=>{LSS('bw2set',JSON.stringify(S));draw()};
const CYL=window.CYL_TPL||{},TPL=window.FLEET_TPL_BLASER||[],MAX=40;
const kg=v=>v==null||!isFinite(+v)?'–':U?U.fmt('mass',+v):Math.round(v)+' kg',m3=v=>v==null||!isFinite(+v)?'–':U?U.fmt('vol',+v):Math.round(v)+' m³';
const inU=(k,v)=>v==null||!isFinite(+v)?'':U?String(Math.round(U.to(k,+v)*10)/10):String(v),fromU=(k,t)=>{const v=U?U.parse(k,t):+t;return v==null||!isFinite(v)?null:v};
const NOTE='Werte laut Hersteller, bitte mit dem eigenen Flughandbuch und Wägebericht prüfen.';
/* Herstellervorlagen (maker-tpl.js): nur abgelesene Werte mit Quelle; MK = Reihenfolge der Auswahl */
const MT=window.MAKER_TPL||{hull:[],docs:{}},MK=['Ultramagic','Cameron','Kubicek','Schroeder','Lindstrand UK','Lindstrand USA'];
const qTxt=q=>{const D=MT.docs[q.d]||{};return D.hersteller+', '+D.dok+(D.hinweis?' ('+D.hinweis+')':'')+' – '+q.rev+', '+q.datum+', S. '+q.seite+', '+q.tab};
const T=s=>window.BWT?BWT(s):s;
function tplOn(S){return S.fleetTpl==='blaser'}
function draw(){const el=$('#pb-list');if(!el)return;const S=getS(),H=(S.hot&&S.hot.custom)||[],G=(S.gas&&S.gas.balloons)||[],def=S.lift&&S.lift.ball,gdef=S.gas&&S.gas.ball,me=window.__ME||{};
  const row=(b,own,i)=>{const cyl=Object.keys(b.cyl||{}).filter(k=>+b.cyl[k]).map(k=>b.cyl[k]+'× '+((CYL[k]||{}).n||k)).join(', ');
    return'<div class="psrow'+(def===b.id?' fav':'')+'"><button type="button" class="psfav" data-pbdef="'+esc(b.id)+'" title="Standardballon" aria-pressed="'+(def===b.id)+'">'+(def===b.id?'★':'☆')+'</button><div class="psn"><b>'+(b.reg?esc(b.reg)+' · ':'')+esc(b.id)+'</b>'+(own?'':' <span class="pstag">Vorlage</span>')+'<br><span class="note">'+m3(b.vol)+' · max. '+kg(b.mtow)+' · Hülle '+kg(b.env)+' · Korb '+kg(b.bask)+' · Brenner '+kg(b.burn)+(cyl?' · '+esc(cyl):'')+(b.o2?' · O₂':'')+'</span></div>'+
      (own?'<button type="button" class="sec" data-pbed="'+i+'">ändern</button><button type="button" class="sec" data-pbdel="'+i+'" aria-label="löschen">×</button>':'<button type="button" class="sec" data-pbcopy="'+esc(b.id)+'">als eigenen kopieren</button>')+'</div>'};
  el.innerHTML='<h3>Heissluft</h3><div class="pstab">'+(tplOn(S)?TPL.map(b=>row(Object.assign({},b,(S.hot&&S.hot.fleet||{})[b.id]||{}),false)).join(''):'')+H.map((b,i)=>row(b,true,i)).join('')+'</div>'+
    (!H.length&&!tplOn(S)?'<p class="note">Noch kein Ballon – bis dahin rechnet die App mit Beispielwerten.</p>':'')+
    '<p><button type="button" data-pbadd="hot">+ Heissluftballon</button></p>'+
    '<h3>Gasballon</h3><div class="pstab">'+G.map((b,i)=>'<div class="psrow'+(gdef===b.id?' fav':'')+'"><button type="button" class="psfav" data-pbgdef="'+esc(b.id)+'" title="Standard-Gasballon">'+(gdef===b.id?'★':'☆')+'</button><div class="psn"><b>'+(b.reg?esc(b.reg)+' · ':'')+esc(b.id)+'</b><br><span class="note">'+m3(b.volume)+' · Leermasse '+kg(b.tot)+' · max. '+kg(b.mtow)+'</span></div><button type="button" class="sec" data-pbged="'+i+'">ändern</button><button type="button" class="sec" data-pbgdel="'+i+'" aria-label="löschen">×</button></div>').join('')+'</div>'+
    '<p><button type="button" data-pbadd="gas">+ Gasballon</button></p>'+
    ((me.team||me.admin)&&!tplOn(S)?'<p><button type="button" class="sec" id="pb-tpl">Vorlage «Blaser Ballooning Team» einblenden</button></p>':'')+
    '<p class="note">'+NOTE+'</p>'}
let ED=null;
function form(kind,b,idx){ED={kind,idx,orig:b?b.id:null};const f=$('#pb-form');f.hidden=false;b=b||{};
  if(kind==='gas'){f.innerHTML='<h3>'+(ED.orig?'Gasballon ändern':'Neuer Gasballon')+'</h3><div class="pf"><label>Kennung<input type="text" id="pb-reg" maxlength="20" autocapitalize="characters" value="'+esc(b.reg||'')+'"></label><label>Name / Typ<input type="text" id="pb-n" maxlength="60" value="'+esc(b.id||'')+'"></label>'+
    '<label>Volumen ('+(U?U.unit('vol'):'m³')+')<input type="text" inputmode="decimal" id="pb-vol" value="'+inU('vol',b.volume)+'"></label><label>Leermasse Ballon-System ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-tot" value="'+inU('mass',b.tot)+'"></label><label>max. Abflugmasse ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-mtow" value="'+inU('mass',b.mtow)+'"></label></div>'+
    '<p><button type="button" id="pb-ok">Speichern</button> <button type="button" class="sec" id="pb-x">Abbrechen</button> <span class="note" id="pb-m"></span></p><p class="note">'+NOTE+'</p>'}
  else{const cy=b.cyl||{};ED.tpl=b.tpl||null;f.innerHTML='<h3>'+(ED.orig?'Heissluftballon ändern':'Neuer Heissluftballon')+'</h3><div class="pf"><label>Vorlage<select id="pb-tplsel"><option value="">eigene Werte</option>'+(tplOn(getS())?'<option value="blaser">Blaser Ballooning Team</option>':'')+MK.filter(m=>MT.hull.some(h=>h.mk===m)).map(m=>'<option value="mk:'+esc(m)+'">'+esc(m==='Lindstrand USA'?'Lindstrand USA (FAA)':m==='Lindstrand UK'?'Lindstrand UK (EASA)':m)+'</option>').join('')+'</select></label>'+
    '<label id="pb-typl" hidden>Typ<select id="pb-typ"></select></label><label id="pb-korbl" hidden>Korb<select id="pb-korb"></select></label><label id="pb-lkl" hidden>Korb (Vorschlag)<select id="pb-lk"></select></label><label id="pb-lbl" hidden>Brenner (Vorschlag)<select id="pb-lb"></select></label></div><div id="pb-lsrc" class="note" hidden></div><div id="pb-src" class="note"'+(b.tpl?'':' hidden')+'>'+(b.tpl?srcHtml(b.tpl):'')+'</div>'+
    '<div class="pf"><label>Kennung<input type="text" id="pb-reg" maxlength="20" autocapitalize="characters" value="'+esc(b.reg||'')+'"></label><label>Name / Typ<input type="text" id="pb-n" maxlength="60" value="'+esc(b.id||'')+'"></label><label>Hüllenvolumen ('+(U?U.unit('vol'):'m³')+')<input type="text" inputmode="decimal" id="pb-vol" value="'+inU('vol',b.vol)+'"></label>'+
    '<label>max. Abflugmasse ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-mtow" value="'+inU('mass',b.mtow)+'"><span class="note un-bad" id="pb-limw"></span></label><label>Hülle ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-env" value="'+inU('mass',b.env)+'"></label>'+
    '<label>Korb ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-bask" value="'+inU('mass',b.bask)+'"></label><label>Brenner ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-burn" value="'+inU('mass',b.burn)+'"></label>'+
    '<label>Kleinmaterial ('+(U?U.unit('mass'):'kg')+')<input type="text" inputmode="decimal" id="pb-misc" value="'+inU('mass',b.misc!=null?b.misc:10)+'"></label></div>'+
    '<h4>Flaschen an Bord (Standard)</h4><div class="pf">'+Object.keys(CYL).map(k=>'<label>'+esc(CYL[k].n)+'<input type="number" min="0" max="12" step="1" data-pbcyl="'+k+'" value="'+(+cy[k]||0)+'"></label>').join('')+'</div>'+
    '<label class="sw"><input type="checkbox" id="pb-o2"'+(b.o2?' checked':'')+'><span>Sauerstoff an Bord (Standard)</span></label><label class="sw"><input type="checkbox" id="pb-def"><span><b>Standardballon</b></span></label>'+
    '<p><button type="button" id="pb-ok">Speichern</button> <button type="button" class="sec" id="pb-x">Abbrechen</button> <span class="note" id="pb-m"></span></p><p class="note">'+NOTE+'</p>'}
  f.scrollIntoView({behavior:'smooth',block:'start'})}
/* Herstellervorlage anwenden: Volumen und Höchstmasse füllen (überschreibbar); Leermasse nur als Richtwert anzeigen */
function srcHtml(t){return '<p><b>'+esc(T('Quelle'))+':</b> '+esc(t.src)+(t.lmaxSrc?'<br>'+esc(t.lmaxSrc):'')+'</p>'+(t.leer?'<p>'+esc(T('Leermasse laut Handbuch (Richtwert, ohne Flaschen)'))+': <b>'+esc(t.leer)+'</b> – '+esc(T('massgebend sind eigene Wägung bzw. Wägebericht'))+'</p>':'')+(t.vhint?'<p>'+esc(t.vhint)+'</p>':'')+((t.mintom||t.mlm)?'<p>'+esc(t.mintom?T('Mindest-Abflugmasse'):T('Mindestlandemasse'))+': '+kg(t.mintom||t.mlm)+'</p>':'')+'<p><b>'+esc(T(NOTE))+'</b></p>'}
function useMaker(){const h=MT.hull.find(x=>x.id===($('#pb-typ')||{}).value);if(!h)return;const kS=$('#pb-korb'),k=(h.korb||[]).find(x=>x.k===(kS&&kS.value));
  const lim=k&&k.lmax!=null?Math.min(k.lmax,h.mtom||Infinity):h.mtom,v=(id,u,x)=>{const e=$(id);if(e&&x!=null)e.value=inU(u,x)};
  const ve=$('#pb-vol');if(h.vol!=null){v('#pb-vol','vol',h.vol);ED.fv=ve.value}else if(ve&&ED.fv!=null&&ve.value===ED.fv){ve.value='';ED.fv=null}if(lim!=null&&isFinite(lim))v('#pb-mtow','mass',lim);const n=$('#pb-n');if(n&&!n.value.trim())n.value=h.typ;
  const t={id:h.id,n:h.n,mtom:h.mtom,src:qTxt(h.q)};if(k&&k.lmax!=null&&(h.mtom==null||lim<h.mtom)){t.lim=lim;t.lmaxSrc=T('Korb')+' '+k.k+': '+qTxt(k.q)}if(h.mlm)t.mlm=h.mlm;if(h.mintom){t.mintom=h.mintom}
  const kb=k&&(MT.korb||[]).find(x=>x.id==='um39-'+k.k);if(kb)t.korb={k:k.k,leer:kb.leer,maxLoad:kb.maxLoad,occ:kb.occ,src:qTxt(kb.qL)};
  if(k)t.leer=k.pv!=null?kg(k.pv)+' ('+T('Korb')+' '+k.k+')':k.pvVon!=null?kg(k.pvVon)+' – '+kg(k.pvBis)+' ('+T('Korb')+' '+k.k+')':null;
  if(h.mtomFehlt&&!k)t.vhint=T('Korb wählen: die Grenze ist die Lmax der Kombination');else if(h.vol==null)t.vhint=h.volVon!=null?T('Volumen laut Datenmatrix')+' '+m3(h.volVon)+' – '+m3(h.volBis)+': '+T('eigenes Volumen eintragen'):T('Volumen im Dokument nicht belegt')+(h.fehlt?' ('+h.fehlt+')':'');
  ED.tpl=t;const s=$('#pb-src');s.hidden=false;s.innerHTML=srcHtml(t);chkLim()}
/* Kennung (z. B. Luftfahrzeug-Kennzeichen): nur Buchstaben, Ziffern und Bindestrich, gross */
function regOf(){const e=$('#pb-reg');return e?e.value.toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,20):''}
/* Lindstrand UK: Korb- und Brennergewichte (Handbuch Table 2/3, indikativ) als Vorschlag in die Felder; nur passende Hüllengrössen */
function lduk(h){const kl=$('#pb-lkl'),bl=$('#pb-lbl'),sr=$('#pb-lsrc');if(!kl)return;const ok=!!(h&&h.mk==='Lindstrand UK'&&h.orig&&h.orig.ft3);kl.hidden=bl.hidden=sr.hidden=!ok;if(!ok)return;
  const kf=h.orig.ft3/1000,fit=x=>!x.huelleKft3||(kf>=x.huelleKft3[0]&&kf<=x.huelleKft3[1]),o=L=>'<option value="">–</option>'+L.filter(x=>x.mk==='Lindstrand UK'&&fit(x)).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.typ)+' · '+kg(x.leer)+'</option>').join('');
  $('#pb-lk').innerHTML=o(MT.korb||[]);$('#pb-lb').innerHTML=o(MT.brenner||[]);sr.textContent=''}
function ldukPick(sel,field){const L=sel.id==='pb-lk'?(MT.korb||[]):(MT.brenner||[]),x=L.find(y=>y.id===sel.value),f=$(field),sr=$('#pb-lsrc');if(!x||!f)return;
  f.value=inU('mass',x.leer);sr.hidden=false;sr.textContent=T('Vorschlag laut Handbuch (indikativ), bitte mit Wägebericht prüfen')+': '+qTxt(x.q)}
/* Warnung direkt am Feld: Höchstmasse über der Herstellerangabe */
function chkLim(){const m=$('#pb-limw'),t=ED&&ED.tpl;if(!m)return;const v=fromU('mass',($('#pb-mtow')||{}).value),lim=t&&Math.min(t.lim||Infinity,t.mtom||Infinity);m.textContent=t&&v>lim+0.5?T('Höher als die Höchstmasse laut Hersteller')+' ('+kg(lim)+').':''}
function fill(t){const v=(id,k,x)=>{const e=$(id);if(e)e.value=inU(k,x)};v('#pb-vol','vol',t.vol);v('#pb-mtow','mass',t.mtow);v('#pb-env','mass',t.env);v('#pb-bask','mass',t.bask);v('#pb-burn','mass',t.burn);v('#pb-misc','mass',t.misc);
  document.querySelectorAll('[data-pbcyl]').forEach(i=>{i.value=+(t.cyl||{})[i.dataset.pbcyl]||0});const o=$('#pb-o2');if(o)o.checked=!!t.o2;const n=$('#pb-n');if(n&&!n.value)n.value=t.id+' (eigen)'}
document.addEventListener('change',e=>{const t=e.target;if(!t)return;
  if(t.id==='pb-tplsel'){const v=t.value,tl=$('#pb-typl'),kl=$('#pb-korbl');kl.hidden=true;lduk(null);
    if(v.startsWith('mk:')){const L=MT.hull.filter(h=>h.mk===v.slice(3));$('#pb-typ').innerHTML='<option value="">–</option>'+L.map(h=>'<option value="'+esc(h.id)+'">'+esc(h.typ)+'</option>').join('');tl.hidden=false}
    else if(v==='blaser'){$('#pb-typ').innerHTML='<option value="">–</option>'+TPL.map(b=>'<option value="bl:'+esc(b.id)+'">'+esc(b.id)+'</option>').join('');tl.hidden=false}
    else{tl.hidden=true;ED.tpl=null;$('#pb-src').hidden=true;chkLim()}return}
  if(t.id==='pb-typ'){const v=t.value;lduk(null);if(v.startsWith('bl:')){const x=TPL.find(b=>b.id===v.slice(3));if(x)fill(x);ED.tpl=null;$('#pb-src').hidden=true;return}
    const h=MT.hull.find(x=>x.id===v),kl=$('#pb-korbl');lduk(h);if(h&&h.korb&&h.korb.length){$('#pb-korb').innerHTML='<option value="">–</option>'+h.korb.map(k=>'<option>'+esc(k.k)+'</option>').join('');kl.hidden=false}else kl.hidden=true;useMaker();return}
  if(t.id==='pb-korb'){useMaker();return}
  if(t.id==='pb-lk'){ldukPick(t,'#pb-bask');return}if(t.id==='pb-lb'){ldukPick(t,'#pb-burn');return}});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='pb-mtow')chkLim()});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;let b;const S=getS();S.hot=S.hot||{};S.lift=S.lift||{};S.gas=S.gas||{};
  if((b=t.closest('[data-pbadd]'))){form(b.dataset.pbadd,null);return}
  if((b=t.closest('[data-pbed]'))){form('hot',(S.hot.custom||[])[+b.dataset.pbed],+b.dataset.pbed);return}
  if((b=t.closest('[data-pbged]'))){form('gas',(S.gas.balloons||[])[+b.dataset.pbged],+b.dataset.pbged);return}
  if((b=t.closest('[data-pbcopy]'))){const x=TPL.find(y=>y.id===b.dataset.pbcopy);form('hot',null);if(x){fill(Object.assign({},x,(S.hot.fleet||{})[x.id]||{}));if(x.tpl){ED.tpl=Object.assign({},x.tpl,{n:'Blaser Ballooning Team: '+(x.lbl||x.id)});ED.korb=x.korb;const s=$('#pb-src');s.hidden=false;s.innerHTML=srcHtml(ED.tpl);chkLim()}}return}
  if((b=t.closest('[data-pbdel]'))){const L=S.hot.custom||[],x=L[+b.dataset.pbdel];if(x&&confirm((window.BWT?BWT('Löschen'):'Löschen')+': «'+x.id+'»?')){L.splice(+b.dataset.pbdel,1);S.hot.custom=L;if(S.lift.ball===x.id)delete S.lift.ball;put(S)}return}
  if((b=t.closest('[data-pbgdel]'))){const L=S.gas.balloons||[],x=L[+b.dataset.pbgdel];if(x&&confirm((window.BWT?BWT('Löschen'):'Löschen')+': «'+x.id+'»?')){L.splice(+b.dataset.pbgdel,1);S.gas.balloons=L;put(S)}return}
  if((b=t.closest('[data-pbdef]'))){S.lift.ball=b.dataset.pbdef;S.hot.ball=b.dataset.pbdef;put(S);return}
  if((b=t.closest('[data-pbgdef]'))){S.gas.ball=b.dataset.pbgdef;put(S);return}
  if((b=t.closest('#pb-tpl'))){S.fleetTpl='blaser';put(S);return}
  if((b=t.closest('#pb-x'))){$('#pb-form').hidden=true;ED=null;return}
  if((b=t.closest('#pb-ok'))&&ED){const n=$('#pb-n').value.trim(),m=$('#pb-m');if(!n){m.textContent='Bitte einen Namen angeben.';return}
    if(ED.kind==='gas'){const vol=fromU('vol',$('#pb-vol').value),tot=fromU('mass',$('#pb-tot').value),mtow=fromU('mass',$('#pb-mtow').value);if(!(vol>50)||!(tot>0)||!(mtow>tot)){m.textContent='Bitte Volumen, Leermasse und max. Abflugmasse (grösser als die Leermasse) angeben.';return}
      const L=S.gas.balloons||[];if(L.some((x,i)=>x.id===n&&i!==ED.idx)){m.textContent='Diesen Namen gibt es schon.';return}const o={id:n,volume:Math.round(vol),tot:Math.round(tot),mtow:Math.round(mtow)},rg=regOf();if(rg)o.reg=rg;if(ED.idx!=null)L[ED.idx]=o;else L.push(o);S.gas.balloons=L.slice(0,MAX);if(!S.gas.ball||/^Gasballon \d+ m³$/.test(S.gas.ball)||!L.some(x=>x.id===S.gas.ball))S.gas.ball=n;put(S)}
    else{const g=k=>fromU(k==='vol'?'vol':'mass',$('#pb-'+k).value),rg=regOf(),o={id:n,vol:g('vol'),mtow:g('mtow'),env:g('env'),bask:g('bask'),burn:g('burn'),misc:g('misc'),cyl:{},o2:$('#pb-o2').checked,src:ED.tpl?ED.tpl.n:'eigene Werte'};if(ED.tpl){const t=ED.tpl;o.tpl={id:t.id,n:t.n,mtom:t.mtom,src:t.src};for(const k of['lim','mlm','mintom','lmaxSrc','korb','rmtom'])if(t[k]!=null)o.tpl[k]=t[k];if(t.korb&&t.korb.k)o.korb=t.korb.k}if(rg)o.reg=rg;
      if(!(o.vol>200)||!(o.mtow>0)||[o.env,o.bask,o.burn].some(x=>!(x>=0))){m.textContent='Bitte Volumen, max. Abflugmasse, Hülle, Korb und Brenner angeben.';return}
      for(const k of['vol','mtow','env','bask','burn','misc'])o[k]=o[k]==null?null:Math.round(o[k]*10)/10;document.querySelectorAll('[data-pbcyl]').forEach(i=>{const c=Math.max(0,Math.min(12,+i.value||0));if(c)o.cyl[i.dataset.pbcyl]=c});
      if(!Object.keys(o.cyl).length)o.cyl={WK:2};const L=S.hot.custom||[];if(L.some((x,i)=>x.id===n&&i!==ED.idx)||TPL.some(x=>x.id===n&&tplOn(S))){m.textContent='Diesen Namen gibt es schon.';return}
      if(ED.idx!=null){const old=L[ED.idx];L[ED.idx]=o;if(old&&S.lift.ball===old.id)S.lift.ball=S.hot.ball=n}else L.push(o);S.hot.custom=L.slice(0,MAX);const known=id=>L.some(x=>x.id===id)||(tplOn(S)&&TPL.some(x=>x.id===id));if($('#pb-def').checked||!S.lift.ball||!known(S.lift.ball)){S.lift.ball=n;S.hot.ball=n}put(S)}
    $('#pb-form').hidden=true;ED=null}});
window.BWPB={draw};draw();
})();
