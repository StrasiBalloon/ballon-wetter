/* Balloon Manager – Register «Stationen» (Reiter Wetter) weltweit (Wunsch David 15.12.2026).
   Quellen: Schweiz – Ballonteam Frieden (ballonfrieden.ch, Hauptquelle, wie bisher) und MeteoSchweiz SwissMetNet (Open Data, 10-min-Werte,
   Pflicht-Quellenangabe «Quelle: MeteoSchweiz») als Ergänzung bzw. Rückfall; überall – METAR der Flugplätze (aviationweather.gov, NOAA).
   Ort = Start der gewählten Fahrt (Region: Startplatz). Umkreis 60 km, höchstens 10 Stationen, nächste zuerst; leer → bis 150 km, mit Hinweis.
   Dubletten (gleiche Station aus zwei Quellen, < 1.5 km): Frieden vor MeteoSchweiz vor METAR. Abrufe nur beim Öffnen des Registers bzw. «Aktualisieren»
   (MeteoSchweiz: Stationsliste 1 × je Woche, je Station die kleinste Datei mit den neusten 10-min-Werten «t_now»; METAR: 1 Abruf je Ort, 5 min).
   Keine Rechnung, kein Einfluss auf die Ampeln der Fahrten. */
(function(){
'use strict';
const W=window.BW,B=window.B;if(!W||!B)return;
const $=s=>document.querySelector(s),esc=s=>W.esc?W.esc(s):String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const R1=60,R2=150,MAX=10,SMN_MAX=6,KT=1.852;
const SMN='https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/';
const S={key:'',busy:false,rows:null,wide:false,err:[],at:0,smnMeta:null,metar:{},smn:{}};
/* Schweiz grob (mit Rand für Stationen jenseits der Grenze) */
/* Schweiz oder bis ca. 20 km davor (Grenzpolygon aus map.js); ohne Polygon grob */
const inCH=(la,lo)=>{const f=window.inCH;if(!(la>45.6&&la<48.0&&lo>5.7&&lo<10.7))return false;if(!f)return true;const d=0.18;return[[0,0],[d,0],[-d,0],[0,d*1.45],[0,-d*1.45]].some(o=>f(la+o[0],lo+o[1]))};
const txt=r=>r&&typeof r==='object'?(r.rawHtml!=null?r.rawHtml:r.text!=null?r.text:JSON.stringify(r)):String(r==null?'':r);
const json=r=>{if(r&&typeof r==='object'&&!('rawHtml' in r))return r;const t=txt(r);const i=t.search(/[[{]/);if(i<0)return null;try{return JSON.parse(t.slice(i))}catch(e){return null}};
/* CSV (MeteoSchweiz: Semikolon, Punkt als Dezimaltrenner, Zeit «dd.mm.yyyy HH:MM» in UTC) */
function csv(t){const L=String(t||'').replace(/\r/g,'').split('\n').filter(x=>x.trim());if(L.length<2)return[];const H=L[0].split(';').map(x=>x.trim().replace(/^"|"$/g,'').toLowerCase());
  return L.slice(1).map(l=>{const c=l.split(';'),o={};H.forEach((h,i)=>o[h]=(c[i]||'').trim().replace(/^"|"$/g,''));return o})}
const num=v=>{if(v==null||v===''||v==='-')return null;const x=+String(v).replace(',','.');return isFinite(x)?x:null};
function utc(s){const m=/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/.exec(String(s||''));if(m)return Date.UTC(+m[3],+m[2]-1,+m[1],+m[4],+m[5])/1000;const t=Date.parse(s);return isFinite(t)?t/1000:null}
const col=(o,re)=>{for(const k in o)if(re.test(k))return o[k];return null};
/* ---------- MeteoSchweiz ---------- */
async function smnMeta(){if(S.smnMeta)return S.smnMeta;const r=await W.scrape(SMN+'ogd-smn_meta_stations.csv',7*86400000,'MeteoSchweiz Stationsliste (Open Data)');
  return S.smnMeta=csv(txt(r)).map(o=>({id:String(col(o,/^station_abbr$/)||'').toLowerCase(),name:col(o,/^station_name$/)||'',lat:num(col(o,/wgs84_lat/)),lon:num(col(o,/wgs84_lon/)),height:num(col(o,/height_masl$|^station_height/))})).filter(s=>/^[a-z]{3}$/.test(s.id)&&s.lat!=null&&s.lon!=null)}
async function smnNow(st){const c=S.smn[st.id];if(c&&Date.now()-c.at<5*60000)return c.v;
  const r=await W.scrape(SMN+st.id+'/ogd-smn_'+st.id+'_t_now.csv',300000,'MeteoSchweiz Messwerte (Open Data)'),rows=csv(txt(r));
  /* neuste Zeile mit Windmessung; fkl010z0 Wind 10-min-Mittel m/s, fkl010z1 Böenspitze m/s, dkl010z0 Richtung, tre200s0 Temperatur, tde200s0 Taupunkt,
     ure200s0 Feuchte, pp0qnhs0 QNH */
  let o=null;for(let i=rows.length-1;i>=0;i--){if(num(rows[i].fkl010z0)!=null||num(rows[i].fu3010z0)!=null){o=rows[i];break}}
  const v=o?{src:'MeteoSchweiz',name:st.name,lat:st.lat,lon:st.lon,height:st.height,wind_mean:num(o.fu3010z0)!=null?num(o.fu3010z0):num(o.fkl010z0)*3.6,gust:num(o.fu3010z1)!=null?num(o.fu3010z1):num(o.fkl010z1)!=null?num(o.fkl010z1)*3.6:null,
    wind_dir:num(o.dkl010z0),temp:num(o.tre200s0),dewpoint:num(o.tde200s0),humidity:num(o.ure200s0),qnh:num(o.pp0qnhs0),ts:utc(o.reference_timestamp||col(o,/timestamp|referencets/))}:null;
  S.smn[st.id]={at:Date.now(),v};return v}
/* ---------- METAR (weltweit) ---------- */
async function metar(lat,lon,rad){const k=Math.max(0.3,Math.cos(lat*Math.PI/180)),dl=rad/111,bb=[(lat-dl).toFixed(2),(lon-dl/k).toFixed(2),(lat+dl).toFixed(2),(lon+dl/k).toFixed(2)].join(','),c=S.metar[bb];
  if(c&&Date.now()-c.at<5*60000)return c.v;const j=json(await W.scrape('https://aviationweather.gov/api/data/metar?bbox='+bb+'&format=json',300000,'METAR Messwerte an Flugplätzen'));
  const v=(Array.isArray(j)?j:[]).filter(x=>x&&x.icaoId&&x.lat!=null).map(x=>{const kt=num(x.wspd),g=num(x.wgst),T=num(x.temp),Td=num(x.dewp),rh=T!=null&&Td!=null?Math.round(100*Math.exp(17.625*Td/(243.04+Td))/Math.exp(17.625*T/(243.04+T))):null;
    return{src:'METAR',id:x.icaoId,name:String(x.name||x.icaoId).replace(/ Arpt.*| Airport.*|,.*$/,'')+' ('+x.icaoId+')',lat:+x.lat,lon:+x.lon,height:num(x.elev),wind_mean:kt==null?null:kt*KT,gust:g==null?null:g*KT,wind_dir:x.wdir==='VRB'?null:num(x.wdir),temp:T,dewpoint:Td,humidity:rh,qnh:num(x.altim),ts:num(x.obsTime)||utc(x.reportTime)}});
  S.metar[bb]={at:Date.now(),v};return v}
/* ---------- Ort der gewählten Fahrt ---------- */
function where(){const F=window.BWFL,c=F&&F.cur&&F.cur();
  if(c&&c.tab!=='region'&&F.CFG[c.tab]&&window.BWF&&window.BWF.DETget){const r=window.BWF.DETget(F.CFG[c.tab].sel);if(r&&r.path&&r.path[0])return{lat:r.path[0].lat,lon:r.path[0].lon,n:(r.site&&r.site.n||String(c.label||'').split(',')[0]||'Start').split(' (')[0]}}
  const s=W.S1&&W.Q&&W.S1(W.Q.site);return s?{lat:s.lat,lon:s.lon,n:s.n.split(' (')[0]}:null}
/* Dubletten: Frieden vor MeteoSchweiz vor METAR */
function merge(L){const out=[];for(const x of L){const d=out.find(y=>B.dist(y.lat,y.lon,x.lat,x.lon)<1.5);if(d){d.also=(d.also||[]).concat([x.src]);continue}out.push(x)}return out}
async function load(force){const P=where();if(!P)return;const key=P.lat.toFixed(3)+','+P.lon.toFixed(3);if(S.busy||(!force&&S.key===key&&S.rows&&Date.now()-S.at<5*60000)){render();return}
  S.busy=true;S.key=key;S.err=[];render();const all=[];
  /* Frieden: wie bisher aus app.js (ST.stn), nur in der Schweiz und Umgebung */
  let fr=[];if(inCH(P.lat,P.lon)){try{if(W.loadStations)await W.loadStations(force);fr=(W.ST&&W.ST.stn||[]).filter(s=>s&&s.wind_mean!=null).map(s=>Object.assign({},s,{src:'Frieden',ts:s.wind_ts||s.ts}))}catch(e){S.err.push('Ballonteam Frieden')}
    if(!fr.length&&!(W.ST&&W.ST.stn))S.err.push('Ballonteam Frieden')}
  all.push(...fr);
  const tasks=[];
  if(inCH(P.lat,P.lon))tasks.push((async()=>{try{const M=await smnMeta(),near=M.map(s=>({s,d:B.dist(P.lat,P.lon,s.lat,s.lon)})).filter(x=>x.d<=R2).sort((a,b)=>a.d-b.d)
      /* nur Stationen, die Frieden nicht schon liefert (Dubletten sparen Abrufe); ohne Frieden: alle */
      .filter(x=>!fr.some(f=>B.dist(f.lat,f.lon,x.s.lat,x.s.lon)<1.5)).slice(0,SMN_MAX);
    const v=await Promise.all(near.map(x=>smnNow(x.s).catch(()=>null)));all.push(...v.filter(Boolean))}catch(e){S.err.push('MeteoSchweiz')}})());
  tasks.push((async()=>{try{let v=await metar(P.lat,P.lon,R1);if(!v.length)v=await metar(P.lat,P.lon,R2);all.push(...v)}catch(e){S.err.push('METAR')}})());
  await Promise.all(tasks);
  const L=merge(all.filter(s=>s.wind_mean!=null&&isFinite(s.lat)&&isFinite(s.lon)).sort((a,b)=>({Frieden:0,MeteoSchweiz:1,METAR:2}[a.src]-{Frieden:0,MeteoSchweiz:1,METAR:2}[b.src])))
    .map(s=>Object.assign(s,{d:B.dist(P.lat,P.lon,s.lat,s.lon)})).sort((a,b)=>a.d-b.d);
  let rows=L.filter(x=>x.d<=R1);S.wide=false;if(!rows.length){rows=L.filter(x=>x.d<=R2);S.wide=rows.length>0}
  S.rows=rows.slice(0,MAX);S.at=Date.now();S.P=P;S.busy=false;
  /* auf den Karten wie bisher: Frieden-Stationen plus die zusätzlichen Quellen */
  try{const MD=window.MapData;if(MD){MD.stations=fr.concat(L.filter(x=>x.src!=='Frieden'));MD.stTh=W.SET.th;MD.showSt=W.SET.showSt!==false;MD.redraw&&MD.redraw()}}catch(e){}
  render()}
function render(){const el=$('#r-stn');if(!el)return;const P=S.P||where(),th=W.SET.th,now=Date.now()/1000,f=(v,n)=>v==null||v!==v?'–':(+v).toFixed(n||0),T=x=>window.BWT?window.BWT(x):x;
  let h='<div class="card"><h2>'+esc(T('Messwerte jetzt'))+' · '+esc(T('Stationen um'))+' '+esc(P?P.n:'')+'</h2>';
  if(!S.rows){el.innerHTML=h+'<div class="note">'+(S.busy?esc(T('Lade Messstationen …')):esc(T('Noch nicht geladen.')))+'</div><div class="row" style="margin-top:6px"><button id="stnload">'+esc(T('Stationen laden'))+'</button></div></div>';return}
  const R=S.rows;
  if(S.wide)h+='<div class="box l1">'+esc(T('Keine Messstation im Umkreis von 60 km – Umkreis auf 150 km erweitert.'))+'</div>';
  h+=R.length?'<div class="tw"><table class="stntab"><tr><th></th><th>Station</th><th>Distanz</th><th>Höhe</th><th>Wind aus</th><th>Mittel | Böe km/h</th><th>Temp</th><th>Spread</th><th>Feuchte</th><th>QNH</th><th>gemessen</th><th>Quelle</th></tr>'+
    R.map(s=>{const age=s.ts?Math.round((now-s.ts)/60):null,g=s.gust,w=s.wind_mean,lv=(g!=null&&g>th.gNo)||w>th.wNo?2:(g!=null&&g>th.gGo)||w>th.wGo?1:0,sp=s.temp!=null&&s.dewpoint!=null?s.temp-s.dewpoint:null,old=age==null||age>60;
      return'<tr data-src="'+esc(s.src)+'"'+(old?' class="stnold"':'')+'><td><span class="lamp l'+(old?'x':lv)+'"></span></td><td><b>'+esc(s.name)+'</b></td><td>'+f(s.d)+' km '+B.rose(B.bearing(P.lat,P.lon,s.lat,s.lon))+'</td><td>'+f(s.height)+' m</td><td>'+(w<2||s.wind_dir==null?'still':B.rose(s.wind_dir)+' '+f(s.wind_dir)+'°')+'</td><td>'+f(w)+' | '+f(g)+'</td><td>'+f(s.temp,1)+' °C</td><td'+(sp!=null&&sp<1.5?' style="color:var(--no);font-weight:700"':'')+'>'+f(sp,1)+(sp!=null?B.DC:'')+'</td><td>'+f(s.humidity)+' %</td><td>'+f(s.qnh)+'</td><td>'+(age==null?'–':'vor '+age+' min')+'</td><td>'+esc(s.src)+(s.also?' <span class="note">+'+esc(s.also.join(', '))+'</span>':'')+'</td></tr>'}).join('')+'</table></div>':
    '<div class="note">'+esc(T('Keine Messstation in der Nähe.'))+'</div>';
  if(S.err.length)h+='<div class="note">'+esc(T('Nicht erreichbar'))+': '+esc(S.err.join(', '))+'</div>';
  const used=[...new Set(R.map(s=>s.src).concat(...R.map(s=>s.also||[])))];
  h+='<div class="row" style="margin-top:6px"><button id="stnload">'+esc(T('Aktualisieren'))+'</button><label><input type="checkbox" id="stnshow"'+(W.SET.showSt!==false?' checked':'')+'> '+esc(T('Stationen auf den Karten zeigen'))+'</label></div>'+
    '<div class="note stnsrc">Farbe = deine Grenzwerte, grau = älter als 60 min, Spread &lt; 1,5'+B.DC+' = Nebel. Stand '+W.fHM(S.at)+'.<br>'+
    [used.includes('Frieden')||inCH(P.lat,P.lon)?'Quelle: <a href="https://ballonfrieden.ch/wetterstationen/" target="_blank" rel="noopener">Ballonteam Frieden</a>':'',used.includes('MeteoSchweiz')||inCH(P.lat,P.lon)?'Quelle: MeteoSchweiz':'','METAR: NOAA aviationweather.gov'].filter(Boolean).join(' · ')+'</div></div>';
  el.innerHTML=h}
document.addEventListener('click',e=>{const t=e.target;if(t&&t.closest&&t.closest('#stnload')&&t.closest('#r-stn')){e.stopPropagation();load(true)}},true);
window.BWSTN={load,render,S,csv,utc,where,merge,inCH};
})();
