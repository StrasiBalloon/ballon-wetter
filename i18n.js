/* Mehrsprachigkeit: Deutsch ist die Quellsprache im Code. Für Englisch und Französisch werden die angezeigten Texte
   beim Erscheinen übersetzt (Wörterbuch i18n.json, ganze Sätze zuerst, sonst Satzteile). Auswahl oben im Kopf;
   «Automatisch» nimmt die Sprache des Browsers. Ein Wechsel lädt die Seite neu. */
(function(){
'use strict';
const LS='bwLang';let pref='auto';try{pref=localStorage.getItem(LS)||'auto'}catch(e){}
if(!/^(auto|de|en|fr)$/.test(pref))pref='auto';
const nav=()=>{const l=String((typeof navigator!=='undefined'&&((navigator.languages&&navigator.languages[0])||navigator.language))||'de').toLowerCase();return l.indexOf('de')===0?'de':l.indexOf('fr')===0?'fr':'en'};
const I={pref,lang:pref==='auto'?nav():pref,D:null,RX:null,cache:new Map(),miss:new Set(),leaf:new Set()};
const STRIP=" \t\n·:;,–\\-—()\\[\\]|/+=*\"'<>.!?…0-9%°→←↑↓▶◀✔✘≈";
const reLead=new RegExp('^['+STRIP+']*'),reTrail=new RegExp('['+STRIP+']*$');
const esc=s=>s.replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&');
const WD={en:{Mo:'Mon',Di:'Tue',Mi:'Wed',Do:'Thu',Fr:'Fri',Sa:'Sat',So:'Sun'},fr:{Mo:'lun.',Di:'mar.',Mi:'mer.',Do:'jeu.',Fr:'ven.',Sa:'sam.',So:'dim.'}};
const comp=t=>I.lang==='fr'?t.replace(/[OW]/g,c=>c==='O'?'E':'O'):t.replace(/O/g,'E');
const CT='(NNO|ONO|OSO|SSO|SSW|WSW|WNW|NNW|NO|SO|SW|NW|N|O|S|W)';
const reComp=new RegExp('((?:^|[\\s(])(?:from|towards|to|de|vers|aus|nach|km|kt\\)|°)\\s)'+CT+'(?![A-Za-zÄÖÜäöüß])','g'),reCompOnly=new RegExp('^'+CT+'$');
/* typische deutsche Wörter (und Umlaute): Erkennen eines halb übersetzten Satzes */
const DEW=new Set('ab mein meine meinen meiner meines meinem der die das dem den des ein eine einer eines einem einen und oder mit ohne mir mich dir dich dein deine deinem deinen deiner dich ich du wir ihr sie er es ist sind war wird werden wurde hat haben hast kann können muss nicht noch nur auch schon bei beim vom von zum zur zu im in ins am an auf aus nach über unter vor hinter neben zwischen für gegen um bis seit wie als wenn dann dass weil hier dort jetzt heute morgen gestern alle alles jede jeder jedes erste ersten erster zweite neue neuen neuer eigene eigenen eigener mehr weniger sehr gut schon wieder einfach bitte danke'.split(' '));
/* Rest eines Satzes nach dem Ersetzen: deutsch, wenn ein Umlaut, ein typisches deutsches Wort oder ein kleingeschriebenes Wort (Verb/Adjektiv) übrig ist; Einheiten und Namen (gross) zählen nicht */
const UNITS=new Set('km kt ft min max h m s hpa kg lb mi nm mph inhg ms json mina'.split(' '));
const LW='A-Za-zÀ-ÖØ-öø-ÿĀ-ž';
/* Ortsnamen: grossgeschriebenes Wort mit Umlaut, das in keinem deutschen Wörterbuch-Schlüssel vorkommt (Rüegsau, Münster, Schwabmünchen), ist ein Name und kein deutscher Rest */
const isName=x=>/^[A-ZÄÖÜ]/.test(x)&&!/ß/.test(x)&&!!(I.NM&&I.NM.has(x)||!(I.GW&&I.GW.has(x.toLowerCase())));
function mixed(t){const w=t.match(new RegExp('['+LW+']{2,}','g'))||[];return w.some(x=>(/[äöüÄÖÜß]/.test(x)&&!isName(x))||(DEW.has(x.toLowerCase())&&!/^(in|an)$/i.test(x)&&!(I.lang==='fr'&&/^(du|des)$/i.test(x)))||(/^[a-zäöü]/.test(x)&&x.length>=3&&!UNITS.has(x.toLowerCase())&&!(I.FW&&I.FW.has(x))))}
/* A-17: Vorlagen mit Platzhaltern («Gelände {} m in {} km …») – ganze Sätze aus Bausteinen; jeder Platzhalter wird selbst übersetzt (Kompass, Ortsangaben).
   Bleibt ein Platzhalter deutsch, gilt der ganze Text deutsch (nie ein Gemisch). */
function tplOf(D){const L=[];for(const k0 in D||{})if(k0.indexOf('{}')>=0){let k=k0,v=D[k0];
    /* gesucht wird der Kern ohne Satzzeichen am Rand (wie bei den Einzelschlüsseln); der Rand bleibt im Text */
    const tk=k.match(reTrail)[0];if(tk&&v[0].endsWith(tk)&&v[1].endsWith(tk)){k=k.slice(0,k.length-tk.length);v=[v[0].slice(0,v[0].length-tk.length),v[1].slice(0,v[1].length-tk.length)]}
    const lit=k.split('{}'),n=lit.length-1,e=lit.map(x=>esc(x));
    /* Teilvorlage: innerhalb eines längeren Textes (nur mit festem Anfang und festem Ende) */
    const pre=lit[0].length>=3&&(lit[n].length>=2||lit[n]==='')?new RegExp('(^|[^A-Za-zÄÖÜäöüß0-9])'+e.join('([^\\u0001\\u0002\\n]+?)')+(lit[n]===''?'(?=$|[\\n·;])':/[A-Za-zÄÖÜäöüß]$/.test(lit[n])?'(?![A-Za-zÄÖÜäöüß])':''),'g'):null;
    L.push({k:k0,n,re:new RegExp('^'+e.join('(.+?)')+'$'),pre,v})}return L.sort((a,b)=>b.k.length-a.k.length)}
/* Platzhalter einsetzen: Teile mit Buchstaben werden selbst übersetzt; bleibt einer deutsch, gilt die Vorlage nicht */
function fillTpl(t,m){const k=I.lang==='fr'?1:0;let bad=false;const parts=m.map(x=>{if(!/[A-Za-zÄÖÜäöü]/.test(x))return x;if(reCompOnly.test(x.trim()))return comp(x);const y=T(x);if(y===x&&mixed(x))bad=true;return y});
  if(bad)return null;let i=0;return t.v[k].replace(/\{\}/g,()=>parts[i++])}
function tpl(core){for(const t of I.TPL||[]){const m=t.re.exec(core);if(!m)continue;const r=fillTpl(t,m.slice(1));if(r!=null)return r}return null}
/* Aufzählung «Teil A, Teil B», mehrzeilige Texte (Tooltip des Ladebalkens) und «Teil · Teil»: je Teil übersetzen, nur wenn alle Teile gelingen.
   Bei Zeilen und « · » darf ein Teil ohne deutsches Merkmal (Umlaut, deutsches Funktionswort) bleiben, wie er ist (schon fremdsprachig, Name, Zahl). */
const deSig=t=>(t.match(/[A-Za-zÄÖÜäöüß]{2,}/g)||[]).some(x=>/[äöüÄÖÜß]/.test(x)||DEW.has(x.toLowerCase()));
function splitAt(core,sep){const P=[];let d=0,a=0;for(let i=0;i<core.length;i++){const c=core[i];if(c==='('||c==='«')d++;else if(c===')'||c==='»')d--;else if(!d&&core.startsWith(sep,i)){P.push(core.slice(a,i));a=i+sep.length;i+=sep.length-1}}
  if(!P.length)return null;P.push(core.slice(a));return P}
function seg(core){for(const sep of ['\n',' · ',', ']){const P=splitAt(core,sep);if(!P)continue;
    const out=P.map(x=>{const y=T(x);return y!==x||!mixed(x)||(sep!==', '&&!deSig(x))?y:null});if(!out.includes(null))return out.join(sep)}return null}
function setDict(D,lang){if(lang)I.lang=lang;I.D=D;I.FW=new Set();I.GW=new Set();I.NM=new Set();for(const k in D||{}){if(D[k][0]===k&&D[k][1]===k)I.NM.add(k)}for(const k in D||{})for(const w of k.match(/[A-Za-zÀ-ÖØ-öø-ÿĀ-ž]{3,}/g)||[])I.GW.add(w.toLowerCase());for(const k in D||{})for(const v of D[k])for(const w of String(v).match(/[a-zàâçéèêëîïôûùüÿœ]{3,}/g)||[])if(!/[äöüß]/.test(w))I.FW.add(w);I.TPL=tplOf(D);I.cache.clear();const keys=Object.keys(D||{}).filter(k=>k.indexOf('{}')<0).sort((a,b)=>b.length-a.length);
  I.RX=keys.length?new RegExp('(^|[^A-Za-zÄÖÜäöüß0-9])('+keys.map(esc).join('|')+')(?![A-Za-zÄÖÜäöüß])','g'):null}
let depth=0;
function T(s){depth++;try{return T0(s)}finally{depth--}}
function T0(s){if(I.lang==='de'||!I.D||s==null)return s;s=String(s);if(s.length<2||!/[A-Za-zÄÖÜäöü]{2}/.test(s))return s;const c=I.cache.get(s);if(c!==undefined)return c;
  const k=I.lang==='fr'?1:0;let out;const lead=s.match(reLead)[0],rest=s.slice(lead.length),trail=rest.match(reTrail)[0],core=rest.slice(0,rest.length-trail.length),hit=I.D[core];
  let tp=null;
  if(hit)out=lead+hit[k]+trail;
  else if(reCompOnly.test(core))out=lead+comp(core)+trail;
  else if((tp=tpl(core)||seg(core))!=null)out=lead+tp+trail;
  else{out=s;if(I.RX){let ms=s;for(const t of I.TPL||[])if(t.pre)ms=ms.replace(t.pre,(m,a,...r)=>{const f=fillTpl(t,r.slice(0,t.n));return f==null?m:a+'\u0001'+f+'\u0002'});
      const mk=ms.split(/(\u0001[^\u0002]*\u0002)/).map((x,i)=>i%2?x:x.replace(I.RX,(m,a,b)=>a+(I.D[b]?'\u0001'+I.D[b][k]+'\u0002':b))).join('');
      /* Nie ein Gemisch: bleiben neben übersetzten Satzteilen deutsche Wörter übrig, gilt der ganze deutsche Text (fehlende Übersetzung, wird gemerkt) */
      if(mk!==s&&mixed(mk.replace(/\u0001[^\u0002]*\u0002/g,' '))){if(depth<2)I.miss.add(core);I.leaf.add(core);out=s}else out=mk.replace(/[\u0001\u0002]/g,'')}
    out=out.replace(/(^|[^A-Za-zÄÖÜäöü])(Mo|Di|Mi|Do|Fr|Sa|So)\.(?=,? \d{2}\.\d{2}\.)/g,(m,a,b)=>a+WD[I.lang][b]).replace(reComp,(m,a,b)=>a+comp(b));
    if(I.lang==='fr')out=out.replace(/ ([:;!?»])/g,' $1')}
  if(I.cache.size>20000)I.cache.clear();I.cache.set(s,out);return out}
/* HTML-Zeichenkette (Hinweistexte): nur den Text zwischen den Marken übersetzen */
const Th=h=>String(h).split(/(<[^>]*>)/).map(p=>p.charAt(0)==='<'?p:T(p)).join('');
const WM=typeof WeakMap!=='undefined'?new WeakMap():null,ATTR=['title','placeholder','aria-label'];
const skip=el=>!!(el&&el.closest&&el.closest('script,style,textarea,[data-noi18n],#t-log'));
function node(n){const v=n.nodeValue;if(!v||v.length<2||WM.get(n)===v)return;const t=T(v);if(t!==v){WM.set(n,t);n.nodeValue=t}else WM.set(n,v)}
function attrs(el){if(!el.getAttribute)return;for(const a of ATTR){const v=el.getAttribute(a);if(v){const t=T(v);if(t!==v)el.setAttribute(a,t)}}
  const tip=el.getAttribute('data-tip');if(tip&&!el.__i18tip){const t=Th(tip);el.__i18tip=1;if(t!==tip)el.setAttribute('data-tip',t)}}
function apply(root){if(I.lang==='de'||!I.D||!root||typeof document==='undefined'||!document.createTreeWalker)return;
  try{if(root.nodeType===3){if(!skip(root.parentNode))node(root);return}if(root.nodeType!==1||skip(root))return;
    const w=document.createTreeWalker(root,5,null);let n=root;while(n){if(n.nodeType===3){if(!skip(n.parentNode))node(n)}else attrs(n);n=w.nextNode()}}catch(e){}}
function watch(){if(typeof MutationObserver==='undefined'||!document.body)return;let q=[],busy=false;
  const run=()=>{busy=false;const L=q;q=[];for(const n of L){if(n.isConnected===false)continue;apply(n)}};
  new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData')q.push(m.target);else if(m.type==='attributes')q.push(m.target);else for(const n of m.addedNodes)q.push(n)}
    if(!busy&&q.length){busy=true;Promise.resolve().then(run)}}).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR.concat(['data-tip'])})}
function ui(){if(typeof document==='undefined'||!document.querySelector||document.querySelector('#p-lang'))return;const h=document.querySelector('header');if(!h||!h.appendChild||document.querySelector('#lang'))return;
  const s=document.createElement('select');s.id='lang';s.setAttribute('aria-label','Sprache / Language / Langue');s.setAttribute('data-noi18n','1');
  s.innerHTML='<option value="auto">🌐 Auto</option><option value="de">Deutsch</option><option value="en">English</option><option value="fr">Français</option>';s.value=I.pref;
  s.onchange=()=>{try{localStorage.setItem(LS,s.value)}catch(e){}try{location.reload()}catch(e){}};h.appendChild(s)}
async function start(){try{document.documentElement.lang=I.lang}catch(e){}ui();if(I.lang==='de')return;
  try{const r=await fetch('i18n.json');if(!r.ok)throw new Error('HTTP '+r.status);setDict(await r.json());try{document.title=T(document.title)}catch(e){}apply(document.body);watch()}catch(e){try{console.warn('i18n',e)}catch(_){}}}
window.BWI=I;I.T=T;I.Th=Th;I.mixed=mixed;I.apply=apply;I.setDict=setDict;I.start=start;window.BWT=T;
if(typeof document!=='undefined'){if(document.readyState==='loading'&&document.addEventListener)document.addEventListener('DOMContentLoaded',start);else start()}
})();
