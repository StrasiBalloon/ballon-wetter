/* DABS (Daily Airspace Bulletin Switzerland) aus dem Text der PDF (pdftotext -layout) in dabs.json umwandeln.
   Aufruf: node tools/dabs.js <text-datei> <YYYY-MM-DD> <version> > dabs.json
   Erkannt werden Zeilen wie
   W3449/25 0712 - 1606 GND 650m / 2150ft 471026N 0092955E 6.1KM / 3.3NM UNMANNED ACFT ACT ...
   W4058/25 0000 - 2359 FL130 FL150 464500N 0080800E 181.5KM / 98.1NM MIL ON: ...                     */
const fs=require('fs');
const LIM='(GND|SFC|UNL|FL\\s?\\d{2,3}|\\d+\\s?m\\s?/\\s?\\d+\\s?ft(?:\\s?AGL)?|\\d+\\s?ft(?:\\s?(?:AMSL|AGL))?)';
const RE=new RegExp('(?:^|\\s)!?\\s*([A-Z]\\d{4}/\\d{2})\\s+(\\d{4})\\s*-\\s*(\\d{4})\\s+'+LIM+'\\s+'+LIM+'\\s+(\\d{6})N\\s+(\\d{7})E\\s+([\\d.]+)\\s?KM','g');
function lim(s){s=s.replace(/\s/g,'').toUpperCase();if(s==='GND'||s==='SFC')return{m:0,agl:true};if(s==='UNL')return{m:99999};
  let m=/^FL(\d+)/.exec(s);if(m)return{m:Math.round(+m[1]*30.48),fl:+m[1]};m=/^(\d+)M\//.exec(s);if(m)return{m:+m[1],agl:/AGL/.test(s)};m=/^(\d+)FT/.exec(s);if(m)return{m:Math.round(+m[1]*0.3048),agl:/AGL/.test(s)};return{m:0}}
const dms=(s,d)=>+s.slice(0,d)+ +s.slice(d,d+2)/60+ +s.slice(d+2,d+4)/3600;
function parse(txt,date){const out=[],seen=new Set();const flat=txt.replace(/\r/g,'');let m;RE.lastIndex=0;
  while((m=RE.exec(flat))){const id=m[1];if(seen.has(id+m[2]))continue;seen.add(id+m[2]);
    const rest=flat.slice(RE.lastIndex,RE.lastIndex+400).replace(/^\s*\/\s*[\d.]+\s?NM/,'').split(/\n\s*\n|(?:^|\s)!?\s*[A-Z]\d{4}\/\d{2}\s+\d{4}\s*-/)[0].replace(/\s+/g,' ').trim();
    const t=(hhmm,end)=>{let d=new Date(date+'T'+hhmm.slice(0,2)+':'+hhmm.slice(2)+':00Z').getTime();if(end&&hhmm==='2359')d+=60000;return new Date(d).toISOString()};
    let from=t(m[2]),to=t(m[3],true);if(to<from)to=new Date(Date.parse(to)+864e5).toISOString();
    out.push({id,from,to,lo:lim(m[4]),hi:lim(m[5]),lat:+dms(m[6],2).toFixed(4),lon:+dms(m[7],3).toFixed(4),r:+m[8],txt:rest.slice(0,240)})}
  return out}
if(require.main===module){const[,,f,date,ver]=process.argv;const items=parse(fs.readFileSync(f,'utf8'),date);
  process.stdout.write(JSON.stringify({stand:new Date().toISOString(),date,version:+ver||null,quelle:'DABS (skyguide), Textteil – nicht amtlich ausgewertet',items}))}
module.exports={parse};
