/* Explorar móvil · Novedades para ti: cálculos verificables, carrusel, hoja de análisis, conversación, simulación, persistencia y estados vacíos. */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
const ok=(c,m)=>{assert.ok(c,m);console.log('✓',m)};
(async()=>{const B=process.env.NV_BROWSER==='webkit'?webkit:chromium;const b=await B.launch();
 for(const theme of ['light','black']){
  process.env.TOUCH='1';process.env.THEME=theme;
  const {p,ctx}=await open(b,390,844);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(()=>window.__T.go('mobilehub'));await p.waitForSelector('.vnv-card',{timeout:8000});
  const r=await p.evaluate(()=>{const T=window.__T,s=T.dbg();const cards=[...document.querySelectorAll('.vnv-card')];
   const track=document.querySelector('.vnv-track'),c0=cards[0].getBoundingClientRect(),c1=cards[1]?.getBoundingClientRect();
   return {n:cards.length,sw:document.documentElement.scrollWidth-innerWidth,strip:!!document.querySelector('.vi-strip'),peek:!!c1&&c1.left<innerWidth&&c1.right>innerWidth,scrollable:track.scrollWidth>track.clientWidth,
    mods:[...document.querySelectorAll('.vx2-card')].length,search:!!document.getElementById('v154-mobile-search-input'),titles:cards.map(c=>c.querySelector('.vnv-title').textContent)}});
  ok(r.n>=3,theme+': hay varias novedades ('+r.n+')');ok(r.sw<=0,theme+': sin desborde horizontal de la página');ok(!r.strip,theme+': sustituye la línea de recomendaciones');
  ok(r.peek&&r.scrollable,theme+': se ve parcialmente la siguiente tarjeta y el carrusel desplaza');ok(r.mods>=8&&r.search,theme+': conserva los módulos y el buscador');
  /* exactitud: hito = ceil((faltante)/ahorro) con cierres reales */
  const calc=await p.evaluate(()=>{const T=window.__T,d=new Date(),ym=T.fn.today().slice(0,7);const s=window.__viveIntel.run().snapshot;
   const cl=s.months.filter(m=>!m.partial&&m.txCount>0&&m.ym<ym).slice(-3);const av=a=>a.reduce((x,y)=>x+y,0)/a.length;const sv=av(cl.map(m=>m.income))-av(cl.map(m=>m.expense));
   const net=s.position.net,goal=[1e5,2.5e5,5e5,1e6,2e6,5e6,1e7,2.5e7].find(g=>g>net);const months=Math.ceil((goal-net)/sv);
   const it=window.ViveNovedades.build(s,{}).find(x=>x.id==='camino-hito');const sub=window.ViveNovedades.build(s,{}).find(x=>x.id==='invisible-suscripciones');
   return {months,ind:it&&it.indicators.find(i=>i[0]==='Meses estimados')[1],annual:s.recurringMonthlyDop*12,subVal:sub&&sub.metric.value}});
  ok(String(calc.months)===calc.ind,theme+': meses al hito recalculados de forma independiente ('+calc.months+')');
  ok(calc.subVal==='RD$'+new Intl.NumberFormat('es-DO',{maximumFractionDigits:0}).format(Math.round(calc.annual)),theme+': costo anual de suscripciones = mensual × 12');
  /* hoja de análisis */
  await p.click('.vnv-card:nth-child(2) .vnv-open');await p.waitForSelector('#vnv-sheet.is-open');
  ok(await p.evaluate(()=>!!document.querySelector('#vnv-sheet .vnv-data')&&document.querySelectorAll('#vnv-sheet [data-vnv-act]').length>=4),theme+': la hoja muestra datos usados y acciones');
  await p.click('[data-vnv-act="how"]');ok((await p.textContent('#vnv-answer')).includes('Supuestos'),theme+': explica metodología y supuestos');
  await p.keyboard.press('Escape');ok(await p.evaluate(()=>!document.getElementById('vnv-sheet')),theme+': Escape cierra la hoja');
  /* simulación */
  await p.evaluate(()=>document.querySelector('.vnv-card.vnv-k-simulacion .vnv-open')?.scrollIntoView({inline:'center'}));
  await p.click('.vnv-card.vnv-k-simulacion .vnv-open');await p.waitForSelector('#vnv-sheet.is-open');
  const before=await p.textContent('.vnv-sim-out');await p.click('[data-vnv-sim="20"]');const after=await p.textContent('.vnv-sim-out');
  ok(before!==after&&/no real/.test(after),theme+': la simulación cambia de escenario y se marca como no real');
  /* conversación contextual */
  await p.click('[data-vnv-act="chat"]');await p.waitForTimeout(600);
  ok(await p.evaluate(()=>document.getElementById('v154-mobile-search-input').value.length>10&&!document.getElementById('vnv-sheet')),theme+': «Conversar» abre el buscador con la pregunta ya escrita');
  /* persistencia y estabilidad */
  const st1=await p.evaluate(()=>JSON.stringify(window.__T.dbg().settings.novedades));
  await p.evaluate(()=>{window.__T.ui().exploreSearch=false;window.__T.ui().v154MobileSearchQuery='';window.__T.go('overview');window.__T.go('mobilehub')});await p.waitForSelector('.vnv-card');
  const st2=await p.evaluate(()=>JSON.stringify(window.__T.dbg().settings.novedades));
  const k=o=>Object.fromEntries(Object.entries(JSON.parse(o).items).map(([i,v])=>[i,v.updated+'|'+v.first]));
  assert.deepEqual(k(st1),k(st2));ok(true,theme+': reabrir sin cambios conserva fechas (no inventa actividad)');
  /* cambio real → «actualizada» */
  const up=await p.evaluate(()=>{const T=window.__T,d=T.dbg(),before=d.settings.novedades.items['invisible-suscripciones']?.key;
   const r=d.recurring[0];r.amount=(Number(r.amount)||100)*3;T.inv();window.__T.go('overview');window.__T.go('mobilehub');return {before}});
  await p.waitForSelector('.vnv-card');await p.waitForTimeout(300);
  const after2=await p.evaluate(()=>window.__T.dbg().settings.novedades.items['invisible-suscripciones']);
  ok(after2&&after2.key!==up.before&&after2.seen===0,theme+': un cambio real de datos actualiza la novedad y la marca como no vista');
  /* ausencia de datos */
  await p.evaluate(()=>{const d=window.__T.dbg();d.transactions=[];d.recurring=[];window.__T.inv();window.__T.go('overview');window.__T.go('mobilehub')});await p.waitForTimeout(800);
  ok(await p.evaluate(()=>{const v=document.getElementById('vnv');return !v||v.hidden||!v.querySelector('.vnv-card')}),theme+': sin información suficiente la sección no se inventa');
  ok(errs.length===0,theme+': sin errores de consola '+errs.join('|'));await ctx.close();
 }
 await b.close();console.log('OK: Novedades para ti');
})().catch(e=>{console.error(e);process.exit(1)});
