/* E4: Sonnenzeiten Südhalbkugel, Polarnacht/Mitternachtssonne, Datumsgrenze, grosse Höhe (B.sunTimes). Bezug: gerundete Almanach-Richtwerte (±6 min, G-07), nicht gegen eine amtliche Tabelle geprüft.
   Aufruf: node test/t_sued.js */
globalThis.window=globalThis;require('../core.js');const B=globalThis.B;let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const loc=(t,tz)=>new Intl.DateTimeFormat('de-CH',{timeZone:tz,hour:'2-digit',minute:'2-digit'}).format(t),min=(a,b)=>Math.abs(a-b)/6e4;
const near=(s,hm,tol)=>{const [h,m]=s.split(':').map(Number),[H,M]=hm.split(':').map(Number);return Math.abs(h*60+m-H*60-M)<=tol};
/* Sydney 13.12.: NOAA Aufgang 05:39, Untergang 20:01 (AEDT) */
{const s=B.sunTimes(Date.UTC(2026,11,13,1),-33.87,151.21);ok(near(loc(s.rise,'Australia/Sydney'),'05:39',6)&&near(loc(s.set,'Australia/Sydney'),'20:01',6),'Sydney Sommer: '+loc(s.rise,'Australia/Sydney')+'–'+loc(s.set,'Australia/Sydney'))}
/* Kapstadt 21.6. (Winter Süd): NOAA 07:51–17:44 */
{const s=B.sunTimes(Date.UTC(2026,5,21,10),-33.92,18.42);ok(near(loc(s.rise,'Africa/Johannesburg'),'07:51',6)&&near(loc(s.set,'Africa/Johannesburg'),'17:44',6),'Kapstadt Winter: '+loc(s.rise,'Africa/Johannesburg')+'–'+loc(s.set,'Africa/Johannesburg'))}
/* Polarnacht Tromsø Dezember: kein Tag → kein Startfenster */
{const s=B.sunTimes(Date.UTC(2026,11,13,11),69.65,18.96);ok(!(s.set-s.rise>0),'Tromsø Polarnacht: Tag 0 h (kein Fenster)')}
/* Mitternachtssonne Juni: Tag ≥ 24 h, Landung «vor Sonnenuntergang» nie früher als 24 h nach dem Aufgang */
{const s=B.sunTimes(Date.UTC(2026,5,21,11),69.65,18.96);ok(s.set-s.rise>=24*36e5-6e4,'Tromsø Mitternachtssonne: Tag '+((s.set-s.rise)/36e5).toFixed(1)+' h')}
/* Datumsgrenze: zwei Punkte 0,2° auseinander (179,9° O und 179,9° W), im selben Augenblick (Ortsmittag) – derselbe Sonnenaufgang (±5 min) */
{const a=B.sunTimes(Date.UTC(2026,11,13,0),-18,179.9),b=B.sunTimes(Date.UTC(2026,11,13,0),-18,-179.9);ok(min(a.rise,b.rise)<=5&&min(a.set,b.set)<=5,'Datumsgrenze ±180°: Aufgang gleich ('+Math.round(min(a.rise,b.rise))+' min)')}
/* La Paz (3640 m): Näherung ohne Höhenkorrektur – Aufgang höchstens 6 min nach NOAA (Meereshöhe), also nicht später als echt */
{const s=B.sunTimes(Date.UTC(2026,11,13,16),-16.5,-68.15);ok(near(loc(s.rise,'America/La_Paz'),'05:53',6),'La Paz: Aufgang '+loc(s.rise,'America/La_Paz')+' (Meereshöhen-Formel)')}
/* Denver am Abend (19:00 Ortszeit = 02:00 UTC am Folgetag): Sonnenuntergang desselben Abends (16:3x), nicht der von morgen */
{const t=Date.UTC(2026,11,14,2),s=B.sunTimes(t,39.74,-104.99);ok(s.set<t&&near(loc(s.set,'America/Denver'),'16:38',8),'Denver 19:00 Ortszeit: Untergang '+loc(s.set,'America/Denver')+' liegt davor (Landung danach ungültig)')}
/* Europa unverändert: Hasle 23:45 UTC → Tag des UTC-Datums */
{const t=Date.UTC(2026,11,13,23,45),s=B.sunTimes(t,47.0,7.66);ok(new Date(s.set).getUTCDate()===13,'Hasle 23:45 UTC: Untergang vom 13. (wie bisher)')}
/* Gasballon (Entscheid): alter Weg mit UTC-Tag bleibt wählbar und wird im Gas-Reiter genommen */
{const t=Date.UTC(2026,11,13,22,30),a=B.sunTimes(t,50,40,true),b=B.sunTimes(t,50,40);ok(new Date(a.set).getUTCDate()===13&&new Date(b.set).getUTCDate()===14&&/sunTimes\(now\+d\*864e5,s\.lat,s\.lon,true\)/.test(require('fs').readFileSync(__dirname+'/../far.js','utf8')),'Gasballon: UTC-Tag wie bisher (utcDay), Gas-Reiter nutzt ihn')}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Sonnen-/Südhalbkugel-Tests bestanden');process.exit(bad?1:0);
