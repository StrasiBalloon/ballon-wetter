/* G2-11: Weit-/Nachtfahrt prüfen den Luftraum in Deutschland und Frankreich wirklich (airspace_eu.json), nicht nur CH/IT/AT (airspace.json).
   Route durch CTR Stuttgart (DE) und CTR Strasbourg (FR) mit dem Index der Weitfahrt. Aufruf: node test/t_weitair.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;vm.runInThisContext(fs.readFileSync(R+'/core.js','utf8'));const B=globalThis.B;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const src=fs.readFileSync(R+'/far.js','utf8'),get=name=>{const i=src.indexOf('function '+name+'(');return i<0?null:src.slice(i,src.indexOf('\n',i))};
const airDecode=new Function(src.slice(src.indexOf('function airDecode('),src.indexOf('\n}',src.indexOf('function airDecode('))+2)+';return airDecode')();
const wz=get('weitZones');ok(!!wz,'far.js hat weitZones (Zonen der Weitfahrt: CH/IT/AT aus airspace.json, übrige Länder aus airspace_eu.json)');
ok(/async function weitIdx\(/.test(src)&&/idx=await weitIdx\(S0\.lat,S0\.lon\)/.test(src),'Weitfahrt rechnet mit weitIdx');
if(wz){const weitZones=new Function(wz+';return weitZones')();
  const ch=airDecode(JSON.parse(fs.readFileSync(R+'/airspace.json','utf8'))).zones,eu=airDecode(JSON.parse(fs.readFileSync(R+'/airspace_eu.json','utf8'))).zones;
  const cat={A:'hard',P:'hard',R:'warn',MIL:'warn',CTR:'warn',TMA:'warn'},idx=B.buildIndex(B.prepZones(weitZones(ch,eu),cat,2,4500)),idx0=B.buildIndex(B.prepZones(ch,cat,2,4500));
  const hit=(I,la,lo)=>{const h=B.zoneHit(I,la,lo,300,700,250,0);return h.warn.concat(h.hard||[]).map(z=>z.n).join(', ')};
  const s=hit(idx,48.69,9.22),f=hit(idx,48.54,7.63),s0=hit(idx0,48.69,9.22),c=hit(idx,47.46,8.55),c0=hit(idx0,47.46,8.55);
  ok(/STUTTGART/.test(s)&&!/STUTTGART/.test(s0),'CTR Stuttgart (DE) erkannt: «'+s+'» (vorher «'+s0+'»)');
  ok(/STRASBOURG/.test(f),'CTR Strasbourg (FR) erkannt: «'+f+'»');
  ok(c===c0,'Schweiz unverändert aus airspace.json (Zürich: «'+c+'»)')}
console.log(bad?bad+' von '+n+' Luftraum-Weitfahrt-Tests fehlgeschlagen':'alle '+n+' Luftraum-Weitfahrt-Tests bestanden');process.exit(bad?1:0);
