/* Uhrzeiten in der Ortszeit des Startorts (Wunsch David 14.12.2026, ersetzt Variante C «Ortszeit (Zürcher Zeit)»): fHM aus app.js mit core.js.
   Ohne Startort Zürcher Zeit; Startort in anderer Zone: nur dessen Ortszeit; unbekannte Zone: Rückfall. Aufruf: node test/t_ortszeit.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
globalThis.window=globalThis;require(R+'/core.js');const B=globalThis.B;
const src=fs.readFileSync(R+'/app.js','utf8'),line=k=>src.split('\n').find(l=>l.startsWith(k));
/* fT steht seit 196d3f8 (Zwischenspeicher der Formate) in der Zeile «const FTC=new Map(),fT=…» – Zeile mit der Definition von fT suchen, nicht nur den Zeilenanfang */
const lineFT=src.split('\n').find(l=>/^const (\w+=[^;]*,)?fT=/.test(l));
const c={B,ST:{},Intl,Object,Map,JSON};vm.createContext(c);vm.runInContext(lineFT+'\n'+line('const fHM=')+'\nthis.fHM=fHM',c);
const t=Date.UTC(2026,11,13,14,0),at=(tz,f)=>B.zrun(tz,f);
ok(c.fHM(t)==='15:00','ohne Ortszone: Zürcher Zeit 15:00');
ok(at('Europe/Zurich',()=>c.fHM(t))==='15:00','Schweizer Platz: unverändert');
ok(at('Europe/Berlin',()=>c.fHM(t))==='15:00','gleiche Uhrzeit (Berlin)');
ok(at('America/Denver',()=>c.fHM(t))==='07:00','Denver: nur Ortszeit 07:00 = '+at('America/Denver',()=>c.fHM(t)));
ok(at('Pacific/Auckland',()=>c.fHM(t))==='03:00','Auckland (über die Datumsgrenze): '+at('Pacific/Auckland',()=>c.fHM(t)));
ok(at('Kein/Ort',()=>c.fHM(t))==='15:00','unbekannte Zone: Zürcher Zeit');
B.Z.utc=true;ok(at('America/Denver',()=>c.fHM(t))==='14:00 Z','Profil UTC: 14:00 Z');B.Z.utc=false;
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Ortszeit-Tests bestanden');process.exit(bad?1:0);
