/* Spalten der Ergebnis-Ranglisten frei anpassen (Wunsch David 15.12.2026, 14:52): «Die Top 12 oder generell die Ergebnisse sind eine Tabelle.
   Spalten frei anpassen – Reihenfolge, Breite; Strecke und Dauer als zweite und dritte, alle Spalten auf das Minimum reduziert.»
   Standard: # · Strecke · Dauer · Go/No-Go · Start · Landegebiet · Luftraum · Gas/Ballast (· km/kg). Breite nach Inhalt; nur Kurzgrund und Landegebiet
   brechen um. Zahnrad «Spalten»: ein/aus («#» und «Go/No-Go» bleiben), Reihenfolge per Ziehen oder ↑/↓, Breite per Ziehen am Spaltenrand (Maus und Touch),
   «Standard wiederherstellen». Gespeichert einmal für alle Reiter in den Einstellungen (SET.cols.all, mit dem Konto auf jedem Gerät). Nur Ansicht – rechnet nichts.
   Zusatzspalten (Wunsch David 16.12.2026, 07:12): Spalten mit off:1 sind standardmässig ausgeblendet (Startplatz, Landung, max. Höhe …); eingeblendet
   steht in SET.cols.all.h[k]=0, ausgeblendet h[k]=1 bzw. bei off-Spalten kein Eintrag. Alte Einstellungen ohne diese Schlüssel: neue Spalten bleiben aus
   und hängen sich hinter ihren Vorgänger. «Fertig», Klick daneben und Esc schliessen das Bedienfeld. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const T=s=>window.BWT?window.BWT(s):s;
const BW=()=>window.BW||{},SET=()=>BW().SET||{};
const LOCK={go:1};/* nicht ausblendbar (dazu «#», das immer vorne steht) */
const MINW=28,MAXW=600;
let DEF={};/* Standardspalten je Reiter (Schlüssel in Reihenfolge), aus dem letzten Aufbau */
const NAMES={};/* Spaltenköpfe je Reiter und Schlüssel */
const OFF={};/* standardmässig ausgeblendete Spalten je Reiter */
const hid=(tab,k,h)=>!LOCK[k]&&(h[k]!=null?!!h[k]:!!(OFF[tab]&&OFF[tab][k]));
const OPEN={};/* Zahnrad offen je Reiter */
/* Eine Einstellung für alle Reiter (Wunsch David 16.12.2026, 07:27): SET.cols.all = {o,h,w,t}. Reiter-eigene Spalten (Eco km/kg, Gas-Zusatzspalten …)
   stehen nur dort, behalten aber ihren Platz in der gemeinsamen Reihenfolge. Alte Einstellungen je Reiter (SET.cols.alpen, .weit …) werden einmalig
   übernommen – die zuletzt geänderte gewinnt (Zeitstempel t, sonst die zuletzt gespeicherte). */
const KEY='all';
function migrate(S){const C=S.cols;if(!C||typeof C!=='object'||C[KEY])return;const old=Object.keys(C).filter(k=>C[k]&&typeof C[k]==='object');if(!old.length)return;
  let best=null;for(const k of old)if(!best||(+C[k].t||0)>=(+C[best].t||0))best=k;const c=C[best];for(const k of old)delete C[k];C[KEY]=c;try{BW().saveSet()}catch(e){}}
function cfg(){const S=SET();migrate(S);const c=S.cols&&S.cols[KEY];return c&&typeof c==='object'?c:{}}
function save(tab,c){const S=SET();if(!S.cols||typeof S.cols!=='object')S.cols={};
  if(!c||(!(c.o&&c.o.length)&&!Object.keys(c.h||{}).length&&!Object.keys(c.w||{}).length))delete S.cols[KEY];else{c.t=Date.now();S.cols[KEY]=c}
  try{BW().saveSet()}catch(e){}}
/* alle bekannten Schlüssel aller Reiter in Standardfolge (Reiter-eigene hinter ihrem Vorgänger) */
function allKeys(){const out=[];for(const t in DEF){const ks=DEF[t];ks.forEach((k,i)=>{if(out.includes(k))return;const prev=ks.slice(0,i).reverse().find(x=>out.includes(x));out.splice(prev?out.indexOf(prev)+1:out.length,0,k)})}return out}
/* Reihenfolge eines Reiters in die gemeinsame einfügen: übrige Schlüssel bleiben hinter ihrem bisherigen Vorgänger */
function mergeO(o){const prev=order(null,allKeys()),out=o.slice();prev.forEach((k,i)=>{if(out.includes(k))return;const p=prev.slice(0,i).reverse().find(x=>out.includes(x));out.splice(p?out.indexOf(p)+1:0,0,k)});return out}
/* Reihenfolge: gespeicherte zuerst (nur bekannte Schlüssel), neue Spalten an ihrer Standardstelle */
function order(tab,keys){const o=(cfg(tab).o||[]).filter(k=>keys.includes(k)),out=o.slice();
  keys.forEach((k,i)=>{if(out.includes(k))return;const prev=keys.slice(0,i).reverse().find(x=>out.includes(x));out.splice(prev?out.indexOf(prev)+1:0,0,k)});return out}
/* Spalten anordnen: [{k,h,f,wrap,fix}] → in Nutzer-Reihenfolge, mit hide und w */
function arrange(tab,cols){const keys=cols.map(c=>c.k);DEF[tab]=keys;NAMES[tab]=Object.fromEntries(cols.map(c=>[c.k,c.h]));OFF[tab]=Object.fromEntries(cols.filter(c=>c.off).map(c=>[c.k,1]));const c=cfg(tab),h=c.h||{},w=c.w||{};
  return order(tab,keys).map(k=>{const x=cols.find(y=>y.k===k);return Object.assign({},x,{hide:hid(tab,k,h),w:+w[k]>0?Math.max(MINW,Math.min(MAXW,+w[k])):0})})}
/* Zellen: Klasse c-<k>, Inhalt in .cc (dort sitzt eine gewählte Breite) */
const cls=c=>'c-'+c.k+(c.wrap?' cw':'')+(c.w?' cwf':'');
const st=c=>c.w?' style="width:'+c.w+'px"':'';
function th(tab,c){return'<th class="'+cls(c)+'" data-col="'+c.k+'"'+(c.hide?' hidden':'')+'><div class="cc"'+st(c)+'>'+esc(T(c.h))+'</div><span class="colrz" data-colrz="'+c.k+'" title="'+esc(T('Breite ziehen'))+'" aria-hidden="true"></span></th>'}
function td(c,html){return'<td class="'+cls(c)+'" data-col="'+c.k+'" data-h="'+esc(T(c.h))+'"'+(c.hide?' hidden':'')+'><div class="cc"'+st(c)+'>'+html+'</div></td>'}
function gear(tab){return'<button type="button" class="colgear" data-colgear="'+esc(tab)+'" aria-expanded="'+(!!OPEN[tab])+'" title="'+esc(T('Spalten anpassen'))+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><span>'+esc(T('Spalten'))+'</span></button>'}
/* Bedienfeld unter dem Titel */
function panel(tab){const keys=DEF[tab]||[],c=cfg(tab),h=c.h||{},w=c.w||{},o=order(tab,keys),N=NAMES[tab]||{};
  return'<div class="colpan" data-colpan="'+esc(tab)+'"><div class="note">'+esc(T('Ziehen am Griff oder ↑/↓ ordnet um, Haken blendet ein/aus. Breite: am rechten Rand eines Spaltenkopfs ziehen.'))+'</div><ul class="collist">'+
    o.map((k,i)=>'<li data-colk="'+k+'"><span class="colgrip" data-colgrip="'+k+'" title="'+esc(T('Ziehen zum Umordnen'))+'" aria-hidden="true">⠿</span><label><input type="checkbox" data-colvis="'+k+'"'+(hid(tab,k,h)?'':' checked')+(LOCK[k]?' disabled title="'+esc(T('nicht ausblendbar'))+'"':'')+'> '+esc(T(N[k]||k))+'</label>'+
      (+w[k]>0?'<button type="button" class="lnk colwx" data-colwauto="'+k+'" title="'+esc(T('Breite wieder nach Inhalt'))+'">'+Math.round(+w[k])+' px ×</button>':'')+
      '<span class="colmv"><button type="button" data-colmv="'+k+'" data-d="-1" aria-label="'+esc(T('nach vorne'))+'"'+(i?'':' disabled')+'>↑</button><button type="button" data-colmv="'+k+'" data-d="1" aria-label="'+esc(T('nach hinten'))+'"'+(i<o.length-1?'':' disabled')+'>↓</button></span></li>').join('')+
    '</ul><div class="row"><button type="button" class="sec" data-colreset="'+esc(tab)+'">'+esc(T('Standard wiederherstellen'))+'</button><button type="button" data-coldone="'+esc(tab)+'">'+esc(T('Fertig'))+'</button></div></div>'}
const panelIf=tab=>OPEN[tab]?panel(tab):'';
/* in der Seite nachführen, ohne neu zu rechnen: Zellen umordnen, aus-/einblenden, Breiten setzen */
function tables(tab){return[...document.querySelectorAll('table.top10[data-coltab="'+tab+'"]')]}
function applyDom(tab){const keys=DEF[tab];if(!keys)return;const o=order(tab,keys),c=cfg(tab),h=c.h||{},w=c.w||{};
  for(const t of tables(tab)){for(const tr of t.querySelectorAll('tr')){const cells=[...tr.children].filter(x=>x.dataset&&x.dataset.col);if(!cells.length)continue;
      for(const k of o){const x=cells.find(y=>y.dataset.col===k);if(x){tr.appendChild(x);x.hidden=hid(tab,k,h);const cc=x.querySelector('.cc'),wv=+w[k]>0?Math.max(MINW,Math.min(MAXW,+w[k])):0;
          x.classList.toggle('cwf',!!wv);if(cc)cc.style.width=wv?wv+'px':''}}}}
  for(const p of document.querySelectorAll('.colpan[data-colpan="'+tab+'"]'))p.outerHTML=panel(tab)}
const applyAll=()=>{for(const t in DEF)applyDom(t)};
function upd(tab,fn){const c=JSON.parse(JSON.stringify(cfg(tab)));c.h=c.h||{};c.w=c.w||{};fn(c);for(const k in LOCK)delete c.h[k];save(tab,c);applyAll()}
function move(tab,k,d){upd(tab,c=>{const o=order(tab,DEF[tab]||[]),i=o.indexOf(k),j=i+d;if(i<0||j<0||j>=o.length)return;o.splice(i,1);o.splice(j,0,k);c.o=mergeO(o)})}
function moveTo(tab,k,j){upd(tab,c=>{const o=order(tab,DEF[tab]||[]),i=o.indexOf(k);if(i<0)return;o.splice(i,1);o.splice(Math.max(0,Math.min(o.length,j)),0,k);c.o=mergeO(o)})}
function reset(tab){save(tab,null);applyAll()}
/* Bedienfeld öffnen/schliessen – schliessen entfernt jedes Bedienfeld des Reiters in der Seite (auch eines, das nach einem Neuzeichnen ohne Tabelle übrig blieb) */
function setOpen(tab,on){OPEN[tab]=!!on;
  for(const b of document.querySelectorAll('.colgear[data-colgear="'+tab+'"]'))b.setAttribute('aria-expanded',String(!!on));
  if(!on){for(const p of document.querySelectorAll('.colpan[data-colpan="'+tab+'"]'))p.remove();return}
  for(const tb of tables(tab)){const card=tb.closest('.top10c');if(!card||card.querySelector('.colpan'))continue;const h=card.querySelector('h2');if(h)h.insertAdjacentHTML('afterend',panel(tab))}
  const p=document.querySelector('.colpan[data-colpan="'+tab+'"] input');if(p)try{p.focus({preventScroll:true})}catch(x){}}
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;for(const k in OPEN)if(OPEN[k]){setOpen(k,false);const g=document.querySelector('.colgear[data-colgear="'+k+'"]');if(g&&g.offsetParent)try{g.focus({preventScroll:true})}catch(x){}}});
document.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;
  const dn=t.closest('[data-coldone]');if(dn){e.preventDefault();setOpen(dn.dataset.coldone,false);return}
  const g=t.closest('[data-colgear]');if(g){e.preventDefault();setOpen(g.dataset.colgear,!OPEN[g.dataset.colgear]);return}
  /* Klick daneben (nicht im Bedienfeld, nicht auf dem Zahnrad) schliesst */
  if(!t.closest('.colpan')&&t.isConnected&&Date.now()-DEND>400)for(const k in OPEN)if(OPEN[k])setOpen(k,false);
  const mv=t.closest('[data-colmv]');if(mv){e.preventDefault();const p=mv.closest('[data-colpan]');move(p.dataset.colpan,mv.dataset.colmv,+mv.dataset.d);
    const b=document.querySelector('.colpan[data-colpan="'+p.dataset.colpan+'"] [data-colmv="'+mv.dataset.colmv+'"][data-d="'+mv.dataset.d+'"]');if(b&&!b.disabled)try{b.focus({preventScroll:true})}catch(x){}return}
  const wa=t.closest('[data-colwauto]');if(wa){e.preventDefault();const p=wa.closest('[data-colpan]');upd(p.dataset.colpan,c=>{delete c.w[wa.dataset.colwauto]});return}
  const rs=t.closest('[data-colreset]');if(rs){e.preventDefault();reset(rs.dataset.colreset);return}});
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||t.dataset.colvis==null)return;const p=t.closest('[data-colpan]'),k=t.dataset.colvis;if(!p||LOCK[k]){if(LOCK[k])t.checked=true;return}
  const tab=p.dataset.colpan,off=!!(OFF[tab]&&OFF[tab][k]);upd(tab,c=>{if(t.checked){if(off)c.h[k]=0;else delete c.h[k]}else{if(off)delete c.h[k];else c.h[k]=1}})});
/* Ziehen: Spaltenrand (Breite) und Griff im Bedienfeld (Reihenfolge) – Zeigerereignisse, also Maus und Finger */
let DR=null,DEND=0;/* DEND: Ende des letzten Ziehens – der Klick danach schliesst das Bedienfeld nicht */
document.addEventListener('pointerdown',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;
  const rz=t.closest('.colrz');if(rz){const th=rz.closest('th'),tb=rz.closest('table.top10');if(!th||!tb)return;e.preventDefault();e.stopPropagation();
    const cc=th.querySelector('.cc'),w0=(cc?cc.getBoundingClientRect().width:th.getBoundingClientRect().width);DR={k:'w',tab:tb.dataset.coltab,col:rz.dataset.colrz,x0:e.clientX,w0,w:w0,tb};try{rz.setPointerCapture(e.pointerId)}catch(x){}document.body.classList.add('colrzing');return}
  const gr=t.closest('[data-colgrip]');if(gr){const li=gr.closest('li'),ul=gr.closest('ul');if(!li||!ul)return;e.preventDefault();DR={k:'o',tab:gr.closest('[data-colpan]').dataset.colpan,col:gr.dataset.colgrip,ul,li};li.classList.add('coldrag');try{gr.setPointerCapture(e.pointerId)}catch(x){}}},true);
document.addEventListener('pointermove',e=>{if(!DR)return;e.preventDefault();
  if(DR.k==='w'){DR.w=Math.max(MINW,Math.min(MAXW,DR.w0+e.clientX-DR.x0));for(const x of DR.tb.querySelectorAll('[data-col="'+DR.col+'"]')){x.classList.add('cwf');const cc=x.querySelector('.cc');if(cc)cc.style.width=Math.round(DR.w)+'px'}}
  else{const L=[...DR.ul.children],y=e.clientY;let j=L.length;for(let i=0;i<L.length;i++){const r=L[i].getBoundingClientRect();if(y<r.top+r.height/2){j=i;break}}
    /* j = Einfügestelle vor Eintrag j (L.length = ans Ende) */
    L.forEach((li,i)=>{li.classList.toggle('coltgt',i===j);li.classList.toggle('coltgte',j===L.length&&i===L.length-1)});DR.j=j}},{passive:false});
function endDrag(){if(!DR)return;const d=DR;DR=null;DEND=Date.now();document.body.classList.remove('colrzing');
  if(d.k==='w'){if(Math.abs(d.w-d.w0)>=2)upd(d.tab,c=>{c.w[d.col]=Math.round(d.w)})}
  else{d.li.classList.remove('coldrag');[...d.ul.children].forEach(li=>li.classList.remove('coltgt','coltgte'));if(d.j!=null){const L=[...d.ul.children].map(li=>li.dataset.colk),i=L.indexOf(d.col),j=d.j>i?d.j-1:d.j;if(j!==i)moveTo(d.tab,d.col,j)}}}
document.addEventListener('pointerup',endDrag,true);document.addEventListener('pointercancel',endDrag,true);
window.BWCOL={allKeys,migrate,arrange,th,td,gear,panelIf,applyDom,cfg,order,reset,move,moveTo,setOpen,DEF,LOCK,OPEN,OFF};
})();
