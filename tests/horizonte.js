/* Horizonte financiero (PC y móvil) — conciliación al centavo con datos simulados: asignación única por vencimiento,
   ingreso del mismo día no disponible, DOP y USD independientes, recálculo inmediato, matriz y panel.
   ENGINE=webkit para Safari. */
const assert=require('assert');const pw=require('playwright');
process.env.FREEZE=process.env.FREEZE||'2026-03-10T12:00:00';
process.env.EXTRA_T='hz:c=>vHz(c)';
const open=require('./harness');const engine=process.env.ENGINE||'chromium';
(async()=>{
 const br=await pw[engine].launch();const {p}=await open(br,1440,900);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const read=()=>p.evaluate(()=>{const pack=h=>({months:h.months,liquidity:h.liquidity,earlier:h.earlier,cash:h.cash,
  cells:Object.fromEntries([...h.cells].map(([d,c])=>[d,{cents:c.cents,missing:c.missing,n:c.items.length,est:c.estimated}])),
  totals:Object.fromEntries(h.totals),byMonth:Object.fromEntries(h.byMonth),obl:h.obligations.map(o=>({key:o.key,cents:o.cents,covered:o.covered,missing:o.missing,due:o.due,effDue:o.effDue,deadline:o.deadline,alloc:o.alloc.map(a=>[a.lot.key,a.cents])})),
  lots:h.lots.map(l=>({key:l.key,cents:l.cents,remaining:l.remaining}))});
  const t=window.__T;t.inv();return {DOP:pack(t.hz('DOP')),USD:pack(t.hz('USD'))}});
 /* Escenario simulado: se reemplazan las colecciones del documento de prueba (nunca datos reales). */
 await p.evaluate(()=>{const db=window.__T.dbg();
  db.accounts=[{id:'a1',name:'Corriente',kind:'checking',currency:'DOP',opening:4000,opened:'2026-01-01'},{id:'a2',name:'Dólares',kind:'checking',currency:'USD',opening:500,opened:'2026-01-01'},{id:'a3',name:'Ahorro',kind:'savings',currency:'DOP',opening:99999,opened:'2026-01-01'}];
  db.cards=[{id:'c1',name:'Tarjeta uno',cutDay:15,dueDay:5,opened:'2026-01-01',limitDOP:100000,limitUSD:2000},{id:'c2',name:'Tarjeta dos',cutDay:15,dueDay:25,opened:'2026-01-01',limitDOP:50000}];
  const tx=(id,date,type,amount,extra)=>Object.assign({id,date,type,amount,currency:'DOP',category:'Prueba',created:'2026-01-01T00:00:00Z'},extra);
  db.transactions=[tx('t1','2026-02-10','card_charge',3000,{cardId:'c1'}),tx('t2','2026-02-20','card_charge',8000,{cardId:'c1'}),tx('t3','2026-03-20','card_charge',1500,{cardId:'c1'}),
   tx('t4','2026-03-01','card_charge',2000,{cardId:'c2'}),tx('t5','2026-03-01','card_charge',300,{cardId:'c1',currency:'USD'}),tx('t6','2026-03-30','income',5000,{accountId:'a1'})];
  db.incomeSchedules=[{id:'s1',name:'Nómina',kind:'informal',active:true,grossMonthly:6000,frequency:'monthly',nextDue:'2026-03-25',currency:'DOP'}];
  for(const k of ['loans','recurring','personalLoans','extraIncomes'])db[k]=[];db.smart360={...(db.smart360||{}),planned:[]};
  window.__T.inv();});
 let r=await read(),d=r.DOP;
 assert.deepStrictEqual(d.months,['2026-03','2026-04','2026-05'],'próximos 90 días: mes actual y dos siguientes');
 assert.strictEqual(d.liquidity,400000,'liquidez = cuentas corrientes en RD$, sin ahorro ni USD');
 const by=k=>d.obl.find(o=>o.key===k);
 // 1) corte vencido (15 feb, vence 5 mar) se atiende hoy con liquidez
 assert.deepStrictEqual([by('card:c1:2026-02-15').effDue,by('card:c1:2026-02-15').covered,by('card:c1:2026-02-15').missing],['2026-03-10',300000,0],'corte vencido cubierto hoy');
 // 2) tarjeta dos vence 25 mar: la nómina del 25 NO está disponible → faltan RD$1,000.00
 assert.deepStrictEqual([by('card:c2:2026-03-15').covered,by('card:c2:2026-03-15').missing,by('card:c2:2026-03-15').deadline],[100000,100000,'2026-03-24'],'ingreso del mismo día no disponible');
 // 3) tarjeta uno (15 mar, vence 5 abr) usa nómina 25 mar + ingreso 30 mar
 assert.strictEqual(by('card:c1:2026-03-15').missing,0,'corte de marzo cubierto con ingresos previos');
 assert.deepStrictEqual(by('card:c1:2026-03-15').alloc,[['income:s1:2026-03-25',600000],['tx:t6',200000]],'desglose por fuente sin reutilizar ingresos');
 assert.strictEqual(by('card:c1:2026-04-15').cents,150000,'cargo fechado a futuro en su ciclo');
 // matriz: grupo del 15 de marzo = 2 obligaciones; el faltante consolidado no se duplica
 assert.deepStrictEqual(d.cells['2026-03-15'],{cents:1000000,missing:100000,n:2,est:true},'celda agrupada');
 assert.deepStrictEqual(d.totals['2026-03'],{cents:1000000,missing:100000},'total de marzo');
 assert.deepStrictEqual(d.earlier,{count:1,cents:300000,missing:0},'corte anterior pendiente fuera de la matriz');
 // KPI por mes: lo que vence, los ingresos que entran y el faltante de lo que vence
 assert.deepStrictEqual(d.byMonth,{'2026-03':{pay:500000,income:1100000,missing:100000},'2026-04':{pay:800000,income:600000,missing:0},'2026-05':{pay:150000,income:600000,missing:0}},'KPI mensuales');
 // conciliación: cada obligación = cubierto + faltante; ningún lote entrega más de lo que tiene
 for(const cur of ['DOP','USD']){const h=r[cur];
  for(const o of h.obl)assert.strictEqual(o.covered+o.missing,o.cents,cur+': cubierto + faltante = monto ('+o.key+')');
  for(const o of h.obl)assert.strictEqual(o.alloc.reduce((t,a)=>t+a[1],0),o.covered,cur+': asignaciones = cubierto');
  for(const l of h.lots){const used=h.obl.reduce((t,o)=>t+o.alloc.filter(a=>a[0]===l.key).reduce((s,a)=>s+a[1],0),0);assert.strictEqual(used+l.remaining,l.cents,cur+': lote usado una sola vez ('+l.key+')')}
  const sumCells=Object.values(h.totals).reduce((t,x)=>t+x.cents,0)+h.earlier.cents+h.cash.cents,sumObl=h.obl.reduce((t,o)=>t+o.cents,0);
  assert.strictEqual(sumCells,sumObl,cur+': diferencia de conciliación 0.00');
 }
 // USD independiente
 assert.strictEqual(r.USD.liquidity,50000,'liquidez en US$');
 assert.deepStrictEqual(r.USD.cells['2026-03-15'],{cents:30000,missing:0,n:1,est:true},'corte en US$ cubierto con US$');
 /* recálculo inmediato: un ingreso proyectado antes del 25 elimina el faltante; un pago reduce la deuda y la liquidez */
 await p.evaluate(()=>{const db=window.__T.dbg();db.smart360.planned.push({id:'pl1',kind:'income',name:'Comisión',amount:1000,currency:'DOP',date:'2026-03-20'});window.__T.inv()});
 r=await read();assert.strictEqual(r.DOP.cells['2026-03-15'].missing,0,'ingreso proyectado recalcula el faltante');
 await p.evaluate(()=>{const db=window.__T.dbg();db.transactions.push({id:'t7',date:'2026-03-10',type:'card_payment',amount:2000,currency:'DOP',cardId:'c2',accountId:'a1',created:'2026-03-10T00:00:00Z'});window.__T.inv()});
 r=await read();assert.strictEqual(r.DOP.liquidity,200000,'el pago reduce la liquidez');assert.strictEqual(r.DOP.cells['2026-03-15'].cents,800000,'el pago elimina la obligación pagada');
 /* vista PC: pestaña, matriz, panel y Escape */
 await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(400);
 await p.locator('.universe-switch [data-id="horizon"]').click();await p.waitForTimeout(500);
 assert.deepStrictEqual(await p.locator('[data-hz-ccy]').allInnerTexts(),['Todo','Pesos','Dólares']);
 assert.strictEqual(await p.locator('[data-hz-ccy="all"]').getAttribute('aria-pressed'),'true');
 assert.strictEqual(await p.locator('.hz-col h4').count(),6,'una columna por mes y moneda');
 assert.deepStrictEqual(await p.locator('.hz-kpis strong').allInnerTexts(),['RD$9,500.00','RD$0.00','US$300.00','US$0.00']);
 await p.locator('[data-hz-cell="2026-03-15"][data-hz-cell-ccy="USD"]').click();
 assert.match(await p.locator('.hz-side').innerText(),/Pendiente del corte\s+US\$300\.00/);
 await p.keyboard.press('Escape');
 await p.locator('[data-hz-ccy="DOP"]').click();
 assert.strictEqual(await p.locator('.hz-col').nth(0).locator('tbody tr').count(),await p.locator('.hz-col').nth(2).locator('tbody tr').count(),'los días se alinean entre meses');
 assert.deepStrictEqual(await p.locator('.hz-kpis strong').allInnerTexts(),['RD$9,500.00','RD$0.00'],'próximos cortes y dinero adicional necesario (tras el pago y el ingreso previsto)');
 assert.ok(!/Tarjeta uno|Tarjeta dos/.test(await p.locator('.hz-cols').innerText()),'sin nombres de tarjetas en la matriz');
 assert.strictEqual(await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth<=1),true,'sin desbordamiento horizontal');
 await p.locator('[data-hz-cell="2026-03-15"]').click();await p.waitForTimeout(300);
 const panel=await p.locator('.hz-side').innerText();
 for(const s of ['Fecha de corte','Fecha límite de pago','Pendiente del corte','Liquidez asignable','Ingresos disponibles antes del vencimiento','Monto cubierto','Cobertura','Capital adicional','Fecha límite para obtenerlo','Ingresos por fuente'])assert.ok(panel.includes(s),'panel: '+s);
 await p.keyboard.press('Escape');await p.waitForTimeout(200);assert.strictEqual(await p.locator('#hz-panel').count(),0,'Escape cierra el panel');
 await p.locator('[data-hz-ccy="USD"]').click();await p.waitForTimeout(400);assert.ok((await p.locator('.hz-note').innerText()).includes('US$'),'cambio a US$');
 assert.strictEqual(await p.locator('.hz-col-kpi').count(),3,'un KPI por mes');
 assert.deepStrictEqual(errors,[],'sin errores de página');
 await p.context().close();

 process.env.FREEZE='2026-04-10T12:00:00';
 process.env.TOUCH='1';
 const {p:mobile}=await open(br,320,740);
 const mobileErrors=[];mobile.on('pageerror',e=>mobileErrors.push(e.message));
 const result=await mobile.evaluate(()=>{
  const t=__T,db=t.dbg();
  db.cards=[
   {id:'month-end',name:'Fin de mes',cutDay:30,dueDay:31,opened:'2026-01-01'},
   {id:'credit',name:'Saldo a favor',cutDay:15,dueDay:5,opened:'2026-01-01'},
   {id:'recurring',name:'Suscripciones',cutDay:15,dueDay:25,opened:'2026-01-01'}
  ];
  const tx=(id,date,type,amount,cardId='month-end',extra={})=>({id,date,type,amount,cardId,currency:'DOP',...extra});
  const duplicate=tx('feb','2026-02-28','card_charge',100.01);
  const recurring=tx('rec','2026-04-12','card_charge',7.09,'recurring',{recurringId:'stream'});
  db.accounts=[];db.incomeSchedules=[];db.loans=[];db.personalLoans=[];db.extraIncomes=[];db.statements=[];db.smart360={planned:[]};
  db.recurring=[{id:'stream',nextDue:'2026-04-12',frequency:'quarterly',amount:7.09,source:'card:recurring',currency:'DOP'},
   {id:'overdue',nextDue:'2026-03-15',frequency:'annual',amount:9,source:'card:recurring',currency:'DOP'}];
  db.transactions=[
   duplicate,{...duplicate},tx('mar-first','2026-03-01','card_charge',20.03),tx('mar-cut','2026-03-30','card_charge',35.04),
   tx('post-cut','2026-03-31','card_charge',22.22),tx('payment','2026-03-31','card_payment',10.02),
   tx('credit-note','2026-04-01','card_refund',1.01),tx('future-payment','2026-04-11','card_payment',500),
   tx('apr-cut','2026-04-30','card_charge',3.03),tx('after-apr','2026-05-01','card_charge',40.04),
   tx('prepaid','2026-04-02','card_payment',40.11,'credit'),tx('after-credit','2026-04-05','card_charge',4.04,'credit'),
   tx('future-a','2026-04-14','card_charge',15.02,'credit'),tx('future-b','2026-05-14','card_charge',25.12,'credit'),
   tx('usd','2026-03-30','card_charge',12.34,'month-end',{currency:'USD'}),
   recurring,{...recurring}
  ];
  t.inv();const dop=t.hz('DOP'),usd=t.hz('USD');
  t.go('mobilehub');
  const pack=h=>Object.fromEntries(h.obligations.map(o=>[o.key,[o.cents,o.due,o.estimated]]));
  return {DOP:pack(dop),USD:pack(usd)};
 });
 assert.deepStrictEqual(result.DOP,{
  'card:month-end:2026-02-28':[8898,'2026-03-31',false],
  'card:month-end:2026-03-30':[5507,'2026-03-31',false],
  'card:recurring:2026-04-15':[709,'2026-04-25',true],
  'card:month-end:2026-04-30':[2525,'2026-05-31',true],
  'card:credit:2026-05-15':[407,'2026-06-05',true],
  'card:month-end:2026-05-30':[4004,'2026-05-31',true]
 },'cortes sin mezclar, pagos y devolución al centavo, saldo a favor aplicado una sola vez y proyecciones sin duplicar');
 assert.deepStrictEqual(result.USD,{'card:month-end:2026-03-30':[1234,'2026-03-31',false]},'las monedas son independientes');
 await mobile.locator('.vx2-horizon').tap();
 assert.deepStrictEqual(await mobile.locator('[data-hz-currency]').evaluateAll(rows=>rows.map(x=>x.dataset.hzCurrency)),['DOP','USD']);
 await mobile.locator('[data-hz-cell="2026-02-28"]').tap();
 assert.match(await mobile.locator('.hz-side').innerText(),/Pendiente del corte\s+RD\$88\.98/);
 await mobile.locator('.hz-side [data-hz-close]').tap();
 await mobile.locator('[data-hz-ccy="USD"]').tap();
 assert.strictEqual(await mobile.locator('[data-hz-currency]').count(),1);
 await mobile.locator('[data-hz-cell="2026-03-30"][data-hz-cell-ccy="USD"]').tap();
 assert.match(await mobile.locator('.hz-side').innerText(),/Pendiente del corte\s+US\$12\.34/);
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'móvil sin desbordamiento');
 assert.deepStrictEqual(mobileErrors,[],'sin errores de página en móvil');
 await br.close();console.log('OK: Horizonte financiero · '+engine);
})().catch(e=>{console.error(e);process.exit(1)});
