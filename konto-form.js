/* Balloon Manager – Formularteile für Registrierung und Profil: Länder-Auswahl (ISO 3166-1, Namen lokalisiert vom Browser,
   Standard Schweiz, Anfangsbuchstabe tippen springt) und Live-Prüfung des Usernamens (gebremst, nur «frei»/«vergeben»). */
(function(){
'use strict';
const ISO=('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ '+
  'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP '+
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM '+
  'PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ '+
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');
const lang=()=>{let p='auto';try{p=localStorage.getItem('bwLang')||'auto'}catch(e){}if(p==='auto')p=String(navigator.language||'de').slice(0,2);return['de','en','fr'].includes(p)?p:'de'};
const T={de:{pick:'Land wählen …',free:'✓ frei',taken:'vergeben – probier eine Variante',bad:'3–20 Zeichen: a–z, 0–9, . _ -',wait:'prüfe …'},
  en:{pick:'Choose country …',free:'✓ available',taken:'taken – try a variant',bad:'3–20 characters: a–z, 0–9, . _ -',wait:'checking …'},
  fr:{pick:'Choisir le pays …',free:'✓ libre',taken:'déjà pris – essaie une variante',bad:'3 à 20 caractères : a–z, 0–9, . _ -',wait:'vérification …'}};
function names(l){let dn=null;try{dn=new Intl.DisplayNames([l],{type:'region'})}catch(e){}const n=c=>{try{return dn&&dn.of(c)||c}catch(e){return c}};
  return ISO.map(c=>[c,c==='XK'&&n(c)==='XK'?'Kosovo':n(c)]).sort((a,b)=>a[1].localeCompare(b[1],l,{sensitivity:'base'}))}
/* Länder-Auswahl füllen; leer lassen erlaubt (Profil), sonst Standard CH */
function fillLand(sel,val,allowEmpty){if(!sel)return;const l=lang(),L=names(l);sel.innerHTML=(allowEmpty?'<option value="">'+T[l].pick+'</option>':'')+L.map(x=>'<option value="'+x[0]+'">'+x[1].replace(/[<&]/g,'')+'</option>').join('');sel.value=val||(allowEmpty?'':'CH')}
const unameOk=n=>/^[a-z0-9](?:[a-z0-9._-]{1,18})[a-z0-9]$/.test(n)&&!/[._-]{2}/.test(n);
/* Username live prüfen (400 ms nach dem letzten Tastendruck) */
function unameWatch(inp,out,own){if(!inp||!out)return;let t=0,last='';const l=lang();
  inp.addEventListener('input',()=>{clearTimeout(t);const v=inp.value.trim(),n=v.toLowerCase();out.className='note';
    if(!v){out.textContent='';return}if(own&&n===own){out.textContent='';return}if(!unameOk(n)){out.textContent=T[l].bad;out.className='note un-bad';return}
    out.textContent=T[l].wait;t=setTimeout(async()=>{if(n===last)return;last=n;try{const r=await fetch('/api/auth/uname?n='+encodeURIComponent(n),{cache:'no-store'}),j=await r.json();if(inp.value.trim().toLowerCase()!==n)return;
      if(j.free===true){out.textContent=T[l].free;out.className='note un-ok'}else if(j.free===false){out.textContent=T[l].taken;out.className='note un-bad'}else out.textContent=''}catch(e){out.textContent=''}finally{last=''}},400)})}
window.BMForm={ISO,fillLand,unameWatch,unameOk,names,lang};
})();
