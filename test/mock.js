// Synthetische Open-Meteo-Antworten aus der URL erzeugen. wind(lat,lon,zMSL,tHour)->{sp(km/h),dir(from)}
exports.make=function(wind,opt){opt=opt||{};
  return function(url){
    const u=new URL(url),P=k=>u.searchParams.get(k);
    if(u.pathname.includes('elevation')){return{elevation:P('latitude').split(',').map(()=>500)}}
    if(!P('hourly')&&P('daily')==='temperature_2m_max'){const la=P('latitude').split(','),lo=P('longitude').split(',');const r=la.map((x,i)=>({latitude:+x,longitude:+lo[i],elevation:opt.elev?opt.elev(+x,+lo[i]):500,daily:{time:['2026-11-30'],temperature_2m_max:[5]}}));return r.length===1?r[0]:r}
    const la=P('latitude').split(',').map(Number),lo=P('longitude').split(',').map(Number),vars=(P('hourly')||'temperature_2m').split(','),days=+P('forecast_days')||3,nh=days*24;
    const t0=Date.UTC(2026,10,30,0),local=P('timezone')!=='GMT',off=local?3600:0;
    const iso=ms=>new Date(ms+off*1000).toISOString().slice(0,16);
    const out=la.map((lat,i)=>{const lon=lo[i],elev=opt.elev?opt.elev(lat,lon):500,h={time:[]};
      for(let k=0;k<nh;k++)h.time.push(iso(t0-(local?3600e3:0)+k*3600e3));
      for(const v of vars){h[v]=[];let m;
        for(let k=0;k<nh;k++){let val=null;
          if((m=v.match(/^wind_(speed|direction)_(\d+)m$/))){const w=wind(lat,lon,elev+ +m[2],k);val=m[1]==='speed'?w.sp:w.dir}
          else if((m=v.match(/^(wind_speed|wind_direction|geopotential_height|cloud_cover|relative_humidity)_(\d+)hPa$/))){const p=+m[2],z=44330*(1-Math.pow(p/1013.25,0.1903));
            if(opt.noLevels&&opt.noLevels.includes(p))val=null;else if(m[1]==='geopotential_height')val=z;else if(m[1]==='cloud_cover')val=z>2000&&z<3000?60:0;else if(m[1]==='relative_humidity')val=opt.rh?opt.rh(lat,lon,z,k):50;else{const w=wind(lat,lon,z,k);val=m[1]==='wind_speed'?w.sp:w.dir}}
          else if((m=v.match(/^temperature_(\d+)hPa$/))){const z=44330*(1-Math.pow(+m[1]/1013.25,0.1903));val=15-6.5*z/1000}
          else if((m=v.match(/^temperature_(\d+)m$/))&&m[1]!=='2')val=4;
          else if(v==='wind_gusts_10m')val=wind(lat,lon,elev+10,k).sp*1.5;
          else if(v==='temperature_2m')val=5;else if(v==='dew_point_2m')val=opt.td!=null?opt.td:1;else if(v==='relative_humidity_2m')val=opt.rh0!=null?opt.rh0:70;
          else if(v==='visibility')val=opt.vis!=null?opt.vis:20000;else if(v==='freezing_level_height')val=1800;else if(v==='precipitation')val=0;else val=0;
          h[v].push(val)}}
      const o={latitude:lat,longitude:lon,elevation:elev,utc_offset_seconds:off,hourly:h};
      if(P('daily')){o.daily={time:[],sunrise:[],sunset:[]};for(let d=0;d<days;d++){const dt=new Date(t0+d*864e5).toISOString().slice(0,10);o.daily.time.push(dt);o.daily.sunrise.push(dt+'T07:52');o.daily.sunset.push(dt+'T16:43')}}
      return o});
    return out.length===1?out[0]:out;
  }};
