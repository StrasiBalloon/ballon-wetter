/* Einstiegsseite: Umschalter Monat/Jahr, Video nur ohne «weniger Bewegung». Keine Tracker, keine Abrufe. */
(function(){
var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,v=document.getElementById('wind');
if(v){if(rm){v.removeAttribute('autoplay');try{v.pause()}catch(e){}v.preload='none'}else{v.preload='auto';var p=v.play&&v.play();if(p&&p.catch)p.catch(function(){})}}
function per(k){document.querySelectorAll('[data-per]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.per===k?'true':'false')});
  document.querySelectorAll('.pr b[data-m],.per,.sv').forEach(function(e){e.textContent=e.getAttribute('data-'+k)})}
document.querySelectorAll('[data-per]').forEach(function(b){b.addEventListener('click',function(){per(b.dataset.per)})});
})();
