/* Gasballon: Sandbedarf einer langen Fahrt (Meldung David 17.12.2026 «Die Sandberechnung passt nicht», Augsburg 72:30 h, 3 Nächte).
   ATTRAPPEN-WETTER (Winter, kein echtes Wetter): Boden um 0 °C, −6,5 K/km, Absinkinversion 1200–1500 m (+4 K), nachts Bodeninversion bis 350 m über Grund;
   Wind unten SW 12 km/h, ab 1200 m W 15 km/h. Start kurz nach Sonnenuntergang (Augsburg 15:30 UTC), 700 kg Sand, 1000 m³. Aufruf: node test/t_gassand.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..'),mock=require('./mock.js');globalThis.window=globalThis;
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});
const B=globalThis.B,FAR=globalThis.FAR;B.DEM.grids=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const T0=Date.UTC(2026,10,30,0),PL=[1000,975,950,925,900,850,800,700,600,500],k0=v=>Math.round(v);
const ground=(la,lo)=>{const e=B.elev(la,lo,false);return e==null||e<0?0:e};
function nightF(la,lo,k){const t=T0+k*36e5;if(FAR.sunElev(la,lo,t)>0){let h=0;while(h<4&&FAR.sunElev(la,lo,t-h*36e5)>0)h++;return h>=2?0:1-h/2}
  let h=0;while(h<8&&FAR.sunElev(la,lo,t-h*36e5)<=0)h++;return Math.min(1,h/5)}
const Tw=(la,lo,z,k)=>{const a=z-ground(la,lo),nf=nightF(la,lo,k);let T=6-6.5*z/1000;if(z>1200)T+=4*Math.min(1,(z-1200)/300);if(a<350)T-=6*nf*(1-a/350);return T};
const LATS=[],LONS=[];for(let a=44;a<=56.01;a+=1.5)LATS.push(+a.toFixed(2));for(let b=4;b<=30.01;b+=2)LONS.push(b);
function field(wind){const om=mock.make(wind,{elev:(a,b)=>ground(a,b)});
  const vars=PL.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa','temperature_'+p+'hPa']).flat().concat(['temperature_2m','temperature_80m','temperature_120m','temperature_180m']);
  const rows=LATS.map(la=>{const S=B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:LONS.map(()=>la).join(','),longitude:LONS.join(','),hourly:vars.join(','),forecast_days:4,timezone:'GMT'})));
    S.forEach((s,i)=>{const lo=LONS[i],e=s.elev||0;for(let k=0;k<s.t.length;k++){for(const p of PL)s.h['temperature_'+p+'hPa'][k]=Tw(la,lo,s.h['geopotential_height_'+p+'hPa'][k],k);
      for(const a of[2,80,120,180])s.h['temperature_'+a+'m'][k]=Tw(la,lo,e+a,k)}});return S});
  return B.buildField(rows,LATS,LONS,PL)}
const AU=[48.385,10.86],t0=T0+15.5*36e5,G={forbid:[],maxH:72.5,ballastKg:700};
const F=field((la,lo,z)=>z<1200?{sp:12,dir:235}:{sp:15,dir:275}),r=FAR.gasSim(F,AU[0],AU[1],t0,G,{K:40,goal:'dist'});
const P=r.ok&&r.phase,D=P&&P.det;
if(r.ok)console.log('     Augsburg: '+k0(r.dist)+' km, '+(r.dur/36e5).toFixed(1)+' h, Sand '+k0(r.ballastUsed)+' kg = Tag '+k0(P.tag)+' · Abende '+k0(P.ss)+' ('+P.eves.map(e=>k0(e.kg)).join(' · ')+') · Nacht '+k0(P.nacht)+
  ' (Gasverlust '+k0(D.kd)+', Halten '+k0(D.hn)+', Abkühlung '+k0(D.sk)+') · Höhenwechsel '+k0(P.wech)+' (thermisch '+k0(D.lg)+', Anfahren/Abfangen '+k0(D.br)+', Inversion '+k0(D.iv)+', Prall '+k0(D.pr)+')');
const nights=r.ok?(()=>{let c=0,prev=false;for(const p of r.path){const d=FAR.sunElev(p.lat,p.lon,p.t)<=-6;if(d&&!prev)c++;prev=d}return c})():0;
ok(r.ok&&r.thermo&&r.dur>=70*36e5&&nights===3,'Fahrt mit 3 Nächten: '+(r.ok?(r.dur/36e5).toFixed(1)+' h, '+nights+' Nächte':r.why));
ok(r.ok&&Math.abs(P.tag+P.ss+D.kd+D.sk+D.hn+D.lg+D.br+D.iv+D.pr-r.ballastUsed)<0.01&&Math.abs(P.nacht-(D.kd+D.sk+D.hn))<0.01&&Math.abs(P.wech-(D.lg+D.br+D.iv+D.pr))<0.01,'Aufschlüsselung ergibt den Gesamtverbrauch');
/* Abende: die ganzen Abende (2. und 3.) 25–50 kg (Praxis David «abends 25–50 kg»; Physik 1,075·M·Δs/T mit Δs = sTag − sNacht = 9,5 K ≈ 35–40 kg).
   Der Start-Abend ist kleiner: gestartet wird nach Sonnenuntergang, ausgetrimmt mit dem schon abkühlenden Gas; es zählt nur die Abkühlung nach dem Abheben. */
const full=r.ok?P.eves.filter(e=>e.t>t0+12*36e5&&e.t<r.land.t-6*36e5):[];
ok(full.length===2&&full.every(e=>e.kg>=25&&e.kg<=50),'ganze Abende je 25–50 kg: '+full.map(e=>k0(e.kg)+' kg').join(', '));
ok(r.ok&&P.eves[0].t<t0+6*36e5&&P.eves[0].kg>3,'Start bei Sonnenuntergang zählt als 1. Abend (Gas vom Füllen am Nachmittag noch warm): '+(r.ok?k0(P.eves[0].kg):'–')+' kg');
/* Höhenwechsel: Steigen ohne Sonne kostet thermisch (Gas kühlt trockenadiabatisch, 9,76 K/km) und Anfahren 1 m/s; Steigen am Tag auf Prallhöhe kostet nichts */
const T=FAR.GAS_T,wz=FAR.wzahl(1000),c1=r.ok&&r.phase.chg[0];
ok(c1&&c1.to>c1.from+500&&c1.kg>=T.wUp*T.wUp*wz+10,'Aufstieg nach dem Start (ohne Sonne) '+(c1?k0(c1.from)+'→'+k0(c1.to)+' m: '+c1.kg.toFixed(1)+' kg':'–')+' (vorher nur Inversion: rund 0–4 kg)');
{const up=r.ok?r.path.filter((p,i)=>i&&p.tag==='Prall'&&p.alt>r.path[i-1].alt+40&&FAR.sunElev(p.lat,p.lon,p.t)>FAR.sunElev(p.lat,p.lon,r.path[i-1].t)):[];
 const kdS=p=>T.kd*0.5*p.M*1.05+0.01;/* höchstens der Gasverlust (kd) des Schritts, kein Steig-Posten */
 ok(up.length>=2&&up.every(p=>p.sand<=kdS(p)),'Steigen auf Prallhöhe bei steigender Sonne ohne Steig-Sand, nur Gasverlust kd ('+up.length+' Schritte'+up.filter(p=>p.sand>kdS(p)).map(p=>' '+new Date(p.t).toISOString().slice(8,16)+' '+Math.round(p.alt)+' m '+p.sand.toFixed(2)+' kg').join('')+')')}
/* gewollter Wechsel 3000 ↔ 10 000 ft in der Nacht: Rechnung von Hand mit tau 45 min, Γ 6,5 K/km, M 900 kg, T 265 K → Steigen ≈ 18 + 4 kg, Sinken ≈ 20 + 9 kg */
{const M=900,Tk=265,dz=(10000-3000)*0.3048,g=(T.gamD-6.5)/1000,up=1.075*M*g*T.wUp*T.tau*60*(1-Math.exp(-dz/(T.wUp*T.tau*60)))/Tk+T.wUp**2*wz,dn=1.075*M*g*T.vSink*T.tau*60*(1-Math.exp(-dz/(T.vSink*T.tau*60)))/Tk+T.vSink**2*wz;
 console.log('     Hand-Rechnung Wechsel 3000↔10000 ft nachts: Steigen '+up.toFixed(1)+' kg, Sinken '+dn.toFixed(1)+' kg, hin und zurück '+(up+dn).toFixed(0)+' kg');
 ok(up>15&&up<30&&dn>20&&dn<40,'ein Hin-und-zurück 3000↔10000 ft kostet rund 50 kg (vorher 9 kg nur fürs Abfangen)')}
/* Grössenordnung: Physik mit den vorläufigen Annahmen. David erwartet «alles bis auf die Reserve» (≈ 650 kg); die Lücke ist offen (Bericht E-gas-sand.md) */
ok(r.ok&&r.ballastUsed>=200&&r.ballastUsed<=650,'Gesamtsand im Bereich der Physik (200–650 kg): '+(r.ok?k0(r.ballastUsed):'–')+' kg; Rest zu ≈ 650 kg ist Entscheid David');
/* Kurzbericht im Gas-Detail */
{const h=FAR.gasNote(r,t=>new Date(t).toISOString().slice(5,16));ok(/Sand je Phase: Tag \d+ kg · Sonnenuntergang \d+ kg · Nacht \d+ kg · Höhenwechsel \d+ kg/.test(h)&&/Abende einzeln: /.test(h)&&/\d+ Höhenwechsel/.test(h),'Gas-Detail: Abende einzeln und Höhenwechsel mit Anzahl')}
/* Entscheid David 17.12.2026: Reserve 50 kg Standard (Einstellungen; GAS0 bleibt 25 kg für die bitgleiche Vergleichsrechnung), in den letzten 12 h zählt
   aufgesparter Sand nicht mehr (die Planung darf ihn bis auf die Reserve einsetzen), Tau/Reif 0, übrige Annahmen markiert, ehrlicher Hinweis in der Anzeige */
{ok(T.endH===12&&T.dew===0&&FAR.GAS0.reserveKg===25,'GAS_T: endH 12 h, Tau/Reif 0; GAS0.reserveKg bleibt 25 (bitgleich)');
 const far=fs.readFileSync(R+'/far.js','utf8'),fc=fs.readFileSync(R+'/farcore.js','utf8');
 ok(/if\(!\(SET\.gas\.resV>=2\)\)\{if\(SET\.gas\.reserveKg==null\|\|\+SET\.gas\.reserveKg===25\)SET\.gas\.reserveKg=50;SET\.gas\.resV=2\}/.test(far),'Einstellungen: Landereserve Standard 50 kg (gespeicherte 25 kg einmalig auf 50)');
 ok((fc.match(/ANNAHME VORLÄUFIG/g)||[]).length>=4&&/preH:3,[^\n]*3 h Sonne vor dem Abendstart/.test(fc),'übrige Annahmen in GAS_T markiert (Nachthalten, Diffusion, Höhenwechsel, 3 h Sonne)');
 /* Attrappe mit schnellerem Wind oben (ab 2400 m W 22 km/h): Ziel Strecke setzt in den letzten 12 h Sand ein, Reserve 50 kg bleibt */
 const F2=field((la,lo,z)=>z<1200?{sp:12,dir:235}:z<2400?{sp:15,dir:275}:{sp:22,dir:275}),G5=Object.assign({},G,{reserveKg:50}),a=FAR.gasSim(F2,AU[0],AU[1],t0,G5,{K:40,goal:'dist'}),b=FAR.gasSim(F2,AU[0],AU[1],t0,G5,{K:40,goal:'dist',gasT:{endH:0}});
 ok(a.ok&&b.ok&&a.ballastUsed>b.ballastUsed+5&&a.dist>=b.dist-1&&a.ballastLeft>=50-0.01,'Ziel Strecke: in den letzten 12 h wird Sand eingesetzt ('+(a.ok?k0(a.ballastUsed):'–')+' kg statt '+(b.ok?k0(b.ballastUsed):'–')+' kg, '+(a.ok?k0(a.dist):'–')+' km), Reserve 50 kg bleibt ('+(a.ok?k0(a.ballastLeft):'–')+' kg übrig)');
 const d=FAR.gasSim(F,AU[0],AU[1],t0,G5,{K:40,goal:'dur'}),d0=FAR.gasSim(F,AU[0],AU[1],t0,G5,{K:40,goal:'dur',gasT:{endH:0}});
 ok(d.ok&&d0.ok&&d.ballastUsed===d0.ballastUsed,'Ziel Dauer: Regel gilt nicht (Tempo bringt nichts, Sand bleibt Reserve für die Dauer)');
 const h=FAR.gasNote(r,t=>'');ok(/Annahmen vorläufig; Praxiswerte von GB-Teams liegen eher bei 600–700 kg für 3 Nächte/.test(h)&&/Ziel Strecke: in den letzten 12 h zählt aufgesparter Sand nicht mehr/.test(h),'Ballast-Anzeige: ehrlicher Hinweis auf Praxiswerte 600–700 kg')}
/* thermo:false (interne Vergleichsrechnung) hat keine Phasen und ist unverändert (bitgleich: t_gasgleich.js) */
{const o=FAR.gasSim(F,AU[0],AU[1],t0,G,{K:40,thermo:false});ok(!o.thermo&&!o.phase,'interne Vergleichsrechnung ohne Phasen')}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests bestanden');process.exit(bad?1:0);
