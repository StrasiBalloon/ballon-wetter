/* Tarifseite abo.html: Abo (Standard) und Einmalzahlung, Abschluss, «Abo aktiv», Kündigen. PayPal und Server nachgestellt. Aufruf: NODE_PATH=$(npm root -g) node test/t_abo_ui.mjs */
import { createRequire } from 'node:module'; import fs from 'node:fs';
const R=new URL('..',import.meta.url).pathname, require=createRequire(import.meta.url), {chromium}=require('playwright');
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome'}), p=await (await br.newContext({locale:'de-CH'})).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
const plans={std:{name:{de:'Startwiese'},price:{m:0,y:0},feat:{de:['a']}},pro:{name:{de:'Aufwind'},price:{m:9,y:79},prices:{CHF:{m:9,y:79}},feat:{de:['b']}},full:{name:{de:'Höhenflug'},price:{m:19,y:169},prices:{CHF:{m:19,y:169}},feat:{de:['c']}}};
let ME={login:true,email:'t@example.org',plan:'full',trial:true,until:Date.now()+5*864e5,sub:null,intro:null}; const calls=[];
await p.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.hostname==='www.paypal.com')return r.fulfill({contentType:'application/javascript',body:`window.__sdk=${JSON.stringify(u.search)};window.__n=(window.__n||0)+1;window[document.currentScript.getAttribute('data-namespace')]={Buttons:o=>({render:s=>{const b=document.createElement('button');b.textContent=o.createSubscription?'ABO':'PAY';b.className='ppx';b.onclick=async()=>{try{if(o.createSubscription){const id=await o.createSubscription();await o.onApprove({subscriptionID:id})}else{const id=await o.createOrder();}}catch(e){o.onError(e)}};document.querySelector(s).appendChild(b)}})}`});
  if(u.pathname==='/api/me')return r.fulfill({json:ME});
  if(u.pathname==='/api/pay/config')return r.fulfill({json:{mode:'api',clientId:'cid',sandbox:false,plans,twint:false}});
  if(u.pathname==='/api/pay/sub'){const b=JSON.parse(r.request().postData());calls.push(b);if(b.act==='create')return r.fulfill({json:{id:'I-TEST123'}});if(b.act==='ok'){ME=Object.assign({},ME,{plan:'pro',trial:false,until:Date.now()+31*864e5,sub:{st:'ACTIVE',plan:'pro',per:'m',next:Date.now()+31*864e5}});return r.fulfill({json:{ok:true,me:ME}})}if(b.act==='cancel'){ME=Object.assign({},ME,{sub:{st:'CANCELLED',plan:'pro',per:'m',next:0}});return r.fulfill({json:{ok:true,me:ME}})}}
  if(u.pathname==='/api/pay/create'){calls.push({act:'einmal'});return r.fulfill({json:{id:'ORD'}})}
  const f=R+(u.pathname==='/'?'index.html':u.pathname.slice(1)); if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f}); return r.fulfill({status:404,body:''})});
await p.goto('http://bm.test/abo.html'); await p.waitForSelector('.ppx');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
ok(await p.evaluate(()=>/vault=true&intent=subscription/.test(window.__sdk))&&await p.locator('.ppx').count()===2&&await p.locator('[data-mode=abo][aria-pressed=true]').count()===1&&/bucht den Betrag/.test(await p.locator('#terms').textContent()),'Standard: Abo – PayPal im Abo-Modus geladen, zwei Knöpfe, Hinweistext zum Abo');
await p.locator('[data-per=m]').click(); await p.waitForSelector('.ppx'); await p.locator('#pp-pro .ppx').click(); await p.waitForTimeout(300);
ok(calls.length===0&&/Haken/.test(await p.locator('#msg').textContent()),'ohne Haken: kein Abo, Hinweis');
await p.locator('#vz').check(); await p.locator('#pp-pro .ppx').click(); await p.waitForSelector('[data-subcancel]');
ok(calls[0].act==='create'&&calls[0].plan==='pro'&&calls[0].per==='m'&&calls[1].act==='ok'&&calls[1].subscriptionID==='I-TEST123'&&/Abo aktiv/.test(await p.locator('[data-substate]').textContent())&&await p.locator('.ppx').count()===0&&/Zum Wechseln/.test(await p.locator('[data-plan=full] .act').textContent()),'Abo abgeschlossen: «Abo aktiv · nächste Abbuchung», «Abo kündigen», keine weiteren Knöpfe');
p.on('dialog',d=>d.accept()); await p.locator('[data-subcancel]').click(); await p.waitForSelector('.ppx');
ok(calls[2].act==='cancel'&&/Abo beendet/.test(await p.locator('[data-substate]').textContent())&&/gekündigt/.test(await p.locator('#msg').textContent()),'Kündigen: «Abo beendet», Knöpfe wieder da');
await p.locator('[data-mode=einmal]').click(); await p.waitForFunction(()=>/intent=capture/.test(window.__sdk)); await p.waitForSelector('.ppx');
ok(await p.locator('.ppx').first().textContent()==='PAY'&&/Einmalig:/.test(await p.locator('#terms').textContent()),'Umschalten auf «Einmalig»: PayPal im Einmal-Modus');
await p.locator('[data-mode=abo]').click();await p.waitForSelector('.ppx');await p.locator('[data-mode=einmal]').click();await p.waitForSelector('.ppx');await p.locator('[data-mode=abo]').click();await p.waitForTimeout(500);
ok(await p.locator('.ppx').count()===2&&await p.locator('.ppx').first().textContent()==='ABO'&&await p.evaluate(()=>window.__n)===2,'mehrmals umschalten: Knöpfe bleiben, PayPal je Zahlart nur einmal geladen');
ok(!errs.length,'keine Skriptfehler '+errs.join(' | '));
await br.close(); console.log(bad?bad+' FEHLER':'alle '+n+' ok'); process.exit(bad?1:0);
