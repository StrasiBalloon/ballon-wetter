/* Ballon-Wetter – Reiter „Einstellungen“: Wolkenregel, Heissluft- und Gasballon, Datenquellen und API-Schlüssel.
   Alle Werte liegen in SET (localStorage) und gelten für die nächste Berechnung in den anderen Reitern. */
(function(){
'use strict';
const W=window.BW,$=s=>document.querySelector(s),SET=W.SET,esc=W.esc;
const get=p=>p.split('.').reduce((o,k)=>o==null?o:o[k],SET);
const put=(p,v)=>{const ks=p.split('.');let o=SET;for(let i=0;i<ks.length-1;i++)o=o[ks[i]]=o[ks[i]]||{};o[ks[ks.length-1]]=v};
const num=(p,l,st)=>{const v=get(p);return'<label>'+l+'<input type="number" step="'+st+'" data-sv="'+p+'" value="'+(v==null?'':v)+'"></label>'};
const chk=(p,l)=>'<label><input type="checkbox" data-sb="'+p+'"'+(get(p)?' checked':'')+'> '+l+'</label>';

function render(){
  const el=$('#s-main');if(!el)return;
  const G=SET.gas||{},H=SET.hot,end=W.hotEnd(),FAR=window.FAR;
  let h='<div class="card"><h2>Wolken – gilt für alle Fahrten</h2><div class="row">'+chk('cloud.on','Fahrhöhe muss wolkenfrei sein')+'</div><div class="grid2">'+
    num('cloud.cov','„In Wolken“ ab Bedeckung (%)',5)+num('cloud.thru','Durchsteigen erlaubt bis Wolkendicke (m)',50)+'</div>'+
    '<div class="note">Gilt für Weitfahrt, Nachtfahrt, Schweiz/Baden-Württemberg, Alpenüberquerung und Gasballon: Die Rechnung wählt nur Fahrhöhen, auf denen die Modell-Bedeckung unter '+(SET.cloud.cov)+' % liegt. Ein Wechsel der Höhe durch eine Wolkenschicht ist erlaubt, solange die durchfahrene Wolke höchstens '+SET.cloud.thru+' m dick ist. In der Region zeigt der Modellvergleich je Höhe, ob die Trajektorie in Wolken liegt. Die Bedeckung je Druckfläche ist ein Modellwert (≈ 300–500 m Auflösung) – Sicht und VMC-Mindestwerte vor Ort selbst beurteilen.</div></div>';

  /* ---------- Heissluftballon: Flotte, Flaschen, Tragkraft ---------- */
  const FL=W.FLEET0.map(b=>W.ballOf(b.id)),fv=(b,k,st,w)=>'<input type="number" step="'+st+'" data-fv="'+b.id+'|'+k+'" value="'+b[k]+'" style="width:'+(w||70)+'px">';
  h+='<div class="card"><h2>Heissluftballon – unsere Ballone</h2><div class="tw"><table><tr><th>aktiv</th><th>Ballon</th><th>Volumen (m³)</th><th>Hülle (kg)</th><th>Korb (kg)</th><th>Brenner (kg)</th><th>Leermasse (kg)</th><th>Lmax (kg)</th><th>Flaschen</th><th>Verbrauch (kg/h)</th><th>Quelle</th></tr>'+
    FL.map(b=>'<tr'+(SET.hot.ball===b.id?' class="sel"':'')+'><td><input type="radio" name="hotball" data-hball="'+b.id+'"'+(SET.hot.ball===b.id?' checked':'')+'></td><td><b>'+b.id+'</b></td><td>'+fv(b,'vol',1,80)+'</td><td>'+fv(b,'env',1)+'</td><td>'+fv(b,'bask',1)+'</td><td>'+fv(b,'burn',1)+'</td><td>'+(b.env+b.bask+b.burn)+'</td><td>'+fv(b,'lmax',1,80)+'</td><td><select data-fv="'+b.id+'|cyl">'+Object.keys(W.CYL0).map(k=>'<option value="'+k+'"'+(b.cyl===k?' selected':'')+'>'+(k==='W'?'Worthington':k)+'</option>').join('')+'</select> × '+fv(b,'n',1,50)+'</td><td>'+fv(b,'use',1,60)+'</td><td class="note">'+esc(b.src)+(SET.hot.fleet&&SET.hot.fleet[b.id]?' <button data-freset="'+b.id+'">Standard</button>':'')+'</td></tr>').join('')+
    '</table></div><div class="row" style="margin-top:8px"><b>Flaschen:</b>'+Object.keys(W.CYL0).map(k=>{const c=W.cylOf(k);return'<span>'+esc(c.n)+': leer <input type="number" step="0.5" data-cv="'+k+'|empty" value="'+c.empty+'" style="width:60px"> kg, voll <input type="number" step="0.5" data-cv="'+k+'|full" value="'+c.full+'" style="width:60px"> kg → '+(c.full-c.empty)+' kg Propan</span>'}).join(' · ')+'</div>'+
    '<div class="note">Volumen und Lmax (höchste zulässige Gesamtmasse) aus dem Ultramagic-Flughandbuch FM04 Rev. 30 bzw. Supplement 46 (B-Serie); Hüllengewichte nach euren Angaben, Korb 40 kg, Brenner nach Handbuch (MK-21 einfach 17 kg, doppelt 24 kg – bitte an euren Brenner anpassen). <b>M-140</b> gibt es im Handbuch nicht – eingetragen sind die Werte der M-145. Die <b>V70-Flasche</b> ist ein Schätzwert, bitte Leer- und Vollgewicht eintragen. Verbrauch je Ballon ist ein Erfahrungs-Schätzwert.</div></div>';
  /* Tragkraft-Rechner */
  const L=SET.lift,R=W.liftCalc(L),lnum=(k,l,st)=>'<label>'+l+'<input type="number" step="'+st+'" data-lv="'+k+'" value="'+(L[k]==null?'':L[k])+'"></label>',f0=x=>Math.round(x);
  h+='<div class="card"><h2>Tragkraft-Rechner (Heissluft)</h2><div class="grid2">'+
    '<label>Ballon<select data-lv="ball" data-str="1">'+FL.map(b=>'<option'+(L.ball===b.id?' selected':'')+'>'+b.id+'</option>').join('')+'</select></label>'+
    '<label>Flaschen<select data-lv="cyl" data-str="1"><option value="">wie Ballon ('+(R.b.cyl==='W'?'Worthington':R.b.cyl)+')</option>'+Object.keys(W.CYL0).map(k=>'<option value="'+k+'"'+(L.cyl===k?' selected':'')+'>'+(k==='W'?'Worthington':k)+'</option>').join('')+'</select></label>'+
    lnum('n','Anzahl Flaschen (0 = wie Ballon)',1)+lnum('fill','Füllstand (%)',5)+lnum('pilot','Pilot (kg)',1)+lnum('pax','Passagiere',1)+lnum('paxKg','je Passagier (kg)',1)+lnum('extra','Zusatzlast (kg)',1)+
    lnum('h0','Starthöhe (m ü. M.)',10)+lnum('t0','Temperatur am Start (°C)',1)+lnum('hmax','geplante Höchsthöhe (m ü. M.)',50)+lnum('tenv','Hüllentemperatur (°C)',5)+
    '</div><div class="row" style="margin-top:6px"><button data-liftwx="1">Starthöhe und Temperatur aus der Prognose (Region, gewähltes Fenster)</button><span class="note">'+esc(SET.liftNote||'')+'</span></div>';
  const lvC=R.free>=50?0:R.free>=0?1:2;
  h+='<div class="hero l'+lvC+'"><div class="big">'+(R.free>=0?'Freie Tragkraft '+f0(R.free)+' kg':'Überladen um '+f0(-R.free)+' kg')+' · max. '+R.maxPax+' Passagiere à '+L.paxKg+' kg</div><div class="note">'+R.b.id+' · '+R.n+' × '+esc(R.c.n)+' · Grenze '+(R.byLmax?'Lmax des Handbuchs':'Auftrieb bei '+L.tenv+' °C auf '+L.hmax+' m')+'</div></div>'+
    '<div class="tw"><table><tr><th>Posten</th><th>kg</th></tr>'+
    '<tr><td>Auftrieb auf '+L.hmax+' m (Aussentemperatur dort '+R.tTop.toFixed(1)+' °C, Hülle '+L.tenv+' °C)</td><td>'+f0(R.lift)+'</td></tr><tr><td class="note">zum Vergleich am Start ('+L.h0+' m, '+L.t0+' °C)</td><td class="note">'+f0(R.lift0)+'</td></tr>'+
    '<tr><td>Lmax laut Handbuch</td><td>'+R.b.lmax+'</td></tr><tr><td><b>zulässige Gesamtmasse (kleinerer Wert)</b></td><td><b>'+f0(R.limit)+'</b></td></tr>'+
    '<tr><td>Hülle + Korb + Brenner</td><td>'+f0(R.empty)+'</td></tr><tr><td>Flaschen inkl. '+f0(R.fuel)+' kg Propan ('+L.fill+' %)</td><td>'+f0(R.cylM)+'</td></tr><tr><td>Pilot + '+L.pax+' Passagiere</td><td>'+f0(R.people)+'</td></tr><tr><td>Zusatzlast</td><td>'+f0(L.extra||0)+'</td></tr>'+
    '<tr><td><b>Gesamtmasse</b></td><td><b>'+f0(R.total)+'</b></td></tr></table></div>'+
    '<div class="note">Rechnung wie Ultramagic-Ladediagramm (FM04 Kap. 5.3): Auftrieb = Volumen × Dichteunterschied Aussenluft/Hüllenluft bei 100 °C, Aussentemperatur ab Start mit der Standardatmosphäre (−0,65 °C/100 m) bis zur geplanten Höchsthöhe. Geprüft am Handbuch-Beispiel (H-65, 20 °C, 300 m → 3000 m: 426 kg). '+(R.endH!=null?'Fahrzeit aus Gasvorrat ≈ '+R.endH.toFixed(1)+' h (Reserve '+SET.hot.res+' %, Verbrauch '+R.b.use+' kg/h). ':'')+'Massgebend sind Flughandbuch, Wägebericht und eure Ladeliste.</div></div>';

  const B0=W.ballOf(SET.hot.ball);
  h+='<div class="card"><h2>Heissluftballon – Fahrtgrenzen</h2><div class="grid2">'+
    num('hot.res','Reserve bei der Landung (%)',5)+num('std.climb','Steigrate max. (m/s)',0.5)+num('std.sink','Sinkrate max. (m/s)',0.5)+num('far.maxAlt','Höhe max. Weit-/Nachtfahrt (m MSL)',100)+num('A.ceil','Höhenlimit Alpenüberquerung (m MSL)',100)+num('far.clr','Mindestabstand zum Gelände (m)',50)+
    '</div><div class="row" style="margin-top:6px">'+chk('hot.useFuel','Fahrzeit aus dem Gasvorrat des aktiven Ballons begrenzen')+'</div>'+
    '<div class="note">Aktiver Ballon '+B0.id+': '+B0.n+' × '+esc(W.cylOf(B0.cyl).n)+' → <b>Fahrzeit höchstens '+end.toFixed(1)+' h</b> (Verbrauch '+B0.use+' kg/h, Reserve '+H.res+' %)'+(H.useFuel?' – begrenzt Weitfahrt, Nachtfahrt, Schweiz/Baden-Württemberg und Alpenüberquerung zusätzlich zu deren eigener Höchstdauer.':' – Begrenzung ausgeschaltet.')+'</div></div>';

  h+='<div class="card"><h2>Gasballon</h2><div class="grid2">'+
    num('gas.volume','Hülle (m³)',10)+num('gas.crew','Besatzung',1)+num('gas.ballastKg','Ballast beim Start (kg)',25)+num('gas.reserveKg','Landereserve (kg)',5)+num('gas.lowH','Voller Ballast reicht (h tief)',1)+
    num('gas.maxFt','Höhe max. (ft)',500)+num('gas.seaReserveH','Nach Meer noch Ballast für (h)',0.5)+num('gas.launchWind','Startwind max. (km/h)',1)+num('gas.launchGust','Startböen max. (km/h)',1)+'</div>'+
    (FAR&&FAR.maxBallast?'<div class="note">Ballast max. bei '+G.crew+' Personen: '+FAR.maxBallast(G)+' kg · Startmasse '+Math.round(FAR.mass0(G))+' kg · Verbrauch tief ≈ '+(FAR.mass0(G)*FAR.rateK(G)).toFixed(1)+' kg/h (Modell aus Race Control, Flughandbuch NL-STU). Fahrtdauer, Startzeiten und Startorte stellst du im Reiter Gasballon ein.</div>':'')+'</div>';
  h+='<div class="note" style="margin:0 4px 10px">Änderungen werden sofort gespeichert und gelten bei der nächsten Berechnung („berechnen“ im jeweiligen Reiter).</div>';
  el.innerHTML=h;
  const k=$('#s-keys');if(k&&W.outsideBox)k.innerHTML=W.outsideBox();
}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;
  if(t.dataset.fv){const a=t.dataset.fv.split('|'),v=a[1]==='cyl'?t.value:+t.value;if(v!==v)return;SET.hot.fleet=SET.hot.fleet||{};(SET.hot.fleet[a[0]]=SET.hot.fleet[a[0]]||{})[a[1]]=v;W.saveSet();render();rest();return}
  if(t.dataset.cv){const a=t.dataset.cv.split('|'),v=+t.value;if(v!==v)return;SET.hot.cyl=SET.hot.cyl||{};(SET.hot.cyl[a[0]]=SET.hot.cyl[a[0]]||{})[a[1]]=v;W.saveSet();render();return}
  if(t.dataset.hball){SET.hot.ball=t.dataset.hball;W.saveSet();render();rest();return}
  if(t.dataset.lv){const k=t.dataset.lv,v=t.dataset.str?t.value:+t.value;if(v!==v)return;SET.lift[k]=v;if(k==='ball'){SET.lift.cyl='';SET.lift.n=0}W.saveSet();render();return}
  if(t.dataset.sv){const v=+t.value;if(v!==v)return;put(t.dataset.sv,v);W.saveSet();render();rest()}
  else if(t.dataset.sb){put(t.dataset.sb,t.checked);W.saveSet();render();rest()}});
function rest(){const F=window.BWF;try{F&&F.renderWeit&&F.renderWeit();F&&F.renderGas&&F.renderGas()}catch(e){}}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  const r=t.closest('[data-freset]');if(r){if(SET.hot.fleet)delete SET.hot.fleet[r.dataset.freset];W.saveSet();render();rest();return}
  if(t.closest('[data-liftwx]')){const S=W.S1&&W.S1(W.Q.site);if(!S||!S.daily){SET.liftNote='Erst im Reiter Region die Wetterdaten laden.';render();return}
    const d=W.Q.day||0,ev=window.B.evalWin(S,d,W.Q.win||'am',SET.th);const i=ev&&ev.idx?ev.idx[0]:0,T=S.h.temperature_2m[i];
    SET.lift.h0=Math.round(S.elev||570);if(T!=null)SET.lift.t0=Math.round(T);SET.liftNote='Übernommen: '+S.n+', '+W.fDH(S.t[i])+' – '+SET.lift.t0+' °C auf '+SET.lift.h0+' m';W.saveSet();render()}});
window.BWS={render};
render();
})();
