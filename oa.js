/* OpenAir v2 (Naviter / openAIP) Parser + Kategorien. Wird von der Seite und vom Build-Skript benutzt. */
(function(root){
  'use strict';
  const R=Math.PI/180;
  /* D:M:S oder D:M.m (G-25) */
  function coord(s){
    const m=s.match(/(\d+):(\d+(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?\s*([NS])\s+(\d+):(\d+(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?\s*([EW])/i);
    if(!m)return null;
    let la=+m[1]+m[2]/60+(+m[3]||0)/3600,lo=+m[5]+m[6]/60+(+m[7]||0)/3600;
    if(/s/i.test(m[4]))la=-la;if(/w/i.test(m[8]))lo=-lo;return[lo,la];
  }
  /* Grenze lesen. FL: v = Normatmosphäre (FL·30,48 m) und fl:true – das Kennzeichen bleibt in den Daten (Zone.fl, Bitmaske 1 = Untergrenze, 2 = Obergrenze),
     die App rechnet die Flugfläche über den Modelldruck in die echte Höhe um (core.js zLim, C-01). */
  function alt(s){
    s=(s||'').toUpperCase().trim();
    if(/^(GND|SFC)/.test(s))return{v:0,agl:true};
    if(/UNL/.test(s))return{v:99999,agl:false};
    let m=s.match(/FL\s*(\d+)/);if(m)return{v:+m[1]*30.48,agl:false,fl:true};
    m=s.match(/(\d+(?:\.\d+)?)\s*(FT|F|M)?\s*(AGL|AMSL|MSL|GND)?/);
    if(!m)return{v:0,agl:false};
    const unit=m[2]||'FT',ag=/AGL|GND/.test(m[3]||'');
    return{v:unit==='M'?+m[1]:+m[1]*0.3048,agl:ag};
  }
  function parse(txt){
    /* G-25: Bögen und Kreise (DA, DB, DC, V X=/D=) und unlesbare Punkte werden nicht erfunden, aber gemeldet: out.warn = [{n, ty, was, drop}].
       drop = Zone hat weniger als 3 echte Punkte und fehlt; sonst ist sie mit ihren echten Punkten drin und als unvollständig markiert (inc:1). */
    const out=[],warn=[];let cur=null;
    const flush=()=>{if(cur){const was=Object.keys(cur.uns||{});if(cur.pts.length>=3){if(was.length)cur.inc=1;out.push(cur)}
      if(was.length||cur.pts.length<3)warn.push({n:cur.n,ty:cur.ty,was,drop:cur.pts.length<3});delete cur.uns}cur=null};
    const un=k=>{cur.uns=cur.uns||{};cur.uns[k]=(cur.uns[k]||0)+1};
    for(let line of txt.split(/\r?\n/)){
      line=line.trim();if(!line||line[0]==='*')continue;
      const c=line.slice(0,2),r=line.slice(3).trim();
      if(c==='AC'){flush();cur={cl:r,ty:'',n:'',f:0,c:99999,fa:false,ca:false,ff:false,cf:false,pts:[]}}
      else if(!cur)continue;
      else if(c==='AY')cur.ty=r.toUpperCase();
      else if(c==='AN')cur.n=r;
      else if(c==='AL'){const a=alt(r);cur.f=a.v;cur.fa=a.agl;cur.ff=!!a.fl}
      else if(c==='AH'){const a=alt(r);cur.c=a.v;cur.ca=a.agl;cur.cf=!!a.fl}
      else if(c==='DP'){const p=coord(r);if(p)cur.pts.push(p);else un('Punkt unlesbar')}
      else if(c==='DA'||c==='DB')un('Bogen');
      else if(c==='DC')un('Kreis');
      else if(c==='DY')un('Linie (DY)');
      else if(c==='AF')cur.fq=r;
      else if(c==='AG')cur.st=r;
    }
    flush();out.warn=warn;return out;
  }
  /* kurze Meldung für die Anzeige (deutsch; Übersetzung über i18n) */
  const warnTxt=w=>!w||!w.length?'':w.filter(x=>x.drop).length+' Zonen nicht übernommen und '+w.filter(x=>!x.drop).length+' unvollständig (Bögen/Kreise werden nicht gelesen): '+w.slice(0,8).map(x=>x.n).join(', ')+(w.length>8?' …':'');
  const MIL=/MALPENSA|LINATE|ORIO AL SERIO|BERGAMO/i;
  function category(z){
    const t=z.ty,c=z.cl;
    if(t==='P')return'P';
    if((t==='CTR'||t==='ATZ')&&MIL.test(z.n))return'MIL';
    if(c==='A'&&(t==='TMA'||t==='CTA'||t==='CTR'||t==='AWY'))return'A';
    if(t==='CTR'||t==='ATZ')return(c==='G'?null:'CTR');
    if(t==='TMA'||t==='CTA'||t==='AWY')return(c==='E'?'E':(c==='C'||c==='D'?'TMA':null));
    if(t==='R'||t==='TSA'||t==='TRA')return'R';
    if(t==='MATZ')return'MATZ';
    if(t==='Q')return'Q';
    return null;
  }
  /* Auf Kartengebiet und Höhenlimit zuschneiden, Koordinaten runden */
  function compact(zs,bb,maxF){
    const res=[];
    for(const z of zs){
      const cat=category(z);if(!cat)continue;
      if(z.f-(z.ff?700:0)>=maxF&&!z.fa)continue;/* FL-Untergrenze kann bis ≈ 600 m tiefer liegen (C-01) */
      let a=90,b=-90,c=180,d=-180;
      for(const p of z.pts){a=Math.min(a,p[1]);b=Math.max(b,p[1]);c=Math.min(c,p[0]);d=Math.max(d,p[0])}
      if(b<bb[0]||a>bb[1]||d<bb[2]||c>bb[3])continue;
      const pts=[];let last=null;
      for(const p of z.pts){const q=[+p[0].toFixed(3),+p[1].toFixed(3)];if(!last||q[0]!==last[0]||q[1]!==last[1]){pts.push(q);last=q}}
      if(pts.length<3)continue;
      const o={n:z.n,cl:z.cl,ty:z.ty,k:cat,f:Math.round(z.f),c:Math.round(z.c),fa:z.fa?1:0,ca:z.ca?1:0,fl:(z.ff?1:0)|(z.cf?2:0),b:[+a.toFixed(3),+b.toFixed(3),+c.toFixed(3),+d.toFixed(3)],pts};
      if(z.cc)o.cc=z.cc;if(z.fq)o.fq=z.fq;if(z.st)o.st=z.st;if(z.inc)o.inc=1;res.push(o);
    }
    return res;
  }
  const api={parse,category,compact,warnTxt};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OA=api;
})(typeof window!=='undefined'?window:globalThis);
