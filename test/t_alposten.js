/* Alpenüberquerung mit Start im Osten (Filzmoos): das Rechengebiet reicht bis 15,6° O, sonst trieb jede Fahrt bei Nordwestwind nach 30 min über den Rand bei 13,8° O
   und die Meldung nannte fälschlich das Gelände (Frage David 27.12.2026). Aufruf: node test/t_alposten.js (Wetter erfunden) */
const path=require('path'),R=path.join(__dirname,'..'),mock=require('./mock.js'),{boot}=require(path.join(R,'tools/headless.js'));
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const CH=process.argv[2],DIR=+(CH||0);const now=Date.now(),sh=o=>{if(o&&o.hourly){const d=Math.floor((now-Date.UTC(2026,10,30))/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily&&o.daily.time)o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10))}};
globalThis.__fetchText=async url=>{if(!/open-meteo\.com/.test(url))throw new Error('im Test nicht verfügbar');const j=mock.make((la,lo,z)=>({sp:z<1500?10:z<3000?35:60,dir:DIR}),{elev:(x,y)=>globalThis.B.elev(x,y,false)||500})(url);(Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};
/* je Windrichtung ein eigener Prozess: das Wetter bleibt sonst im Zwischenspeicher der App */
if(!CH){const {spawnSync}=require('child_process'),go=(d,s)=>{const q=spawnSync(process.execPath,[...process.execArgv,__filename,String(d),s],{encoding:'utf8',maxBuffer:1e8}),m=/^JSON(.*)$/m.exec(q.stdout||'');return m?JSON.parse(m[1]):{err:'kein Ergebnis '+(q.stderr||'').slice(-300),res:[]}};
  const w=x=>x.res.map(r=>(r.ok?'ok ':'')+(r.why||'')+' ['+r.lon1+']').slice(0,3).join(' | ');
  let r=go(310,'filzmoos');console.log('    310°:',r.err,w(r));ok(!r.err&&r.res.length>0&&r.res.some(x=>x.lonM>13.85),'Filzmoos bei Nordwestwind: Fahrten gehen über 13,8° O hinaus weiter (bis '+Math.max(...r.res.map(x=>x.lonM))+'°)');
  r=go(0,'filzmoos');console.log('      0°:',r.err,w(r));ok(r.res.some(x=>x.ok&&x.lat1<46.4),'Filzmoos bei Nordwind: Überquerung bis in die Ebene');
  r=go(285,'filzmoos');console.log('    285°:',r.err,w(r));ok(r.res.length>0&&r.res.every(x=>!x.ok)&&r.res.some(x=>/Rand des Rechengebiets/.test(x.why))&&!r.res.some(x=>/vor dem Gelände/.test(x.why)&&x.lonM>15.2),'Westwind: Grund nennt den Rand des Rechengebiets, nicht das Gelände');
  r=go(350,'hasle,toblach');ok(!r.err&&!/\|O/.test(r.k)&&r.box[3]===13.8,'ohne Start im Osten: Gebiet und Windfeld wie bisher');
  /* Abruf-Adressen der Höchstwert-Kacheln tragen die Prüfsumme (?r=…): alle drei Stellen müssen sie kennen, sonst rechnen Widget und Überwachung ohne feines Gelände */
  {const fs=require('fs'),rd=f=>fs.readFileSync(path.join(R,f),'utf8'),I=JSON.parse(rd('dem_vfp/index.json')),u='/api/dem/'+I.ver+'/m/N47E013/0?r='+I.m.r,rx=/const q = (\/\^.*?\$\/)\.exec\(f\)/.exec(rd('tools/headless.js'));
    ok(/^[0-9a-f]{8}$/.test(I.m.r)&&rx&&new RegExp(rx[1].slice(1,-1)).test(u)&&/\?r=' \+ I\.m\.r/.test(rd('demv.js'))&&/searchParams\.get\('r'\)/.test(rd('functions/api/dem/[[p]].js')),'Höchstwert-Kacheln mit Prüfsumme: Browser, Zwischenserver und Rechnung ohne Browser kennen die Adresse')}
  console.log(bad?bad+' von '+n+' fehlgeschlagen':'alle '+n+' Tests «Alpen Start im Osten» bestanden');process.exit(bad?1:0)}
(async()=>{const H=await boot({wait:2500}),{W,A}=H,P=W.SET.A,S=A.A;
  /* ohne die feinen Höchstwert-Kacheln wäre der Start im engen Tal nicht beurteilbar – darum schnelles Steigen erlauben */
  W.SET.th=Object.assign({},W.SET.th,{mRateNo:12});Object.assign(P,{when:'days',days:2,step:120,maxH:5,ceil:6500,clr:300,wk:15,north:true,geb:'alpen',sites:process.argv[3].split(',')});S.busy=false;await A.run();
  console.log('JSON'+JSON.stringify({err:S.err,k:S.gk,box:S.plain&&S.plain.box,res:(S.res||[]).map(r=>({ok:!!r.ok,why:r.why,lat1:+r.path[r.path.length-1].lat.toFixed(2),lon1:+r.path[r.path.length-1].lon.toFixed(2),lonM:+Math.max(...r.path.map(p=>p.lon)).toFixed(2)}))}));process.exit(0)})().catch(e=>{console.log('ERR',e&&e.stack||e);process.exit(1)});
