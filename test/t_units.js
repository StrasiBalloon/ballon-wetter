/* Einheiten (units.js) und Einstellungen je Konto (lib/prefs.js, /api/prefs): Umrechnung hin und zurück, Eingaben, Vorschlag nach Land;
   Zusammenführen je Feld nach Zeitstempel, Konflikt bewahrt die ältere Fassung, Grenzen, keine Schlüssel. Aufruf: node test/t_units.js */
const path=require('path'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const U=require(R+'/units.js'),near=(a,b,e)=>Math.abs(a-b)<=(e||1e-9);
(async()=>{
 /* G2-16: Uhrzeiten, Richtungen, Pistennummern nicht als Paar umrechnen; Eingabe «29.920 inHg» als Dezimalzahl */
 U.set({alt:'ft',wind:'kt',temp:'°F',mass:'lb',dist:'mi',press:'inHg',vol:'ft³'});
 {const T=s=>U.text(s);const a=T('Start 08:30–12 km westlich'),b=T('Landung 11:40 / 3 km'),c=T('Wind 270/15 km/h'),d=T('Piste 07/25 m'),e=T('Kurs 270/15 km'),f=T("538 / 1'750 kg"),g=T('10–20 km/h'),h=T('500-1000 m'),i=T('Frequenz 121.500 MHz, QNH 1013 hPa, FL 95, 85 %');
  ok(/^Start 08:30–7\.5 mi/.test(a)&&/^Landung 11:40 \/ 1\.9 mi/.test(b)&&/^Wind 270\/8 kt/.test(c)&&/^Piste 07\/82 ft/.test(d)&&/^Kurs 270\/9\.3 mi/.test(e),'Uhrzeit, Richtung, Piste bleiben («'+[a,b,c,d,e].join('» «')+'»)');
  ok(f==="1'186 / 3'858 lb"&&/^5–11 kt$/.test(g)&&/^1'640-3'281 ft$/.test(h)&&/121\.500 MHz/.test(i)&&/FL 95/.test(i)&&/85 %/.test(i),'echte Paare weiter umgerechnet, Frequenz/FL/Prozent unberührt («'+[f,g,h,i].join('» «')+'»)');
  ok(near(U.parse('press','29.920 inHg'),1013.2,0.5),'Eingabe «29.920 inHg» = 1013 hPa ('+U.parse('press','29.920 inHg')+')')}
 U.set({});ok(U.fmt('alt',1500)==="1'500 m"&&U.fmt('wind',10)==='36 km/h'&&U.fmt('temp',-5)==='-5°C'&&U.fmt('press',1013.25)==='1\'013 hPa','Standard metrisch: 1\'500 m, 36 km/h, -5°C, 1\'013 hPa');
 ok(near(U.to('alt',1000,'ft'),3280.839895,1e-6)&&near(U.to('wind',10,'kt'),19.438444,1e-6)&&near(U.to('wind',10,'mph'),22.369363,1e-6)&&near(U.to('temp',20,'°F'),68)&&near(U.to('mass',100,'lb'),220.462262,1e-6)&&near(U.to('dist',100,'NM'),53.995680,1e-6)&&near(U.to('press',1013.25,'inHg'),29.92126,1e-5)&&near(U.to('vol',3000,'ft³'),105944.000,1e-2),'Faktoren: ft, kt, mph, °F, lb, NM, inHg, ft³');
 let rt=true;for(const k in U.K)for(const u of U.list(k))for(const v of [-40,0,1,12.5,1013.25,3000,105000])if(!near(U.from(k,U.to(k,v,u),u),v,1e-9))rt=false;ok(rt,'hin und zurück ohne Verlust für alle Grössen und Einheiten');
 ok(near(U.parse('vol',"105'000 cu ft"),2973.27,0.01)&&near(U.parse('vol','105000 ft3'),2973.27,0.01)&&near(U.parse('alt','3000 ft'),914.4)&&near(U.parse('wind','12 kt'),6.17333,1e-4)&&near(U.parse('temp','68 °F'),20)&&near(U.parse('alt',"1'500"),1500)&&U.parse('alt','12 kt')===null&&U.parse('alt','abc')===null,'Eingaben: «105\'000 cu ft» = 2\'973 m³, «3000 ft», «12 kt», «68 °F», Tausendertrenner; falsche Einheit → null');
 U.set({alt:'ft',wind:'kt',vol:'ft³',mass:'lb',bogus:'x'});ok(U.fmt('alt',1500)==="4'921 ft"&&U.fmt('wind',10)==='19 kt'&&U.fmt('vol',2973.27)==="105'000 ft³"&&near(U.parse('alt','5000'),1524)&&U.unit('temp')==='°C'&&!('bogus' in U.get()),'gewählte Einheiten gelten für Anzeige und Eingabe ohne Einheit; Unbekanntes wird ignoriert');
 ok(U.suggest('US').alt==='ft'&&U.suggest('US').temp==='°F'&&U.suggest('US').press==='inHg'&&U.suggest('GB').wind==='kt'&&U.suggest('US').wind==='kt'&&U.suggest('CH').alt==='m'&&U.suggest('').wind==='km/h'&&U.suggest('au').wind==='kt','Vorschlag nach Land: USA ft/kt/°F/lb/mi/inHg/ft³, GB ft/kt, CH metrisch');
 U.set({alt:'ft',wind:'kt',temp:'°F',mass:'lb',dist:'NM',press:'inHg',vol:'ft³'});
 const T=["Wind 26 km/h aus 275°, auf 1'500 m",'500–1000 m','-3°C, 95 kg, 12 km, 1013 hPa, 3400 m³','Vario 2.5 m/s · 12 km/h','Startplatz Talwiese · km/h','Grenze bis km/h'];
 const O=T.map(U.text);ok(O[0]==="Wind 14 kt aus 275°, auf 4'921 ft"&&O[1]==="1'640–3'281 ft"&&O[2]==="27°F, 209 lb, 6.5 NM, 29.91 inHg, 120'070 ft³"&&O[3]==='Vario 2.5 m/s · 6 kt'&&O[4]===T[4]&&O[5]===T[5]&&O.every(o=>U.text(o)===o),'Anzeige: fertige Texte werden umgerechnet (auch Bereiche), Steigrate m/s bleibt, Einheit ohne Zahl bleibt; zweimal anwenden ändert nichts');
 {const P=["Startgewicht 538 / 1'750 kg","850/700 hPa","10–20 km/h"].map(U.text);ok(P[0]==="Startgewicht 1'186 / 3'858 lb"&&P[1]==='25.10/20.67 inHg'&&P[2]==='5–11 kt'&&P.every(o=>U.text(o)===o),'A-05/A-19: Paare und Bereiche – beide Zahlen umgerechnet («538 / 1\'750 kg» → «1\'186 / 3\'858 lb», «850/700 hPa», «10–20 km/h»)')}
 {const C=[['M-120 · 3400 m³',"M-120 · 120'070 ft³"],['V70-Flaschen: 4',null],['Start 09:00, Landung 14:45',null],['47.019, 7.656',null],['Kurs 056°',null],['FL200 · Limit 6000 m',"FL200 · Limit 19'685 ft"],['Steigen 2.7 m/s',null],['Rampe 2 min',null],['Hasle (Ballonwiese)',null],['Ultramagic M-130',null],['3 Personen, 529 kg',"3 Personen, 1'166 lb"],
   ['CTR BERN GND–1676 m',"CTR BERN GND–5'499 ft"],['über Grund 300 m · Reserve 220 kg · Boden 12 km/h','über Grund 984 ft · Reserve 485 lb · Boden 6 kt'],['Gelände 958 m in 1,5 km Richtung O',"Gelände 3'143 ft in 0.8 NM Richtung O"],['Gipfel 4274 m',"Gipfel 14'022 ft"]];
  const bad2=C.filter(([a,b])=>U.text(a)!==(b==null?a:b));ok(!bad2.length,'Gegenbeispiele: Namen (M-120, V70, Ultramagic), Zeiten, Koordinaten, Kurs, FL, Steigrate, Minuten bleiben; Luftraumgrenzen, Höhe über Grund, Reserve und Bodenwind richtig gerundet mit Einheit'+(bad2.length?' – FALSCH: '+bad2.map(x=>x[0]+' → '+U.text(x[0])).join(' | '):''))}
 {const R=[[1676,'ft',5499],[300,'ft',984],[6000,'ft',19685]];ok(R.every(([m,u,f])=>U.text(m+' m')===String(f).replace(/\B(?=(\d{3})+(?!\d))/g,"'")+' '+u),'sicherheitsrelevante Höhen: auf den ganzen Fuss gerundet (1676 m → 5499 ft, 300 m → 984 ft)')}
 {const th={wind:15,gust:25,vis:5000,fog:200},before=JSON.stringify(th);for(const u of U.list('wind'))U.set({wind:u});U.set({alt:'ft'});
  ok(JSON.stringify(th)===before&&!/U\.text|U\.parse/.test(require('fs').readFileSync(R+'/setup.js','utf8')),'Grenzwerte bleiben intern SI: Umschalten der Einheiten ändert keine gespeicherte Schwelle (Eingabefelder werden nicht umgeschrieben)')}
 U.set({});
 /* Einstellungen je Konto */
 const P=await import(R+'/lib/prefs.js'),E=P.empty();
 let r=P.merge(E,{'set.th':{v:{wind:15},t:1000},'lang':{v:'fr',t:1000},'set.mbKey':{v:'x',t:1000},'bad name':{v:1,t:1}},0,2000);
 ok(r.applied.length===2&&r.rejected.includes('set.mbKey')&&r.rejected.includes('bad name')&&r.next.f.lang.v==='fr'&&r.next.rev===1,'erster Abgleich: Felder übernommen, Schlüssel und ungültige Namen abgelehnt');
 const S1=r.next;r=P.merge(S1,{'lang':{v:'de',t:900}},1000,3000);ok(r.kept.includes('lang')&&!r.applied.length,'ältere Änderung eines Geräts überschreibt nichts (jüngster Zeitstempel gewinnt)');
 r=P.merge(S1,{'lang':{v:'it',t:5000}},500,6000);ok(r.applied.includes('lang')&&r.conflicts.length===1&&r.conflicts[0].old.v==='fr','echter Konflikt (Gerät kannte den Serverwert nicht): neuer Wert gilt, ältere Fassung wird bewahrt');
 r=P.merge(S1,{'lang':{v:'it',t:5000}},1500,6000);ok(r.applied.includes('lang')&&!r.conflicts.length,'normale Änderung (Gerät kannte den Stand): kein Konflikt');
 r=P.merge(S1,{'set.big':{v:'x'.repeat(P.MAXBYTES),t:7000}},1500,8000);ok(r.error==='size','Grössenlimit je Konto ('+P.MAXBYTES/1024+' KB)');
 r=P.merge(S1,{'set.future':{v:1,t:9e15}},0,1000);ok(r.next.f['set.future'].t<=61000,'Zeitstempel aus der Zukunft werden gekappt');
 /* Schnittstelle */
 const A=await import(R+'/lib/auth.js'),EP=await import(R+'/functions/api/prefs.js'),store=new Map(),CACHE={get:async(k,o)=>{const v=store.get(k);return v==null?null:o&&o.type==='json'?JSON.parse(v):v},put:async(k,v)=>{store.set(k,v)},delete:async k=>{store.delete(k)},list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
 const env={CACHE,AUTH:'on'};await CACHE.put('u:p@example.org',JSON.stringify({email:'p@example.org',pv:0,ver:true}));const ck=(await A.makeCookie(env,{email:'p@example.org',pv:0})).split(';')[0];
 const call=(m,b)=>EP['onRequest'+m]({request:new Request('https://dev.balloonmanager.com/api/prefs',{method:m==='Get'?'GET':'POST',headers:Object.assign({'content-type':'application/json'},ck?{cookie:ck}:{}),body:b?JSON.stringify(b):undefined}),env});
 let j=await (await call('Get')).json();ok(j.rev===0&&!Object.keys(j.f).length,'leeres Konto');
 j=await (await call('Post',{since:0,ch:{'set.units':{v:{alt:'ft'},t:Date.now()}}})).json();const r2=await call('Post',{since:0,ch:{'lang':{v:'de',t:Date.now()}}});
 ok(j.applied[0]==='set.units'&&r2.status===429&&JSON.parse(store.get('pref:p@example.org')).f['set.units'].v.alt==='ft','Schreiben ins Konto (ein KV-Eintrag je Nutzer), Schreibrate begrenzt');
 const ex=await import(R+'/functions/api/auth/export.js'),xr=await (await ex.onRequestGet({request:new Request('https://dev.balloonmanager.com/api/auth/export',{headers:{cookie:ck}}),env})).json();
 ok(xr.einstellungen&&xr.einstellungen.f['set.units'],'Datenexport enthält die Einstellungen aus dem Konto');
 store.set('prefold:p@example.org:lang:1',JSON.stringify({v:'fr',t:1}));await A.wipeUser(env,'p@example.org');ok(!store.has('pref:p@example.org')&&!store.has('prefold:p@example.org:lang:1'),'Kontolöschung entfernt Einstellungen und bewahrte Fassungen');
 console.log(bad?bad+' von '+n+' Einheiten-/Einstellungs-Tests fehlgeschlagen':'alle '+n+' Einheiten-/Einstellungs-Tests bestanden');process.exit(bad?1:0)})();
