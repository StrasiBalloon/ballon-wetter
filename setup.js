/* Ballon-Wetter – Reiter „Einstellungen“: Wolkenregel, Heissluft- und Gasballon, Datenquellen und API-Schlüssel.
   Alle Werte liegen in SET (localStorage) und gelten für die nächste Berechnung in den anderen Reitern. */
(function(){
'use strict';
const W=window.BW,$=s=>document.querySelector(s),SET=W.SET,esc=W.esc;
const get=p=>p.split('.').reduce((o,k)=>o==null?o:o[k],SET);
const put=(p,v)=>{const ks=p.split('.');let o=SET;for(let i=0;i<ks.length-1;i++)o=o[ks[i]]=o[ks[i]]||{};o[ks[ks.length-1]]=v};
const UNIT={'far.maxAlt':'m','A.ceil':'m','gas.maxFt':'ft'};
const num=(p,l,st)=>{const v=get(p);return'<label>'+l+'<input type="number" step="'+st+'" data-sv="'+p+'"'+(UNIT[p]?' data-u="'+UNIT[p]+'"':'')+' value="'+(v==null?'':v)+'"></label>'};
const chk=(p,l)=>'<label><input type="checkbox" data-sb="'+p+'"'+(get(p)?' checked':'')+'> '+l+'</label>';

function render(){
  const el=$('#s-main');if(!el)return;
  const G=SET.gas||{},H=SET.hot,end=W.hotEnd(),FAR=window.FAR;
  let h='<div class="card"><h2>Wolken – gilt für alle Fahrten</h2><div class="row">'+chk('cloud.on','Fahrhöhe muss wolkenfrei sein')+'</div><div class="grid2">'+
    num('cloud.cov','„In Wolken“ ab Bedeckung (%)',5)+num('cloud.thru','Durchsteigen erlaubt bis Wolkendicke (m)',50)+'</div>'+
    '<div class="note">Gilt für Weitfahrt, Nachtfahrt, Schweiz/Baden-Württemberg, Alpenüberquerung und Gasballon: Die Rechnung wählt nur Fahrhöhen, auf denen die Modell-Bedeckung unter '+(SET.cloud.cov)+' % liegt. Ein Wechsel der Höhe durch eine Wolkenschicht ist erlaubt, solange die durchfahrene Wolke höchstens '+SET.cloud.thru+' m dick ist. In der Region zeigt der Modellvergleich je Höhe, ob die Trajektorie in Wolken liegt. Die Bedeckung je Druckfläche ist ein Modellwert (≈ 300–500 m Auflösung) – Sicht und VMC-Mindestwerte vor Ort selbst beurteilen.</div></div>';

  /* ---------- Heissluftballon: Flotte, Flaschen, Tragkraft (nach Blaser-Tabelle „Tragkraft.xlsm“) ---------- */
  const FL=W.FLEET0.map(b=>W.ballOf(b.id)),f0=x=>Math.round(x),CK=['WK','VA70'];
  const fv=(b,k,st,w)=>'<input type="number" step="'+st+'" data-fv="'+b.id+'|'+k+'" value="'+b[k]+'" style="width:'+(w||62)+'px">';
  const cv=(b,k)=>'<input type="number" min="0" step="1" data-fv="'+b.id+'|cyl.'+k+'" value="'+(+b.cyl[k]||0)+'" style="width:48px">';
  const mixTxt=m=>Object.keys(m).filter(k=>+m[k]>0).map(k=>m[k]+'× '+esc(W.cylOf(k).n)).join(', ')||'–';
  const burnSel=b=>'<select data-fv="'+b.id+'|burn" style="width:175px">'+[[15,'BMK-008 einfach 15 kg'],[24,'MK-32 doppelt 24 kg']].concat([15,24].includes(+b.burn)?[]:[[b.burn,b.burn+' kg']]).map(o=>'<option value="'+o[0]+'"'+(+b.burn===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select>';
  h+='<div class="card"><h2>Heissluftballon – unsere Ballone</h2><div class="tw"><table><tr><th>aktiv</th><th>Typ</th><th>Volumen (m³)</th><th>max. Abfluggewicht (kg)</th><th>Hülle (kg)</th><th>Korb (kg)</th><th>Brenner</th><th>Kleinmaterial (kg)</th><th>Worthington</th><th>V70</th><th>Sauerstoff</th><th>Rüstmasse mit vollen Flaschen (kg)</th><th></th></tr>'+
    FL.map(b=>{const fm=Object.keys(b.cyl).reduce((a,k)=>{const c=W.cylOf(k);return a+(+b.cyl[k]||0)*(c.kg+c.empty)},0);
      return'<tr'+(SET.hot.ball===b.id?' class="sel"':'')+'><td><input type="radio" name="hotball" data-hball="'+b.id+'"'+(SET.hot.ball===b.id?' checked':'')+'></td><td><b>'+b.id+'</b></td><td>'+fv(b,'vol',10,72)+'</td><td>'+fv(b,'mtow',1,70)+'</td><td>'+fv(b,'env',1)+'</td><td>'+fv(b,'bask',1)+'</td><td>'+burnSel(b)+'</td><td>'+fv(b,'misc',1,60)+'</td><td>'+cv(b,'WK')+'</td><td>'+cv(b,'VA70')+'</td><td><input type="checkbox" data-fo2="'+b.id+'"'+(b.o2?' checked':'')+'> ja</td><td>'+f0(b.env+b.bask+b.burn+b.misc+fm)+(b.o2?' + O₂':'')+'</td><td class="note">'+(b.src?esc(b.src):'')+(SET.hot.fleet&&SET.hot.fleet[b.id]?' <button data-freset="'+b.id+'">Standard</button>':'')+'</td></tr>'}).join('')+
    '</table></div><details style="margin-top:8px"><summary><b>Flaschen</b> (Inhalt und Gewichte aus der Tabelle, änderbar)</summary><div class="tw"><table><tr><th>Flasche</th><th>Inhalt (l)</th><th>Propan voll (kg)</th><th>Flasche leer (kg)</th><th>voll gesamt (kg)</th></tr>'+
    CK.map(k=>{const c=W.cylOf(k),ci=(f,st)=>'<input type="number" step="'+st+'" data-cv="'+k+'|'+f+'" value="'+c[f]+'" style="width:60px">';return'<tr><td>'+esc(k==='WK'?'Worthington':'V70 (Schroeder VA 70)')+'</td><td>'+ci('l',1)+'</td><td>'+ci('kg',0.5)+'</td><td>'+ci('empty',0.5)+'</td><td>'+(c.kg+c.empty)+'</td></tr>'}).join('')+'</table></div></details>'+
    '<div class="note">Flaschen-Setting je Typ frei einstellbar (Anzahl Worthington und V70). Sauerstoff „ja“: +8 kg bei bis zu 2 Personen an Bord, +16 kg bei 3–4 Personen (je weitere 2 Personen +8 kg). Hülle nach euren Angaben, Korb 40 kg, Brenner BMK-008 einfach 15 kg bzw. MK-32 doppelt 24 kg, Kleinmaterial 10 kg wie in der Tabelle. Volumen nach Ultramagic-Handbuch (die Tabelle rechnet mit gerundeten 2000 bzw. 3600 m³). <b>M-145</b>: Volumen und Abfluggewicht laut Handbuch, Hülle noch mit Standardgewicht (167 kg) – bitte euer Gewicht eintragen.</div></div>';
  /* Tragkraft-Rechner */
  const PW=String(SET.lift.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0),WX=W.liftWx(),L=Object.assign({},SET.lift,WX||{}),R=W.liftCalc(L),mix=R.mix,lnum=(k,l,st,w)=>'<label>'+l+'<input type="'+(w?'text':'number')+'" step="'+st+'" data-lv="'+k+'"'+(/^h(max|Low|High)$/.test(k)?' data-u="m"':'')+' value="'+(L[k]==null?'':esc(String(L[k])))+'"'+(w?' data-str="1" placeholder="z. B. 80, 75, 92"':'')+'></label>';
  h+='<div class="card"><h2>Tragkraft-Rechner (Heissluft)</h2><div class="grid2">'+
    '<label>Ballon<select data-lv="ball" data-str="1">'+FL.map(b=>'<option value="'+b.id+'"'+(L.ball===b.id?' selected':'')+'>'+b.id+'</option>').join('')+'</select></label>'+
    lnum('pilot','Pilot (kg)',1)+'<label>Passagiere (Anzahl)<input type="number" min="0" max="16" step="1" data-paxn="1" value="'+PW.length+'"></label>'+lnum('bag','Gepäck/Kleider je Passagier (kg)',1)+
    (WX?'':lnum('qnh','QNH Startplatz (hPa)',1)+lnum('hLow','Höhe 1 (ü. M.)',10)+lnum('tLow','Temperatur Höhe 1 (°C)',0.5)+lnum('hHigh','Höhe 2 (ü. M.)',50)+lnum('tHigh','Temperatur Höhe 2 (°C)',0.5))+
    lnum('hmax','höchste geplante Fahrthöhe (ü. M.)',50)+lnum('tenv','Hüllentemperatur (°C)',5)+lnum('dur','geplante Fahrtdauer (h)',0.25)+lnum('fill','Füllstand der Flaschen (%)',5)+
    '</div>'+(PW.length?'<div class="row" style="margin-top:8px"><b>Gewicht je Passagier (kg):</b>'+PW.map((w,i)=>'<label>'+(i+1)+'.<input type="number" min="1" step="1" data-paxi="'+i+'" value="'+w+'" style="width:62px"></label>').join('')+'</div>':'')+'<div class="row" style="margin-top:8px"><b>An Bord'+(L.mix||L.o2!=null?' <span class="note">(abweichend vom Typ)</span>':'')+':</b>'+
    '<label>Worthington<input type="number" min="0" step="1" data-mix="WK" value="'+(+mix.WK||0)+'" style="width:52px"></label><label>V70<input type="number" min="0" step="1" data-mix="VA70" value="'+(+mix.VA70||0)+'" style="width:52px"></label>'+
    '<label><input type="checkbox" data-lo2="1"'+(R.o2?' checked':'')+'> Sauerstoff ('+W.o2Kg(1+R.pax.length)+' kg)</label>'+
    (L.mix||L.o2!=null?'<button data-mixstd="1">als Standard für '+esc(R.b.id)+' speichern</button><button data-mixreset="1">wie Typ</button>':'')+'</div>'+
    '<div class="row" style="margin-top:8px">'+chk('lift.auto','Temperaturen und QNH immer aus dem Wettermodell')+'</div>'+
    (WX?'<div class="note"><b>Wettermodell:</b> '+esc(WX.wx.n)+', '+W.fDH(WX.wx.t)+' (Startplatz und Fenster aus dem Reiter Region) – QNH '+WX.qnh+' hPa, '+WX.prof.map(p=>p[1].toFixed(1)+' °C auf '+Math.round(p[0])+' m').join(' · ')+'. Wechselst du dort Tag, Fenster oder Startplatz, rechnet die Tragkraft mit den neuen Werten.</div>'
      :'<div class="note">'+(L.auto===false?'Handwerte aktiv.':'Noch keine Wetterdaten – im Reiter Region laden; bis dahin gelten die Handwerte.')+'</div>')+'</div>';
  const lvC=R.surplus>=50&&R.mtowOk?0:R.surplus>=0&&R.mtowOk?1:2,reach=R.hMaxOk!=null&&R.hMaxOk>=L.hmax;
  h+='<div class="hero l'+lvC+'"><div class="big">'+(R.surplus>=0?'Überschüssige Tragkraft '+f0(R.surplus)+' kg':'Tragkraft fehlt '+f0(-R.surplus)+' kg')+' auf '+L.hmax+' m · max. Fahrthöhe '+(R.hMaxOk==null?'–':R.hMaxOk+' m')+'</div><div class="note">'+(reach?'Die gewünschte Fahrthöhe kann erreicht werden.':'Die gewünschte Fahrthöhe kann nicht erreicht werden – Gewicht reduzieren oder tiefer fahren.')+(R.mtowOk?'':' <b>Startgewicht über dem max. Abfluggewicht ('+R.b.mtow+' kg)!</b>')+'</div></div>'+
    '<div class="tw"><table><tr><th>Posten</th><th>kg</th></tr>'+
    '<tr><td>Hülle + Korb + Brenner + Kleinmaterial</td><td>'+f0(R.b.env+R.b.bask+R.b.burn+R.b.misc)+'</td></tr><tr><td>volle Flaschen: '+esc(R.parts.join(', ')||'keine')+' ('+L.fill+' %, '+f0(R.fuelKg)+' kg / '+f0(R.fuelL)+' l Propan)</td><td>'+f0(R.cylM)+'</td></tr>'+
    (R.o2?'<tr><td>Sauerstoff ('+(1+R.pax.length)+' Personen an Bord)</td><td>'+R.o2+'</td></tr>':'')+'<tr><td><b>Rüstmasse</b></td><td><b>'+f0(R.rmass)+'</b></td></tr><tr><td>Pilot + '+R.pax.length+' Passagiere</td><td>'+f0(R.people)+'</td></tr><tr><td>Gepäck/Kleider ('+R.pax.length+' × '+L.bag+' kg)</td><td>'+f0(R.bag)+'</td></tr>'+
    '<tr><td><b>Startgewicht</b> (max. Abfluggewicht '+R.b.mtow+' kg)</td><td><b>'+f0(R.total)+'</b></td></tr><tr><td>Landegewicht ohne Gas</td><td>'+f0(R.landMass)+'</td></tr>'+
    '<tr><td>benötigte Tragkraft je m³</td><td>'+R.need.toFixed(3)+'</td></tr><tr><td>Tragkraft auf '+L.hmax+' m (aussen '+R.tTop.toFixed(1)+' °C, Hülle '+L.tenv+' °C)</td><td>'+f0(R.liftH)+' <span class="note">('+R.lpmTop.toFixed(3)+'/m³)</span></td></tr>'+
    '<tr><td>Gasverbrauch ('+R.tGasStep+' °C auf 2000 m, '+L.dur+' h)</td><td>'+f0(R.lh)+' l/h · '+f0(R.use)+' l</td></tr><tr><td>Gasreserve nach '+L.dur+' h</td><td>'+f0(R.resL)+' l'+(R.resH!=null?' ≈ '+R.resH.toFixed(1)+' h':'')+'</td></tr></table></div>'+
    '<div class="note">Rechenweg wie Blatt „Tragkraft“ eurer Tabelle: Temperaturgradient aus den zwei Höhen ('+R.grad.toFixed(2)+' °C/100 m), Luftdruck aus dem QNH, Luftdichte 0,3485 · p / T, Tragkraft je m³ = Dichte × (T<sub>Hülle</sub> − T<sub>aussen</sub>) / (273,15 + T<sub>Hülle</sub>); max. Fahrthöhe in 100-m-Schritten wie in der Tabelle. Gasverbrauch aus Blatt „Gasverbrauch“ (l/h je Ballon bei −10 … 25 °C auf 2000 m), umgerechnet auf das Startgewicht. Massgebend bleiben Flughandbuch, Wägebericht und eure Ladeliste.</div></div>';

  const B0=W.ballOf(SET.hot.ball);
  h+='<div class="card"><h2>Heissluftballon – Fahrtgrenzen</h2><div class="grid2">'+
    num('hot.res','Reserve bei der Landung (%)',5)+num('std.climb','Steigrate max. (m/s)',0.5)+num('std.sink','Sinkrate max. (m/s)',0.5)+num('far.maxAlt','Höhe max. Weit-/Nachtfahrt (MSL)',100)+num('A.ceil','Höhenlimit Alpenüberquerung (MSL)',100)+num('far.clr','Mindestabstand zum Gelände (m)',50)+
    '</div><div class="row" style="margin-top:6px">'+chk('hot.useFuel','Fahrzeit aus dem Gasvorrat des aktiven Ballons begrenzen')+'</div>'+
    '<div class="note">Aktiver Ballon '+B0.id+': '+mixTxt(SET.lift.ball===B0.id&&SET.lift.mix||B0.cyl)+' → <b>Fahrzeit höchstens '+end.toFixed(1)+' h</b> (Verbrauch wie im Tragkraft-Rechner, Reserve '+H.res+' %)'+(H.useFuel?' – begrenzt Weitfahrt, Nachtfahrt, Schweiz/Baden-Württemberg und Alpenüberquerung zusätzlich zu deren eigener Höchstdauer.':' – Begrenzung ausgeschaltet.')+'</div></div>';

  h+='<div class="card"><h2>Gasballon</h2><div class="grid2">'+
    num('gas.volume','Hülle (m³)',10)+num('gas.crew','Besatzung',1)+num('gas.ballastKg','Ballast beim Start (kg)',25)+num('gas.reserveKg','Landereserve (kg)',5)+num('gas.lowH','Voller Ballast reicht (h tief)',1)+
    num('gas.maxFt','Höhe max. (MSL)',500)+num('gas.seaReserveH','Nach Meer noch Ballast für (h)',0.5)+num('gas.launchWind','Startwind max. (km/h)',1)+num('gas.launchGust','Startböen max. (km/h)',1)+'</div>'+
    (FAR&&FAR.maxBallast?'<div class="note">Ballast max. bei '+G.crew+' Personen: '+FAR.maxBallast(G)+' kg · Startmasse '+Math.round(FAR.mass0(G))+' kg · Verbrauch tief ≈ '+(FAR.mass0(G)*FAR.rateK(G)).toFixed(1)+' kg/h (Modell aus Race Control, Flughandbuch NL-STU). Fahrtdauer, Startzeiten und Startorte stellst du im Reiter Gasballon ein.</div>':'')+'</div>';
  h+='<div class="note" style="margin:0 4px 10px">Änderungen werden sofort gespeichert und gelten bei der nächsten Berechnung („berechnen“ im jeweiligen Reiter).</div>';
  el.innerHTML=h;
  const k=$('#s-keys');if(k&&W.outsideBox)k.innerHTML=W.outsideBox();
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
  if(t.dataset.hball){SET.hot.ball=t.dataset.hball;W.saveSet();render();rest();return}
  if(t.dataset.lv){const k=t.dataset.lv,v=t.dataset.str?t.value:+t.value;if(v!==v)return;SET.lift[k]=v;if(k==='ball'){SET.lift.mix=null;SET.lift.o2=null}W.saveSet();render();return}
  if(t.dataset.sv){const v=+t.value;if(v!==v)return;put(t.dataset.sv,v);W.saveSet();render();rest()}
  else if(t.dataset.sb){put(t.dataset.sb,t.checked);W.saveSet();render();rest()}});
function rest(){const F=window.BWF;try{F&&F.renderWeit&&F.renderWeit();F&&F.renderGas&&F.renderGas()}catch(e){}}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('[data-mixstd]')){const id=SET.lift.ball;SET.hot.fleet=SET.hot.fleet||{};const o=SET.hot.fleet[id]=SET.hot.fleet[id]||{};if(SET.lift.mix)o.cyl=Object.assign({},SET.lift.mix);if(SET.lift.o2!=null)o.o2=SET.lift.o2;SET.lift.mix=null;SET.lift.o2=null;W.saveSet();render();rest();return}
  if(t.closest('[data-mixreset]')){SET.lift.mix=null;SET.lift.o2=null;W.saveSet();render();rest();return}
  const r=t.closest('[data-freset]');if(r){if(SET.hot.fleet)delete SET.hot.fleet[r.dataset.freset];W.saveSet();render();rest();return}
});
window.BWS={render};
render();
})();
