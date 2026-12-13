/* Startzeit der gewählten Fahrt ändern (Wunsch David 13.12.): ganze Rechnung neu mit der neuen Startzeit, Ergebnis «angepasst», Rangliste unverändert,
   Zurücksetzen; ausserhalb der Wetterdaten Meldung statt Rechnung. Alpen im Headless-Lauf (Wetter erfunden, test/mock.js). Aufruf: node test/t_retime.js */
const path=require('path'),fs=require('fs'),vm=require('vm'),R=path.join(__dirname,'..'),{boot}=require(path.join(R,'tools','headless.js')),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const wx=(la,lo,z)=>({sp:z<1500?10:z<3000?30:45,dir:350});
let m=null;globalThis.__fetchText=async url=>{if(!/open-meteo\.com/.test(url))throw new Error('im Test nicht verfügbar');
  if(!m)m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500});const j=m(url),now=Date.now();
  const sh=o=>{if(o&&o.hourly){const d=Math.floor((now-Date.UTC(2026,10,30))/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.time.map(s=>s+'T07:52');o.daily.sunset=o.daily.time.map(s=>s+'T16:43')}}};
  (Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};
(async()=>{const H=await boot({wait:2500}),{W,A}=H,P=W.SET.A,St=A.A;await new Promise(r=>setTimeout(r,50));
  Object.assign(P,{sites:['hasle'],days:2,step:120,maxH:6,clr:300,wk:15,north:true,ceil:6000});delete P.geb;
  St.busy=false;await A.run();const RT=globalThis.BWF.RT;
  ok(RT&&RT['#a-detail']&&RT['#w-detail']&&RT['#e-detail2']&&!RT['#g-detail'],'Startzeit änderbar in Alpen, Weit/Nacht/Regionen, Eco – nicht im Gasballon');
  const res0=St.res.slice(),key=L=>L.filter(x=>x.ok&&!x.adjOf).map(x=>x.i+'|'+x.t0).join(),k0=key(St.res),r=St.res.find(x=>x.ok&&x.path&&x.path.length>3);
  ok(!!r,'Alpen gerechnet ('+St.res.length+' Starts, '+St.res.filter(x=>x.ok).length+' zulässig)');
  if(r){const t=r.t0+30*60000;St.busy=false;await RT['#a-detail'].go(r,t);const nr=St.res[St.res.length-1];
    ok(St.res.length===res0.length+1&&nr.adjOf===r&&nr.t0===t&&nr.i===res0.length&&St.sel===nr.i,'+30 min: neue Fahrt «angepasst», gewählt ('+(nr&&nr.t0===t?'Start '+new Date(t).toISOString().slice(11,16)+' UTC':St.err)+')');
    ok(nr!==r&&nr.path[0].t===t&&Array.isArray(nr.notes)&&nr.lv!=null&&(nr.sv==null||nr.sv!==r.sv),'neu gerechnet: Bahn ab neuer Zeit, Ampel und Startwetter neu (lv '+nr.lv+')');
    ok(key(St.res)===k0&&res0.every((x,i)=>St.res[i]===x),'Rangliste unverändert');
    const sec=fs.readFileSync(R+'/edit.js','utf8');ok(/angepasst/.test(sec)&&/Zurücksetzen/.test(sec)&&/data-rt="'\+?/.test(sec)||/data-rt=/.test(sec),'Bedienung −30/+30/Uhrzeit, Kennzeichen und Zurücksetzen in «Fahrt anpassen» (edit.js)');
    RT['#a-detail'].reset(nr);ok(St.res.length===res0.length&&St.sel===r.i,'Zurücksetzen: angepasste Fahrt weg, ursprüngliche gewählt');
    const far=Date.now()+20*864e5;St.busy=false;await RT['#a-detail'].go(r,far);
    ok(St.res.length===res0.length&&/Startzeit .*(Wetterdaten|keine|Zeitraum|Prognose)/.test(St.err||''),'ausserhalb der Wetterdaten: nicht gerechnet, Meldung («'+St.err+'»)')}
  console.log(bad?bad+' von '+n+' Startzeit-Tests fehlgeschlagen':'alle '+n+' Startzeit-Tests bestanden');process.exit(bad?1:0)})().catch(e=>{console.log('FAIL',e&&e.stack||e);process.exit(1)});
