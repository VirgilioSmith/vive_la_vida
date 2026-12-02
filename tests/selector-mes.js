'use strict';
/* Selector de mes único (móvil y PC): «Mes actual» por defecto según la fecha de República Dominicana; otro mes se muestra en español
   («Noviembre de 2026»), los indicadores siguen al período elegido y ↺ devuelve al mes actual. Uso: node tests/selector-mes.js (MES_BROWSER=webkit) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
process.env.EXTRA_T="tm:()=>({month:ui.month,hoy:today()})";
(async()=>{const b=await (process.env.MES_BROWSER==='webkit'?webkit:chromium).launch();let n=0;
 try{for(const [w,h,t,route] of [[390,844,'1','overview'],[390,844,'1','budget'],[1440,900,'','overview'],[1440,900,'','budget'],[1024,768,'','recurring'],[1440,900,'','wallet'],[1440,900,'','banks'],[390,844,'1','banks'],[1280,720,'','patrimony']]){
  if(t)process.env.TOUCH='1';else delete process.env.TOUCH;
  const {p,ctx}=await open(b,w,h,async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(x=>window.__T.go(x),route);await p.waitForTimeout(400);
  const sel=p.locator('#app .vmes:visible').first(),txt=()=>sel.locator('.vmes-txt').innerText();
  const caja=await sel.boundingBox();assert.ok(caja&&caja.width>=24&&caja.height>=24,`${w} ${route}: el selector se ve y se puede tocar`);
  if(route==='banks'&&t)assert.equal(await sel.evaluate(e=>e.classList.contains('vmes-icon')&&!!e.closest('.vBanks-mobile-period')),true,'Bancos móvil: solo el icono de calendario');
  if(route==='banks'&&!t)assert.equal(await sel.evaluate(e=>!!e.closest('.vBanksPc-period')&&e.getBoundingClientRect().right>=document.querySelector('.vBanksPc-metrics').getBoundingClientRect().right-2),true,'Bancos PC: selector arriba a la derecha, alineado con los indicadores');
  assert.equal(await txt(),'Mes actual',`${w} ${route}: abre en «Mes actual»`);
  assert.equal(await sel.locator('.vmes-hoy').count(),0,`${w} ${route}: sin ↺ en el mes actual`);
  assert.doesNotMatch(await sel.innerText(),/December|November/,`${w} ${route}: sin texto nativo en inglés`);
  await sel.locator('input[type=month]').evaluate(i=>{i.value='2026-11';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))});
  await p.waitForTimeout(400);
  const sel2=p.locator('#app .vmes:visible').first();
  assert.equal(await sel2.locator('.vmes-txt').innerText(),'Noviembre de 2026',`${w} ${route}: muestra el mes elegido en español`);
  assert.equal((await p.evaluate(()=>window.__T.tm())).month,'2026-11',`${w} ${route}: los indicadores siguen al período elegido`);
  await sel2.locator('.vmes-hoy').click();await p.waitForTimeout(400);
  const sel3=p.locator('#app .vmes:visible').first();
  assert.equal(await sel3.locator('.vmes-txt').innerText(),'Mes actual',`${w} ${route}: ↺ vuelve a «Mes actual»`);
  assert.equal((await p.evaluate(()=>window.__T.tm())).month,'2026-12',`${w} ${route}: indicadores de vuelta en diciembre`);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`${w} ${route}: sin desborde`);
  assert.deepEqual(errs,[]);n++;await ctx.close()}
  /* Bancos PC: la página crece con su contenido (zoom 100–150 %): sin desborde horizontal, sin paneles recortados ni de altura 0 */
  delete process.env.TOUCH;
  for(const [w,h] of [[1440,900],[1280,720],[1024,700],[853,480]]){const {p,ctx}=await open(b,w,h);await p.evaluate(()=>window.__T.go('banks'));await p.waitForTimeout(500);
   const r=await p.evaluate(()=>{const q=s=>[...document.querySelectorAll(s)];return{x:document.documentElement.scrollWidth-innerWidth,
    paneles:q('.vBanksPc-bank-list,.vBanksPc-center,.vBanksPc-insights').map(e=>({c:e.className.split(' ')[0],h:e.getBoundingClientRect().height,dentro:e.scrollHeight<=e.clientHeight+2})),
    fuera:q('.vBanksPc-overview-tile').filter(t=>t.getBoundingClientRect().bottom>t.closest('.vBanksPc-center').getBoundingClientRect().bottom+2).length}});
   assert.ok(r.x<=1,`Bancos ${w}: sin desborde horizontal (${r.x}px)`);assert.equal(r.fuera,0,`Bancos ${w}: ningún producto sobresale de «Mis productos»`);
   for(const x of r.paneles){assert.ok(x.h>120,`Bancos ${w}: ${x.c} visible (${x.h}px)`);assert.ok(x.dentro,`Bancos ${w}: ${x.c} sin contenido recortado`)}
   await ctx.close();n++}
  console.log(`OK: selector de mes y estructura de Bancos en ${n} vistas (móvil y PC)`);}
 finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
