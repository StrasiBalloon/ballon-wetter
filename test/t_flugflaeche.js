/* C-01 (Entscheid David 17.12.2026): Luftraumgrenzen in Flugflächen über den Modelldruck.
   Eine FL ist eine Druckfläche (1013,25 hPa Standard). Bei tiefem Druck und Kälte liegt sie tiefer als nach Normatmosphäre (FL95 = 2896 m).
   Geprüft: oa.js behält das Kennzeichen FL (Zone.fl), B.zLim rechnet über die Druckflächen des Windfelds (F.gp) mit 100 m Marge,
   ohne Modelldruck Normatmosphäre ±300 m, alte Daten ohne Kennzeichen vorsichtig, Anzeige «FL95 (heute ≈ … m / … ft)», Aufrufer übergeben Feld und Zeit.
   Aufruf: node test/t_flugflaeche.js */
globalThis.window=globalThis;const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');require('../core.js');const B=globalThis.B,OA=require('../oa.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const src=f=>fs.readFileSync(path.join(R,f),'utf8');

/* 1) Datenbau: Kennzeichen FL bleibt erhalten */
const OAIR=['AC C','AY TMA','AN TMA TEST FL','AL FL95','AH FL195','DP 47:00:00 N 007:00:00 E','DP 47:00:00 N 008:00:00 E','DP 48:00:00 N 008:00:00 E','DP 48:00:00 N 007:00:00 E',
  'AC D','AY CTR','AN CTR TEST FT','AL GND','AH 4500ft MSL','DP 47:00:00 N 007:00:00 E','DP 47:00:00 N 008:00:00 E','DP 48:00:00 N 008:00:00 E'].join('\n');
const zs=OA.compact(OA.parse(OAIR).map(z=>Object.assign(z,{cc:'CH'})),[40,50,0,20],7000);
const zF=zs.find(z=>/FL$/.test(z.n)),zT=zs.find(z=>/FT$/.test(z.n));
ok(zF&&zF.fl===3&&zF.f===2896&&zF.c===5944&&zT&&zT.fl===0,'oa.js: FL-Grenzen behalten das Kennzeichen (fl=3, f=2896 m Normatmosphäre), ft-Grenzen fl=0');

/* 2) Synthetisches Windfeld mit Druckflächen: Tief und kalt (700 hPa auf 2850 m statt 3012 m), 2 Stunden, 2×2 Punkte */
const t0=Date.UTC(2026,11,20,0),gpl=[850,700,600,500];
const mkF=(z850,z700,z600,z500)=>{const gb=()=>{const a=new Float32Array(2*gpl.length);for(let i=0;i<2;i++)a.set([z850,z700,z600,z500],i*gpl.length);return a};
  return{lats:[47,48],lons:[7,8],t0,nh:2,gpl,gp:[[gb(),gb()],[gb(),gb()]]}};
const Flo=mkF(1320,2850,4050,5400),Fhi=mkF(1560,3150,4350,5700);
const pFL95=B.flP(95);ok(Math.abs(pFL95-710.4)<0.6,'FL95 = '+pFL95.toFixed(1)+' hPa (Standardatmosphäre)');
const zLo=B.presZ(Flo,47.5,7.5,t0+18e5,pFL95),zHi=B.presZ(Fhi,47.5,7.5,t0+18e5,pFL95);
ok(zLo>2700&&zLo<2800&&zHi>3000&&zHi<3100,'Höhe der Fläche FL95 aus dem Modell: Tief '+Math.round(zLo)+' m, Hoch '+Math.round(zHi)+' m (Normatmosphäre 2896 m)');

/* 3) Untergrenze FL95: Ballon auf 2750 m – nach Normatmosphäre «unterfahren», mit Modelldruck im Luftraum (vor dem Fix rot) */
const cat={TMA:'hard',CTR:'warn'},idx=B.buildIndex(B.prepZones([zF],cat,0,7000));
const h0=B.zoneHit(idx,47.5,7.5,2700,2750,500,0,Flo,t0+18e5);
ok(h0.hard&&h0.hard.n==='TMA TEST FL','Tief: FL95-Untergrenze liegt bei '+Math.round(B.zLim(zF,false,500,Flo,47.5,7.5,t0+18e5))+' m (Modell −100 m) – Ballon auf 2750 m ist IM Luftraum');
const fHi=B.zLim(zF,false,500,Fhi,47.5,7.5,t0+18e5);
ok(Math.abs(fHi-(zHi-100))<1,'Hoch: Untergrenze = Höhe der Druckfläche − 100 m ('+Math.round(fHi)+' m)');
ok(B.zLim(zF,false,500,null,47.5,7.5,t0)===2896-300&&B.zLim(zF,true,500,null,47.5,7.5,t0)===5944+300,'ohne Modelldruck: Normatmosphäre −300 m / +300 m (konservativer Ersatz)');
ok(B.zLim(zF,false,500,Flo,47.5,7.5,t0+30*864e5)===2896-300,'Zeit ausserhalb des Felds: Ersatz −300 m');
/* Obergrenze FL195 im Hoch höher als nach Normatmosphäre: Ballon knapp darüber ist noch drin */
{const zc=Object.assign({},zF,{f:0,fa:1,fl:2,c:3962,_flf:undefined,_flc:undefined}),i2=B.buildIndex(B.prepZones([zc],cat,0,7000)),c=B.zLim(zc,true,0,Fhi,47.5,7.5,t0+18e5);
 ok(B.zoneHit(i2,47.5,7.5,4000,4050,500,0,Fhi,t0+18e5).hard&&c>4050,'Hoch: FL130-Obergrenze bei '+Math.round(c)+' m (Modell +100 m) – Ballon auf 4000–4050 m ist noch IM Luftraum')}

/* 4) Ohne FL nichts verändert */
ok(B.zLim(zT,false,500,Flo,47.5,7.5,t0)===500&&B.zLim(zT,true,500,Flo,47.5,7.5,t0)===zT.c,'ft-Grenzen (MSL, GND) unverändert');

/* 5) Alte Daten ohne Kennzeichen: FL-verdächtige Werte vorsichtig, unter der Übergangshöhe des Landes nicht */
{const old=(f,cc)=>({n:'alt',k:'TMA',f,c:99999,fa:0,ca:0,cc,b:[47,48,7,8],pts:zF.pts});
 const a=old(2896,'CH'),b=old(1372,'CH'),c=old(1981,'DE'),d=old(1981,'CH');
 ok(B.zFl(a,false)===-95&&B.zFl(b,false)===null&&B.zFl(c,false)===-65&&B.zFl(d,false)===null,'alte Daten: 2896 m CH (FL95?) und 1981 m DE (FL65?) verdächtig; 4500/6500 ft CH unter 7000 ft Übergangshöhe nicht');
 ok(B.zLim(a,false,0,Flo,47.5,7.5,t0+18e5)<2800&&B.zLim(a,false,0,Fhi,47.5,7.5,t0+18e5)===2896,'alte Daten: ungünstigere von Meereshöhe und FL-Rechnung (Tief tiefer, Hoch bleibt 2896 m)')}

/* 6) Anzeige */
{const t=B.zLimFl(zF,false,Flo,47.5,7.5,t0+18e5);ok(/^FL95 \(heute ≈ 2'7\d\d m \/ \d'\d\d0 ft\)$/.test(t)&&B.zLimFl(zF,false)==='FL95'&&B.zLimFl(zT,false)===null,'Anzeige: «'+t+'», ohne Modell «FL95», ft-Grenze null')}

/* 7) Druckspalte eines Wetterpunkts (Reiter Region) */
{const S={t:[t0,t0+36e5],h:{}};gpl.forEach((p,j)=>S.h['geopotential_height_'+p+'hPa']=[[1320,2850,4050,5400][j],[1320,2850,4050,5400][j]]);
 const f=B.siteP(S);ok(f&&Math.abs(B.presZ(f,47.5,7.5,t0,pFL95)-zLo)<1,'Druckspalte eines Wetterpunkts (siteP) = Windfeld')}

/* 8) Feld aus buildField hat die Druckflächen */
{const h={};for(const p of[850,700])Object.assign(h,{['wind_speed_'+p+'hPa']:[10,10],['wind_direction_'+p+'hPa']:[270,270],['geopotential_height_'+p+'hPa']:p===850?[1320,1330]:[2850,2860]});
 const S={t:[t0,t0+36e5],elev:400,h},F=B.buildField([[S,S],[S,S]],[47,48],[7,8],[850,700]);
 ok(F.gp&&F.gpl.join()==='850,700'&&B.presZ(F,47.5,7.5,t0,700)===2850,'buildField speichert die Druckflächen (F.gp)')}

/* 9) Aufrufer übergeben Feld und Zeit; Profile und Anzeigen nutzen zLim */
{const c=src('core.js'),fc=src('farcore.js'),e=src('eco.js'),ed=src('edit.js'),fa=src('far.js'),al=src('alps.js'),ap=src('app.js');
 ok(/zoneHit\(o\.idx,q\[0\],q\[1\],na,alt,g,o\.margin,o\.F,/.test(c)&&/zoneHit\(o\.idx,lat,lon,Math\.min\(n\.alt,a\),Math\.max\(n\.alt,a\),g,o\.margin,F,/.test(c),'Alpen: Abstieg und Strahlsuche mit Feld und Zeit');
 ok((fc.match(/B\.zoneHit\([^;]*,F,t\+dt\*1000\)/g)||[]).length===3&&/B\.zoneHit\([^;]*,F,t\+dt\*1000\)/.test(e)&&(ed.match(/B\.zoneHit\([^;]*,(st\.)?F,p\.t\)/g)||[]).length===2,'Weit/Nacht/Gas, Eco, Planung bearbeiten: mit Feld und Zeit');
 ok(/B\.zLim\(a,false,g,PF,p\.lat,p\.lon,p\.t\)/.test(fa)&&/B\.zLim\(z,false,g,F,n\.lat/.test(fa)&&/B\.zLim\(z,false,g,FZ,n\.lat/.test(al)&&/B\.zLim\(a,false,g,PF,q\.lat/.test(ap)&&/regAirWarn\(p,S\.elev,F\)/.test(ap),'Lufträume entlang (Gas, Profile Weit/Alpen, Region) mit zLim');
 ok(!/const lo=a\.fa\?g\+a\.f:a\.f/.test(fa+ap)&&!/const fl=z\.fa\?g\+z\.f:z\.f/.test(fa+al),'keine Grenze mehr direkt aus z.f/z.c (ohne FL-Rechnung)')}

/* 10) Echte Luftraumdaten: neue Daten tragen fl, alte werden erkannt (Hinweis: Daten werden nach der Freigabe neu gebaut) */
{const AIR=JSON.parse(src('airspace.json')).zones,withFl=AIR.filter(z=>z.fl!=null).length,sus=AIR.filter(z=>B.zFl(z,false)!=null||B.zFl(z,true)!=null).length;
 ok(sus>0,'airspace.json: '+(withFl?withFl+' Zonen mit Kennzeichen fl, ':'alte Daten ohne Kennzeichen, ')+sus+' Zonen mit FL-Grenze (sicher oder vielleicht)')}

console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' FL-Tests bestanden');process.exit(bad?1:0);
