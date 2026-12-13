/* E4: gemeinsame Modell-Abdeckung (B.MODCOV/B.modelCovers): Regionalmodelle nur im Gebiet, sonst globale Modelle; Region nimmt ICON global, wenn
   weder ICON-D2 noch ICON-EU den Platz abdecken; Hasle unverändert. Aufruf: node test/t_models.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
vm.runInThisContext(fs.readFileSync(R+'/core.js','utf8'),{filename:'core.js'});const B=globalThis.B;
const box=(la,lo)=>[la-0.5,la+0.5,lo-0.75,lo+0.75];
ok(B.modelCovers('icon_d2',box(47.0,7.66))&&B.modelCovers('icon_eu',box(47.0,7.66)),'Hasle: ICON-D2 und ICON-EU decken ab');
ok(!B.modelCovers('icon_d2',box(39.74,-104.99))&&!B.modelCovers('icon_eu',box(39.74,-104.99))&&B.modelCovers('ecmwf_ifs025',box(39.74,-104.99))&&B.modelCovers('gfs_seamless',box(39.74,-104.99)),'Denver: nur globale Modelle');
ok(!B.modelCovers('icon_d2',box(-33.9,151.2))&&B.modelCovers('icon_global',box(-33.9,151.2)),'Sydney: kein ICON-D2, ICON global');
ok(!B.modelCovers('icon_eu',box(70.6,25.8)),'Nordkap (70,6° N): ICON-EU deckt das Windfeld nicht ganz ab');
/* Region (app.js modelsAt) */
const src=fs.readFileSync(R+'/app.js','utf8'),m=src.match(/const MODELS=\[[^\n]*\];/)[0],f=src.match(/const MODG=[^\n]*\n(function modelsAt[^\n]*)/);
const ctx={B};vm.createContext(ctx);vm.runInContext(m.replace('const MODELS','var MODELS')+';var MODG=["icon_global","ICON global","#18864b"];'+f[1],ctx);
const ids=g=>ctx.modelsAt(g).map(x=>x[0]).join(',');
ok(ids({lat:47.0,lon:7.66})===ctx.MODELS.map(x=>x[0]).join(','),'Region Hasle: Modellliste unverändert ('+ids({lat:47.0,lon:7.66})+')');
ok(ids({lat:39.74,lon:-104.99})==='icon_global,ecmwf_ifs025,gfs_seamless,mb','Region Denver: '+ids({lat:39.74,lon:-104.99}));
ok(/B\.MODCOV\.icon_d2/.test(fs.readFileSync(R+'/wxmap.js','utf8')),'Wetterkarte nimmt dieselbe Tabelle');
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Modell-Abdeckungstests bestanden');process.exit(bad?1:0);
