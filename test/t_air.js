global.window=globalThis;const fs=require('fs');eval(fs.readFileSync(require('path').join(__dirname,'..','core.js'),'utf8'));const B=window.B;
const t0=Date.UTC(2026,11,9,0),T=[],n=48;for(let i=0;i<n;i++)T.push(t0/1000+i*3600);
const up=T.map((_,i)=>{const h=i%24;return h>=10&&h<=15?1.6:0.3}),ts=T.map((_,i)=>i%24===15?45:5);
const j={metadata:{},data_1h:{time:T,boundarylayerheight:up.map(x=>x>1?1500:300),convectiveupdraftvelocity:up,thunderstorm_probability:ts,cape:T.map(()=>800),liftedindex:T.map(()=>-2),convectivecloudbase_pressure:T.map(()=>820),convectivecloudtop_pressure:T.map(()=>500),freezinglevelheight:T.map(()=>2800)}};
const A=B.mbAirParse(j),D=B.airDay(A,t0,t0+864e5,t0+7*36e5,t0+16*36e5);console.log(JSON.stringify(D));
const ok=D.thOn===t0+10*36e5&&D.thOff===t0+16*36e5&&D.ts===45&&D.ccb>1600&&D.ccb<1800&&D.fl===2800;console.log(ok?'ok Luftschichtung':'FAIL');process.exit(ok?0:1)
