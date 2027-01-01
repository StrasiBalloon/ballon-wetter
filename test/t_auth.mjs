import { createRequire as __cr } from 'node:module';const require=__cr(import.meta.url);const R=new URL('..',import.meta.url).pathname;
const prof=await import(R+'functions/api/auth/profile.js'),mw=await import(R+'functions/_middleware.js'),reg=await import(R+'functions/api/auth/register.js'),login=await import(R+'functions/api/auth/login.js'),forgot=await import(R+'functions/api/auth/forgot.js'),reset=await import(R+'functions/api/auth/reset.js'),me=await import(R+'functions/api/me.js'),adm=await import(R+'functions/api/admin/users.js'),use=await import(R+'functions/api/use.js');
const store=new Map();
const CACHE={get:async(k,o)=>{const v=store.get(k);return v==null?null:(o&&o.type==='json'?JSON.parse(v):v)},put:async(k,v)=>{store.set(k,v)},delete:async k=>{store.delete(k)},list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
const env={CACHE};let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const H='https://dev.balloonmanager.com';
const rq=(path,o={})=>new Request(H+path,{method:o.body?'POST':(o.method||'GET'),headers:Object.assign({'content-type':'application/json'},o.cookie?{cookie:o.cookie}:{},o.h||{}),body:o.body?JSON.stringify(o.body):undefined});
const ck=r=>(r.headers.get('set-cookie')||'').split(';')[0];
const route=async(path,o)=>{const map={'/api/me':me.onRequest,'/api/admin/users':o&&o.body?adm.onRequestPost:adm.onRequestGet};let seen=null;
  const r=await mw.onRequest({request:rq(path,o),env,next:async q=>{seen=q||rq(path,o);return map[path]?map[path]({request:seen,env}):new Response('APP')}});return{r,seen}};
// Türsteher
let x=await route('/');ok(x.r.status===302&&x.r.headers.get('location')===H+'/de/','ohne Anmeldung: Startseite → Einstiegsseite (deutsch)');
x=await route('/',{h:{'accept-language':'fr-CH,fr;q=0.9,en;q=0.5'}});ok(x.r.headers.get('location')===H+'/fr/','Einstiegsseite in der Sprache des Browsers (fr)');
x=await route('/fahrten.html');ok(x.r.status===302&&x.r.headers.get('location')===H+'/login.html','andere App-Seite ohne Anmeldung → Anmeldung');
x=await route('/api/get');ok(x.r.status===401,'Schnittstelle ohne Anmeldung → 401');
x=await mw.onRequest({request:new Request('https://www.balloonmanager.com/'),env,next:async q=>new Response(q===undefined?'PASS':'CHANGED')});ok(await x.text()==='PASS','Hauptseite: Türsteher greift nicht ein');
ok((await (await me.onRequest({request:new Request('https://www.balloonmanager.com/api/me'),env})).json()).auth===false,'Hauptseite: /api/me meldet auth:false');
// Registrieren
let r=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Test',name:'Pilot',email:'Pilot@Example.org',passwort:'kurz',agb:true,mails:true}}),env});ok(r.status===400,'zu kurzes Passwort abgelehnt');
r=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Test',name:'Pilot',email:'Pilot@Example.org',passwort:'geheim-1234'}}),env});ok(r.status===400,'ohne Nutzungsbedingungen abgelehnt');
r=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Test',name:'Pilot',email:'Pilot@Example.org',passwort:'geheim-1234',agb:true,mails:true}}),env});let j=await r.json(),c1=ck(r);
ok(j.ok&&j.me.plan==='full'&&j.me.trial&&j.me.tabs===null&&Math.round((j.me.until-Date.now())/864e5)===30&&c1.startsWith('bm_s='),'Registrierung → 30 Tage Vollversion zum Testen, Sitzung gesetzt');
ok(!store.get('u:pilot@example.org').includes('geheim-1234'),'Passwort steht nicht im Klartext im Speicher');
{let q=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'O',name:'M',email:'ohne@example.org',passwort:'geheim-1234',agb:true}}),env});ok(q.status===400,'Registrierung ohne Einverständnis zu System-E-Mails abgelehnt');
 ok(j.me.mails===true&&JSON.parse(store.get('u:pilot@example.org')).mailsAt>0,'Einverständnis zu System-E-Mails wird gespeichert');
 q=await prof.onRequestPost({request:rq('/api/auth/profile',{cookie:c1,body:{vorname:'Testi',name:'Pilot',tel:'079 000 00 00',ort:'Hasle',mails:false}}),env});let pj=await q.json();
 ok(pj.ok&&pj.me.vorname==='Testi'&&pj.me.tel==='079 000 00 00'&&pj.me.ort==='Hasle'&&pj.me.mails===false,'Profil ändern: Name, Telefon, Ort, Benachrichtigungen aus');
 q=await prof.onRequestPost({request:rq('/api/auth/profile',{cookie:c1,body:{vorname:'Testi',name:'Pilot',alt:'falsch-123',neu:'neu-geheim-99'}}),env});ok(q.status===401,'neues Passwort nur mit richtigem bisherigen');
 q=await prof.onRequestPost({request:rq('/api/auth/profile',{cookie:c1,body:{vorname:'Test',name:'Pilot',alt:'geheim-1234',neu:'neu-geheim-99',mails:true}}),env});const c2=ck(q);pj=await q.json();
 ok(pj.ok&&c2.startsWith('bm_s=')&&c2!==c1,'Passwort geändert, neue Sitzung gesetzt');
 q=await prof.onRequestPost({request:rq('/api/auth/profile',{cookie:c1,body:{vorname:'X',name:'Y'}}),env});ok(q.status===401,'alte Sitzung gilt nach Passwortwechsel nicht mehr');
 q=await prof.onRequestPost({request:rq('/api/auth/profile',{cookie:c2,body:{vorname:'Test',name:'Pilot',alt:'neu-geheim-99',neu:'geheim-1234'}}),env});c1=ck(q);ok(q.status===200,'Passwort zurückgestellt')}
r=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'A',name:'B',email:'pilot@example.org',passwort:'geheim-1234',agb:true,mails:true}}),env});{const jj=await r.json();ok(r.status===200&&jj.check&&!jj.me&&!r.headers.get('set-cookie'),'doppelte Registrierung: kein neues Konto, keine Sitzung, Antwort verrät nichts')}
x=await route('/',{cookie:c1});ok(x.r.status===200&&x.seen.headers.get('cf-access-authenticated-user-email')==='pilot@example.org','angemeldet → App, E-Mail wird weitergegeben');
x=await route('/',{cookie:c1.slice(0,-3)+'abc'});ok(x.r.status===302,'gefälschte Sitzung abgelehnt');
x=await route('/api/me',{h:{'cf-access-authenticated-user-email':'david@strasmann.eu'}});ok((await x.r.json()).login===false,'untergeschobener Access-Kopf macht niemanden zum Admin');
x=await route('/api/admin/users',{cookie:c1});ok(x.r.status===403,'Verwaltung nur für Admin');
// Anmelden
r=await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'pilot@example.org',passwort:'falsch'}}),env});ok(r.status===401,'falsches Passwort abgelehnt');
r=await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'pilot@example.org',passwort:'geheim-1234'}}),env});ok((await r.json()).ok,'Anmeldung mit richtigem Passwort');
// Passwort vergessen
r=await forgot.onRequestPost({request:rq('/api/auth/forgot',{body:{email:'niemand@example.org'}}),env});const a1=await r.text();
r=await forgot.onRequestPost({request:rq('/api/auth/forgot',{body:{email:'pilot@example.org'}}),env});ok(a1===await r.text(),'Antwort verrät nicht, ob es das Konto gibt');
const q=JSON.parse(store.get('rstq:pilot@example.org')),tok=q.link.split('#')[1];ok(/^[a-f0-9]{64}$/.test(tok)&&q.link.startsWith(H+'/reset.html#'),'ohne Mailversand: Link liegt für den Admin bereit');
ok(![...store.keys()].some(k=>k.includes(tok)),'Link selbst wird nicht als Schlüssel gespeichert (nur Fingerabdruck)');
r=await reset.onRequestPost({request:rq('/api/auth/reset',{body:{token:'0'.repeat(64),passwort:'neues-pw-5678'}}),env});ok(r.status===410,'falscher Link abgelehnt');
r=await reset.onRequestPost({request:rq('/api/auth/reset',{body:{token:tok,passwort:'neues-pw-5678'}}),env});j=await r.json();const c2=ck(r);ok(j.ok&&c2,'neues Passwort gesetzt');
r=await reset.onRequestPost({request:rq('/api/auth/reset',{body:{token:tok,passwort:'nochmal-9999'}}),env});ok(r.status===410,'Link gilt nur einmal');
x=await route('/',{cookie:c1});ok(x.r.status===302,'alte Sitzung nach Passwortwechsel ungültig');
r=await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'pilot@example.org',passwort:'geheim-1234'}}),env});ok(r.status===401,'altes Passwort gilt nicht mehr');
r=await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'pilot@example.org',passwort:'neues-pw-5678'}}),env});ok((await r.json()).ok,'neues Passwort gilt');
// Admin und Tarife
r=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Fremd',name:'X',email:'david@strasmann.eu',passwort:'admin-test-pw',agb:true,mails:true}}),env});ok(r.status===403,'Admin-Konto kann kein Fremder anlegen');
x=await mw.onRequest({request:rq('/api/auth/register',{h:{'x-bm-access':'david@strasmann.eu'},body:{ort:'Testdorf',land:'CH',vorname:'Fremd',name:'X',email:'david@strasmann.eu',passwort:'admin-test-pw',agb:true,mails:true}}),env,next:q=>reg.onRequestPost({request:q,env})});ok(x.status===403,'selbst gesetzter Nachweis-Kopf wird entfernt');
// Cloudflare-Access-Nachweis (signiert) nachbauen
const {subtle}=globalThis.crypto,kp=await subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']),kp2=await subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const pubJwk=Object.assign(await subtle.exportKey('jwk',kp.publicKey),{kid:'k1'}),bu=b=>Buffer.from(b).toString('base64url');
const jwt=async(pl,key)=>{const a=bu(JSON.stringify({alg:'RS256',kid:'k1'}))+'.'+bu(JSON.stringify(pl));return a+'.'+bu(await subtle.sign('RSASSA-PKCS1-v1_5',key||kp.privateKey,new TextEncoder().encode(a)))};
const FA=globalThis.fetch;globalThis.fetch=async(u,o)=>String(u)==='https://square-surf-3457.cloudflareaccess.com/cdn-cgi/access/certs'?new Response(JSON.stringify({keys:[pubJwk]})):FA(u,o);
const good=await jwt({iss:'https://square-surf-3457.cloudflareaccess.com',email:'David@Strasmann.eu',exp:Math.floor(Date.now()/1000)+600});
const regA=(tok,how)=>mw.onRequest({request:rq('/api/auth/register',{h:how==='cookie'?{cookie:'CF_Authorization='+tok}:{'cf-access-jwt-assertion':tok},body:{ort:'Testdorf',land:'CH',vorname:'David',name:'S',email:'david@strasmann.eu',passwort:'admin-test-pw',agb:true,mails:true}}),env,next:q=>reg.onRequestPost({request:q,env})});
r=await regA(await jwt({iss:'https://square-surf-3457.cloudflareaccess.com',email:'david@strasmann.eu',exp:Math.floor(Date.now()/1000)+600},kp2.privateKey));ok(r.status===403,'Access-Nachweis mit fremder Signatur zählt nicht');
r=await regA(await jwt({iss:'https://boese.cloudflareaccess.com',email:'david@strasmann.eu',exp:Math.floor(Date.now()/1000)+600}));ok(r.status===403,'Access-Nachweis eines fremden Teams zählt nicht');
r=await regA(await jwt({iss:'https://square-surf-3457.cloudflareaccess.com',email:'david@strasmann.eu',exp:Math.floor(Date.now()/1000)-5}));ok(r.status===403,'abgelaufener Access-Nachweis zählt nicht');
x=await mw.onRequest({request:new Request('https://www.balloonmanager.com/api/ping',{headers:{'cf-access-jwt-assertion':good,'cf-access-authenticated-user-email':'falsch@example.org'}}),env,next:async q=>new Response(q.headers.get('cf-access-authenticated-user-email'))});ok(await x.text()==='david@strasmann.eu','Hauptseite: E-Mail kommt aus dem geprüften Access-Nachweis');
x=await mw.onRequest({request:new Request('https://www.balloonmanager.com/api/ping',{headers:{'cf-access-jwt-assertion':'a.b.c','cf-access-authenticated-user-email':'david@strasmann.eu'}}),env,next:async q=>new Response(String(q.headers.get('cf-access-authenticated-user-email')))});ok(await x.text()==='null','Hauptseite: ungültiger Nachweis → keine E-Mail');
r=await regA(good,'cookie');globalThis.fetch=FA;
if(0)r=await mw.onRequest({request:rq('/api/auth/register',{h:{'cf-access-authenticated-user-email':'david@strasmann.eu'},body:{ort:'Testdorf',land:'CH',vorname:'David',name:'S',email:'david@strasmann.eu',passwort:'admin-test-pw',agb:true,mails:true}}),env,next:q=>reg.onRequestPost({request:q,env})});const ca=ck(r);j=await r.json();ok(j.me.admin&&j.me.plan==='full'&&j.me.tabs===null,'Admin hat alles frei');
x=await route('/api/admin/users',{cookie:ca,body:{email:'pilot@example.org',plan:'pro',days:30}});ok((await x.r.json()).ok,'Admin setzt Tarif Pro');
x=await route('/api/me',{cookie:c2});j=await x.r.json();ok(j.plan==='pro'&&!j.trial&&['wetter','weit','nach'].every(t=>j.tabs.includes(t))&&!['alpen','gas','eco'].some(t=>j.tabs.includes(t))&&!j.track&&Math.round((j.until-Date.now())/864e5)===30,'Aufwind: Wetterkarte, Weit-/Nachtfahrt, Nachrechnen; ohne Alpen, Gas, Eco; kein Live; 30 Tage ab heute');
const u=JSON.parse(store.get('u:pilot@example.org'));u.until=Date.now()-1000;store.set('u:pilot@example.org',JSON.stringify(u));
x=await route('/api/me',{cookie:c2});j=await x.r.json();ok(j.plan==='pro'&&j.renew&&j.renew.grace===true,'kurz nach Ablauf: noch 3 Tage kulant, Hinweis «Verlängern»');
{const u=JSON.parse(store.get('u:pilot@example.org'));u.until=Date.now()-4*864e5;store.set('u:pilot@example.org',JSON.stringify(u))}
x=await route('/api/me',{cookie:c2});j=await x.r.json();ok(j.plan==='std'&&j.tabs.join()==='region,lift,setup,nach'&&!j.renew,'nach der Frist automatisch Startwiese (Region, Tragkraft, Nachrechnen) – Konto bleibt');
x=await route('/api/admin/users',{cookie:ca});j=await x.r.json();ok(j.users.length===2&&j.resets.length===0,'Verwaltung listet Konten');
// Zahlung an die PayPal-Adresse
const link=await import(R+'functions/api/pay/link.js'),ipn=await import(R+'functions/api/pay/ipn.js'),cfg=await import(R+'functions/api/pay/config.js');
j=await (await cfg.onRequest({env})).json();ok(j.mode==='link'&&j.payTo==='david@strasmann.eu'&&j.prices.pro.m===9&&j.prices.pro.y===79&&j.prices.full.m===19&&j.prices.full.y===169&&j.plans.pro.name.de==='Aufwind'&&j.plans.full.name.fr&&j.trialDays===30,'Pakete aus einer Konfiguration: Aufwind 9/79, Höhenflug 19/169 (Monat/Jahr), Zahlung an die PayPal-Adresse');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{verzicht:true,plan:'full',per:'y',cur:'EUR'}}),env});j=await r.json();const pu=new URL(j.url),tk=pu.searchParams.get('custom');
ok(pu.hostname==='www.paypal.com'&&pu.searchParams.get('business')==='david@strasmann.eu'&&pu.searchParams.get('amount')==='151.20'&&j.full===189&&j.intro===true&&pu.searchParams.get('currency_code')==='EUR'&&pu.searchParams.get('notify_url')===H+'/api/pay/ipn','PayPal-Link: Empfänger, Betrag und Währung vom Server – erstes Jahr in EUR mit Willkommensrabatt 151.20 statt 189');
{const rm=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{verzicht:true,plan:'full',per:'m',cur:'EUR',amt:1,intro:true}}),env}),jm=await rm.json();ok(new URL(jm.url).searchParams.get('amount')==='21.00'&&jm.intro===false,'Monatsabo ohne Rabatt; Betrag oder Rabatt aus dem Browser werden ignoriert');await CACHE.delete('ord:'+jm.tok)}
{const me0=await (await route('/api/me',{cookie:c2})).r.json(),cf=await (await cfg.onRequest({env})).json();ok(me0.intro&&me0.intro.pct===20&&me0.intro.pro===63.2&&me0.intro.full===135.2&&cf.plans.pro.intro.y===63.2&&cf.plans.full.intro.pct===20&&!cf.plans.std.intro,'Rabatt aus einer Quelle: Konto und öffentliche Angaben zeigen 63.20 / 135.20 (20 %)')}
{const P=await import(R+'lib/plans.js');ok(P.introPrice({INTRO_PCT:'25'},'pro')===59.25&&P.priceFor({INTRO_PCT:'0'},'pro','y',{}).amt===79&&!P.introOk({},{team:true})&&!P.introOk({},{pays:[{amt:9}]})&&P.introOk({},{pays:[{id:'manuell',days:30}]}),'INTRO_PCT übersteuert (25 % → 59.25, 0 → kein Rabatt); Team und frühere Zahlung ohne Rabatt, Admin-Freischaltung ohne Betrag zählt nicht als Zahlung');
 ok(P.amtOk({},{plan:'full',per:'y',amt:135.2},'135.20')&&P.amtOk({},{plan:'full',per:'y',amt:135.2},'169')&&!P.amtOk({},{plan:'full',per:'y',amt:135.2},'135.19')&&!P.amtOk({},{plan:'full',per:'y',amt:169},'135.20'),'Betragsprüfung: rabattierter oder voller Preis gilt, weniger nie; Rabatt nur, wenn die Bestellung ihn hatte')}
r=await link.onRequestPost({request:rq('/api/pay/link',{body:{verzicht:true,plan:'full',per:'y',cur:'EUR'}}),env});ok(r.status===401,'Bestellen nur angemeldet');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{plan:'full',per:'y',cur:'EUR'}}),env});ok(r.status===400,'Bestellen nur mit Bestätigung «keine Rückerstattung»');
const F0=globalThis.fetch;let verdict='INVALID';globalThis.fetch=async(u,o)=>{if(String(u).includes('ipnpb.paypal.com'))return new Response(o.body.startsWith('cmd=_notify-validate&')?verdict:'INVALID');return F0(u,o)};
const ipnReq=o=>new Request(H+'/api/pay/ipn',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(Object.assign({payment_status:'Completed',txn_id:'TX1',custom:tk,receiver_email:'david@strasmann.eu',mc_gross:'151.20',mc_currency:'EUR'},o||{})).toString()});
const planNow=async()=>(await (await route('/api/me',{cookie:c2})).r.json());
await ipn.onRequestPost({request:ipnReq(),env});ok((await planNow()).plan==='std','gefälschte Zahlungsmeldung (von PayPal nicht bestätigt) schaltet nichts frei');
verdict='VERIFIED';
await ipn.onRequestPost({request:ipnReq({receiver_email:'jemand@example.org'}),env});ok((await planNow()).plan==='std','Zahlung an fremden Empfänger schaltet nichts frei');
await ipn.onRequestPost({request:ipnReq({mc_gross:'1.00'}),env});ok((await planNow()).plan==='std','zu kleiner Betrag schaltet nichts frei');
await ipn.onRequestPost({request:ipnReq({mc_currency:'CHF'}),env});await ipn.onRequestPost({request:ipnReq({mc_currency:'USD',mc_gross:'151.20'}),env});ok((await planNow()).plan==='std','falsche Währung (gleicher Betrag in CHF oder USD statt EUR) schaltet nichts frei');
x=await route('/api/admin/users',{cookie:ca});j=await x.r.json();ok(j.orders.length===1&&j.orders[0].tok===tk&&/Betrag stimmt nicht/.test(j.orders[0].note),'Admin sieht die offene Bestellung mit Hinweis');
await ipn.onRequestPost({request:ipnReq(),env});j=await planNow();ok(j.plan==='full'&&Math.round((j.until-Date.now())/864e5)===365&&!j.intro&&j.paid&&JSON.parse(store.get('u:pilot@example.org')).pays.slice(-1)[0].intro===true,'bestätigte Zahlung (EUR 151.20 mit Rabatt) → Höhenflug für 365 Tage; danach kein Rabatt mehr');
const un=j.until;await ipn.onRequestPost({request:ipnReq(),env});ok((await planNow()).until===un,'dieselbe Zahlung zählt nur einmal');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{verzicht:true,plan:'full',per:'m',cur:'CHF'}}),env});const tk2=new URL((await r.json()).url).searchParams.get('custom');
x=await route('/api/admin/users',{cookie:ca,body:{order:tk2}});j=await planNow();ok(Math.round((j.until-un)/864e5)===30&&JSON.parse(store.get('u:pilot@example.org')).per==='m','Admin schaltet offene Monats-Bestellung frei: gleicher Tarif verlängert um 30 Tage');
globalThis.fetch=F0;
// Twint
const apay=await import(R+'functions/api/admin/pay.js');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{verzicht:true,plan:'pro',per:'m',via:'twint'}}),env});ok(r.status===400,'Twint ohne hinterlegte Nummer nicht wählbar');
r=await mw.onRequest({request:rq('/api/admin/pay',{cookie:c2,body:{twint:'+41 79 000 00 00'}}),env,next:q=>apay.onRequestPost({request:q,env})});ok(r.status===403,'Zahlungsangaben ändert nur der Admin');
r=await mw.onRequest({request:rq('/api/admin/pay',{cookie:ca,body:{twint:'+41 79 000 00 00',twintName:'Test Empfänger'}}),env,next:q=>apay.onRequestPost({request:q,env})});ok((await r.json()).ok,'Admin hinterlegt Twint-Nummer');
j=await (await cfg.onRequest({env})).json();ok(j.twint===true&&!JSON.stringify(j).includes('079')&&!JSON.stringify(j).includes('+41'),'öffentliche Angaben verraten die Twint-Nummer nicht');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{verzicht:true,plan:'pro',per:'y',cur:'EUR',via:'twint'}}),env});ok(r.status===400&&(await r.json()).code==='cur','Twint nur in CHF (EUR abgelehnt)');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:c2,body:{verzicht:true,plan:'pro',per:'y',cur:'CHF',via:'twint'}}),env});j=await r.json();ok(j.twint==='+41 79 000 00 00'&&j.amt===79&&j.intro===false&&j.cur==='CHF'&&/^BM-[0-9A-F]{8}$/.test(j.code),'Twint-Bestellung: Nummer, 79 CHF (kein Rabatt nach früherer Zahlung) und Code');
x=await route('/api/admin/users',{cookie:ca});const to=(await x.r.json()).orders.find(o=>o.via==='twint');ok(to&&to.code===j.code,'Admin sieht die Twint-Bestellung mit Code');
x=await route('/api/admin/users',{cookie:ca,body:{order:to.tok}});j=await planNow();ok(j.plan==='pro'&&Math.round((j.until-Date.now())/864e5)===365,'Admin schaltet Twint-Bestellung frei: Pro für 365 Tage');
// Hinweise an den Betreiber
const sent=[],FM=globalThis.fetch;globalThis.fetch=async(u,o)=>{if(String(u)==='https://api.resend.com/emails'){sent.push(JSON.parse(o.body));return new Response('{}')}if(String(u).includes('ipnpb.paypal.com'))return new Response('VERIFIED');return FM(u,o)};
const envM=Object.assign({},env,{RESEND_KEY:'test',MAIL_FROM:'Balloon Manager <noreply@balloonmanager.com>'});
r=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Neu',name:'Kunde',email:'neu@example.org',passwort:'kunden-pw-1',agb:true,mails:true}}),env:envM});const cn=ck(r);
const SA=()=>sent.filter(m=>m.to[0]==='david@strasmann.eu');
ok(SA().length===1&&SA()[0].to[0]==='david@strasmann.eu'&&/Neue Registrierung/.test(SA()[0].subject)&&SA()[0].text.includes('neu@example.org')&&!SA()[0].text.includes('kunden-pw-1'),'Registrierung → Hinweis an den Betreiber (ohne Passwort)');
r=await link.onRequestPost({request:rq('/api/pay/link',{cookie:cn,body:{verzicht:true,plan:'pro',per:'m',cur:'CHF'}}),env:envM});const tk3=new URL((await r.json()).url).searchParams.get('custom');
ok(SA().length===2&&/Bestellung ausgelöst \(PayPal\)/.test(SA()[1].subject)&&SA()[1].text.includes('9 CHF')&&SA()[1].text.includes('30 Tage'),'Bestellung ausgelöst → Hinweis an den Betreiber');
await ipn.onRequestPost({request:new Request(H+'/api/pay/ipn',{method:'POST',body:new URLSearchParams({payment_status:'Completed',txn_id:'TX9',custom:tk3,receiver_email:'david@strasmann.eu',mc_gross:'9.00',mc_currency:'CHF'}).toString()}),env:envM});
ok(SA().length===3&&/Zahlung bestätigt/.test(SA()[2].subject),'Zahlung bestätigt → Hinweis an den Betreiber');
// Erinnerung 30 Tage vor Ablauf
const {remindDue}=await import(R+'lib/auth.js');const setU=(m,f)=>{const u=JSON.parse(store.get('u:'+m));f(u);store.set('u:'+m,JSON.stringify(u))};
sent.length=0;ok(await remindDue(envM,H,true)===0&&sent.length===0,'Zahlungsaufforderung: Monat mit noch 30 Tagen → nichts');
setU('neu@example.org',u=>{u.until=Date.now()+4.5*864e5;u.mails=false});
ok(await remindDue(envM,H,true)===1&&sent.length===1&&sent[0].to[0]==='neu@example.org'&&/verlängern/.test(sent[0].subject)&&sent[0].text.includes(H+'/abo.html')&&/CHF 9 für einen weiteren Monat/.test(sent[0].text)&&/nichts abgebucht/.test(sent[0].text),'Monat: Zahlungsaufforderung 5 Tage vorher (Servicemail, auch bei ausgeschalteten Benachrichtigungen), mit Link');
setU('neu@example.org',u=>{u.until=Date.now()+0.5*864e5});ok(await remindDue(envM,H,true)===0&&sent.length===1,'höchstens eine Mail am gleichen Tag');
setU('neu@example.org',u=>{u.remDay='2000-01-01'});ok(await remindDue(envM,H,true)===1&&sent.length===2,'Monat: zweite Aufforderung 1 Tag vorher');
ok(await remindDue(envM,H,true)===0&&sent.length===2,'je Stufe nur einmal');
setU('neu@example.org',u=>{u.per='y';u.until=Date.now()+29*864e5;u.remDay='2000-01-01'});ok(await remindDue(envM,H,true)===1&&/einen weiteren|ein weiteres Jahr/.test(sent[2].text),'Jahr: Aufforderung 30 Tage vorher');
setU('neu@example.org',u=>{u.until=Date.now()+6*864e5;u.remDay='2000-01-01'});ok(await remindDue(envM,H,true)===1,'Jahr: zweite Aufforderung 7 Tage vorher');
ok(await remindDue(envM,H)===0,'Erinnerungslauf höchstens einmal am Tag');
setU('neu@example.org',u=>{u.until=Date.now()+20*864e5;u.trial=true;u.remFor=0});ok(await remindDue(envM,H,true)===0,'keine Erinnerung in der Testphase');
const cron=await import(R+'functions/api/cron/remind.js');store.delete('cron:remind');{const WK=await import(R+'lib/weekly.js');store.set('wk:'+new Date(WK.lastWeek(Date.now()).from).toISOString().slice(0,10),'{}')}/* Wochenauswertung gilt hier als schon verschickt (eigener Test: t_wochenstat) */setU('neu@example.org',u=>{u.trial=false;u.rem=null;u.remDay='2000-01-01';u.until=Date.now()+6*864e5});sent.length=0;
r=await mw.onRequest({request:new Request(H+'/api/cron/remind'),env:envM,next:q=>cron.onRequest({request:q,env:envM})});j=await r.json();ok(j.ok&&j.sent===1&&sent.length===1,'Zeitplaner: Aufruf ohne Anmeldung verschickt die fällige Erinnerung');
r=await mw.onRequest({request:new Request(H+'/api/cron/remind'),env:envM,next:q=>cron.onRequest({request:q,env:envM})});j=await r.json();ok(j.ok&&j.sent===0&&sent.length===1,'Zeitplaner: zweiter Aufruf am selben Tag verschickt nichts');
/* Ende der Testphase: je eine Mail 3 Tage vorher und am Tag danach, mit Paketen und Rabatt; nie doppelt, nie nach einer Zahlung */
{store.set('u:probe@example.org',JSON.stringify({email:'probe@example.org',vorname:'Probe',name:'P',pv:0,ver:true,plan:'full',trial:true,until:Date.now()+2.5*864e5,pays:[],mails:true}));sent.length=0;
 const T=()=>sent.filter(m=>m.to[0]==='probe@example.org');
 await remindDue(envM,H,true);const m1=T()[0];ok(T().length===1&&/noch 3 Tage alles frei/.test(m1.subject)&&/CHF 63\.20 statt 79/.test(m1.text)&&/CHF 135\.20 statt 169/.test(m1.text)&&/vollen Preis/.test(m1.text)&&m1.text.includes(H+'/abo.html'),'Testphase: Mail 3 Tage vor Ende mit Paketen, Willkommensrabatt (63.20/135.20) und Link');
 setU('probe@example.org',u=>{u.remDay='2000-01-01'});await remindDue(envM,H,true);ok(T().length===1,'Testphase: Mail «vorher» nur einmal (Merker im Konto)');
 setU('probe@example.org',u=>{u.until=Date.now()-1.2*864e5;u.remDay='2000-01-01'});await remindDue(envM,H,true);ok(T().length===2&&/Testphase ist vorbei/.test(T()[1].subject)&&/Daten und Fahrten bleiben/.test(T()[1].text),'Testphase: Mail am Tag danach (Konto läuft mit Startwiese weiter)');
 setU('probe@example.org',u=>{u.remDay='2000-01-01'});await remindDue(envM,H,true);ok(T().length===2,'Testphase: Mail «danach» nur einmal');
 store.set('u:probe2@example.org',JSON.stringify({email:'probe2@example.org',vorname:'P2',name:'P',pv:0,ver:true,plan:'full',trial:true,until:Date.now()+2*864e5,pays:[],mails:false}));
 store.set('u:probe3@example.org',JSON.stringify({email:'probe3@example.org',vorname:'P3',name:'P',pv:0,ver:true,plan:'full',trial:true,until:Date.now()+2*864e5,pays:[{amt:79,at:1}],mails:true}));
 await remindDue(envM,H,true);ok(!sent.some(m=>/probe[23]@/.test(m.to[0])),'keine Testphasen-Mail bei ausgeschalteten Benachrichtigungen oder nach früherer Zahlung');
 const src=require('fs').readFileSync(R+'functions/api/cron/remind.js','utf8');ok(!/console\.log/.test(src),'Zeitplaner protokolliert nichts (nur die Zahl im Ergebnis)')}
/* Währungen: feste Preise je Währung, Rabatt je Währung, Vorschlag nach Land, Verlängerung in der Währung der letzten Zahlung */
{const P=await import(R+'lib/plans.js');ok(['CHF','EUR','USD'].map(c=>[P.priceOf({},'pro','m',c),P.priceOf({},'pro','y',c),P.priceOf({},'full','m',c),P.priceOf({},'full','y',c)].join('/')).join(' ')==='9/79/19/169 10/89/21/189 12/99/24/215'&&['CHF','EUR','USD'].map(c=>P.introPrice({},'pro',c)+'/'+P.introPrice({},'full',c)).join(' ')==='63.2/135.2 71.2/151.2 79.2/172','Preise je Währung (CHF/EUR/USD) und Willkommensrabatt je Währung (63.20/135.20, 71.20/151.20, 79.20/172.00)');
 ok(P.curForLand('CH')==='CHF'&&P.curForLand('LI')==='CHF'&&P.curForLand('DE')==='EUR'&&P.curForLand('AT')==='EUR'&&P.curForLand('US')==='USD'&&P.curForLand('GB')==='USD'&&P.curOfUser({})==='CHF'&&P.curOfUser({land:'FR'})==='EUR'&&P.curOfUser({land:'FR',pays:[{amt:99,cur:'USD'}]})==='USD'&&P.priceOf({PRICE_PRO_Y:'80',PRICE_PRO_Y_USD:'101'},'pro','y','USD')===101&&P.priceOf({PRICE_PRO_Y:'80'},'pro','y','CHF')===80&&P.priceOf({PRICE_PRO_Y:'80'},'pro','y','EUR')===89,'Währung: Vorschlag nach Land, Bestand ohne Angabe CHF, letzte Zahlung gilt; Übersteuerung je Währung');
 store.set('u:usd@example.org',JSON.stringify({email:'usd@example.org',vorname:'U',name:'S',pv:0,ver:true,plan:'std',land:'US',pays:[],mails:true}));const AU=await import(R+'lib/auth.js'),cu=(await AU.makeCookie(env,{email:'usd@example.org',pv:0})).split(';')[0];
 const me0=await (await route('/api/me',{cookie:cu})).r.json();let r1=await link.onRequestPost({request:rq('/api/pay/link',{cookie:cu,body:{verzicht:true,plan:'full',per:'y'}}),env}),j1=await r1.json(),u1=new URL(j1.url);
 ok(me0.cur==='USD'&&me0.prices.full.y===215&&me0.intro.full===172&&u1.searchParams.get('currency_code')==='USD'&&u1.searchParams.get('amount')==='172.00'&&!(await (await link.onRequestPost({request:rq('/api/pay/link',{cookie:cu,body:{verzicht:true,plan:'full',per:'y',cur:'XYZ'}}),env})).json()).url.includes('currency_code=XYZ'),'Konto aus den USA: Vorgabe USD, Höhenflug USD 172.00 im ersten Jahr; unbekannte Währung wird nicht übernommen');
 const tokU=u1.searchParams.get('custom'),FX=globalThis.fetch;globalThis.fetch=async(u,o)=>String(u).includes('ipnpb.paypal.com')?new Response('VERIFIED'):FX(u,o);
 const iq=o=>new Request(H+'/api/pay/ipn',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(Object.assign({payment_status:'Completed',txn_id:'TXU'+Math.random().toString(36).slice(2,8),custom:tokU,receiver_email:'david@strasmann.eu',mc_gross:'172.00',mc_currency:'USD'},o)).toString()});
 await ipn.onRequestPost({request:iq({mc_currency:'CHF'}),env});const uA=JSON.parse(store.get('u:usd@example.org'));await ipn.onRequestPost({request:iq({}),env});const uB=JSON.parse(store.get('u:usd@example.org'));globalThis.fetch=FX;
 ok(uA.plan==='std'&&uB.plan==='full'&&uB.pays.slice(-1)[0].cur==='USD'&&uB.pays.slice(-1)[0].amt===172,'USD-Zahlung: falsche Währung abgelehnt, richtige schaltet frei und speichert die Währung');
 setU('usd@example.org',u=>{u.per='y';u.until=Date.now()+29*864e5;u.remDay='2000-01-01';u.land='CH'});sent.length=0;await remindDue(envM,H,true);const mu=sent.find(m=>m.to[0]==='usd@example.org');
 ok(mu&&/USD 215 für ein weiteres Jahr/.test(mu.text)&&/vollen Preis/.test(mu.text)&&!/Twint/.test(mu.text),'Verlängerung in der Währung der letzten Zahlung (USD 215, voller Preis), ohne Twint');
 const c3=await (await cfg.onRequest({env})).json();ok(c3.currencies.join()==='CHF,EUR,USD'&&c3.plans.pro.prices.EUR.y===89&&c3.plans.full.intro.cur.USD===172&&c3.pricesAll.USD.pro.m===12,'öffentliche Angaben: alle drei Preislisten und Rabatte aus lib/plans.js')}
globalThis.fetch=FM;
// Zwei Kreise: Team und Registriert
{const team=await import(R+'functions/api/admin/team.js'),link=await import(R+'functions/api/pay/link.js');
let t=await team.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/team',{body:{list:'Anna@Blaser.example\nkein-mail, pilot@example.org'}}),env});let tj=await t.json();ok(tj.ok&&tj.list.length===2&&tj.bad.length===1&&tj.on===1,'Team-Liste gespeichert, bestehendes Konto angeglichen, ungültige Adresse gemeldet');
ok(JSON.parse(store.get('u:pilot@example.org')).team===true,'bestehendes Konto ist jetzt im Team');
let a=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Anna',name:'B',email:'anna@blaser.example',passwort:'team-pw-1234',agb:true,mails:true}}),env});let aj=await a.json(),ca=ck(a);
ok(aj.ok&&aj.me.team&&aj.me.plan==='full'&&!aj.me.trial&&aj.me.tabs===null,'Registrierung mit Team-Adresse → Team: alles frei, keine Testphase');
setU('anna@blaser.example',u=>{u.until=Date.now()-864e5});let m2=await (await route('/api/me',{cookie:ca})).r.json();ok(m2.plan==='full'&&m2.team,'Team läuft nicht ab');
a=await link.onRequestPost({request:rq('/api/pay/link',{cookie:ca,body:{plan:'pro',cur:'CHF',verzicht:true}}),env});ok(a.status===400,'Team kann nichts bestellen');
t=await team.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/team',{body:{list:'anna@blaser.example'}}),env});tj=await t.json();ok(tj.off===1&&!JSON.parse(store.get('u:pilot@example.org')).team,'von der Liste genommen → zurück zu Registriert');
await adm.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/users',{body:{email:'pilot@example.org',team:true}}),env});await team.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/team',{body:{list:'anna@blaser.example'}}),env});
ok(JSON.parse(store.get('u:pilot@example.org')).team===true,'von Hand zugeteiltes Konto bleibt beim Speichern der Liste im Team');
await adm.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/users',{body:{email:'pilot@example.org',team:false}}),env});
let ug=await (await use.onRequest({data:{bmWho:{email:'david@strasmann.eu'}},request:new Request(H+'/api/use'),env})).json();ok(ug.groups&&ug.groups['anna@blaser.example']==='team'&&ug.groups['pilot@example.org']==='reg','Statistik kennt den Kreis je Konto')}
// Team über ganze Domain: erst nach Bestätigung der E-Mail (Link + Sitzung)
{const team=await import(R+'functions/api/admin/team.js'),conf=await import(R+'functions/api/auth/confirm.js');const F0=globalThis.fetch,mails=[];globalThis.fetch=async(u,o)=>{if(String(u).includes('api.resend.com')){mails.push(JSON.parse(o.body));return new Response('{}')}return F0(u,o)};
const envT=Object.assign({},env,{RESEND_KEY:'k',MAIL_FROM:'BM <x@example.org>'});
let t=await team.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/team',{body:{list:'anna@blaser.example\n@Firma.example\nteam.example\nkein mail'}}),env:envT});let tj=await t.json();
ok(tj.ok&&tj.list.includes('@firma.example')&&tj.list.includes('@team.example')&&tj.bad.join()==='kein,mail','Team-Liste nimmt Domains zeilenweise an (mit und ohne @)');
/* Konto bestand schon (ohne E-Mail-Versand angelegt) → eigener Team-Link */
let a=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Fritz',name:'F',email:'fritz@firma.example',passwort:'dom-pw-12345',agb:true,mails:true}}),env});let aj=await a.json(),cf=ck(a);await conf.onRequestPost({request:rq('/api/auth/confirm',{cookie:cf,body:{resend:true}}),env:envT});
const link=(mails.find(m=>m.to[0]==='fritz@firma.example')||{text:''}).text.match(/team\.html#([a-f0-9]{64})/);
ok(aj.ok&&!aj.me.team&&aj.me.teamWait&&aj.me.trial&&!!link,'Registrierung mit Adresse einer Team-Domain → noch nicht Team, Bestätigungs-Mail unterwegs');
a=await conf.onRequestPost({request:rq('/api/auth/confirm',{body:{token:link[1]}}),env:envT});ok(a.status===401,'Link ohne Anmeldung bestätigt nichts (Mail-Filter)');
const cg=ck(await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Gast',name:'G',email:'gast@example.org',passwort:'gast-pw-1234',agb:true,mails:true}}),env:envT}));
a=await conf.onRequestPost({request:rq('/api/auth/confirm',{cookie:cg,body:{token:link[1]}}),env:envT});ok(a.status===403,'Link mit fremdem Konto bestätigt nichts');
a=await conf.onRequestPost({request:rq('/api/auth/confirm',{cookie:cf,body:{token:'0'.repeat(64)}}),env:envT});ok(a.status===410,'erfundener Link bestätigt nichts');
a=await conf.onRequestPost({request:rq('/api/auth/confirm',{cookie:cf,body:{token:link[1]}}),env:envT});aj=await a.json();ok(aj.ok&&aj.me.team&&!aj.me.teamWait&&aj.me.plan==='full'&&!aj.me.trial,'eigenes Konto + Link → Team');
ok(!store.get('tc:'+[...store.keys()].filter(k=>k.startsWith('tc:')).join('')),'Link ist verbraucht');
globalThis.fetch=F0}
// Gespeicherte Fahrten, Nachrechnungen, Lernmodell
{const trips=await import(R+'functions/api/trips.js'),nach=await import(R+'functions/api/nach.js'),learn=await import(R+'functions/api/learn.js');
const cu=ck(await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'anna@blaser.example',passwort:'team-pw-1234'}}),env}));const cg=ck(await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'gast@example.org',passwort:'gast-pw-1234'}}),env}));
const tp={kind:'alpen',title:'Alpen ab Hasle',t0:Date.now()+2*864e5,t1:Date.now()+2*864e5+5*36e5,site:{id:'hasle',n:'Hasle',lat:47.02,lon:7.66,elev0:560},set:{A:{ceil:6000}},sum:{ok:true,lv:0,end:{lat:45,lon:8},dist:250,dur:300,maxAlt:5800,warns:[]},path:'abc'};
let t=await trips.onRequestPost({request:rq('/api/trips',{body:{action:'save',trip:tp}}),env});ok(t.status===401,'Fahrt speichern nur angemeldet');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'save',trip:tp}}),env});ok(t.status===200,'Fahrt speichern in der Testphase (Vollversion) möglich');
setU('gast@example.org',u=>{u.until=0;u.trial=false;u.plan='std'});t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'save',trip:Object.assign({},tp,{t0:tp.t0+36e5})}}),env});ok(t.status===403,'Fahrt speichern ohne Vollversion abgelehnt');
/* Aufwind: Alpen/Gas/Eco serverseitig gesperrt, gesicherte Fahrten bleiben lesbar */
setU('gast@example.org',u=>{u.until=Date.now()+30*864e5;u.trial=false;u.plan='pro'});
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'save',trip:Object.assign({},tp,{t0:tp.t0+72e5})}}),env});ok(t.status===403&&(await t.json()).code==='plan','Aufwind: Alpen-Fahrt speichern abgelehnt (Höhenflug)');
for(const k of['gas','eco']){t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'save',trip:Object.assign({},tp,{kind:k,t0:tp.t0+108e5})}}),env});ok(t.status===403,'Aufwind: '+k+'-Fahrt speichern abgelehnt')}
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'save',trip:Object.assign({},tp,{kind:'weit',t0:tp.t0+144e5})}}),env});ok(t.status===200,'Aufwind: Weitfahrt speichern möglich');
{const L=(await (await trips.onRequestGet({request:rq('/api/trips',{cookie:cg}),env})).json()).trips,al=L.find(q=>q.kind==='alpen'),we=L.find(q=>q.kind==='weit');
ok(al&&al.locked&&we&&!we.locked,'Aufwind: frühere Alpen-Fahrt bleibt lesbar (gesperrt), Weitfahrt offen');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'watch',id:al.id,on:true}}),env});ok(t.status===403,'gesperrte Fahrt: Beobachten abgelehnt');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'update',id:al.id,sum:{ok:true}}}),env});ok(t.status===403,'gesperrte Fahrt: Neurechnen abgelehnt');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'archive',id:al.id,on:true}}),env});ok(t.status===200,'gesperrte Fahrt: archivieren möglich (Daten bleiben)')}
for(const [f,c,want] of [['/alps.js',cg,404],['/eco.js',cg,404],['/far.js',cg,200],['/alps.js',cu,200],/* Reiter «Ziel» (1.1.2027): nur mit Paket, das ihn enthält; der Rechenkern ist für alle Angemeldeten da */['/ziel.js',cg,404],['/ziel.js',cu,200],['/zielcore.js',cg,200]]){const y=await route(f,{cookie:c});ok(y.r.status===want,f+(c===cu?' Team':' Aufwind')+' → '+want)}
setU('gast@example.org',u=>{u.until=0;u.trial=false;u.plan='std'});
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'save',trip:tp}}),env});let tj=await t.json();const tid=tj.id;ok(tj.ok&&tid,'Team speichert Fahrt');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'save',trip:tp}}),env});tj=await t.json();ok(tj.ok&&tj.updated&&tj.id===tid,'gleiche Fahrt nochmals → aktualisiert statt doppelt');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'save',trip:Object.assign({},tp,{kind:'x'})}}),env});ok(t.status===400,'unvollständige Fahrt abgelehnt');
tj=await (await trips.onRequestGet({request:rq('/api/trips',{cookie:cu}),env})).json();ok(tj.trips.length===1&&tj.trips[0].watch&&!tj.trips[0].arch,'eigene Fahrten: 1, überwacht');
tj=await (await trips.onRequestGet({request:rq('/api/trips',{cookie:cg}),env})).json();ok(tj.trips.length===2&&tj.trips.every(q=>q.email==='gast@example.org'),'jeder sieht nur die eigenen Fahrten');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'del',id:tid}}),env});ok(t.status===404,'fremde Fahrt kann nicht gelöscht werden');
await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'archive',id:tid,on:true}}),env});await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'watch',id:tid,on:false}}),env});
tj=await (await trips.onRequestGet({request:rq('/api/trips',{cookie:cu}),env})).json();ok(tj.trips[0].arch&&!tj.trips[0].watch,'Archiv und Überwachung umschaltbar');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'update',id:tid,sum:{ok:true,lv:1,end:{lat:44.9,lon:8.4},dist:300,dur:330,maxAlt:5900,warns:['TMA MILANO']},path:'neu'}}),env});tj=await t.json();
ok(tj.ok&&tj.trip.vers.length===2&&tj.trip.vers[0].by==='save'&&tj.trip.vers[1].by==='user'&&tj.trip.sum.dist===300&&tj.trip.path==='neu','neu gerechnet → zweite Fassung neben der gespeicherten');
for(let i=0;i<7;i++)t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'update',id:tid,sum:{ok:true,lv:0,dist:300+i},path:'p'+i}}),env});tj=await t.json();ok(tj.trip.vers.length===6&&tj.trip.vers[0].by==='save'&&tj.trip.vers[5].sum.dist===306,'höchstens sechs Fassungen: die gespeicherte und die letzten fünf');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cg,body:{action:'update',id:tid,sum:{ok:true}}}),env});ok(t.status===404,'fremde Fahrt kann nicht überschrieben werden');
t=await trips.onRequestPost({request:rq('/api/trips',{cookie:cu,body:{action:'del',id:tid}}),env});tj=await (await trips.onRequestGet({request:rq('/api/trips',{cookie:cu}),env})).json();ok(tj.trips.length===0,'Fahrt gelöscht');
const nb={name:'Testfahrt',model:'best_match',tot:{n:2,k:1.1,dd:8,ve:6,mae:9},bands:[{b:[1000,2000],n:2,k:1.1,dd:8}],tracks:[{id:'f1',t0:1e12,t1:1e12+36e5,dist:40,seg:[[1500,1e12,33,30,190,180],[1600,1e12+18e5,22,20,200,195]]}]};
t=await nach.onRequestPost({request:rq('/api/nach',{cookie:cu,body:nb}),env});tj=await t.json();ok(tj.ok&&!tj.replaced,'Nachrechnung gespeichert');
t=await nach.onRequestPost({request:rq('/api/nach',{cookie:cu,body:nb}),env});tj=await t.json();ok(tj.ok&&tj.replaced&&[...store.keys()].filter(k=>k.startsWith('nach:')).length===1,'gleiche Spur nochmals → ersetzt (zählt nicht doppelt)');
tj=await (await nach.onRequestGet({request:rq('/api/nach',{cookie:cu}),env})).json();ok(tj.list.length===1&&tj.list[0].tracks[0].n===2&&!tj.list[0].tracks[0].seg,'Liste der eigenen Nachrechnungen ohne Abschnitte');
t=await nach.onRequestPost({request:rq('/api/nach',{cookie:cu,body:{tracks:[]}}),env});ok(t.status===400,'leere Nachrechnung abgelehnt');
store.set('cfg:learn',JSON.stringify({use:true,kEff:1.03,ddEff:2}));tj=await (await learn.onRequestGet({env})).json();ok(tj.learn.kEff===1.03,'Lernmodell abrufbar')}
// Nutzer-Protokoll und Fehlerbericht
{const lg=await import(R+'functions/api/log.js'),bug=await import(R+'functions/api/bug.js'),al=await import(R+'functions/api/admin/log.js');
const cu=ck(await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'anna@blaser.example',passwort:'team-pw-1234'}}),env}));
let t=await lg.onRequestPost({request:rq('/api/log',{body:{ev:[{t:1,k:'Klick',d:'x'}]}}),env});ok(t.status===401,'Protokoll nur angemeldet');
t=await lg.onRequestPost({request:rq('/api/log',{cookie:cu,body:{ev:[{t:Date.now(),k:'Reiter',d:'alpen'},{t:Date.now()+1,k:'Abruf fehlgeschlagen',d:'GET /api/get → HTTP 502'},{k:''}]}}),env});ok((await t.json()).n===2,'Schritte der App gespeichert');
const day=new Date().toISOString().slice(0,10);let j=await (await al.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log?email=anna@blaser.example'),env})).json();ok(j.days[0]===day,'Admin sieht die Tage mit Protokoll');
j=await (await al.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log?email=anna@blaser.example&day='+day),env})).json();ok(j.ev.some(e=>e.k==='Angemeldet'&&e.s)&&j.ev.some(e=>e.k==='Reiter')&&j.ev.some(e=>/Fahrt beobachten/.test(e.k)),'Protokoll enthält Anmeldung (Server), Schritte der App und gespeicherte Fahrt');
x=await route('/api/admin/log',{cookie:cu});ok(x.r.status===403,'Protokoll und Berichte nur für den Admin');
t=await bug.onRequestPost({request:rq('/api/bug',{cookie:cu,body:{text:'kurz'}}),env});ok(t.status===400,'Bericht ohne Beschreibung abgelehnt');
t=await bug.onRequestPost({request:rq('/api/bug',{cookie:cu,body:{text:'PDF-Knopf tut nichts',info:{ver:'2.5.0',tab:'alpen',apiKey:'geheim',set:'{}'},ev:[{t:1,k:'Klick',d:'PDF'}]}}),env});j=await t.json();const bid=j.id;ok(j.ok&&bid,'Fehlerbericht gespeichert');
j=await (await al.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log'),env})).json();ok(j.bugs.length===1&&j.bugs[0].email==='anna@blaser.example'&&!j.bugs[0].done,'Admin sieht den Bericht in der Liste');
j=await (await al.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log?bug='+bid),env})).json();ok(j.bug.ev.length===1&&j.bug.info.ver==='2.5.0'&&!('apiKey' in j.bug.info)&&!store.get('bug:'+bid).includes('geheim'),'Bericht mit Schritten und Angaben, Schlüssel werden nie gespeichert');
await al.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log',{body:{bug:bid,done:true}}),env});j=await (await al.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log'),env})).json();ok(j.bugs[0].done,'Bericht als erledigt markiert');
await al.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/log',{body:{bug:bid,del:true}}),env});ok(!store.get('bug:'+bid),'Bericht gelöscht')}
// E-Mail-Bestätigung, Konto löschen
{const ver=await import(R+'functions/api/auth/verify.js'),del=await import(R+'functions/api/auth/delete.js'),team=await import(R+'functions/api/admin/team.js');const F0=globalThis.fetch,mails=[];globalThis.fetch=async(u,o)=>{if(String(u).includes('api.resend.com')){mails.push(JSON.parse(o.body));return new Response('{}')}return F0(u,o)};
const envM=Object.assign({},env,{RESEND_KEY:'k',MAIL_FROM:'BM <x@example.org>'}),routeM=async(p,o)=>{const m=await import(R+'functions/_middleware.js');let hit=false;const r=await m.onRequest({request:rq(p,o),env:envM,next:async()=>{hit=true;return new Response('ok')}});return{r,hit}};
await team.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/team',{body:{list:'@werk.example'}}),env:envM});
let a=await reg.onRequestPost({request:rq('/api/auth/register',{body:{ort:'Testdorf',land:'CH',vorname:'Vera',name:'V',email:'vera@werk.example',passwort:'vera-pw-1234',agb:true,mails:true}}),env:envM});let aj=await a.json();const cv=ck(a);
const lk=(mails.find(m=>m.to[0]==='vera@werk.example'&&/verify\.html#/.test(m.text))||{text:''}).text.match(/verify\.html#([a-f0-9]{64})/);
ok(aj.ok&&aj.me.verify&&!aj.me.team&&!!lk&&!mails.some(m=>/team\.html#/.test(m.text)),'Registrierung mit E-Mail-Versand → Konto unbestätigt, genau eine Bestätigungs-Mail');
let x=await routeM('/api/get?url=x',{cookie:cv});ok(x.r.status===403&&!x.hit,'unbestätigtes Konto: Schnittstellen gesperrt');x=await routeM('/api/me',{cookie:cv});ok(x.hit,'unbestätigtes Konto: /api/me erreichbar (für den Hinweis)');
a=await ver.onRequestPost({request:rq('/api/auth/verify',{body:{token:'0'.repeat(64)}}),env:envM});ok(a.status===410,'erfundener Bestätigungslink abgelehnt');
a=await ver.onRequestPost({request:rq('/api/auth/verify',{cookie:cv,body:{resend:true}}),env:envM});ok((await a.json()).ok&&mails.filter(m=>m.to[0]==='vera@werk.example').length===2,'Bestätigungs-Mail nochmals angefordert');
a=await ver.onRequestPost({request:rq('/api/auth/verify',{body:{token:lk[1]}}),env:envM});aj=await a.json();ok(aj.ok&&aj.team,'Link bestätigt das Konto – Adresse einer Team-Domain ist damit im Team');
x=await routeM('/api/get?url=x',{cookie:cv});ok(x.hit,'bestätigtes Konto: Schnittstellen offen');
a=await ver.onRequestPost({request:rq('/api/auth/verify',{body:{token:lk[1]}}),env:envM});ok(a.status===410,'Bestätigungslink nur einmal verwendbar');
const trips=await import(R+'functions/api/trips.js');await trips.onRequestPost({request:rq('/api/trips',{cookie:cv,body:{action:'save',trip:{kind:'alpen',title:'T',t0:Date.now()+864e5,t1:Date.now()+864e5+36e5,site:{id:'hasle',n:'H',lat:47,lon:7.6},set:{A:{}},sum:{ok:true,lv:0},path:''}}}),env:envM});
a=await del.onRequestPost({request:rq('/api/auth/delete',{cookie:cv,body:{passwort:'falsch'}}),env:envM});ok(a.status===401&&!!store.get('u:vera@werk.example'),'Konto löschen nur mit richtigem Passwort');
a=await del.onRequestPost({request:rq('/api/auth/delete',{cookie:cv,body:{passwort:'vera-pw-1234'}}),env:envM});ok((await a.json()).ok&&![...store.keys()].some(k=>k.includes('vera@werk.example'))&&/Max-Age=0/.test(a.headers.get('set-cookie')),'Konto gelöscht: Konto, Fahrten und Protokoll sind weg, abgemeldet');
a=await adm.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/users',{body:{email:'david@strasmann.eu',purge:true}}),env});ok(a.status===400||a.status===404,'Admin-Konto kann nicht gelöscht werden');
await adm.onRequestPost({data:{bmWho:{email:'david@strasmann.eu'}},request:rq('/api/admin/users',{body:{email:'gast@example.org',purge:true}}),env});ok(!store.get('u:gast@example.org'),'Admin löscht ein Testkonto ganz');
globalThis.fetch=F0}

// Registrierung und Profil: Wohnort, Land, Adresse, Username, Anzeigename
{const PF=await import(R+'lib/profile.js'),TR=await import(R+'lib/track.js'),UN=await import(R+'functions/api/auth/uname.js'),A=await import(R+'lib/auth.js');
 const regB=b=>reg.onRequestPost({request:rq('/api/auth/register',{body:Object.assign({vorname:'Rita',name:'Muster',passwort:'geheim-1234',agb:true,mails:true},b),h:{'cf-connecting-ip':'10.0.0.'+(Math.random()*200|0)}}),env}).then(async r=>({st:r.status,j:await r.json(),c:ck(r)}));
 let a=await regB({email:'r1@example.org',land:'CH'});ok(a.st===400&&a.j.code==='ort_need'&&/Wohnort/.test(a.j.reason),'Registrierung ohne Wohnort abgelehnt (klarer Grund)');
 a=await regB({email:'r1@example.org',ort:'Testdorf',land:'ZZ'});ok(a.st===400&&a.j.code==='land_bad','Land nicht in der ISO-Liste abgelehnt');
 a=await regB({email:'r1@example.org',ort:'Testdorf',land:'CH',plz:'<b>'});ok(a.st===400&&a.j.code==='plz_bad','ungültige PLZ abgelehnt');
 a=await regB({email:'r1@example.org',ort:'Testdorf',land:'CH',strasse:'Weg 1<script>'});ok(a.st===400&&a.j.code==='str_bad','Adresse mit spitzen Klammern abgelehnt');
 a=await regB({email:'r1@example.org',ort:'Testdorf',land:'CH',uname:'Admin'});ok(a.st===409&&a.j.code==='uname_taken','reservierter Username «Admin» gilt als vergeben');
 a=await regB({email:'r1@example.org',ort:'Testdorf',land:'ch',plz:'3415',strasse:'Erfundener Weg 7',uname:'Strasi.Pilot'});const u1=JSON.parse(store.get('u:r1@example.org'));
 ok(a.st===200&&u1.land==='CH'&&u1.plz==='3415'&&u1.strasse==='Erfundener Weg 7'&&u1.uname==='strasi.pilot'&&store.get('uname:strasi.pilot')==='r1@example.org'&&a.j.me.shown==='Strasi.Pilot'&&a.j.me.show==='user','Registrierung mit Wohnort, Land (gross geschrieben), freiwilliger Adresse und Username; Anzeige = Username');
 a=await regB({email:'r2@example.org',ort:'Beispielstadt',land:'DE',uname:'STRASI.pilot'});ok(a.st===409&&a.j.code==='uname_taken'&&/vergeben/.test(a.j.reason),'gleicher Username (Gross/Klein egal) → «vergeben»');
 a=await regB({email:'r2@example.org',ort:'Beispielstadt',land:'DE'});const c2=a.c;ok(a.st===200&&a.j.me.shown==='Rita M.'&&a.j.me.show==='name'&&a.j.me.uname==='','ohne Username: Anzeige Vorname + Initial');
 ok(PF.unameOk('ab1')&&!PF.unameOk('ab')&&!PF.unameOk('a'.repeat(21))&&!PF.unameOk('-abc')&&!PF.unameOk('ab..c')&&!PF.unameOk('äbc')&&PF.unameBlocked('mega_admin')&&PF.unameBlocked('xfuckx')&&PF.unameBlocked('claude'),'Username-Regeln: 3–20 Zeichen, a–z 0–9 . _ -, reservierte und anstössige Namen gesperrt');
 /* Live-Prüfung: nur frei/vergeben */
 const uq=async n=>(await (await UN.onRequestGet({request:rq('/api/auth/uname?n='+encodeURIComponent(n),{h:{'cf-connecting-ip':'10.9.9.9'}}),env})).json());
 const q1=await uq('strasi.pilot'),q2=await uq('neuer.name'),q3=await uq('support');ok(q1.free===false&&q2.free===true&&q3.free===false&&Object.keys(q1).join()==='free','Live-Prüfung beim Tippen: nur {free}, reservierte gelten als vergeben');
 /* Profil: Username setzen, Wartezeit 30 Tage, alter Name frei; Anzeige wählen */
 const P=(c,b)=>prof.onRequestPost({request:rq('/api/auth/profile',{cookie:c,body:Object.assign({vorname:'Rita',name:'Muster'},b)}),env}).then(async r=>({st:r.status,j:await r.json()}));
 let p=await P(c2,{uname:'rita.m'});ok(p.st===200&&p.j.me.uname==='rita.m'&&p.j.me.shown==='rita.m','Username nachträglich im Profil');
 p=await P(c2,{uname:'rita.neu'});ok(p.st===400&&p.j.code==='uname_wait'&&/30 Tage/.test(p.j.reason),'Änderung höchstens alle 30 Tage');
 {const u=JSON.parse(store.get('u:r2@example.org'));u.unameAt-=31*864e5;store.set('u:r2@example.org',JSON.stringify(u))}
 p=await P(c2,{uname:'rita.neu'});ok(p.st===200&&!store.has('uname:rita.m')&&store.get('uname:rita.neu')==='r2@example.org','nach 30 Tagen geändert, alter Name wieder frei');
 p=await P(c2,{show:'name'});ok(p.j.me.shown==='Rita M.'&&p.j.me.show==='name'&&p.j.me.uname==='rita.neu','Anzeige auf Vorname + Initial umgestellt, Username bleibt');
 p=await P(c2,{});ok(p.st===200&&p.j.me.land==='DE'&&p.j.me.ort==='Beispielstadt','Profil ohne neue Felder (ältere Seite): Angaben bleiben');
 /* Suche und Anzeige nach aussen */
 const kv=A.DB(env);await TR.pidxPut(kv,A.sha,JSON.parse(store.get('u:r1@example.org')),true);await TR.pidxPut(kv,A.sha,JSON.parse(store.get('u:r2@example.org')),true);
 const s1=await TR.pidxFind(kv,'rita',8,null),s2=await TR.pidxFind(kv,'strasi',8,null),s3=await TR.pidxFind(kv,'muster',8,null);
 ok(s2.length===1&&s2[0].name==='Strasi.Pilot'&&s1.length===1&&s1[0].name==='Rita M.'&&s3.length===1&&!JSON.stringify([s1,s2,s3]).match(/@|Testdorf|Beispielstadt|Erfundener|3415/),'Suche nur nach dem öffentlichen Namen: Username-Nutzer nicht über den Klarnamen auffindbar; Treffer ohne Adresse, Ort oder Mail');
 ok(TR.pilotOf(JSON.parse(store.get('u:r1@example.org')))==='Strasi.Pilot'&&TR.pilotOf(JSON.parse(store.get('u:r2@example.org')))==='Rita M.','Name bei Fahrten und Push: gewählter Anzeigename');
 {const pr=TR.pubRide({id:'x',owner:'r1@example.org',ownerName:'Rita Muster',pilot:'Strasi.Pilot',status:'live'},'r2@example.org');ok(!('ownerName' in pr)&&!/Muster|Testdorf/.test(JSON.stringify(pr)),'Fahrt für andere: kein Klarname, keine Adresse')}
 /* Admin sieht beides, Adresse nur im Detail */
 {const g=await adm.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},env,request:rq('/api/admin/users')}),L=(await g.json()).users,e=L.find(x=>x.email==='r1@example.org'),d=await (await adm.onRequestGet({data:{bmWho:{email:'david@strasmann.eu'}},env,request:rq('/api/admin/users?u=r1@example.org')})).json();
  ok(e.uname==='Strasi.Pilot'&&e.ort==='Testdorf'&&e.land==='CH'&&!('strasse' in e)&&d.strasse==='Erfundener Weg 7'&&d.plz==='3415','Verwaltung: Klarname, Username, Wohnort, Land in der Liste; Adresse nur im Detail')}
 /* Bestehende Konten ohne neue Felder: weiter nutzbar, Hinweis */
 ok(A.pub(env,{email:'alt@example.org',vorname:'A',name:'B'},'alt@example.org').incomplete===true&&A.pub(env,JSON.parse(store.get('u:r1@example.org')),'r1@example.org').incomplete===false,'alte Konten: «Profil vervollständigen» als Hinweis, kein Zwang');
 /* Konto löschen: Username frei, Angaben weg */
 await A.wipeUser(env,'r1@example.org');ok(!store.has('u:r1@example.org')&&!store.has('uname:strasi.pilot')&&!(await TR.pidxFind(kv,'strasi',8,null)).length,'Konto gelöscht: Angaben, Username und Sucheintrag weg');}

// Formular: Länder-Auswahl (alle ISO-Länder, lokalisiert, Standard CH) – gleiche Liste wie der Server
{const fs=await import('node:fs'),vm=await import('node:vm'),PF=await import(R+'lib/profile.js');const ctx={window:{},navigator:{language:'de-CH'},localStorage:{getItem:()=>null},Intl,console};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(R+'konto-form.js','utf8'),ctx);
 const F=ctx.BMForm,sel={innerHTML:'',value:''};F.fillLand(sel,'',false);const opts=(sel.innerHTML.match(/<option value="[A-Z]{2}">/g)||[]).length;
 const en=F.names('en').find(x=>x[0]==='CH')[1],fr=F.names('fr').find(x=>x[0]==='DE')[1],de=F.names('de').find(x=>x[0]==='GB')[1];
 ok(opts===PF.ISO.length&&F.ISO.join()===PF.ISO.join()&&sel.value==='CH'&&en==='Switzerland'&&fr==='Allemagne'&&/Vereinigtes Königreich/.test(de),'Länder-Auswahl: '+opts+' Länder wie auf dem Server, Standard Schweiz, Namen de/en/fr vom Browser');
 const de0=F.names('de').map(x=>x[1]);ok(de0.every((n,i)=>!i||de0[i-1].localeCompare(n,'de',{sensitivity:'base'})<=0),'Länder alphabetisch in der Sprache (Anfangsbuchstabe tippen springt)');
 const lh=fs.readFileSync(R+'login.html','utf8');ok(/name="ort"[^>]*required/.test(lh)&&/name="land"[^>]*required/.test(lh)&&/Adresse <small>\(freiwillig\)/.test(lh)&&/Username <small>\(freiwillig\)/.test(lh)&&/sieht nur der Betreiber/.test(lh),'Registrierung: Pflichtfelder markiert, Adresse und Username freiwillig, kurzer Datenschutzhinweis')}

// Erster Start eines neuen Kontos: E-Mail unbestätigt → erwartete 403 mit Kennung (kein Fehler im Protokoll); /api/use wartet nie
{await CACHE.put('u:neu1@example.org',JSON.stringify({email:'neu1@example.org',vorname:'N',name:'E',pv:0,ver:false}));const A2=await import(R+'lib/auth.js'),cn=(await A2.makeCookie(env,{email:'neu1@example.org',pv:0})).split(';')[0];
 const x1=await mw.onRequest({request:rq('/api/ping',{cookie:cn}),env,next:async()=>new Response('X')}),j1=await x1.json();ok(x1.status===403&&x1.headers.get('x-bm-code')==='verify'&&j1.code==='verify','unbestätigt: /api/ping → 403 mit Kennung «verify» (die Seite wartet still, kein Eintrag «Abruf fehlgeschlagen»)');
 const ul=(await import('node:fs')).readFileSync(R+'ulog.js','utf8'),ap=(await import('node:fs')).readFileSync(R+'app.js','utf8'),kj=(await import('node:fs')).readFileSync(R+'konto.js','utf8'),fj=(await import('node:fs')).readFileSync(R+'fahrten.js','utf8');
 ok(/x-bm-code'\)==='verify'/.test(ul)&&/'x-bm-code'\)==='verify'\)\{/.test(ap)&&/bm-verified/.test(ap)&&/bm-verified/.test(kj)&&/setInterval\(chk,6000\)/.test(kj)&&/me\(\)\.verify\)\{window\.addEventListener\('bm-verified'/.test(fj),'Protokoll überspringt die erwartete 403; App prüft die Bestätigung im Hintergrund und läuft danach ohne Neuladen weiter (auch Link auf anderem Gerät)');
 ok(/vis==='visible'&&document\.visibilityState==='visible'&&!\/\\\/api\\\/\(log\|use\)\$\//.test(ul)&&/Netzfehler/.test(ul),'«langsam» nur bei sichtbarer Seite und nicht für Hintergrund-Meldungen; Netzfehler des Nutzers getrennt von Serverfehlern')
 ok(/addEventListener\('error',e=>\{if\(e&&\/\^ResizeObserver loop\/\.test\(e\.message\|\|''\)\)return;/.test(ul),'Protokoll zählt den harmlosen Browser-Hinweis «ResizeObserver loop …» nicht als Fehler');
 ok(/\|\|\(r\.status===429&&nm==='\/api\/prefs'\)/.test(ul)&&/if\(r\.status===429\)\{busy=false;setTimeout\(\(\)=>push\(all,since\),2500\);return\}/.test((await import('node:fs')).readFileSync(R+'sync.js','utf8')),'Protokoll überspringt die erwartete 429 der Schreibbremse von /api/prefs (der Abgleich wiederholt selbst)');
 const U=await import(R+'functions/api/use.js'),hang={get:CACHE.get,put:()=>new Promise(()=>{}),list:CACHE.list,delete:CACHE.delete};let waited=null;
 const t0=Date.now(),r=await U.onRequest({data:{bmWho:{email:'neu1@example.org'}},request:new Request(H+'/api/use',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({om:3,hit:2})}),env:{CACHE:hang},waitUntil:p=>{waited=p}});
 ok(r.status===200&&Date.now()-t0<2000&&waited,'Nutzungszähler /api/use antwortet sofort ('+(Date.now()-t0)+' ms), Schreiben im Hintergrund – auch wenn der Speicher hängt');
 ok(/AbortSignal\.timeout\(5000\)/.test(ap)&&/fetch\('\/api\/use',o\)\.catch/.test(ap),'App wartet nie auf /api/use (abschicken und vergessen, 5 s Obergrenze)')}
// Bremse
for(let i=0;i<9;i++)r=await login.onRequestPost({request:rq('/api/auth/login',{body:{email:'x@example.org',passwort:'falsch'}}),env});ok(r.status===429,'nach 8 Fehlversuchen gesperrt (15 min)');
console.log(bad?bad+' FEHLER':'alle '+n+' Konto-Tests bestanden');process.exit(bad?1:0);
