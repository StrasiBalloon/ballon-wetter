/* Balloon Manager – Tutorial: geführte Tour je Reiter direkt in der App.
   Hebt das echte Bedienelement hervor und erklärt es in zwei, drei Sätzen. Start über «?» im Kopf jedes Reiters,
   über «Tutorial» im Benutzer-Menü oder beim ersten Besuch eines Reiters (einmal angeboten, im Browser gemerkt). */
(function(){
'use strict';
if(typeof document==='undefined'||typeof document.createElementNS!=='function')return;
const $=s=>document.querySelector(s);
const T={
  app:[
    {t:'Willkommen bei Balloon Manager',x:'Diese kurze Tour zeigt dir, wo du was findest. Du kannst sie jederzeit über das «?» oben in jedem Reiter oder über «Tutorial» im Benutzer-Menü wieder starten.'},
    {s:'#tabs',t:'Reiter',x:'Jeder Reiter ist ein Werkzeug: Region (Fahrt am Startplatz), Wetterkarte, Alpenüberquerung, Weitfahrt, Eco Flight, Gasballon, Nachrechnen, Tragkraft und Einstellungen. Ein Schloss heisst: im Tarif nicht enthalten.'},
    {s:'#net',t:'Ladebalken',x:'Hier fährt ein Ballon, solange Daten geladen oder Fahrten gerechnet werden. Ist er am Ziel, ist alles da.'},
    {s:'#acct',t:'Dein Konto',x:'Über dein Icon erreichst du Profil, Meine Fahrten, Problem melden und Abmelden. Im Profil schaltest du auch die E-Mail-Benachrichtigungen ein oder aus.'},
    {s:'#lang',t:'Sprache',x:'Die App spricht Deutsch, Englisch und weitere Sprachen. «Auto» nimmt die Sprache deines Geräts.'},
    {s:'[data-tab=setup]',t:'Zuerst: Einstellungen',x:'Lege einmal deine Grenzwerte fest (Wind, Böen, Sicht, Wolken) und deinen Ballon. Alle Ampeln in der App rechnen damit.'}],
  region:[
    {t:'Region – die Fahrt am Startplatz',x:'Hier planst du eine normale Fahrt: Startplatz wählen, Fenster am Morgen oder Abend prüfen, Trajektorien ansehen.'},
    {s:'#r-head',t:'1 · Startplatz und Fenster',x:'Wähle Startplatz, Tag und Morgen/Abend. Die Ampel zeigt sofort, ob das Fenster nach deinen Grenzwerten fahrbar ist. Fährst du mit der Maus über ein Symbol, steht es in Klartext da.'},
    {s:'#r-fog',t:'Nebel',x:'Bei Nebelgefahr zeigt die Karte im Umkreis von 50 km, wo Nebel liegt (grau), wo es knapp ist (gelb) und welche Hügel darüber herausragen. Dazu die Regeln für einen Nebelstart.'},
    {s:'#r-traj',t:'2 · Trajektorien',x:'Mehrere Wettermodelle rechnen den Weg des Ballons für verschiedene Fahrhöhen. Liegen die Linien nah beieinander, ist die Prognose sicherer.'},
    {s:'#r-map .vm-layb',t:'Ebenen der Karte',x:'Mit diesem Knopf blendest du ein, was du sehen willst: Lufträume, Fahrwege, Stationen, Strassen, Stromleitungen und mehr. Die Auswahl gilt für alle Karten.'},
    {s:'#r-map',t:'3 · Karte',x:'Ziehen verschiebt, + / − zoomt. Fährst du über einen Fahrweg, siehst du Zeit und Höhe; ein Klick hält den Punkt fest und zeigt Lufträume und Gelände.'},
    {s:'#r-atm',t:'Thermik & Gewitter',x:'Wann beginnt die Thermik? Bis dann muss eine Morgenfahrt fertig sein. Dazu Gewitterwahrscheinlichkeit, Quellwolken und Nullgradgrenze (meteoblue).'}],
  wetter:[
    {t:'Wetterkarte',x:'Grosswetterlage und Wind in vier Höhen, 72 Stunden zum Abspielen. Startet mit rund 200 km um deinen Startplatz.'},
    {s:'#x-play',t:'Abspielen',x:'Lässt die Stunden laufen. Mit «◀ 1 h» und «1 h ▶» gehst du schrittweise, der Schieber darunter springt direkt zu einer Stunde.'},
    {s:'#x-lev',t:'Höhe',x:'Boden, 1500 m, 3000 m oder 5500 m. Mit einer eingeblendeten Fahrt folgt die Höhe automatisch der Fahrhöhe.'},
    {s:'#x-map .vm-layb',t:'Ebenen',x:'Windpfeile, Böen, Isobaren, Wolken nach Stockwerk, Regen, Radar – alles einzeln ein- und ausschaltbar. Jede Ebene ist kurz erklärt.'},
    {s:'#x-map',t:'Punkt antippen',x:'Ein Klick in die Karte zeigt die Werte an diesem Ort für die gewählte Stunde. Die Fähnchen sind Messstationen mit dem Wind von jetzt.'},
    {s:'#r-stn',t:'Messwerte jetzt',x:'Gemessener Wind der Stationen um deinen Startplatz – der Abgleich zwischen Prognose und Wirklichkeit vor dem Start. Ampel nach deinen Grenzwerten.'}],
  alpen:[
    {t:'Alpenüberquerung',x:'Sucht Tage und Startzeiten, an denen ein Heissluftballon über die Alpen kommt – mit Fahrhöhe, Sauerstoff, Lufträumen und Landung im Süden.'},
    {s:'#a-head',t:'1 · Einstellungen',x:'Startplätze, Zeitraum, maximale Höhe und Ballon. Mailänder Lufträume und Sperrgebiete werden automatisch gemieden.'},
    {s:'#a-run',t:'2 · Rechnen',x:'Startet die Suche. Der Ladebalken oben zeigt den Fortschritt.'},
    {s:'#a-mapcard',t:'3 · Ergebnis auf der Karte',x:'Die beste Fahrt ist hervorgehoben. Tippe eine Zeile in der Liste an, um eine andere Fahrt zu sehen.'},
    {s:'#a-detail',t:'4 · Details und Beobachten',x:'Vertikalprofil, Steuerplan, Wetter unterwegs, METAR/TAF der Flugplätze, Fahrtbriefing als PDF – und «Fahrt beobachten»: alle 12 Stunden neu gerechnet, E-Mail bei Änderungen.'}],
  weit:[
    {t:'Weitfahrt',x:'Weit- und Nachtfahrten mit dem Heissluftballon: so weit wie möglich mit dem Gas an Bord, Landung vor Sonnenuntergang oder an der Küste mit Abstand.'},
    {s:'#w-head',t:'1 · Einstellungen',x:'Startplatz, Tag, Ballon und Flaschen, maximale Höhe.'},
    {s:'#w-run',t:'2 · Rechnen',x:'Rechnet viele Startzeiten und Höhenstrategien durch und sortiert nach Strecke.'},
    {s:'#w-map',t:'3 · Karte',x:'Die gewählte Fahrt mit Steuerplan: wann auf welche Höhe, um die Richtung zu treffen.'},
    {s:'#w-detail',t:'4 · Details',x:'Profil, Gasverbrauch, Lufträume, METAR/TAF und «Fahrt beobachten».'},
    {s:'#w-replan',t:'In der Luft neu planen',x:'Unterwegs Position, Höhe und Restgas eingeben – die Fahrt wird mit dem neusten Modelllauf ab dort weitergerechnet.'}],
  eco:[
    {t:'Eco Flight',x:'Wertung aus Dauer und Strecke mit wenig Gas: die App sucht Startzeiten und Höhen, bei denen der Ballon effizient fährt.'},
    {s:'#e-head',t:'1 · Einstellungen',x:'Startort, Tage, Ballon und Brenner.'},
    {s:'#e-run',t:'2 · Rechnen',x:'Startet die Suche über die gewählten Tage.'},
    {s:'#e-map',t:'3 · Karte',x:'Die gewählte Fahrt auf der Karte.'},
    {s:'#e-detail',t:'4 · Details',x:'Wertung, Gas, Profil und «Fahrt beobachten».'}],
  gas:[
    {t:'Gasballon',x:'Langstrecke mit dem Gasballon über bis zu 72 Stunden: Ballast, Nacht, Meer, Lufträume und Sperrgebiete werden berücksichtigt.'},
    {s:'#g-head',t:'1 · Einstellungen',x:'Startorte, Startzeiten (Sonnenuntergang, Nacht, Sonnenaufgang), Ballast und Ziel (Strecke oder Dauer).'},
    {s:'#g-run',t:'2 · Rechnen',x:'Rechnet alle Startorte und -zeiten. Beim Gasballon fährt im Ladebalken der Blaser-Gasballon.'},
    {s:'#g-map',t:'3 · Karte',x:'Gewählte Fahrt mit Steuerplan. Sperrgebiete erscheinen erst, wenn die Fahrt in die Nähe kommt.'},
    {s:'#g-detail',t:'4 · Details und Beobachten',x:'Höhenprofil, Ballast, Wetter unterwegs, METAR/TAF, Briefing und «Fahrt beobachten».'},
    {s:'#g-replan',t:'In der Luft neu planen',x:'Position, Höhe und restlichen Ballast eingeben – Fortsetzung mit dem neusten Modelllauf.'}],
  nach:[
    {t:'Nachrechnen',x:'Vergleicht deine echte Spur (GPX) mit der damaligen Prognose. Daraus lernt das Strasi-Modell und korrigiert künftig den Wind.'},
    {s:'#n-main',t:'Spur laden und vergleichen',x:'GPX-Datei wählen oder eine gespeicherte Fahrt nehmen. Die Tabelle zeigt je Höhe, wie stark und aus welcher Richtung der Wind wirklich war.'},
    {s:'#n-map',t:'Karte',x:'Echte Spur und Prognose übereinander.'}],
  lift:[
    {t:'Tragkraft',x:'Rechnet, wie viel dein Ballon bei Temperatur, Höhe und Hüllentemperatur tragen kann – mit Personen, Flaschen und Ausrüstung.'},
    {s:'#l-main',t:'Werte eingeben',x:'Ballon wählen, Gewichte eintragen. Die Ampel zeigt, ob das Abfluggewicht passt.'}],
  setup:[
    {t:'Einstellungen',x:'Hier legst du fest, was für dich fahrbar ist. Alle Ampeln der App richten sich danach.'},
    {s:'#s-main .card',t:'Grenzwerte',x:'Wind, Böen, Sicht, Spread und Wolken – mit Symbolen. Grün = gut, gelb = mit Vorbehalt, rot = nicht fahren.'},
    {s:'#s-main',t:'Ballone und Quellen',x:'Deine Ballone mit Gewichten, Wettermodelle und Datenquellen.'}]
};
const NAME={app:'Überblick',region:'Region',wetter:'Wetterkarte',alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon',nach:'Nachrechnen',lift:'Tragkraft',setup:'Einstellungen'};
const LS={get(){try{return JSON.parse(localStorage.getItem('bwTour')||'{}')||{}}catch(e){return{}}},set(o){try{localStorage.setItem('bwTour',JSON.stringify(o))}catch(e){}}};
const cur=()=>{const s=[...document.querySelectorAll('main section[id^="t-"]')].find(x=>!x.hidden);return s?s.id.slice(2):'region'};
const vis=el=>{if(!el)return false;const r=el.getBoundingClientRect();return r.width>2&&r.height>2};
let st=null;
function close(){if(!st)return;st.ov.remove();st.box.remove();st.hl.remove();document.removeEventListener('keydown',st.key);window.removeEventListener('resize',st.pos);window.removeEventListener('scroll',st.pos,true);st=null}
function start(name){close();const all=T[name]||T.app;const steps=all.filter(x=>!x.s||vis($(x.s)));if(!steps.length)return;
  const o=LS.get();o[name]=1;LS.set(o);
  const ov=document.createElement('div');ov.className='tour-ov';const hl=document.createElement('div');hl.className='tour-hl';const box=document.createElement('div');box.className='tour-box';box.setAttribute('role','dialog');box.setAttribute('aria-live','polite');
  document.body.append(ov,hl,box);st={name,steps,i:0,ov,hl,box};
  st.key=e=>{if(e.key==='Escape')close();else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1)};document.addEventListener('keydown',st.key);
  st.pos=()=>place();window.addEventListener('resize',st.pos);window.addEventListener('scroll',st.pos,true);
  ov.onclick=()=>close();box.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-tg]');if(!b)return;const g=b.dataset.tg;if(g==='x')close();else go(+g)};
  show()}
function go(d){if(!st)return;const n=st.i+d;if(n<0)return;if(n>=st.steps.length){close();return}st.i=n;show()}
function show(){const s=st.steps[st.i],el=s.s?$(s.s):null,n=st.steps.length,last=st.i===n-1;
  st.box.innerHTML='<div class="tour-k">'+NAME[st.name]+' · '+(st.i+1)+' / '+n+'</div><h3>'+s.t+'</h3><p>'+s.x+'</p><div class="tour-dots">'+st.steps.map((_,k)=>'<i'+(k===st.i?' class="on"':'')+'></i>').join('')+'</div>'+
    '<div class="tour-b"><button type="button" data-tg="x" class="tour-skip">'+(last?'Schliessen':'Überspringen')+'</button>'+(st.i?'<button type="button" data-tg="-1">Zurück</button>':'')+'<button type="button" data-tg="1" class="pri">'+(last?'Fertig':'Weiter')+'</button></div>';
  if(el){el.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(place,350)}place();const b=st.box.querySelector('.pri');if(b)b.focus({preventScroll:true})}
function place(){if(!st)return;const s=st.steps[st.i],el=s.s?$(s.s):null,B=st.box,H=st.hl,vw=innerWidth,vh=innerHeight;
  if(!el||!vis(el)){H.style.cssText='left:50%;top:40%;width:0;height:0';B.style.left=Math.max(10,(vw-B.offsetWidth)/2)+'px';B.style.top=Math.max(10,(vh-B.offsetHeight)/2)+'px';B.classList.add('mid');return}
  B.classList.remove('mid');const r=el.getBoundingClientRect(),p=6,top=Math.max(4,r.top-p),hgt=Math.min(vh-8,r.bottom+p)-top;
  H.style.cssText='left:'+(r.left-p)+'px;top:'+top+'px;width:'+(r.width+2*p)+'px;height:'+Math.max(20,hgt)+'px';
  const bw=B.offsetWidth,bh=B.offsetHeight;let y=r.bottom+p+10;if(y+bh>vh-8)y=r.top-p-10-bh;if(y<8)y=Math.min(vh-bh-8,Math.max(8,top+12));
  B.style.left=Math.min(vw-bw-8,Math.max(8,r.left+r.width/2-bw/2))+'px';B.style.top=y+'px'}
/* «?» in jedem Reiterkopf */
function heads(){for(const sec of document.querySelectorAll('main section[id^="t-"]')){const name=sec.id.slice(2);if(!T[name])continue;const h=sec.querySelector('.phead');if(!h||h.querySelector('.tour-q'))continue;
    const b=document.createElement('button');b.type='button';b.className='tour-q';b.title='Tutorial zu '+NAME[name];b.setAttribute('aria-label','Tutorial zu '+NAME[name]);b.textContent='?';b.onclick=e=>{e.stopPropagation();start(name)};h.appendChild(b)}}
/* beim ersten Besuch eines Reiters einmal anbieten */
let offered={};
function offer(name){const o=LS.get();if(o.off||o[name]||offered[name]||st||!T[name])return;offered[name]=1;
  const t=document.createElement('div');t.className='tour-offer';t.innerHTML='<span><b>Neu hier?</b> Kurze Tour zu «'+NAME[name]+'» (1 Minute).</span><button type="button" class="pri" data-o="go">Tour starten</button><button type="button" data-o="later">Später</button><button type="button" data-o="never" class="tour-skip">Nie mehr anbieten</button>';
  document.body.appendChild(t);const done=()=>t.remove();
  t.onclick=e=>{const b=e.target.closest&&e.target.closest('[data-o]');if(!b)return;const k=b.dataset.o,o2=LS.get();if(k==='go'){done();start(name)}else if(k==='never'){o2.off=1;LS.set(o2);done()}else{done()}};
  setTimeout(done,20000)}
function tick(){heads();const o=LS.get();const name=o.app?cur():'app';setTimeout(()=>offer(name),900)}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#tabs button[data-tab]'))setTimeout(tick,400);if(t.closest('[data-tour]')){e.preventDefault();const m=$('#acct-menu');if(m)m.hidden=true;start(t.closest('[data-tour]').dataset.tour||cur())}});
window.BWTOUR={start,close,T,cur,reset(){LS.set({})}};
/* Start über Link: …/#region&tour (aus der Anleitung) */
function fromLink(){const m=/[#&]tour(?:=([a-z]+))?/.exec(location.hash);if(!m)return;const n=m[1]||cur();const b=document.querySelector('#tabs button[data-tab="'+n+'"]');if(b&&n!==cur())b.click();setTimeout(()=>start(n),b?1200:300)}
setTimeout(fromLink,2600);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(tick,2500));else setTimeout(tick,2500);
})();
