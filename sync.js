/* Balloon Manager – Abgleich der Einstellungen mit dem Konto (Cloud je Nutzer, siehe lib/prefs.js und functions/api/prefs.js).
   Das Gerät ist nur Zwischenspeicher: Änderungen werden gebündelt (3 s) hochgeladen, beim Anmelden und beim Zurückkehren ins Netz abgeglichen.
   Offline geänderte Felder bleiben markiert und werden später nachgereicht. Je Feld gewinnt der jüngste Zeitstempel.
   Erster Abgleich (Migration): Ist das Konto leer, lädt das Gerät seinen Stand einmalig hoch. Hat das Konto schon Daten und das Gerät weicht ab,
   fragt die App, ob die Abweichungen dieses Geräts übernommen werden sollen.
   Abgeglichen werden: alle App-Einstellungen (bw2set, je oberster Schlüssel ein Feld; ohne Schlüssel/Token), Sprache, Kartenebenen, Grundkarte,
   Cockpit-Einstellungen, Tutorial-Stand. Nicht: Live-Sendezustand und Warteschlange (gehören zum Gerät), Zwischenspeicher der Wetterdaten. */
(function(root){
'use strict';
const SK='bwSync',TRACK={bw2set:'set',bwLang:'lang',bwLay:'lay',bwBase:'base',bwCockpit:'cockpit',bwTour:'tour'};
const SECRET=/(key|token|secret|passw|pwd)/i;
const st=root.localStorage,raw={get:k=>{try{return st.getItem(k)}catch(e){return null}},set:null};
const S0=Storage&&Storage.prototype&&Storage.prototype.setItem;raw.set=(k,v)=>{try{S0.call(st,k,v)}catch(e){}};
const J=s=>{try{return JSON.parse(s)}catch(e){return undefined}};
const meta=()=>J(raw.get(SK))||{since:0,t:{},snap:{},first:true};let M=meta();
let switching=false;const saveM=()=>{if(!switching)raw.set(SK,JSON.stringify(M))};
/* Geteiltes Gerät (S-13): die Einstellungen, Spuren und der Abgleich-Stand gehören zu EINEM Konto (bwAcct). Meldet sich auf dem Gerät ein anderes Konto an,
   legt die App den Stand des bisherigen Kontos beiseite (bwStash:<Kennung>, nur auf diesem Gerät, nichts geht verloren), holt den eigenen zurück,
   leert den Offline-Speicher der Schnittstellen und lädt neu. Ältere Geräte ohne bwAcct werden dem ersten angemeldeten Konto zugeordnet. */
const ACCT=['bw2set','bwLang','bwLay','bwBase','bwCockpit','bwTour','bwLive','bwTracks','bwCockpitOff',SK];
const hk=e=>{let h=7;for(const c of String(e))h=(h*31+c.charCodeAt(0))|0;return(h>>>0).toString(36)};
function clearCaches(){/* auch den Wetter-Speicher (IndexedDB bwom, app.js om) */try{if(root.indexedDB)indexedDB.deleteDatabase('bwom')}catch(e){}try{if(root.caches&&caches.keys)return caches.keys().then(L=>Promise.all(L.map(k=>caches.delete(k)))).catch(()=>{})}catch(e){}return Promise.resolve()}
function acctSwitch(email){if(!email)return false;const cur=raw.get('bwAcct');if(!cur){raw.set('bwAcct',email);return false}if(cur===email)return false;
  switching=true;const pack={};for(const k of ACCT){const v=raw.get(k);if(v!=null)pack[k]=v}
  const sk='bwStash:'+hk(cur),txt=JSON.stringify(pack);raw.set(sk,txt);const kept=raw.get(sk)===txt;
  /* passt der Stand nicht mehr in den Gerätespeicher, nur die Felder entfernen, die ohnehin im Konto liegen (Spuren und Live-Zustand bleiben dann stehen) */
  for(const k of ACCT)if(kept||TRACK[k]||k===SK)try{st.removeItem(k)}catch(e){}
  const mine=J(raw.get('bwStash:'+hk(email)));if(mine&&typeof mine==='object'){for(const k in mine)if(ACCT.includes(k))raw.set(k,mine[k]);try{st.removeItem('bwStash:'+hk(email))}catch(e){}}
  raw.set('bwAcct',email);try{sessionStorage.removeItem('bwSyncRl')}catch(e){}
  clearCaches().then(()=>{try{location.reload()}catch(e){}});return true}
/* Abmelden: noch nicht hochgeladene Änderungen senden (höchstens 3 s) und den Offline-Speicher der Schnittstellen leeren */
async function logout(){try{if(ready){mark();await Promise.race([push(),new Promise(r=>setTimeout(r,3000))])}}catch(e){}await clearCaches()}
const isJ=k=>k==='bw2set'||k==='bwLay'||k==='bwCockpit'||k==='bwTour';
/* lokaler Stand als Felder { feld: Wert } */
function local(){const o={};for(const k in TRACK){const v=raw.get(k);if(v==null)continue;
  if(k==='bw2set'){const s=J(v)||{};for(const x in s)if(!SECRET.test(x)&&s[x]!==undefined)o['set.'+x]=s[x]}else o[TRACK[k]]=isJ(k)?J(v):v}return o}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
/* geänderte Felder seit dem letzten Abgleich markieren (Zeitstempel je Feld) */
function mark(){const L=local(),now=Date.now();let n=0;for(const f in L)if(!same(M.snap[f],L[f])){M.t[f]=now;M.snap[f]=L[f];n++}for(const f in M.snap)if(!(f in L)){M.t[f]=now;M.snap[f]=null;n++}if(n)saveM();return n}
/* Serverfelder auf das Gerät schreiben (ohne erneut zu markieren) */
/* Die App hält ihre Einstellungen im Speicher (SET) und schreibt sie bei jedem saveSet() ganz zurück. Bis zum Neuladen kennt sie die eben
   übernommenen Kontowerte nicht – ein saveSet() in dieser Zeit (z. B. Startplätze beim ersten Anmelden) hätte sie mit dem alten Stand überschrieben
   und als eigene Änderung ins Konto geladen. Darum: je übernommenes Feld den Stand merken, den die App kennt (base), und solche Schreibvorgänge
   zusammenführen – unverändert = Kontowert, von Hand geändert = die Änderung gilt. */
let stale=null;
function fixSet(v){if(!stale)return v;const o=J(v);if(!o||typeof o!=='object')return v;
  for(const x in stale.srv){
    /* Startplätze: Hat die App ihre alte Liste inzwischen verändert (auch nur ergänzt oder umgeschrieben), fielen die eben aus dem Konto übernommenen Plätze wieder weg und
       der nächste Abgleich löschte sie im Konto (auf langsamen Geräten, vor dem Neuladen; GitHub-Lauf 28.12.2026). Plätze, die die App noch nie kannte, bleiben darum erhalten. */
    if(x==='sites'&&Array.isArray(o[x])&&Array.isArray(stale.srv[x])&&!same(o[x],stale.base[x])){const kn=new Set((Array.isArray(stale.base[x])?stale.base[x]:[]).concat(o[x]).map(s=>s&&s.id));o[x]=o[x].concat(stale.srv[x].filter(s=>s&&!kn.has(s.id)));continue}
    if(same(o[x],stale.base[x])){if(stale.srv[x]===null)delete o[x];else o[x]=stale.srv[x]}else delete stale.srv[x]}
  return JSON.stringify(o)}
function apply(f){const set=J(raw.get('bw2set'))||{};let chSet=false,ch=0;
  for(const k in f){const v=f[k].v;if(k.startsWith('set.')){const x=k.slice(4);if(!same(set[x],v)){if(!stale)stale={base:{},srv:{}};if(!Object.prototype.hasOwnProperty.call(stale.base,x))stale.base[x]=set[x]===undefined?undefined:J(JSON.stringify(set[x]));stale.srv[x]=v;if(v===null)delete set[x];else set[x]=v;chSet=true;ch++}}
    else{const lk=Object.keys(TRACK).find(z=>TRACK[z]===k);if(!lk)continue;const cur=raw.get(lk),nv=v===null?null:isJ(lk)?JSON.stringify(v):String(v);if(cur!==nv){if(nv===null){try{st.removeItem(lk)}catch(e){}}else raw.set(lk,nv);ch++}}
    M.snap[k]=v;M.t[k]=f[k].t}
  if(chSet){/* Schlüssel des Geräts (nicht abgeglichen) behalten */const old=J(raw.get('bw2set'))||{};for(const x in old)if(SECRET.test(x))set[x]=old[x];raw.set('bw2set',JSON.stringify(set));try{if(window.BW&&window.BW.zeitApply)window.BW.zeitApply(set.zeit)}catch(e){}}
  saveM();return ch}
let busy=false,timer=null,ready=false,done=false,api_safe=null;
async function push(all,since){if(busy||!ready)return;const ch={};const lim=since==null?M.since:since;for(const f in M.t)if(all||M.t[f]>lim)ch[f]={v:M.snap[f]===undefined?null:M.snap[f],t:M.t[f]};if(!Object.keys(ch).length)return;busy=true;
  try{const r=await fetch('/api/prefs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({v:2,since:since==null?M.since:since,ch})});const j=await r.json();
    if(r.status===429){busy=false;setTimeout(()=>push(all,since),2500);return}
    if(j&&j.f){const newer={};for(const k of j.kept||[])newer[k]=j.f[k];const n=apply(newer);M.since=j.at||M.since;saveM();if(n)changed()}
    if(j&&j.error&&j.code==='size')note('Einstellungen zu gross für das Konto – auf diesem Gerät gespeichert.')}catch(e){}busy=false}
function later(){clearTimeout(timer);timer=setTimeout(()=>{if(mark())push()},3000)}
/* Änderungen am Gerätespeicher mitbekommen */
if(S0)Storage.prototype.setItem=function(k,v){if(this===st&&k==='bw2set'&&stale)v=fixSet(v);S0.call(this,k,v);if(this===st&&k in TRACK&&ready)later()};
function note(t){const el=document.getElementById('stat');if(el&&t)el.textContent=t}
/* Neu laden nur, wenn nichts verloren geht: keine laufende Live-Fahrt oder Aufzeichnung im Cockpit, kein Eingabefeld in Bearbeitung.
   Sonst aufschieben – die Werte liegen schon auf dem Gerät und gelten spätestens beim nächsten Öffnen. */
function safe(){try{const C=root.BWC;if(C&&C.LV&&C.LV.on)return false;if(C&&C.recOn&&C.recOn())return false;/* Cockpit offen oder bereit (vor dem Abheben): nicht unter den Händen neu laden */if(C&&C.S&&(C.S.open||C.S.arm))return false;const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return false;if(root.BW_DIRTY)return false}catch(e){}return true}
let reloadAsked=false;function changed(){/* Module lesen die Einstellungen beim Start – einmal neu laden, damit überall der Kontostand gilt */
  try{if(sessionStorage.getItem('bwSyncRl'))return}catch(e){}if(reloadAsked)return;reloadAsked=true;let n=0;
  (function go(){if(safe()){try{sessionStorage.setItem('bwSyncRl','1')}catch(e){}setTimeout(()=>location.reload(),300);return}if(++n===1)note('Einstellungen aus dem Konto übernommen – sie gelten nach der laufenden Fahrt bzw. beim nächsten Öffnen.');setTimeout(go,15000)})()}
api_safe=safe;
/* «done»: Kontostand geholt und eigene Änderungen gemeldet – erst danach dürfen einmalige Übernahmen in der App (app.js farAdmin/ecoAdmin) die Einstellungen ändern (David 27.12.2026:
   sonst galt die alte Startplatzliste dieses Geräts als «neuer» und ersetzte die im Konto) */
async function start(){await start0();if(ready)done=true}
async function start0(){let j;try{const r=await fetch('/api/prefs',{cache:'no-store'});if(!r.ok)return;j=await r.json()}catch(e){return}
  ready=true;const L=local(),srv=j.f||{},empty=!Object.keys(srv).length;
  /* War das Gerät vor dem Start der App leer, stammen seine Einstellungen nur aus den Vorgaben der App – nicht als Abweichung zählen */
  const pre=root.__bwPre;if(M.first&&pre&&pre.s==null&&!empty)for(const f in L)if(f.startsWith('set.'))delete L[f];
  if(M.first){/* erster Abgleich dieses Geräts */
    const diff=Object.keys(L).filter(f=>srv[f]&&!same(srv[f].v,L[f])).concat(Object.keys(L).filter(f=>!srv[f]));
    M.first=false;M.snap={};M.t={};
    if(empty){const now=Date.now();for(const f in L){M.snap[f]=L[f];M.t[f]=now}saveM();await push(true);return}
    const takeLocal=diff.length&&root.confirm(root.BWT?root.BWT(api.ASK):api.ASK);
    if(takeLocal){const now=Date.now();apply(srv);for(const f of diff){M.snap[f]=L[f];M.t[f]=now}/* lokale Werte zurück auf das Gerät */const set=J(raw.get('bw2set'))||{};for(const f of diff)if(f.startsWith('set.'))set[f.slice(4)]=L[f];raw.set('bw2set',JSON.stringify(set));M.since=j.at||0;saveM();await push();return}
    const n=apply(srv);M.since=j.at||0;saveM();if(n)changed();return}
  /* später: neuere Serverfelder übernehmen, eigene Änderungen nachreichen */
  mark();const s0=M.since,newer={};for(const f in srv)if(!(f in M.t)||srv[f].t>M.t[f])newer[f]=srv[f];const n=apply(newer);
  /* «since» erst vorrücken, wenn die eigenen Änderungen wirklich im Konto sind (push setzt es nach der Antwort). Früher stand es schon vorher im Gerätespeicher: wurde das Senden
     unterbrochen (Neuladen, Netz weg), ging dieselbe Änderung später mit dem neuen «since» hinaus – der Server sah keinen Konflikt mehr und ersetzte z. B. die Startplätze (GitHub-Lauf 28.12.2026). */
  if(!Object.keys(M.t).some(f=>M.t[f]>s0))M.since=Math.max(M.since,j.at||0);saveM();await push(false,s0);/* s0: was seither ins Konto kam, kannte dieses Gerät nicht – der Server erkennt den Konflikt und sichert die ältere Fassung */if(n)changed()}
root.addEventListener&&root.addEventListener('online',()=>{if(ready){mark();push()}});
document.addEventListener&&document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&ready){if(mark())push()}else if(document.visibilityState==='visible'&&ready)start()});
const api={settled:()=>done&&!stale&&!busy,start,push,mark,local,apply,logout,acctSwitch,safe:()=>api_safe(),ASK:'Auf diesem Gerät sind Einstellungen gespeichert, die von deinem Konto abweichen. Sollen die Einstellungen dieses Geräts ins Konto übernommen werden? (Abbrechen = die Einstellungen aus dem Konto gelten)',M:()=>M};
root.BWSYNC=api;
/* Start nach der Anmeldung (konto.js meldet das Konto) */
let tries=0;(function wait(){const K=root.BWK,me=K&&K.me&&K.me();if(me&&me.login&&!me.verify){if(acctSwitch(me.email))return;start();return}
  /* Seiten ohne konto.js (z. B. Mein Profil): selbst nachsehen */
  if(!K&&tries===4){fetch('/api/me',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(m=>{if(m&&m.login&&!m.verify&&!acctSwitch(m.email))start()}).catch(()=>{});return}
  if(++tries<40)setTimeout(wait,250)})();
})(typeof window!=='undefined'?window:globalThis);
