/* Seilsonde – Oberfläche. Nur für den Admin sichtbar (Einstellungen → «Seilsonde»); Rechenteil in sonde.js.
   Messdatei (CSV vom Core2) einlesen, Open-Meteo-Modelldaten zum Ort und zur Zeit der Fahrt holen, auswerten und zeichnen. */
(function(){
'use strict';
const W=window.BW,$=s=>document.querySelector(s),esc=s=>W.esc(s),SO=window.Sonde;
const X={csv:null,name:'',res:null,busy:false,err:null};
const LV=['Modell passt','Modell weicht ab','Modell weicht stark ab'];
const f1=(x,d)=>x==null||!isFinite(x)?'–':x.toFixed(d==null?1:d),sg=(x,d)=>x==null||!isFinite(x)?'–':(x>0?'+':'')+x.toFixed(d==null?1:d);
function url(lat,lon){const pl=SO.PL,hv=['temperature_2m','relative_humidity_2m','surface_pressure','wind_speed_10m','wind_direction_10m','wind_speed_80m','wind_direction_80m','wind_speed_120m','wind_direction_120m','wind_speed_180m','wind_direction_180m'];
  for(const p of pl)hv.push('temperature_'+p+'hPa','relative_humidity_'+p+'hPa','geopotential_height_'+p+'hPa','wind_speed_'+p+'hPa','wind_direction_'+p+'hPa');
  return 'https://api.open-meteo.com/v1/forecast?latitude='+lat.toFixed(3)+'&longitude='+lon.toFixed(3)+'&hourly='+hv.join(',')+'&past_days=7&forecast_days=2&wind_speed_unit=kmh&timezone=GMT'}
async function run(){if(X.busy||!X.csv)return;X.busy=true;X.err=null;X.res=null;render();
  try{const raw=SO.parseCsv(X.csv),g=raw.filter(r=>r.gps);if(raw.length<30)throw new Error('Zu wenige gültige Messzeilen ('+raw.length+').');if(!g.length)throw new Error('Keine GPS-Position in der Datei.');
    const lat=g[0].lat,lon=g[0].lon,tm=(raw[0].t+raw[raw.length-1].t)/2;
    if(Date.now()-tm>85*86400000)throw new Error('Die Fahrt ist älter als 85 Tage – der Modellabruf reicht nicht so weit zurück.');
    const S=window.B.parseOM(await W.om(url(lat,lon)))[0];let i=0,bd=1e18;S.t.forEach((t,k)=>{const d=Math.abs(t-tm);if(d<bd){bd=d;i=k}});
    const mp=SO.modelProfile(S.h,i,S.elev),mw=SO.modelWind(S.h,i,S.elev);
    if(mp.pts.length<4||mw.length<3)throw new Error('Modelldaten unvollständig (Profil '+mp.pts.length+' Stufen, Wind '+mw.length+').');
    X.res=SO.analyze(X.csv,{prof:mp.pts,wind:mw,miss:mp.miss},{});X.res.when=S.t[i];X.res.at=[lat,lon];X.res.elev=S.elev;X.res.mp=mp.pts;X.res.mw=mw;if(X.res.err)throw new Error(X.res.err)}
  catch(e){X.err=String(e.message||e.error||e);X.res=null}
  X.busy=false;render()}
/* ---------- Zeichnungen (SVG) ---------- */
function chart(title,unit,series,zr,w,h){/* series: [{pts:[[x,z]],col,dash,name}] */
  let x0=1e9,x1=-1e9;for(const s of series)for(const p of s.pts){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0])}if(x0>=x1){x0-=1;x1+=1}const pad=(x1-x0)*0.08;x0-=pad;x1+=pad;
  const L=44,Rr=8,T=18,B=22,sx=x=>L+(x-x0)/(x1-x0)*(w-L-Rr),sy=z=>h-B-(z-zr[0])/(zr[1]-zr[0])*(h-T-B);let o='<svg viewBox="0 0 '+w+' '+h+'" width="100%" style="max-width:'+w+'px;height:auto;display:block" role="img" aria-label="'+esc(title)+'">';
  o+='<text x="'+L+'" y="12" font-size="11" font-weight="650" fill="currentColor">'+esc(title)+' <tspan font-weight="400" opacity=".6">'+esc(unit)+'</tspan></text>';
  for(let z=Math.ceil(zr[0]/500)*500;z<=zr[1];z+=500){o+='<line x1="'+L+'" x2="'+(w-Rr)+'" y1="'+sy(z)+'" y2="'+sy(z)+'" stroke="currentColor" opacity=".12"/><text x="'+(L-4)+'" y="'+(sy(z)+3)+'" font-size="9" text-anchor="end" fill="currentColor" opacity=".7">'+z+'</text>'}
  const st=Math.max(1,Math.round((x1-x0)/4));for(let x=Math.ceil(x0/st)*st;x<=x1;x+=st)o+='<text x="'+sx(x)+'" y="'+(h-8)+'" font-size="9" text-anchor="middle" fill="currentColor" opacity=".7">'+x+'</text>';
  for(const s of series){if(s.pts.length<2)continue;o+='<polyline fill="none" stroke="'+s.col+'" stroke-width="'+(s.w||1.8)+'"'+(s.dash?' stroke-dasharray="'+s.dash+'"':'')+' points="'+s.pts.map(p=>sx(p[0]).toFixed(1)+','+sy(p[1]).toFixed(1)).join(' ')+'"><title>'+esc(s.name)+'</title></polyline>'}
  return o+'</svg>'}
function map(res,w,h){const P=res.paths,all=[].concat(P.real,P.model,P.corr);if(all.length<2)return '';
  let la0=1e9,la1=-1e9,lo0=1e9,lo1=-1e9;for(const p of all){la0=Math.min(la0,p.lat);la1=Math.max(la1,p.lat);lo0=Math.min(lo0,p.lon);lo1=Math.max(lo1,p.lon)}
  const cl=Math.cos((la0+la1)/2*Math.PI/180),dy=Math.max(0.004,la1-la0),dx=Math.max(0.004/cl,lo1-lo0),m=26,k=Math.min((w-2*m)/(dx*cl),(h-2*m)/dy),ox=(w-dx*cl*k)/2,oy=(h-dy*k)/2;
  const X_=p=>ox+(p.lon-lo0)*cl*k,Y_=p=>h-oy-(p.lat-la0)*k,line=(a,c,d,wd)=>'<polyline fill="none" stroke="'+c+'" stroke-width="'+wd+'"'+(d?' stroke-dasharray="'+d+'"':'')+' points="'+a.filter((_,i)=>i%10===0||i===a.length-1).map(p=>X_(p).toFixed(1)+','+Y_(p).toFixed(1)).join(' ')+'"/>';
  const km=Math.max(0.5,Math.round(Math.max(dx*cl,dy)*111/4*2)/2),sl=km/111*k;
  let o='<svg viewBox="0 0 '+w+' '+h+'" width="100%" style="max-width:'+w+'px;height:auto;display:block;background:rgba(127,127,127,.06);border-radius:8px" role="img" aria-label="Trajektorien">';
  o+=line(P.model,'#d9531e','6 4',2)+line(P.corr,'#1b7fe0','',2.2)+line(P.real,'#222','',2.6);
  const s=P.real[0];o+='<circle cx="'+X_(s)+'" cy="'+Y_(s)+'" r="4.5" fill="#1fa35c" stroke="#fff"/>';
  for(const[a,c]of[[P.real,'#222'],[P.model,'#d9531e'],[P.corr,'#1b7fe0']]){const e=a[a.length-1];o+='<circle cx="'+X_(e)+'" cy="'+Y_(e)+'" r="4" fill="'+c+'" stroke="#fff"/>'}
  o+='<line x1="12" x2="'+(12+sl)+'" y1="'+(h-10)+'" y2="'+(h-10)+'" stroke="currentColor"/><text x="'+(16+sl)+'" y="'+(h-6)+'" font-size="10" fill="currentColor">'+km+' km</text><text x="'+(w-12)+'" y="16" font-size="10" text-anchor="end" fill="currentColor">N ↑</text></svg>';return o}
/* ---------- Darstellung ---------- */
function render(){const el=$('#sonde-main');if(!el)return;
  let h='<div class="card"><div class="note">Die Messung vom Seil (Core2-Datei <code>.csv</code>) wird mit dem Modell am Startort zur Fahrtzeit verglichen. Nur für den Admin sichtbar.</div>'+
    '<div class="row" style="margin-top:8px"><input type="file" id="so-file" accept=".csv,.txt,text/csv,text/plain">'+(X.csv?'<button type="button" id="so-go" class="btn"'+(X.busy?' disabled':'')+'>'+(X.busy?'Rechne …':'Auswerten')+'</button>':'')+'</div>'+(X.name?'<div class="note">'+esc(X.name)+'</div>':'');
  if(X.err)h+='<div class="box l1" style="margin-top:8px">'+esc(X.err)+'</div>';h+='</div>';
  const r=X.res;
  if(r){const z0=Math.floor(r.prof[0].z/250)*250,z1=Math.ceil(r.prof[r.prof.length-1].z/250)*250,zr=[z0,z1],mp=r.mp.filter(p=>p.z>=z0-300&&p.z<=z1+300),sh=r.dz?mp.map(p=>[p.z+r.dz,p]):null;
    const cmp=r.cmp,w=r.wind;
    h+='<div class="card"><h3 style="margin:0 0 6px">'+W.lamp(r.level)+' '+LV[r.level]+'</h3>'+
      '<table class="mx"><tbody>'+
      '<tr><td>Temperatur (Messung − Modell)</td><td><b>'+sg(cmp.biasT)+' K</b></td><td class="note">mittlere Abweichung, Streuung '+f1(cmp.rmsT)+' K</td></tr>'+
      '<tr><td>Relative Feuchte</td><td><b>'+sg(cmp.biasRH,0)+' %</b></td><td class="note">Streuung '+f1(cmp.rmsRH,0)+' %</td></tr>'+
      '<tr><td>Luftdruck auf gleicher Höhe</td><td><b>'+sg(cmp.biasP)+' hPa</b></td><td class="note">entspricht '+sg(cmp.dzP,0)+' m Höhenversatz der Druckfläche</td></tr>'+
      '<tr><td>Schichtlage (Inversion, Feuchte)</td><td><b>'+(r.dz?sg(r.dz,0)+' m':'keine Verschiebung')+'</b></td><td class="note">'+(r.shift.ok?'Struktur passt '+Math.round(r.shift.gain*100)+' % besser mit Verschiebung':'Modellschichten liegen richtig oder die Messstrecke ist zu kurz')+'</td></tr>'+
      '<tr><td>Wind (GPS-Drift − Modell)</td><td><b>'+f1(w.d0.mean)+' km/h</b></td><td class="note">'+(r.dz?'mit Verschiebung '+f1(w.dS.mean)+' km/h':'ohne Verschiebung')+', '+w.meas.length+' Messpunkte</td></tr>'+
      '<tr><td>Nachrechnung des Tracks (mittlere Abweichung)</td><td><b>'+f1(r.errKm.avgModel,2)+' → '+f1(r.errKm.avgCorr,2)+' km</b></td><td class="note">Modellwind → korrigierter Wind; Endpunkt '+f1(r.errKm.endModel,2)+' → '+f1(r.errKm.endCorr,2)+' km</td></tr>'+
      '</tbody></table>'+(r.notes.length?'<ul class="note" style="margin:8px 0 0 16px">'+r.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>':'')+'</div>';
    const cT=[chart('Temperatur','°C',[{name:'Modell',col:'#d9531e',dash:'5 3',pts:mp.map(p=>[p.T,p.z])}].concat(sh?[{name:'Modell verschoben',col:'#1b7fe0',dash:'2 2',pts:sh.map(a=>[a[1].T,a[0]])}]:[],[{name:'Messung',col:'#222',pts:r.prof.map(p=>[p.T,p.z])}]),zr,300,230),
      chart('Rel. Feuchte','%',[{name:'Modell',col:'#d9531e',dash:'5 3',pts:mp.map(p=>[p.RH,p.z])}].concat(sh?[{name:'Modell verschoben',col:'#1b7fe0',dash:'2 2',pts:sh.map(a=>[a[1].RH,a[0]])}]:[],[{name:'Messung',col:'#222',pts:r.prof.map(p=>[p.RH,p.z])}]),zr,300,230)];
    const ws=r.wind.meas.slice().sort((a,b)=>a.z-b.z),zz=[];for(let z=z0;z<=z1;z+=50)zz.push(z);
    const sp=(f)=>zz.map(z=>{const v=f(z);return[Math.hypot(v[0],v[1])*3.6,z]});
    const cW=chart('Windgeschwindigkeit','km/h',[{name:'Modell',col:'#d9531e',dash:'5 3',pts:sp(z=>SO.profAt(r.mw,z))},{name:'Korrigiert',col:'#1b7fe0',pts:sp(r.corr)},{name:'GPS-Drift',col:'#222',w:2.2,pts:ws.map(q=>[Math.hypot(q.u,q.v)*3.6,q.z])}],zr,300,230);
    h+='<div class="card"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px">'+cT.join('')+cW+'</div>'+
      '<div class="note" style="margin-top:6px"><span style="color:#222">━</span> Messung · <span style="color:#d9531e">┅</span> Modell · <span style="color:#1b7fe0">┅</span> Modell um die gefundene Verschiebung · <span style="color:#1b7fe0">━</span> korrigierter Wind</div></div>'+
      '<div class="card"><h3 style="margin:0 0 6px">Trajektorie</h3>'+map(r,560,360)+'<div class="note" style="margin-top:6px"><span style="color:#222">━</span> echter GPS-Track · <span style="color:#d9531e">┅</span> mit Modellwind nachgerechnet · <span style="color:#1b7fe0">━</span> mit korrigiertem Wind. Gleiche Höhenfolge wie geflogen, Start grün.</div></div>'}
  el.innerHTML=h;
  const f=$('#so-file');if(f)f.onchange=async e=>{const file=e.target.files[0];if(!file)return;X.name=file.name+' ('+Math.round(file.size/1024)+' kB)';X.csv=await file.text();X.res=null;X.err=null;render()};
  const b=$('#so-go');if(b)b.onclick=run}
async function showTab(){const b=$('#set-sonde');if(!b)return;let ok=!!(window.claude&&window.claude.use);
  if(!ok)try{const P=await W.proxyOK();ok=!!(P&&P.admin&&P.user)}catch(e){}
  b.hidden=!ok;if(!ok)b.open=false;else if(!b.dataset.bound){b.dataset.bound='1';b.addEventListener('toggle',()=>{if(b.open)render()})}}
window.BWSONDE={X,render,run,showTab};
if(document.readyState!=='loading')setTimeout(showTab,0);else document.addEventListener('DOMContentLoaded',showTab);
})();
