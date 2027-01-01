/* Offline-Speicher: App-Dateien und Wetterabrufe zuerst übers Netz (so gilt immer die neuste Version und das neuste Wetter),
   nur ohne Netz aus dem Speicher. So bleibt die gerechnete Fahrt im Korb ohne Netz verfügbar. */
const C='bw-3.0.0'; // = BW_VER.v in app.js
const IMM='bw-imm'; // Dateien mit Inhaltskennung (?v=), unveränderlich
self.addEventListener('install',e=>{self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
/* Kennzeichen x-bw-sw: "login" = Cloudflare-Anmeldung abgelaufen, "offline" = kein Netz und nichts gespeichert, "cache" = alte gespeicherte Antwort */
const sw=(why,st)=>new Response('{"error":true,"reason":"'+why+'"}',{status:st,headers:{'content-type':'application/json','x-bw-sw':why}});
const mark=async r=>{const h=new Headers(r.headers);h.set('x-bw-sw','cache');return new Response(await r.blob(),{status:r.status,headers:h})};
/* Schwaches Netz (Startplatz im Tal): der Abruf hängt, ohne zu scheitern, und die App bliebe leer (26.12.2026). Liegt eine gespeicherte Fassung da, gilt sie nach ms;
   der Abruf läuft weiter und erneuert den Speicher für das nächste Mal. */
const soon=(req,net,ms,wrap)=>caches.match(req).then(hit=>{if(!hit)return net;let tm;return Promise.race([net,new Promise(r=>{tm=setTimeout(()=>r(null),ms)})]).then(r=>{clearTimeout(tm);return r||(wrap?wrap(hit):hit)},()=>wrap?wrap(hit):hit)});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* Live-Tracking: Positionen nie im Gerätespeicher ablegen – nur übers Netz */
  if(u.pathname.startsWith('/api/track'))return;
  /* Geteilte Fahrt (share.html, /api/shared): nie im Gerätespeicher – zurückgezogen heisst weg */
  if(u.pathname==='/share.html'||u.pathname==='/share-view.js'||u.pathname==='/api/shared')return;
  /* Konto, Datenexport und Verwaltung nie im Gerätespeicher (geteiltes Gerät, S-13) */
  if(/^\/api\/(auth|admin)\//.test(u.pathname))return;
  /* Kartenschlüssel (MapTiler) nie im Gerätespeicher – nach dem Abmelden muss er weg sein */
  if(u.pathname==='/api/maptiler'||u.pathname==='/api/webcams')return;/* Webcams: Bild-Adressen laufen nach 10 min ab – nie im Gerätespeicher */
  /* Feines Gelände (/api/dem/<Version>/…, demv.js): unveränderlich (Version im Pfad) – zuerst aus dem Speicher, sonst übers Netz und ablegen; höchstens ~4000 Teilstücke (älteste zuerst weg) */
  if(u.pathname.startsWith('/api/dem/')){e.respondWith(caches.open('bw-dem').then(c=>c.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(r.ok&&!r.redirected){const cp=r.clone();c.put(e.request,cp).then(()=>{if(Math.random()<0.02)c.keys().then(K=>{if(K.length>4000)return Promise.all(K.slice(0,K.length-3500).map(q=>c.delete(q)))})}).catch(()=>{})}return r}))).catch(()=>fetch(e.request)));return}
  /* Anmeldungen Ballontage (ebt.html): Schlüssel und Daten nie im Gerätespeicher, und die Seite selbst nie als App speichern */
  if(u.pathname.startsWith('/api/ebt')||u.pathname==='/ebt.html'||u.pathname==='/ebt.js')return;
  if(u.pathname.startsWith('/api/')){const net=fetch(new Request(e.request,{redirect:'manual'})).then(r=>{if(r.type==='opaqueredirect'||(r.status>=300&&r.status<400))return sw('login',401);if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r})
    .catch(()=>caches.match(e.request).then(r=>r?mark(r):sw('offline',503)));
    e.waitUntil(net.catch(()=>{}));e.respondWith(u.pathname==='/api/me'?soon(e.request,net,6000,mark):net);return}
  /* T-06: Dateien mit Inhaltskennung (?v=…, setzt tools/build.js) ändern sich nie – zuerst aus dem Speicher, ohne Nachfrage. Ältere Fassungen derselben
     Datei werden beim Speichern entfernt. Ausnahme: Reiter mit Paketsperre (alps.js, eco.js, ziel.js) – dort entscheidet immer der Server. */
  if(u.searchParams.has('v')&&/\.(js|css|json)$/.test(u.pathname)&&!/^\/(alps|eco|ziel)\.js$/.test(u.pathname)){e.respondWith(caches.open(IMM).then(c=>c.match(e.request).then(hit=>hit||fetch(e.request.url,{credentials:'same-origin'}).then(r=>{
      if(r.ok&&!r.redirected){const cp=r.clone();c.keys().then(K=>Promise.all(K.filter(q=>new URL(q.url).pathname===u.pathname&&q.url!==e.request.url).map(q=>c.delete(q)))).then(()=>c.put(e.request,cp)).catch(()=>{})}return r}))).catch(()=>fetch(e.request)));return}
  /* immer beim Server nachfragen (ETag) – sonst hält der Browser-Cache von Cloudflare (4 h) alte Programmteile fest */
  const net=(e.request.mode==='navigate'?fetch(e.request,{cache:'no-cache'}):fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'})).then(r=>{/* Einstiegsseite (Weiterleitung ohne Sitzung) nie als App speichern */if(r.ok&&!r.redirected&&!/^\/(de|en|fr)\//.test(new URL(r.url||e.request.url).pathname)){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request).then(r=>r||Response.error()));
  e.waitUntil(net.catch(()=>{}));e.respondWith(soon(e.request,net,4000))});

/* Benachrichtigung «… ist live»: anzeigen und beim Antippen direkt die Live-Ansicht öffnen (nur eigene Seiten) */
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(_){d={title:'Balloon Manager',body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'Balloon Manager',{body:d.body||'',tag:d.tag||'bm',icon:'/icon-192.png',badge:'/favicon.png',data:{url:d.url||'/'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const u=new URL((e.notification.data&&e.notification.data.url)||'/',self.location.origin);const url=u.origin===self.location.origin?u.href:self.location.origin+'/';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L)if(c.url===url&&'focus' in c)return c.focus();return self.clients.openWindow(url)}))});
