/* Vorlage «Blaser Ballooning Team»: die bisherigen festen Startplätze. Koordinaten Waldhaus, Grünenmatt, Zollbrück, Affoltern, Weyer, Räbloch und Flugplatz Thun von David bestätigt (15.12.2026). Nur noch Vorlage (Team/Admin, Migration bestehender Geräte) – geladen von app.js und Mein Profil. */
(function(r){
const HASLE={id:'hasle',n:'Ballonwiese Blaser (Hasle)',lat:47.019,lon:7.656,g:'Tal',elev0:569};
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
