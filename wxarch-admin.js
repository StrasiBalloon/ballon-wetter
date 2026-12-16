/* Wetterarchiv – Zustand (nur für den Betreiber: diese Datei liefert der Server nur nach der Admin-Prüfung aus, sonst 404).
   Wird von admin.html erst geladen, wenn /api/wxarch?status=1 geantwortet hat. Zeigt je Tag und Modell die belegten Stunden, Grösse, meteoblue-Abrufe und den letzten Lauf. */
(function(){'use strict';
window.BWXA=function(st){const main=document.querySelector('main');if(!main||document.getElementById('wxa'))return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),days=Object.keys(st.d||{}).sort().reverse(),cols=[];
  const act=m=>st.arch?st.arch.includes(m.id):days.some(d=>m.reg.some(r=>st.d[d][m.id+'|'+r]));
  for(const m of st.models)if(act(m))for(const r of m.reg)cols.push([m.id+'|'+r,m.name+(m.reg.length>1||r==='mb'?' '+(r==='alp'?'Schweiz':r==='eu'?'Europa':'Schweiz'):'')]);
  let tot=0;for(const d of days)for(const k in st.d[d])tot+=st.d[d][k].b||0;
  const L=st.last,fT=t=>t?new Date(t).toLocaleString('de-CH',{dateStyle:'short',timeStyle:'short'}):'–';
  const el=document.createElement('div');el.className='card';el.id='wxa';
  el.innerHTML='<h2>Wetterarchiv</h2><p class="note">Archivierte Modelle: '+(cols.length?[...new Set(cols.map(c=>c[1].replace(/ (Schweiz|Europa)$/,'')))].join(', '):'keine')+' ('+st.keep+' Tage rollierend, GitHub-Lauf «Wetterarchiv»; die übrigen Modelle holt Nachrechnen bei Open-Meteo). Je Zelle: belegte Stunden von 24. Grau = fehlt. Speicher gesamt ≈ '+Math.round(tot/1048576*10)/10+' MB.</p>'+
    '<p class="note">Letzter Lauf: '+(L?fT(L.at)+' · '+L.bloecke+' Blöcke · '+L.stunden+' Stunden · neue Läufe '+(L.neu||0)+' · Open-Meteo '+L.om+' (gewichtet) · meteoblue '+L.mb+' Abrufe · übersprungen '+L.uebersprungen+' · gelöscht '+L.geloescht+' · Fehler '+L.fehler+' · '+L.dauer+' s':'noch keiner')+'</p>'+
    '<div class="scroll" style="overflow:auto"><table><tr><th>Tag</th>'+cols.map(c=>'<th>'+esc(c[1])+'</th>').join('')+'<th>meteoblue-Abrufe</th></tr>'+
    (days.length?days.map(d=>'<tr><td>'+esc(d)+'</td>'+cols.map(c=>{const x=st.d[d][c[0]];return'<td style="'+(x?x.n>=24?'':'color:#b97a00':'color:#999')+'">'+(x?x.n+' h · '+Math.round(x.b/1024)+' KB':'–')+'</td>'}).join('')+'<td>'+((st.mb||{})[d]||0)+'</td></tr>').join(''):'<tr><td colspan="'+(cols.length+2)+'" class="note">Noch keine Daten – der Lauf ist noch nicht freigegeben oder hat noch nicht geschrieben.</td></tr>')+'</table></div>';
  const ref=document.getElementById('msg');main.insertBefore(el,ref||null)};
})();
