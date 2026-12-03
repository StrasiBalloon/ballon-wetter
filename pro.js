/* Abo-Version: Name, Abo-Laufzeit und Abmelden in der Kopfzeile; der Spendenknopf entfällt. */
(function(){
  const fD=t=>new Date(t).toLocaleDateString('de-CH');
  function hdr(me){const h=document.querySelector('header');if(!h)return;const d=document.querySelector('#donate');if(d)d.remove();
    let el=document.querySelector('#acct');if(!el){el=document.createElement('div');el.id='acct';el.style.cssText='display:flex;gap:8px;align-items:center;font-size:13px;color:#fff';const rl=document.querySelector('#reload');h.insertBefore(el,rl||null)}
    const soon=!me.admin&&me.until&&me.until-Date.now()<30*864e5;
    el.innerHTML='<span>'+(me.vorname?me.vorname+' '+me.name:me.email)+' · '+(me.admin?'Admin':'Abo bis '+fD(me.until))+'</span>'+(me.admin?'<a href="admin.html" style="color:#fff;font-weight:700">Verwaltung</a>':'')+(soon?'<a href="abo.html" style="color:#fff;font-weight:700">verlängern</a>':'')+'<button id="logout" style="background:#fff;color:#003a75;border:0;border-radius:8px;padding:6px 10px;font-weight:700;cursor:pointer">Abmelden</button>';
    document.querySelector('#logout').onclick=async()=>{await fetch('/api/auth/logout',{method:'POST'});location.href='/login.html'}}
  fetch('/api/me').then(r=>r.json()).then(me=>{if(!me.login){location.href='/login.html';return}if(!me.active){location.href='/abo.html';return}hdr(me)}).catch(()=>{});
})();
