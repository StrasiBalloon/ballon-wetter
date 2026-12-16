/* G-R-10: Überwachung – «Daten fehlen» wird als eigener Stand gemeldet (nicht «fahrbar mit Vorbehalt»), auch in der E-Mail. Aufruf: node test/t_watchnd.js */
const path=require('path'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
require(R+'/core.js');const B=globalThis.B;let W=null;try{W=require(R+'/tools/watchsum.js')}catch(e){}
ok(!!W,'tools/watchsum.js (Zusammenfassung und Vergleich der Überwachung) vorhanden');
if(W){const base={ok:true,lv:0,end:{lat:45.3,lon:8.4},dist:180,dur:200,maxAlt:5000,warns:[],notes:[]};
 const r={ok:true,lv:1,end:{lat:45.3,lon:8.4},dflown:180,dur:200*60000,maxAlt:5000,warns:[],notes:['Start Hasle: Daten fehlen: Böen, Sicht'],sv:{lv:1,nd:['Böen','Sicht'],why:['Daten fehlen: Böen, Sicht']}};
 const cur=W.sumOf(r);ok(cur.nd&&cur.nd.join()==='Böen,Sicht','Stand merkt sich die fehlenden Werte ('+(cur.nd||[]).join(', ')+')');
 const ch=W.diff(base,cur,B);ok(ch.some(x=>/^Daten fehlen: Böen, Sicht/.test(x)),'Wechsel von Grün auf «Daten fehlen» ist eine wesentliche Änderung: '+ch.join(' | '));
 const t=W.standTxt(cur);ok(/^Daten fehlen \(Böen, Sicht\)/.test(t)&&!/fahrbar mit Vorbehalt/.test(t),'E-Mail «Neuer Stand»: '+t);
 ok(W.diff(cur,W.sumOf(Object.assign({},r,{lv:0,notes:[],sv:{lv:0,nd:[],why:[]}})),B).some(x=>/Wetterdaten wieder vollständig/.test(x)),'zurück zu vollständigen Daten wird gemeldet');
 ok(W.standTxt(W.sumOf(Object.assign({},r,{lv:1,notes:['Freigabezone'],sv:{lv:1,nd:[],why:[]}}))).startsWith('fahrbar mit Vorbehalt'),'echter Vorbehalt bleibt «fahrbar mit Vorbehalt»');}
/* «Meine Fahrten» ist seit 16.12.2026 ein Reiter (meine.js) – die Seite fahrten.html leitet nur noch weiter */
{const fs=require('fs');ok(/s\.nd&&s\.nd\.length\?'Daten fehlen'/.test(fs.readFileSync(R+'/meine.js','utf8'))&&/s&&s\.nd&&s\.nd\.length\?'Daten fehlen \('/.test(fs.readFileSync(R+'/fahrten.js','utf8')),'«Meine Fahrten» und Seite der Fahrt: Stand «Daten fehlen» statt «fahrbar mit Vorbehalt»')}
console.log(bad?bad+' von '+n+' Überwachungs-Datenlücken-Tests fehlgeschlagen':'alle '+n+' Überwachungs-Datenlücken-Tests bestanden');process.exit(bad?1:0);
