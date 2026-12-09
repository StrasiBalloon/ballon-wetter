// Hinweistext der Grafiken per Antippen (Block am Ende von app.js, ausserhalb der Hauptfunktion):
// Antippen eines Diagramm-Elements mit <title> darf keinen Fehler werfen und muss den Text maskiert anzeigen.
const fs=require('fs'),path=require('path'),vm=require('vm');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}else console.log('ok  ',m)};
const src=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const a=src.indexOf("(function(){if(typeof document==='undefined'||!document.body"),b=src.indexOf('})();',a);
ok(a>0&&b>a,'Tooltip-Block in app.js gefunden');
const h={},tip={style:{},hidden:true,innerHTML:'',getBoundingClientRect:()=>({width:200,height:60})};
const sb={innerWidth:800,innerHeight:600,document:{body:{appendChild(){}},createElement:()=>tip,addEventListener:(t,f)=>{(h[t]=h[t]||[]).push(f)}}};
sb.window=sb;
vm.runInNewContext(src.slice(a,b+5),sb);
const rect={closest:s=>/svg\.chart/.test(s)?{querySelector:()=>({textContent:'Wind <12 km/h & "Böen"'})}:null};
let err=null;try{h.click.forEach(f=>f({target:rect,clientX:10,clientY:10}))}catch(e){err=e}
ok(!err,'Antippen eines Diagramm-Elements ohne Fehler'+(err?' ('+err.message+')':''));
ok(tip.hidden===false&&tip.innerHTML==='Wind &lt;12 km/h &amp; &quot;Böen&quot;','Hinweistext wird maskiert angezeigt');
h.click.forEach(f=>f({target:{closest:()=>null},clientX:1,clientY:1}));
ok(tip.hidden===true,'Antippen daneben schliesst den Hinweis');
console.log(fail?fail+' Fehler':'alle Tooltip-Tests bestanden');process.exit(fail?1:0);
