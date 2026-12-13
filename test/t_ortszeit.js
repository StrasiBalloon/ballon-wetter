/* E4: Uhrzeiten für Plätze ausserhalb der Zürcher Zeitzone als «Ortszeit (Zürcher Zeit)» (Variante C); Schweiz unverändert. Aufruf: node test/t_ortszeit.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const src=fs.readFileSync(R+'/app.js','utf8'),line=k=>src.split('\n').find(l=>l.startsWith(k));
const c={B:{TZ:'Europe/Zurich'},ST:{ltz:null},Intl,Object};vm.createContext(c);vm.runInContext(line('const fT=')+'\n'+line('const fHM=')+'\nthis.fHM=fHM',c);
const t=Date.UTC(2026,11,13,14,0);
ok(c.fHM(t)==='15:00','ohne Ortszone: Zürcher Zeit 15:00');
c.ST.ltz='Europe/Zurich';ok(c.fHM(t)==='15:00','Schweizer Platz: unverändert');
c.ST.ltz='Europe/Berlin';ok(c.fHM(t)==='15:00','gleiche Uhrzeit (Berlin): nur einmal');
c.ST.ltz='America/Denver';ok(c.fHM(t)==='07:00 (15:00)','Denver: «07:00 (15:00)» = '+c.fHM(t));
c.ST.ltz='Pacific/Auckland';ok(c.fHM(t)==='03:00 (15:00)','Auckland (über die Datumsgrenze): '+c.fHM(t));
c.ST.ltz='Kein/Ort';ok(c.fHM(t)==='15:00','unbekannte Zone: Zürcher Zeit');
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Ortszeit-Tests bestanden');process.exit(bad?1:0);
