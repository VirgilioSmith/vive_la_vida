'use strict';
/* Bancos PC · «Evolución financiera» y filas compactas de «Mis productos»: series Ingresos, Egresos, Resultado neto y Fondos contra un cálculo independiente (sin contar transferencias
   internas ni pagos de tarjeta como egreso; la compra con tarjeta cuenta una sola vez), consistencia con los indicadores superiores, filtros, series conmutables, tooltip, banco seleccionado,
   estilo minimalista, responsive de escritorio, tres temas y móvil intacto. Uso: node tests/bancos-evolucion.js (BEV_BROWSER=webkit para Safari) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
process.env.EXTRA_T="mut:(code)=>{new Function('db',code)(db);v99Invalidate();render()}";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++};
/* Dos bancos: B1 con cuenta A1, tarjeta C1 y una cuenta A2 (traspaso interno); B2 con su propia cuenta A3 */
const ESC=`db.settings.fx=60;const b1=db.banks[0].id,b2=db.banks[1].id;
db.accounts=[{id:"A1",name:"Cuenta 1",bankId:b1,kind:"checking",currency:"DOP",opening:1000,openingBalance:1000,opened:"2026-01-01"},{id:"A2",name:"Cuenta 2",bankId:b1,kind:"savings",currency:"DOP",opening:0,openingBalance:0,opened:"2026-01-01"},{id:"A3",name:"Cuenta 3",bankId:b2,kind:"checking",currency:"DOP",opening:200,openingBalance:200,opened:"2026-01-01"}];
db.cards=[{id:"C1",name:"Tarjeta 1",bankId:b1,cutDay:21,dueDay:16,minPct:5,aprDOP:42,aprUSD:30,limitDOP:100000,limitUSD:1000,opened:"2026-01-01",openingDOP:0,openingUSD:0}];db.loans=[];db.certificates=[];db.personalLoans=[];db.recurring=[];
db.transactions=[
 {id:"t1",type:"income",date:"2026-10-05",amount:5000,currency:"DOP",accountId:"A1",category:"Negocios y ventas"},
 {id:"t2",type:"income",date:"2026-11-05",amount:5000,currency:"DOP",accountId:"A1",category:"Negocios y ventas"},
 {id:"t3",type:"income",date:"2026-12-01",amount:5000,currency:"DOP",accountId:"A1",category:"Negocios y ventas"},
 {id:"t4",type:"expense",date:"2026-10-10",amount:1000,currency:"DOP",accountId:"A1",category:"Vivienda"},
 {id:"t5",type:"expense",date:"2026-11-10",amount:1000,currency:"DOP",accountId:"A1",category:"Vivienda"},
 {id:"t6",type:"card_charge",date:"2026-11-15",amount:2000,currency:"DOP",cardId:"C1",category:"Alimentación"},
 {id:"t7",type:"transfer",date:"2026-11-20",amount:300,currency:"DOP",accountId:"A1",toAccountId:"A2"},
 {id:"t8",type:"card_payment",date:"2026-12-01",amount:2000,currency:"DOP",accountId:"A1",cardId:"C1"},
 {id:"t9",type:"income",date:"2026-11-12",amount:700,currency:"DOP",accountId:"A3",category:"Negocios y ventas"},
 {id:"t10",type:"expense",date:"2026-12-01",amount:100,currency:"DOP",accountId:"A3",category:"Transporte"}
];`;
/* Esperado (independiente): por mes de ene a dic 2026, alcance «Todos los bancos» */
const exp=()=>{const m=(i)=>i+1,inc=[],ex=[],net=[],fun=[];
 for(let i=0;i<12;i++){const mo=m(i);const I={10:5000,11:5700,12:5000}[mo]||0,E={10:1000,11:3000,12:100}[mo]||0;inc.push(I);ex.push(E);net.push(I-E);
  /* fondos = aperturas (1000+0+200) + ingresos − egresos en cuenta − pago de tarjeta; traspaso interno neutro; compra con tarjeta no sale de fondos */
  const upto=k=>({10:{I:5000,E:1000,P:0,O:0},11:{I:10700,E:2000,P:0,O:0},12:{I:15700,E:2100,P:2000,O:0}})[k]||{I:0,E:0,P:0,O:0};
  const u=mo<10?upto(0):upto(mo);fun.push(1200+u.I-u.E-u.P)}
 return {inc,ex,net,fun}};
const num=s=>Number(String(s).replace(/[^\d.-]/g,''));
(async()=>{const b=await (process.env.BEV_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  /* 1 · Estructura y filas compactas con los datos de la demostración */
  for(const [w,h] of [[1672,941],[1440,900],[1280,941],[1100,800]]){delete process.env.TOUCH;
   const {p,ctx}=await open(b,w,h,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.evaluate(()=>window.__T.go('banks'));await p.waitForFunction(()=>document.querySelector('.vef-plot svg'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(300);
   const r=await p.evaluate(()=>{const mp=document.querySelector('.vBanksPc-mockup').getBoundingClientRect(),v=document.querySelector('.vef').getBoundingClientRect(),tiles=[...document.querySelectorAll('.vBanksPc-overview-tile')].map(t=>Math.round(t.getBoundingClientRect().height)),c=document.querySelector('.vBanksPc-center').getBoundingClientRect(),cols=['.vBanksPc-bank-list','.vBanksPc-center','.vBanksPc-insights'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().height));
    return {below:v.top>=mp.bottom-1,sameW:Math.abs(v.width-mp.width)<2,tiles,cols,leg:document.querySelectorAll('.vef-legend button').length,rng:document.querySelectorAll('.vef-ranges button').length,pressed:document.querySelector('.vef-ranges [aria-pressed="true"]').dataset.range,svg:document.querySelectorAll('.vef-plot svg').length,sw:document.documentElement.scrollWidth<=innerWidth+1,key:[...document.querySelectorAll('.vBanksPc-metric')].length}});
   ok(r.below&&r.sameW,`${w}: «Evolución financiera» debajo de «Mis productos», del mismo ancho`);ok(r.tiles.length===4&&r.tiles.every(x=>x<=84),`${w}: cuatro filas compactas (${r.tiles.join(', ')} px)`);
   const eqc=w>1120?r.cols:r.cols.slice(0,2); /* ≤ 1120 px «Beneficios/Consumo» pasa a una fila inferior (disposición existente) */
   ok(Math.max(...eqc)-Math.min(...eqc)<=2,`${w}: columnas equilibradas (${r.cols.join(', ')})`);eq(r.leg,4,`${w}: leyenda de cuatro series`);eq(r.rng,5,`${w}: cinco filtros temporales`);eq(r.pressed,'12m',`${w}: por defecto 12 meses`);eq(r.svg,1,`${w}: gráfica pintada`);ok(r.sw,`${w}: sin desborde horizontal`);eq(r.key,4,`${w}: se conservan los cuatro indicadores superiores`);
   await p.locator('.vBanksPc-overview-tile[data-id="cards"]').click();await p.waitForTimeout(300);ok(await p.locator('.vBanksPc-lane').count()===1,`${w}: la fila sigue abriendo el detalle de Tarjetas`);
   eq(errs.length,0,`${w}: sin errores (${errs[0]||''})`);await ctx.close()}
  /* 2 · Integridad financiera contra el cálculo independiente (escenario aislado) y consistencia con los indicadores superiores */
  {const {p,ctx}=await open(b,1440,900,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC);await p.evaluate(()=>window.__T.go('overview'));await p.evaluate(()=>window.__T.go('banks'));await p.waitForFunction(()=>document.querySelector('.vef-plot svg'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(300);
   const d=await p.evaluate(()=>JSON.parse(document.querySelector('.vef-plot').dataset.vef));const e=exp();
   eq(d.l.length,12,'12 meses');eq(d.l[0],'ene 2026','primer mes');eq(d.l[11],'dic 2026','último mes');
   eq(d.s.income,e.inc,'Ingresos por mes = cálculo independiente');eq(d.s.expense,e.ex,'Egresos por mes (compra con tarjeta una vez; pago de tarjeta y traspaso fuera)');
   eq(d.s.net,e.net,'Resultado neto = Ingresos − Egresos en cada mes');eq(d.s.funds.map(x=>Math.round(x)),e.fun,'Fondos = saldo líquido al cierre de cada mes (no se suman meses)');
   const kp=await p.evaluate(()=>[...document.querySelectorAll('.vBanksPc-metric')].map(m=>m.querySelector('strong').innerText));
   eq([num(kp[0]),num(kp[1]),num(kp[2]),num(kp[3])],[5000,100,4900,12800],'indicadores superiores del mes en curso (fondos = 12.000 de B1 + 800 de B2)');
   eq([d.s.income[11],d.s.expense[11],d.s.net[11],Math.round(d.s.funds[11])],[5000,100,4900,12800],'el último punto del gráfico coincide con los indicadores superiores');
   /* filtros */
   const lines=async k=>{await p.waitForFunction(k=>document.querySelectorAll('.vef-line').length===k,k,{timeout:4000}).catch(()=>{});return p.locator('.vef-line').count()};
   const cnt=async r=>{await p.locator(`.vef-ranges [data-range="${r}"]`).click();await p.waitForFunction(r=>document.querySelector(`.vef-ranges [data-range="${r}"]`)?.getAttribute('aria-pressed')==='true'&&document.querySelector('.vef-plot svg'),r,{timeout:4000}).catch(()=>{});return p.evaluate(()=>JSON.parse(document.querySelector('.vef-plot').dataset.vef).l.length)};
   eq(await cnt('3m'),3,'3 meses');eq(await cnt('6m'),6,'6 meses');eq(await cnt('ytd'),12,'año actual (dic → 12 meses)');eq(await cnt('all'),12,'histórico desde la apertura de las cuentas (ene)');eq(await cnt('12m'),12,'12 meses');
   /* series conmutables */
   await p.locator('.vef-legend [data-series="expense"]').click();eq(await lines(3),3,'al apagar Egresos quedan 3 líneas');eq(await p.locator('.vef-legend [data-series="expense"]').getAttribute('aria-pressed'),'false','la leyenda refleja el estado');
   for(const k of ['income','net'])await p.locator(`.vef-legend [data-series="${k}"]`).click();eq(await lines(1),1,'queda al menos una serie');
   await p.locator('.vef-legend [data-series="funds"]').click();await p.waitForTimeout(300);eq(await lines(1),1,'no se puede apagar la última serie');
   for(const k of ['income','expense','net'])await p.locator(`.vef-legend [data-series="${k}"]`).click();eq(await lines(4),4,'las cuatro series se reactivan');
   /* tooltip */
   const box=await p.locator('.vef-plot').boundingBox();await p.mouse.move(box.x+box.width*.45,box.y+box.height/2);await p.waitForTimeout(200);
   const tip=await p.locator('.vef-tip').innerText();ok(/2026/.test(tip)&&/Ingresos/.test(tip)&&/Egresos/.test(tip)&&/Resultado neto/.test(tip)&&/Fondos/.test(tip)&&/RD\$/.test(tip),`tooltip con mes y las cuatro series (${tip.replace(/\s+/g,' ')})`);
   /* banco seleccionado: B2 solo tiene la cuenta A3 */
   await p.locator('.vBanksPc-bank').nth(2).click();await p.waitForTimeout(500);
   const nm=await p.evaluate(()=>document.querySelector('.vBanksPc-bank[aria-pressed="true"]').innerText.split('\n')[0]);
   const d2=await p.evaluate(()=>JSON.parse(document.querySelector('.vef-plot').dataset.vef));
   eq(d2.s.income[10],700,`banco «${nm}»: ingresos de noviembre = 700`);eq(d2.s.expense[11],100,'banco: egresos de diciembre = 100');eq(d2.s.net[11],-100,'banco: neto de diciembre = −100');eq(Math.round(d2.s.funds[11]),800,'banco: fondos = 200 + 700 − 100');
   eq(await p.locator('.vBanksPc-metric').nth(3).locator('strong').innerText().then(num),800,'indicador Fondos del banco = último punto');
   await ctx.close()}
  /* 3 · Estilo minimalista, sin abreviaciones y 3 temas */
  for(const th of ['light','dark','black']){process.env.THEME=th;const {p,ctx}=await open(b,1440,900,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC);await p.evaluate(()=>window.__T.go('overview'));await p.evaluate(()=>window.__T.go('banks'));await p.waitForFunction(()=>document.querySelector('.vef-plot svg'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(300);
   const st=await p.evaluate(()=>{const g=(s,k)=>getComputedStyle(document.querySelector(s))[k];const strokes=[...document.querySelectorAll('.vef-line')].map(l=>getComputedStyle(l).stroke);return {sw:g('.vef-line','strokeWidth'),fill:g('.vef-line','fill'),fw:[g('.vef-head h2','fontWeight'),g('.vef-legend button','fontWeight'),g('.vef-ax','fontWeight'),g('.vef-ranges button','fontWeight')],plotBd:g('.vef-plot','borderTopWidth'),plotSh:g('.vef-plot','boxShadow'),legBg:g('.vef-legend button','backgroundColor'),strokes,txt:document.querySelector('.vef').innerText,grad:document.querySelectorAll('.vef-svg linearGradient').length}});
   eq(st.sw,'1.6px',`${th}: líneas delgadas`);eq(st.fill,'none',`${th}: sin relleno`);eq(st.fw.join(','),'700,500,400,500',`${th}: tipografía aprobada: título 700, controles 500, ejes 400 (${st.fw.join(',')})`);eq(st.plotBd,'0px',`${th}: gráfica sin borde`);eq(st.plotSh,'none',`${th}: sin sombras`);eq(st.legBg,'rgba(0, 0, 0, 0)',`${th}: leyenda sin cuadros`);
   eq(new Set(st.strokes).size,4,`${th}: cuatro colores distintos`);eq(st.grad,0,`${th}: sin degradados`);ok(!/\d\s?[KM]\b/.test(st.txt),`${th}: valores completos, sin K/M`);
   await ctx.close()}
  delete process.env.THEME;
  /* 4 · Responsive de escritorio: etiquetas sin superponerse ni salirse, sin recortes */
  for(const [w,h] of [[2560,1440],[1920,1080],[1672,941],[1440,900],[1366,768],[1280,720],[1100,760],[1024,700]]){const {p,ctx}=await open(b,w,h,CLOCK);await p.evaluate(()=>window.__T.go('banks'));await p.waitForFunction(()=>document.querySelector('.vef-plot svg'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(300);
   const r=await p.evaluate(()=>{const c=document.querySelector('.vef').getBoundingClientRect(),labs=[...document.querySelectorAll('.vef-x')].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.left-b.left),ax=[...document.querySelectorAll('.vef-ax:not(.vef-x)')].map(e=>e.getBoundingClientRect());
    return {inside:[...document.querySelectorAll('.vef-svg text,.vef-svg path')].every(e=>{const q=e.getBoundingClientRect();return q.left>=c.left-1&&q.right<=c.right+1&&q.top>=c.top-1&&q.bottom<=c.bottom+1}),noOverlap:labs.every((q,i)=>i===0||q.left>=labs[i-1].right-.5),sw:document.documentElement.scrollWidth<=innerWidth+1,plotH:Math.round(document.querySelector('.vef-plot').getBoundingClientRect().height),clip:(()=>{const v=document.querySelector('.vef');return v.scrollHeight<=v.clientHeight+1&&v.scrollWidth<=v.clientWidth+1})()};});
   ok(r.inside,`${w}×${h}: etiquetas y líneas dentro del componente`);ok(r.noOverlap,`${w}×${h}: etiquetas del eje sin superposición`);ok(r.sw,`${w}×${h}: sin desborde horizontal`);ok(r.plotH>=130,`${w}×${h}: altura útil de la gráfica (${r.plotH}px)`);ok(r.clip,`${w}×${h}: sin recortes`);await ctx.close()}
  /* 5 · Móvil intacto: Bancos móvil no incorpora el gráfico ni las filas compactas */
  {process.env.TOUCH='1';const {p,ctx}=await open(b,390,844,CLOCK);await p.evaluate(()=>window.__T.go('banks'));await p.waitForTimeout(800);
   eq(await p.locator('.vef').count(),0,'móvil: sin «Evolución financiera»');ok(await p.locator('.vBanks-mobile').count()>0,'móvil: conserva su vista propia');ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'móvil: sin desborde');await ctx.close();delete process.env.TOUCH}
  console.log(`OK: Bancos · Evolución financiera — ${n} comprobaciones`);
 }finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
