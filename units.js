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
/* Zahl mit Tausendertrennzeichen lesen (G-02): ' ’ und Leerzeichen vor 3 Ziffern sind Tausender. Kommen Komma UND Punkt vor, ist das letzte das Dezimalzeichen.
   Nur Kommas oder nur Punkte: genau 3 Ziffern je Gruppe und die erste Gruppe nicht «0» → Tausender («1,500» = «1.500» = 1500); sonst Dezimalzeichen («1,5», «0,250»). */
/* G-R-15: genau EIN Trennzeichen mit genau 3 Ziffern danach («1.250», «1,250») ist mehrdeutig. Entschieden wird nach der Grössenordnung der Grösse:
   Höhe, Masse, Volumen, Druck → Tausender (1,25 m/kg/m³/hPa ist unplausibel); Temperatur, Wind → Dezimalzeichen; Distanz → offen (null, nachfragen). */
const AMB={alt:'th',mass:'th',vol:'th',press:'th',temp:'dec',wind:'dec',dist:'ask'};
const amb1=z=>/^-?[1-9]\d{0,2}[.,]\d{3}$/.test(z);
function num0(z,k){const neg=/^-/.test(z);z=z.replace(/^-/,'');const c=z.lastIndexOf(','),d=z.lastIndexOf('.');let o;
  if(c>=0&&d>=0){const dec=c>d?',':'.',th=dec===','?'.':',';o=z.split(th).join('').replace(dec,'.')}
  else if(c>=0||d>=0){const sep=c>=0?',':'.',parts=z.split(sep);
    if(parts.length===2&&amb1(z)){const r=AMB[k]||'ask';o=r==='th'?parts.join(''):r==='dec'?parts.join('.'):null}
    else o=parts.length>1&&/^[1-9]\d{0,2}$/.test(parts[0])&&parts.slice(1).every(p=>/^\d{3}$/.test(p))?parts.join(''):(parts.length===2?parts.join('.'):null)}
  else o=z;return o==null?null:(neg?'-':'')+o}
/* für die Eingabemaske: ist die Eingabe für diese Grösse mehrdeutig (dann nachfragen)? */
function ambig(k,s){const t=String(s==null?'':s).trim().replace(/[’'\u202f\s](?=\d{3}\b)/g,''),m=/^(-?[\d.,]+)/.exec(t);return!!(m&&amb1(m[1])&&(AMB[k]||'ask')==='ask')}
function parse(k,s){if(s==null)return null;if(typeof s==='number')return from(k,s);let t=String(s).trim().replace(/[’' \s](?=\d{3}\b)/g,'');
  /* G2-16: Zoll Quecksilber (≈ 30) ist nie ein Tausenderwert – «29.920 inHg» = 29,92 */
  const mm=/^(-?[\d.,]+)(.*)$/.exec(t);if(mm){const ih=/^\s*inhg\s*$/i.test(mm[2])||(!mm[2].trim()&&k==='press'&&unit(k)==='inHg');const v=num0(mm[1],ih?'temp':k);if(v==null)return null;t=v+mm[2]}
  const m=/^(-?\d+(?:\.\d+)?)\s*(.*)$/.exec(t);if(!m)return null;const w=m[2].trim().toLowerCase().replace(/\s+/g,' ');let u=unit(k);
  if(w){const a=ALIAS[w]||ALIAS[w.replace(/\s/g,'')];if(!a||!(a in K[k].u))return null;u=a}return from(k,+m[1],u)}
/* Vorschlag nach Land (ISO-Code). Luftfahrt üblich: Wind in Knoten nur als Vorschlag für Länder mit Fuss/Meilen; jeder Nutzer kann alles ändern. */
/* Luftfahrt-Grössen (Höhe, Wind): wo Fuss üblich ist, Wind in Knoten; der Nutzer bestätigt den Vorschlag in der Einrichtung */
const SUG={US:{alt:'ft',wind:'kt',temp:'°F',mass:'lb',dist:'mi',press:'inHg',vol:'ft³'},GB:{alt:'ft',wind:'kt',temp:'°C',mass:'kg',dist:'mi',press:'hPa',vol:'ft³'},
  CA:{alt:'ft',wind:'kt',temp:'°C',mass:'lb',dist:'km',press:'hPa',vol:'ft³'},AU:{alt:'ft',wind:'kt',temp:'°C',mass:'kg',dist:'km',press:'hPa',vol:'m³'},NZ:{alt:'ft',wind:'kt',temp:'°C',mass:'kg',dist:'km',press:'hPa',vol:'m³'}};
SUG.LR=SUG.US;SUG.MM=SUG.US;SUG.IE=Object.assign({},SUG.GB,{dist:'km'});
const suggest=land=>Object.assign({},DEF,SUG[String(land||'').toUpperCase()]||{});
const NAMES={alt:'Höhe',wind:'Wind',temp:'Temperatur',mass:'Gewicht',dist:'Distanz',press:'Druck',vol:'Volumen'};
/* ---------- Anzeige: metrische Angaben in fertigen Texten umrechnen (eine Stelle für alle Reiter) ----------
   Die Reiter schreiben weiterhin SI-Texte («1'500 m», «26 km/h», «-3°C», «95 kg», «12 km», «1013 hPa», «3'400 m³»).
   Ist eine andere Einheit gewählt, schreibt U.text sie um; U.watch hält das für die ganze Seite aktuell (Textknoten und Hinweise title/data-tip).
   Ausnahmen: Eingabefelder, Skripte und alles mit data-nounit. Bereits umgerechnete Texte enthalten keine metrischen Einheiten mehr – zweimal anwenden ändert nichts. */
const NUM="(?<![\\d.,'’:])(-?\\d{1,3}(?:['’\\u202f]\\d{3})+(?:[.,]\\d+)?|-?\\d+(?:[.,]\\d+)?)",SP="(\\s?|\\u202f)";
const num=s=>+String(s).replace(/['’\u202f]/g,'').replace(',','.');
/* Temperatur-DIFFERENZEN (Taupunktabstand, Spread, Inversionsstärke …) kennzeichnet die Quelle mit DC = « \u2060°C» (unsichtbarer Wortverbinder vor «°C», in core.js als B.DC).
   Sie werden nur mit 9/5 umgerechnet, ohne +32; die absolute Regel «°C» greift dort nicht, weil zwischen Zahl und «°C» der Wortverbinder steht. */
const DC=' \u2060°C';
/* Einheit je Grösse (Reihenfolge: km/h vor km, km vor m) */
const UP=[['wind','km\\/h'],['press','hPa\\b'],['temp','°C\\b'],['vol','m³'],['mass','kg\\b'],['dist','km\\b(?!\\/)'],['alt','m\\b(?![\\/³²a-zA-Zäöü])']];
/* Paare und Bereiche «538 / 1'750 kg», «850/700 hPa», «10–20 km/h», «500-1000 m»: beide Zahlen gehören zur Einheit (A-05/A-19). Temperatur nur mit «/» und «–» (Minuszeichen) */
const SEP=k=>k==='temp'?'(\\s?[\\/–]\\s?)':'(\\s?[\\/–]\\s?|\\s?-\\s?)';
const RX=[['tempD',new RegExp(NUM+'(\\s?|\\u202f)\\u2060°C','g')]];
for(const [k,u] of UP){RX.push([k+'R',new RegExp(NUM+SEP(k)+NUM+SP+u,'g')]);RX.push([k,new RegExp(NUM+SP+u,'g')])}
/* über Elementgrenzen: «<b>538</b> / 1'750 kg» und «<b>538</b> kg» – die Zahl steht im Element davor */
const LEAD=UP.map(([k,u])=>[k,new RegExp('^(\\s?[\\/–]\\s?)'+NUM+SP+u),new RegExp('^(\\s?|\\u202f)'+u)]);
const NUMONLY=new RegExp('^\\s*'+NUM+'\\s*$');
const dec=(k,v)=>{const d=typeof DEC[k]==='object'?DEC[k][unit(k)]:DEC[k];const a=Math.abs(v);return k==='dist'&&a>=100?0:k==='mass'&&a<10?1:d};
function conv(k,x){const v=num(x),y=to(k,from(k,v,DEF[k]));return grp(y,dec(k,y))}
/* Sichtweiten sind keine Höhen: «Sicht 700 m» bleibt in Metern (David 27.12.2026) */
const VIS=/(?:Sicht|visibilit[yé])[^·.;,()]{0,24}$/i,isVis=(s,i)=>VIS.test(s.slice(Math.max(0,i-36),i));
function text(t){if(!t||typeof t!=='string')return t;const g=cur;let o=t;
  for(const [k,re] of RX){if(k==='tempD'){if(g.temp===DEF.temp)continue;o=o.replace(re,(m,a)=>{const d=Math.max(1,(String(a).split(/[.,]/)[1]||'').length),y=num(a)*9/5;return grp(y,d)+g.temp});continue}
    const R=k.endsWith('R'),q=R?k.slice(0,-1):k;if(g[q]===DEF[q])continue;const us=g[q].startsWith('°')?'':' ';
    /* G2-16: Paar nur bei gleicher Grössenordnung (Faktor ≤ 10) und ohne führende Null – «270/15 km/h» (Richtung/Wind), «07/25 m» (Piste) rechnen nur die zweite Zahl um */
    if(R)o=o.replace(re,(m,a,sep,b,sp,i,s0)=>{if(q==='alt'&&isVis(s0,i))return m;const x=Math.abs(num(a)),y=Math.abs(num(b)),one=/^-?0\d/.test(a)||(x&&y&&Math.max(x,y)/Math.min(x,y)>10);return(one?a:conv(q,a))+sep+conv(q,b)+(us&&(sp||' '))+g[q]});
    else o=o.replace(re,(m,a,sp,i,s0)=>q==='alt'&&isVis(s0,i)?m:conv(q,a)+(us&&(sp||' '))+g[q])}return o}
/* Zahl im Element vor einem Textknoten, der mit «/ 1'750 kg» oder «kg» beginnt, mit umrechnen */
function lead(n){const e=n.previousSibling;if(!e||e.nodeType!==1||!/^(B|STRONG|SPAN|EM|I)$/.test(e.nodeName)||e.childNodes.length!==1||e.firstChild.nodeType!==3)return;
  const v=n.nodeValue,x=e.firstChild,m0=NUMONLY.exec(x.nodeValue);if(!m0)return;
  for(const [k,re1,re2] of LEAD){if(cur[k]===DEF[k])continue;if(re1.test(v)){x.nodeValue=x.nodeValue.replace(m0[1],conv(k,m0[1]));return}
    const m=re2.exec(v);if(m){x.nodeValue=x.nodeValue.replace(m0[1],conv(k,m0[1]));n.nodeValue=(cur[k].startsWith('°')?'':(m[1]||' '))+cur[k]+v.slice(m[0].length);return}}}
const active=()=>Object.keys(DEF).some(k=>cur[k]!==DEF[k]);
const SKIP=/^(SCRIPT|STYLE|INPUT|TEXTAREA|SELECT|OPTION|CODE)$/;
function walk(n){if(!n)return;if(n.nodeType===3){const p=n.parentNode;if(p&&(SKIP.test(p.nodeName)||(p.closest&&p.closest('[data-nounit]'))))return;lead(n);const v=text(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v;return}
  if(n.nodeType!==1||SKIP.test(n.nodeName)||(n.hasAttribute&&n.hasAttribute('data-nounit')))return;for(const a of['title','data-tip','aria-label']){const v=n.getAttribute&&n.getAttribute(a);if(v){const w=text(v);if(w!==v)n.setAttribute(a,w)}}
  for(let c=n.firstChild;c;c=c.nextSibling)walk(c)}
let mo=null,q=new Set(),qt=false;
function watch(rootEl){if(typeof document==='undefined'||typeof MutationObserver!=='function')return;rootEl=rootEl||document.body;if(!rootEl)return;if(mo){mo.disconnect();mo=null}if(!active())return;
  walk(rootEl);
  /* A-19: vor dem Abhängen erst die noch wartenden Meldungen abholen – disconnect() verwirft sie sonst (Wettlauf mit der Übersetzung) */
  const add=ms=>{for(const m of ms){if(m.type==='characterData'||m.type==='attributes')q.add(m.target);else m.addedNodes.forEach(x=>q.add(x))}};
  mo=new MutationObserver(ms=>{add(ms);
    if(!qt){qt=true;Promise.resolve().then(()=>{qt=false;add(mo.takeRecords());const L=[...q];q.clear();mo.disconnect();L.forEach(walk);mo.observe(rootEl,OPT)})}});const OPT={subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','data-tip','aria-label']};mo.observe(rootEl,OPT)}
/* Canvas (Karten, Diagramme): Beschriftungen laufen über dieselbe Umrechnung – eine Stelle für DOM, SVG und Canvas */
if(typeof CanvasRenderingContext2D!=='undefined'&&CanvasRenderingContext2D.prototype&&!CanvasRenderingContext2D.prototype.__u){const P=CanvasRenderingContext2D.prototype,F=P.fillText,S=P.strokeText;P.__u=1;
  P.fillText=function(t,...a){return F.call(this,active()&&typeof t==='string'?text(t):t,...a)};P.strokeText=function(t,...a){return S.call(this,active()&&typeof t==='string'?text(t):t,...a)}}
const U={K,DEF,NAMES,DC,ambig,set,get:()=>Object.assign({},cur),unit,to,from,fmt,parse,suggest,list:k=>Object.keys(K[k].u),text,watch,active};
root.U=U;if(typeof module!=='undefined'&&module.exports)module.exports=U;
/* in der App: gewählte Einheiten aus den Einstellungen übernehmen */
try{if(root.BW&&root.BW.SET&&root.BW.SET.units){set(root.BW.SET.units);if(typeof document!=='undefined'){const go=()=>watch(document.body);if(document.body)go();else document.addEventListener('DOMContentLoaded',go)}}}catch(e){}
})(typeof window!=='undefined'?window:globalThis);
