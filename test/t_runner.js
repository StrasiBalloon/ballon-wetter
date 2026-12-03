// Runner-Durchläufe mit Mock-Daten, bis keine Daten mehr fehlen
const fs=require('fs'),path=require('path'),cp=require('child_process'),vm=require('vm');
globalThis.window=globalThis;vm.runInThisContext(fs.readFileSync('../core.js','utf8'));
const R=require('./mockroute.js'),C='/tmp/rcache';fs.rmSync(C,{recursive:true,force:true});
(async()=>{for(let round=1;round<=10;round++){const r=cp.spawnSync('node',['../runner.js',C],{encoding:'utf8',timeout:600000});
  if(r.status===0){console.log(r.stdout.slice(-2500));console.log('ok   Runner fertig nach',round,'Runden');process.exit(0)}
  if(r.status!==3){console.log('FAIL Runner Code',r.status,r.stdout.slice(-1500),r.stderr.slice(-1500));process.exit(1)}
  const miss=JSON.parse(fs.readFileSync(C+'/missing.json','utf8'));console.log('  Runde',round,'fehlend',miss.length);
  for(const m of miss){const p=await R.route('Firecrawl','firecrawl_scrape',{url:m.url,formats:['rawHtml']});fs.writeFileSync(path.join(C,m.file),JSON.stringify({rawHtml:p.payload.rawHtml}))}}
  console.log('FAIL zu viele Runden');process.exit(1)})();
