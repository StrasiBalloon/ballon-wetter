/* Rückmeldung an David (Wunsch 14.12.2026): einfacher Weg für angemeldete Piloten. Konto-Menü «Rückmeldung» und dezenter Link in der Fusszeile.
   Mitgeschickt werden nur: Reiter, Schritt, App-Version, Gerätetyp (grob), Sprache. Wetterdaten und Orte nie – die aktuelle Fahrt
   (Startplatz, Zeit, Ampel) nur mit dem Häkchen «aktuelle Fahrt mitsenden». Server: functions/api/feedback.js. */
(function(){
'use strict';
const $=s=>document.querySelector(s),MAX=2000;
const me=()=>window.BWK&&window.BWK.me&&window.BWK.me();
function ctx(){const tab=(location.hash||'#region').slice(1).replace(/[^a-z]/g,'').slice(0,20),F=window.BWFL,f=F&&F.FL[tab];let step='';
  if(f){step=f.stage==='res'?'Ergebnis':'Eingaben';const w=document.querySelector('#t-'+tab+' [data-wz] .wzst.on');if(f.stage==='in'&&w)step+=' '+w.textContent.replace(/\s+/g,' ').trim().slice(0,20)}
  if(tab==='wetter'&&F&&F.reg)step=String(F.reg()||'');
  const w=Math.min(screen.width||innerWidth,innerWidth),coarse=matchMedia&&matchMedia('(pointer:coarse)').matches,dev=!coarse?'Computer':w<700?'Handy':'Tablet';
  const v=($('#ver')&&$('#ver').textContent.trim())||((document.querySelector('meta[name=airv]')||{}).content)||'';
  const L=(window.BWI18N&&window.BWI18N.lang)||document.documentElement.lang||'de';
  return{tab,step,ver:v.slice(0,30),dev,lang:['de','en','fr'].includes(L)?L:'de'}}
function trip(){const c=window.BWFL&&window.BWFL.cur&&window.BWFL.cur();return c?{label:c.label||'',kind:c.tab||'',lv:c.lv}:null}
/* WhatsApp-Chat mit David (Wunsch 18.12.2026): Link kommt vom Server (/api/me → wa), die Nummer steht nicht im öffentlichen Code */
const WAICON='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';
function waUrl(){const m=me(),u=m&&m.wa;if(!u||!/^https:\/\/wa\.me\/\d{8,15}$/.test(u))return '';const v=($('#ver')&&$('#ver').textContent.trim())||'';return u+'?text='+encodeURIComponent('Balloon Manager – Rückmeldung'+(v?' ('+v.slice(0,30)+')':'')+':\n')}
function waGrp(){const m=me(),g=m&&m.waGroup;return g&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}$/.test(g)?g:''}
function waSync(){const u=waUrl(),g=waGrp();const p=$('#fb-wa');if(p){p.hidden=!u;if(u)$('#fb-wal').href=u}const q=$('#fb-wg');if(q){q.hidden=!g;if(g)$('#fb-wgl').href=g}
  document.querySelectorAll('[data-wa]').forEach(a=>{a.hidden=!u;if(u)a.href=u});document.querySelectorAll('[data-wg]').forEach(a=>{a.hidden=!g;if(g)a.href=g})}
function open(){let ov=$('#fbbox');const T=trip();
  if(!ov){ov=document.createElement('div');ov.id='fbbox';ov.className='fbov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','fb-h');
    ov.innerHTML='<div class="card fbcard"><h2 id="fb-h">Rückmeldung an David</h2><p class="note">Was gefällt dir, was fehlt, was ist unklar? Ein paar Sätze genügen.</p>'+
      '<textarea id="fb-txt" maxlength="'+MAX+'" rows="6" aria-label="Rückmeldung" placeholder="Deine Rückmeldung …"></textarea><div class="note fbcnt" id="fb-cnt">0 / '+MAX+'</div>'+
      '<label class="fbtrip" id="fb-tripl"><input type="checkbox" id="fb-trip"> <span>aktuelle Fahrt mitsenden <span class="note" id="fb-tripn"></span></span></label>'+
      '<p class="note">Automatisch dabei: Reiter, Schritt, App-Version, Gerätetyp und Sprache. Keine Wetterdaten, keine Orte.</p>'+
      '<p class="fbwa" id="fb-wa" hidden><a class="wabtn" id="fb-wal" target="_blank" rel="noopener">'+WAICON+'<span>Per WhatsApp schreiben</span></a> <span class="note">direkt im Chat mit David</span></p>'+
      '<p class="fbwa" id="fb-wg" hidden><a class="wabtn" id="fb-wgl" target="_blank" rel="noopener">'+WAICON+'<span>Beta-Gruppe auf WhatsApp</span></a> <span class="note">mit allen Beta-Testern</span></p>'+
      '<div class="row" style="justify-content:flex-end;gap:8px"><button type="button" id="fb-x">Abbrechen</button><button type="button" class="pri" id="fb-send">Senden</button></div><div class="note" id="fb-msg" role="status"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click',e=>{if(e.target===ov||e.target.id==='fb-x')close()});
    ov.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    $('#fb-txt').addEventListener('input',()=>{$('#fb-cnt').textContent=$('#fb-txt').value.length+' / '+MAX});
    $('#fb-send').onclick=send}
  const l=$('#fb-tripl');l.hidden=!T;$('#fb-trip').checked=false;$('#fb-tripn').textContent=T?'('+T.label+')':'';$('#fb-msg').textContent='';
  if(!me()){$('#fb-msg').textContent='Bitte zuerst anmelden.';$('#fb-send').disabled=true}else $('#fb-send').disabled=false;
  waSync();
  ov.hidden=false;setTimeout(()=>{try{$('#fb-txt').focus()}catch(e){}},30)}
function close(){const ov=$('#fbbox');if(ov)ov.hidden=true}
async function send(){const txt=$('#fb-txt').value.trim(),msg=$('#fb-msg'),b=$('#fb-send');
  if(txt.length<3){msg.textContent='Bitte ein paar Worte schreiben.';return}if(txt.length>MAX){msg.textContent='Höchstens '+MAX+' Zeichen.';return}
  const wt=$('#fb-trip').checked,T=wt?trip():null;b.disabled=true;msg.textContent='Sende …';
  try{const r=await fetch('/api/feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.assign({text:txt,ctx:ctx()},T?{withTrip:true,trip:T}:{}))}),j=await r.json().catch(()=>({}));
    if(j.ok){msg.textContent='Danke – deine Rückmeldung ist bei David angekommen.';$('#fb-txt').value='';$('#fb-cnt').textContent='0 / '+MAX;setTimeout(close,2200)}
    else msg.textContent=j.reason||'Senden fehlgeschlagen.'}
  catch(e){msg.textContent='Server nicht erreichbar – bitte später nochmals.'}
  b.disabled=false}
document.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('[data-fb]');if(t){e.preventDefault();open()}});
document.addEventListener('bm:me',()=>{document.querySelectorAll('[data-fb-foot]').forEach(x=>{x.hidden=!me()});waSync()});
window.BWFB={open,close,ctx,send,waUrl,waGrp,waSync,WAICON};
})();
