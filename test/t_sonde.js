require('../sonde.js');const S=globalThis.Sonde;let fails=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++};
const R=Math.PI/180,ELEV=560,T0=Date.UTC(2026,11,12,9,0,0)/1000;
/* Modell: Nebelschicht unter 1400 m (RH 95 %), Inversion 1400–1600 m (+4 K), darüber trocken; Wind dreht an der Inversion */
const isa=z=>1013.25*Math.pow(1-2.25577e-5*z,5.25588);
const baseT=z=>5-0.0065*(z-ELEV)+(z>1400?Math.min(4,(z-1400)/50):0);
const baseRH=z=>z<1400?95:z<1600?95-(z-1400)*0.275:40;
const baseW=z=>z<1500?[1.5,2.0]:[6.0,0.5];
const model={prof:[],wind:[],miss:[]};
for(let z=ELEV;z<=4000;z+=100){model.prof.push({z,T:baseT(z),RH:baseRH(z),p:isa(z)});const w=baseW(z);model.wind.push([z,w[0],w[1]])}
/* "Wahrheit": Schichten liegen dz höher; Temperaturversatz dT; Wind folgt den Schichten */
function flight(dz,dT,dP){let lat=46.95,lon=7.62;const rows=['ts,lat,lon,alt,sat,p,t,rh'];let z=600,seed=3;const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647-0.5);
  for(let s=0;s<3600;s++){const vz=s<700?3:s<1100?0:-3;z=Math.max(560,z+vz*(s<1100&&s>=700?0:1)*1);
    const zt=Math.min(3900,Math.max(ELEV+1,z)),w=baseW(zt-dz),n=S.advance(lat,lon,w[0],w[1],1);lat=n[0];lon=n[1];
    const T=baseT(zt-dz)+dT+0.1*rnd(),RH=Math.min(100,Math.max(0,baseRH(zt-dz)+1*rnd())),p=isa(zt-dz)+dP+0.05*rnd();
    rows.push([T0+s,lat.toFixed(6),lon.toFixed(6),zt.toFixed(1),9,p.toFixed(2),T.toFixed(2),RH.toFixed(1)].join(','))}
  return rows.join('\n')}
const O={tauT:0,tauH:0};
{const csv=flight(250,1.0,-1.5),raw=S.parseCsv(csv);ok(raw.length===3600,'CSV eingelesen ('+raw.length+' Zeilen)');
  const r=S.analyze(csv,model,O);ok(!r.err,'Auswertung läuft'+(r.err?': '+r.err:''));
  ok(r.prof.length>=30,'Messprofil mit '+r.prof.length+' Höhenstufen');
  ok(Math.abs(r.cmp.biasT-1.0)<1.2,'Temperaturabweichung erkannt: '+r.cmp.biasT.toFixed(2)+' K (Struktur verschoben, Versatz 1,0 K)');
  ok(r.shift.ok&&Math.abs(r.dz-250)<=50,'Schichtverschiebung '+r.dz+' m gefunden (wahr 250 m), Gewinn '+(r.shift.gain*100).toFixed(0)+' %');
  ok(r.level>=1,'Modell wird als abweichend gemeldet (Stufe '+r.level+', Mass '+r.score.toFixed(1)+')');
  ok(r.wind.meas.length>20&&r.wind.dS.mean<r.wind.d0.mean,'Wind: Abweichung zum Modell '+r.wind.d0.mean.toFixed(1)+' → '+r.wind.dS.mean.toFixed(1)+' km/h nach Verschiebung');
  ok(r.errKm.avgCorr<r.errKm.avgModel*0.5,'Nachrechnung: mittlerer Fehler Modell '+r.errKm.avgModel.toFixed(2)+' km → korrigiert '+r.errKm.avgCorr.toFixed(2)+' km');
  ok(r.errKm.endCorr<r.errKm.endModel,'Endpunkt: Modell '+r.errKm.endModel.toFixed(2)+' km, korrigiert '+r.errKm.endCorr.toFixed(2)+' km daneben');
  const hi=r.corr(3500),mo=S.profAt(model.wind,3500);ok(Math.hypot(hi[0]-mo[0],hi[1]-mo[1])<2.5,'über der Messstrecke klingt der Versatz ab (Wind in 3500 m bleibt nahe am Modell)');
}
{const csv=flight(0,0,0),r=S.analyze(csv,model,O);
  ok(!r.err&&r.dz===0&&r.level===0,'Modell stimmt: keine Verschiebung, Ampel grün (dz '+r.dz+', Mass '+r.score.toFixed(2)+')');
  ok(r.errKm.avgModel<0.3,'Nachrechnung mit Modell trifft den Track (Fehler '+r.errKm.avgModel.toFixed(2)+' km)')}
{const r=S.analyze('ts,lat,lon,alt,sat,p,t,rh\n1,2,3,4,5,6,7,8',model,O);ok(!!r.err,'zu kurze Datei wird abgewiesen');
 ok(S.parseCsv('x,y\n1,2').length===0,'unbekanntes Format wird abgewiesen')}
{/* Trägheitsausgleich: Fühler mit Verzögerung 10 s, Sprung wird durch Ausgleich schneller erkannt */
  const t=[...Array(120).keys()].map(i=>i*1000),tru=t.map((x,i)=>i<60?10:6),meas=[];let m=10;for(const v of tru){m+=(v-m)/10;meas.push(m)}
  const c=S.lagCorrect(meas,t,10);const e0=Math.abs(meas[70]-6),e1=Math.abs(c[70]-6);ok(e1<e0,'Trägheitsausgleich: Fehler 10 s nach Sprung '+e0.toFixed(2)+' → '+e1.toFixed(2)+' K')}
{const h={temperature_2m:[5],relative_humidity_2m:[90],surface_pressure:[950],geopotential_height_850hPa:[1500],temperature_850hPa:[2],relative_humidity_850hPa:[60],wind_speed_850hPa:[36],wind_direction_850hPa:[270],wind_speed_10m:[10],wind_direction_10m:[180]};
  const mp=S.modelProfile(h,0,560,[850,700]),mw=S.modelWind(h,0,560,[850,700]);
  ok(mp.pts.length===2&&mp.miss.join()==='700hPa','Modellprofil aus Open-Meteo: Boden + 850 hPa, 700 hPa als fehlend gemeldet');
  ok(Math.abs(mw[mw.length-1][1]-10)<0.01&&mw[0][2]>2.7,'Modellwind: 36 km/h aus 270° = u +10 m/s; 10 km/h aus 180° nach Norden')}
{/* Oberfläche: zeichnet Ergebnis ohne Fehler (DOM-Attrappe) */
  const el={innerHTML:''},d={querySelector:q=>q==='#sonde-main'?el:null,readyState:'complete',addEventListener(){}};
  globalThis.window=globalThis;globalThis.document=d;globalThis.BW={esc:x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;'),lamp:l=>'<i class="lamp l'+l+'"></i>',om:async()=>({}),proxyOK:async()=>null};globalThis.B={parseOM:x=>x};
  require('../sondeui.js');const r=S.analyze(flight(250,1.0,-1.5),model,O);r.mp=model.prof;r.mw=model.wind;
  window.BWSONDE.X.res=r;window.BWSONDE.render();const h=el.innerHTML;
  ok(/Modell weicht stark ab/.test(h)&&(h.match(/<svg/g)||[]).length===4,'Oberfläche: Ampel und 4 Zeichnungen (T, Feuchte, Wind, Trajektorie)');
  ok(!/NaN|undefined/.test(h),'Oberfläche: keine NaN/undefined in der Ausgabe');
  window.BWSONDE.X.res=null;window.BWSONDE.X.err='Test';window.BWSONDE.render();ok(/Test/.test(el.innerHTML),'Oberfläche: Fehlertext wird angezeigt')}
console.log(fails?fails+' FEHLER':'alle Seilsonden-Tests bestanden');process.exit(fails?1:0);
