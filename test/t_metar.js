/* METAR/TAF: Antworten aller Abrufwege werden ausgepackt (Zwischenserver liefert {rawHtml:'[…]'}) */
const s=require('fs').readFileSync(require('path').join(__dirname,'..','metar.js'),'utf8');const J=new Function(s.slice(s.indexOf('const J=(t,d)'),s.indexOf('async function load'))+';return J')();
const a=[{icaoId:'LSZB',lat:46.91,lon:7.5},{icaoId:'LSMP',lat:46.84,lon:6.91}];let bad=0;const ok=(c,t)=>{if(!c)bad++;console.log((c?'ok   ':'FAIL ')+t)};
ok(J({rawHtml:JSON.stringify(a)}).length===2,'Zwischenserver {rawHtml}');ok(J(JSON.stringify(a)).length===2,'reiner Text');ok(J({markdown:'```json\n'+JSON.stringify(a)+'\n```'}).length===2,'Markdown');ok(J(a).length===2,'schon eine Liste');ok(J({rawHtml:'Fehler'}).length===0,'Fehlertext → leer');
console.log(bad?bad+' FEHLER':'alle METAR-Tests bestanden');process.exit(bad?1:0);
