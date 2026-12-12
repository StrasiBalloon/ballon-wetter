/* Ballon-Wetter – Reiter „Tragkraft“ (Ballon, Flaschen, Gewichte, Wetter automatisch aus dem Modell) und „Einstellungen“ (Wolkenregel, Fahrtgrenzen).
   Alle Werte liegen in SET (localStorage) und gelten für die nächste Berechnung in den anderen Reitern. */
(function(){
'use strict';
const W=window.BW,$=s=>document.querySelector(s),SET=W.SET,esc=W.esc;
/* Grenzen laut Handbuch: je Überschreitung eine kurze rote Zeile mit Grund und Quelle; Migrationshinweis der alten Teamvorlage */
const TPLT={over:x=>'Über der Höchstmasse laut Handbuch ('+Math.round(x.kg)+' kg)',mintom:x=>'Unter der Mindest-Abflugmasse laut Handbuch ('+Math.round(x.kg)+' kg)',mlm:x=>'Unter der Mindestlandemasse laut Handbuch ('+Math.round(x.kg)+' kg)',
  korb:x=>'Zuladung Korb '+(x.korb||'')+' laut Handbuch '+x.kg+' kg – aktuell '+Math.round(x.ist)+' kg',occ:x=>x.ist+' Personen – höchstens '+x.n+' bei dieser Flaschenzahl',occAussen:x=>x.ist+' Personen nur mit Flaschen aussen (Halterung) zulässig',burn:x=>'Brenner für diese Hülle nicht zulässig'};
window.BWTPLT=x=>(TPLT[x.k]||(()=>x.k))(x);
function tplBox(R){const L=R.tplW||[],b=R.b,lg=b.legacy;let h='';
  if(lg)h+='<div class="box l2" id="leg-box"><b>Höchstmasse laut Handbuch für eure Korb-Kombination ('+esc(lg.korb||'')+'): '+lg.neu+' kg</b> – gespeichert: '+lg.alt+' kg. Die Ampel rechnet mit '+lg.neu+' kg. <button type="button" data-legok="'+esc(b.id)+'">'+lg.neu+' kg übernehmen</button><div class="note">'+esc(lg.src)+'</div></div>';
  const red=L.filter(x=>!x.hint),yel=L.filter(x=>x.hint),line=x=>'<div><b>'+esc((TPLT[x.k]||(()=>x.k))(x))+'</b> <span class="note">'+esc(x.src||'')+'</span></div>';
  if(red.length)h+='<div class="box l2 tplw">'+red.map(line).join('')+'</div>';if(yel.length)h+='<div class="box l1 tplh">'+yel.map(line).join('')+'</div>';return h}
const get=p=>p.split('.').reduce((o,k)=>o==null?o:o[k],SET);
const put=(p,v)=>{const ks=p.split('.');let o=SET;for(let i=0;i<ks.length-1;i++)o=o[ks[i]]=o[ks[i]]||{};o[ks[ks.length-1]]=v};
const UNIT={'far.maxAlt':'m','A.ceil':'m','gas.maxFt':'ft'};
if(SET.lift.route==null)SET.lift.route=true;if(!SET.lift.v6){SET.lift.ball=SET.hot.ball||SET.lift.ball;SET.lift.v6=1}
const num=(p,l,st)=>{const v=get(p);return'<label>'+l+'<input type="number" step="'+st+'" data-sv="'+p+'"'+(UNIT[p]?' data-u="'+UNIT[p]+'"':'')+' value="'+(v==null?'':v)+'"></label>'};
const chk=(p,l)=>'<label><input type="checkbox" data-sb="'+p+'"'+(get(p)?' checked':'')+'> '+l+'</label>';

function render(){renderLift();renderSet()}
/* ---------- Reiter „Einstellungen“: Regeln und Grenzen ---------- */
function renderSet(){
  const el=$('#s-main');if(!el)return;
  const G=SET.gas||{},H=SET.hot,end=W.hotEnd(),B0=W.ballOf(SET.hot.ball);
  const mixTxt=m=>Object.keys(m).filter(k=>+m[k]>0).map(k=>m[k]+'× '+esc(W.cylOf(k).n)).join(', ')||'–';
  let h=(W.thBox?W.thBox():'')+'<div class="card"><h2><span class="stn">1</span>Wolken – gilt für alle Fahrten</h2><div class="row">'+chk('cloud.on','Fahrhöhe muss wolkenfrei sein')+'</div><div class="grid2">'+
    num('cloud.cov','„In Wolken“ ab Bedeckung (%)',5)+num('cloud.thru','Durchsteigen erlaubt bis Wolkendicke (m)',50)+'</div>'+
    '</div></div>';
  h+='<div class="card"><h2><span class="stn">2</span>Heissluftballon – Fahrtgrenzen</h2><div class="grid2">'+
    num('hot.res','Reserve bei der Landung (%)',5)+num('std.climb','Steigrate max. (m/s)',0.5)+num('std.sink','Sinkrate max. (m/s)',0.5)+num('far.maxAlt','Höhe max. Weit-/Nachtfahrt (MSL)',100)+num('A.ceil','Höhenlimit Alpenüberquerung (MSL)',100)+num('far.clr','Mindestabstand zum Gelände (m)',50)+num('std.shear','Windscherung max. beim Steigen/Sinken (km/h je 300 m, 0 = aus)',5)+
    '</div><div class="row" style="margin-top:6px">'+chk('hot.useFuel','Fahrzeit aus dem Gasvorrat des aktiven Ballons begrenzen')+'</div>'+
    '<div class="note">Aktiver Ballon '+B0.id+' (Reiter Tragkraft): '+mixTxt(SET.lift.ball===B0.id&&SET.lift.mix||B0.cyl)+' → <b>Fahrzeit höchstens '+end.toFixed(1)+' h</b> (Reserve '+H.res+' %)'+(H.useFuel?'':' – aus')+'</div></div>';
  h+='<div class="card"><h2><span class="stn">3</span>Gasballon – Fahrtgrenzen</h2><div class="grid2">'+
    num('gas.maxFt','Höhe max. (MSL)',500)+num('gas.seaReserveH','Nach Meer noch Ballast für (h)',0.5)+num('gas.launchWind','Startwind max. (km/h)',1)+num('gas.launchGust','Startböen max. (km/h)',1)+'</div>'+
    '<div class="row" style="margin-top:8px"><b>Nicht befahren:</b>'+[['GB','Red PZ'],['BY','Belarus'],['RU','Russland (mit Kaliningrad)'],['UA','Ukraine']].map(c=>'<label><input type="checkbox" data-gforbid="'+c[0]+'"'+((G.forbid||[]).includes(c[0])?' checked':'')+'> '+c[1]+'</label>').join('')+'</div>'+
    '</div>';
  const PX=W.ST.proxy;
  h+='<div class="note" style="margin:0 4px 10px">Wird sofort gespeichert.</div>';
  {const P=W.ST.proxy,adm=(P&&P.admin&&P.user)||(W.inClaude&&(typeof W.inClaude==='function'?W.inClaude():W.inClaude));
    if(P&&P.admin&&P.user)h+=useCard();
    if(adm)h+='<div class="card"><h2>Seite komplett neu laden</h2><div class="row"><button class="pri" data-hardreload="1">Alles neu laden</button><span class="note">Holt die neuste Version der App und frisches Wetter. Einstellungen, Ballone und Favoriten bleiben.</span></div></div>'}
  el.innerHTML=h;
}
/* Verbrauch je Nutzer (nur Admin): Abrufe bei den Anbietern, vom Zwischenserver je Monat gezählt */
function useCard(){const U=W.ST.useData,ms=U&&U.months?Object.keys(U.months).sort().reverse():[],m=(W.ST.useMonth&&ms.includes(W.ST.useMonth))?W.ST.useMonth:ms[0];
  let h='<div class="card" id="use-card"><h2>Verbrauch je Nutzer</h2>';
  if(!U){if(!W.ST.useBusy)setTimeout(useLoad,0);return h+'<div class="note">lädt …</div></div>'}
  if(U.error)return h+'<div class="note warn">'+esc(U.reason||'nicht erreichbar')+'</div><div class="row"><button data-useload="1">Aktualisieren</button></div></div>';
  const GR=U.groups&&Object.keys(U.groups).length?U.groups:null,admU=[String((window.BWK&&BWK.me()&&BWK.me().admin&&BWK.me().email)||'')];
  const rows=Object.entries((U.months||{})[m]||{}).sort((a,b)=>(b[1].omw||0)-(a[1].omw||0)),f0=x=>String(Math.round(+x||0)).replace(/\B(?=(\d{3})+(?!\d))/g,"'"),
    sum=k=>rows.reduce((a,r)=>a+(+r[1][k]||0),0),dt=t=>{if(!t)return'–';const d=new Date(t);return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'. '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  h+='<div class="row"><label>Monat <select id="use-month" data-noi18n>'+ms.map(x=>'<option'+(x===m?' selected':'')+'>'+x+'</option>').join('')+'</select></label><button data-useload="1">Aktualisieren</button></div>';
  if(!rows.length)h+='<div class="note">In diesem Monat noch keine Abrufe gezählt.</div>';
  else h+='<div style="overflow-x:auto"><table><tr><th>Nutzer</th>'+(GR?'<th>Kreis</th>':'')+'<th>Open-Meteo Einheiten</th><th>Open-Meteo Abrufe</th><th>meteoblue Abrufe</th><th>Übrige Abrufe</th><th>Aus dem Speicher</th><th>Zuletzt</th></tr>'+
    rows.map(([u,r])=>'<tr><td data-noi18n>'+esc(u)+'</td>'+(GR?'<td>'+(admU.includes(u)?'Admin':GR[u]==='team'?'Team':GR[u]==='reg'?'Registriert':'–')+'</td>':'')+'<td><b>'+f0(r.omw)+'</b></td><td>'+f0(r.om)+'</td><td>'+f0(r.mb)+'</td><td>'+f0(r.x)+'</td><td>'+f0(r.hit)+'</td><td data-noi18n>'+dt(r.t)+'</td></tr>').join('')+
    '<tr><td><b>Summe</b></td>'+(GR?'<td></td>':'')+'<td><b>'+f0(sum('omw'))+'</b></td><td>'+f0(sum('om'))+'</td><td>'+f0(sum('mb'))+'</td><td>'+f0(sum('x'))+'</td><td>'+f0(sum('hit'))+'</td><td></td></tr></table></div>';
  return h+'</div>'}
async function useLoad(){W.ST.useBusy=true;try{const r=await fetch('/api/use',{cache:'no-store'});const j=await r.json();W.ST.useData=j&&j.months?j:{error:true,reason:(j&&j.reason)||('HTTP '+r.status)}}catch(e){W.ST.useData={error:true,reason:'nicht erreichbar'}}W.ST.useBusy=false;renderSet()}
async function frei(body){W.ST.freiBusy=true;try{const r=await fetch('/api/frei',body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const j=await r.json();if(j.list)W.ST.freiList=j.list;else{const m=$('#frei-msg');if(m)m.textContent=j.reason||'Fehler'}}catch(e){const m=$('#frei-msg');if(m)m.textContent='nicht erreichbar'}W.ST.freiBusy=false;renderSet()}
function freiLoad(){frei(null)}
/* ---------- Reiter „Tragkraft“: Ballon, Flaschen, Gewichte – Wetter automatisch aus dem Modell der gerechneten Fahrt ---------- */
function renderLift(){
  const el=$('#l-main');if(!el)return;
  const G=SET.gas||{},FAR=window.FAR,key=W.liftKey(),X=W.liftFor(key),R=X.R,L=X.o,WX=X.WX,eco=X.o.lp==='eco',E=SET.eco||{};
  const FL=W.fleet().map(b=>W.ballOf(b.id)),f0=x=>Math.round(x),CK=['WK','VA70'];
  /* Ballone werden unter «Mein Profil» verwaltet – hier nur Anzeige und Auswahl (Werte in den gewählten Einheiten) */
  const UU=window.U,fv=(b,k)=>{const v=+b[k];if(!isFinite(v))return'–';return k==='vol'?(UU?UU.fmt('vol',v):Math.round(v)+' m³'):(UU?UU.fmt('mass',v):Math.round(v)+' kg')};
  const cv=(b,k)=>String(+b.cyl[k]||0);
  const burnSel=b=>(+b.burn===15?'BMK-008 einfach ':+b.burn===24?'MK-32 doppelt ':'')+fv(b,'burn');
  const route=WX&&WX.route&&SET.lift.route!==false;
  const lnum=(k,l,st,dis)=>'<label>'+l+'<input type="number" step="'+st+'" data-lv="'+k+'"'+(/^h(max|Low|High)$/.test(k)?' data-u="m"':'')+' value="'+(L[k]==null?'':esc(String(L[k])))+'"'+(dis?' disabled title="aus der gewählten Fahrt"':'')+'></label>';
  const src=W.LSRC.map(o=>{const ok=o[0]==='auto'||o[0]==='region'||W.LIFT.src[o[0]]||o[0]==='eco';return'<option value="'+o[0]+'"'+((SET.lift.src||'auto')===o[0]?' selected':'')+(ok?'':' disabled')+'>'+esc(o[1])+(ok||o[0]==='auto'?'':' (noch nicht gerechnet)')+'</option>'}).join('');
  const tOver=(R.tplW||[]).some(x=>!x.hint),lvC=R.surplus>=50&&R.mtowOk&&!tOver?0:R.surplus>=0&&R.mtowOk&&!tOver?1:2,reach=R.hMaxOk!=null&&R.hMaxOk>=L.hmax;
  let h='<div class="hero l'+lvC+'"><div class="big">'+(R.surplus>=0?'Überschüssige Tragkraft '+f0(R.surplus)+' kg':'Tragkraft fehlt '+f0(-R.surplus)+' kg')+' auf '+L.hmax+' m · max. Fahrthöhe '+(R.hMaxOk==null?'–':R.hMaxOk+' m')+'</div><div class="note">'+esc(R.b.id)+' · '+(1+R.pax.length)+' Personen · Startgewicht '+f0(R.total)+' / '+R.b.mtow+' kg · '+(WX?'Wetter: '+esc(WX.wx.n)+', '+W.fDH(WX.wx.t):'Wetter: Handwerte')+' · '+(reach?'die Fahrthöhe ist erreichbar.':'die Fahrthöhe ist <b>nicht</b> erreichbar – Gewicht reduzieren oder tiefer fahren.')+(R.mtowOk?'':' <b>Startgewicht über dem max. Abfluggewicht!</b>')+'</div></div>'+tplBox(R);

  /* 1 Wetter für die Tragkraft */
  h+='<div class="card"><h2><span class="stn">1</span>Wetter aus dem Modell – automatisch</h2><div class="grid2"><label>Wetter von<select data-lsrc="1">'+src+'</select></label></div>'+
    '<div class="row" style="margin-top:8px">'+chk('lift.auto','Temperaturen und QNH immer aus dem Wettermodell')+chk('lift.route','höchsten Punkt und Dauer aus der gewählten Fahrt übernehmen')+'</div>'+
    (WX?'<div class="note"><b>'+esc(WX.wx.n)+'</b>, Start '+W.fDH(WX.wx.t)+' ('+esc(WX.wx.src)+') – QNH '+WX.qnh+' hPa, '+WX.prof.slice(0,6).map(p=>p[1].toFixed(1)+' °C auf '+Math.round(p[0])+' m').join(' · ')+(route?'. Höchster Punkt der Fahrt '+f0(WX.route.hmax)+' m, Dauer '+(+WX.route.dur).toFixed(1)+' h':'')+'.</div>'+
      '<div class="note">Folgt automatisch der zuletzt gerechneten Fahrt, sonst Region.</div>'
     :'<div class="note">'+(SET.lift.auto===false?'Handwerte aktiv:':'Noch keine Wetterdaten – Handwerte:')+'</div><div class="grid2">'+lnum('qnh','QNH Startplatz (hPa)',1)+lnum('hLow','Höhe 1 (ü. M.)',10)+lnum('tLow','Temperatur Höhe 1 (°C)',0.5)+lnum('hHigh','Höhe 2 (ü. M.)',50)+lnum('tHigh','Temperatur Höhe 2 (°C)',0.5)+'</div>')+'</div>';

  /* 2 Ballon und Flaschen */
  if(eco){const fl=W.fleet().map(b=>b.id);
    h+='<div class="card"><h2><span class="stn">2</span>Ballon und Flaschen – Eco Flight</h2><div class="grid2"><label>Ballon<select data-eco="ball" data-str="1">'+fl.map(id=>'<option value="'+esc(id)+'"'+(id===E.ball?' selected':'')+'>'+esc(W.ballLbl?W.ballLbl(W.ballOf(id)):id)+'</option>').join('')+'</select></label>'+
      '<label>Brenner<select data-eco="burner"><option value="15"'+(+E.burner===15?' selected':'')+'>Single BMK-008 (15 kg)</option><option value="24"'+(+E.burner===24?' selected':'')+'>Doppel MK-32 (24 kg)</option></select></label>'+
      '<label>Worthington<input type="number" min="0" step="1" data-eco="wk" value="'+(+R.mix.WK||0)+'"></label><label>V70<input type="number" min="0" step="1" data-eco="v70" value="'+(+R.mix.VA70||0)+'"></label>'+
      '<label class="slot"><input type="checkbox" data-ecob="o2"'+(E.o2?' checked':'')+'> Sauerstoff ('+W.o2Kg(1+R.pax.length)+' kg)</label></div>'+
      '<div class="note">Eigene Ladung für den Eco Flight.</div></div>';
  }else{
    h+='<div class="card"><h2><span class="stn">2</span>Ballon und Flaschen</h2><div class="tw"><table><tr><th>aktiv</th><th>Typ</th><th>Volumen (m³)</th><th>max. Abfluggewicht (kg)</th><th>Hülle (kg)</th><th>Korb (kg)</th><th>Brenner</th><th>Kleinmaterial (kg)</th><th>Worthington</th><th>V70</th><th>Sauerstoff</th><th>Rüstmasse mit vollen Flaschen (kg)</th><th></th></tr>'+
      FL.map(b=>{const fm=Object.keys(b.cyl).reduce((a,k)=>{const c=W.cylOf(k);return a+(+b.cyl[k]||0)*(c.kg+c.empty)},0);
        return'<tr'+(SET.lift.ball===b.id?' class="sel"':'')+'><td><input type="radio" name="hotball" data-hball="'+b.id+'"'+(SET.lift.ball===b.id?' checked':'')+'></td><td>'+'<b>'+esc(W.ballLbl?W.ballLbl(b):(b.lbl||b.id))+'</b>'+(b.korb?'<div class="note">Korb '+esc(b.korb)+'</div>':'')+(b.chk?'<div class="note">bitte prüfen</div>':'')+'</td><td>'+fv(b,'vol',10,72)+'</td><td>'+fv(b,'mtow',1,70)+'</td><td>'+fv(b,'env',1)+'</td><td>'+fv(b,'bask',1)+'</td><td>'+burnSel(b)+'</td><td>'+fv(b,'misc',1,60)+'</td><td>'+cv(b,'WK')+'</td><td>'+cv(b,'VA70')+'</td><td>'+(b.o2?'ja':'–')+'</td><td>'+f0(b.env+b.bask+b.burn+b.misc+fm)+(b.o2?' + O₂':'')+'</td><td class="note">'+(b.src?esc(b.src):'')+(b.tpl&&b.tpl.src?'<br>'+esc(b.tpl.src):'')+Object.values(b.hinw||{}).map(t=>'<br>'+esc(t)).join('')+'</td></tr>'}).join('')+
      '</table></div><div class="row" style="margin-top:6px">'+(FL.length?'':'<div class="box l1">Noch kein eigener Ballon – gerechnet wird mit Beispielwerten (Vorlage M-120). Lege deinen Ballon im Profil an.</div>')+'<a class="btn" data-liftprof="1" href="profil.html#ballone">Ballone im Profil bearbeiten</a></div><div class="row" style="margin-top:8px"><b>An Bord'+(SET.lift.mix||SET.lift.o2!=null?' <span class="note">(abweichend vom Typ)</span>':'')+':</b>'+
      '<label>Worthington<input type="number" min="0" step="1" data-mix="WK" value="'+(+R.mix.WK||0)+'" style="width:52px"></label><label>V70<input type="number" min="0" step="1" data-mix="VA70" value="'+(+R.mix.VA70||0)+'" style="width:52px"></label>'+
      '<label><input type="checkbox" data-lo2="1"'+(R.o2?' checked':'')+'> Sauerstoff ('+W.o2Kg(1+R.pax.length)+' kg)</label>'+lnum('fill','Füllstand (%)',5)+
      (SET.lift.mix||SET.lift.o2!=null?'<button data-mixstd="1">als Standard für '+esc(R.b.id)+' speichern</button><button data-mixreset="1">wie Typ</button>':'')+'</div>'+
      '<details style="margin-top:8px"><summary><b>Flaschen</b> (Inhalt und Gewichte aus der Tabelle, änderbar)</summary><div class="tw"><table><tr><th>Flasche</th><th>Inhalt (l)</th><th>Propan voll (kg)</th><th>Flasche leer (kg)</th><th>voll gesamt (kg)</th></tr>'+
      CK.map(k=>{const c=W.cylOf(k),ci=(f,st)=>'<input type="number" step="'+st+'" data-cv="'+k+'|'+f+'" value="'+c[f]+'" style="width:60px">';return'<tr><td>'+esc(k==='WK'?'Worthington':'V70 (Schroeder VA 70)')+'</td><td>'+ci('l',1)+'</td><td>'+ci('kg',0.5)+'</td><td>'+ci('empty',0.5)+'</td><td>'+(c.kg+c.empty)+'</td></tr>'}).join('')+'</table></div></details>'+
      '<div class="note">Aktiven Ballon anklicken. Eigene Ballone: Name und alle Werte änderbar. Sauerstoff: +8 kg je 2 Personen. <b>M-145</b>: Hüllengewicht noch Standard.</div></div>';
  }
  /* 3 Besatzung und Gewichte */
  const PW=R.pax;
  if(eco){h+='<div class="card"><h2><span class="stn">3</span>Besatzung und Gewichte – Eco Flight</h2><div class="grid2"><label>Pilot (kg)<input type="number" step="1" data-eco="pilot" value="'+(+E.pilot||0)+'"></label><label>Passagiere (Anzahl)<input type="number" min="0" max="8" step="1" data-ecopn="1" value="'+PW.length+'"></label>'+PW.map((w,i)=>'<label>Passagier '+(i+1)+' (kg)<input type="number" min="1" step="1" data-ecopi="'+i+'" value="'+w+'"></label>').join('')+'</div></div>'}
  else h+='<div class="card"><h2><span class="stn">3</span>Besatzung und Gewichte</h2><div class="grid2">'+lnum('pilot','Pilot (kg)',1)+'<label>Passagiere (Anzahl)<input type="number" min="0" max="16" step="1" data-paxn="1" value="'+PW.length+'"></label>'+lnum('bag','Gepäck/Kleider je Passagier (kg)',1)+'</div>'+
    (PW.length?'<div class="row" style="margin-top:8px"><b>Gewicht je Passagier (kg):</b>'+PW.map((w,i)=>'<label>'+(i+1)+'.<input type="number" min="1" step="1" data-paxi="'+i+'" value="'+w+'" style="width:62px"></label>').join('')+'</div>':'')+'</div>';
  /* 4 Ergebnis */
  h+='<div class="card"><h2><span class="stn">4</span>Ergebnis</h2><div class="grid2">'+lnum('hmax','höchste Fahrthöhe (ü. M.)',50,route)+lnum('dur','Fahrtdauer (h)',0.25,route)+lnum('tenv','Hüllentemperatur (°C)',5)+'</div>'+
    '<div class="tw" style="margin-top:8px"><table><tr><th>Posten</th><th>kg</th></tr>'+
    '<tr><td>Hülle + Korb + Brenner + Kleinmaterial</td><td>'+f0(R.b.env+R.b.bask+R.b.burn+R.b.misc)+'</td></tr><tr><td>volle Flaschen: '+esc(R.parts.join(', ')||'keine')+' ('+L.fill+' %, '+f0(R.fuelKg)+' kg / '+f0(R.fuelL)+' l Propan)</td><td>'+f0(R.cylM)+'</td></tr>'+
    (R.o2?'<tr><td>Sauerstoff ('+(1+R.pax.length)+' Personen an Bord)</td><td>'+R.o2+'</td></tr>':'')+'<tr><td><b>Rüstmasse</b></td><td><b>'+f0(R.rmass)+'</b></td></tr><tr><td>Pilot + '+R.pax.length+' Passagiere</td><td>'+f0(R.people)+'</td></tr>'+(R.bag?'<tr><td>Gepäck/Kleider ('+R.pax.length+' × '+L.bag+' kg)</td><td>'+f0(R.bag)+'</td></tr>':'')+
    '<tr><td><b>Startgewicht</b> (max. Abfluggewicht '+R.b.mtow+' kg)</td><td><b>'+f0(R.total)+'</b></td></tr><tr><td>Landegewicht ohne Gas</td><td>'+f0(R.landMass)+'</td></tr>'+
    '<tr><td>benötigte Tragkraft je m³</td><td>'+R.need.toFixed(3)+'</td></tr><tr><td>Tragkraft auf '+L.hmax+' m (aussen '+R.tTop.toFixed(1)+' °C, Hülle '+L.tenv+' °C)</td><td>'+f0(R.liftH)+' <span class="note">('+R.lpmTop.toFixed(3)+'/m³)</span></td></tr>'+
    '<tr><td>Gasverbrauch ('+R.tGasStep+' °C auf 2000 m, '+L.dur+' h)</td><td>'+f0(R.lh)+' l/h · '+f0(R.use)+' l</td></tr><tr><td>Gasreserve nach '+L.dur+' h</td><td>'+f0(R.resL)+' l'+(R.resH!=null?' ≈ '+R.resH.toFixed(1)+' h':'')+'</td></tr></table></div>'+
    '<div class="note">Wie eure Tabelle „Tragkraft“. Massgebend: Flughandbuch und Wägebericht.</div></div>';
  /* 5 Gasballon */
  const GB=G.balloons||[],gi=(b,k)=>{const v=+b[k];if(b[k]==null||!isFinite(v))return'–';const UU=window.U;return k==='volume'?(UU?UU.fmt('vol',v):Math.round(v)+' m³'):(UU?UU.fmt('mass',v):Math.round(v)+' kg')};
  h+='<div class="card"><h2><span class="stn">5</span>Gasballon – Ballone, Besatzung und Ballast</h2><div class="tw"><table><tr><th>aktiv</th><th>Name</th><th>Volumen (m³)</th><th>Leermasse (kg)<br><span class="note">Hülle, Netz, Korb, Ausrüstung</span></th><th>max. Startmasse (kg)</th><th></th></tr>'+
    GB.map(b=>'<tr'+(G.ball===b.id?' class="sel"':'')+'><td><input type="radio" name="gasball" data-gbsel="'+esc(b.id)+'"'+(G.ball===b.id?' checked':'')+'></td><td><b>'+esc(b.id)+'</b></td><td>'+gi(b,'volume',10)+'</td><td>'+gi(b,'tot',1)+'</td><td>'+gi(b,'mtow',1)+'</td><td></td></tr>').join('')+
    '</table></div><div class="row" style="margin-top:6px"><a class="btn" href="profil.html#ballone">Ballone im Profil bearbeiten</a></div><div class="grid2" style="margin-top:8px">'+
    num('gas.crew','Besatzung',1)+num('gas.ballastKg','Ballast beim Start (kg)',25)+num('gas.reserveKg','Landereserve (kg)',5)+num('gas.lowH','Voller Ballast reicht (h tief)',1)+num('gas.sunsetPct','Ballast bei Sonnenuntergang (% der Masse)',0.5)+'</div>'+
    (FAR&&FAR.maxBallast?'<div class="note">'+esc(G.ball||'')+': Ballast max. bei '+G.crew+' Personen '+FAR.maxBallast(G)+' kg · Startmasse '+Math.round(FAR.mass0(G))+' kg · Verbrauch tief ≈ '+(FAR.mass0(G)*FAR.rateK(G)).toFixed(1)+' kg/h.</div>':'')+'</div>';
  el.innerHTML=h;
}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;
  if(t.dataset.mix){const v=Math.max(0,Math.round(+t.value||0)),m=Object.assign({},W.liftCalc(SET.lift).mix);if(v)m[t.dataset.mix]=v;else delete m[t.dataset.mix];SET.lift.mix=m;W.saveSet();render();rest();return}
  if(t.dataset.paxn||t.dataset.paxi){const P=String(SET.lift.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0);
    if(t.dataset.paxn){const n=Math.max(0,Math.min(16,Math.round(+t.value||0)));while(P.length<n)P.push(80);P.length=n}else{const v=Math.round(+t.value);if(v>0)P[+t.dataset.paxi]=v}
    SET.lift.pax=P.join(',');W.saveSet();render();rest();return}
  if(t.dataset.lo2){SET.lift.o2=t.checked;W.saveSet();render();rest();return}
  if(t.dataset.fo2){const id=t.dataset.fo2;SET.hot.fleet=SET.hot.fleet||{};(SET.hot.fleet[id]=SET.hot.fleet[id]||{}).o2=t.checked;W.saveSet();render();rest();return}
  if(t.dataset.mixadd){if(!t.value)return;const m=Object.assign({},W.liftCalc(SET.lift).mix);m[t.value]=1;SET.lift.mix=m;W.saveSet();render();rest();return}
  if(t.dataset.fv){const a=t.dataset.fv.split('|'),v=+t.value;if(v!==v)return;SET.hot.fleet=SET.hot.fleet||{};const o=SET.hot.fleet[a[0]]=SET.hot.fleet[a[0]]||{};
    if(a[1].startsWith('cyl.')){o.cyl=Object.assign({},W.ballOf(a[0]).cyl);o.cyl[a[1].slice(4)]=Math.max(0,Math.round(v))}else o[a[1]]=v;W.saveSet();render();rest();return}
  if(t.dataset.cv){const a=t.dataset.cv.split('|'),v=+t.value;if(v!==v)return;SET.hot.cyl=SET.hot.cyl||{};(SET.hot.cyl[a[0]]=SET.hot.cyl[a[0]]||{})[a[1]]=v;W.saveSet();render();return}
  if(t.dataset.fname){const o=t.dataset.fname,n=t.value.trim();const C=SET.hot.custom||[];if(!n||n===o||W.fleet().some(b=>b.id===n)){render();return}const b=C.find(x=>x.id===o);if(!b)return;b.id=n;
    if(SET.hot.fleet&&SET.hot.fleet[o]){SET.hot.fleet[n]=SET.hot.fleet[o];delete SET.hot.fleet[o]}if(SET.hot.ball===o)SET.hot.ball=n;if(SET.lift.ball===o)SET.lift.ball=n;if(SET.eco&&SET.eco.ball===o)SET.eco.ball=n;W.saveSet();render();rest();return}
  if(t.dataset.gball){SET.gas.ball=t.value;gasUpd();return}
  if(t.dataset.gbsel){SET.gas.ball=t.dataset.gbsel;gasUpd();return}
  if(t.dataset.gb){const a=t.dataset.gb.split('|'),v=+t.value;if(!(v>0))return;const b=SET.gas.balloons.find(x=>x.id===a[0]);if(b){b[a[1]]=v;gasUpd()}return}
  if(t.dataset.gbname){const o=t.dataset.gbname,n=t.value.trim(),L=SET.gas.balloons;if(!n||n===o||L.some(x=>x.id===n)){render();return}const b=L.find(x=>x.id===o);if(b){b.id=n;if(SET.gas.ball===o)SET.gas.ball=n;gasUpd()}return}
  if(t.dataset.hball){SET.hot.ball=SET.lift.ball=t.dataset.hball;SET.lift.mix=null;SET.lift.o2=null;W.saveSet();render();rest();return}
  if(t.dataset.gforbid){const G=SET.gas,k=t.dataset.gforbid;G.forbid=(G.forbid||[]).filter(x=>x!==k);if(t.checked)G.forbid.push(k);W.saveSet();render();return}
  if(t.dataset.lsrc){SET.lift.src=t.value;W.saveSet();render();return}
  if(t.dataset.eco||t.dataset.ecopn||t.dataset.ecopi||t.dataset.ecob){setTimeout(render,0);return}
  if(t.dataset.lv){const k=t.dataset.lv,v=t.dataset.str?t.value:+t.value;if(v!==v)return;SET.lift[k]=v;if(k==='ball'){SET.lift.mix=null;SET.lift.o2=null;SET.hot.ball=v}W.saveSet();render();rest();return}
  if(t.dataset.sv){const v=+t.value;if(v!==v)return;put(t.dataset.sv,v);W.saveSet();render();rest()}
  else if(t.dataset.sb){put(t.dataset.sb,t.checked);W.saveSet();render();rest()}});
function gasUpd(){window.BWF&&window.BWF.gasApply&&window.BWF.gasApply();W.saveSet();render();rest()}
function rest(){const F=window.BWF;try{F&&F.renderWeit&&F.renderWeit();F&&F.renderGas&&F.renderGas()}catch(e){}}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  /* Migration: Höchstmasse laut Handbuch übernehmen (eigene Kopie: Wert und Vorlage setzen; Teamvorlage: eigene Änderung der Höchstmasse entfernen) */
  const lk=t.closest('[data-legok]');if(lk){const id=lk.dataset.legok,b=W.ballOf(id),lg=b.legacy;if(lg){if(lg.own){const c=(SET.hot.custom||[]).find(x=>x.id===id);if(c){c.mtow=lg.neu;c.tpl=b.tpl;c.korb=lg.korb}}else{const o=(SET.hot.fleet||{})[id];if(o)delete o.mtow}W.saveSet();render();try{W.legacyHint()}catch(_){}}return}
  if(t.closest('[data-useload]')){W.ST.useData=null;renderSet();return}
  if(t.closest('#frei-add')){const m=($('#frei-mail').value||'').trim();if(m)frei({add:m});return}
  const fd=t.closest('[data-freidel]');if(fd){frei({del:fd.dataset.freidel});return}
  if(t.closest('[data-mixstd]')){const id=SET.lift.ball;SET.hot.fleet=SET.hot.fleet||{};const o=SET.hot.fleet[id]=SET.hot.fleet[id]||{};if(SET.lift.mix)o.cyl=Object.assign({},SET.lift.mix);if(SET.lift.o2!=null)o.o2=SET.lift.o2;SET.lift.mix=null;SET.lift.o2=null;W.saveSet();render();rest();return}
  if(t.closest('[data-mixreset]')){SET.lift.mix=null;SET.lift.o2=null;W.saveSet();render();rest();return}
  if(t.closest('[data-fadd]')){SET.hot.custom=SET.hot.custom||[];let k=1;while(W.fleet().some(b=>b.id==='Eigener '+k))k++;const id='Eigener '+k;SET.hot.custom.push({id,vol:3000,mtow:1200,bask:40,burn:24,env:90,misc:10,cyl:{WK:2},o2:false});SET.hot.ball=SET.lift.ball=id;SET.lift.mix=null;SET.lift.o2=null;W.saveSet();render();rest();return}
  const fdl=t.closest('[data-fdel]');if(fdl){const id=fdl.dataset.fdel;if(window.confirm&&!confirm('Ballon „'+id+'“ löschen?'))return;SET.hot.custom=(SET.hot.custom||[]).filter(b=>b.id!==id);if(SET.hot.fleet)delete SET.hot.fleet[id];if(SET.hot.ball===id)SET.hot.ball='M-120';if(SET.lift.ball===id)SET.lift.ball='M-120';W.saveSet();render();rest();return}
  if(t.closest('[data-gbadd]')){const L=SET.gas.balloons;let k=1;while(L.some(b=>b.id==='Gasballon '+k))k++;const F=window.FAR,q=F.tier(1000);L.push({id:'Gasballon '+k,volume:1000,tot:F.TOT[q],mtow:F.MAXM[q]});SET.gas.ball='Gasballon '+k;gasUpd();return}
  const gbd=t.closest('[data-gbdel]');if(gbd){const id=gbd.dataset.gbdel;if(window.confirm&&!confirm('Gasballon „'+id+'“ löschen?'))return;SET.gas.balloons=SET.gas.balloons.filter(b=>b.id!==id);gasUpd();return}
  const r=t.closest('[data-freset]');if(r){if(SET.hot.fleet)delete SET.hot.fleet[r.dataset.freset];W.saveSet();render();rest();return}
});
window.BWS={render};
render();
document.addEventListener('click',async e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-hardreload]');if(!b)return;b.disabled=true;b.textContent='lädt neu …';
  try{if(window.caches){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}}catch(_){}
  try{if(navigator.serviceWorker){const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.update().catch(()=>{})))}}catch(_){}
  try{location.replace(location.pathname+'?neu='+Date.now()+(location.hash||''))}catch(_){location.reload()}});
document.addEventListener('change',e=>{const t=e.target;if(t&&t.id==='use-month'){W.ST.useMonth=t.value;renderSet()}});
})();
