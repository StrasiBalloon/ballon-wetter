/* DABS (Daily Airspace Bulletin Switzerland) aus dem Text der PDF (pdftotext -layout) in dabs.json umwandeln.
   Aufruf: node tools/dabs.js <text-datei> <YYYY-MM-DD> <version> > dabs.json
   Eine Meldung steht in Spalten über eine oder mehrere Zeilen, zum Beispiel
     LSD12        0700 - 1100   GND   3000m / 9850ft   470140N 0085126E   3.6KM / 2.0NM   D-AREA LSD12 SIHLTAL ACT.
     W0319/26     1200 - 2100
   Die Zeile mit Grenzen, Mittelpunkt und Radius ist der Anker; Kennung (Gebiet, Schiessnummer, NOTAM) und weitere Zeitfenster stehen links davon,
   auch in den Zeilen darunter. Je Zeitfenster entsteht ein Eintrag.
   voll: true nur, wenn jede Meldung des Blattes gelesen wurde. Nur dann darf die App ein nicht genanntes Sperrgebiet als «nicht aktiv» werten. */
const fs=require('fs');
const LIM='(GND|SFC|UNL|REF\\s?AIP|FL\\s?\\d{2,3}|\\d+\\s?m\\s?/\\s?\\d+\\s?ft(?:\\s?(?:AMSL|AGL))?|\\d+\\s?ft(?:\\s?(?:AMSL|AGL))?)';
const ANK=new RegExp('(?:^|\\s)'+LIM+'\\s+'+LIM+'\\s+(\\d{6})N\\s+(\\d{7})E\\s+([\\d.]+)\\s?KM(?:\\s*/\\s*[\\d.]+\\s?NM)?');
const ZEIT=/(?:^|\s)(\d{4})\s*-\s*(\d{4})(?=\s|$)/g,NOT=/\b([A-Z]\d{4}\/\d{2})\b/,GEB=/(?:^|\s|!)(?:LS)?-?([RD])-?((?:GS)?\d+[A-Z]?)(?=\s|$)/;
const KOPF=/^\s*(?:Firings?\s*\/|Activities not shown|For detailed information|Page \d|Firing-Nr|AIP-Area|D-\/R-Area|NOTAM-Nr|Validity|UTC\b|DABS Date|skyguide|KOSIF|Postfach|CH-8602)/i;
function lim(s){s=s.replace(/\s/g,'').toUpperCase();if(s==='REFAIP')return{m:null,ref:1};if(s==='GND'||s==='SFC')return{m:0,agl:true};if(s==='UNL')return{m:99999};
  let m=/^FL(\d+)/.exec(s);if(m)return{m:Math.round(+m[1]*30.48),fl:+m[1]};m=/^(\d+)M\//.exec(s);if(m)return{m:+m[1],agl:/AGL/.test(s)};m=/^(\d+)FT/.exec(s);if(m)return{m:Math.round(+m[1]*0.3048),agl:/AGL/.test(s)};return{m:0}}
const dms=(s,d)=>+s.slice(0,d)+ +s.slice(d,d+2)/60+ +s.slice(d+2,d+4)/3600;
/* Gebiet auf die Schreibweise der Luftraumdaten: R-39A, LS-R39A, LSR39A → LSR39A; RGS2 → LSRGS2 */
const gebiet=s=>{const m=GEB.exec(s)||/\bLS-?([RD])-?((?:GS)?\d+[A-Z]?)\b/.exec(s);return m?'LS'+m[1]+m[2]:null};
/* Umriss, wenn die Meldung ihn nennt («WI AREA: 470308N0075043E 470448N0075043E …») */
function umriss(t){const p=[];for(const m of t.matchAll(/(\d{6})N\s?(\d{7})E/g))p.push([+dms(m[2],3).toFixed(4),+dms(m[1],2).toFixed(4)]);return p.length>=3&&!/RADIUS/.test(t)?p:null}
function lesen(txt,date){
  const Z=txt.replace(/\r/g,'').replace(/\f/g,'\n').split('\n'),R=[];
  for(let i=0;i<Z.length;i++){const m=ANK.exec(Z[i]);if(m){const s=m.index+(/^\s/.test(m[0])?1:0);R.push({i,m,links:Z[i].slice(0,s),sp:s,tx:Z[i].slice(m.index+m[0].length),ts:m.index+m[0].length})}}
  /* Textspalte: dort beginnt der Text der Meldung; Fortsetzungszeilen daran ausrichten */
  const out=[];let offen=0;
  R.forEach((r,k)=>{const lead=r.tx.length-r.tx.trimStart().length,tcol=r.ts+lead;let L=[r.links],T=[r.tx.trim()];
    /* Zeilen darüber: nur direkt anschliessend (keine Leerzeile) und nur, wenn die Ankerzeile selbst keine Zeit oder Kennung trägt */
    if(!(NOT.test(r.links)||GEB.test(r.links))||!/\d{4}\s*-\s*\d{4}/.test(r.links))for(let j=r.i-1;j>(k?R[k-1].i:-1)&&Z[j].trim()&&!KOPF.test(Z[j]);j--){if(Z[j].slice(0,r.sp).trim())L.unshift(Z[j].slice(0,r.sp))}
    const bis=k+1<R.length?R[k+1].i:Z.length;let leer=0;
    for(let j=r.i+1;j<bis;j++){if(!Z[j].trim()){leer++;if(leer>1)break;continue}if(KOPF.test(Z[j]))break;const li=Z[j].slice(0,r.sp),re=Z[j].slice(Math.max(0,tcol-3));
      if(leer&&li.trim())break;/* neuer Absatz mit Kennung gehört zur nächsten Meldung */
      if(li.trim())L.push(li);if(re.trim())T.push(re.trim())}
    const left=L.join(' \n '),nt=(NOT.exec(left)||[])[1]||null,a=gebiet(left.replace(/[A-Z]\d{4}\/\d{2}/g,' '))||(/\b[RD]-AREA\b/.test(T.join(' '))&&!/TEMPO/.test(T.join(' '))?gebiet(T.join(' ')):null);
    const fir=(/(?:^|\s)(\d{4})(?=\s|$)/.exec(left.replace(ZEIT,' ').replace(/[A-Z]\d{4}\/\d{2}/g,' '))||[])[1]||null;
    const W=[...left.matchAll(ZEIT)].map(x=>[x[1],x[2]]).filter(w=>w.every(q=>+q.slice(0,2)<=24&&+q.slice(2)<60)),id=nt||a||fir;
    if(!W.length||!id){offen++;return}
    const text=T.join(' ').replace(/\s*!\s*/g,' ').replace(/\s+/g,' ').trim(),um=umriss(text),seen=new Set();
    for(const w of W){if(seen.has(w.join()))continue;seen.add(w.join());
      const t=(hhmm,end)=>{let d=Date.parse(date+'T00:00:00Z')+(+hhmm.slice(0,2)*60+ +hhmm.slice(2))*60000;if(end&&hhmm==='2359')d+=60000;return d},f=t(w[0]);let e=t(w[1],true);if(e<f)e+=864e5;
      const o={id,from:new Date(f).toISOString(),to:new Date(e).toISOString(),lo:lim(r.m[1]),hi:lim(r.m[2]),lat:+dms(r.m[3],2).toFixed(4),lon:+dms(r.m[4],3).toFixed(4),r:+r.m[5],txt:text.slice(0,240)};
      if(a)o.a=a;if(fir&&!a)o.fir=fir;if(um)o.p=um;if(/DEACTIVATED|\bDEACT\b|NOT ACT/.test(text))o.aus=1;out.push(o)}});
  /* Selbstprüfung: jede Tabellenzeile mit Mittelpunkt muss ein Anker sein, jede NOTAM-Nummer der linken Spalte und jedes Gebiet gelesen, und das Blatt muss ein DABS sein */
  const mp=Z.filter(z=>/\d{6}N\s+\d{7}E\s+[\d.]+\s?KM/.test(z)).length,sp=R.length?Math.min(...R.map(r=>r.sp)):40,ids=new Set(out.map(o=>o.id)),fehlt=new Set();
  for(const z of Z){const li=z.slice(0,Math.min(sp,40));const n=/^\s*!?\s*([A-Z]\d{4}\/\d{2})\b/.exec(li);if(n&&!ids.has(n[1]))fehlt.add(n[1]);const g=/^\s*!?\s*((?:LS-?)?[RD]-?(?:GS)?\d+[A-Z]?)(?=\s|$)/.exec(li);if(g&&!out.some(o=>o.a===gebiet(g[1])))fehlt.add(g[1])}
  const blatt=/Covering\s+Radius/i.test(txt)&&/Validity/i.test(txt)&&(out.length>0||/^\s*None\s*$/m.test(txt)||/\bNone\b/.test(txt));
  {let zf=0;for(const z of Z){if(KOPF.test(z))continue;zf+=[...z.slice(0,sp).matchAll(ZEIT)].length}offen+=Math.max(0,zf-out.length)}
  offen+=Math.max(0,mp-R.length)+fehlt.size;return{items:out,offen,voll:blatt&&offen===0}}
const parse=(txt,date)=>lesen(txt,date).items;
if(require.main===module){const[,,f,date,ver]=process.argv,r=lesen(fs.readFileSync(f,'utf8'),date);
  process.stdout.write(JSON.stringify({stand:new Date().toISOString(),date,version:+ver||null,quelle:'DABS (skyguide), Textteil – nicht amtlich ausgewertet',f:2,voll:r.voll,offen:r.offen,items:r.items}))}
module.exports={parse,lesen};
