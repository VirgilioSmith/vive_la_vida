'use strict';
/* Analítica avanzada · «Rendimiento financiero»: una sola superficie con cuatro indicadores (Ingresos, Egresos, Neto, Saldo final) y su gráfica de líneas blancas con
   comparación punteada. Se verifica la aritmética contra un cálculo independiente, el color de las variaciones (egresos al alza ≠ favorable), «Sin referencia»,
   filtros, tooltip, estilo exacto de la referencia (sin tarjetas/sombras/negritas/K-M), responsive 4 → 2 × 2 → 1 y los tres temas. Uso: node tests/rendimiento-financiero.js */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
process.env.EXTRA_T="mut:(code)=>{new Function('db',code)(db);v99Invalidate();render()},mtx:(y,m)=>{const t=monthlyTotals(y,m);return {income:t.income,expense:t.expense,ending:t.ending}},liquid:d=>v134WealthSnapshot(d).liquid";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.equal(a,b,m);n++};
const ESC=`db.settings.fx=60;db.accounts=[{id:"r1",name:"Cuenta",bankId:db.banks[0].id,kind:"checking",currency:"DOP",opening:0,openingBalance:0,balance:0,opened:"2025-01-01"}];db.cards=[];db.loans=[];db.certificates=[];db.personalLoans=[];db.recurring=[];db.transactions=[];
for(let m=1;m<=12;m++){const mm=String(m).padStart(2,"0");
 db.transactions.push({id:"i25"+m,type:"income",date:"2025-"+mm+"-10",amount:100,currency:"DOP",accountId:"r1",category:"Negocios y ventas"},{id:"e25"+m,type:"expense",date:"2025-"+mm+"-12",amount:40,currency:"DOP",accountId:"r1",category:"Vivienda"},
 {id:"i26"+m,type:"income",date:"2026-"+mm+"-10",amount:120,currency:"DOP",accountId:"r1",category:"Negocios y ventas"},{id:"e26"+m,type:"expense",date:"2026-"+mm+"-12",amount:50,currency:"DOP",accountId:"r1",category:"Vivienda"})}`;
const go=async p=>{await p.evaluate(()=>window.__T.go('overview'));await p.evaluate(()=>window.__T.go('advanced'));await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4,null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(200)};
(async()=>{const b=await (process.env.RF_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  /* 1 · Estructura, datos de la demostración y reconciliación */
  {delete process.env.TOUCH;const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));await go(p);
   eq(await p.locator('.vrf').count(),1,'una única superficie «Rendimiento financiero»');eq(await p.locator('.v1234-hero').count(),0,'el bloque anterior de KPI ya no existe');
   eq(await p.locator('.vrf-head h2').innerText(),'Rendimiento financiero','título');
   eq((await p.locator('.vrf-name').allInnerTexts()).map(t=>t.replace(/\s*i$/,'').trim()).join('|'),'Ingresos|Egresos|Neto|Saldo final','orden de los cuatro indicadores');
   eq(await p.locator('.vrf-plot svg').count(),4,'cuatro gráficas');eq(await p.locator('.vrf .vrf-ind .vrf-ind').count(),0,'sin tarjetas dentro de tarjetas');
   ok(/BALANCE ANUAL/i.test(await p.locator('#page').innerText())&&/DETALLE POR CATEGOR/i.test(await p.locator('#page').innerText()),'se conservan Balance anual y Detalle por categoría');
   const txt=await p.evaluate(()=>[...document.querySelectorAll('.vrf-val>span:first-child')].map(e=>e.innerText));
   const exp=await p.evaluate(()=>{let inc=0,exp=0,end=null;for(let m=1;m<=12;m++){const t=window.__T.mtx(2026,m);inc+=t.income;exp+=t.expense;end=t.ending}return {inc,exp,end,snap:window.__T.liquid('2026-12-31')}});
   const num=s=>Number(s.replace(/[^\d.-]/g,''));
   ok(Math.abs(num(txt[0])-Math.round(exp.inc))<=1,`Ingresos ${txt[0]} = Σ ingresos mensuales ${exp.inc}`);ok(Math.abs(num(txt[1])-Math.round(exp.exp))<=1,`Egresos ${txt[1]} = Σ egresos mensuales ${exp.exp}`);
   ok(Math.abs(num(txt[2])-Math.round(exp.inc-exp.exp))<=1,`Neto ${txt[2]} = Ingresos − Egresos`);ok(Math.abs(num(txt[3])-Math.round(exp.end))<=1,`Saldo final ${txt[3]} = saldo de cierre del último mes ${exp.end}`);
   ok(Math.abs(exp.end-exp.snap)<1.01,`Saldo final = fondos de Patrimonio/Bancos al 31-dic (${exp.end} vs ${exp.snap})`);
   eq(errs.length,0,'sin errores');await ctx.close()}
  /* 2 · Escenario aislado: porcentajes exactos y color según lo favorable (egresos al alza = desfavorable) */
  {const {p,ctx}=await open(b,1440,900,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC);await go(p);
   const v=await p.evaluate(()=>[...document.querySelectorAll('.vrf-ind')].map(e=>({k:e.dataset.k,val:e.querySelector('.vrf-val>span').innerText,pct:e.querySelector('.vrf-pct').innerText,cls:e.querySelector('.vrf-pct').className})));
   eq(v[0].val,'RD$1,440','ingresos 2026 = 12 × 120');eq(v[0].pct,'+20.0%','ingresos +20 % (1.440 vs 1.200)');ok(/is-good/.test(v[0].cls),'ingresos al alza = favorable');
   eq(v[1].val,'RD$600','egresos 2026 = 12 × 50');eq(v[1].pct,'+25.0%','egresos +25 % (600 vs 480)');ok(/is-bad/.test(v[1].cls),'EGRESOS AL ALZA = DESFAVORABLE (rojo)');
   eq(v[2].val,'RD$840','neto = 1.440 − 600');eq(v[2].pct,'+16.7%','neto +16,7 % (840 vs 720)');ok(/is-good/.test(v[2].cls),'neto al alza = favorable');
   eq(v[3].val,'RD$1,560','saldo final = 720 acumulados a fin de 2025 + 840 de 2026');eq(v[3].pct,'+116.7%','saldo final +116,7 % (1.560 vs 720)');ok(/is-good/.test(v[3].cls),'saldo al alza = favorable');
   ok(await p.locator('.vrf-cmp').count()===4,'con referencia: cuatro series comparativas punteadas');
   /* filtros: puntos por período y N/D */
   const pts=async()=>p.evaluate(()=>[...document.querySelectorAll('.vrf-plot')].map(e=>JSON.parse(e.dataset.vrf).a.length));
   await p.selectOption('select[data-vrf="an"]','l3');await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4||document.querySelectorAll('.vrf-plot').length===0,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(150);eq((await pts()).join(','),'3,3,3,3','últimos 3 meses: 3 puntos en cada gráfica');
   await p.selectOption('select[data-vrf="an"]','l6');await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4||document.querySelectorAll('.vrf-plot').length===0,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(150);eq((await pts())[0],6,'últimos 6 meses');
   await p.selectOption('select[data-vrf="an"]','l12');await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4||document.querySelectorAll('.vrf-plot').length===0,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(150);eq((await pts())[0],12,'últimos 12 meses');
   await p.selectOption('select[data-vrf="an"]','prevyear');await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4||document.querySelectorAll('.vrf-plot').length===0,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(150);eq((await pts())[0],12,'año anterior: 12 puntos');
   const pv=await p.evaluate(()=>document.querySelector('.vrf-ind[data-k="income"] .vrf-val>span').innerText);eq(pv,'RD$1,200','año anterior: ingresos 2025 = 12 × 100');
   await p.selectOption('select[data-vrf="cmp"]','none');await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4||document.querySelectorAll('.vrf-plot').length===0,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(150);
   ok((await p.locator('.vrf-pct').allInnerTexts()).every(t=>/Sin referencia/.test(t)),'sin comparación: «Sin referencia» en los cuatro indicadores');eq(await p.locator('.vrf-cmp').count(),0,'sin comparación: se omite la serie comparativa');
   await p.selectOption('select[data-vrf="an"]','year');await p.selectOption('select[data-vrf="cmp"]','prev');await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4||document.querySelectorAll('.vrf-plot').length===0,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(150);
   ok(await p.locator('.vrf-plot svg').count()===4,'período anterior: se repintan las cuatro gráficas');await ctx.close()}
  /* 3 · Sin historial comparable: «Sin referencia» y sin serie punteada */
  {const {p,ctx}=await open(b,1440,900,CLOCK);
   await p.evaluate(c=>window.__T.mut(c),ESC.replace(/opened:"2025-01-01"/,'opened:"2026-01-01"').replace(/db\.transactions\.push\(\{id:"i25"[^}]*\},\{id:"e25"[^}]*\},/,'db.transactions.push('));await go(p);
   ok((await p.locator('.vrf-pct').allInnerTexts()).every(t=>/Sin referencia/.test(t)),'sin historial del año anterior: «Sin referencia»');eq(await p.locator('.vrf-cmp').count(),0,'sin historial: no se dibuja la comparación');await ctx.close()}
  /* 3b · Sin ningún dato (usuario nuevo): sin gráficas con NaN, sin errores de consola y con aviso informativo (regresión detectada por escenarios-extremos) */
  {const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
   await p.evaluate(()=>window.__T.mut('db.accounts=[];db.cards=[];db.loans=[];db.transactions=[];db.certificates=[];db.personalLoans=[];db.recurring=[]'));
   await p.evaluate(()=>window.__T.go('overview'));await p.evaluate(()=>window.__T.go('advanced'));await p.waitForTimeout(1200);
   eq(await p.locator('.vrf').count(),1,'sin datos: la sección se muestra');eq(await p.locator('.vrf-plot').count(),0,'sin datos: no se dibujan gráficas vacías');
   ok(!/NaN|undefined|Infinity/.test(await p.locator('.vrf').innerText()),'sin datos: sin «NaN/undefined»');eq(errs.length,0,`sin datos: sin errores de consola (${errs[0]||''})`);await ctx.close()}
  /* 4 · Tooltip, estilo exacto de la referencia y sin abreviaciones */
  {const {p,ctx}=await open(b,1440,900,CLOCK);await go(p);
   const box=await p.locator('.vrf-plot').first().boundingBox();await p.mouse.move(box.x+box.width*.6,box.y+box.height/2);await p.waitForTimeout(200);
   const tip=await p.locator('.vrf-tip').first().innerText();ok(/RD\$/.test(tip)&&/\d{4}/.test(tip),`tooltip con mes y monto (${tip.replace(/\s+/g,' ')})`);
   const st=await p.evaluate(()=>{const g=(s,k)=>getComputedStyle(document.querySelector(s))[k];return {bg:g('.vrf-ind','backgroundColor'),bd:g('.vrf-ind','borderTopWidth'),sh:g('.vrf-ind','boxShadow'),rad:g('.vrf-ind','borderTopLeftRadius'),fw:g('.vrf-val>span','fontWeight'),fwT:g('.vrf-head h2','fontWeight'),fwN:g('.vrf-name','fontWeight'),stroke:g('.vrf-main','stroke'),sw:g('.vrf-main','strokeWidth'),fill:g('.vrf-main','fill'),dash:g('.vrf-cmp','strokeDasharray'),cstroke:g('.vrf-cmp','stroke'),minw:g('.vrf-ind','minWidth'),areas:document.querySelectorAll('.vrf-area,.vrf-svg linearGradient').length,dots:document.querySelectorAll('.vrf-svg circle:not([hidden])').length,txt:document.querySelector('.vrf').innerText}});
   eq(st.bg,'rgba(0, 0, 0, 0)','indicador con fondo transparente');eq(st.bd,'0px','sin borde');eq(st.sh,'none','sin sombra');eq(st.rad,'0px','sin radio');
   ok(st.fw==='400'&&st.fwT==='400'&&st.fwN==='400','peso tipográfico 400');eq(st.stroke,'rgb(255, 255, 255)','línea principal blanca');eq(st.sw,'2px','línea principal de 2 px');eq(st.fill,'none','sin relleno inferior');
   ok(st.dash&&st.dash!=='none','comparación punteada');ok(/rgba\(255, 255, 255, 0\.5\)/.test(st.cstroke),'comparación blanca al 50 %');eq(st.areas,0,'sin áreas ni degradados en las gráficas');eq(st.dots,0,'sin puntos permanentes');
   ok(!/\d\s?[KM]\b/.test(st.txt),'cifras completas, sin abreviaciones K/M');await ctx.close()}
  /* 5 · Responsive 4 → 2×2 → 1 y sin desbordes */
  /* En ≤ 790 px Analítica avanzada no está habilitada (redirige a Resumen); su CSS ya deja la disposición vertical si se habilitara. */
  for(const [w,h,t,cols] of [[2560,1440,'',4],[1920,1080,'',4],[1440,900,'',4],[1280,720,'',4],[1181,700,'',4],[1100,700,'',2],[1024,768,'',2],[800,900,'',2]]){
   if(t)process.env.TOUCH='1';else delete process.env.TOUCH;const {p,ctx}=await open(b,w,h,CLOCK);await go(p);
   const r=await p.evaluate(()=>{const g=getComputedStyle(document.querySelector('.vrf-grid')).gridTemplateColumns.split(' ').length;const c=document.querySelector('.vrf').getBoundingClientRect();return {g,sw:document.documentElement.scrollWidth<=innerWidth+1,inside:[...document.querySelectorAll('.vrf-svg text')].every(e=>{const q=e.getBoundingClientRect();return q.left>=c.left-1&&q.right<=c.right+1}),n:document.querySelectorAll('.vrf-plot svg').length}});
   eq(r.g,cols,`${w}: ${cols} columna(s)`);ok(r.sw,`${w}: sin desborde horizontal`);ok(r.inside,`${w}: etiquetas dentro de la superficie`);eq(r.n,4,`${w}: cuatro gráficas`);await ctx.close()}
  delete process.env.TOUCH;
  /* 6 · Temas claro, oscuro y negro: texto blanco legible sobre la superficie corporativa */
  for(const th of ['light','dark','black']){process.env.THEME=th;const {p,ctx}=await open(b,1440,900,CLOCK);await go(p);
   const c=await p.evaluate(()=>({t:getComputedStyle(document.querySelector('.vrf-val>span')).color,bg:getComputedStyle(document.querySelector('.vrf')).backgroundImage.length>10}));
   eq(c.t,'rgb(255, 255, 255)',`tema ${th}: valores en blanco`);ok(c.bg,`tema ${th}: superficie corporativa`);await ctx.close()}
  delete process.env.THEME;
  console.log(`OK: Rendimiento financiero — ${n} comprobaciones`);
 }finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
