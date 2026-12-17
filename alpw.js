/* Balloon Manager – Rechen-Helfer der Alpenüberquerung (Web Worker, Rechenzeit 16.12.2026).
   Rechnet B.simulate und B.potential mit demselben core.js wie die Seite (Adresse kommt mit der ersten Nachricht).
   Die Seite schickt Gelände, Windfeld (ein flacher Puffer), Flachland-Maske, Lufträume und Vorausschau einmal; danach nur noch Aufträge.
   Gleiche Eingaben, gleicher Code, gleiche Reihenfolge der Rechenschritte – die Ergebnisse sind dieselben wie auf der Seite (test/t_perfgleich.mjs). */
'use strict';
let B=null;const S={F:null,plain:null,idx:{},pot:{},ens:null};
/* Windfeld aus {meta, packs}: je Teilfeld (tab, cl, tt, gp) ein Puffer, je Rasterpunkt eine Ansicht darauf (Länge aus L, -1 = fehlt) */
function unpackField(m){const F=Object.assign({},m.meta);
  for(const k in m.packs){const P=m.packs[k],C=self[P.ctor],buf=P.buf,BY=C.BYTES_PER_ELEMENT;let o=0;F[k]=P.L.map(row=>row==null?undefined:row.map(n=>{if(n<0)return undefined;const a=new C(buf,o*BY,n);o+=n;return a}))}
  return F}
function sim(o){return B.simulate(Object.assign({},o,{F:S.F,plain:S.plain,idx:S.idx[o.ceil],pot:o.potKey!=null?S.pot[o.potKey]:undefined,ens:S.ens||undefined}))}
self.onmessage=e=>{const m=e.data;try{
  if(m.core&&!B){importScripts(m.core);B=self.B}
  if(m.dem){B.DEM.grids=m.dem.grids;B.DEM.noAlp=m.dem.noAlp;B.DEM.ver++}
  if(m.corr)Object.assign(B.CORR,m.corr);
  /* feines Gelände (Höchstwert-Kacheln) und Modellstreuung für den Gelände-Korridor (core.js FCR) */
  if(m.mt){for(const x of m.mt)B.DEM.mt.set(x.t,{z:x.z,la:x.la,lo:x.lo,lv:{}});B.DEM.noFc=m.noFc?1:0;B.DEM.ver++}
  if('ens' in m)S.ens=m.ens?m.ens.map(unpackField):null;
  if(m.field)S.F=unpackField(m.field);
  if(m.plain)S.plain=B.plainFns(m.plain);
  if(m.zones)for(const c in m.zones)S.idx[c]=B.buildIndex(m.zones[c]);
  if(m.pots)for(const k in m.pots)S.pot[k]=B.potMk(m.pots[k]);
  if(m.job==='pot'){const a=m.a,pl=S.plain,clr=a.clr;
    const p=B.potential(S.F,{t0:a.t0,t1:a.t1,dtH:a.dtH,res:a.res,levels:a.levels,ground:(la,lo)=>(B.terrMax(la,lo)||B.elev(la,lo,false)||500)+clr,term:(la,lo)=>-pl.d(la,lo)});
    S.pot[m.key]=p;self.postMessage({id:m.id,Q:p.Q});return}
  if(m.job==='sim'){self.postMessage({id:m.id,r:sim(m.o)});return}
  if(m.id!=null)self.postMessage({id:m.id,ok:1});
}catch(err){self.postMessage({id:m&&m.id,err:String(err&&err.stack||err)})}};
