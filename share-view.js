/* Balloon Manager – geteilte Fahrt ansehen (share.html#<Kennung>), ohne Konto. Nur lesend: zeigt die gespeicherte Momentaufnahme,
   rechnet nichts neu und ruft kein Wetter ab. Alle Texte aus der Momentaufnahme werden als Text gesetzt (textContent), nie als HTML.
   Eigene kleine Texte de/en/fr (i18n.json gehört zur App und ist ohne Anmeldung gesperrt). */
(function(){
'use strict';
const nav=String((navigator.languages&&navigator.languages[0])||navigator.language||'de').toLowerCase(),L=nav.indexOf('de')===0?'de':nav.indexOf('fr')===0?'fr':'en';
const TX={
  de:{tag:'Geteilte Fahrt',snap:'Momentaufnahme vom {d} – keine aktuelle Prognose. Entscheid und Verantwortung beim Piloten.',start:'Start',land:'Landung',by:'Geplant von {p}',
    a0:'fahrbar',a1:'fahrbar mit Vorbehalt',a2:'nicht fahrbar',nd:'Daten fehlen',dist:'Strecke',dur:'Dauer',max:'Max. Höhe',area:'Landegebiet',map:'Karte',prof:'Vertikalprofil',
    msgs:'Ampel, Warnungen und Hinweise',none:'Keine Hinweise.',note:'Notiz des Piloten',data:'Stand der Daten',model:'Modell',run:'Lauf',calc:'Gerechnet am {d}',exp:'Link gültig bis {d}',
    ad:'Mit Balloon Manager geplant – 30 Tage testen',gone:'Diese geteilte Fahrt ist abgelaufen oder wurde zurückgezogen.',bad:'Der Link ist unvollständig.',err:'Die Fahrt lässt sich gerade nicht laden. Bitte später nochmals versuchen.',
    alt:'Höhe (m)',gnd:'Gelände',tz:'Zeiten: Ortszeit {s}',kinds:{alpen:'Alpenüberquerung',weit:'Weit-/Nachtfahrt',eco:'Eco Flight',gas:'Gasballonfahrt',std:'Standardfahrt'}},
  en:{tag:'Shared flight',snap:'Snapshot from {d} – not a current forecast. Decision and responsibility rest with the pilot.',start:'Launch',land:'Landing',by:'Planned by {p}',
    a0:'flyable',a1:'flyable with reservations',a2:'not flyable',nd:'data missing',dist:'Distance',dur:'Duration',max:'Max. altitude',area:'Landing area',map:'Map',prof:'Vertical profile',
    msgs:'Traffic light, warnings and notes',none:'No notes.',note:'Pilot’s note',data:'Data status',model:'Model',run:'Run',calc:'Calculated on {d}',exp:'Link valid until {d}',
    ad:'Planned with Balloon Manager – try it free for 30 days',gone:'This shared flight has expired or was withdrawn.',bad:'The link is incomplete.',err:'The flight cannot be loaded right now. Please try again later.',
    alt:'Altitude (m)',gnd:'Terrain',tz:'Times: local time {s}',kinds:{alpen:'Alpine crossing',weit:'Long-distance/night flight',eco:'Eco Flight',gas:'Gas balloon flight',std:'Standard flight'}},
  fr:{tag:'Vol partagé',snap:'Instantané du {d} – pas une prévision actuelle. La décision et la responsabilité incombent au pilote.',start:'Décollage',land:'Atterrissage',by:'Planifié par {p}',
    a0:'volable',a1:'volable avec réserves',a2:'non volable',nd:'données manquantes',dist:'Distance',dur:'Durée',max:'Altitude max.',area:'Zone d’atterrissage',map:'Carte',prof:'Profil vertical',
    msgs:'Feu, avertissements et remarques',none:'Aucune remarque.',note:'Note du pilote',data:'État des données',model:'Modèle',run:'Run',calc:'Calculé le {d}',exp:'Lien valable jusqu’au {d}',
    ad:'Planifié avec Balloon Manager – 30 jours d’essai gratuit',gone:'Ce vol partagé a expiré ou a été retiré.',bad:'Le lien est incomplet.',err:'Le vol ne peut pas être chargé pour le moment. Réessaie plus tard.',
    alt:'Altitude (m)',gnd:'Relief',tz:'Heures : heure locale {s}',kinds:{alpen:'Traversée des Alpes',weit:'Vol de distance/de nuit',eco:'Eco Flight',gas:'Vol en ballon à gaz',std:'Vol standard'}}}[L];
const LOC={de:'de-CH',en:'en-GB',fr:'fr-CH'}[L];
document.documentElement.lang=L;document.title=TX.tag+' – Balloon Manager';
const $=s=>document.querySelector(s),root=$('#sv');$('#sv-tag').textContent=TX.tag;
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=String(txt);return e};
const fill=(s,o)=>s.replace(/\{(\w)\}/g,(m,k)=>o[k]==null?'':o[k]);
const ad=()=>{const p=el('p','sv-ad'),a=el('a',null,TX.ad);a.href='/'+L+'/';a.rel='noopener';p.append(a);return p};
function calm(t){root.textContent='';const c=el('div','card');c.append(el('h1','sv-h1',TX.tag),el('p',null,t));root.append(c,ad())}
const id=(location.hash.replace(/^#/,'').match(/^[a-f0-9]{36}$/)||[])[0];
if(!id){calm(TX.bad);return}
fetch('/api/shared',{headers:{'x-bm-share':id},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}).then(async r=>{
  if(r.status===404||r.status===410)return calm(TX.gone);const j=r.ok?await r.json():null;if(!j||!j.snap)return calm(TX.err);show(j.snap)}).catch(()=>calm(TX.err));

function show(s){
  const tz=s.tz||'Europe/Zurich',dt=(t,o)=>{try{return new Intl.DateTimeFormat(LOC,Object.assign({timeZone:tz},o)).format(t)}catch(e){return new Date(t).toLocaleString(LOC)}};
  const full=t=>dt(t,{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}),hm=t=>dt(t,{hour:'2-digit',minute:'2-digit'});
  const nf=v=>v==null?'–':Math.round(v).toLocaleString(LOC);
  root.textContent='';
  root.append(el('div','sv-snap',fill(TX.snap,{d:full(s.calc)})));
  root.append(el('h1','sv-h1',s.title));
  root.append(el('p','sv-sub',[TX.kinds[s.kind]||'',s.site,s.pilot?fill(TX.by,{p:s.pilot}):''].filter(Boolean).join(' · ')));
  root.append(el('p','sv-sub',TX.start+' '+full(s.t0)+' · '+TX.land+' '+full(s.t1)));
  {let a='';try{a=(new Intl.DateTimeFormat(LOC,{timeZone:tz,timeZoneName:'short'}).formatToParts(s.t0).find(x=>x.type==='timeZoneName')||{}).value||''}catch(e){}root.append(el('p','note sv-tz',fill(TX.tz,{s:[String(s.site||'').split(' (')[0],a].filter(Boolean).join(', ')})))}
  const amp=el('div','sv-amp'),dot=el('span','sv-dot l'+s.lv);amp.append(dot,el('span',null,s.nd&&s.lv<2?TX.nd:TX['a'+s.lv]));root.append(amp);
  const k=el('div','sv-k'),kz=s.kz||{},tile=(a,b)=>{const d=el('div');d.append(el('small',null,a),el('b',null,b));k.append(d)};
  tile(TX.dist,kz.dist==null?'–':nf(kz.dist)+' km');tile(TX.dur,kz.dur==null?'–':Math.floor(kz.dur/60)+':'+String(Math.round(kz.dur%60)).padStart(2,'0')+' h');tile(TX.max,kz.maxAlt==null?'–':nf(kz.maxAlt)+' m');tile(TX.area,kz.land||'–');root.append(k);
  if(s.note){root.append(el('h2',null,TX.note),el('div','sv-note',s.note))}
  root.append(el('h2',null,TX.map));const host=el('div','sv-map');root.append(host);
  root.append(el('h2',null,TX.prof),prof(s,hm));
  root.append(el('h2',null,TX.msgs));if(!(s.msgs||[]).length)root.append(el('p','note',TX.none));for(const m of s.msgs||[])root.append(el('div','sv-msg l'+m.l,m.x));
  root.append(el('h2',null,TX.data));const dl=el('p','note');dl.textContent=[s.model?TX.model+': '+s.model:'',s.run?TX.run+': '+s.run:'',fill(TX.calc,{d:full(s.calc)}),fill(TX.exp,{d:full(s.exp)})].filter(Boolean).join(' · ');root.append(dl);
  root.append(ad());
  map(host,s,hm);
}
/* Karte: zuerst gezeichneter Rückfall (SVG, ohne Kacheln); die Kartenkomponente mit Kacheln erst, wenn die Karte sichtbar wird */
function map(host,s,hm){
  const P=s.pts.map(p=>({lat:p[0],lon:p[1],alt:p[2],t:p[3]})),ticks=[];let nx=Math.ceil(s.t0/18e5)*18e5;for(const p of P)if(p.t>=nx){ticks.push({lat:p.lat,lon:p.lon,label:hm(p.t)});nx=Math.ceil((p.t+1)/18e5)*18e5}
  host.append(svgRoute(P,ticks));
  const go=()=>{if(!window.VMap||!window.boundsOf)return;try{host.textContent='';const m=new window.VMap(host,{eu:true});
      if(window.MapData&&window.MapData.setBaseEU)fetch('basemap_eu.json').then(r=>r.ok?r.json():null).then(j=>{if(j)window.MapData.setBaseEU(j)}).catch(()=>{});
      const a=P[0],e=P[P.length-1],bd=window.boundsOf(P,0.05,0.25);{const w=bd.maxLon-bd.minLon;bd.minLon-=w*0.08;bd.maxLon+=w*0.3}/* Platz für die Schilder rechts der Punkte, damit «Landung» nicht abgeschnitten wird */m.setOverlay({lines:[{pts:P,color:'#008bd2',width:3.4,ticks}],marks:[{lat:a.lat,lon:a.lon,label:TX.start+' '+hm(a.t),color:'#18864b'},{lat:e.lat,lon:e.lon,label:TX.land+' '+hm(e.t),color:'#c0392b',kind:'land'}]},bd,'shr');setTimeout(()=>{try{m.fit(bd)}catch(e){}},250)}
    catch(err){host.textContent='';host.append(svgRoute(P,ticks))}};
  if('IntersectionObserver' in window){const io=new IntersectionObserver(en=>{if(en.some(x=>x.isIntersecting)){io.disconnect();go()}},{rootMargin:'100px'});io.observe(host)}else go();
}
const NS='http://www.w3.org/2000/svg',sv=(tag,a,txt)=>{const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);if(txt!=null)e.textContent=String(txt);return e};
function svgRoute(P,ticks){const W=800,H=480,c=Math.cos(P[0].lat*Math.PI/180);let a=90,b=-90,x0=180,x1=-180;for(const p of P){a=Math.min(a,p.lat);b=Math.max(b,p.lat);x0=Math.min(x0,p.lon);x1=Math.max(x1,p.lon)}
  const sp=Math.max((x1-x0)*c,b-a,0.02)*1.25,cx=(x0+x1)/2,cy=(a+b)/2,X=lon=>W/2+(lon-cx)*c/sp*Math.min(W,H),Y=lat=>H/2-(lat-cy)/sp*Math.min(W,H);
  const g=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':TX.map});
  g.append(sv('polyline',{points:P.map(p=>X(p.lon).toFixed(1)+','+Y(p.lat).toFixed(1)).join(' '),fill:'none',stroke:'#008bd2','stroke-width':4,'stroke-linejoin':'round'}));
  for(const t of ticks){g.append(sv('circle',{cx:X(t.lon),cy:Y(t.lat),r:4,fill:'#fff',stroke:'#003a75','stroke-width':2}));g.append(sv('text',{x:X(t.lon)+7,y:Y(t.lat)-6,'font-size':13,fill:'currentColor'},t.label))}
  const a0=P[0],e=P[P.length-1];g.append(sv('circle',{cx:X(a0.lon),cy:Y(a0.lat),r:7,fill:'#18864b'}),sv('circle',{cx:X(e.lon),cy:Y(e.lat),r:7,fill:'#c0392b'}));return g}
/* Vertikalprofil: Höhe über der Zeit, Gelände darunter (falls mitgegeben) */
function prof(s,hm){const W=Math.round(Math.max(340,Math.min(900,(document.querySelector('main')||{}).clientWidth||800))),H=W<500?190:230,l=46,r=10,t=10,bt=26,P=s.pts,T0=P[0][3],T1=P[P.length-1][3]||T0+1;let mx=0,mn=1e9;for(const p of P){mx=Math.max(mx,p[2]);mn=Math.min(mn,p[4]!=null?p[4]:p[2])}
  mn=Math.max(0,Math.floor((mn-100)/500)*500);mx=Math.ceil((mx+200)/500)*500;const X=x=>l+(x-T0)/(T1-T0)*(W-l-r),Y=z=>t+(mx-z)/(mx-mn)*(H-t-bt);
  const g=sv('svg',{viewBox:'0 0 '+W+' '+H,class:'sv-prof',role:'img','aria-label':TX.prof});
  const st=mx-mn>4000?1000:500;for(let z=mn;z<=mx;z+=st){g.append(sv('line',{x1:l,x2:W-r,y1:Y(z),y2:Y(z),stroke:'currentColor','stroke-opacity':.15}));g.append(sv('text',{x:4,y:Y(z)+4},z))}
  const nT=W<500?3:4;for(let i=0;i<=nT;i++){const x=T0+(T1-T0)*i/nT;g.append(sv('text',{x:Math.min(W-36,Math.max(l-10,X(x)-16)),y:H-8},hm(x)))}
  if(P.some(p=>p[4]!=null)){const G=P.filter(p=>p[4]!=null);g.append(sv('polygon',{points:X(G[0][3])+','+Y(mn)+' '+G.map(p=>X(p[3]).toFixed(1)+','+Y(p[4]).toFixed(1)).join(' ')+' '+X(G[G.length-1][3])+','+Y(mn),fill:'#8a6d3b','fill-opacity':.35}))}
  g.append(sv('polyline',{points:P.map(p=>X(p[3]).toFixed(1)+','+Y(p[2]).toFixed(1)).join(' '),fill:'none',stroke:'#008bd2','stroke-width':2.4}));
  g.append(sv('text',{x:l+4,y:t+12},TX.alt));return g}
})();
