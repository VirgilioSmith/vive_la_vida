'use strict';

const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {Servidor}=require('./lib-servidor');
process.env.MOCKFILE='mock-servidor.js';
process.env.NOBOOT='1';
process.env.FREEZE='2026-12-14T12:00:00Z';
const open=require('./harness');

async function waitSaved(page){
 await page.waitForFunction(()=>{
  const state=window.__T.sync();
  return state.active&&!state.dirty&&!state.saving&&!state.conflict;
 });
}
async function inbox(browser,{width,theme}){
 process.env.THEME=theme;
 if(width<791)process.env.TOUCH='1';else delete process.env.TOUCH;
 const server=new Servidor();
 const {ctx,p}=await open(browser,width,850,c=>c.exposeFunction('__srv',(op,data)=>
  op==='rpc'?server.rpc(data,'A'):server.read(data)));
 p.setDefaultTimeout(12000);
 const errors=[];p.on('pageerror',error=>errors.push(error.message));
 try{
  await waitSaved(p);
  const before=await p.evaluate(theme=>{
   const t=window.__T,db=t.dbg();
   db.settings.theme=theme;
   const draft=(date,note)=>({id:crypto.randomUUID(),origin:'inbox',status:'unclassified',created:date+'T11:00:00.000Z',
    formId:'transactionForm',values:{type:'expense',date,note,amount:5.05,currency:'DOP'}});
   db.pendingOperations.push(draft('2026-12-13','Ayer de prueba'),draft('2026-12-12','Anterior de prueba'));
   db.cards=[];
   db.accounts.forEach(a=>{a.opening=1000;a.opened='2026-01-01';});
   t.persist();t.go('overview');
   return db.transactions.length;
  },theme);
  await waitSaved(p);
  await p.evaluate(()=>window.__T.go('register'));
  assert.equal(await p.locator('#page [data-act="openMovementInbox"]').count(),0,'Movimientos sin acceso a la Bandeja');
  await p.evaluate(()=>window.__T.go('overview'));
  if(width>900){assert.equal(await p.locator('[data-act="openMovementInbox"]').count(),0,'Web (PC) sin Bandeja de entrada');return;}
  assert.equal(await p.locator('.home-inbox-count').innerText(),'2','Inicio móvil muestra los pendientes de la Bandeja');
  assert.ok(await p.evaluate(()=>{const m=document.querySelector('.v1124-matrix-kpi'),h=document.querySelector('.home-inbox');return !!m&&m.nextElementSibling===h}),'Bandeja justo después de la matriz');
  await p.getByRole('button',{name:'Bandeja de entrada'}).click();
  const capture=p.locator('#movementInboxCapture'),amount=capture.locator('[name=amount]');
  const count=p.locator('.movement-inbox-metrics dd').first();
  assert.ok(await amount.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=32),'Importe destacado en móvil y PC');
  if(theme==='black')assert.ok(await p.evaluate(()=>document.body.classList.contains('theme-black')),'Tema Black aplicado');
  assert.equal(await count.innerText(),'2');
  assert.equal(await p.getByRole('button',{name:'Clasificar movimientos'}).isEnabled(),false);
  await amount.fill('1.005');
  await p.getByRole('button',{name:'Añadir a la bandeja'}).click();
  assert.match(await capture.getByRole('alert').innerText(),/dos decimales/);
  await amount.fill('20,15');
  await capture.getByText('USD',{exact:true}).click();
  await capture.locator('[name=note]').fill('Café USD');
  await p.getByRole('button',{name:'Añadir a la bandeja'}).evaluate(button=>{button.click();button.click();});
  await waitSaved(p);
  assert.equal(await amount.inputValue(),'');
  assert.equal(await capture.locator('[name=note]').inputValue(),'');
  assert.equal(await count.innerText(),'3');
  assert.deepEqual(await p.locator('.movement-inbox-group h3').allInnerTexts(),['Hoy','Ayer','12 dic de 2026']);
  assert.deepEqual(await p.locator('.movement-inbox-metrics dd').nth(1).locator('span').allInnerTexts(),['RD$10.10','US$20.15']);
  const pending=server.doc().pendingOperations.find(x=>x.values.note==='Café USD');
  assert.equal(pending.status,'unclassified');
  assert.equal(pending.created,'2026-12-14T12:00:00.000Z');
  assert.equal(pending.values.date,'2026-12-14');
  assert.equal(pending.values.amount,20.15);
  assert.equal((server.doc().transactions||[]).length,before);
  if(process.env.INBOX_SCREENSHOTS)await p.screenshot({path:process.env.INBOX_SCREENSHOTS+'-'+width+'.png'});

  const classify=async note=>{
   const form=p.locator('#transactionForm');
   await p.waitForFunction(note=>document.querySelector('#transactionForm [name="note"]')?.value===note,note);
   assert.equal(await form.locator('[name=note]').inputValue(),note);
   assert.equal(await form.locator('[name=category]').inputValue(),'');
   await form.locator('[data-fast-category]').first().click();
   await form.locator('button[type=submit]').click();
  };

  await p.locator('.movement-inbox-item').filter({hasText:'Café USD'}).click();
  await classify('Café USD');
  await waitSaved(p);
  assert.equal(await count.innerText(),'2');
  const posted=server.doc().transactions.find(x=>x.id===pending.id);
  assert.equal(posted.amount,20.15);
  assert.equal(posted.currency,'USD');
  assert.equal(posted.created,pending.created);
  assert.ok(posted.category);
  assert.ok(!server.doc().pendingOperations.some(x=>x.id===pending.id));

  for(const note of ['Ayer de prueba','Anterior de prueba'])await p.getByRole('checkbox',{name:new RegExp(note)}).check();
  await p.getByRole('button',{name:'Clasificar movimientos'}).click();
  await classify('Ayer de prueba');
  await classify('Anterior de prueba');
  await waitSaved(p);
  assert.equal(await count.innerText(),'0');
  assert.equal((server.doc().pendingOperations||[]).length,0);
  assert.equal(server.doc().transactions.length,before+3);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Bandeja de entrada sin desbordamiento');
  assert.deepEqual(errors,[],'sin errores de página');
 }finally{
  await ctx.close();
 }
}

(async()=>{
 const engine=process.env.INBOX_ENGINE==='webkit'?webkit:chromium;
 const executablePath=process.env.INBOX_EXECUTABLE;
 const browser=await engine.launch(executablePath?{executablePath}:{});
 try{
  await inbox(browser,{width:320,theme:'black'});
  await inbox(browser,{width:1440,theme:'light'});
  console.log('Bandeja de entrada · solo en Inicio móvil (tras la matriz); captura y clasificación individual y múltiple; ausente en web y en Movimientos.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
