/* E4: Luftraum je Land – berührte Länder ohne Luftraumdaten werden gemeldet, unbestimmbares Land ebenfalls; nie stillschweigend «frei».
   Nachgestellte Länderliste (CH aus grenzen.json, ein erfundenes Rechteck «ES» als Testland). Aufruf: node test/t_airgap.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});
FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
const src=fs.readFileSync(R+'/far.js','utf8'),pick=name=>src.match(new RegExp('function '+name+'\\([^\\n]*(\\n  [^\\n]*)*'))[0];
vm.runInThisContext(src.match(/const ALPBOX=[^\n]*/)[0].replace('const','globalThis.ALPBOX=').replace(/;$/,'')+';'+pick('bbOf')+'\n'+pick('ccAt')+'\n'+pick('airGaps')+'\nglobalThis.T={bbOf,ccAt,airGaps}');
const G=JSON.parse(fs.readFileSync(R+'/grenzen.json','utf8')),L=[{cc:'CH',n:'Schweiz',p:G.ch,bb:T.bbOf(G.ch)},{cc:'ES',n:'Testland',p:[[[-5,40],[-1,40],[-1,43],[-5,43],[-5,40]]],bb:[40,43,-5,-1]}];
const have=new Set(['CH','IT','AT','DE','FR']);
let g=T.airGaps([{lat:46.95,lon:7.45},{lat:46.8,lon:7.9}],L,have);ok(!g.miss.length&&!g.unknown,'Bern–Emmental: Land mit Luftraum, kein Hinweis');
g=T.airGaps([{lat:41.5,lon:-3}],L,have);ok(g.miss.join()==='Testland','Land ohne Luftraumdaten wird genannt');
g=T.airGaps([{lat:46.95,lon:7.45}],null,have);ok(g.unknown,'ohne Länderdaten: «nicht sicher bestimmbar»');
g=T.airGaps([{lat:45.5,lon:9.2}],L,have);ok(g.unknown,'Mailand ausserhalb der bekannten Länder: «nicht sicher bestimmbar»');
g=T.airGaps([{lat:43.0,lon:5.5}],L,have);ok(!g.unknown||FAR.isLand(43.0,5.5)!==false,'Meer ohne Land: kein falscher Länderhinweis');
/* Rückfall ohne laender.json (nur CH/DE/FR bekannt): Hasle → Lago Maggiore → Novara und Toblach → Udine ohne Falschmeldung; Slowenien und Ungarn melden */
{const L0=L.slice(0,1),A=globalThis.ALPBOX;
 let h=T.airGaps([{lat:47.0,lon:7.66},{lat:46.6,lon:8.2},{lat:46.0,lon:8.65},{lat:45.45,lon:8.62}],L0,have,A);ok(!h.miss.length&&!h.unknown,'Hasle → Lago Maggiore → Novara: keine Falschmeldung (airspace.json/airspace_eu.json decken ab)');
 h=T.airGaps([{lat:46.73,lon:12.22},{lat:46.06,lon:13.24}],L0,have,A);ok(!h.unknown,'Toblach → Udine: keine Falschmeldung');
 h=T.airGaps([{lat:46.05,lon:14.5}],L0,have,A);ok(h.unknown,'Ljubljana (ausserhalb der Daten): Hinweis');
 h=T.airGaps([{lat:47.5,lon:19.0}],L0,have,A);ok(h.unknown,'Budapest: Hinweis')}
ok(/const AIRBY=\{LI:'CH'\}/.test(src)&&/for\(const k in AIRBY\)if\(have\.has\(AIRBY\[k\]\)\)have\.add\(k\)/.test(src),'Liechtenstein gilt über den Schweizer Export als abgedeckt (Gossau/Ebnat ohne Falschmeldung)');
{const lz=JSON.parse(fs.readFileSync(R+'/luftraum/laender.json','utf8')).c,L2=lz.map(c=>Object.assign({},c,{bb:T.bbOf(c.p)})),hv=new Set(['CH','IT','AT','DE','FR','NL','BE','PL','CZ','DK','LI'].concat(Object.keys(JSON.parse(fs.readFileSync(R+'/luftraum/index.json','utf8')).laender)));
 let h=T.airGaps([{lat:47.0,lon:7.66},{lat:46.6,lon:8.2},{lat:46.0,lon:8.65},{lat:45.45,lon:8.62}],L2,hv,null);ok(!h.miss.length&&!h.unknown,'echte Länderdaten: Hasle → Novara ohne Hinweis');
 h=T.airGaps([{lat:47.26,lon:9.12},{lat:47.1,lon:9.5},{lat:46.5,lon:9.8}],L2,hv,null);ok(!h.miss.length,'echte Länderdaten: Ebnat → am Rand von Liechtenstein → Engadin ohne Hinweis');
 h=T.airGaps([{lat:48.6,lon:22.5}],L2,hv,null);ok(h.miss.includes((lz.find(c=>c.cc==='UA')||{}).n),'echte Länderdaten: Ukraine (kein openAIP-Export) wird genannt: '+h.miss.join(', '))}
ok(/airGapHtml\(r\)/.test(src)&&/r\.kind!=='gas'\)try\{const g=airGapHtml\(r\);if\(g\)h\+=/.test(src),'Hinweis in der Fahrtdetailansicht, nicht im Gasballon');
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Luftraum-Länder-Tests bestanden');process.exit(bad?1:0);
