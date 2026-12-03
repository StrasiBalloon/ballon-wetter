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

  h+='<div class="card"><h2>Heissluftballon</h2><div class="grid2">'+
    num('hot.vol','Hüllenvolumen (m³)',50)+num('hot.cyl','Gasflaschen (Anzahl)',1)+num('hot.cylKg','Propan je Flasche (kg)',1)+num('hot.burn','Verbrauch (kg/h)',1)+num('hot.res','Reserve bei der Landung (%)',5)+
    num('std.climb','Steigrate max. (m/s)',0.5)+num('std.sink','Sinkrate max. (m/s)',0.5)+num('far.maxAlt','Höhe max. Weit-/Nachtfahrt (m MSL)',100)+num('A.ceil','Höhenlimit Alpenüberquerung (m MSL)',100)+num('far.clr','Mindestabstand zum Gelände (m)',50)+
    '</div><div class="row" style="margin-top:6px">'+chk('hot.useFuel','Fahrzeit aus dem Gasvorrat begrenzen')+'</div>'+
    '<div class="note">Gasvorrat '+(H.cyl*H.cylKg)+' kg, nutzbar bis zur Reserve '+Math.round(H.cyl*H.cylKg*(1-H.res/100))+' kg → <b>Fahrzeit höchstens '+end.toFixed(1)+' h</b>'+(H.useFuel?' – begrenzt Weitfahrt, Nachtfahrt, Schweiz/Baden-Württemberg und Alpenüberquerung zusätzlich zu deren eigener Höchstdauer.':' (Begrenzung ausgeschaltet).')+' Der Verbrauch hängt stark von Temperatur, Beladung und Fahrweise ab – mit dem eigenen Erfahrungswert rechnen.</div></div>';

  h+='<div class="card"><h2>Gasballon</h2><div class="grid2">'+
    num('gas.volume','Hülle (m³)',10)+num('gas.crew','Besatzung',1)+num('gas.ballastKg','Ballast beim Start (kg)',25)+num('gas.reserveKg','Landereserve (kg)',5)+num('gas.lowH','Voller Ballast reicht (h tief)',1)+
    num('gas.maxFt','Höhe max. (ft)',500)+num('gas.seaReserveH','Nach Meer noch Ballast für (h)',0.5)+num('gas.launchWind','Startwind max. (km/h)',1)+num('gas.launchGust','Startböen max. (km/h)',1)+'</div>'+
    (FAR&&FAR.maxBallast?'<div class="note">Ballast max. bei '+G.crew+' Personen: '+FAR.maxBallast(G)+' kg · Startmasse '+Math.round(FAR.mass0(G))+' kg · Verbrauch tief ≈ '+(FAR.mass0(G)*FAR.rateK(G)).toFixed(1)+' kg/h (Modell aus Race Control, Flughandbuch NL-STU). Fahrtdauer, Startzeiten und Startorte stellst du im Reiter Gasballon ein.</div>':'')+'</div>';
  h+='<div class="note" style="margin:0 4px 10px">Änderungen werden sofort gespeichert und gelten bei der nächsten Berechnung („berechnen“ im jeweiligen Reiter).</div>';
  el.innerHTML=h;
  const k=$('#s-keys');if(k&&W.outsideBox)k.innerHTML=W.outsideBox();
}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;
  if(t.dataset.sv){const v=+t.value;if(v!==v)return;put(t.dataset.sv,v);W.saveSet();render();rest()}
  else if(t.dataset.sb){put(t.dataset.sb,t.checked);W.saveSet();render();rest()}});
function rest(){const F=window.BWF;try{F&&F.renderWeit&&F.renderWeit();F&&F.renderGas&&F.renderGas()}catch(e){}}
window.BWS={render};
render();
})();
