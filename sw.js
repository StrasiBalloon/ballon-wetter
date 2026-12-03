/* Offline-Speicher: App-Dateien zuerst aus dem Speicher (im Hintergrund aktualisiert), Wetterabrufe zuerst übers Netz und bei
   fehlendem Netz die zuletzt geladene Antwort. So bleibt die gerechnete Fahrt im Korb ohne Netz verfügbar. */
const C='bw-2.1.0'; // = BW_VER.v in app.js
self.addEventListener('install',e=>{self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.startsWith('/api/')){e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request).then(r=>r||new Response('{"error":true,"reason":"offline"}',{status:503,headers:{'content-type':'application/json'}}))));return}
  e.respondWith(caches.open(C).then(async x=>{const hit=await x.match(e.request);const net=fetch(e.request).then(r=>{if(r.ok)x.put(e.request,r.clone());return r}).catch(()=>hit);return hit||net}))});
