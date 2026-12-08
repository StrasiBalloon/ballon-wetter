/* Balloon Manager – weitere Szenerien für den Ladebalken: Orte, an denen Blaser fährt, und grosse Ballonfestivals.
   Jede Szene: sky = Himmel, l = Landschaftsschichten im Kasten 0–100 × 0–40 (werden in die Breite gezogen), x = Zutaten im selben Kasten,
   h() = Gebäude, Bäume, Boote usw. als kleine Bilder in echter Proportion (werden nicht verzerrt), ink = Farbe der Fahrspur, night = Nachtszene.
   net.js mischt diese Szenen zu den Grundlandschaften und wählt bei jedem Laden eine. */
(function(){
'use strict';
const R=(a,b)=>a+Math.random()*(b-a),J=(x,d)=>(x+R(-(d||3),d||3)).toFixed(1);
/* kleines Bild in echter Proportion: l = Lage in % der Breite, b = Abstand vom unteren Rand in px, w/h = Grösse in px */
const O=(l,b,w,h,vb,inner,extra)=>'<svg class="bfobj" style="left:'+l+'%;bottom:'+b+'px;width:'+w+'px;height:'+h+'px;margin-left:-'+(w/2).toFixed(1)+'px'+(extra||'')+'" viewBox="'+vb+'" aria-hidden="true">'+inner+'</svg>';
/* fremder Ballon am Himmel (Festivals) */
const PAL=[['#e23b2e','#ffd23f'],['#1f9d55','#fff'],['#6b3fa0','#ffd23f'],['#f28c1e','#1b4e9b'],['#d8342b','#fff'],['#0a78c2','#f2b01e'],['#ff5fa2','#fff'],['#2a2a2a','#ffd23f'],['#00a3a3','#fff'],['#8a2be2','#7fff7f']];
const OB=(l,t,s,o)=>{const c=PAL[Math.floor(Math.random()*PAL.length)];return'<svg class="bfobj" style="left:'+l+'%;top:'+t+'px;width:'+s+'px;height:'+(s*1.4).toFixed(1)+'px;margin-left:-'+(s/2).toFixed(1)+'px;opacity:'+(o||.9)+'" viewBox="0 0 18 25" aria-hidden="true"><path d="M9 1c4.300 0 7.500 3.200 7.500 7.100 0 3.600-2.800 6.100-4.800 8.500H6.300C4.300 14.200 1.500 11.700 1.500 8.100 1.500 4.200 4.700 1 9 1z" fill="'+c[0]+'"/><path d="M9 1c1.600 0 2.800 3.200 2.800 7.100 0 3.600-1 6.100-1.800 8.500H8C7.200 14.200 6.200 11.700 6.200 8.100 6.200 4.200 7.400 1 9 1z" fill="'+c[1]+'"/><rect x="7.200" y="19" width="3.600" height="2.800" rx=".5" fill="#7a5230"/></svg>'};
const fleet=(n,o)=>{let s='';for(let k=0;k<n;k++)s+=OB(J((k+.5)*100/n,4),R(2,24).toFixed(0),R(7,13),o);return s};
/* Landschaftsschichten */
const wave=(y,a,ph,f)=>{f=f||1;let d='M0 '+(y+a*Math.sin(ph)).toFixed(2);for(let i=1;i<=40;i++){const x=i*2.5;d+=' L'+x+' '+(y+a*Math.sin(ph+x*.11*f)+a*.4*Math.sin(ph*1.7+x*.31*f)).toFixed(2)}return d+' V40 H0z'};
const mtn=(y,pk)=>{let d='M0 '+y;for(const p of pk)d+=' L'+p[0]+' '+p[1];return d+' L100 '+y+' V40 H0z'};
const snow=pk=>pk.filter(p=>p[2]).map(p=>{const x=p[0],y=p[1],s=p[2];return'M'+(x-s*.9)+' '+(y+s*1.3)+' L'+x+' '+y+' L'+(x+s*.9)+' '+(y+s*1.3)+' L'+(x+s*.3)+' '+(y+s*1.05)+' L'+x+' '+(y+s*1.35)+' L'+(x-s*.35)+' '+(y+s)+'z'}).join(' ');
const sea=y=>'M0 '+y+' H100 V40 H0z';
const ALPS=[[6,22],[11,25],[17,14,2.4],[22,19],[27,12,2.6],[32,18],[37,15,2],[43,21],[49,13,2.4],[54,19],[60,10,2.8],[66,17],[71,14,2.2],[77,20],[83,13,2.4],[89,19],[95,16,1.8]];
const rows=(y0,y1,n,c,o)=>{let s='';for(let i=0;i<n;i++){const y=y0+(y1-y0)*i/(n-1);s+='M0 '+y.toFixed(2)+'H100'}return'<path d="'+s+'" stroke="'+c+'" stroke-width=".55" opacity="'+(o||.7)+'"/>'};
const blobs=(n,y0,y1,r,c,o)=>{let s='';for(let i=0;i<n;i++){const x=(i*37.7+11)%100,y=y0+((i*13.3)%10)/10*(y1-y0);s+='<ellipse cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="'+(r*.32).toFixed(2)+'" ry="'+r+'" fill="'+c+'" opacity="'+(o||1)+'"/>'}return s};
const waves=(y,c)=>'<path d="M4 '+(y+1.2)+'h18M30 '+(y+2.6)+'h26M62 '+(y+1.6)+'h22M12 '+(y+4)+'h30M70 '+(y+4.4)+'h24" stroke="'+(c||'#d7ecfb')+'" stroke-width=".35" opacity=".75"/>';
/* ---------- Bilder in echter Proportion ---------- */
const P={
  chCross:(x,y,s)=>'<rect x="'+x+'" y="'+y+'" width="'+s+'" height="'+s+'" fill="#e0262b"/><path d="M'+(x+s/2)+' '+(y+s*.2)+'v'+(s*.6)+'M'+(x+s*.2)+' '+(y+s/2)+'h'+(s*.6)+'" stroke="#fff" stroke-width="'+(s*.19)+'"/>',
  fir:c=>'<path d="M5 0 L9 9 H6.500 L10 15 H0 L3.500 9 H1z" fill="'+(c||'#2c5c3c')+'"/><rect x="4.300" y="15" width="1.400" height="2.500" fill="#5a3a22"/>',
  palm:()=>'<path d="M10 30 C10.500 22 9 14 11 8" stroke="#7a5a3a" stroke-width="1.500" fill="none"/><path d="M11 8 C6 5 2 7 0 10 C4 8 7 8 11 8 C8 3 4 2 2 1 C6 2 9 4 11 8 C12 3 16 1 20 2 C16 3 13 5 11 8 C15 6 19 7 22 10 C18 8 14 8 11 8z" fill="#2f8a43"/>',
  chalet:()=>'<path d="M0.500 7.500 L14 1 L27.500 7.500 L26 8.200 L2 8.200z" fill="#5c3a20"/><path d="M14 1 L27.500 7.500" stroke="#3f2614" stroke-width=".5"/>'+
    '<rect x="4" y="8.200" width="20" height="5.600" fill="#9a6338"/><path d="M4 9.600h20M4 11h20M4 12.400h20" stroke="#7a4b28" stroke-width=".25"/><rect x="4" y="13.800" width="20" height="2.700" fill="#b9b2a4"/><path d="M6 14.600h2M10 15.500h3M15 14.700h2.500M19.500 15.600h2.500" stroke="#8f887b" stroke-width=".35"/>'+
    '<g fill="#fff"><rect x="6" y="9" width="2.800" height="2.400"/><rect x="12.600" y="9" width="2.800" height="2.400"/><rect x="19.200" y="9" width="2.800" height="2.400"/></g><g fill="#5a7898"><rect x="6.400" y="9.400" width="2" height="1.600"/><rect x="13" y="9.400" width="2" height="1.600"/><rect x="19.600" y="9.400" width="2" height="1.600"/></g>'+
    '<rect x="3.500" y="11.700" width="21" height=".8" fill="#6e4426"/><g fill="#e0262b"><circle cx="5.500" cy="11.400" r=".55"/><circle cx="7" cy="11.300" r=".55"/><circle cx="8.500" cy="11.400" r=".55"/><circle cx="12.300" cy="11.400" r=".55"/><circle cx="13.800" cy="11.300" r=".55"/><circle cx="15.300" cy="11.400" r=".55"/><circle cx="19" cy="11.400" r=".55"/><circle cx="20.500" cy="11.300" r=".55"/><circle cx="22" cy="11.400" r=".55"/></g>'+
    '<rect x="12.700" y="13.800" width="2.600" height="2.700" fill="#5c3a20"/><path d="M10.500 4.500 h7 M12 6 h4" stroke="#7a4b28" stroke-width=".4"/>',
  farm:()=>'<path d="M0.500 13 L8 3.500 L32 3.500 L39.500 13 L37.500 13.600 L2.500 13.600z" fill="#6e4426"/><path d="M8 3.500 L32 3.500 L30.500 5 H9.500z" fill="#5a361e"/>'+
    '<path d="M5 13.600 H35 V21.500 H5z" fill="#b07a45"/><path d="M5 13.600 H35 V14.400 H5z" fill="#7a4e2a"/><path d="M12 13.600 C12 7.800 28 7.800 28 13.600z" fill="#c98f55"/><path d="M12.800 13.600 C12.800 8.700 27.200 8.700 27.200 13.600" stroke="#7a4e2a" stroke-width=".55" fill="none"/>'+
    '<g fill="#fff"><rect x="7" y="15.400" width="3" height="2.600"/><rect x="11.400" y="15.400" width="3" height="2.600"/><rect x="15.800" y="15.400" width="3" height="2.600"/><rect x="21.200" y="15.400" width="3" height="2.600"/><rect x="25.600" y="15.400" width="3" height="2.600"/><rect x="30" y="15.400" width="3" height="2.600"/><rect x="17" y="10.600" width="2.400" height="2.100"/><rect x="20.600" y="10.600" width="2.400" height="2.100"/></g>'+
    '<g fill="#5a7898"><rect x="7.400" y="15.800" width="2.200" height="1.800"/><rect x="11.800" y="15.800" width="2.200" height="1.800"/><rect x="16.200" y="15.800" width="2.200" height="1.800"/><rect x="21.600" y="15.800" width="2.200" height="1.800"/><rect x="26" y="15.800" width="2.200" height="1.800"/><rect x="30.400" y="15.800" width="2.200" height="1.800"/><rect x="17.300" y="10.900" width="1.800" height="1.500"/><rect x="20.900" y="10.900" width="1.800" height="1.500"/></g>'+
    '<g fill="#d8342b"><rect x="6.800" y="18" width="3.400" height=".9"/><rect x="11.200" y="18" width="3.400" height=".9"/><rect x="15.600" y="18" width="3.400" height=".9"/><rect x="21" y="18" width="3.400" height=".9"/><rect x="25.400" y="18" width="3.400" height=".9"/><rect x="29.800" y="18" width="3.400" height=".9"/><rect x="16.800" y="12.600" width="6.400" height=".7"/></g>'+
    '<g fill="#3f8a3a"><rect x="6.800" y="18.800" width="3.400" height=".35"/><rect x="11.200" y="18.800" width="3.400" height=".35"/><rect x="21" y="18.800" width="3.400" height=".35"/><rect x="29.800" y="18.800" width="3.400" height=".35"/></g><rect x="19" y="19" width="2.200" height="2.500" fill="#5a361e"/>',
  church:()=>'<path d="M6 0 L7.500 5 L4.500 5z" fill="#4e6273"/><path d="M6 0 v-1" stroke="#c9a23a" stroke-width=".4"/><rect x="4.500" y="5" width="3" height="8" fill="#f4efe4"/><circle cx="6" cy="6.700" r=".95" fill="#1f2f4a"/><circle cx="6" cy="6.700" r=".75" fill="none" stroke="#d9b84a" stroke-width=".25"/><path d="M5.400 8.800 C5.400 7.900 6.600 7.900 6.600 8.800 V10.200 H5.400z" fill="#5a6b7d"/>'+
    '<path d="M1.500 11.800 L6.700 9.700 L11.500 11.800z" fill="#8a5233"/><rect x="2" y="11.800" width="9" height="5" fill="#f4efe4"/><path d="M3.800 13 C3.800 12.400 4.800 12.400 4.800 13 V14.800 H3.800z M8.200 13 C8.200 12.400 9.200 12.400 9.200 13 V14.800 H8.200z" fill="#5a7898"/><rect x="5.500" y="14.500" width="1.500" height="2.300" fill="#6e4426"/>',
  flag:()=>'<path d="M1 16V1" stroke="#5a5a5a" stroke-width=".6"/>'+'<rect x="1" y="1" width="5" height="5" fill="#e0262b"/><path d="M3.500 2v3M2 3.500h3" stroke="#fff" stroke-width=".9"/>',
  cow:(c)=>{c=c||'#9a4a22';return'<path d="M4 7 C4 4.500 6 4 9 4 H19 C21.500 4 22.500 5 23 6.500 L23.500 10 C23.500 11.500 22.500 12.300 21 12.300 H7 C5 12.300 4 11 4 9.500z" fill="#fbf7ef"/>'+
    '<path d="M8 4.200 C10 4 12 5.500 12 7.500 C12 9.500 10 10.200 8.500 9.500 C7 8.800 6.500 6 8 4.200z M15.500 4 H19 C20 6 19 8 16.500 7.800 C15 7.600 14.600 5.500 15.500 4z M18 9.500 C19.500 9 21.500 9.500 22 11.500 L19 12.300z" fill="'+c+'"/>'+
    '<path d="M22.500 6 C23.500 4.600 25 4.300 26.300 4.800 L27.500 7.500 C27.800 8.800 27 9.700 26 9.700 C25 9.700 24 9 23.300 8z" fill="#fbf7ef"/><path d="M24.200 4.800 C24.600 3.500 25.700 3.300 26.300 4.300 L26.600 5.600 C26 5.300 25 5.300 24.200 4.800z" fill="'+c+'"/>'+
    '<path d="M24.500 4.400 C24 3.300 24.300 2.600 25 2.300 M26 4.200 C26.700 3.300 27.400 3.200 28 3.600" stroke="#e8dcc0" stroke-width=".55" fill="none" stroke-linecap="round"/><circle cx="25.800" cy="6" r=".45" fill="#222"/><path d="M26.300 8.600 C26.900 9.300 27.600 9.300 27.900 8.700" stroke="#c98a7a" stroke-width=".5" fill="none"/>'+
    '<path d="M24.500 9.500 L24.300 11" stroke="#5a3a1a" stroke-width=".5"/><path d="M23.600 11 h1.400 l-.2 1.500 h-1z" fill="#d9a531"/>'+
    '<path d="M6.500 12 L6.200 17.500 M8.500 12 L8.700 17.500 M19.500 12 L19.300 17.500 M21.300 11.800 L21.700 17.500" stroke="#fbf7ef" stroke-width="1.400" stroke-linecap="round"/><path d="M6 17.300h1M8.200 17.300h1M18.800 17.300h1M21.200 17.300h1" stroke="#3a2a1f" stroke-width=".9"/>'+
    '<path d="M12 12.200 C12.300 13.800 14.700 13.800 15 12.200z" fill="#f2b8b0"/><path d="M4.200 6 C2.800 7 2.600 10 3 13" stroke="#fbf7ef" stroke-width=".6" fill="none"/><path d="M2.600 12.600 L3.500 14 L2.300 14z" fill="'+c+'"/>'},
  /* Blaser Swisslube AG, Hasle-Rüegsau – nach Foto: Bürohochhaus mit Dachterrasse und Schweizer Fahne, breite weisse Produktionshalle
     mit gewölbtem Dach und Lichtkuppeln, Silos dahinter, Tannen davor */
  blaser:()=>{const L=window.BWBLOGO||'';let w='';
    for(let r=0;r<6;r++)for(let c=0;c<4;c++)w+='<rect x="'+(5.200+c*3.900)+'" y="'+(7.300+r*3)+'" width="2.600" height="1.700" fill="#46566a"/>';
    /* Kuppeldach der Halle: drei weiche, gewölbte Dachfelder nebeneinander, jedes mit grünen Lichtkuppeln */
    let d='';const seg=[[30,47],[47,64],[64,80]];for(const[x0,x1]of seg){const m=(x0+x1)/2;d+='<path d="M'+x0+' 12 C'+x0+' 6.300 '+(m-3)+' 5.600 '+m+' 5.600 C'+(m+3)+' 5.600 '+x1+' 6.300 '+x1+' 12z" fill="#fbfcfd"/><path d="M'+(x0+.5)+' 11.800 C'+(x0+1.500)+' 8.500 '+(m-1)+' 7.300 '+m+' 7.200" stroke="#ffffff" stroke-width=".6" fill="none" opacity=".9"/><path d="M'+(x1-.3)+' 12 C'+(x1-.3)+' 8.600 '+(m+4)+' 6.700 '+(m+1.500)+' 6" stroke="#cfd6dc" stroke-width=".7" fill="none"/>';
      for(const[dx,dy]of[[-4.600,9.600],[-1.500,7.400],[1.700,7.700],[4.600,10],[-2.800,10.900],[2.400,10.700]]){const cx=m+dx,cy=dy;d+='<path d="M'+(cx-1.100)+' '+cy+' C'+(cx-1.100)+' '+(cy-1.050)+' '+(cx+1.100)+' '+(cy-1.050)+' '+(cx+1.100)+' '+cy+'z" fill="#7d9a68"/><path d="M'+(cx-.6)+' '+(cy-.3)+' C'+(cx-.5)+' '+(cy-.8)+' '+(cx+.1)+' '+(cy-.85)+' '+(cx+.3)+' '+(cy-.75)+'" stroke="#c9dcb8" stroke-width=".3" fill="none"/>'}}
      d+='<path d="M47 12 V7.200 M64 12 V7.200" stroke="#d3d9de" stroke-width=".5"/>';
    let hw='';for(let k=0;k<10;k++)hw+='<rect x="'+(33+k*4.600)+'" y="15" width="3.400" height="1.500" fill="#46566a"/><rect x="'+(33+k*4.600)+'" y="19.800" width="3.400" height=".9" fill="#46566a"/>';
    return'<rect x="40.500" y="1.500" width="3" height="10" rx="1" fill="#8a9a8a"/><rect x="44" y="2" width="3" height="9.500" rx="1" fill="#7f8f80"/><rect x="49" y="6" width="9" height="4" fill="#dfe3e6"/>'+
      '<rect x="3.500" y="5" width="18" height="21" fill="#e3e6e8"/><rect x="21.500" y="6" width="3.400" height="20" fill="#cfd4d8"/><rect x="3" y="4.300" width="19" height="1.200" fill="#c9cfd4"/><rect x="5" y="2.800" width="11" height="1.600" fill="#d9dde0"/><path d="M5 2.800h3.500v-.9H5z" fill="#c25a4a"/><path d="M9 2.700h6" stroke="#5f8a4a" stroke-width="1.100"/>'+w+
      '<path d="M20.500 4.300V-6" stroke="#6a6a6a" stroke-width=".45"/><rect x="20.500" y="-6" width="3.400" height="3.400" fill="#e0262b"/><path d="M22.200 -5.200v1.800M21.300 -4.300h1.800" stroke="#fff" stroke-width=".6"/>'+
      '<rect x="30" y="12" width="50" height="14" fill="#f1f3f5"/><rect x="30" y="12" width="50" height=".7" fill="#c4ccd3"/>'+d+hw+
      (L?'<path transform="translate(70.300 12.300) scale(.075)" fill="#2458b8" fill-rule="evenodd" d="'+L+'"/>':'')+
      '<path d="M61 15.500 Q63.500 14.200 66 15.500 V21 H61z" fill="#a8453a"/>'+
      '<path d="M28 26 L30.400 17 L32.800 26z M55 26 L57.300 15.500 L59.600 26z M71 26 L73.600 16.500 L76.200 26z" fill="#2f5a3a"/><ellipse cx="2.500" cy="21" rx="4.500" ry="5.500" fill="#b9b43a"/><ellipse cx="26.500" cy="22" rx="3.500" ry="4.500" fill="#c4bf45"/>'},
  zytglogge:()=>'<path d="M4 0 L8 4 H0z" fill="#7a3b2a"/><rect x="0.500" y="4" width="7" height="16" fill="#d9c49b"/><circle cx="4" cy="8" r="2" fill="#1b2a5a"/><circle cx="4" cy="8" r="1.500" fill="none" stroke="#e6b84a" stroke-width=".4"/><rect x="2.500" y="14" width="3" height="6" fill="#6b4a2a"/>',
  bundeshaus:()=>'<rect x="0" y="9" width="36" height="9" fill="#c7b892"/><path d="M12 9 C12 3 24 3 24 9z" fill="#4f8a7a"/><rect x="17.300" y="1" width="1.400" height="2.400" fill="#4f8a7a"/><g fill="#7f7458"><rect x="2" y="11" width="2" height="4"/><rect x="6" y="11" width="2" height="4"/><rect x="28" y="11" width="2" height="4"/><rect x="32" y="11" width="2" height="4"/><rect x="14" y="11" width="8" height="7"/></g>',
  kapellbruecke:()=>'<path d="M0 12 L50 9" stroke="#6b4a2a" stroke-width="2"/><path d="M0 10.500 L50 7.500" stroke="#9a5a33" stroke-width="1.400"/><path d="M5 12.500v3M15 12v3.500M25 11.400v4M35 10.800v4.500M45 10.200v5" stroke="#5a3a22" stroke-width=".7"/><path d="M30 2 L34 0 L38 2 V12 H30z" fill="#a58a6a"/><path d="M30 2 L34 -1 L38 2z" fill="#7a3b2a"/>',
  jetdeau:()=>'<path d="M5 30 C4.600 18 5.400 8 5 0 C5.800 8 6.200 18 5.600 30z" fill="#fff" opacity=".9"/><path d="M5 0 C3 2 1.500 5 1 8 M5 0 C7 2 8.500 5 9 8" stroke="#fff" stroke-width=".6" opacity=".7" fill="none"/>',
  chillon:()=>'<rect x="0" y="8" width="34" height="8" fill="#d8ccb2"/><rect x="12" y="2" width="6" height="14" fill="#cfc1a3"/><path d="M11.500 2 L15 -1 L18.500 2z" fill="#7a3b2a"/><rect x="26" y="5" width="5" height="11" fill="#cfc1a3"/><path d="M25.500 5 L28.500 2 L31.500 5z" fill="#7a3b2a"/><rect x="2" y="6" width="4" height="10" fill="#cfc1a3"/><path d="M1.500 6 L4 3.500 L6.500 6z" fill="#7a3b2a"/><g fill="#6a5a44"><rect x="8" y="11" width="1.200" height="2"/><rect x="21" y="11" width="1.200" height="2"/></g>',
  eiffel:()=>'<path d="M9 0 L10 0 L11.500 14 L15 30 H12.500 C11.500 25 10.500 24 9.500 24 C8.500 24 7.500 25 6.500 30 H4 L7.500 14z" fill="#5a4a3a"/><path d="M6.800 18h5.400M7.800 10h3.400" stroke="#5a4a3a" stroke-width="1"/>',
  liberty:()=>'<rect x="2" y="18" width="10" height="8" fill="#8a9a8a"/><path d="M5 18 L6 8 L8 8 L9 18z" fill="#6fae9a"/><path d="M7 8 L7.500 2" stroke="#6fae9a" stroke-width="1.200"/><circle cx="7.600" cy="1.500" r="1.100" fill="#ffd24a"/><circle cx="6.500" cy="7" r="1.300" fill="#6fae9a"/>',
  skyline:(n,c)=>{let s='',x=0;for(let i=0;i<n;i++){const w=R(4,8),h=R(8,26);s+='<rect x="'+x.toFixed(1)+'" y="'+(30-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" fill="'+c+'"/>';if(Math.random()<.25)s+='<path d="M'+(x+w/2).toFixed(1)+' '+(30-h-4).toFixed(1)+'v4" stroke="'+c+'" stroke-width=".7"/>';x+=w+R(.3,1.2)}return s},
  gg:()=>'<path d="M0 14 C20 2 30 2 30 2 C30 2 40 2 60 14 C80 2 90 2 90 2 C90 2 100 2 120 14" fill="none" stroke="#c0392b" stroke-width=".9"/><rect x="28" y="0" width="4" height="20" fill="#c0392b"/><rect x="88" y="0" width="4" height="20" fill="#c0392b"/><path d="M0 14 H120" stroke="#c0392b" stroke-width="1.600"/>',
  saguaro:()=>'<path d="M6 22 V3 a1.600 1.600 0 0 1 3.200 0 V22z M6 13 H3.500 V8 a1.200 1.200 0 0 1 2.400 0 M9 11 H11.800 V6 a1.200 1.200 0 0 1 -2.400 0" fill="#3f7a45" stroke="#3f7a45" stroke-width="1.200"/>',
  torii:()=>'<path d="M0 3 Q12 0 24 3 V5 Q12 2.500 0 5z" fill="#d23a2a"/><rect x="2" y="7" width="20" height="1.600" fill="#d23a2a"/><rect x="4.500" y="4" width="2" height="16" fill="#d23a2a"/><rect x="17.500" y="4" width="2" height="16" fill="#d23a2a"/>',
  pagoda:()=>{let s='';for(let i=0;i<4;i++){const y=4+i*5,w=8+i*3;s+='<path d="M'+(14-w)+' '+(y+2)+' Q14 '+(y-1)+' '+(14+w)+' '+(y+2)+'z" fill="#4a2f2a"/><rect x="'+(14-w*.55)+'" y="'+(y+2)+'" width="'+(w*1.1)+'" height="3" fill="#b5452e"/>'}return s+'<path d="M14 0v4" stroke="#4a2f2a" stroke-width=".8"/>'},
  sakura:()=>'<path d="M9 22 C9 16 8 12 6 9 M9 16 C11 13 13 11 15 10" stroke="#5a3a2a" stroke-width="1.300" fill="none"/><circle cx="6" cy="7" r="5" fill="#f7c3d6"/><circle cx="12" cy="6" r="5.500" fill="#f4b2c9"/><circle cx="15" cy="10" r="4" fill="#f7c3d6"/>',
  taj:()=>'<rect x="6" y="14" width="30" height="10" fill="#f3efe6"/><path d="M14 14 C13 6 29 6 28 14z" fill="#f6f2ea"/><path d="M21 5v-3" stroke="#d9c99f" stroke-width=".8"/><path d="M10 14 C10 11 14 11 14 14z M28 14 C28 11 32 11 32 14z" fill="#f6f2ea"/><rect x="1" y="6" width="2" height="18" fill="#f3efe6"/><rect x="39" y="6" width="2" height="18" fill="#f3efe6"/><path d="M18 24 V18 C18 16 24 16 24 18 V24z" fill="#d9d2c2"/>',
  fort:()=>'<path d="M0 8 h4v-2h3v2h4v-2h3v2h4v-2h3v2h4v-2h3v2h4 V18 H0z" fill="#c98a4a"/><rect x="20" y="3" width="6" height="15" fill="#b9783a"/><path d="M19.500 3 C19.500 0 26.500 0 26.500 3z" fill="#c98a4a"/><g fill="#7a4a22"><rect x="4" y="11" width="1.400" height="2.400"/><rect x="12" y="11" width="1.400" height="2.400"/><rect x="31" y="11" width="1.400" height="2.400"/></g>',
  camel:()=>'<path d="M2 8 C3 3 6 3 7 6 C8 3 11 3 12 6 C13 5 14 4 15 4 L16 2 L17 3 L16.500 6 L14 8 Z" fill="#8a5a2a"/><path d="M4 8v5M6 8v5M11 8v5M13 8v5" stroke="#8a5a2a" stroke-width=".9"/>',
  christ:()=>'<rect x="9.300" y="4" width="1.400" height="12" fill="#e8e8e2"/><rect x="2" y="5.500" width="16" height="1.400" fill="#e8e8e2"/><circle cx="10" cy="3" r="1.300" fill="#e8e8e2"/><rect x="7.500" y="16" width="5" height="3" fill="#d4d4cc"/>',
  boat:c=>'<path d="M0 6 H16 L13.500 9 H2.500z" fill="'+(c||'#fff')+'"/><path d="M8 6 V0" stroke="#666" stroke-width=".5"/><path d="M8 0.500 L13 5.500 H8z" fill="#fff"/><path d="M7.600 1 L4 5.500 H7.600z" fill="#f4f0e8"/>',
  yacht:()=>'<path d="M0 6 H24 L20 9 H3z" fill="#fff"/><rect x="5" y="3" width="11" height="3" fill="#f4f6f8"/><rect x="7" y="1" width="6" height="2" fill="#e8ecf0"/><g fill="#36506e"><rect x="6" y="3.800" width="2" height="1"/><rect x="9" y="3.800" width="2" height="1"/><rect x="12" y="3.800" width="2" height="1"/></g>',
  houses:()=>{const C=['#f2c14e','#e8875a','#f4e3c3','#e9a0a0','#b9d1e8','#f0d9a5'];let s='',x=0;for(let i=0;i<7;i++){const w=R(5,7),h=R(7,11);s+='<rect x="'+x.toFixed(1)+'" y="'+(14-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" fill="'+C[i%C.length]+'"/><path d="M'+x.toFixed(1)+' '+(14-h).toFixed(1)+' L'+(x+w/2).toFixed(1)+' '+(12-h).toFixed(1)+' L'+(x+w).toFixed(1)+' '+(14-h).toFixed(1)+'z" fill="#b9573a"/>';x+=w}return s},
  lighthouse:()=>'<path d="M3 22 L4 4 H8 L9 22z" fill="#fff"/><path d="M3.500 14 H8.500 L8.300 10 H3.700z M3.200 20 H8.800 L8.700 17 H3.300z" fill="#d23a2a"/><rect x="3.600" y="1.500" width="4.800" height="2.500" fill="#ffe27a"/><path d="M3.200 1.500 L6 0 L8.800 1.500z" fill="#333"/>',
  castle:()=>'<rect x="2" y="10" width="34" height="10" fill="#efe9dc"/><rect x="6" y="3" width="5" height="17" fill="#efe9dc"/><path d="M5.500 3 L8.500 -2 L11.500 3z" fill="#4c6b8f"/><rect x="26" y="1" width="6" height="19" fill="#efe9dc"/><path d="M25.500 1 L29 -5 L32.500 1z" fill="#4c6b8f"/><rect x="16" y="6" width="4" height="14" fill="#e7e0d0"/><path d="M15.500 6 L18 2 L20.500 6z" fill="#4c6b8f"/><g fill="#7c8ea6"><rect x="8" y="7" width="1" height="2"/><rect x="28.500" y="5" width="1" height="2"/><rect x="13" y="13" width="1.200" height="2"/><rect x="22" y="13" width="1.200" height="2"/></g>',
  chateau:()=>'<rect x="4" y="8" width="30" height="10" fill="#f1ecdf"/><path d="M4 8 L8 3 H30 L34 8z" fill="#3e4f66"/><rect x="0" y="5" width="5" height="13" fill="#f1ecdf"/><path d="M-0.500 5 L2.500 0 L5.500 5z" fill="#3e4f66"/><rect x="33" y="5" width="5" height="13" fill="#f1ecdf"/><path d="M32.500 5 L35.500 0 L38.500 5z" fill="#3e4f66"/><g fill="#7c8ea6"><rect x="8" y="11" width="2" height="3"/><rect x="14" y="11" width="2" height="3"/><rect x="22" y="11" width="2" height="3"/><rect x="28" y="11" width="2" height="3"/></g>',
  msm:()=>'<path d="M0 22 C6 16 10 10 14 8 C18 6 22 8 26 12 C30 16 34 18 40 22z" fill="#b9ac91"/><path d="M15 8 L18 -4 L21 8z" fill="#8f8574"/><path d="M18 -4 v-3" stroke="#d4a531" stroke-width=".8"/><g fill="#d8cdb4"><rect x="8" y="14" width="4" height="4"/><rect x="24" y="12" width="5" height="5"/><rect x="29" y="16" width="4" height="4"/></g>',
  timber:()=>{let s='',x=0;const C=['#f0d36a','#e9a07a','#b7d3a3','#f2e6cf','#d7a7c9'];for(let i=0;i<5;i++){const w=7;s+='<rect x="'+x+'" y="5" width="'+w+'" height="9" fill="'+C[i]+'"/><path d="M'+x+' 5 L'+(x+3.500)+' 0 L'+(x+w)+' 5z" fill="#9a3f2a"/><path d="M'+x+' 9.500h'+w+'M'+(x+3.500)+' 5v9M'+x+' 5l'+w+' 4.500" stroke="#5a3a22" stroke-width=".5"/>';x+=w+.4}return s},
  windmill:()=>'<path d="M5 22 L6.500 8 H10.500 L12 22z" fill="#8a5a3a"/><path d="M6 8 L8.500 5 L11 8z" fill="#4a3a2a"/><g transform="translate(8.500 7)"><path d="M0 0 L-1 -9 L1 -9z M0 0 L9 -1 L9 1z M0 0 L1 9 L-1 9z M0 0 L-9 1 L-9 -1z" fill="#eee" stroke="#6a5a4a" stroke-width=".3"/></g>',
  /* Emmentaler Käselaib mit angeschnittenem Keil und Löchern – viewBox 0 0 26 14 */
  cheese:()=>'<path d="M1 5 C1 3 5 1.600 10.500 1.600 C16 1.600 20 3 20 5 V10.500 C20 12.500 16 13.600 10.500 13.600 C5 13.600 1 12.500 1 10.500z" fill="#c4832a"/><ellipse cx="10.500" cy="5" rx="9.500" ry="3.300" fill="#f3d27a"/><ellipse cx="10.500" cy="5" rx="9.500" ry="3.300" fill="none" stroke="#b9772a" stroke-width=".5"/>'+
    '<path d="M21 13 L29.500 11.500 L29.500 7.500 L21 6z" fill="#f7da84"/><path d="M21 6 L29.500 7.500 L25.500 4.200z" fill="#fbe39a"/><path d="M21 6 L21 13" stroke="#c4832a" stroke-width="1"/>'+
    '<g fill="#e0b450"><ellipse cx="24" cy="9" rx=".9" ry=".75"/><ellipse cx="27.200" cy="10.400" rx=".7" ry=".6"/><ellipse cx="26.600" cy="8" rx=".5" ry=".45"/><ellipse cx="23.400" cy="11.600" rx=".55" ry=".45"/></g><g fill="#e3b85a"><ellipse cx="6" cy="4.700" rx="1" ry=".45"/><ellipse cx="13" cy="3.800" rx=".8" ry=".35"/><ellipse cx="15.500" cy="6" rx=".6" ry=".3"/></g>',
  /* Alphornbläser in Tracht – viewBox 0 0 34 16 */
  alphorn:()=>'<path d="M5 15.500 C5.500 11 5.500 9 6 6.500" stroke="#2a2a2a" stroke-width="1.700" stroke-linecap="round"/><path d="M4.600 9.500 C4.600 7.500 7.400 7.500 7.400 9.500 V12 H4.600z" fill="#1f2a44"/><circle cx="6" cy="5.300" r="1.300" fill="#f0c9a0"/><path d="M4.700 4.600 h2.600 L7 3.700 H5z" fill="#2a2a2a"/><path d="M4.400 10 H7.600" stroke="#fff" stroke-width=".4"/>'+
    '<path d="M6.800 5.800 C10 7 20 12.500 29 14.300" stroke="#8a5a2a" stroke-width=".8" fill="none" stroke-linecap="round"/><path d="M28 13 C30.500 13 32.500 14 32.500 15.500 C30 15.800 28 15.500 27.500 15z" fill="#8a5a2a"/><path d="M12 8.300 l1.200.7 M18 11.300 l1.200.6" stroke="#d9a531" stroke-width=".5"/>',
  /* Mas / Landhaus im Süden: Naturstein, flaches Ziegeldach, Fensterläden – viewBox 0 0 34 16 */
  mas:()=>'<path d="M1 6.500 L12 3 L23 6.500z" fill="#c4633a"/><rect x="2" y="6.500" width="20" height="9" fill="#e7cfa3"/><path d="M21 8.500 L27.500 6.500 L33.500 8.500z" fill="#b5582e"/><rect x="21.500" y="8.500" width="11" height="7" fill="#dcc08f"/>'+
    '<g fill="#6f8f9a"><rect x="4.500" y="8.500" width="2.400" height="2.600"/><rect x="10.800" y="8.500" width="2.400" height="2.600"/><rect x="17" y="8.500" width="2.400" height="2.600"/><rect x="24" y="10.200" width="2.200" height="2.400"/><rect x="28.500" y="10.200" width="2.200" height="2.400"/></g>'+
    '<rect x="10.800" y="12.300" width="2.400" height="3.200" fill="#7a5a3a"/><path d="M2 6.500h20M21.500 8.500h11" stroke="#a8502a" stroke-width=".6"/>',
  tulips:()=>'',
  cypress:()=>'<path d="M3 22 C1 14 1.500 6 3 0 C4.500 6 5 14 3 22z" fill="#2f4a2a"/>',
  dom:()=>'<rect x="2" y="8" width="6" height="18" fill="#a8977c"/><path d="M1.500 8 L5 0 L8.500 8z" fill="#5f7a6a"/><rect x="12" y="8" width="6" height="18" fill="#a8977c"/><path d="M11.500 8 L15 0 L18.500 8z" fill="#5f7a6a"/><rect x="8" y="14" width="4" height="12" fill="#b9a88c"/><circle cx="10" cy="17" r="1.300" fill="#5b7fa8"/>',
  chimney:()=>'<path d="M2 22 C2 14 3 8 5 5 C7 8 8 14 8 22z" fill="#e3c29a"/><path d="M3.200 6.500 C3.200 3 6.800 3 6.800 6.500z" fill="#8a6a4a"/><rect x="4.400" y="14" width="1.200" height="2" fill="#5a4030"/>',
  stupa:()=>'<rect x="2" y="14" width="18" height="6" fill="#b8643c"/><rect x="5" y="10" width="12" height="4" fill="#c46f44"/><path d="M7 10 C7 6 15 6 15 10z" fill="#c46f44"/><path d="M11 6.500 L12 1 L10 1z" fill="#b8643c"/><path d="M11 1v-1" stroke="#e6b84a" stroke-width=".7"/>',
  acacia:()=>'<path d="M12 20 C12 15 11 11 10 8 M12 14 C14 11 16 9 18 8" stroke="#4a3626" stroke-width="1.100" fill="none"/><path d="M2 8 C6 4 16 4 24 7 C18 9 8 9 2 8z" fill="#5b7a2e"/>',
  giraffe:()=>'<path d="M3 10 L11 10 L11 7 L14 0 L15.500 0.500 L13 8 L13 12 L3 12z" fill="#d9a04a"/><path d="M4 12v6M6 12v6M10 12v6M12 12v6" stroke="#d9a04a" stroke-width="1"/><circle cx="6" cy="11" r=".7" fill="#7a4a1a"/><circle cx="9" cy="10.700" r=".7" fill="#7a4a1a"/><circle cx="12.300" cy="5" r=".6" fill="#7a4a1a"/>',
  pyramid:()=>'<path d="M0 20 L16 0 L32 20z" fill="#d9b06a"/><path d="M16 0 L32 20 H20z" fill="#b98f4c"/>',
  zinnen:()=>'<path d="M0 30 L4 6 L7 4 L9 30z" fill="#a39e95"/><path d="M8 30 L11 1 L15 0 L17 30z" fill="#b2ada3"/><path d="M16 30 L19 8 L22 7 L24 30z" fill="#a39e95"/><path d="M11 1 L15 0 L14.500 3 L11.500 4z M4 6 L7 4 L6.800 6 L4.400 7.400z" fill="#fff"/>',
  rays:()=>''};
const U=fn=>()=>fn();/* h-Funktion */
/* Hilfen für häufige Himmel */
const DAY='linear-gradient(180deg,#2f6fb8 0,#79b2e2 50%,#e4f1fb 100%)',MORN='linear-gradient(180deg,#3a69a8 0,#8fb3dc 42%,#f3dcc0 78%,#f8e6cc 100%)',EVE='linear-gradient(180deg,#2b4f8f 0,#7d7fb6 42%,#f1a98a 76%,#f8c27c 100%)',HOT='linear-gradient(180deg,#e9a65a 0,#f6cf8e 50%,#fdebc4 100%)',TROP='linear-gradient(180deg,#1f7fd1 0,#6cc0f0 55%,#e8f8ff 100%)';
const S=[
 /* ---------- Schweiz ---------- */
 {n:'Blaser Swisslube, Hasle-Rüegsau',sky:'linear-gradient(180deg,#3f7cc4 0,#8dbbe6 50%,#e8f2fa 100%)',l:[[wave(25,1.400,.3,1.200),'#9cb98a',.9],[wave(27.500,1.200,1.400),'#6f9a5f',1],['M62 40 L62 30 C68 18 76 12 86 10 C92 9 96 9.500 100 10 V40z','#3f6a3a',1],[wave(33,1.200,2.100),'#5f9150',1],[wave(36.500,.8,1),'#4b7d41',1]],
  x:(()=>{const C=['#2f5a33','#3f6a35','#8f9a3a','#c39a3a','#a8682a','#2a4f2e','#6f8a3a','#d0b04a'];let g='';const fr=v=>v-Math.floor(v);for(let k=0;k<300;k++){const x=63+37*fr(Math.sin(k*12.9898)*43758.5),y=10.500+20*fr(Math.sin(k*78.233)*43758.5),top=x<66?31:x<70?25:x<76?18:x<86?12.500:11;if(y<top)continue;g+='<ellipse cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" rx=".62" ry="1.500" fill="'+C[Math.floor(fr(Math.sin(k*3.1)*9187.3)*C.length)]+'"/>'}return'<g opacity=".92">'+g+'</g>'})(),
  h:()=>O(J(42,4),5,88,30,'0 -7 81 33',P.blaser())+O(J(12,3),6,36,20,'0 0 40 22',P.farm())+O(J(86,3),5,19,13,'0 0 30 20',P.cow())+O(J(70,3),4,24,11,'0 0 30 14',P.cheese())},
 {n:'Bern',sky:DAY,l:[[mtn(25,ALPS),'#a3aec4',.8],[snow(ALPS),'#f6f9fc',1],[wave(31,1,.8),'#7a9a6a',1],['M0 35.500 C20 34 40 36.500 60 35 S90 34.500 100 35.500 V37.500 C80 37 60 38 40 37 S10 37.500 0 37.500z','#4fa3c4',1],[wave(38,.4,2),'#5a8a4a',1]],
  h:()=>O(J(30,3),8,40,19,'0 0 36 18',P.bundeshaus())+O(J(58,3),8,9,22,'0 0 8 20',P.zytglogge())+O(J(74,4),8,12,17,'0 -1 12 18',P.church())},
 {n:'Matterhorn',sky:DAY,l:[['M0 30 L20 24 L34 20 L44 6 L46 2 L49 3 L54 14 L62 20 L80 24 L100 26 V40 H0z','#8c96aa',1],['M44 6 L46 2 L49 3 L50.500 8 L47.500 7 L45.500 9z M40 13 L44 6 L44.500 12z','#fbfdff',1],[wave(31,1.400,1),'#6f9c5d',1],[wave(35,1,2.200),'#58884a',1]],
  h:()=>O(J(16,4),7,28,18,'0 0 28 18',P.chalet())+O(J(80,4),6,28,18,'0 0 28 18',P.chalet())+O(J(90,3),6,10,16,'0 0 10 18',P.fir())+O(J(50,4),5,19,13,'0 0 30 20',P.cow('#3a2a1f'))},
 {n:'Luzern',sky:DAY,l:[['M0 26 L10 18 L16 21 L22 12 L28 18 L36 16 L46 22 L60 21 L70 24 L100 25 V40 H0z','#7c8aa0',.9],[sea(31),'#4f9bd0',1],[wave(37,.6,1),'#5c8c4c',1]],x:waves(32),
  h:()=>O(J(46,6),9,90,16,'0 0 50 16',P.kapellbruecke())+O(J(82,4),11,12,17,'0 -1 12 18',P.church())},
 {n:'Genfersee',sky:DAY,l:[[mtn(26,ALPS),'#a8b4c8',.75],[snow(ALPS),'#f6f9fc',1],[sea(30),'#3f8fd0',1],[wave(37,.6,1.300),'#5f8f4f',1]],x:waves(31),
  h:()=>O(J(56,8),9,8,30,'0 0 10 30',P.jetdeau())+O(J(20,4),9,7,7,'0 0 16 9',P.boat())+O(J(82,4),10,6,6,'0 0 16 9',P.boat('#f4e3c3'))},
 {n:'Lavaux',sky:MORN,l:[[mtn(24,ALPS),'#a6b0c4',.7],[snow(ALPS),'#f6f9fc',1],[sea(29),'#4a94cc',1],['M0 40 L0 31 L100 34 V40z','#6a9a4a',1]],x:rows(32,39,9,'#3f6a2a',.8)+waves(29.500),
  h:()=>O(J(30,6),11,28,18,'0 0 28 18',P.chalet())},
 {n:'Emmental',sky:MORN,l:[[wave(26,2.400,.2,1.300),'#9ac08a',.9],[wave(30,2,1.500,1.200),'#78aa5e',1],[wave(34,1.400,2.800),'#5f994a',1],[wave(37.500,.8,1),'#4e8a3f',1]],
  h:()=>O(J(24,5),7,36,20,'0 0 40 22',P.farm())+O(J(62,5),9,36,20,'0 0 40 22',P.farm())+O(J(42,4),5,19,13,'0 0 30 20',P.cow())+O(J(80,4),6,19,13,'0 0 30 20',P.cow())+O(J(90,3),6,8,14,'0 0 8 16',P.flag())+O(J(52,3),4,26,12,'0 0 30 14',P.cheese())},
 {n:'Eiger, Mönch und Jungfrau',sky:DAY,l:[['M0 28 L12 22 L22 10 L28 14 L36 8 L44 13 L54 5 L62 12 L72 18 L86 22 L100 24 V40 H0z','#7f8aa1',1],['M20.200 12.500 L22 10 L24 11.500 L22.600 12.400z M34.400 10.500 L36 8 L38 9.700 L36.400 10.800z M52 8.400 L54 5 L56.600 7.600 L54.500 8.200z','#fbfdff',1],[wave(31,1.400,.6),'#6e9b5c',1],[wave(35,1,2),'#578949',1]],
  h:()=>O(J(70,5),7,28,18,'0 0 28 18',P.chalet())+O(J(18,4),6,10,16,'0 0 10 18',P.fir())+O(J(22,4),6,9,14,'0 0 10 18',P.fir())+O(J(46,4),5,32,15,'0 0 34 16',P.alphorn())+O(J(86,3),5,19,13,'0 0 30 20',P.cow())},
 {n:'Tessin',sky:TROP,l:[['M0 24 L12 16 L22 20 L32 12 L44 18 L56 13 L70 19 L84 15 L100 20 V40 H0z','#6f8f6a',.9],[sea(31),'#3a8cc8',1],[wave(37,.6,1),'#5c8c4c',1]],x:waves(32),
  h:()=>O(J(22,4),8,18,26,'0 0 22 30',P.palm())+O(J(36,4),9,12,17,'0 -1 12 18',P.church())+O(J(70,5),9,48,14,'0 0 44 14',P.houses())},
 {n:'Château de Chillon',sky:MORN,l:[[mtn(25,ALPS),'#9ca8be',.8],[snow(ALPS),'#f6f9fc',1],[sea(31),'#3f8fd0',1],[wave(38,.4,1),'#5a8a4a',1]],x:waves(32),
  h:()=>O(J(54,6),10,40,17,'0 0 34 17',P.chillon())},
 {n:'Appenzell',sky:DAY,l:[['M0 24 L20 20 L30 12 L36 9 L42 13 L52 18 L70 21 L100 22 V40 H0z','#8d98ae',.9],[wave(29,2.400,.3,1.400),'#86b86c',1],[wave(33.500,1.800,1.800,1.300),'#6aa356',1],[wave(37.500,.8,1),'#549047',1]],
  h:()=>O(J(26,4),9,28,18,'0 0 28 18',P.chalet())+O(J(58,4),6,19,13,'0 0 30 20',P.cow())+O(J(74,4),8,36,20,'0 0 40 22',P.farm())+O(J(44,4),5,32,15,'0 0 34 16',P.alphorn())},
 {n:'Engadin',ink:'#17479e',mk:'#e0262b',sky:'linear-gradient(180deg,#3d7fc6 0,#9cc6ea 55%,#f2f8fd 100%)',l:[[mtn(24,ALPS),'#c6d2e2',1],[snow(ALPS),'#ffffff',1],['M0 31 H100 V34 H0z','#dbe8f4',1],[wave(35,.8,1),'#f5f8fb',1]],x:blobs(20,1,26,.25,'#fff',.9),
  h:()=>O(J(30,4),7,10,16,'0 0 10 18',P.fir('#2a4f3a'))+O(J(34,4),7,9,14,'0 0 10 18',P.fir('#2a4f3a'))+O(J(66,5),9,12,17,'0 -1 12 18',P.church())+O(J(80,4),7,28,18,'0 0 28 18',P.chalet())},
 {n:'Rheinfall',sky:DAY,l:[[wave(26,1.600,.5),'#6c9a5a',1],['M38 28 L62 28 L64 40 L36 40z','#cfe9f6',1],[sea(36),'#4f9bd0',1]],x:'<path d="M40 29v8M44 29v9M48 29v8M52 29v9M56 29v8M60 29v9" stroke="#fff" stroke-width=".5" opacity=".9"/>',
  h:()=>O(J(22,3),10,40,17,'0 0 38 20',P.castle())},
 {n:'Château-d’Œx Ballonwoche',ink:'#17479e',mk:'#e0262b',sky:'linear-gradient(180deg,#3d7fc6 0,#9cc6ea 55%,#f2f8fd 100%)',l:[[mtn(25,ALPS),'#c6d2e2',1],[snow(ALPS),'#ffffff',1],[wave(33,1,1),'#eef3f8',1]],
  h:()=>fleet(9)+O(J(60,4),7,28,18,'0 0 28 18',P.chalet())+O(J(30,4),5,32,15,'0 0 34 16',P.alphorn())},
 /* ---------- Frankreich ---------- */
 {n:'Paris',sky:EVE,l:[[wave(33,.5,1),'#6e7a8a',1],[wave(37,.4,2),'#5f6b7a',1]],x:'',
  h:()=>O(J(50,6),9,18,36,'0 0 19 30',P.eiffel())+O(J(24,4),7,70,22,'0 0 70 30',P.skyline(12,'#7a8494'))+O(J(80,4),7,60,18,'0 0 70 30',P.skyline(10,'#808a99'))},
 {n:'Provence',sky:HOT,l:[[wave(27,1.400,.4),'#c8b28a',.85],['M0 40 L0 30 L100 32 V40z','#8a6fc4',1]],x:rows(31,39.500,10,'#b9a0e6',.9),
  h:()=>O(J(70,6),13,36,17,'0 0 34 16',P.mas())+O(J(84,4),12,5,18,'0 0 6 22',P.cypress())+O(J(88,4),12,5,16,'0 0 6 22',P.cypress())},
 {n:'St-Tropez',sky:TROP,l:[[wave(24,1.600,1),'#7aa37a',.85],[sea(30),'#2a7fc4',1]],x:waves(31,'#cfeaff'),
  h:()=>O(J(26,4),15,56,14,'0 0 44 14',P.houses())+O(J(12,3),14,16,24,'0 0 22 30',P.palm())+O(J(56,6),4,28,10,'0 0 24 9',P.yacht())+O(J(76,5),3,14,8,'0 0 16 9',P.boat())+O(J(88,4),5,12,7,'0 0 16 9',P.boat('#f2c14e'))},
 {n:'Loire',sky:DAY,l:[[wave(28,1.400,.4),'#7aa36a',1],['M0 34 C30 32 60 35 100 33 V36 C60 38 30 35 0 37z','#5aa0cf',1],[wave(38,.4,2),'#5f8f4f',1]],
  h:()=>O(J(48,6),11,42,20,'0 0 38 20',P.chateau())},
 {n:'Mont-Saint-Michel',sky:MORN,l:[[sea(32),'#9bb7c7',1]],x:waves(33,'#e6f0f5'),
  h:()=>O(J(52,6),6,44,30,'0 -7 40 29',P.msm())},
 {n:'Elsass',sky:DAY,l:[[wave(25,1.800,.2),'#7c9cb5',.6],['M0 40 L0 31 L100 33 V40z','#7aa04a',1]],x:rows(32,39.500,9,'#4f7a2f',.8),
  h:()=>O(J(40,8),12,40,15,'0 0 37 15',P.timber())+O(J(70,4),12,12,17,'0 -1 12 18',P.church())},
 {n:'Lorraine Mondial Air Ballons',sky:MORN,l:[[wave(30,1.200,.4),'#8aa86e',1],[wave(35,1,2),'#6c9655',1]],
  h:()=>fleet(12)},
 /* ---------- Deutschland, Österreich, Italien ---------- */
 {n:'Neuschwanstein',sky:DAY,l:[[mtn(24,ALPS),'#9aa6bf',.9],[snow(ALPS),'#f6f9fc',1],[wave(30,2,.4,1.300),'#4f7a4a',1],[wave(35,1,2),'#5f8f4f',1]],
  h:()=>O(J(40,5),12,40,22,'0 -6 38 26',P.castle())+O(J(18,4),7,10,16,'0 0 10 18',P.fir())+O(J(22,4),7,9,14,'0 0 10 18',P.fir())},
 {n:'Schwarzwald',sky:MORN,l:[[wave(25,2,.3,1.200),'#4c6b55',1],[wave(30,1.600,1.700),'#3a5a44',1],[wave(35,1,2.600),'#2f4c39',1]],x:'',
  h:()=>{let s='';for(let k=0;k<9;k++)s+=O(J(k*11+5,2),R(5,11).toFixed(0),R(8,11),R(13,17),'0 0 10 18',P.fir('#24432f'));return s+O(J(60,5),7,36,20,'0 0 40 22',P.farm())}},
 {n:'Münster',sky:DAY,l:[[wave(34,.6,1),'#7b9a6a',1],[wave(37.500,.4,2),'#6a8a5a',1]],
  h:()=>O(J(50,5),8,20,28,'0 0 20 26',P.dom())+O(J(26,4),8,40,14,'0 0 37 15',P.timber())+O(J(78,4),8,40,14,'0 0 37 15',P.timber())},
 {n:'Toblach, Drei Zinnen',ink:'#17479e',mk:'#e0262b',sky:'linear-gradient(180deg,#3d7fc6 0,#9cc6ea 55%,#f2f8fd 100%)',l:[[mtn(27,[[10,22],[20,18],[30,23],[74,19],[86,22],[94,20]]),'#c9d4e2',1],[wave(33,1,1),'#eef3f8',1]],x:blobs(16,1,26,.25,'#fff',.9),
  h:()=>O(J(50,4),11,28,32,'0 0 24 30',P.zinnen())+O(J(20,4),7,10,16,'0 0 10 18',P.fir('#2a4f3a'))+O(J(80,4),8,12,17,'0 -1 12 18',P.church())+fleet(4)},
 {n:'Toskana',sky:HOT,l:[[wave(27,2,.2,1.300),'#b9b27a',1],[wave(32,1.800,1.700,1.200),'#9aa55e',1],[wave(36.500,.9,2.600),'#7f9449',1]],x:rows(33,39,7,'#c8b06a',.5),
  h:()=>O(J(40,6),10,36,17,'0 0 34 16',P.mas())+O(J(28,3),8,5,18,'0 0 6 22',P.cypress())+O(J(31,3),8,5,16,'0 0 6 22',P.cypress())+O(J(34,3),8,5,18,'0 0 6 22',P.cypress())+O(J(72,4),9,5,17,'0 0 6 22',P.cypress())},
 /* ---------- USA ---------- */
 {n:'Albuquerque Balloon Fiesta',sky:'linear-gradient(180deg,#3d7fc6 0,#8cc2ec 50%,#f7e2c2 100%)',l:[['M0 26 L18 20 L32 14 L46 18 L60 16 L76 21 L100 24 V40 H0z','#8f8fa8',.85],[wave(32,1,1),'#c9a46a',1],[wave(36.500,.6,2),'#b88d55',1]],
  h:()=>fleet(14)},
 {n:'Grand Canyon',sky:HOT,l:[['M0 24 H30 V27 H40 V24 H100 V40 H0z','#c96a3a',1],['M0 30 H22 V33 H34 V30 H58 V34 H70 V30 H100 V40 H0z','#a8532c',1],['M0 35 H100 V40 H0z','#7f3f22',1]],x:rows(25.500,38,6,'#e09060',.35),
  h:()=>''},
 {n:'Monument Valley',sky:HOT,l:[[wave(33,.6,1),'#d0814a',1],[wave(37,.4,2),'#b96a3a',1]],
  h:()=>O(J(26,4),9,22,22,'0 0 20 22','<path d="M2 22 V6 H18 V22z" fill="#b5582e"/><path d="M2 6 H18 V8 H2z" fill="#9a4724"/>')+O(J(52,4),9,8,26,'0 0 8 26','<path d="M1 26 V4 C1 1 7 1 7 4 V26z" fill="#b5582e"/>')+O(J(74,4),9,30,18,'0 0 30 18','<path d="M2 18 V5 H28 V18z" fill="#a8532c"/>')+O(J(88,3),7,12,22,'0 0 12 22',P.saguaro())},
 {n:'New York',sky:EVE,l:[[sea(33),'#4a6d96',1]],x:waves(34,'#c9d7ea'),
  h:()=>O(J(50,6),10,150,24,'0 0 140 30',P.skyline(22,'#5c6b82'))+O(J(18,3),6,14,26,'0 0 14 26',P.liberty())},
 {n:'Golden Gate',sky:MORN,l:[[wave(28,1.400,.4),'#7d9a6a',.9],[sea(32),'#3f7fb8',1]],x:waves(33),
  h:()=>O(J(50,3),10,220,20,'0 0 120 20',P.gg())},
 {n:'Napa Valley',sky:HOT,l:[[wave(26,2,.3,1.200),'#9aa86e',.85],['M0 40 L0 31 L100 32.500 V40z','#7f9a4a',1]],x:rows(32,39.500,10,'#4f6f2f',.75),
  h:()=>O(J(30,5),12,36,17,'0 0 34 16',P.mas())+fleet(5)},
 {n:'Las Vegas',night:1,sky:'linear-gradient(180deg,#0c1236 0,#2b2c66 55%,#8a4d7a 90%,#e08a5a 100%)',l:[['M0 26 L20 22 L40 24 L60 19 L80 23 L100 21 V40 H0z','#2b2850',1],[wave(35,.6,1),'#3a2a3a',1]],x:blobs(26,2,18,.24,'#fff',.85),cloud:.15,ink:'#ffd27a',
  h:()=>O(J(52,5),9,120,24,'0 0 120 30',P.skyline(18,'#4a3f7a'))+'<i class="bfobj" style="left:52%;bottom:9px;width:120px;height:24px;margin-left:-60px;background:repeating-linear-gradient(90deg,transparent 0 5px,rgba(255,210,120,.55) 5px 6px);mix-blend-mode:screen"></i>'},
 /* ---------- Japan ---------- */
 {n:'Fuji',sky:'linear-gradient(180deg,#4d8fd6 0,#a9d3f3 55%,#f8eef2 100%)',l:[['M0 31 L30 28 L44 10 C47 8 53 8 56 10 L70 28 L100 31 V40 H0z','#6b7fa8',1],['M44 10 C47 8 53 8 56 10 L59.500 15 L56 13.500 L53 15.500 L50 13 L47 15.500 L44 13.500 L40.500 15z','#fbfdff',1],[wave(33,1,1),'#7aa86a',1],[wave(37,.6,2),'#5f9450',1]],
  h:()=>O(J(22,4),7,24,20,'0 0 24 20',P.torii())+O(J(76,4),7,16,22,'0 0 16 22',P.sakura())+O(J(86,3),6,14,20,'0 0 16 22',P.sakura())},
 {n:'Kyoto',sky:MORN,l:[[wave(26,2,.4,1.300),'#7c8f6e',.9],[wave(32,1.400,1.800),'#c0603a',1],[wave(36.500,.8,2.700),'#9a4a2a',1]],
  h:()=>O(J(52,5),9,22,26,'0 0 28 26',P.pagoda())+O(J(28,4),8,16,22,'0 0 16 22','<path d="M8 22 C8 16 7 12 5 9 M8 15 C10 12 12 10 14 9" stroke="#5a3a2a" stroke-width="1.300" fill="none"/><circle cx="5" cy="7" r="5" fill="#d9542a"/><circle cx="11" cy="6" r="5.500" fill="#e8742a"/><circle cx="14" cy="10" r="4" fill="#c8402a"/>')+O(J(78,4),8,16,22,'0 0 16 22',P.sakura())},
 {n:'Saga Balloon Fiesta',sky:DAY,l:[[wave(27,1.800,.4),'#7c9aa8',.7],['M0 40 L0 31 L100 32 V40z','#d9c25a',1]],x:rows(32,39.500,9,'#b9a043',.6),
  h:()=>fleet(13)+O(J(16,3),8,18,16,'0 0 24 20',P.torii())},
 /* ---------- Indien ---------- */
 {n:'Taj Mahal',sky:HOT,l:[[wave(34,.4,1),'#9fb27a',1],[sea(37),'#7fb0c8',1]],
  h:()=>O(J(50,5),9,52,28,'0 0 42 24',P.taj())+O(J(22,3),8,6,20,'0 0 6 22',P.cypress())+O(J(78,3),8,6,20,'0 0 6 22',P.cypress())},
 {n:'Rajasthan',sky:HOT,l:[[wave(28,1.600,.4),'#e3b271',.9],[wave(33,1.200,1.600),'#d99a52',1],[wave(37,.6,2),'#c98340',1]],
  h:()=>O(J(30,5),13,50,22,'0 0 46 18',P.fort())+O(J(64,5),6,18,13,'0 0 18 13',P.camel())+O(J(76,5),5,16,12,'0 0 18 13',P.camel())},
 {n:'Kerala',sky:TROP,l:[[wave(28,1,.4),'#4f8f4a',1],[sea(33),'#3d8a7a',1]],x:waves(34,'#bfe6dc'),
  h:()=>{let s='';for(let k=0;k<6;k++)s+=O(J(k*17+6,3),R(10,13).toFixed(0),R(16,20),R(24,30),'0 0 22 30',P.palm());return s+O(J(54,6),4,20,8,'0 0 16 9','<path d="M0 5 H16 L13 8 H3z" fill="#6b4a2a"/><path d="M4 5 C4 1 12 1 12 5z" fill="#c9a46a"/>')}},
 /* ---------- Brasilien ---------- */
 {n:'Rio de Janeiro',sky:TROP,l:[['M0 30 L8 24 L14 26 L22 14 L28 10 C30 8 33 9 34 12 L38 24 L46 28 L60 22 L72 14 L80 20 L100 26 V40 H0z','#3f6f4f',1],[sea(32),'#2a86c4',1]],x:waves(33,'#d4efff'),
  h:()=>O(J(72,2),20,14,14,'0 0 20 19',P.christ())+O(J(14,3),12,16,24,'0 0 22 30',P.palm())+O(J(46,5),4,14,8,'0 0 16 9',P.boat())},
 {n:'Amazonas',sky:'linear-gradient(180deg,#3f86c8 0,#9fd0ec 55%,#eaf7f2 100%)',l:[[wave(27,1.600,.4,1.600),'#2f7a3f',1],['M0 33 C30 31 60 34 100 32 V36 C60 38 30 35 0 37z','#8a7a4a',1],[wave(38,.5,2,1.500),'#2a6a35',1]],x:blobs(30,26,32,1,'#3a8a48',.95),
  h:()=>O(J(40,8),10,8,6,'0 0 16 9','<path d="M0 5 H16 L13 8 H3z" fill="#6b4a2a"/>')},
 {n:'Iguaçu',sky:TROP,l:[[wave(24,1.400,.4),'#3f7f45',1],['M0 27 H100 V29 H0z','#2f6f3a',1],['M10 29 H90 V36 H10z','#e9f6fb',1],[sea(36),'#6fa8b8',1]],x:'<path d="M14 29v7M20 29v7M26 29v7M32 29v7M38 29v7M44 29v7M50 29v7M56 29v7M62 29v7M68 29v7M74 29v7M80 29v7M86 29v7" stroke="#b9dbe8" stroke-width=".6"/>',
  h:()=>''},
 /* ---------- weitere Ballonziele ---------- */
 {n:'Kappadokien',sky:'linear-gradient(180deg,#5a7fbf 0,#c9a9b9 50%,#f6d2a8 100%)',l:[[wave(29,1.400,.4),'#d4b28a',1],[wave(35,1,2),'#c09a70',1]],
  h:()=>{let s=fleet(15,.85);for(let k=0;k<6;k++)s+=O(J(k*17+8,3),R(5,9).toFixed(0),R(8,11),R(18,24),'0 0 10 22',P.chimney());return s}},
 {n:'Bagan',sky:'linear-gradient(180deg,#4f6fa8 0,#d9a98a 55%,#f6d29a 100%)',l:[[wave(33,.6,1),'#8a8a4a',1],[wave(37,.4,2),'#6f7a3a',1]],
  h:()=>{let s=fleet(6,.85);for(let k=0;k<6;k++)s+=O(J(k*17+8,3),R(6,10).toFixed(0),R(14,22),R(12,18),'0 0 22 20',P.stupa());return s}},
 {n:'Masai Mara',sky:'linear-gradient(180deg,#e98a3a 0,#f6c46a 45%,#fbe5b0 100%)',l:[[wave(33,.6,1),'#b99a4a',1],[wave(37,.4,2),'#9a7f3a',1]],
  h:()=>O(J(26,4),9,30,24,'0 0 26 20',P.acacia())+O(J(70,4),9,26,20,'0 0 26 20',P.acacia())+O(J(48,5),7,16,18,'0 0 16 18',P.giraffe())+fleet(3)},
 {n:'Luxor',sky:HOT,l:[[wave(33,.6,1),'#d9b06a',1],['M0 36 C30 35 60 37 100 35.500 V40 H0z','#4f9bb8',1]],
  h:()=>O(J(40,6),11,46,28,'0 0 32 20',P.pyramid())+O(J(62,5),11,32,20,'0 0 32 20',P.pyramid())+fleet(6)+O(J(86,3),11,16,24,'0 0 22 30',P.palm())},
 {n:'Mallorca',sky:TROP,l:[['M0 24 L10 20 L18 26 L30 22 L40 28 L100 30 V40 H0z','#c9b48a',1],[sea(31),'#1f8ac4',1]],x:waves(32,'#d8f2ff'),
  h:()=>O(J(14,3),17,10,22,'0 0 12 22',P.lighthouse())+O(J(30,3),13,16,24,'0 0 22 30',P.palm())+O(J(66,6),4,22,9,'0 0 24 9',P.yacht())+O(J(84,4),4,12,7,'0 0 16 9',P.boat())},
 {n:'Fjord',sky:'linear-gradient(180deg,#3d6fa6 0,#9cbcd8 55%,#eef4f8 100%)',l:[['M0 18 L12 14 L24 22 L30 32 L70 32 L76 22 L88 12 L100 16 V40 H0z','#4f6a6a',1],['M0 12 L6 16 L12 14 L8 12z M88 12 L94 14 L100 12 V16 L94 15z','#fff',.9],[sea(31),'#3f6f8f',1]],x:waves(32),
  h:()=>O(J(50,6),4,22,9,'0 0 24 9',P.yacht())+O(J(18,3),17,8,6,'0 0 14 9','<rect x="1" y="3" width="12" height="6" fill="#b9372a"/><path d="M0 3 L7 0 L14 3z" fill="#3a2a2a"/>')},
 {n:'Holland',sky:DAY,l:[[wave(34,.4,1),'#6fa856',1]],x:'<path d="M0 36h100" stroke="#e8443a" stroke-width="2.200"/><path d="M0 38.300h100" stroke="#f2c14e" stroke-width="2"/><path d="M0 34.200h100" stroke="#d9529a" stroke-width="1.600"/>',
  h:()=>O(J(30,4),9,20,24,'0 -2 18 24',P.windmill())+O(J(70,4),9,18,22,'0 -2 18 24',P.windmill())},
 {n:'Uluru',sky:'linear-gradient(180deg,#2f5fa8 0,#e88a5a 65%,#f6b46a 100%)',l:[[wave(34,.6,1),'#b9603a',1],[wave(37.500,.4,2),'#9a4f2a',1]],
  h:()=>O(J(50,4),9,90,16,'0 0 90 16','<path d="M2 16 C6 6 14 2 30 1.500 C55 1 74 2 82 6 C86 8 88 12 88 16z" fill="#c4562a"/><path d="M20 4v12M40 2v14M60 3v13" stroke="#a8461f" stroke-width=".5"/>')},
 /* ---------- Wettkämpfe: viele Ballone auf derselben Aufgabe ---------- */
 {n:'Wettkampf: Weltmeisterschaft',comp:1,sky:MORN,l:[[wave(29,1.200,.4),'#86a86e',1],['M0 40 L0 32 L100 33 V40z','#6f9a4f',1]],x:rows(33,39.500,7,'#5f8a43',.45),
  h:()=>{let s='';for(let k=0;k<5;k++)s+=O(J(k*22+8,4),7,6,14,'0 0 6 14','<path d="M1 14V1" stroke="#555" stroke-width=".6"/><path d="M1 1 L6 2.500 L1 4z" fill="'+['#e0262b','#2458b8','#f2b01e','#1f9d55','#fff'][k]+'"/>');return s}},
 {n:'Wettkampf: Schweizer Meisterschaft',comp:1,sky:DAY,l:[[mtn(26,ALPS),'#a3aec4',.8],[snow(ALPS),'#f6f9fc',1],[wave(31,1.400,.4),'#7aa86a',1],[wave(35.500,1,2),'#5f9450',1]],
  h:()=>O(J(20,4),7,36,20,'0 0 40 22',P.farm())+O(J(84,3),6,8,14,'0 0 8 16',P.flag())+O(J(46,4),5,19,13,'0 0 30 20',P.cow())+O(J(60,3),4,24,11,'0 0 30 14',P.cheese())},
 {n:'Wettkampf: Europameisterschaft am Meer',comp:1,sky:TROP,l:[['M0 26 L14 22 L26 27 L40 25 L60 28 L100 29 V40 H0z','#c9b48a',1],['M0 33 H100 V40 H0z','#1f8ac4',1]],x:waves(34,'#d8f2ff'),
  h:()=>O(J(12,3),12,9,20,'0 0 12 22',P.lighthouse())+O(J(70,5),3,20,8,'0 0 24 9',P.yacht())},
 {n:'Wettkampf: Morgenfahrt über dem Nebelmeer',comp:1,sky:'linear-gradient(180deg,#3a69a8 0,#9fb9da 40%,#f7dcc0 80%,#fbe8d2 100%)',l:[[mtn(24,ALPS),'#8f9bb5',.95],[snow(ALPS),'#f6f9fc',1],[wave(30,1.200,.4,1.400),'#f4f6fa',1],[wave(34,1,1.700,1.300),'#e9eef5',1]],ink:'#2458b8',mk:'#e0262b'}];
window.BWSCN=S;
/* für die Gedenkfahrt am 8. Februar: Werk der Blaser Swisslube AG */
window.BWOBJ={blaser:(l,b)=>O(l,b,84,29,'0 -7 81 33',P.blaser()),farm:(l,b)=>O(l,b,36,20,'0 0 40 22',P.farm()),church:(l,b)=>O(l,b,12,18,'0 -1 12 18',P.church()),cow:(l,b)=>O(l,b,19,13,'0 0 30 20',P.cow())};
})();
