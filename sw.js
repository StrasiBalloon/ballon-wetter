/* Offline-Speicher: App-Dateien zuerst aus dem Speicher (im Hintergrund aktualisiert), Wetterabrufe zuerst übers Netz und bei
   fehlendem Netz die zuletzt geladene Antwort. So bleibt die gerechnete Fahrt im Korb ohne Netz verfügbar. */
const C='bw-2.4.0'; // = BW_VER.v in app.js
self.addEventListener('install',e=>{self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* Weiterleitung = Cloudflare-Anmeldung abgelaufen → "login"; kein Netz → letzte Antwort oder "offline". Kennzeichen x-bw-sw, damit die Seite es nicht als Wetterdaten liest. */
  const sw=(why,st)=>new Response('{"error":true,"reason":"'+why+'"}',{status:st,headers:{'content-type':'application/json','x-bw-sw':why}});
  if(u.pathname.startsWith('/api/')){e.respondWith(fetch(new Request(e.request,{redirect:'manual'})).then(r=>{if(r.type==='opaqueredirect'||(r.status>=300&&r.status<400))return sw('login',401);if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request).then(r=>r||sw('offline',503))));return}
  e.respondWith(caches.open(C).then(async x=>{const hit=await x.match(e.request);const net=fetch(e.request).then(r=>{if(r.ok)x.put(e.request,r.clone());return r}).catch(()=>hit);return hit||net}))});
