/* Prüfung Rechenkern (Audit Teil C, 17.12.2026): Zeit um Mitternacht, Polartag, Zone der Überwachung, Einheiten (ft-Doppelungen),
   fehlende Modellfelder ohne Absturz und ohne «nebelfrei». Aufruf: node test/t_rechenkern.js */
const path=require('path'),fs=require('fs'),vm=require('vm'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
globalThis.window=globalThis;require(R+'/core.js');const B=globalThis.B;const U=require(R+'/units.js');
const day=t=>new Date(t).toLocaleDateString('sv',{timeZone:'Europe/Zurich'});
/* 1 Sonnenzeiten «Tag d» ab jetzt: um 00:30 Ortszeit gilt der neue Tag (vorher lieferte sunTimes(now) den Vortag) */
{const now=Date.UTC(2026,11,16,23,30);/* 00:30 MEZ am 17.12. */
 ok(typeof B.sunDay==='function','B.sunDay vorhanden');
 if(B.sunDay){const s0=B.sunDay(now,0,46.95,7.6),s1=B.sunDay(now,1,46.95,7.6);
  ok(day(s0.rise)==='2026-12-17'&&day(s1.set)==='2026-12-18','00:30 MEZ: Tag 0 = 17.12., Tag 1 = 18.12. ('+day(s0.rise)+', '+day(s1.set)+')');
  const nowS=Date.UTC(2026,5,16,22,30);/* 00:30 MESZ am 17.6. */
  ok(day(B.sunDay(nowS,0,46.95,7.6).rise)==='2026-06-17','00:30 MESZ: Tag 0 = 17.6.');
  const den=B.sunDay(Date.UTC(2026,11,17,5,0),0,39.7,-105,'America/Denver');/* 22:00 in Denver am 16.12. */
  ok(new Date(den.rise).toLocaleDateString('sv',{timeZone:'America/Denver'})==='2026-12-16','Denver 22:00: Tag 0 ist der Ortstag 16.12.')}
 const p=B.sunTimes(Date.UTC(2026,5,21,10),70,20),q=B.sunTimes(Date.UTC(2026,11,21,10),70,20),m=B.sunTimes(Date.UTC(2026,5,21,10),47,7.6);
 ok(p.polar==='day'&&q.polar==='night'&&!m.polar,'Polartag/Polarnacht gekennzeichnet (70° N), Mittelland nicht')}
/* 2 Überwachung: Tag der Fahrt in der Zone des Startplatzes (vorher immer Zürich) */
{const W=require(R+'/tools/watchsum.js');ok(typeof W.dayOff==='function','watchsum.dayOff vorhanden');
 if(W.dayOff){const now=Date.UTC(2026,11,17,5,23),t0=Date.UTC(2026,11,17,14,0);/* Lauf 05:23 UTC = Denver 22:23 am 16.12.; Start Denver 07:00 am 17.12. */
  ok(W.dayOff(t0,now,'America/Denver')===1,'Denver: Fahrt ist «morgen» (dayOff 1, Zürich hätte 0)');
  ok(W.dayOff(t0,now,null)===0&&W.dayOff(Date.UTC(2026,11,18,7),now,'Europe/Zurich')===1,'ohne Zone wie bisher Zürich')}
 const src=fs.readFileSync(R+'/tools/watch.js','utf8');ok(/dayOff\(t\.t0, now, /.test(src),'tools/watch.js rechnet den Tag mit der Zone der Fahrt')}
/* 3 Widget: «die nächsten N Tage» ohne Zusatztag bei Umstellung auf Sommerzeit */
{const C=require(R+'/tools/widgetcalc.js');ok(typeof C.dayAdd==='function'&&C.dayAdd('2026-03-28',1)==='2026-03-29'&&C.dayAdd('2026-03-28',2)==='2026-03-30','Tage zählen über Datum, nicht über 24-h-Schritte');
 const S={id:'x',n:'X',tz:'Europe/Zurich',daily:{time:['2026-03-28','2026-03-29','2026-03-30']}},seen=[];const Bm={evalWin:(S,d,w)=>{seen.push(S.daily.time[d]);return{lv:0,nd:[],start:Date.parse(S.daily.time[d]+'T07:00:00Z'),past:false,why:[]}}};
 C.regionCells(Bm,[S],{},2,Date.UTC(2026,2,28,22,30));/* 23:30 MEZ am 28.3., Nacht der Umstellung */
 ok(!seen.includes('2026-03-30'),'N = 2 um 23:30 vor der Umstellung: nur 28.3. und 29.3. ('+[...new Set(seen)].join(', ')+')')}
/* 4 fehlende Modellfelder: kein Absturz, nie «nebelfrei» ohne Daten */
{const P={t:[0,36e5],elev:500,h:{temperature_2m:[5,5],dew_point_2m:[4,4],relative_humidity_2m:[95,95]}};let f=null,e=null;
 try{f=B.fogAt(P,0,200)}catch(x){e=x}ok(!e,'fogAt ohne Sicht/Wolken/Druckflächen stürzt nicht ab');
 ok(f&&f.lv>=1,'RH 95 % am Boden, keine Angabe tiefe Wolken: nicht «nebelfrei» (lv '+(f&&f.lv)+', '+(f&&f.txt)+')');
 let g=null;try{g=B.landingWx({t:[0],elev:0,h:{}},0,200)}catch(x){e=x}ok(!e&&g&&g.fog&&g.fog.lv>=1,'landingWx ohne Felder: kein Absturz, Nebel nicht beurteilbar');
 const S={t:[0],h:{wind_speed_10m:[5]},hIdx:{'2026-12-21T08:00':0},daily:{time:['2026-12-21'],sunrise:[null],sunset:[null]}};let w;
 try{w=B.evalWin(S,0,'am',{wNo:20,wGo:12,gNo:25,gGo:18,pNo:1,pGo:0.2,visNo:2,visGo:5,capeNo:800,capeGo:300,spread:2})}catch(x){e=x}ok(!e,'evalWin ohne Sonnenauf-/untergang (Polarnacht) stürzt nicht ab');
 let h;try{h=B.evalHour({t:[0],h:{wind_speed_10m:[5]}},0,{nd:false,wNo:20,wGo:12,gNo:25,gGo:18,pNo:1,pGo:0.2,visNo:2,visGo:5,capeNo:800,capeGo:300,spread:2})}catch(x){e=x;console.log(x)}ok(!e&&h,'evalHour ohne Windrichtung/Temperatur stürzt nicht ab')}
/* 5 Höhe in ft gewählt: keine aus gerundeten Metern zurückgerechneten ft-Zahlen neben der exakten ft-Angabe */
{const src=fs.readFileSync(R+'/metar.js','utf8');
 ok(/altFt\(\)\?'':' \('\+Math\.round\(c\.base\*0\.3048/.test(src),'METAR: Wolkenbasis «ab 2000 ft» ohne «(610 m)» → «(2\'001 ft)» bei ft');
 const wx=fs.readFileSync(R+'/wxmap.js','utf8');ok(/h\.ft&&!ftU\(\)/.test(wx),'Wetterkarte, Zeitreihe: «3000 ft» ohne «914 m» → «2\'999 ft» bei ft');
 const fa=fs.readFileSync(R+'/far.js','utf8');ok(/hA=\(m,bare,bold\)=>/.test(fa)&&/max\. '\+hA\(zmax\)/.test(fa),'Fahrtbericht: Höhe bei ft direkt aus Metern (1800 ft nicht als «1\'801 ft (1800 ft)»)');
 const L=v=>U.fmt('alt',v).replace(/\s/g,' ');U.set({alt:'ft'});ok(L(1800*0.3048)==="1'800 ft"&&U.text(Math.round(1800*0.3048)+' m')==="1'801 ft",'Ursache belegt: U.fmt aus exakten Metern 1\'800 ft, aus gerundeten 1\'801 ft');U.set({})}
/* 6 Nebelraster (fog.js): fehlen Feuchte am Boden und in der Höhe, gilt der Punkt nicht als frei */
{const src=fs.readFileSync(R+'/fog.js','utf8'),m=/function layer\(P,i,elev\)\{[\s\S]*?\n\}/.exec(src);ok(!!m,'fog.js layer gefunden');
 if(m){const c={W:{SET:{A:{fogBase:200}}},Object,Math};vm.createContext(c);vm.runInContext('const PL=[1000,975,950,925,900,875,850,825,800,750,700],SAT=93,DRY=88;'+m[0]+';this.layer=layer',c);
  const r=c.layer({elev:500,h:{temperature_2m:[3],dew_point_2m:[2]}},0,500);ok(r.lv>=1&&r.nd,'ohne Feuchtewerte: lv '+r.lv+', nd '+r.nd)}}
/* 7 Strasi-Modell: Tageszeit-Klasse über die Zeitumstellung (Versatz je Zeitpunkt, nicht einmal gemerkt) */
{require(R+'/strasi.js');const S=globalThis.Strasi;S.bucket(Date.UTC(2026,2,27,12));/* zuerst Winterzeit */
 ok(S.bucket(Date.UTC(2026,2,30,8,30))===2&&S.bucket(Date.UTC(2026,2,30,3,30))===1,'nach der Umstellung: 10:30 MESZ = Tag, 05:30 MESZ = Morgen')}
console.log(bad?bad+' von '+n+' Rechenkern-Tests fehlgeschlagen':'alle '+n+' Rechenkern-Tests bestanden');process.exit(bad?1:0);
