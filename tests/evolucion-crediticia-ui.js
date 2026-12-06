/* Evolución crediticia (Tarjetas) — vista en PC y móvil, formularios, duplicados, trazabilidad y simulador.
   Datos simulados del arnés. ENGINE=webkit para Safari. */
const assert=require('assert');const open=require('./harness');const pw=require('playwright');
const engine=process.env.ENGINE||'chromium';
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
  /* cinco perspectivas */
  for(const v of ['evo','pos','str','sim','neg']){
   await p.locator(`[data-act="credView"][data-id="${v}"]`).click();await p.waitForTimeout(350);
   assert.strictEqual(await p.locator('.vcr').getAttribute('data-view'),v,tag+': perspectiva '+v);
   const over=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
   assert.ok(over<=1,tag+': sin desbordamiento horizontal en '+v+' ('+over+'px)');
  }
  /* capacidad sin duplicar y monedas independientes */
  await p.locator('[data-act="credView"][data-id="evo"]').click();await p.waitForTimeout(300);
  /* «Todo» viene seleccionado: RD$ + US$ a la tasa de viver */
  assert.strictEqual(await p.locator('[data-act="credCur"][data-id="ALL"]').getAttribute('aria-pressed'),'true',tag+': «Todo» seleccionado por defecto');
  const all=await p.evaluate(()=>{const db=window.__T.dbg(),cs=db.cards.filter(c=>!c.archived);return cs.reduce((a,c)=>a+Number(c.limitDOP||0)+Number(c.limitUSD||0)*Number(db.settings.fx),0)});
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).replace(/\s/g,'').includes('RD$'+all.toLocaleString('en-US')),tag+': «Todo» = RD$ + US$ × tasa ('+all+')');
  /* evolución organizada por entidad, con sus tarjetas */
  const ents=await p.locator('.vcr-entity').count();
  assert.ok(ents>=2,tag+': una fila por entidad ('+ents+')');
  await p.locator('.vcr-entity summary').first().click();await p.waitForTimeout(300);
  assert.ok(await p.locator('.vcr-entity[open] .vcr-card-row').count()>=1,tag+': la entidad muestra sus tarjetas');
  await p.locator('[data-act="credCur"][data-id="DOP"]').click();await p.waitForTimeout(300);
  const kpi=await p.locator('.vcr-kpi.is-main strong').innerText();
  assert.ok(kpi.replace(/\s/g,'').includes('RD$'+(seed.la+seed.lb).toLocaleString('en-US')),tag+': capacidad RD$ = suma de límites ('+kpi+')');
  await p.locator('[data-act="credCur"][data-id="USD"]').click();await p.waitForTimeout(300);
  assert.ok((await p.locator('.vcr-kpi.is-main strong').innerText()).includes('US$'),tag+': vista en US$ independiente');
  await p.locator('[data-act="credCur"][data-id="DOP"]').click();await p.waitForTimeout(300);
  for(const per of ['3m','6m','1y','3y','5y','all']){await p.locator(`[data-act="credPeriod"][data-id="${per}"]`).click();await p.waitForTimeout(150)}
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
  const fill=async()=>{await p.evaluate(a=>{const f=document.getElementById('credEventForm');f.elements.cardId.value=a;f.elements.date.value='2020-05';f.elements.currency.value='DOP';f.elements.limit.value='100000';f.requestSubmit()},seed.a);await p.waitForTimeout(400)};
  await fill();
  let ev=await p.evaluate(()=>window.__T.dbg().creditEvents.filter(e=>!e.deleted));
  assert.strictEqual(ev.length,1,tag+': historial manual guardado');
  assert.ok(ev[0].limit===100000&&ev[0].currency==='DOP'&&ev[0].status==='confirmed',tag+': monto y moneda exactos');
  await p.locator('[data-act="credAddEvent"]').first().click();await p.waitForTimeout(300);await fill();
  assert.ok(/ya está registrado/.test(await p.locator('#formError').innerText()),tag+': duplicado bloqueado');
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().creditEvents.length),1,tag+': sin registros duplicados');
  await p.evaluate(()=>document.querySelector('[data-act="closeModal"]')?.click());await p.waitForTimeout(200);
  await p.evaluate(()=>{const f=document.createElement('form');f.id='credEventForm';f.innerHTML='<input name="cardId" value="x"><input name="date" value="2099-01"><input name="limit" value="5">';document.body.appendChild(f);f.requestSubmit();f.remove()});
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().creditEvents.length),1,tag+': fecha futura o tarjeta inexistente rechazadas');
  /* viver usa su propio diálogo de confirmación (V1011): se acepta con su botón */
  await p.evaluate(()=>{document.querySelector('.vcr-manual')?.setAttribute('open','');document.querySelector('[data-act="credDelEvent"]').click()});await p.waitForTimeout(300);
  await p.locator('.v1011-ok').click();await p.waitForTimeout(400);
  ev=await p.evaluate(()=>window.__T.dbg().creditEvents);
  assert.ok(ev.length===1&&ev[0].deleted===true&&ev[0].deletedAt,tag+': eliminación conserva trazabilidad');
  /* negociaciones: alta, edición con versión anterior conservada */
  await p.locator('[data-act="credView"][data-id="neg"]').click();await p.waitForTimeout(300);
  await p.locator('[data-act="credAddNeg"]').click();await p.waitForTimeout(300);
  await p.evaluate(()=>{const f=document.getElementById('credNegForm');f.elements.date.value='2026-06-01';f.elements.prevLimit.value='350000';f.elements.requestedLimit.value='600000';f.elements.status.value='rejected';f.elements.arguments.value='Antigüedad de 10 años';f.requestSubmit()});await p.waitForTimeout(400);
  let negs=await p.evaluate(()=>window.__T.dbg().creditNegotiations);
  assert.ok(negs.length===1&&negs[0].requestedLimit===600000&&negs[0].status==='rejected',tag+': negociación registrada');
  await p.locator('[data-act="credEditNeg"]').click();await p.waitForTimeout(300);
  await p.evaluate(()=>{const f=document.getElementById('credNegForm');f.elements.status.value='partial';f.elements.approvedLimit.value='450000';f.requestSubmit()});await p.waitForTimeout(400);
  negs=await p.evaluate(()=>window.__T.dbg().creditNegotiations);
  assert.ok(negs.length===1&&negs[0].status==='partial'&&negs[0].approvedLimit===450000&&negs[0].rev?.[0]?.status==='rejected',tag+': edición conserva la versión anterior');
  assert.ok(/100 %/.test(await p.locator('.vcr-kpis.is-neg').innerText()),tag+': tasa de éxito recalculada');
  /* tarjetas anteriores (canceladas): alta con aumentos, validaciones, edición con trazabilidad y baja */
  await p.locator('[data-act="credView"][data-id="evo"]').click();await p.waitForTimeout(300);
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
  /* Estratega → Simulador con datos reales separados de hipótesis */
  await p.locator('[data-act="credView"][data-id="sim"]').click();await p.waitForTimeout(300);
  await p.evaluate(()=>{const f=document.getElementById('credSimForm');f.elements.limit.value='2000000';f.elements.tier.value='black';f.requestSubmit()});await p.waitForTimeout(500);
  const out=await p.locator('.vcr-sim-out').innerText();
  assert.ok(/Datos reales/i.test(out)&&/Escenario hipotético/i.test(out)&&/Recomendación/i.test(out),tag+': el simulador separa datos, escenario y recomendación');
  assert.ok(/No es una aprobación/.test(await p.locator('.vcr-disclaimer').first().innerText()),tag+': advierte que no es una aprobación');
  assert.ok((await p.locator('#vcrDraftEmail').innerText()).includes('RD$2,000,000'),tag+': borrador con el monto planteado');
  assert.deepStrictEqual(errors,[],tag+': sin errores de JavaScript');
  console.log('OK '+tag+': Evolución crediticia (acceso, 5 perspectivas, monedas, límites compartidos, historial, negociaciones, simulador)');
  await br.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
