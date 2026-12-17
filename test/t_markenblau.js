/* D-11 (Entscheid David 17.12.2026): Markenblau #008bd2 bleibt für Logo, Flächen und Linien; Text und Flächen mit weisser Schrift (aktiver Reiter, Knöpfe,
   Schrittnummern, Links) nehmen #0072ad – Kontrast ≥ 4,5:1 (WCAG AA) hell; im Dunkelmodus eigene Werte, ebenfalls ≥ 4,5:1. Aufruf: node test/t_markenblau.js */
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..'),src=f=>fs.readFileSync(path.join(R,f),'utf8');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const lum=h=>{const v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4));return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]};
const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)},f2=v=>v.toFixed(2);
const H=src('index.html'),L=(H.match(/:root\{\/\* D-11[^}]*\}/)||[''])[0],D=(H.match(/@media\(prefers-color-scheme:dark\)\{:root\{--b1w:[^}]*\}/)||[''])[0],v=(s,k)=>(s.match(new RegExp('--'+k+':(#[0-9a-f]{6})'))||[])[1];
const b1w=v(L,'b1w'),acc=v(L,'acc'),b1t=v(L,'b1t'),dw=v(D,'b1w'),dacc=v(D,'acc'),dcard=v(D,'card');
ok(b1w==='#0072ad'&&acc==='#0072ad'&&b1t==='#0072ad'&&v(L,'b1')==='#008bd2','hell: Text/Knöpfe #0072ad, Markenblau --b1 #008bd2 bleibt für Flächen und Linien');
ok(cr(b1w,'#ffffff')>=4.5&&cr(b1w,v(L,'bg'))>=4.5,'hell: weiss auf #0072ad '+f2(cr(b1w,'#ffffff'))+':1, #0072ad auf Hintergrund '+f2(cr(b1w,v(L,'bg')))+':1 (vorher #008bd2: '+f2(cr('#008bd2','#ffffff'))+':1)');
ok(dw&&cr(dw,'#ffffff')>=4.5&&cr(dacc,dcard)>=4.5,'dunkel: weiss auf '+dw+' '+f2(cr(dw,'#ffffff'))+':1, Links '+dacc+' auf '+dcard+' '+f2(cr(dacc,dcard))+':1');
const W='var\\(--b1w,var\\(--b1\\)\\)';
ok(['nav button\\.on\\{background:','button\\.pri\\{background:','\\.stn\\{[^}]*background:','\\.top10 \\.rk\\{[^}]*background:','\\.pri,a\\.btn\\.pri\\{background:','\\.mf-badge\\{[^}]*background:'].every(r=>new RegExp(r+W).test(H)),'aktiver Reiter, Primärknöpfe, Schrittnummern, Rangnummern, Abzeichen mit --b1w');
ok(/--b1:#0072ad/.test(src('konto.css'))&&/--acc:#0072ad/.test(src('track.html'))&&!/var\(--b1,#008bd2\);color:#fff/.test(src('konto.js')+src('app.js')+src('far.js')+src('abo.html')),'Konto, Fahrt verfolgen, Pakete, eingebettete Knöpfe: dunkleres Blau mit weisser Schrift');
ok(/#008bd2/i.test(src('bm_logo.svg')+src('bm_mark.svg'))&&/header\{background:linear-gradient\(110deg,var\(--b2\) 0%,#00559b 45%,var\(--b1\) 100%\)/.test(H),'Logo und Kopf-Verlauf unverändert im Markenblau');
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Markenblau-Tests bestanden');process.exit(bad?1:0);
