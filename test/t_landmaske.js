// C-11: Land/Meer-Maske bis 72° N (Nordnorwegen, Lofoten), Inselregel dort, Skript tools/land.js (offline mit eigener Probe-Geometrie)
const fs=require('fs'),vm=require('vm'),path=require('path'),cp=require('child_process'),os=require('os');globalThis.window=globalThis;
const R=path.join(__dirname,'..')+'/';for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+f,'utf8'),{filename:f});
const FAR=globalThis.FAR;let fails=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++};
const j=JSON.parse(fs.readFileSync(R+'land.json','utf8'));FAR.setLand(j);
ok(j.lat0===34&&Math.abs(j.lat0+j.ny*j.d-72)<1e-9&&j.nx===920&&j.rle.length===j.ny,'Maske reicht von 34° N bis 72° N ('+j.nx+' × '+j.ny+')');
ok(FAR.isLand(47.02,7.66)===true&&FAR.isLand(54.5,4)===false&&FAR.isLand(47.6,9.4)===false,'Süden unverändert: Hasle Land, Nordsee Wasser, Bodensee Wasser');
ok(FAR.isLand(70.0,25.0)===true&&FAR.isLand(70.9,27.7)===true&&!FAR.smallIsle(70.9,27.7),'70° N: Finnmark ist Land und keine kleine Insel');
ok(FAR.isLand(71.0,18.0)===false&&FAR.isLand(71.5,22.0)===false&&FAR.isLand(71.5,31.0)===false,'71–71,5° N: Norwegisches Meer und Barentssee sind Wasser');
ok(FAR.isLand(67.9,13.0)===true&&FAR.smallIsle(67.9,13.0),'Lofoten (Moskenes, 67,9° N): Land, aber zu kleine Insel als Landeort');
ok(FAR.isLand(69.3,17.4)===true&&FAR.smallIsle(69.3,17.4)&&FAR.isLand(71.1,25.8)===true&&FAR.smallIsle(71.1,25.8),'Senja und Magerøya (Nordkap): zu kleine Inseln');
ok(FAR.isLand(67.85,20.2)===true&&!FAR.smallIsle(67.85,20.2),'Lappland (Kiruna): Festland');
ok(FAR.isLand(78.2,15.6)===null&&FAR.isLand(72.5,25)===null,'Spitzbergen und alles nördlich von 72° N: ausserhalb der Maske (keine Aussage)');
/* Skript: Probe-Geometrie (Rechteck 10–12° O, 70–71° N mit See 10,5–11° O, 70,4–70,6° N) */
const rect=(x0,y0,x1,y1)=>({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]]}});
const d=fs.mkdtempSync(path.join(os.tmpdir(),'land-'));fs.writeFileSync(d+'/l.json',JSON.stringify({features:[rect(10,70,12,71)]}));fs.writeFileSync(d+'/k.json',JSON.stringify({features:[rect(10.5,70.4,11,70.6)]}));
cp.execFileSync('node',[R+'tools/land.js','--land',d+'/l.json','--lakes',d+'/k.json','--out',d+'/o.json'],{stdio:'pipe'});const o=JSON.parse(fs.readFileSync(d+'/o.json','utf8'));FAR.setLand(o);
ok(o.ny===760&&o.nx===920&&FAR.isLand(70.2,11.5)===true&&FAR.isLand(70.5,10.7)===false&&FAR.isLand(70.5,11.5)===true&&FAR.isLand(69.9,11)===false&&FAR.isLand(71.1,11)===false,'tools/land.js: Rechteck Land, See ausgespart, ausserhalb Wasser');
let n=0;for(const s of o.rle)s.split(',').forEach((v,i)=>{if(i%2)n+=+v});ok(n===800-40,'tools/land.js: Zahl der Landzellen stimmt ('+n+' von 760 erwartet)');
fs.rmSync(d,{recursive:true,force:true});console.log(fails?fails+' Fehler':'alle Maske-Tests bestanden');process.exit(fails?1:0);
