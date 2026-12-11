/* Änderungsprotokoll: nur für den Admin sichtbar. Quelle changelog.json (aus der Git-Historie erzeugt). */
(function(){
'use strict';
const W=window.BW,$=s=>document.querySelector(s),esc=s=>W.esc(s);
const L={all:null,err:null,q:'',old:false};
const DAY=['So','Mo','Di','Mi','Do','Fr','Sa'];
function fd(t){const d=new Date(t+':00');return DAY[d.getDay()]+' '+t.slice(8,10)+'.'+t.slice(5,7)+'.'+t.slice(0,4)}
function hl(s,q){s=esc(s);if(!q)return s;const re=new RegExp('('+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi');return s.replace(re,'<mark>$1</mark>')}
async function load(){if(L.all||L.busy)return;L.busy=true;
  try{const r=await fetch('changelog.json',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);L.all=await r.json()}catch(e){L.err=String(e.message||e)}
  L.busy=false;render()}
function render(){const el=$('#log-main');if(!el)return;
  if(!L.all){el.innerHTML='<div class="card">'+(L.err?'<div class="box l1">Protokoll nicht geladen: '+esc(L.err)+'</div>':'<div class="note">Lade …</div>')+'</div>';load();return}
  const q=L.q.trim().toLowerCase(),words=q.split(/\s+/).filter(Boolean);
  let E=L.all.filter(e=>{const s=(e.t+' '+fd(e.t)+' '+(e.v?'v'+e.v:'')+' '+e.m+' '+e.b).toLowerCase();return words.every(w=>s.includes(w))});
  if(L.old)E=E.slice().reverse();
  const box=$('#log-list');
  if(!box){el.innerHTML='<div class="card"><div class="row"><input id="log-q" type="search" placeholder="Suchen (z. B. Nebel, Gas, 03.12.)" style="flex:1;min-width:200px"><label><input type="checkbox" id="log-old"> älteste zuerst</label></div><div id="log-n" class="note"></div><div id="log-list"></div></div>';
    $('#log-q').oninput=e=>{L.q=e.target.value;render()};$('#log-old').onchange=e=>{L.old=e.target.checked;render()};return render()}
  $('#log-n').textContent=E.length+' von '+L.all.length+' Einträgen';
  let h='',cur='';const hq=words[0]||'';
  for(const e of E){const d=e.t.slice(0,10);if(d!==cur){if(cur)h+='</ul>';cur=d;h+='<h3 class="logday">'+fd(e.t)+'</h3><ul class="loglist">'}
    h+='<li><span class="logt">'+e.t.slice(11,16)+'</span>'+(e.v?'<span class="logv">v'+esc(e.v)+'</span>':'')+'<span class="logm">'+hl(e.m,hq)+(e.b?'<span class="logb">'+hl(e.b,hq).replace(/\n/g,'<br>')+'</span>':'')+'</span></li>'}
  box.innerHTML=E.length?h+'</ul>':'<div class="note">Nichts gefunden.</div>'}
/* Abschnitt «Log» unter Einstellungen – nur für den Admin sichtbar; lädt beim Aufklappen */
async function showTab(){const b=$('#set-log');if(!b)return;let ok=!!(window.claude&&window.claude.use);
  if(!ok)try{const P=await W.proxyOK();ok=!!(P&&P.admin&&P.user)}catch(e){}
  b.hidden=!ok;if(!ok)b.open=false;else if(!b.dataset.bound){b.dataset.bound='1';b.addEventListener('toggle',()=>{if(b.open)render()})}}
function boot(){showTab()}
window.BWLOG={L,render,load,showTab};
if(document.readyState!=='loading')setTimeout(boot,0);else document.addEventListener('DOMContentLoaded',boot);
})();
