// Weitfahrt bei einem Konto ohne eigene Startplätze (Meldung eines Nutzers 25.12.2026: «Fehler beim Laden: Provide latitude and longitude, or a bounding_box.»):
// kein Wetterabruf ohne Koordinaten; die Weitfahrt holt das Wetter direkt für ihren Startplatz und rechnet.
// Aufruf: node test/t_weit_ohneplatz.js (ohne Netz, Mock-Wetter)
const path=require('path'),R=path.join(__dirname,'..'),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const wx=(la,lo,z)=>({sp:z<1200?9:z<3000?35:65,dir:((z<1200?300:z<3000?352:20)+(lo-8)*6+360)%360}),urls=[];
globalThis.__fetchText=async url=>{urls.push(url);if(/overpass|ballonfrieden|ensemble-api|past_days=3/.test(url))throw new Error('im Test nicht verfügbar');
  if(/latitude=(&|$)/.test(url))return JSON.stringify({error:true,reason:'Provide latitude and longitude, or a bounding_box.'});
  const m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500}),j=m(url),now=Date.now();
  const sh=o=>{if(o.hourly){const b=Date.UTC(2026,10,30),dd=Math.floor((now-b)/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+dd).toISOString().slice(0,16));if(o.daily&&o.daily.time)o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+dd).toISOString().slice(0,10))}};
  (Array.isArray(j)?j:[j]).forEach(sh);return JSON.stringify(j)};
(async()=>{const {boot}=require(path.join(R,'tools/headless.js')),H=await boot({wait:3000}),{W}=H,BWF=globalThis.BWF;
  W.SET.sites=[];W.ST.surf=null;delete W.SET.far.cust;urls.length=0;
  let err='';try{await W.loadSurface()}catch(e){err=String(e&&e.message||e)}
  ok(!err&&Array.isArray(W.ST.surf)&&W.ST.surf.length===0&&!urls.some(u=>/latitude=(&|$)/.test(u)),'ohne eigene Startplätze: kein Wetterabruf ohne Koordinaten'+(err?' ('+err+')':''));
  W.ST.surf=null;Object.assign(W.SET.far,{when:'day',dayOff:1,days:2,mode:'weit'});const st=BWF.weitSt();st.busy=false;await BWF.runWeit();
  ok(!/Provide latitude|bounding_box/.test(st.err||'')&&!urls.some(u=>/latitude=(&|$)/.test(u)),'Weitfahrt ohne eigene Startplätze: keine Meldung «Provide latitude …»'+(st.err?' (Meldung: '+st.err+')':''));
  ok(/Kein Startplatz gewählt/.test(st.err||''),'ohne Startplatz: klare Meldung «Kein Startplatz gewählt», es wird kein fremder Platz angenommen');
  /* mit frei gewähltem Startplatz (ohne Profil-Liste) rechnet sie */
  W.SET.far.cust={n:'Wiese',lat:47.03,lon:7.65};st.err=null;st.busy=false;await BWF.runWeit();
  ok(!st.err&&Array.isArray(st.res)&&st.res.length>0,'Weitfahrt rechnet durch ('+(st.res?st.res.length:0)+' Starts)');
  console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests «Weitfahrt ohne Startplätze» bestanden');process.exit(bad?1:0)})().catch(e=>{console.log('ERR',e&&e.stack||e);process.exit(1)});
