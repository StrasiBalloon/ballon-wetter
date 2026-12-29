/* Ballon-Wetter – Praxis am Fahrtag: Briefing zum Drucken/als PDF, Link für die Verfolger-Crew, Rechnung «Neu planen in der Luft» (fürs Cockpit), offline nutzbar. */
(function(){
'use strict';
const B=window.B,FAR=window.FAR,W=window.BW,$=s=>document.querySelector(s);
const{SET,esc,fHM,fDH}=W;
const mapOf=sel=>({'#w-detail':W.mapW,'#g-detail':W.mapG,'#e-detail2':W.mapE,'#a-detail':W.mapA,'#tv-detail':window.BWTVMAP})[sel];

/* ---------- Briefing: Fahrtdetail + Karte auf A4, über den Druckdialog auch als PDF ---------- */
const body=()=>document.body||document.querySelector('body');
/* PDF direkt im Gerät erzeugen (html2canvas + jsPDF von cdnjs) und speichern – im Claude-Artefakt über „downloads“, sonst als Download.
   Geht das nicht (offline), bleibt der Druckdialog. */
const LIB={};
function lib(src,have){if(have())return Promise.resolve();return LIB[src]||(LIB[src]=new Promise((ok,no)=>{const s=document.createElement('script'),tm=setTimeout(()=>{delete LIB[src];no(new Error('PDF-Bibliothek lädt nicht'))},12000);s.src=src;s.onload=()=>{clearTimeout(tm);ok()};s.onerror=()=>{clearTimeout(tm);delete LIB[src];no(new Error('PDF-Bibliothek nicht ladbar'))};(document.head||body()).appendChild(s)}))}
function briefHtml(sel){const el=$(sel);let img='';try{const m=mapOf(sel),c=m&&(m.cv||m.canvas||(m.host&&m.host.querySelector('canvas')));if(c)img='<img src="'+c.toDataURL('image/png')+'" style="width:100%;border:1px solid #ccc;border-radius:6px">'}catch(e){}
  const r=window.BWF&&window.BWF.DETget&&window.BWF.DETget(sel),tz=window.B&&B.zoneOf?B.zoneOf(r):null,zt=r&&B.zoneTxt?B.zoneTxt((r.site||{}).n,tz,r.t0):'';
  return'<div class="pb-head"><b>Balloon Manager · Fahrtbriefing</b><span>erstellt '+B.zrun(tz,()=>fDH(Date.now()))+'</span></div>'+(zt?'<div class="note">'+esc(zt)+'</div>':'')+img+el.innerHTML.replace(/<button[^>]*>.*?<\/button>/g,'').replace(/<details/g,'<details open')+
    '<div class="note" style="margin-top:10px">Planungshilfe – ersetzt nicht das offizielle Briefing.'+(window.BW_VER?' · v'+window.BW_VER.v:'')+'</div>'}
function printBrief(sel){let box=$('#printbox');if(!box){box=document.createElement('div');box.id='printbox';body().appendChild(box)}box.innerHTML=briefHtml(sel);
  const bd=body();if(bd&&bd.classList)bd.classList.add('printing');setTimeout(()=>{window.print();setTimeout(()=>{if(bd&&bd.classList)bd.classList.remove('printing')},500)},120)}
/* Inhalt des Fahrtdetails in Blöcke teilen (Überschrift + Inhalt bleiben zusammen), damit das PDF nie mitten in einer Grafik umbricht */
function blocks(html){html=html.replace(/<button[^>]*>.*?<\/button>/g,'').replace(/<details/g,'<details open').trim();
  if(/^<div class="card"[^>]*>/.test(html)&&/<\/div>$/.test(html))html=html.replace(/^<div class="card"[^>]*>/,'').replace(/<\/div>$/,'');
  const VOID=/^(br|img|input|hr|meta|link|path|circle|rect|line|polyline|polygon|ellipse|use|stop|text|tspan|g|defs|clippath|lineargradient|title)$/i,re=/<(\/?)([a-zA-Z0-9]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/g,cut=[0];let d=0,m;
  while((m=re.exec(html))){const close=m[1]==='/',tag=m[2].toLowerCase(),self=/\/\s*$/.test(m[3])||(VOID.test(tag)&&!close);
    if(!close&&d===0&&m.index>0&&(tag==='h3'||tag==='details'||(tag==='div'&&/class="[^"]*\b(box|tripsum|liftline)\b/.test(m[3]))))cut.push(m.index);
    if(self||(close&&VOID.test(tag)))continue;if(close){d--;if(d<0)return[html]}else d++}
  if(d!==0)return[html];const out=[];for(let k=0;k<cut.length;k++){const part=html.slice(cut[k],cut[k+1]!=null?cut[k+1]:html.length).trim();if(part)out.push(part)}
  /* eine Überschrift allein bleibt nie am Seitenende stehen */
  for(let k=out.length-2;k>=0;k--)if(/^<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>$/.test(out[k]))out.splice(k,2,out[k]+out[k+1]);return out}
const PDFCSS='position:fixed;left:-12000px;top:0;width:760px;background:#fff;color:#18212d;color-scheme:light;--bg:#fff;--card:#fff;--fg:#18212d;--mut:#5f6b7c;--line:#d6e1ec;--go:#18864b;--warn:#b97a00;--no:#cf2e22;--acc:#008bd2;--acc2:#003a75;--accfg:#fff;--cloud:110,122,140;--b1:#008bd2;--b2:#003a75;font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif';
function facts(sel){const r=window.BWF&&window.BWF.DETget?window.BWF.DETget(sel):null;if(!r||!r.path||r.path.length<2)return null;const p=r.path,a=p[0],e=p[p.length-1],alt=q=>q.alt!=null?q.alt:(q.ft||0)*0.3048,mx=Math.max(...p.map(alt)),dist=B.dist(a.lat,a.lon,e.lat,e.lon),dur=(e.t-a.t)/36e5;
  const pl=(la,lo)=>{try{return window.BWF.placeTxt?window.BWF.placeTxt(la,lo):''}catch(_){return''}};
  return{r,title:r.title||'Fahrt',t0:a.t,t1:e.t,site:(r.site&&r.site.n)||pl(a.lat,a.lon)||'',land:pl(e.lat,e.lon)||e.lat.toFixed(3)+'°, '+e.lon.toFixed(3)+'°',dist,dur,mx,v:dur>0?dist/dur:0,a,e}}
function coverHtml(sel,mapImg){const f=facts(sel),now=new Date(),tile=(l,v,s2)=>'<div style="flex:1 1 30%;min-width:200px;border:1px solid #d6e1ec;border-radius:10px;padding:9px 12px;background:#f5f9fd"><div style="font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#5f6b7c">'+l+'</div><div style="font-size:17px;font-weight:750;color:#003a75;line-height:1.25">'+v+'</div>'+(s2?'<div style="font-size:11.5px;color:#5f6b7c">'+s2+'</div>':'')+'</div>';
  let h='<div style="padding:4px 0 10px"><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#008bd2;font-weight:700">Fahrtbriefing</div><div style="font-size:23px;font-weight:800;color:#003a75;line-height:1.2;margin:2px 0 10px">'+esc(f?f.title:'Fahrt')+'</div>';
  if(f){const hm=x=>Math.floor(x)+':'+String(Math.round((x%1)*60)).padStart(2,'0')+' h';
    h+='<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">'+tile('Start',esc(fDH(f.t0)),esc(f.site.split(' (')[0]))+tile('Landung geplant',esc(fDH(f.t1)),esc(f.land))+tile('Strecke',Math.round(f.dist)+' km','Luftlinie Start – Landung')+tile('Dauer',hm(f.dur),'Ø '+Math.round(f.v)+' km/h')+(window.U&&window.U.unit&&window.U.unit('alt')==='ft'?tile('Grösste Höhe',window.U.fmt('alt',f.mx),'MSL'):tile('Grösste Höhe',Math.round(f.mx/10)*10+' m',Math.round(f.mx/0.3048/100)*100+' ft MSL'))+tile('Erstellt',now.toLocaleDateString('de-CH')+' '+fHM(now.getTime()),'Wetterstand zum Zeitpunkt der Erstellung')+'</div>'}
  if(mapImg)h+='<img src="'+mapImg+'" style="width:100%;border:1px solid #d6e1ec;border-radius:10px;display:block">';
  return h+'</div>'}
const docHtml=()=>{const ln=(l,w)=>'<div style="flex:1 1 '+(w||'45%')+';min-width:180px;margin:0 0 14px"><div style="font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;color:#5f6b7c">'+l+'</div><div style="border-bottom:1px solid #8a97a8;height:22px"></div></div>';
  return'<div style="border:1.5px solid #008bd2;border-radius:10px;padding:12px 14px;margin-top:6px"><div style="font-size:15px;font-weight:800;color:#003a75;margin-bottom:10px">Fahrtdokumentation – nach der Fahrt ausfüllen</div><div style="display:flex;flex-wrap:wrap;gap:0 18px">'+
    ln('Ballon / Kennzeichen')+ln('Pilot (PIC)')+ln('Passagiere / Crew')+ln('Startplatz und Startzeit (tatsächlich)')+ln('Landeort und Landezeit (tatsächlich)')+ln('Fahrzeit / Strecke')+ln('Gas oder Ballast: Start / Rest')+ln('Grösste Höhe / Besonderes im Luftraum')+ln('Wetter wie erwartet? Abweichungen','100%')+ln('Bemerkungen, Vorkommnisse','100%')+ln('Datum, Unterschrift PIC','100%')+'</div></div>'};
const headHtml=()=>'<div style="display:flex;align-items:center;gap:12px;background:linear-gradient(90deg,#003a75,#008bd2);color:#fff;border-radius:10px;padding:9px 14px"><img src="bm_mark.png" style="height:32px;width:32px;border-radius:7px"><div style="font-size:15px;font-weight:800;letter-spacing:.02em">Balloon Manager</div><div style="flex:1"></div><div style="font-size:11.5px;opacity:.92">Wetter · Trajektorien · Flugplanung</div></div>';
/* Aufräumen für das PDF: Knöpfe, Statuszeilen und Hinweise zu Knöpfen raus, aufklappbare Teile offen */
function clean(html){const t=document.createElement('template');if(!t||!('content' in t))return html.replace(/<button[^>]*>.*?<\/button>/g,'');t.innerHTML=html;const R=t.content;
  R.querySelectorAll('button,script,[id^="rob-"],[id^="crew-"],.vm-ctl,.vm-base,[data-nopdf]').forEach(x=>x.remove());R.querySelectorAll('details').forEach(d=>d.setAttribute('open',''));
  const d=document.createElement('div');d.appendChild(R.cloneNode(true));try{tidy(d)}catch(e){}return d.innerHTML}
/* Aufgeräumtes Briefing (David 28.12.2026: «sieht schrecklich unaufgeräumt aus»): Das PDF war ein Abzug der Bildschirmansicht – Titel dreimal, Eingabefelder,
   «i»-Knöpfe, leere Karte, leere Abschnitte, lange Erklärtexte, Reihenfolge wie zufällig. Jetzt: nur Inhalt, feste Reihenfolge
   (Zusammenfassung · Beladung und Sicherheit · Landeraum · Vertikalprofil · Lufträume · Wetter unterwegs · Höhenwind · METAR/TAF), Legenden kurz, keine Beschreibungen. */
function tidy(d){const q=(s,n)=>[...(n||d).querySelectorAll(s)],txt=n=>(n.textContent||'').replace(/\s+/g,' ').trim();
  /* Bedienteile und was nur am Bildschirm Sinn hat */
  q('input,select,textarea,label,details.ib,.rtime,.lymapw,.maplibregl-map,.leaflet-container,.edbar,.noprint,[hidden]').forEach(x=>x.remove());
  q('a').forEach(a=>{if(/^(Karte ein\/aus|Tragkraft)$/.test(txt(a))||!txt(a))a.remove()});
  /* Titel und Eckdaten stehen auf dem Deckblatt */
  q('h2').forEach(h=>{if(/ · /.test(txt(h))&&/\d\d:\d\d/.test(txt(h)))h.remove()});
  q('.row').forEach(r=>{if(!r.querySelector('table,svg,img'))r.remove()});
  /* Erklärtexte raus; von einer Legende bleiben nur die Zuordnungen («x = y») */
  q('.note').forEach(n=>{const t=txt(n);if(!t){n.remove();return}if(n.querySelector('table,svg,img'))return;if(t.length<=120)return;
    const leg=t.split(/(?<=[.;])\s+|\s·\s/).filter(s=>/ = /.test(s)&&s.length<110).slice(0,6);if(leg.length){n.textContent=leg.join(' · ');n.classList.add('pdfleg')}else n.remove()});
  /* leere Tabellen, leere aufklappbare Teile, leere Kästen */
  q('table').forEach(t=>{if(t.rows.length<2)t.remove()});q('.tw').forEach(w=>{if(!w.children.length&&!txt(w))w.remove()});
  q('details').forEach(x=>{const s=x.querySelector('summary'),rest=[...x.children].filter(c=>c!==s);if(!rest.some(c=>txt(c)||c.querySelector('svg,img,canvas')||/^(svg|img|canvas)$/i.test(c.tagName))){const p=document.createElement('div');p.className='pdfnone';p.textContent=s?txt(s):'';x.replaceWith(p)}});
  /* Karten auflösen: Überschrift (H2 → H3) + Inhalt in einer Ebene, damit sauber umbrochen und geordnet werden kann */
  const flat=[];const push=n=>{if(n.nodeType!==1){return}const c=n.classList;if(n.tagName==='DIV'&&(c.contains('card')||c.contains('fl-air')||c.contains('routex')||(n.id&&/^land-/.test(n.id)))){if(c.contains('card')&&(n.hasAttribute('data-wxp')&&n.getAttribute('data-wxp')!=='fahrt'||c.contains('metbox'))){const h=n.querySelector(':scope>h2');if(h){const g=document.createElement('div');g.className='pdfgrp';[...n.childNodes].forEach(k=>{if(k!==h)g.appendChild(k)});if(txt(g)||g.querySelector('svg,img,canvas')){flat.push(h);flat.push(g)}return}}[...n.childNodes].forEach(push)}else if(txt(n)||n.querySelector('svg,img,canvas')||/^(svg|img|canvas)$/i.test(n.tagName))flat.push(n)};[...d.childNodes].forEach(push);
  flat.forEach((n,i)=>{if(n.tagName==='H2'){const h=document.createElement('h3');h.innerHTML=n.innerHTML;flat[i]=h}});
  /* Überschrift ohne Inhalt dahinter (z. B. «Modelle», wenn nichts geladen ist) entfällt */
  for(let i=flat.length-1;i>=0;i--)if(flat[i].tagName==='H3'&&(i===flat.length-1||flat[i+1].tagName==='H3'))flat.splice(i,1);
  /* Abschnitte bilden und ordnen */
  const sec=[];let cur=null;for(const n of flat){if(n.tagName==='H3'){cur={h:txt(n),n:[n]};sec.push(cur)}else if(n.tagName==='DIV'&&/\b(box|tripsum|liftline|tripgas)\b/.test(n.className)){sec.push({h:'§'+(/tripsum/.test(n.className)?'sum':/Landeraum/.test(txt(n).slice(0,12))?'land':'box'),n:[n]});cur=null}else{if(!cur){cur={h:'',n:[]};sec.push(cur)}cur.n.push(n)}}
  /* die Wertetabelle «Wetter unterwegs – alle Werte» gehört zur Grafik «Wetter unterwegs», nicht zum Steuerplan */
  {const wx=sec.find(s=>/^Wetter unterwegs/.test(s.h));if(wx)for(const s of sec)if(s!==wx)for(let i=s.n.length-1;i>=0;i--)if(s.n[i].tagName!=='H3'&&/^Wetter unterwegs –/.test(txt(s.n[i]))){wx.n.push(s.n[i]);s.n.splice(i,1)}}
  const rank=s=>s.h==='§sum'?0:s.h==='§box'?1:s.h==='§land'?2:/^Vertikalprofil/.test(s.h)?3:/^Luftr/.test(s.h)?4:/^Wetter unterwegs/.test(s.h)?5:/^Steuerplan/.test(s.h)?6:/^Höhenwind/.test(s.h)?7:/^Modelle/.test(s.h)?8:/^METAR/.test(s.h)?9:6.5;
  sec.map((s,i)=>({s,i,r:rank(s)})).sort((a,b)=>a.r-b.r||a.i-b.i).forEach((x,k,A)=>{if(x.r===1&&(k===0||A[k-1].r!==1)){const h=document.createElement('h3');h.textContent='Beladung und Sicherheit';d.appendChild(h)}x.s.n.forEach(n=>d.appendChild(n))});
  [...d.childNodes].forEach(n=>{if(n.nodeType!==1||(!flat.includes(n)&&!(n.tagName==='H3'&&n.textContent==='Beladung und Sicherheit')))n.remove()})}
const PDFX='<style>.pdfbox h3{font-size:14px;font-weight:800;color:#003a75;margin:14px 0 6px;padding:5px 9px;border-left:4px solid #008bd2;background:#eef6fc;border-radius:0 6px 6px 0}.pdfbox .box{margin:5px 0}.pdfbox .pdfleg{font-size:11px;color:#5f6b7c;margin:3px 0}.pdfbox .pdfnone{font-size:12px;color:#5f6b7c;margin:4px 0}.pdfbox table{border-collapse:collapse;font-size:11.5px}.pdfbox th,.pdfbox td{position:static!important;box-shadow:none!important;padding:4px 7px;vertical-align:top;border-bottom:1px solid #d6e1ec;text-align:left}.pdfbox th{background:#eef6fc;color:#003a75}.pdfbox table{width:100%}.pdfbox th,.pdfbox td{white-space:normal!important;min-width:0!important;max-width:none!important}.pdfbox td:last-child{min-width:110px!important}.pdfbox .lycard{display:flex!important;gap:14px;align-items:flex-start}.pdfbox .lyhost{flex:1 1 auto;min-width:0}.pdfbox .tw{max-height:none!important;background:none!important}.pdfbox .tw{overflow:visible!important}.pdfbox summary{display:block;list-style:none;font-weight:700;color:#003a75;margin:10px 0 4px}.pdfbox summary::-webkit-details-marker{display:none}.pdfbox .note{white-space:normal}.pdfbox table{page-break-inside:auto}</style>';
async function brief(sel){const el=$(sel);if(!el)return;const msg=$('#crew-'+sel.slice(1)),say=t=>{if(msg)msg.textContent=t};say('PDF wird erstellt …');
  const box=document.createElement('div');box.className='pdfbox';box.style.cssText=PDFCSS;const bdy=body();if(bdy&&bdy.appendChild)bdy.appendChild(box);
  try{await lib('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',()=>window.html2canvas);await lib('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',()=>window.jspdf);
    const J=window.jspdf&&window.jspdf.jsPDF;if(!J)throw new Error('PDF-Bibliothek fehlt');
    let mapImg='',mapW=0,mapH=0;try{const m=mapOf(sel),c=m&&(m.cv||m.canvas||(m.host&&m.host.querySelector('canvas')));if(c&&c.width){mapImg=c.toDataURL('image/jpeg',0.9);mapW=c.width;mapH=c.height}}catch(e){try{console.warn('Briefing: Karte nicht übernommen',e)}catch(_){}}
    /* Block rendern und dabei merken, wo geschnitten werden darf: unter jeder Tabellenzeile (mit Kopfzeile zum Wiederholen) und zwischen Absätzen – nie in einer Grafik.
       Breite Tabellen: Block breiter rendern und als Ganzes verkleinern, statt rechts abzuschneiden. */
    const snap=async html=>{box.style.width='760px';box.innerHTML=PDFX+'<div class="pdfblk" style="padding:0 0 8px">'+html+'</div>';if(window.BWI&&window.BWI.apply)window.BWI.apply(box);
      const inner=box.querySelector('.pdfblk'),wide=Math.max(inner.scrollWidth,...[...box.querySelectorAll('table')].map(t=>t.scrollWidth+2));if(wide>764)box.style.width=Math.min(1500,wide+4)+'px';
      const B0=box.getBoundingClientRect().top,S=2,rel=r=>[(r.top-B0)*S,(r.bottom-B0)*S],cuts=[],zones=[];
      box.querySelectorAll('canvas,svg,img').forEach(g=>{const r=g.getBoundingClientRect();if(r.height>40&&!(g.closest('svg')&&g.closest('svg')!==g))zones.push(rel(r))});
      box.querySelectorAll('table').forEach(tb=>{const rows=[...tb.rows];if(!rows.length)return;const h0=rows[0].querySelector('th')?rel(rows[0].getBoundingClientRect()):null;
        rows.forEach((tr,i)=>{const y=rel(tr.getBoundingClientRect())[1];cuts.push({y,hdr:h0&&i<rows.length-1&&i>0?h0:null})})});
      const walk=(n,dp)=>{[...(n.children||[])].forEach(c=>{if(c.tagName==='STYLE')return;const r=c.getBoundingClientRect();if(r.height>0&&!/^(H1|H2|H3|H4|SUMMARY|LABEL)$/.test(c.tagName))cuts.push({y:rel(r)[1],hdr:null});if(dp<3&&!/^(TABLE|SVG|CANVAS|IMG)$/i.test(c.tagName))walk(c,dp+1)})};walk(inner,0);
      const ok=cuts.filter(c=>!zones.some(z=>c.y>z[0]+2&&c.y<z[1]-2)).sort((a,b)=>a.y-b.y);
      const cv=await window.html2canvas(box,{scale:S,backgroundColor:'#ffffff',logging:false,useCORS:true});cv.cuts=ok;cv.graphic=zones.some(z=>z[1]-z[0]>cv.height*0.5);return cv};
    const hdr=await snap(headHtml()),pdf=new J({unit:'mm',format:'a4'}),ML=10,IW=190,TOP=10,BOT=283,HH=hdr.height/(hdr.width/IW),FULL=BOT-(TOP+HH+4);let y=0,pages=1;
    const head=()=>{pdf.addImage(hdr.toDataURL('image/jpeg',0.92),'JPEG',ML,TOP,IW,HH);y=TOP+HH+4},np=()=>{pdf.addPage();pages++;head()};head();
    const crop=(cv,y0,y1)=>{const c=document.createElement('canvas');c.width=cv.width;c.height=Math.max(1,Math.round(y1-y0));c.getContext('2d').drawImage(cv,0,y0,cv.width,c.height,0,0,cv.width,c.height);return c};
    const put=(c,w,h)=>{pdf.addImage(c.toDataURL('image/jpeg',0.9),'JPEG',ML+(IW-w)/2,y,w,h);y+=h+1};
    async function place(html){const cv=await snap(html);if(!cv||!cv.width||!cv.height)return;const k=cv.width/IW,hmm=cv.height/k;
      if(hmm<=BOT-y)return put(cv,IW,hmm);
      const avail=()=>(BOT-y)*k,cuts=cv.cuts.filter(c=>c.y>20&&c.y<cv.height-4);
      /* passt auf eine leere Seite oder enthält vor allem eine Grafik: ganz auf die nächste Seite, notfalls verkleinert */
      /* Grafik passt knapp nicht mehr: bis auf 60 % verkleinert auf dieselbe Seite, statt eine halbe Seite leer zu lassen (PDF David 29.12.2026) */
      if(cv.graphic&&BOT-y>=hmm*0.6&&BOT-y>70){const f=(BOT-y-1)/hmm;return put(cv,IW*f,hmm*f)}
      if(hmm<=FULL||cv.graphic||!cuts.length){if(y>TOP+HH+6)np();if(hmm<=FULL)return put(cv,IW,hmm);const f=FULL/hmm;return put(cv,IW*f,FULL)}
      /* lang (Tabelle): an Zeilengrenzen auf mehrere Seiten, Kopfzeile wird wiederholt */
      if(!cuts.some(c=>c.y<=avail())||BOT-y<40)np();
      let py=0,rep=null;
      while(py<cv.height-2){let room=avail();if(rep){const hc=crop(cv,rep[0],rep[1]);put(hc,IW,(rep[1]-rep[0])/k);room=avail()}
        let c=cv.height-py<=room?{y:cv.height,hdr:null}:null;if(!c){const cand=cuts.filter(x=>x.y>py+10&&x.y<=py+room);c=cand.length?cand[cand.length-1]:{y:py+Math.floor(room),hdr:null}}
        const seg=crop(cv,py,c.y);put(seg,IW,(c.y-py)/k);py=c.y;rep=c.hdr;if(py<cv.height-2)np()}}
    const f0=facts(sel);
    const parts=[coverHtml(sel,'')].concat(blocks(clean(el.innerHTML+((window.BWFL&&window.BWFL.wxEl&&window.BWFL.wxEl(sel)||{}).innerHTML||''))).map(b=>'<div class="pdfsec">'+b+'</div>'),[docHtml()]);
    say('PDF wird erstellt … 1 / '+parts.length);await place(parts[0]);
    /* Karte: nie zerschneiden – so gross, wie sie auf die erste Seite passt */
    if(mapImg){const ar=mapH/mapW;let w=IW,h=IW*ar;if(h>BOT-y){h=BOT-y;w=h/ar}if(w<120){np();w=IW;h=IW*ar;if(h>FULL){h=FULL;w=h/ar}}pdf.addImage(mapImg,'JPEG',ML+(IW-w)/2,y,w,h);y+=h+3}
    for(let i=1;i<parts.length;i++){say('PDF wird erstellt … '+(i+1)+' / '+parts.length);await place(parts[i])}
    if(pdf.setPage&&pdf.text)for(let p=1;p<=pages;p++){pdf.setPage(p);pdf.setFontSize(7.5);pdf.setTextColor(95,107,124);pdf.text('© David Strasmann · Balloon Manager · Planungshilfe – ersetzt nicht das offizielle Briefing'+(window.BW_VER?' · v'+window.BW_VER.v:''),ML,291);pdf.text('Seite '+p+' / '+pages,200,291,{align:'right'})}
    const d=new Date(f0?f0.t0:Date.now()),p2=n=>String(n).padStart(2,'0'),nm=f0&&f0.site?'_'+f0.site.split(' (')[0].replace(/[^A-Za-z0-9äöüÄÖÜ]+/g,'-').replace(/^-|-$/g,''):'',fn='Fahrtbriefing'+nm+'_'+d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'_'+p2(d.getHours())+p2(d.getMinutes())+'.pdf';
    const okS=await W.saveFile(fn,pdf.output('blob'),'application/pdf',null);if(!okS)throw new Error('Speichern nicht möglich');say('PDF gespeichert: '+fn+' ('+pages+' Seiten)')}
  catch(e){say(String(e&&e.message||e)+' – Druckdialog wird geöffnet.');try{printBrief(sel)}catch(_){}}
  finally{if(box.remove)box.remove()}}

/* ---------- Crew-Link: Fahrweg kompakt in der Adresse (#crew=…) ---------- */
/* lange Fahrten (Gasballon bis 72 h) gröber abtasten, damit der Stand unter 8000 Zeichen bleibt */
function enc(r){for(const m of[10,20,30,45,60,90]){const x=enc1(r,m);if(x.length<7900||m===90)return x}}
/* Knickpunkte der Höhe (Douglas-Peucker über Zeit/Höhe, Toleranz tol m): Phasenwechsel der Standardfahrt (Ende tief, Ende Steigen, Ende oben) fallen sonst
   zwischen zwei 10-min-Punkte – das Profil zeigte dann ein gerades Steigen bis zur Spitze und kein «oben bleiben» (Meldung David 17.12.) */
function knees(p,tol){const z=q=>q.alt!=null?q.alt:(q.ft||0)*0.3048,k=new Set([0,p.length-1]),st=[[0,p.length-1]];
  while(st.length){const[a,b]=st.pop();if(b-a<2)continue;const ta=p[a].t,tb=p[b].t,za=z(p[a]),zb=z(p[b]);let m=-1,md=tol;
    for(let i=a+1;i<b;i++){const f=tb>ta?(p[i].t-ta)/(tb-ta):0,d=Math.abs(z(p[i])-(za+(zb-za)*f));if(d>md){md=d;m=i}}
    if(m>0){k.add(m);st.push([a,m],[m,b])}}
  return k}
function enc1(r,step){const p=r.path,out=[],K=knees(p,15*step/10);let la=0,lo=0,t=Math.round(p[0].t/60000),z=0,last=-1e18;
  out.push(t);for(let i=0;i<p.length;i++){const q=p[i];if(q.t-last<step*60000&&q!==p[p.length-1]&&!K.has(i))continue;last=q.t;const LA=Math.round(q.lat*1e4),LO=Math.round(q.lon*1e4),T=Math.round(q.t/60000),Z=Math.round((q.alt!=null?q.alt:(q.ft||0)*0.3048)/10);out.push(LA-la,LO-lo,T-t,Z-z);la=LA;lo=LO;t=T;z=Z}
  return btoa(out.join(',')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function dec(s){const a=atob(s.replace(/-/g,'+').replace(/_/g,'/')).split(',').map(Number),p=[];let t=a[0],la=0,lo=0,z=0;for(let i=1;i+3<a.length;i+=4){la+=a[i];lo+=a[i+1];t+=a[i+2];z+=a[i+3];p.push({lat:la/1e4,lon:lo/1e4,t:t*60000,alt:z*10})}return p}
async function crew(sel){const r=window.BWF&&window.BWF.DETget?window.BWF.DETget(sel):null;const msg=$('#crew-'+sel.slice(1));if(!r||!r.path){if(msg)msg.textContent='keine Fahrt gewählt';return}
  const u=location.origin+location.pathname+'#crew='+enc(r)+'&n='+encodeURIComponent((r.title||'Fahrt').slice(0,60));
  try{await navigator.clipboard.writeText(u);if(msg)msg.textContent='Link kopiert – an die Crew schicken (die Crew braucht Zugang zur Seite).'}catch(e){if(msg)msg.innerHTML='Link: <input value="'+esc(u)+'" style="width:320px" onclick="this.select()">'}}
function crewView(){const m=/#crew=([^&]+)(?:&n=([^&]*))?/.exec(location.hash);if(!m)return;let p;try{p=dec(m[1])}catch(e){return}if(p.length<2)return;
  const n=decodeURIComponent(m[2]||'Geplante Fahrt'),e=p[p.length-1];
  const ov=document.createElement('div');ov.id='crewview';ov.innerHTML='<div class="card"><h2>Für die Crew: '+esc(n)+'</h2><div class="note">Start '+fDH(p[0].t)+' · geplante Landung '+fDH(e.t)+' bei '+e.lat.toFixed(3)+', '+e.lon.toFixed(3)+' · <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+e.lat.toFixed(5)+','+e.lon.toFixed(5)+'">Route zum Landeraum (Google Maps)</a> · <button id="crew-close">zum Tool</button></div><div id="crew-map" style="height:70vh"></div><div class="tw"><table><tr><th>Zeit</th><th>Position</th><th>Höhe</th></tr>'+
    p.filter((q,i)=>i%3===0||i===p.length-1).map(q=>'<tr><td>'+fDH(q.t)+'</td><td><a target="_blank" rel="noopener" href="https://www.google.com/maps?q='+q.lat.toFixed(5)+','+q.lon.toFixed(5)+'">'+q.lat.toFixed(3)+', '+q.lon.toFixed(3)+'</a></td><td>'+q.alt+' m</td></tr>').join('')+'</table></div><div class="note">Plan aus der Wetterprognose – der Ballon kann davon abweichen. Landeraum mit dem Piloten abstimmen.</div></div>';
  body().appendChild(ov);$('#crew-close').onclick=()=>{ov.remove();history.replaceState(null,'',location.pathname)};
  setTimeout(()=>{try{const M=new window.VMap($('#crew-map'),{eu:true});M.setOverlay({lines:[{pts:p,color:'#008bd2',width:3.4,label:'Plan'}],marks:[{lat:p[0].lat,lon:p[0].lon,label:'Start '+fHM(p[0].t),color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung '+fDH(e.t),color:'#c0392b',kind:'land'}]},window.boundsOf(p,0.3,0.2),'crew')}catch(err){}},300)}

/* ---------- Neuplanung in der Luft: ab aktueller Position, Höhe, Restballast/-gas mit dem neusten Modelllauf ----------
   Seit 16.12.2026 nur noch im Cockpit (cockpit.js, Abschnitt «Neu planen in der Luft») – in der Planung steht sie nicht mehr (Entscheid David).
   Die Rechnung ist unverändert: rpCalc(kind, {pos:{lat,lon}, alt, h, bal, fuel}) → Fahrt r (Gas: Ballast, Heissluft/Eco: Gas). Eingaben bleiben unter SET.replan[kind]. */
/* Welcher Ballon? Immer der im jeweiligen Reiter gewählte: Gasballon → Gasballon aus Schritt «Ballon», Weitfahrt → Heissluftballon aus Schritt «Ballon». */
function rpBall(kind){try{if(kind==='eco'){const E=SET.eco||{},b=W.ballOf?W.ballOf(E.ball):null;return b?(W.ballLbl?W.ballLbl(b):(b.id||E.ball))+' · '+b.vol+' m³':String(E.ball||'Heissluftballon')}if(kind==='gas'){const G=SET.gas||{},b=(G.balloons||[]).find(x=>x.id===G.ball)||(G.balloons||[])[0];return b?(b.reg?b.reg+' · ':'')+b.id+' · '+b.volume+' m³':'Gasballon'}
    const id=(SET.lift||{}).ball,b=W.ballOf?W.ballOf(id):null;return b?(W.ballLbl?W.ballLbl(b):(b.id||id))+' · '+b.vol+' m³':String(id||'Heissluftballon')}catch(e){return kind==='gas'?'Gasballon':'Heissluftballon'}}
function rpCfg(kind){const c=SET.replan||{};if(c.gas||c.hot||c.eco)return c[kind]||{};return c}/* alte Ablage: ein gemeinsamer Satz */
function rpFuel0(kind){let fuel0=200;if(kind==='eco'){try{const S=window.BWE.setup();if(S&&S.fuelL>0)fuel0=Math.round(S.fuelL)}catch(e){}}else if(kind!=='gas'){try{const R=W.liftCalc(SET.lift);if(R&&R.fuelL>0)fuel0=Math.round(R.fuelL)}catch(e){}}return fuel0}
/* Vorgaben für die Eingabe im Cockpit: gespeicherte Werte, sonst Ballast halb voll bzw. Gas aus der Tragkraft */
function rpDef(kind){const G=SET.gas||{},c=rpCfg(kind),gas=kind==='gas';return{pos:c.pos||'',alt:c.alt||1500,h:c.h||(gas?36:4),bal:gas?(c.bal!=null?c.bal:Math.round((G.ballastKg||700)/2)):null,fuel:gas?null:(c.fuel||rpFuel0(kind))}}
function rpKeep(kind,o){const c=SET.replan&&(SET.replan.gas||SET.replan.hot||SET.replan.eco)?SET.replan:{};c[kind]=Object.assign({},c[kind]||{},o);SET.replan=c;try{W.saveSet()}catch(e){}}
async function rpCalc(kind,o){const pos=o.pos,alt=+o.alt||1500,h=+o.h||12,bal=o.bal!=null&&o.bal!==''?+o.bal:null,fuel=o.fuel!=null&&o.fuel!==''?+o.fuel:null;
  const F0=window.BWF;let r,F;const t0=Date.now();
    if(kind==='gas'){F0.FG.gas.F=null;F=F0.FG.gas.F=await F0.grid(F0.GGRID,F0.GPL,false);const G=Object.assign({},FAR.GAS0,SET.gas,{maxH:h,ballastKg:Math.max(0,bal||0)+((SET.gas&&SET.gas.reserveKg)||50)});
      const pot=FAR.gasPot(F,pos.lat,pos.lon,t0,Math.min(F.tv1,t0+h*36e5),G,G.maxFt||16000);r=FAR.gasSim(F,pos.lat,pos.lon,t0,G,{K:60,pot,startFt:Math.round(alt/0.3048)});r.kind='gas';r.site={n:'Position '+fHM(t0),lat:pos.lat,lon:pos.lon}}
    else if(kind==='eco'){/* Eco Flight: gleiche Rechnung wie im Reiter (wenig Gas pro km), Start in der Luft mit dem Restgas */
      const BE=window.BWE,E=SET.eco,S=BE.setup();F=await BE.field(Math.max(2,Math.ceil(h/24)+1));let idx=null;try{await F0.loadAirEU();idx=F0.FG.gas.idx||null}catch(_){}
      const su=B.sunTimes(t0,pos.lat,pos.lon),fl=Math.max(0,fuel==null?S.fuelL:fuel),el=B.elev(pos.lat,pos.lon);
      const O={lat:pos.lat,lon:pos.lon,elev:el!=null?el:Math.max(0,alt-300),alt0:alt,t0,night:!!E.night,tLand:Math.min(t0+h*36e5,E.night?t0+18*36e5:su.set-(E.sunBuf||30)*60000+20*60000),sunBuf:E.sunBuf,maxAlt:E.maxAlt,clr:E.clr,kmh:E.kmh,V:S.b.vol,
        m0:S.m0-(S.fuelL-fl)*0.51,fuelL:fl,resL:S.resL,launchKg:0,idx,cloud:W.cloudOpt(),shear:W.shearLim(),K:70};
      if(!(O.tLand>t0+15*60000))throw new Error('Keine Fahrzeit mehr bis zur Landung vor Sonnenuntergang');
      try{O.pot=FAR.hotPot(F,pos.lat,pos.lon,t0,O.tLand+36e5,{maxAlt:E.maxAlt,clr:E.clr,sunBuf:E.night?null:(E.sunBuf||30)})}catch(_){}
      r=BE.ecoSim(F,O);if(r){r.kind='hot';r.site={n:'Position '+fHM(t0),lat:pos.lat,lon:pos.lon}}}
    else{F0.FG.weit.F=null;F=await F0.weitField();const o={maxH:h,maxAlt:(SET.far&&SET.far.maxAlt)||4000,clr:(SET.far&&SET.far.clr)||300,tLand:Math.min(t0+h*36e5,B.sunTimes(t0,pos.lat,pos.lon).set),sunBuf:null};
      const pot=FAR.hotPot(F,pos.lat,pos.lon,t0,o.tLand,o);r=FAR.longSim(F,pos.lat,pos.lon,alt,t0,Object.assign({},o,{pot,K:60}));r.kind='hot';r.site={n:'Position '+fHM(t0),lat:pos.lat,lon:pos.lon}}
  if(!r||!r.ok)throw new Error((r&&r.why)||'keine Fortsetzung gefunden');
  r.rpTitle='Neu geplant ab '+fHM(t0)+' · '+Math.round(r.dist)+' km';return r}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  const b=t.closest('[data-brief]');if(b){brief(b.dataset.brief);return}
  const c=t.closest('[data-crew]');if(c){crew(c.dataset.crew);return}});
/* Ballon oben gewechselt → Anzeige hier nachführen (Eingaben bleiben stehen) */
document.addEventListener('change',e=>{const t=e.target;if(t&&t.closest&&t.closest('[data-lskind]'))setTimeout(()=>{if(document.querySelectorAll)document.querySelectorAll('[data-rpball]').forEach(el=>{el.textContent=rpBall(el.dataset.rpball)})},50)});

/* ---------- Offline: Service Worker (nur auf der eigenen Seite, nicht im Claude-Artefakt) ---------- */
function offline(){if(!('serviceWorker' in navigator)||(window.claude&&window.claude.use)||location.protocol!=='https:')return;navigator.serviceWorker.register('sw.js').catch(()=>{})}
function boot(){crewView();offline()}
window.BWP={brief,tidy,clean,blocks,facts,crew,enc,dec,crewView,rpCalc,rpDef,rpKeep,rpBall,rpFuel0};
if(document.readyState!=='loading')setTimeout(boot,0);else document.addEventListener('DOMContentLoaded',boot);
})();
