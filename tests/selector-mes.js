'use strict';
/* Selector de mes único (móvil y PC): «Mes actual» por defecto según la fecha de República Dominicana; otro mes se muestra en español
   («Noviembre de 2026»), los indicadores siguen al período elegido y ↺ devuelve al mes actual. Uso: node tests/selector-mes.js (MES_BROWSER=webkit) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
process.env.EXTRA_T="tm:()=>({month:ui.month,hoy:today()})";
(async()=>{const b=await (process.env.MES_BROWSER==='webkit'?webkit:chromium).launch();let n=0;
 try{for(const [w,h,t,route] of [[390,844,'1','overview'],[390,844,'1','budget'],[1440,900,'','overview'],[1440,900,'','budget'],[1024,768,'','recurring']]){
  if(t)process.env.TOUCH='1';else delete process.env.TOUCH;
  const {p,ctx}=await open(b,w,h,async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(x=>window.__T.go(x),route);await p.waitForTimeout(400);
  const sel=p.locator('#app .vmes:visible').first(),txt=()=>sel.locator('.vmes-txt').innerText();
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
  console.log(`OK: selector de mes en ${n} vistas (móvil y PC)`);}
 finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
