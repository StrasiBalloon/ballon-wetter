/* Balloon Manager – Einheiten an EINER Stelle. Intern rechnet alles in SI (m, m/s, °C, kg, m, Pa→hPa, m³);
   umgerechnet wird nur hier, für die Anzeige (U.fmt, U.to) und für Eingaben (U.parse, U.from). Je Grösse frei wählbar, gespeichert in den
   Einstellungen (SET.units – damit im Konto und auf jedem Gerät gleich). Vorschlag nach Land bei der Einrichtung (U.suggest).
   Läuft im Browser (window.U) und in Node (module.exports). */
(function(root){
'use strict';
/* Faktor: 1 Anzeige-Einheit = f SI-Einheiten */
const K={
  alt:{si:'m',u:{m:1,ft:0.3048}},
  wind:{si:'m/s',u:{'km/h':1/3.6,kt:1852/3600,'m/s':1,mph:0.44704}},
  temp:{si:'°C',u:{'°C':1,'°F':1}},
  mass:{si:'kg',u:{kg:1,lb:0.45359237}},
  dist:{si:'km',u:{km:1,NM:1.852,mi:1.609344}},
  press:{si:'hPa',u:{hPa:1,inHg:33.8638866667}},
  vol:{si:'m³',u:{'m³':1,'ft³':0.028316846592}}
};
const DEF={alt:'m',wind:'km/h',temp:'°C',mass:'kg',dist:'km',press:'hPa',vol:'m³'};
/* Schreibweisen bei der Eingabe */
const ALIAS={'ft':'ft','fuss':'ft','fuß':'ft','feet':'ft','foot':'ft','m':'m','meter':'m','metre':'m','km/h':'km/h','kmh':'km/h','kph':'km/h','kt':'kt','kts':'kt','knoten':'kt','knots':'kt','m/s':'m/s','ms':'m/s','mph':'mph',
  '°c':'°C','c':'°C','°f':'°F','f':'°F','kg':'kg','lb':'lb','lbs':'lb','km':'km','nm':'NM','sm':'mi','mi':'mi','miles':'mi','hpa':'hPa','mbar':'hPa','mb':'hPa','inhg':'inHg','in':'inHg','m³':'m³','m3':'m³','cbm':'m³','ft³':'ft³','ft3':'ft³','cuft':'ft³','cu ft':'ft³','cf':'ft³'};
let cur=Object.assign({},DEF);
function set(o){cur=Object.assign({},DEF);for(const k in o||{})if(K[k]&&K[k].u[o[k]])cur[k]=o[k];return cur}
const unit=k=>cur[k]||DEF[k];
/* SI → Anzeige-Zahl */
function to(k,v,u){if(v==null||!isFinite(+v))return null;u=u||unit(k);v=+v;if(k==='temp')return u==='°F'?v*9/5+32:v;return v/K[k].u[u]}
/* Anzeige-Zahl → SI */
function from(k,v,u){if(v==null||!isFinite(+v))return null;u=u||unit(k);v=+v;if(k==='temp')return u==='°F'?(v-32)*5/9:v;return v*K[k].u[u]}
/* sinnvolle Stellen je Grösse/Einheit */
const DEC={alt:0,wind:0,temp:0,mass:0,dist:1,press:{hPa:0,inHg:2},vol:0};
const grp=(n,d)=>{const s=Math.abs(n).toFixed(d),[a,b]=s.split('.');return(n<0?'-':'')+a.replace(/\B(?=(\d{3})+(?!\d))/g,"'")+(b?'.'+b:'')};
function fmt(k,v,o){o=o||{};const u=o.u||unit(k),x=to(k,v,u);if(x==null)return'–';const d=o.dec!=null?o.dec:typeof DEC[k]==='object'?DEC[k][u]:DEC[k];return grp(x,d)+(o.bare?'':(u.startsWith('°')?'':' ')+u)}
/* Eingabe lesen: «105'000 cu ft», «3000 ft», «12 kt», «1'500» (ohne Einheit = gewählte Einheit) → SI-Wert oder null */
function parse(k,s){if(s==null)return null;if(typeof s==='number')return from(k,s);const t=String(s).trim().replace(/[’' \s](?=\d{3}\b)/g,'').replace(',','.');
  const m=/^(-?\d+(?:\.\d+)?)\s*(.*)$/.exec(t);if(!m)return null;const w=m[2].trim().toLowerCase().replace(/\s+/g,' ');let u=unit(k);
  if(w){const a=ALIAS[w]||ALIAS[w.replace(/\s/g,'')];if(!a||!(a in K[k].u))return null;u=a}return from(k,+m[1],u)}
/* Vorschlag nach Land (ISO-Code). Luftfahrt üblich: Wind in Knoten nur als Vorschlag für Länder mit Fuss/Meilen; jeder Nutzer kann alles ändern. */
const SUG={US:{alt:'ft',wind:'mph',temp:'°F',mass:'lb',dist:'mi',press:'inHg',vol:'ft³'},GB:{alt:'ft',wind:'mph',temp:'°C',mass:'kg',dist:'mi',press:'hPa',vol:'ft³'},
  CA:{alt:'ft',wind:'km/h',temp:'°C',mass:'lb',dist:'km',press:'hPa',vol:'ft³'},AU:{alt:'ft',wind:'kt',temp:'°C',mass:'kg',dist:'km',press:'hPa',vol:'m³'},NZ:{alt:'ft',wind:'kt',temp:'°C',mass:'kg',dist:'km',press:'hPa',vol:'m³'}};
SUG.LR=SUG.US;SUG.MM=SUG.US;SUG.IE=Object.assign({},SUG.GB,{dist:'km'});
const suggest=land=>Object.assign({},DEF,SUG[String(land||'').toUpperCase()]||{});
const NAMES={alt:'Höhe',wind:'Wind',temp:'Temperatur',mass:'Gewicht',dist:'Distanz',press:'Druck',vol:'Volumen'};
const U={K,DEF,NAMES,set,get:()=>Object.assign({},cur),unit,to,from,fmt,parse,suggest,list:k=>Object.keys(K[k].u)};
root.U=U;if(typeof module!=='undefined'&&module.exports)module.exports=U;
/* in der App: gewählte Einheiten aus den Einstellungen übernehmen */
try{if(root.BW&&root.BW.SET&&root.BW.SET.units)set(root.BW.SET.units)}catch(e){}
})(typeof window!=='undefined'?window:globalThis);
