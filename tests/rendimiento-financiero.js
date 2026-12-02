'use strict';
/* Analítica avanzada · «Rendimiento financiero»: cuatro indicadores (Ingresos, Egresos, Neto, Saldo final) del ÚLTIMO mes observado, su variación frente al MES ANTERIOR y una gráfica
   de línea con la serie del mes anterior punteada. Se verifica la aritmética contra un cálculo independiente, el color de las variaciones (egresos al alza ≠ favorable),
   «Sin referencia», que ya no existan selectores, tooltip, estilo (sin tarjetas/sombras/negritas/K-M), responsive 4 → 2 → 1 y los tres temas. Uso: node tests/rendimiento-financiero.js */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
process.env.EXTRA_T="mut:(code)=>{new Function('db',code)(db);v99Invalidate();render()},mtx:(y,m)=>{const t=monthlyTotals(y,m);return {income:t.income,expense:t.expense,ending:t.ending}},liquid:d=>v134WealthSnapshot(d).liquid";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.equal(a,b,m);n++};
/* Escenario aislado: 2025 y 2026 mensuales; diciembre de 2026 distinto (ingresos 150, egresos 60) para variaciones exactas frente a noviembre (120 / 50) */
const mk=(opened,filtro)=>`db.settings.fx=60;db.accounts=[{id:"r1",name:"Cuenta",bankId:db.banks[0].id,kind:"checking",currency:"DOP",opening:0,openingBalance:0,balance:0,opened:"${opened}"}];db.cards=[];db.loans=[];db.certificates=[];db.personalLoans=[];db.recurring=[];db.transactions=[];
for(const y of [2025,2026])for(let m=1;m<=12;m++){const mm=String(m).padStart(2,"0");${filtro}
 const inc=y===2025?100:m===12?150:120,exp=y===2025?40:m===12?60:50;
 if(!SKIP_INC(y,m))db.transactions.push({id:"i"+y+m,type:"income",date:y+"-"+mm+"-10",amount:inc,currency:"DOP",accountId:"r1",category:"Negocios y ventas"});
 db.transactions.push({id:"e"+y+m,type:"expense",date:y+"-"+mm+"-12",amount:exp,currency:"DOP",accountId:"r1",category:"Vivienda"})}`;
const ESC=mk('2025-01-01','').replace('SKIP_INC(y,m)','false');
const ESC_SIN_NOV=mk('2025-01-01','').replace('SKIP_INC(y,m)','(y===2026&&m===11)');
const ESC_SOLO_DIC=mk('2026-12-01','if(!(y===2026&&m===12))continue;').replace('SKIP_INC(y,m)','false');
const go=async p=>{await p.evaluate(()=>window.__T.go('overview'));await p.evaluate(()=>window.__T.go('advanced'));await p.waitForFunction(()=>document.querySelectorAll('.vrf-plot svg').length===4,null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(200)};
const num=s=>Number(String(s).replace(/[^\d.-]/g,''));
(async()=>{const b=await (process.env.RF_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  /* 1 · Estructura, datos de la demostración y reconciliación con monthlyTotals / Patrimonio */
  {delete process.env.TOUCH;const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));await go(p);
   eq(await p.locator('.vrf').count(),1,'una única sección «Rendimiento financiero»');eq(await p.locator('.v1234-hero').count(),0,'el bloque anterior de KPI ya no existe');
   eq(await p.locator('.vrf select,.vrf-filters').count(),0,'sin selectores de período de análisis ni de comparación');
   eq(await p.locator('.vrf-head h2').innerText(),'Rendimiento financiero','título');ok(/Diciembre 2026 frente a noviembre 2026/.test(await p.locator('.vrf-sub').innerText()),'comparación declarada: mes anterior');
   eq((await p.locator('.vrf-name').allInnerTexts()).map(t=>t.replace(/\s*i$/,'').trim()).join('|'),'Ingresos|Egresos|Neto|Saldo final','orden de los cuatro indicadores');
   eq(await p.locator('.vrf-plot svg').count(),4,'cuatro gráficas');eq(await p.locator('.vrf .vrf-ind .vrf-ind').count(),0,'sin tarjetas dentro de tarjetas');
   ok(/BALANCE ANUAL/i.test(await p.locator('#page').innerText())&&/DETALLE POR CATEGOR/i.test(await p.locator('#page').innerText()),'se conservan Balance anual y Detalle por categoría');
   const txt=await p.evaluate(()=>[...document.querySelectorAll('.vrf-val>span:first-child')].map(e=>e.innerText)),pcts=await p.evaluate(()=>[...document.querySelectorAll('.vrf-pct')].map(e=>e.innerText));
   const e=await p.evaluate(()=>({d:window.__T.mtx(2026,12),n:window.__T.mtx(2026,11),snap:window.__T.liquid('2026-12-31')}));
   ok(Math.abs(num(txt[0])-Math.round(e.d.income))<=1,`Ingresos ${txt[0]} = ingresos de diciembre ${e.d.income}`);ok(Math.abs(num(txt[1])-Math.round(e.d.expense))<=1,`Egresos ${txt[1]} = egresos de diciembre ${e.d.expense}`);
   ok(Math.abs(num(txt[2])-Math.round(e.d.income-e.d.expense))<=1,'Neto = Ingresos − Egresos');ok(Math.abs(num(txt[3])-Math.round(e.d.ending))<=1,`Saldo final ${txt[3]} = saldo de cierre de diciembre ${e.d.ending}`);
   ok(Math.abs(e.d.ending-e.snap)<1.01,`Saldo final = fondos de Patrimonio/Bancos al 31-dic (${e.d.ending} vs ${e.snap})`);
   const pc=(a,bb)=>((a-bb)/Math.abs(bb)*100);const fm=v=>(v>0?'+':'')+v.toFixed(1)+'%';
   eq(pcts[0],fm(pc(e.d.income,e.n.income)),'variación de Ingresos frente a noviembre');eq(pcts[1],fm(pc(e.d.expense,e.n.expense)),'variación de Egresos frente a noviembre');
   eq(pcts[2],fm(pc(e.d.income-e.d.expense,e.n.income-e.n.expense)),'variación de Neto frente a noviembre');eq(pcts[3],fm(pc(e.d.ending,e.n.ending)),'variación de Saldo final frente a noviembre');
   eq(errs.length,0,'sin errores');await ctx.close()}
  /* 2 · Escenario aislado: porcentajes exactos, color según lo favorable y serie punteada = mes anterior */
  {const {p,ctx}=await open(b,1440,900,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC);await go(p);
   const v=await p.evaluate(()=>[...document.querySelectorAll('.vrf-ind')].map(e=>({k:e.dataset.k,val:e.querySelector('.vrf-val>span').innerText,pct:e.querySelector('.vrf-pct').innerText,cls:e.querySelector('.vrf-pct').className})));
   eq(v[0].val,'RD$150','ingresos de diciembre = 150');eq(v[0].pct,'+25.0%','ingresos +25 % (150 vs 120)');ok(/is-good/.test(v[0].cls),'ingresos al alza = favorable');
   eq(v[1].val,'RD$60','egresos de diciembre = 60');eq(v[1].pct,'+20.0%','egresos +20 % (60 vs 50)');ok(/is-bad/.test(v[1].cls),'EGRESOS AL ALZA = DESFAVORABLE (rojo)');
   eq(v[2].val,'RD$90','neto = 150 − 60');eq(v[2].pct,'+28.6%','neto +28,6 % (90 vs 70)');ok(/is-good/.test(v[2].cls),'neto al alza = favorable');
   eq(v[3].val,'RD$1,580','saldo final = 720 de 2025 + 770 (ene–nov) + 90');eq(v[3].pct,'+6.0%','saldo final +6,0 % (1.580 vs 1.490)');ok(/is-good/.test(v[3].cls),'saldo al alza = favorable');
   eq(await p.locator('.vrf-cmp').count(),4,'con mes anterior conocido: cuatro series punteadas');
   const sh=await p.evaluate(()=>[...document.querySelectorAll('.vrf-plot')].map(e=>{const d=JSON.parse(e.dataset.vrf);return d.c.slice(1).every((x,i)=>x===d.a[i])&&d.a.length===12}));
   ok(sh.every(Boolean),'la serie punteada es la misma serie desplazada un mes (mes anterior)');
   const t=await p.evaluate(()=>[...document.querySelectorAll('.vrf-ind')].map(e=>e.querySelector('.vrf-val>span').innerText));eq(t.length,4,'cuatro cifras');await ctx.close()}
  /* 3 · «Sin referencia»: mes anterior sin historial (se omite la serie punteada) o con valor cero (N/D) */
  {const {p,ctx}=await open(b,1440,900,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC_SOLO_DIC);await go(p);
   ok((await p.locator('.vrf-pct').allInnerTexts()).every(t=>/Sin referencia/.test(t)),'sin historial del mes anterior: «Sin referencia»');eq(await p.locator('.vrf-cmp').count(),0,'sin historial: no se dibuja la comparación');
   await p.evaluate(c=>window.__T.mut(c),ESC_SIN_NOV);await go(p);
   const x=await p.evaluate(()=>[...document.querySelectorAll('.vrf-pct')].map(e=>e.innerText));
   eq(x[0],'Sin referencia','ingresos con mes anterior en cero: porcentaje no definido (N/D)');ok(/^[+-]/.test(x[1]),'egresos sí tienen referencia');eq(await p.locator('.vrf-cmp').count(),4,'con mes anterior conocido se mantiene la serie punteada');await ctx.close()}
  /* 3b · Sin ningún dato (usuario nuevo): sin gráficas con NaN y sin errores de consola */
  {const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
   await p.evaluate(()=>window.__T.mut('db.accounts=[];db.cards=[];db.loans=[];db.transactions=[];db.certificates=[];db.personalLoans=[];db.recurring=[]'));
   await p.evaluate(()=>window.__T.go('overview'));await p.evaluate(()=>window.__T.go('advanced'));await p.waitForTimeout(1200);
   eq(await p.locator('.vrf').count(),1,'sin datos: la sección se muestra');eq(await p.locator('.vrf-plot').count(),0,'sin datos: no se dibujan gráficas vacías');
   ok(!/NaN|undefined|Infinity/.test(await p.locator('.vrf').innerText()),'sin datos: sin «NaN/undefined»');eq(errs.length,0,`sin datos: sin errores de consola (${errs[0]||''})`);await ctx.close()}
  /* 4 · Tooltip, estilo de la referencia y sin abreviaciones */
  {const {p,ctx}=await open(b,1440,900,CLOCK);await go(p);
   const box=await p.locator('.vrf-plot').first().boundingBox();await p.mouse.move(box.x+box.width*.6,box.y+box.height/2);await p.waitForTimeout(200);
   const tip=await p.locator('.vrf-tip').first().innerText();ok(/RD\$/.test(tip)&&/\d{4}/.test(tip),`tooltip con mes y monto (${tip.replace(/\s+/g,' ')})`);
   const st=await p.evaluate(()=>{const g=(s,k)=>getComputedStyle(document.querySelector(s))[k];return {sbg:g('.vrf','backgroundColor'),simg:g('.vrf','backgroundImage'),sbd:g('.vrf','borderTopWidth'),ssh:g('.vrf','boxShadow'),bg:g('.vrf-ind','backgroundColor'),bd:g('.vrf-ind','borderTopWidth'),sh:g('.vrf-ind','boxShadow'),rad:g('.vrf-ind','borderTopLeftRadius'),fw:[g('.vrf-val>span','fontWeight'),g('.vrf-head h2','fontWeight'),g('.vrf-name','fontWeight'),g('.vrf-pct','fontWeight')],stroke:g('.vrf-main','stroke'),sw:g('.vrf-main','strokeWidth'),fill:g('.vrf-main','fill'),dash:g('.vrf-cmp','strokeDasharray'),cstroke:g('.vrf-cmp','stroke'),cfill:g('.vrf-cmp','fill'),areas:document.querySelectorAll('.vrf-area,.vrf-svg linearGradient').length,dots:document.querySelectorAll('.vrf-svg circle:not([hidden])').length,txt:document.querySelector('.vrf').innerText,rules:document.querySelectorAll('.vrf-rule').length}});
   ok(/gradient/.test(st.simg),'encabezado con fondo de degradado del acento (como la referencia)');ok(st.ssh!=='none','encabezado con sombra de cristal');
   eq(st.bg,'rgba(0, 0, 0, 0)','indicador transparente dentro del encabezado');eq(st.bd,'0px','indicador sin borde');eq(st.sh,'none','indicador sin sombra');eq(st.rad,'0px','indicador sin radio');ok(st.fw.every(x=>x==='700'),`tipografía aprobada de Analítica avanzada: cifra, título, nombre y variación en 700 (${st.fw.join(',')})`);
   eq(st.sw,'2.2px','línea principal de 2,2 px');eq(st.stroke,'rgb(255, 255, 255)','línea principal blanca sobre el acento');eq(st.fill,'none','sin relleno inferior');ok(st.stroke!==st.cstroke,'la comparación se distingue de la serie principal');ok(st.dash&&st.dash!=='none','comparación punteada');eq(st.cfill,'none','la comparación no rellena');
   eq(st.areas,0,'sin áreas ni degradados en las gráficas');eq(st.dots,0,'sin puntos permanentes');eq(st.rules,0,'sin líneas de cuadrícula en las gráficas');ok(!/\d\s?[KM]\b/.test(st.txt),'cifras completas, sin abreviaciones K/M');await ctx.close()}
  /* 5 · Responsive 4 → 2 y sin desbordes (en ≤ 790 px Analítica avanzada no está habilitada; su CSS ya deja una columna) */
  for(const [w,h,cols] of [[2560,1440,4],[1920,1080,4],[1440,900,4],[1280,720,4],[1181,700,4],[1100,700,2],[1024,768,2],[800,900,2]]){
   delete process.env.TOUCH;const {p,ctx}=await open(b,w,h,CLOCK);await go(p);
   const r=await p.evaluate(()=>{const g=getComputedStyle(document.querySelector('.vrf-grid')).gridTemplateColumns.split(' ').length;const c=document.querySelector('.vrf').getBoundingClientRect();return {g,sw:document.documentElement.scrollWidth<=innerWidth+1,inside:[...document.querySelectorAll('.vrf-svg text')].every(e=>{const q=e.getBoundingClientRect();return q.left>=c.left-1&&q.right<=c.right+1}),n:document.querySelectorAll('.vrf-plot svg').length}});
   eq(r.g,cols,`${w}: ${cols} columna(s)`);ok(r.sw,`${w}: sin desborde horizontal`);ok(r.inside,`${w}: etiquetas dentro de la sección`);eq(r.n,4,`${w}: cuatro gráficas`);await ctx.close()}
  /* 6 · Temas claro, oscuro y negro: texto legible sobre el fondo del tema */
  for(const th of ['light','dark','black']){process.env.THEME=th;const {p,ctx}=await open(b,1440,900,CLOCK);await go(p);
   const c=await p.evaluate(()=>{const m=getComputedStyle(document.querySelector('.vrf-val>span')).color.match(/\d+/g).map(Number);return {lum:(0.2126*m[0]+0.7152*m[1]+0.0722*m[2])/255,line:getComputedStyle(document.querySelector('.vrf-main')).stroke}});
   ok(c.lum>0.9,`tema ${th}: valores blancos sobre el banner del acento (luminancia ${c.lum.toFixed(2)})`);
   ok(c.line&&c.line!=='none',`tema ${th}: línea principal visible`);await ctx.close()}
  delete process.env.THEME;
  console.log(`OK: Rendimiento financiero — ${n} comprobaciones`);
 }finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
