/* R-07: Temperatur-DIFFERENZEN (Taupunktabstand, Spread, Inversionsstärke, Korrektur ΔT) werden in °F nur mit ×9/5 umgerechnet, ohne +32.
   Die Quelle kennzeichnet eine Differenz mit B.DC (unsichtbarer Wortverbinder vor «°C»); U.text erkennt das an dieser Marke, nicht an einzelnen Wörtern.
   Aufruf: node test/t_dtemp.js */
const path=require('path'),fs=require('fs'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
require(R+'/core.js');const B=globalThis.B,U=require(R+'/units.js');
ok(typeof B.DC==='string'&&/°C$/.test(B.DC),'core.js stellt die Marke für Temperaturdifferenzen bereit (B.DC)');
const j=B.judge({wind:5,gust:8,precip:0,vis:20000,cape:0,spread:1.2},Object.assign({},B.TH0,{spread:1.5})),fogTxt=j.why.find(w=>/Taupunktabstand/.test(w))||'';
U.set({temp:'°F'});
const f=U.text(fogTxt);ok(/Taupunktabstand 2\.2\s?°F/.test(f),'Taupunktabstand 1.2 °C → 2.2 °F (nicht 34 °F): «'+f+'»');
ok(U.text('Spread 0.5'+(B.DC||' °C'))==='Spread 0.9°F','Spread 0.5 °C → 0.9 °F');
ok(U.text('Inversion stark: +5.0'+(B.DC||' °C'))==='Inversion stark: +9.0°F','Inversionsstärke +5.0 °C → +9.0 °F');
ok(U.text('-3 °C')==='27°F','absolute Temperatur weiterhin mit +32: -3 °C → 27 °F');
ok(U.text(U.text('Spread 0.5'+(B.DC||' °C')))==='Spread 0.9°F','zweimal anwenden ändert nichts');
U.set({});ok(U.text(fogTxt)===fogTxt&&fogTxt.replace(/⁠/g,'')==='Nebelgefahr (Taupunktabstand 1.2 °C, schwacher Wind)','metrisch: Text unverändert lesbar («1.2 °C»)');
/* alle Quellen, die eine Differenz ausgeben, verwenden die Marke */
const src=f=>fs.readFileSync(R+'/'+f,'utf8');
ok(/Spread '\+sp\.toFixed\(1\)\+B\.DC/.test(src('app.js')),'app.js: Strasi-Prognose «Spread» mit Differenz-Marke');
ok(/\+v\.dT\.toFixed\(1\)\+B\.DC/.test(src('far.js')),'far.js: Inversionsstärke mit Differenz-Marke');
ok(/f\(c\.dT,1\)\+B\.DC/.test(src('app.js')),'app.js: Korrektur ΔT mit Differenz-Marke');
/* Die Platzliste mit Spread-Spalte wich in 8c9e9a9 den Startplatz-Kacheln (ohne Spread); geprüft werden die heutigen Spread-Anzeigen */
ok(/f\(sp,1\)\+\(sp!=null\?B\.DC/.test(src('app.js'))&&/f\(a\.spread,1\)\+\(a\.spread!=null\?B\.DC/.test(src('app.js'))&&/f\(b\.spread,1\)\+\(b\.spread!=null\?B\.DC/.test(src('app.js')),'app.js: Spread-Spalten (Messstationen, Strasi-Tabelle roh und korrigiert) als Differenz gekennzeichnet');
ok(/Spread '\+f\(sp,1\)\+\(sp!=null\?B\.DC/.test(src('map.js'))&&/Taupunktabstand '\+sv\.spread\.toFixed\(1\)\+B\.DC/.test(src('far.js')),'map.js (Stations-Hinweis) und far.js (Sicht/Nebel Start): Spread mit Differenz-Marke');
for(const fn of['app.js','map.js','far.js','fog.js','core.js'])ok(!/(spread|\bsp\b)[^;'"]{0,40}\+\s*' °C'/.test(src(fn)),fn+': kein Spread mit absoluter «°C»-Marke (würde in °F um 32 verschoben)');
ok(/Spread < 1,5'\+B\.DC/.test(src('app.js')),'app.js: Hinweis «Spread < 1,5 °C» mit Differenz-Marke');
console.log(bad?bad+' von '+n+' Differenz-Tests fehlgeschlagen':'alle '+n+' Differenz-Tests bestanden');process.exit(bad?1:0);
