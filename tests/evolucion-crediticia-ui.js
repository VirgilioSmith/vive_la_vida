/* Evolución crediticia (Tarjetas) — vista en PC y móvil, formularios, duplicados, trazabilidad.
   Datos simulados del arnés. ENGINE=webkit para Safari. */
const assert=require('assert');const open=require('./harness');const pw=require('playwright');
const engine=process.env.ENGINE||'chromium';
const {Servidor}=require('./lib-servidor');
process.env.EXTRA_T='creditChanges:(events)=>v405Changes({}, {creditEvents:events}),creditDecode:v405Unflatten';
(async()=>{
 for(const mobile of [false,true]){
  if(mobile)process.env.TOUCH='1';else delete process.env.TOUCH;
  const br=await pw[engine].launch();const {p}=await open(br,mobile?390:1440,mobile?844:900);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const tag=(mobile?'móvil':'PC')+' · '+engine;
  /* acceso desde Wallet */
  await p.evaluate(()=>window.__T.go('wallet'));await p.waitForTimeout(500);
  assert.ok(await p.locator('.vcr-entry').first().isVisible(),tag+': Wallet muestra el acceso a Evolución crediticia');
  await p.locator('.vcr-entry').first().click();await p.waitForTimeout(600);
  assert.ok(await p.locator('.vcr').count(),tag+': abre la vista');
  const seed=await p.evaluate(()=>{const t=window.__T,db=t.dbg(),cs=db.cards.filter(c=>!c.archived);
   cs[0].acquiredOn='2016-03';cs[1].acquiredOn='2025-02';
   db.ruleVersions.push({id:'t1',clave:'tarjeta.condiciones',sujeto:cs[0].id,valor:{limitDOP:150000,limitUSD:2000},desde:'2023-02-10',creada:'x'},{id:'t2',clave:'tarjeta.condiciones',sujeto:cs[0].id,valor:{limitDOP:cs[0].limitDOP,limitUSD:cs[0].limitUSD},desde:'2024-07-01',creada:'x'});
   t.inv();t.go('credit');return {a:cs[0].id,b:cs[1].id,la:cs[0].limitDOP,lb:cs[1].limitDOP}});
  await p.waitForTimeout(500);
  assert.equal(await p.locator('[data-act="credView"]').count(),0);
  assert.equal(await p.locator('[data-cred-display]').inputValue(),'USD');
  assert.match(await p.locator('.vcr-kpi.is-main strong').innerText(),/US\$/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const consolidated=await p.evaluate(()=>{
   const db=window.__T.dbg();
   return db.cards.filter(c=>!c.archived).reduce((sum,c)=>sum+Number(c.limitDOP||0)/db.settings.fx+Number(c.limitUSD||0),0);
  });
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).includes(Math.round(consolidated).toLocaleString('en-US')));
  const institution=await p.locator('.vcr-entity').first().getAttribute('data-cred-entity');
  await p.locator('[data-cred-bank]').selectOption(institution);
  assert.equal(await p.locator('.vcr-entity').count(),1);
  await p.locator('[data-cred-bank]').selectOption('');
  await p.locator('[data-cred-original]').selectOption('DOP');
  /* evolución organizada por entidad, con sus tarjetas */
  const ents=await p.locator('.vcr-entity').count();
  assert.ok(ents>=2,tag+': una fila por entidad ('+ents+')');
  await p.locator('.vcr-entity summary').first().click();await p.waitForTimeout(300);
  assert.ok(await p.locator('.vcr-entity[open] .vcr-card-row').count()>=1,tag+': la entidad muestra sus tarjetas');
  await p.locator('[data-cred-display]').selectOption('DOP');await p.waitForTimeout(300);
  const kpi=await p.locator('.vcr-kpi.is-main strong').innerText();
  assert.ok(kpi.replace(/\s/g,'').includes('RD$'+(seed.la+seed.lb).toLocaleString('en-US')),tag+': capacidad RD$ = suma de límites ('+kpi+')');
  await p.locator('[data-cred-display]').selectOption('USD');await p.waitForTimeout(300);
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).includes('US$'),tag+': vista en US$ independiente');
  await p.locator('[data-cred-display]').selectOption('DOP');await p.waitForTimeout(300);
  for(const per of ['3m','6m','1y','3y','5y','all']){await p.locator('[data-cred-period]').selectOption(per);await p.waitForTimeout(150)}
  /* límite compartido: la tarjeta B comparte con A → la capacidad no se duplica */
  await p.evaluate(b=>{const t=window.__T,db=t.dbg();db.cards.find(c=>c.id===b).sharedLimitWith=db.cards.find(c=>c.id!==b&&!c.archived).id;t.inv();t.go('credit')},seed.b);await p.waitForTimeout(400);
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).replace(/\s/g,'').includes('RD$'+seed.la.toLocaleString('en-US')),tag+': límite compartido contado una vez');
  await p.evaluate(b=>{const t=window.__T,db=t.dbg();delete db.cards.find(c=>c.id===b).sharedLimitWith;t.inv();t.go('credit')},seed.b);await p.waitForTimeout(300);
  /* tarjeta cancelada: cuenta en la historia hasta su cancelación, no en la capacidad actual */
  await p.evaluate(()=>{const t=window.__T,db=t.dbg();db.cards.push({id:'cx-ui',name:'Clásica cancelada',bankId:db.cards[0].bankId,tier:'classic',acquiredOn:'2010-01',limitDOP:40000,limitUSD:0,archived:true,cancelledAt:'2015-06-01T00:00:00Z'});t.inv();t.go('credit')});await p.waitForTimeout(400);
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).replace(/\s/g,'').includes('RD$'+(seed.la+seed.lb).toLocaleString('en-US')),tag+': la cancelada no suma a la capacidad actual');
  assert.ok(/Cancelación de Clásica cancelada/.test(await p.locator('.vcr-timeline').innerText()),tag+': la cancelación aparece en la línea de tiempo');
  assert.ok(/2010/.test(await p.locator('.vcr-kpi').nth(3).innerText()),tag+': la antigüedad parte de la tarjeta más antigua (incluida la cancelada)');
  await p.evaluate(()=>{const t=window.__T,db=t.dbg();db.cards=db.cards.filter(c=>c.id!=='cx-ui');t.inv();t.go('credit')});await p.waitForTimeout(300);
  /* historial manual: alta, duplicado bloqueado, baja con trazabilidad */
  await p.locator('[data-act="credAddEvent"]').first().click();await p.waitForTimeout(300);
  const fill=async()=>{await p.evaluate(a=>{const f=document.getElementById('credEventForm');f.elements.cardId.value=a;f.elements.date.value='2024-08-01';f.elements.currency.value='DOP';f.elements.limit.value=String(window.__T.dbg().cards.find(c=>c.id===a).limitDOP+10000);f.requestSubmit()},seed.a);await p.waitForTimeout(400)};
  await fill();
  let ev=await p.evaluate(()=>window.__T.dbg().creditEvents.filter(e=>!e.deleted));
  assert.strictEqual(ev.length,1,tag+': historial manual guardado');
  assert.ok(ev[0].limit===seed.la+10000&&ev[0].currency==='DOP'&&ev[0].status==='confirmed',tag+': monto y moneda exactos');
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).replace(/\s/g,'').includes('RD$'+(seed.la+seed.lb+10000).toLocaleString('en-US')),tag+': el aumento actualiza el consolidado');

  await p.locator('[data-act="credAddEvent"]').first().click();await p.waitForTimeout(300);await fill();
  assert.ok(/Ya existe un evento equivalente/.test(await p.locator('#formError').innerText()),tag+': duplicado bloqueado');
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().creditEvents.length),1,tag+': sin registros duplicados');
  await p.evaluate(()=>document.querySelector('[data-act="closeModal"]')?.click());await p.waitForTimeout(200);
  await p.evaluate(()=>{const f=document.createElement('form');f.id='credEventForm';f.innerHTML='<input name="cardId" value="x"><input name="date" value="2099-01"><input name="limit" value="5">';document.body.appendChild(f);f.requestSubmit();f.remove()});
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().creditEvents.length),1,tag+': fecha futura o tarjeta inexistente rechazadas');
  /* viver usa su propio diálogo de confirmación (V1011): se acepta con su botón */
  await p.locator('.vcr-manual summary').click();
  await p.locator('[data-act="credEditEvent"]').click();
  const edit=p.locator('#credEventForm');
  assert.equal(await edit.locator('[name="date"]').inputValue(),'2024-08-01');
  await edit.locator('[name="limit"]').fill(String(seed.la+20000));
  await edit.getByRole('button',{name:'Guardar cambios'}).click();
  assert.equal(await p.evaluate(()=>window.__T.dbg().creditEvents[0].limit),seed.la+20000);
  await p.evaluate(()=>{document.querySelector('.vcr-manual')?.setAttribute('open','');document.querySelector('[data-act="credDelEvent"]').click()});await p.waitForTimeout(300);
  await p.locator('.v1011-ok').click();await p.waitForTimeout(400);
  ev=await p.evaluate(()=>window.__T.dbg().creditEvents);
  assert.ok(ev.length===1&&ev[0].deleted===true&&ev[0].deletedAt,tag+': eliminación conserva trazabilidad');
  const server=new Servidor();
  const changes=await p.evaluate(events=>window.__T.creditChanges(events),ev);
  const stored=await server.rpc({p_expected_revision:0,p_client_version:1,p_changes:changes},'credit-test');
  assert.equal(stored.data,1);
  const rows=server.read({table:'finance_values'}).data.filter(r=>r.collection==='creditEvents');
  assert.deepEqual(await p.evaluate(values=>window.__T.creditDecode(values),rows),ev[0],tag+': escritura y lectura relacional del evento');

  await p.locator('.vcr-head-actions [data-act="credAddPast"]').click();await p.waitForTimeout(300);
  const pf=async(o)=>{await p.evaluate(o=>{const f=document.getElementById('credPastForm');f.elements.bankId.value='__new';f.elements.bankId.dispatchEvent(new Event('change',{bubbles:true}));
    f.elements.bankName.value='Banco Popular';f.elements.name.value='Visa Clásica';f.elements.opened.value=o.opened;f.elements.closed.value=o.closed;f.elements.limitDOP.value=o.lim;
    const r=f.querySelector(`[name=raised][value=${o.inc?'yes':'no'}]`);r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));
    if(o.inc){f.querySelector('[name=incDate]').value=o.inc[0];f.querySelector('[name=incLimit]').value=o.inc[1]}
    f.requestSubmit()},o);await p.waitForTimeout(400)};
  await pf({opened:'2004-03',closed:'2003-01',lim:'30000'});
  assert.ok(/no puede ser anterior/.test(await p.locator('#formError').innerText()),tag+': cancelación antes de la apertura rechazada');
  await pf({opened:'2004-03',closed:'2013-08',lim:'30000',inc:['2007-05','20000']});
  assert.ok(/debe ser mayor/.test(await p.locator('#formError').innerText()),tag+': un aumento menor que el límite anterior se rechaza');
  await pf({opened:'2004-03',closed:'2013-08',lim:'30000',inc:['2007-05','60000']});
  let pc=await p.evaluate(()=>window.__T.dbg().creditPastCards);
  assert.ok(pc.length===1&&pc[0].bankName==='Banco Popular'&&pc[0].increases.length===1&&pc[0].increases[0].limit===60000,tag+': tarjeta anterior guardada con su aumento');
  assert.ok(await p.locator('.vcr-entity.is-former').count()===1,tag+': la entidad anterior aparece en Evolución por entidad');
  assert.ok(/Fuiste cliente de mar 2004 a ago 2013/.test(await p.locator('.vcr-entity.is-former').innerText()),tag+': periodo como cliente');
  assert.ok(/Aumento de límite · Visa Clásica/.test(await p.locator('.vcr-timeline').innerText()),tag+': el aumento aparece en la línea de tiempo');
  const capNow=await p.evaluate(()=>window.__T.dbg().cards.filter(c=>!c.archived).length);
  assert.ok(capNow===2&&!(await p.evaluate(()=>window.__T.dbg().cards.some(c=>c.name==='Visa Clásica'))),tag+': no crea tarjetas en Wallet');
  await p.locator('[data-act="credAddPast"][data-id^="past-bank"]').first().click({force:true}).catch(()=>{});await p.waitForTimeout(300);
  await p.evaluate(()=>document.querySelector('[data-act="closeModal"]')?.click());await p.waitForTimeout(200);
  await p.evaluate(()=>{document.querySelector('.vcr-entity.is-former')?.setAttribute('open','');document.querySelector('[data-act="credEditPast"]').click()});await p.waitForTimeout(300);
  await p.evaluate(()=>{const f=document.getElementById('credPastForm');f.elements.limitDOP.value='35000';f.requestSubmit()});await p.waitForTimeout(400);
  pc=await p.evaluate(()=>window.__T.dbg().creditPastCards);
  assert.ok(pc.length===1&&pc[0].limitDOP===35000&&pc[0].rev?.[0]?.limitDOP===30000,tag+': edición conserva la versión anterior');
  await p.evaluate(()=>{document.querySelector('.vcr-entity.is-former')?.setAttribute('open','');document.querySelector('[data-act="credDelPast"]').click()});await p.waitForTimeout(300);
  await p.locator('.v1011-ok').click();await p.waitForTimeout(400);
  pc=await p.evaluate(()=>window.__T.dbg().creditPastCards);
  assert.ok(pc.length===1&&pc[0].deleted===true&&pc[0].deletedAt&&!(await p.locator('.vcr-entity.is-former').count()),tag+': quitar conserva trazabilidad y la saca de la historia');
  assert.deepStrictEqual(errors,[],tag+': sin errores de JavaScript');
  console.log('OK '+tag+': Evolución crediticia (acceso, vista única, monedas, límites compartidos e historial)');
  await br.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
