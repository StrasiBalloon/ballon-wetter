/* R-03: Fehlende Eingangsdaten (Bodenwind, Böen, Niederschlag, Sicht, CAPE, Taupunktabstand) gelten nie als 0 und ergeben nie Grün.
   Eigener Zustand «Daten fehlen» (e.nd = Liste, Stufe mindestens 1), Anzeige «–» statt «0 km/h». Grenzwerte unverändert.
   Gasballon (judgeGas, th.nd===false) bleibt wie auf main. Aufruf: node test/t_nodata.js */
const path=require('path'),fs=require('fs'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
require(R+'/core.js');const B=globalThis.B,mock=require('./mock.js');
const TH0=JSON.stringify(B.TH0);
const N=48,time=[],mk=v=>Array(N).fill(v);for(let i=0;i<N;i++)time.push(new Date(Date.UTC(2026,11,13,0)+i*36e5).toISOString().slice(0,13)+':00');
const J=o=>({latitude:47,longitude:7.6,elevation:580,utc_offset_seconds:3600,hourly:Object.assign({time,wind_speed_10m:mk(5),wind_gusts_10m:mk(8),precipitation:mk(0),visibility:mk(20000),cape:mk(0),cloud_cover_low:mk(0),cloud_cover:mk(0),temperature_2m:mk(5),dew_point_2m:mk(0),wind_direction_10m:mk(240)},o),daily:{time:['2026-12-13','2026-12-14'],sunrise:['2026-12-13T08:10','2026-12-14T08:11'],sunset:['2026-12-13T16:40','2026-12-14T16:40']}});
const ev=o=>B.evalWin(B.parseOM(J(o))[0],0,'am',B.TH0,0);
let e=ev({});ok(e.lv===0&&!(e.nd&&e.nd.length),'vollständige Daten, ruhig → Go wie bisher (lv '+e.lv+')');
e=ev({wind_speed_10m:mk(null),wind_gusts_10m:mk(null),precipitation:mk(null),visibility:mk(null),cape:mk(null)});
ok(e.lv>=1,'Wind, Böen, Niederschlag, Sicht, CAPE fehlen → nicht Grün (lv '+e.lv+')');
ok(Array.isArray(e.nd)&&['Bodenwind','Böen','Niederschlag','Sicht','CAPE'].every(k=>e.nd.includes(k)),'Zustand «Daten fehlen» nennt alle fehlenden Werte: '+(e.nd||[]).join(', '));
ok(e.why.some(w=>/^Daten fehlen: /.test(w)),'Begründung «Daten fehlen: …» steht in der Ampel');
ok(e.wind===null&&e.gust===null&&e.precip===null,'fehlender Wind/Niederschlag bleibt null, nicht 0 (wind '+e.wind+', precip '+e.precip+')');
e=ev({wind_speed_10m:mk(20),wind_gusts_10m:mk(null)});ok(e.lv>=1&&e.nd&&e.nd.includes('Böen'),'Wind 20 km/h, Böen fehlen → Böen als fehlend gemeldet');
{const w=mk(5);w[9]=null;e=ev({wind_speed_10m:w});ok(e.lv>=1&&e.nd&&e.nd.includes('Bodenwind'),'eine Stunde im Fenster ohne Bodenwind → «Daten fehlen» (nicht still das Maximum der übrigen)')}
e=ev({temperature_2m:mk(null)});ok(e.lv>=1&&e.nd&&e.nd.includes('Taupunktabstand'),'Temperatur/Taupunkt fehlen → Nebelprüfung nicht möglich, «Daten fehlen»');
{const S=B.parseOM(J({wind_speed_10m:mk(null),cape:undefined}))[0];delete S.h.cape;const h=B.evalHour(S,S.t[9],B.TH0);ok(h.lv>=1&&h.nd&&h.nd.includes('Bodenwind')&&h.nd.includes('CAPE'),'evalHour: fehlender Wind und fehlendes CAPE → nicht Grün')}
{const S=B.parseOM(J({wind_speed_10m:mk(null),wind_gusts_10m:mk(null),precipitation:mk(null),visibility:mk(null),cape:mk(null)}))[0];
 const g=B.evalHour(S,S.t[9],{wGo:20,wNo:26,gGo:30,gNo:39,pGo:0.2,pNo:1,visGo:5,visNo:2,capeGo:500,capeNo:800,spread:-99,nd:false});ok(g.lv===0&&!(g.nd&&g.nd.length),'Gasballon (th.nd=false): Verhalten unverändert wie auf main')}
ok(B.judge({wind:30,gust:null,precip:0,vis:20000,cape:0,spread:5},B.TH0).lv===2,'fehlende Böen senken eine rote Ampel nicht');
ok(JSON.stringify(B.TH0)===TH0&&TH0==='{"wGo":14,"wNo":22,"gGo":22,"gNo":32,"pGo":0.05,"pNo":0.3,"visGo":5,"visNo":1.5,"capeGo":300,"capeNo":800,"spread":1,"fv":4,"mClr":300,"mRateGo":1.5,"mRateNo":5,"mHiGo":30,"mHiNo":45,"mOut":25}','Grenzwerte unverändert (ausser Nebel: Taupunktabstand 1,0 statt 1,5 °C, 29.12.2026)');
/* Nebel am Landeort */
{const L=B.parseOM(mock.make(()=>({sp:5,dir:0}))(B.urlLanding([[45.3,8.4]])))[0];ok(B.fogAt(L,10,200).lv===0,'Nebel: Daten vollständig, trocken → frei');
 L.h.relative_humidity_2m=L.h.relative_humidity_2m.map(()=>null);L.h.dew_point_2m=L.h.dew_point_2m.map(()=>null);const f=B.fogAt(L,10,200);ok(f.lv>=1&&/fehlen/.test(f.txt),'Nebel: Feuchte/Taupunkt fehlen → nicht «nebelfrei» ('+f.txt+')')}
/* Anzeige */
const app=fs.readFileSync(R+'/app.js','utf8'),idx=fs.readFileSync(R+'/index.html','utf8'),far=fs.readFileSync(R+'/far.js','utf8');
/* Seit 0f1d843 zeigt der Fensterknopf nur Ampel und Grund (keine Windzahlen mehr); Wind/Böen je Startplatz stehen in der Nebel-Nachbarliste (fog.js) */
{const fog=fs.readFileSync(R+'/fog.js','utf8'),btn=(app.match(/h\+='<button class="win'[^\n]*/)||[''])[0];
 ok(/const rN=\(v,d\)=>v==null\|\|!isFinite\(v\)\?'–'/.test(app)&&/W\.rN\(x\.e\.wind\)\+'\/'\+W\.rN\(x\.e\.gust\)/.test(fog)&&btn&&!/e\.(wind|gust)\b/.test(btn),'Fensterknopf ohne Windzahlen; Wind/Böen je Startplatz über rN («–» bei fehlendem Wert, nicht 0)')}
ok(/const lamp=\(lv,past,nd\)/.test(app)&&/lamp\(e\.lv,e\.past,e\.nd\)/.test(app)&&/\.lamp\.lnd\{/.test(idx),'Ampel zeigt eigenen Zustand «Daten fehlen» (Klasse lnd)');
ok(/spread:-99,nd:false\}/.test(far),'judgeGas übergibt nd:false (Gas unverändert)');
console.log(bad?bad+' von '+n+' Datenlücken-Tests fehlgeschlagen':'alle '+n+' Datenlücken-Tests bestanden');process.exit(bad?1:0);
