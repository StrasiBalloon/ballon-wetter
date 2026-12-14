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
function open(){let ov=$('#fbbox');const T=trip();
  if(!ov){ov=document.createElement('div');ov.id='fbbox';ov.className='fbov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','fb-h');
    ov.innerHTML='<div class="card fbcard"><h2 id="fb-h">Rückmeldung an David</h2><p class="note">Was gefällt dir, was fehlt, was ist unklar? Ein paar Sätze genügen.</p>'+
      '<textarea id="fb-txt" maxlength="'+MAX+'" rows="6" aria-label="Rückmeldung" placeholder="Deine Rückmeldung …"></textarea><div class="note fbcnt" id="fb-cnt">0 / '+MAX+'</div>'+
      '<label class="fbtrip" id="fb-tripl"><input type="checkbox" id="fb-trip"> <span>aktuelle Fahrt mitsenden <span class="note" id="fb-tripn"></span></span></label>'+
      '<p class="note">Automatisch dabei: Reiter, Schritt, App-Version, Gerätetyp und Sprache. Keine Wetterdaten, keine Orte.</p>'+
      '<div class="row" style="justify-content:flex-end;gap:8px"><button type="button" id="fb-x">Abbrechen</button><button type="button" class="pri" id="fb-send">Senden</button></div><div class="note" id="fb-msg" role="status"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click',e=>{if(e.target===ov||e.target.id==='fb-x')close()});
    ov.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    $('#fb-txt').addEventListener('input',()=>{$('#fb-cnt').textContent=$('#fb-txt').value.length+' / '+MAX});
    $('#fb-send').onclick=send}
  const l=$('#fb-tripl');l.hidden=!T;$('#fb-trip').checked=false;$('#fb-tripn').textContent=T?'('+T.label+')':'';$('#fb-msg').textContent='';
  if(!me()){$('#fb-msg').textContent='Bitte zuerst anmelden.';$('#fb-send').disabled=true}else $('#fb-send').disabled=false;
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
document.addEventListener('bm:me',()=>{document.querySelectorAll('[data-fb-foot]').forEach(x=>{x.hidden=!me()})});
window.BWFB={open,close,ctx,send};
})();
