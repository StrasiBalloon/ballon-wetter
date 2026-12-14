/* Tutorial: jedes Element, auf das die Tour zeigt, muss es in der App noch geben; die Anleitung (hilfe.html) muss zu den Tour-Texten passen.
   Schlägt fehl, wenn eine Änderung an der App das Tutorial überholt hat – dann tour.js anpassen und node tools/hilfe.js laufen lassen. */
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(R,'tour.js'),'utf8');const T=new Function(src.slice(src.indexOf('const T={'),src.indexOf('const NAME='))+';return T')();
const code=fs.readdirSync(R).filter(f=>/\.(js|html)$/.test(f)&&f!=='tour.js'&&f!=='hilfe.html').map(f=>fs.readFileSync(path.join(R,f),'utf8')).join('\n');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}};
for(const k in T)for(const st of T[k]){if(!st.s)continue;
  for(const id of st.s.match(/#[\w-]+/g)||[]){const x=id.slice(1);ok(new RegExp('id=\\\\?["\']'+x+'\\\\?["\']|id=\\\\?"\'\\+?[^"]*'+x).test(code)||code.includes("'#"+x+"'")||code.includes('id="'+x),'Tour '+k+' «'+st.t+'»: Element '+id+' gibt es in der App nicht mehr')}
  for(const c of st.s.match(/\.[\w-]+/g)||[])ok(code.includes(c.slice(1)),'Tour '+k+' «'+st.t+'»: Klasse '+c+' gibt es nicht mehr');
  for(const a of st.s.match(/\[data-[\w-]+/g)||[])ok(code.includes(a.slice(1)+'='),'Tour '+k+' «'+st.t+'»: Attribut '+a.slice(1)+' gibt es nicht mehr');
  for(const a of st.s.match(/\[data-tab=([\w-]+)\]/g)||[])ok(code.includes('data-tab="'+a.slice(10,-1)+'"'),'Tour '+k+': Reiter '+a+' fehlt')}
/* Reiter ohne Tour? */
for(const m of fs.readFileSync(path.join(R,'index.html'),'utf8').matchAll(/<section id="t-([a-z]+)"/g))ok(!!T[m[1]],'Reiter «'+m[1]+'» hat keine Tour');
/* Anleitung aktuell? */
const h=fs.readFileSync(path.join(R,'hilfe.html'),'utf8'),MSHOW=/export const MINA_SHOW = true/.test(fs.readFileSync(path.join(R,'lib','plans.js'),'utf8'));
for(const k in T)for(const st of T[k].filter(x=>!x.mina))ok(h.includes(st.x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')),'Anleitung veraltet (node tools/hilfe.js): «'+st.t+'»');
for(const k in T)for(const st of T[k].filter(x=>x.mina))ok(h.includes(st.t)===MSHOW,'Mina in der Anleitung nur mit MINA_SHOW (lib/plans.js): '+(MSHOW?'gezeigt':'ausgeblendet'));
ok(/x\.mina\|\|\(window\.BWMINA/.test(fs.readFileSync(path.join(R,'tour.js'),'utf8')),'Tour: Mina-Schritt nur, wenn Mina für das Konto an ist');
/* «Annahmen & Grenzen» und «Log» sind keine Reiter mehr, sondern Abschnitte unter Einstellungen */
{const ix=fs.readFileSync(path.join(R,'index.html'),'utf8');ok(!/data-tab="(annahmen|log)"/.test(ix)&&!/id="t-(annahmen|log)"/.test(ix)&&/<details class="card setx" id="annahmen">/.test(ix)&&/id="set-log" hidden/.test(ix),'Annahmen & Grenzen und Log stehen unter Einstellungen')}
/* Schrittleisten: jedes Ziel (Selektor) gibt es in der App */
for(const m of fs.readFileSync(path.join(R,'index.html'),'utf8').matchAll(/<button type="button" class="pstep" data-go="([^"]+)">([^<]+)</g))for(const g of m[1].split('|'))if(!g.startsWith('text:')){const id=g.slice(1);ok(g[0]==='#'?new RegExp('id=\\\\?["\']'+id).test(code+fs.readFileSync(path.join(R,'index.html'),'utf8')):code.includes(id),'Schrittleiste «'+m[2]+'»: Ziel '+g+' fehlt')}
/* Fahrreiter (Region, Alpen, Weit, Eco, Gas) führen mit flow.js Schritt für Schritt – Schrittleisten im Kopf nur noch in Nachrechnen, Tragkraft, Live, Einstellungen */
ok((fs.readFileSync(path.join(R,'index.html'),'utf8').match(/class="pstep"/g)||[]).length>=16&&!/<ol class="psteps"><li>[^<]/.test(fs.readFileSync(path.join(R,'index.html'),'utf8')),'alle Schrittleisten anklickbar');
console.log(bad?bad+' FEHLER':'alle '+n+' Tutorial-Tests bestanden');process.exit(bad?1:0);
