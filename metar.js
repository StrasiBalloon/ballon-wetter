/* Balloon Manager – METAR und TAF entlang der Fahrt (Quelle: aviationweather.gov, weltweit).
   Flugplätze bis 45 km neben der Bahn: aktuelle Meldung (METAR) und Flugplatzvorhersage (TAF) für den Zeitpunkt, an dem der Ballon vorbeikommt.
   Darstellung mit ICAO-Symbolen; jedes Symbol und jede Rohmeldung hat einen Klartext beim Antippen/Überfahren. */
(function(){
'use strict';
const W=window.BW,B=window.B;if(!W||!B)return;
const esc=s=>W.esc?W.esc(s):String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KT=1.852,SM=1.609,NEAR=45,ENDS=40;
const INT={'-':'leichter','+':'starker',VC:'in der Nähe:'},DES={MI:'flacher',BC:'Schwaden von',PR:'teilweiser',DR:'fegender',BL:'treibender',SH:'Schauer von',TS:'Gewitter mit',FZ:'gefrierender'},
  PH={DZ:'Sprühregen',RA:'Regen',SN:'Schnee',SG:'Schneegriesel',PL:'Eiskörner',GR:'Hagel',GS:'Graupel',BR:'feuchter Dunst',FG:'Nebel',FU:'Rauch',HZ:'trockener Dunst',DU:'Staub',SA:'Sand',VA:'Vulkanasche',SQ:'Böenlinie',FC:'Trichterwolke',UP:'unbekannter Niederschlag',IC:'Eisnadeln',PO:'Staubteufel',SS:'Sandsturm',DS:'Staubsturm'},
  COV={SKC:'wolkenlos',CLR:'wolkenlos',NSC:'keine bedeutsamen Wolken',NCD:'keine Wolken erkannt',CAVOK:'Sicht über 10 km, keine Wolken unter 5000 ft, kein Wetter',FEW:'gering bewölkt (1–2 Achtel)',SCT:'aufgelockert (3–4 Achtel)',BKN:'stark bewölkt (5–7 Achtel)',OVC:'bedeckt (8 Achtel)',OVX:'Himmel nicht erkennbar',VV:'Vertikalsicht'};
/* Wettergruppe in Klartext: «-SHRA» → «leichter Schauer von Regen» */
function wxText(s){if(!s)return'';return String(s).trim().split(/\s+/).map(g=>{let t=g,out=[];const m=/^(\+|-|VC)/.exec(t);if(m){out.push(INT[m[1]]);t=t.slice(m[1].length)}
    while(t.length>=2){const c=t.slice(0,2);t=t.slice(2);out.push(DES[c]||PH[c]||c)}if(g==='TS')return'Gewitter';return out.join(' ').replace('Gewitter mit Regen','Gewitter mit Regen')}).join(', ')}
const visKm=v=>v==null||v===''?null:(typeof v==='string'&&/\+/.test(v)?10:Math.min(10,(+v)*SM));
const ceilFt=c=>{let b=null;for(const x of c||[])if((x.cover==='BKN'||x.cover==='OVC'||x.cover==='OVX'||x.cover==='VV')&&x.base!=null&&(b==null||x.base<b))b=x.base;return b};
const topCov=c=>{let k=-1,r=null;for(const x of c||[]){const i=['SKC','CLR','NSC','NCD','CAVOK','FEW','SCT','BKN','OVC','OVX'].indexOf(x.cover);if(i>k){k=i;r=x.cover}}return r};
/* ---------- Symbole nach ICAO ---------- */
const S={
  okta(cov){const c={FEW:1,SCT:2,BKN:3,OVC:4,OVX:4}[cov]||0,f=c===1?'<path d="M12 12V4a8 8 0 0 1 8 8z" fill="currentColor"/>':c===2?'<path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>':c===3?'<path d="M12 12H4a8 8 0 1 0 8-8z" fill="currentColor"/>':c===4?'<circle cx="12" cy="12" r="8" fill="currentColor"/>':'';
    return'<svg class="msy" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/>'+f+(cov==='OVX'?'<path d="M6.500 6.500l11 11M17.500 6.500l-11 11" stroke="#fff" stroke-width="1.600"/>':'')+'</svg>'},
  barb(dir,kt){if(kt==null)return'';let k=Math.round(kt/5)*5,s='',y=3;if(k<3||dir==='VRB'||dir==null)return'<svg class="msy" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/>'+(k<3?'<circle cx="12" cy="12" r="1.500" fill="currentColor"/>':'')+'</svg>';
    while(k>=50){s+='<path d="M12 '+y+'l7 1.800-7 1.800z" fill="currentColor"/>';y+=4.2;k-=50}while(k>=10){s+='<path d="M12 '+y+'l7-2.400"/>';y+=2.8;k-=10}if(k>=5){if(y===3)y+=2.8;s+='<path d="M12 '+y+'l3.600-1.200"/>'}
    return'<svg class="msy" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate('+Math.round(+dir||0)+' 12 12)" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v17"/>'+s+'</g></svg>'},
  wx(s){s=String(s||'');const v=(d)=>'<svg class="msy" viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
    if(/TS/.test(s))return v('<path d="M5 5h13M8 5v15M18 5l-6 7 5 7.500m0 0-4-.8m4 .8.500-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
    if(/FG/.test(s))return v('<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>');
    if(/SN|SG/.test(s))return v('<path d="M12 5v14M6 8.500l12 7M18 8.500l-12 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
    if(/SH/.test(s))return v('<path d="M6 8h12l-6 10z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'+(/RA/.test(s)?'<circle cx="12" cy="4.500" r="2" fill="currentColor"/>':''));
    if(/RA/.test(s))return v(/\+/.test(s)?'<circle cx="12" cy="6" r="2.600" fill="currentColor"/><circle cx="7" cy="15" r="2.600" fill="currentColor"/><circle cx="17" cy="15" r="2.600" fill="currentColor"/>':/-/.test(s)?'<circle cx="12" cy="12" r="3" fill="currentColor"/>':'<circle cx="7" cy="12" r="2.800" fill="currentColor"/><circle cx="17" cy="12" r="2.800" fill="currentColor"/>');
    if(/DZ/.test(s))return v('<path d="M9 8a2.200 2.200 0 1 1 2.200 2.200c0 2-1 3.300-2.600 4M15 8a2.200 2.200 0 1 1 2.200 2.200c0 2-1 3.300-2.600 4" fill="currentColor" stroke="currentColor" stroke-width=".8"/>');
    if(/BR|HZ/.test(s))return v('<path d="M4 9h16M4 15h16" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>');
    return''}};
/* ---------- Auswertung einer Meldung oder Vorhersagegruppe ---------- */
function vals(o){const kt=o.wspd==null?null:+o.wspd,g=o.wgst==null?null:+o.wgst;return{dir:o.wdir,kt,gkt:g,w:kt==null?null:kt*KT,g:g==null?null:g*KT,vis:visKm(o.visib),wx:o.wxString||'',clouds:o.clouds||[],ceil:ceilFt(o.clouds),cov:topCov(o.clouds),T:o.temp,Td:o.dewp}}
function judge(v,ends){const th=W.SET.th,why=[];let lv=0;const up=(l,t)=>{lv=Math.max(lv,l);why.push(t)};
  if(/TS/.test(v.wx))up(2,'Gewitter');
  if(ends){if(v.g!=null&&v.g>th.gNo||v.w!=null&&v.w>th.wNo)up(2,'Wind '+Math.round(v.w)+(v.g?'/'+Math.round(v.g):'')+' km/h');else if(v.g!=null&&v.g>th.gGo||v.w!=null&&v.w>th.wGo)up(1,'Wind '+Math.round(v.w)+(v.g?'/'+Math.round(v.g):'')+' km/h');
    if(v.vis!=null&&v.vis<th.visNo)up(2,'Sicht '+v.vis.toFixed(1)+' km');else if(v.vis!=null&&v.vis<th.visGo)up(1,'Sicht '+v.vis.toFixed(1)+' km');
    if(/FG/.test(v.wx))up(2,'Nebel');if(/\+(SH)?(RA|SN)|GR|FZ/.test(v.wx))up(2,wxText(v.wx));else if(/RA|SN|DZ|SH|GS|PL/.test(v.wx))up(1,wxText(v.wx));
    if(v.ceil!=null&&v.ceil<500)up(1,'Wolkenuntergrenze '+v.ceil+' ft über Platz')}
  else{if(/FG/.test(v.wx))up(1,'Nebel am Boden');if(v.ceil!=null&&v.ceil<1000)up(0,'tiefe Wolken, Untergrenze '+v.ceil+' ft')}
  return{lv,why}}
/* TAF: gültige Grundlage zum Zeitpunkt t (Hauptgruppe, überschrieben durch FM/BECMG) und zeitweise Gruppen (TEMPO/PROB) */
function tafAt(taf,t){if(!taf||!taf.fcsts||!taf.fcsts.length)return null;const s=t/1000;if(s<taf.validTimeFrom||s>taf.validTimeTo)return{out:true};
  const base={},extra=[];for(const f of taf.fcsts){const ch=f.fcstChange||'';if(/TEMPO|PROB/.test(ch)){if(s>=f.timeFrom&&s<f.timeTo)extra.push(f);continue}
    if(s>=(ch==='BECMG'&&f.timeBec?f.timeBec:f.timeFrom))for(const k of['wdir','wspd','wgst','visib','wxString','clouds']){const x=f[k];if(k==='wgst'&&f.wspd!=null){base.wgst=f.wgst;continue}if(x!=null&&x!==''&&!(Array.isArray(x)&&!x.length))base[k]=x;else if(k==='wxString'&&f.wspd!=null&&!ch)base.wxString=null}}
  return{base,extra}}
/* ---------- Laden ---------- */
/* Antwort des Abrufs auspacken: der Zwischenserver liefert {rawHtml:'[…]'}, andere Wege Text oder Markdown – gesucht ist die Liste der Meldungen */
const J=(t,d)=>{d=d||0;if(d>6||t==null)return[];if(Array.isArray(t))return t;
  if(typeof t==='object'){for(const k of['rawHtml','markdown','html','content','text','body','data','result'])if(t[k]!=null){const r=J(t[k],d+1);if(r.length)return r}return[]}
  const s=String(t);try{return J(JSON.parse(s),d+1)}catch(e){const i=s.indexOf('['),e2=s.lastIndexOf(']');if(i>=0&&e2>i)try{return J(JSON.parse(s.slice(i,e2+1)),d+1)}catch(_){}}return[]};
async function load(path){let a=90,b=-90,c=180,d=-180;for(const p of path){a=Math.min(a,p.lat);b=Math.max(b,p.lat);c=Math.min(c,p.lon);d=Math.max(d,p.lon)}
  const mg=0.45,k=Math.max(0.3,Math.cos((a+b)/2*Math.PI/180)),bb=[(a-mg).toFixed(2),(c-mg/k).toFixed(2),(b+mg).toFixed(2),(d+mg/k).toFixed(2)].join(','),u='https://aviationweather.gov/api/data/';
  const [m,t]=await Promise.all([W.scrape(u+'metar?bbox='+bb+'&format=json',600000,'METAR entlang der Fahrt'),W.scrape(u+'taf?bbox='+bb+'&format=json',600000,'TAF entlang der Fahrt').catch(()=>[])]);
  const M=J(m),T=J(t),st=new Map();for(const x of Array.isArray(M)?M:[])if(x&&x.icaoId&&x.lat!=null)st.set(x.icaoId,{id:x.icaoId,name:String(x.name||'').replace(/ Arpt.*| Airport.*|,.*$/,''),lat:+x.lat,lon:+x.lon,elev:x.elev,metar:x});
  for(const x of Array.isArray(T)?T:[])if(x&&x.icaoId&&x.lat!=null){const s=st.get(x.icaoId)||{id:x.icaoId,name:String(x.name||'').replace(/ Arpt.*| Airport.*|,.*$/,''),lat:+x.lat,lon:+x.lon,elev:x.elev};s.taf=x;st.set(x.icaoId,s)}
  const p0=path[0],pe=path[path.length-1],out=[];
  for(const s of st.values()){let bd=1e9,bi=0;for(let i=0;i<path.length;i++){const dd=B.dist(s.lat,s.lon,path[i].lat,path[i].lon);if(dd<bd){bd=dd;bi=i}}if(bd>NEAR)continue;
    s.km=bd;s.t=path[bi].t;s.role=B.dist(s.lat,s.lon,p0.lat,p0.lon)<=ENDS?'start':B.dist(s.lat,s.lon,pe.lat,pe.lon)<=ENDS?'land':'route';if(s.role==='start')s.t=p0.t;if(s.role==='land')s.t=pe.t;out.push(s)}
  out.sort((x,y)=>x.t-y.t||x.km-y.km);
  /* je Abschnitt die nächsten Plätze: Start und Landung je bis zu 3, unterwegs bis zu 8 */
  const pick=(r,n)=>out.filter(s=>s.role===r).sort((x,y)=>(y.taf?1:0)-(x.taf?1:0)||x.km-y.km).slice(0,n);const sel=new Set(pick('start',3).concat(pick('route',8),pick('land',3)));
  return out.filter(s=>sel.has(s))}
function assess(list){let lv=0;const why=[];for(const s of list){const ends=s.role!=='route',now=Date.now();s.ev=[];
    if(s.metar&&Math.abs(s.t-now)<3*36e5){const v=vals(s.metar),j=judge(v,ends);s.mv=v;s.mj=j;if(j.lv)s.ev.push({lv:j.lv,t:'METAR '+j.why.join(', ')})}else if(s.metar){s.mv=vals(s.metar);s.mj={lv:0,why:[]}}
    const ta=tafAt(s.taf,s.t);s.ta=ta;if(ta&&!ta.out){const v=vals(ta.base),j=judge(v,ends);s.tv=v;s.tj=j;if(j.lv)s.ev.push({lv:j.lv,t:'TAF '+j.why.join(', ')});
      s.tx=ta.extra.map(f=>{const vv=vals(f),jj=judge(vv,ends),pr=f.probability?f.probability+' %':'zeitweise';if(jj.lv)s.ev.push({lv:Math.min(jj.lv,f.probability&&f.probability<=30?1:jj.lv),t:'TAF '+pr+': '+jj.why.join(', ')});return{f,v:vv,j:jj,pr}})}
    s.lv=s.ev.reduce((m,e)=>Math.max(m,e.lv),0);if(s.lv){lv=Math.max(lv,s.lv);why.push(s.id+' ('+({start:'Start',land:'Landung',route:'unterwegs'})[s.role]+'): '+s.ev.map(e=>e.t).join('; '))}}
  return{lv,why}}
/* ---------- Anzeige ---------- */
const fHM=t=>W.fHM?W.fHM(t):new Date(t).toISOString().slice(11,16),lamp=l=>'<span class="mlamp l'+l+'"></span>';
/* Audit C 17.12.2026: Einheit ft bzw. kt gewählt – die METAR-Werte sind dort schon exakt; die Klammer aus gerundeten m bzw. km/h würde sonst zu «ab 2000 ft (2'001 ft)» umgerechnet */
const uIs=(k,u)=>{try{return!!(window.U&&window.U.unit&&window.U.unit(k)===u)}catch(e){return false}},altFt=()=>uIs('alt','ft'),wKt=()=>uIs('wind','kt');
function row(v,lab,tip){if(!v)return'';const cl=v.clouds.length?v.clouds.map(c=>(COV[c.cover]||c.cover)+(c.base!=null?' ab '+c.base+' ft'+(altFt()?'':' ('+Math.round(c.base*0.3048/10)*10+' m)')+' über Platz':'')).join('; '):'keine Wolken gemeldet';
  const wt=v.kt==null?'':'Wind '+(v.dir==='VRB'?'aus wechselnden Richtungen':'aus '+(v.dir!=null?B.rose(+v.dir)+' ('+v.dir+'°)':'?'))+' mit '+(wKt()?v.kt+' kt':Math.round(v.w)+' km/h ('+v.kt+' kt)')+(v.gkt?', Böen '+(wKt()?v.gkt+' kt':Math.round(v.g)+' km/h ('+v.gkt+' kt)'):'');
  const T='<b>'+lab+'</b><br>'+(wt?wt+'<br>':'')+(v.vis!=null?'Sicht '+(v.vis>=10?'10 km oder mehr':v.vis.toFixed(1)+' km')+'<br>':'')+(v.wx?'Wetter: '+esc(wxText(v.wx))+'<br>':'')+'Wolken: '+esc(cl)+(v.T!=null?'<br>Temperatur '+v.T+' °C, Taupunkt '+v.Td+' °C':'')+(tip?'<br><span style="opacity:.75">'+esc(tip)+'</span>':'');
  return'<div class="mrow" data-tip="'+esc(T)+'"><span class="mlab">'+lab+'</span>'+(v.kt!=null?'<span class="mit">'+S.barb(v.dir,v.kt)+'<b>'+Math.round(v.w)+(v.gkt?'/'+Math.round(v.g):'')+'</b><small>km/h</small></span>':'')+
    (v.vis!=null?'<span class="mit"><b>'+(v.vis>=10?'≥10':v.vis.toFixed(1))+'</b><small>km Sicht</small></span>':'')+(v.wx?'<span class="mit">'+S.wx(v.wx)+'<small>'+esc(v.wx)+'</small></span>':'')+
    (v.cov?'<span class="mit">'+S.okta(v.cov)+'<small>'+v.cov+(v.ceil!=null?' '+v.ceil+' ft':'')+'</small></span>':'')+'</div>'}
function html(list,A){if(!list.length)return'<div class="note">Kein Flugplatz mit METAR oder TAF im Umkreis von '+NEAR+' km um die Fahrt.</div>';
  const role={start:'Start',land:'Landung',route:'unterwegs'};
  return'<div class="box l'+A.lv+'">'+lamp(A.lv)+'<b>'+(A.lv===2?'METAR/TAF: kritisch':A.lv===1?'METAR/TAF: Vorbehalt':'METAR/TAF: keine Beanstandung')+'</b>'+(A.why.length?'<div class="note">'+A.why.map(esc).join('<br>')+'</div>':'')+'</div><div class="mlist">'+
    list.map(s=>'<div class="mcard">'+'<div class="mhd">'+lamp(s.lv)+'<b>'+esc(s.id)+'</b><span>'+esc(s.name)+'</span><small>'+role[s.role]+' · '+Math.round(s.km)+' km neben der Bahn · '+fHM(s.t)+'</small></div>'+
      (s.mv?row(s.mv,'Jetzt','METAR von '+fHM(Date.parse(s.metar.reportTime))+' – gemessen, gilt nur für jetzt'):'')+
      (s.ta?(s.ta.out?'<div class="note">TAF reicht nicht bis '+fHM(s.t)+'.</div>':row(s.tv,'Um '+fHM(s.t),'TAF – Vorhersage für den Zeitpunkt der Fahrt')+(s.tx||[]).map(x=>row(x.v,x.pr,'TAF – '+(x.f.probability?'mit '+x.f.probability+' % Wahrscheinlichkeit':'zeitweise')+' '+fHM(x.f.timeFrom*1000)+'–'+fHM(x.f.timeTo*1000))).join('')):'<div class="note">Kein TAF für diesen Platz.</div>')+
      '<details class="mraw"><summary>Rohmeldung</summary>'+(s.metar?'<code>'+esc(s.metar.rawOb||'')+'</code>':'')+(s.taf?'<code>'+esc(s.taf.rawTAF||'')+'</code>':'')+'</details></div>').join('')+'</div>'+
    '<div class="note">Symbole nach ICAO, antippen zeigt den Klartext. «Jetzt» ist gemessen (METAR), «Um …» ist die Flugplatzvorhersage (TAF) für den Moment, in dem der Ballon dort ist. Wind und Sicht werden an Start und Landung mit deinen Grenzwerten bewertet, unterwegs zählen Gewitter und Nebel. Quelle: aviationweather.gov.</div>'+
    '<style>.mlist{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:8px;margin-top:8px}.mcard{padding:9px 11px;border-radius:12px;background:rgba(127,142,163,.10)}.mhd{display:flex;gap:6px;align-items:baseline;flex-wrap:wrap;margin-bottom:4px}.mhd b{font-size:15px}.mhd small{flex-basis:100%;opacity:.7;font-size:11.5px}.mrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:5px 0;border-top:1px solid rgba(127,142,163,.2);cursor:help}.mlab{min-width:58px;font-size:12px;font-weight:700}.mit{display:inline-flex;gap:3px;align-items:center}.mit b{font-size:13.5px}.mit small{font-size:10.5px;opacity:.75}.msy{width:22px;height:22px;flex:none;color:#12365f}.mlamp{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;background:#18864b}.mlamp.l1{background:#e0a100}.mlamp.l2{background:#cf2e22}.mraw summary{font-size:11.5px;opacity:.7;cursor:pointer}.mraw code{display:block;font-size:11px;white-space:pre-wrap;word-break:break-word;margin-top:3px}</style>'}
/* an die Routen-Detailansicht anhängen; das Ergebnis geht als Hinweis in die Fahrt (r.met, r.notes) */
async function attach(r,el){if(!r||!r.path||r.path.length<2||!el)return;let box=el.querySelector&&el.querySelector('.metbox');if(!box){box=document.createElement('div');box.className='card metbox';el.appendChild(box)}
  box.innerHTML='<h2>METAR und TAF entlang der Fahrt</h2><div class="note">Lade Meldungen der Flugplätze …</div>';
  try{const list=await load(r.path),A=assess(list);r.met={lv:A.lv,why:A.why,n:list.length};if(A.lv&&Array.isArray(r.notes)){r.notes=r.notes.filter(x=>!/^METAR\/TAF/.test(x));r.notes.push('METAR/TAF '+A.why[0].slice(0,120))}
    box.innerHTML='<h2>METAR und TAF entlang der Fahrt</h2>'+html(list,A)}
  catch(e){box.innerHTML='<h2>METAR und TAF entlang der Fahrt</h2><div class="note">Meldungen nicht abrufbar: '+esc(W.errText?W.errText(e):String(e&&e.message||e))+'</div>'}}
window.BWMET={load,assess,html,attach,wxText,tafAt,vals,judge,S};
})();
