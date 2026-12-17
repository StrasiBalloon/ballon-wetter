/* C-13 (Entscheid David 17.12.2026): Gasballon «Unterwegs» – Regen und Sicht nach eigener Gas-Regel.
   Regen: unter 1 mm/h kein Hinweis, 1–4 mm/h Hinweis (Ampel unverändert), über 4 mm/h oder länger als 2 h über 1 mm/h gelb.
   Sicht: unter 800 m bis 1 h am Stück ok (auch 0 m), länger als 1 h am Stück gelb – mit Zeitraum und Ort. Text de/en/fr.
   Aufruf: node test/t_gasregen.js */
globalThis.window=globalThis;const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');require('../core.js');
const I18N=JSON.parse(fs.readFileSync(path.join(R,'i18n.json'),'utf8'));
require('../gaswx.js');const G=window.BWGW;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const t0=Date.UTC(2026,11,21,18),th={capeGo:300,capeNo:800,pNo:0.3,visNo:1.5};
/* Abschnitte alle 3 h, Stundenwerte prH/visH wie far.js routeDetail */
const sec=(k,prH,visH)=>({p:{lat:48+k*0.1,lon:11+k*0.2,t:t0+k*3*36e5,alt:1500},lb:{T:2,cc:10,ws:30,wd:270},cl:10,cm:0,chh:0,fz:1800,pr:prH[0],prH,cape:50,vis:visH[0],visH});
const run=L=>{const wx=L.map((v,k)=>sec(k,v[0],v[1])),h=G.html({land:{t:t0+L.length*3*36e5}},wx,{th,cov:60,place:(a,b)=>'P'+a.toFixed(1)});
  const crit=[...h.matchAll(/<li class="l(\d)">.*?<b>([^<]*)<\/b>/g)].map(m=>m[1]+':'+m[2]),band=[...h.matchAll(/class="gwb l(\d)/g)].map(m=>+m[1]);return{h,crit,band}};
const dry=[[0,0,0],[20000,20000,20000]];
/* 1) leichter Regen < 1 mm/h: kein Hinweis (vorher ab 0,3 mm/h gelb) */
{const r=run([[[0.8,0.9,0.5],dry[1]],dry,dry]);ok(!r.crit.length&&r.band.every(v=>v===0),'Regen 0,8 mm/h: kein Hinweis, Ampel grün ('+r.crit.join(' | ')+')')}
/* 2) 1–4 mm/h kurz (2 h): Hinweis, Ampel unverändert grün */
{const r=run([[[2,3,0.4],dry[1]],dry,dry]);ok(r.crit.length===1&&/^0:Niederschlag 1–4 mm\/h/.test(r.crit[0])&&r.band.every(v=>v===0),'Regen 2–3 mm/h während 2 h: Hinweis, Ampel grün ('+r.crit.join(' | ')+')')}
/* 3) über 4 mm/h: gelb */
{const r=run([[[0.5,4.5,0.5],dry[1]],dry,dry]);ok(r.crit.some(c=>/^1:Starker Niederschlag/.test(c))&&r.band[0]===1,'Regen 4,5 mm/h: gelb')}
/* 4) länger als 2 h über 1 mm/h (3 h, über die Abschnittsgrenze): gelb, mit Zeitraum */
{const r=run([[[0,1.5,1.5],dry[1]],[[1.2,0,0],dry[1]],dry]);ok(r.crit.some(c=>/^1:Niederschlag über 1 mm\/h länger als 2 h \(\d\d:\d\d–\d\d:\d\d, 3 h\)/.test(c))&&r.band[0]===1&&r.band[1]===1&&r.band[2]===0,'Regen 1,2–1,5 mm/h während 3 h (zwei Abschnitte): gelb ('+r.crit.join(' | ')+')')}
/* 5) genau 2 h über 1 mm/h: nur Hinweis */
{const r=run([[[0,1.5,1.5],dry[1]],dry,dry]);ok(!r.crit.some(c=>c[0]==='1')&&r.band.every(v=>v===0),'Regen 2 h über 1 mm/h: kein Gelb')}
/* 6) Sicht 0 m während 1 h: ok */
{const r=run([[dry[0],[20000,0,20000]],dry,dry]);ok(!r.crit.length&&r.band.every(v=>v===0),'Sicht 0 m während 1 h: ok, kein Hinweis')}
/* 7) Sicht unter 800 m während 2 h (über die Abschnittsgrenze): gelb mit Zeitraum und Ort */
{const r=run([[dry[0],[20000,20000,500]],[dry[0],[700,20000,20000]],dry]);const c=r.crit.find(x=>/^1:Sicht unter 800 m länger als 1 h/.test(x));
 ok(c&&/\(.+–\d\d:\d\d, P48\.0 – P48\.1\)/.test(c)&&r.band[0]===1&&r.band[1]===1&&r.band[2]===0,'Sicht 500/700 m während 2 h: gelb mit Zeitraum und Ort («'+c+'»)')}
/* 8) Sicht 1,2 km (vorher gelb unter 1,5 km): kein Hinweis mehr */
{const r=run([[dry[0],[1200,1200,1200]],dry,dry]);ok(!r.crit.length,'Sicht 1,2 km: kein Hinweis')}
/* 9) ohne Stundenwerte (ältere Daten): Abschnittswert gilt für die Dauer – 3 h über 1 mm/h → gelb */
{const x=sec(0,[0],[0]);delete x.prH;delete x.visH;x.pr=1.5;x.vis=20000;const h=G.html({land:{t:t0+3*36e5}},[x],{th,cov:60});ok(/gwb l1/.test(h),'ohne Stundenwerte: 1,5 mm/h über den ganzen 3-h-Abschnitt → gelb')}
/* 10) Übersetzungen en/fr und far.js liefert die Stundenwerte */
{const keys=['Starker Niederschlag (über 4 mm/h)','Niederschlag 1–4 mm/h (Hinweis)','Niederschlag über 1 mm/h länger als 2 h','Sicht unter 800 m länger als 1 h'];
 ok(keys.every(k=>I18N[k]&&I18N[k][0]&&I18N[k][1]),'Texte en/fr vorhanden');
 const far=fs.readFileSync(path.join(R,'far.js'),'utf8');ok(/prH:H\.precipitation\?H\.precipitation\.slice\(i,i\+nH\)/.test(far)&&/visH:H\.visibility\?H\.visibility\.slice\(i,i\+nH\)/.test(far),'far.js: Stundenwerte Regen/Sicht je Abschnitt')}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Gas-Regen/Sicht-Tests bestanden');process.exit(bad?1:0);
