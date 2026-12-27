/* Vorlage «Blaser Ballooning Team»: die bisherigen festen Startplätze. Koordinaten Waldhaus, Grünenmatt, Zollbrück, Affoltern, Weyer, Räbloch und Flugplatz Thun von David bestätigt (15.12.2026). Nur noch Vorlage (Team/Admin, Migration bestehender Geräte) – geladen von app.js und Mein Profil. */
(function(r){
const HASLE={id:'hasle',n:'Ballonwiese Blaser (Hasle)',lat:47.019,lon:7.656,g:'Tal',elev0:569};
/* Startorte der Alpenüberquerung (Ortslage, nicht die genaue Startwiese) – genutzt von alps.js und vom Widget im Profil */
r.ALP_STARTS=[{id:'lausanne',n:'Lausanne',lat:46.545,lon:6.640,elev0:600},{id:'fribourg',n:'Fribourg',lat:46.806,lon:7.161,elev0:630},{id:'thun',n:'Thun',lat:46.758,lon:7.628,elev0:560},
  {id:'hasle',n:'Hasle (Ballonwiese)',lat:HASLE.lat,lon:HASLE.lon,elev0:HASLE.elev0},{id:'buochs',n:'Buochs',lat:46.974,lon:8.420,elev0:450},{id:'ebnat',n:'Ebnat-Kappel',lat:47.262,lon:9.125,elev0:640},{id:'gossau',n:'Gossau SG',lat:47.416,lon:9.250,elev0:640},{id:'toblach',n:'Toblach (Südtirol)',lat:46.7335,lon:12.2205,elev0:1220},{id:'filzmoos',n:'Filzmoos (Salzburg)',lat:47.4335,lon:13.5180,elev0:1057}];
/* Eco-Flight-Startorte – kommen einmalig in die eigene Liste des Betreibers (app.js ecoAdmin) */
r.ECO_STARTS=[{id:'pontarlier',n:'Pontarlier (F)',lat:46.9035,lon:6.3547,elev0:840},{id:'montbeliard',n:'Montbéliard-Courcelles (LFSM)',lat:47.4870,lon:6.7906,elev0:317}];
/* Weitfahrt: früher für alle fest eingebaut, jetzt nur noch einmalig für die Liste des Betreibers (app.js farAdmin) */
r.FAR_STARTS=[{id:'toblach',n:'Toblach (Südtirol)',lat:46.7335,lon:12.2205,elev0:1220},{id:'belp',n:'Bern-Belp (Flughafen)',lat:46.9141,lon:7.4997,elev0:510}];
/* Startorte Gasballon – genutzt von far.js und vom Widget im Profil */
r.GAS_STARTS=[{id:'gladbeck',n:'Gladbeck',lat:51.570,lon:6.985,elev0:60},{id:'burgkirchen',n:'Burgkirchen a. d. Alz',lat:48.170,lon:12.720,elev0:420},{id:'augsburg',n:'Augsburg',lat:48.385,lon:10.860,elev0:480},{id:'bitterfeld',n:'Bitterfeld-Wolfen',lat:51.640,lon:12.290,elev0:80},{id:'stuttgart',n:'Stuttgart (Cannstatter Wasen)',lat:48.7935,lon:9.2197,elev0:225}];
r.SITES_TPL_BLASER=[HASLE,
 {id:'waldhaus',n:'Waldhaus',lat:47.00582,lon:7.70335,g:'Tal'},{id:'gruenenmatt',n:'Grünenmatt',lat:47.01175,lon:7.73237,g:'Tal'},{id:'zollbrueck',n:'Zollbrück',lat:46.98384,lon:7.74461,g:'Tal'},
 {id:'affoltern',n:'Affoltern i.E.',lat:47.06165,lon:7.73111,g:'Tal'},{id:'weyer',n:'Weyer (Weier i.E.)',lat:47.06314,lon:7.75046,g:'Tal'},
 {id:'raebloch',n:'Räbloch',lat:46.82093,lon:7.84607,g:'Berg'},{id:'entlebuch',n:'Entlebuch',lat:46.990,lon:8.060,g:'Berg'},{id:'soerenberg',n:'Sörenberg',lat:46.822,lon:8.038,g:'Berg'},{id:'thun',n:'Flugplatz Thun',lat:46.75656,lon:7.60013,g:'Berg'},
 {id:'interlaken',n:'Interlaken',lat:46.686,lon:7.863,g:'Berg'},{id:'adelboden',n:'Adelboden',lat:46.492,lon:7.560,g:'Berg'},{id:'gstaad',n:'Gstaad',lat:46.475,lon:7.285,g:'Berg'}];
/* Schangnau = Räbloch (David 16.12.2026): derselbe Startplatz. Einmalig (SET.migRaeb): ein unveränderter Vorlage-Eintrag Schangnau fliegt raus, wenn Räbloch da ist;
   Verweise (gewählter Startplatz, Favorit, Sektor-Einstellung, Listen von Startplätzen) zeigen danach auf Räbloch. Von Hand geänderte Einträge bleiben samt Verweisen.
   → true, wenn etwas geändert wurde */
r.SCHANGNAU_OLD={id:'schangnau',n:'Schangnau',lat:46.830,lon:7.850};
r.migRaebloch=function(S){if(!S||S.migRaeb)return false;const L=Array.isArray(S.sites)?S.sites:null;if(!L)return false;S.migRaeb=1;
  const i=L.findIndex(x=>x&&x.id==='schangnau'),rb=L.find(x=>x&&x.id==='raebloch'),o=r.SCHANGNAU_OLD,eq=(a,b)=>Math.abs(+a-b)<1e-4;if(i<0||!rb)return true;const x=L[i];
  if(!(x.tpl==='blaser'&&x.n===o.n&&eq(x.lat,o.lat)&&eq(x.lon,o.lon)))return true;
  L.splice(i,1);if(x.fav)rb.fav=true;
  if(S.mtn&&S.mtn.schangnau){if(!S.mtn.raebloch)S.mtn.raebloch=S.mtn.schangnau;delete S.mtn.schangnau}
  const walk=(o,d)=>{if(!o||typeof o!=='object'||d>6)return;for(const k of Object.keys(o)){if(k==='sites'&&o===S)continue;const v=o[k];
    if(v==='schangnau')o[k]='raebloch';else if(Array.isArray(v)){for(let j=0;j<v.length;j++)if(v[j]==='schangnau')v[j]='raebloch';v.forEach(e=>walk(e,d+1));const u=v.filter((e,j)=>typeof e!=='string'||v.indexOf(e)===j);if(u.length!==v.length)o[k]=u}else walk(v,d+1)}};
  walk(S,0);return true};
})(typeof window!=='undefined'?window:globalThis);
