/* Flujo · Saldo final: cuarta vista. Cuadre (inicial + variación = final), igualdad con el KPI de Flujo,
   suma por cuenta = saldo final, rangos Mes/Año/Histórico y navegación. Chromium o WebKit (ARRANQUE_BROWSER), móvil y PC. */
const assert=require('assert');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
const num=t=>Number(String(t).replace(/[^0-9.-]/g,''));
(async()=>{const engine=process.env.ARRANQUE_BROWSER==='webkit'?webkit:chromium;let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};
for(const [tag,w,h,touch] of [['móvil',390,844,'1'],['PC',1440,900,'']]){
 if(touch)process.env.TOUCH=touch;else delete process.env.TOUCH;
 const b=await engine.launch();const {p}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.evaluate(()=>window.__T.go('flow'));await p.waitForTimeout(700);
 const flowEnd=num(await p.locator('.vflow-kpi.is-end strong').innerText());
 ok(await p.locator('.vflow-tabs button').count()===4,`${tag}: cuatro vistas en Flujo`);
 await p.locator('.vflow-tabs button',{hasText:'Saldo final'}).click();await p.waitForTimeout(700);
 ok(await p.locator('.vflow-tabs .is-on').innerText()==='Saldo final',`${tag}: pestaña Saldo final activa`);
 const k=await p.locator('.vflow-kpi strong').allInnerTexts();ok(k.length===3,`${tag}: tres cifras`);
 const [ini,vari,fin]=k.map(num);
 ok(Math.abs(ini+vari-fin)<=1,`${tag}: inicial ${ini} + variación ${vari} = final ${fin}`);
 ok(fin===flowEnd,`${tag}: Saldo final igual al KPI de Flujo`);
 const rows=(await p.locator('.vbal-row b').allInnerTexts()).map(num);
 ok(rows.length>0&&Math.abs(rows.reduce((a,v)=>a+v,0)-fin)<=2,`${tag}: suma por cuenta = saldo final`);
 ok(await p.locator('.vexp-svg path.vexp-line').count()===1,`${tag}: gráfico de evolución`);
 ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${tag}: sin desborde horizontal`);
 for(const r of ['Año','Histórico','Mes']){await p.locator('.vexp-seg button',{hasText:r}).click();await p.waitForTimeout(500);
  const kk=(await p.locator('.vflow-kpi strong').allInnerTexts()).map(num);ok(kk.length===3&&kk.every(Number.isFinite),`${tag}: ${r} con cifras válidas`)}
 await p.locator('.vflow-tabs button',{hasText:'Flujo'}).click();await p.waitForTimeout(500);
 ok(await p.locator('.vflow-kpi').count()===4,`${tag}: vuelve a Flujo`);
 ok(errs.length===0,`${tag}: sin errores JS ${errs.join('|')}`);await b.close()}
console.log('OK saldo-final ('+(process.env.ARRANQUE_BROWSER||'chromium')+') — '+n+' comprobaciones')})().catch(e=>{console.error(e);process.exit(1)});
