'use strict';
/* viver Live (isla dinámica): estado habitual «vive el hoy» sin iconos, cola de eventos con prioridad y sin repeticiones, expansión al pulsar,
   contracción automática, errores que no se ocultan solos, integración real (sincronización, confirmaciones, notificaciones), sin saltos en el
   encabezado y movimiento reducido. Móvil (la píldora vive solo en el encabezado móvil). */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('./harness.js');
process.env.EXTRA_T="live:{sync:(s,l)=>vLiveSync(s,l),toast:m=>toast(m),observe:()=>{vLiveState.t=0;vLiveObserve()},poke:()=>{vLiveState.t=0}}";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0,last='';const ok=(c,m)=>{assert.ok(c,m);n++;last=m},eq=(a,b,m)=>{assert.equal(a,b,m);n++;last=m};
(async()=>{const b=await (process.env.LIVE_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  for(const [theme,reduced] of [['light',false],['black',false],['light',true]]){
   process.env.THEME=theme;process.env.TOUCH='1';
   const {p,ctx}=await open(b,390,844,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
   if(reduced)await p.emulateMedia({reducedMotion:'reduce'});
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForSelector('.vlive-pill');
   const L=(fn,...a)=>p.evaluate(([f,args])=>window.ViveLive[f](...args),[fn,a]);
   await p.evaluate(()=>window.ViveLive._reset());await p.evaluate(()=>window.ViveLive.mount());
   const rects=()=>p.evaluate(()=>[...document.querySelectorAll('.vive-mobile-top > *')].filter(e=>!e.matches('.vlive-slot')).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)].join(',')}).join('|'));
   /* 1 · Estado habitual */
   eq(await p.locator('.vlive-txt').innerText(),'vive el hoy','estado habitual: «vive el hoy»');
   ok(await p.locator('.vlive-txt').evaluate(e=>e.textContent===e.textContent.toLowerCase()),'todo en minúsculas');
   eq(await p.locator('.vlive-ic').count(),0,'sin iconos ni indicadores en reposo');eq(await p.locator('.vlive-pill').count(),1,'una sola píldora (no se duplica)');eq(await p.locator('.vlive-panel').count(),0,'sin panel externo');
   const idleRects=await rects(),pillW=(await p.locator('.vlive-pill').boundingBox()).width;
   /* 2 · Cola con prioridades y sin repeticiones */
   await p.evaluate(()=>{const L=window.ViveLive;L.push({kind:'info',priority:20,title:'Aviso bajo',detail:'Detalle del aviso',key:'low'});L.push({kind:'notify',icon:'bell',priority:55,title:'2 notificaciones nuevas',key:'n1'});L.push({kind:'due',icon:'alert',priority:75,title:'Compromiso vencido',key:'d1',action:{label:'Ver',run:()=>{window.__ran=1}}})});
   eq(await p.locator('.vlive-txt').innerText(),'Aviso bajo','el primer evento se muestra de inmediato');
   const st=await L('state');ok(st.queue.length===2,'los demás esperan en cola: '+st.queue);
   ok(await p.locator('.vlive-ic').count()===1,'el icono aparece solo con un acontecimiento');
   eq(await rects(),idleRects,'el encabezado no se desplaza cuando aparece un evento');
   /* repetición: mismo aviso no se duplica */
   await p.evaluate(()=>{const L=window.ViveLive;L.push({kind:'notify',priority:55,title:'2 notificaciones nuevas',key:'n1'});L.push({kind:'notify',priority:55,title:'2 notificaciones nuevas',key:'n1'})});
   eq((await L('state')).queue.length,2,'sin repeticiones en la cola');
   /* 3 · Expandir, acción y contracción */
   await p.click('.vlive-main');await p.waitForSelector('.vlive-more');ok(await p.locator('.vlive-more').evaluate(e=>!!e.closest('.vlive-pill')&&e.closest('.vlive-slot')),'la ampliación ocurre dentro de la propia píldora (sin panel aparte)');eq(await rects(),idleRects,'al expandirse la píldora tampoco se mueve el encabezado');ok(/Detalle del aviso/.test(await p.locator('.vlive-more').innerText()),'pulsar la píldora amplía la información');
   await p.keyboard.press('Escape');await p.waitForSelector('.vlive-more',{state:'detached'});await p.mouse.move(200,500);
   await p.clock.runFor(2400);
   eq(await p.locator('.vlive-txt').innerText(),'Compromiso vencido','tras contraer, entra el de mayor prioridad (cola por importancia)');
   await p.click('.vlive-main');await p.locator('[data-vlive-go]').click();await p.mouse.move(200,500);eq(await p.evaluate(()=>window.__ran),1,'acceso directo al origen del acontecimiento');
   await p.clock.runFor(700);eq(await p.locator('.vlive-txt').innerText(),'2 notificaciones nuevas','continúa la cola');
   await p.clock.runFor(4200);
   eq(await p.locator('.vlive-txt').innerText(),'vive el hoy','al terminar regresa a «vive el hoy»');eq(await p.locator('.vlive-ic').count(),0,'sin icono otra vez');
   /* 4 · Errores: no se ocultan solos */
   await p.evaluate(()=>window.ViveLive.push({kind:'error',title:'No se pudo sincronizar',detail:'Sin conexión con Supabase',key:'e1'}));
   await p.clock.runFor(30000);ok(/no se pudo sincronizar/i.test(await p.locator('.vlive-txt').innerText()),'el error permanece hasta revisarlo');
   await p.click('.vlive-main');ok(/Sin conexión/.test(await p.locator('.vlive-more').innerText()),'el error se puede revisar');await p.locator('[data-vlive-close]').click();await p.mouse.move(200,500);await p.clock.runFor(1200);
   eq(await p.locator('.vlive-txt').innerText(),'vive el hoy','tras revisarlo, el error se despeja');
   /* 5 · Integración real: sincronización y confirmaciones */
   await p.evaluate(()=>window.__T.live.sync('saving','Guardando…'));await p.clock.runFor(900);eq(await p.locator('.vlive-txt').innerText(),'Sincronizando…','sincronización en curso');ok(await p.locator('.vlive-ic.is-spin').count()===1,'icono de sincronización animado');
   await p.evaluate(()=>window.__T.live.sync('ok',''));await p.clock.runFor(100);eq(await p.locator('.vlive-txt').innerText(),'Sincronizado','sincronización completada');await p.clock.runFor(2500);await p.clock.runFor(900);
   await p.evaluate(()=>window.__T.live.toast('Movimiento registrado correctamente.'));await p.clock.runFor(100);
   eq(await p.locator('.vlive-txt').innerText(),'Movimiento registrado','movimiento registrado en la isla');eq(await p.locator('#toast-root .toast').count(),0,'sin aviso flotante duplicado');
   await p.clock.runFor(3000);await p.clock.runFor(900);
   await p.evaluate(()=>window.__T.live.toast('Movimiento actualizado.'));await p.clock.runFor(100);eq(await p.locator('.vlive-txt').innerText(),'Movimiento actualizado','movimiento actualizado');
   await p.clock.runFor(3000);await p.clock.runFor(900);
   /* 6 · Se conserva el comportamiento original de la píldora en reposo */
   ok((await p.locator('.vlive-main').getAttribute('data-v119-open'))==='1','en reposo conserva su acción original (El costo de mañana)');
   /* 7 · Estado reconstruido tras un render (el encabezado se vuelve a dibujar) */
   await p.evaluate(()=>window.ViveLive.push({kind:'notify',icon:'bell',priority:55,title:'1 notificación nueva',key:'rr'}));await p.evaluate(()=>window.__T.go('overview'));await p.waitForSelector('.vlive-pill');
   ok(/notificación/.test(await p.locator('.vlive-txt').innerText()),'tras volver a pintar el encabezado se conserva el evento');
   if(reduced)eq(await p.locator('.vlive-pill').evaluate(e=>e.getAnimations().length),0,'movimiento reducido: sin animaciones');
   const pw=(await p.locator('.vlive-pill').boundingBox());ok(pw.x>=0&&pw.x+pw.width<=390,'la isla cabe dentro de la pantalla ('+Math.round(pw.x)+'+'+Math.round(pw.width)+')');
   ok(errs.length===0,'sin errores de consola: '+errs[0]);await ctx.close();
   console.log('✓ viver Live · '+theme+(reduced?' · movimiento reducido':''));
  }
  /* 7b · PWA en iPhone con isla física: la píldora está SIEMPRE integrada con la isla (reposo bajo el hueco, eventos desde el hueco) y en todas las pantallas */
  process.env.TOUCH='1';process.env.THEME='light';
  {const {p,ctx}=await open(b,393,852,async c=>{await CLOCK(c);await c.addInitScript('window.__vliveForce=true;window.__vliveSafeTop=59')});
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForSelector('body>.vlive-pill');await p.evaluate(()=>{window.ViveLive._reset();window.ViveLive.mount()});await p.waitForTimeout(800);
   const idle=await p.locator('.vlive-pill').boundingBox();eq(await p.locator('.vlive-pill').getAttribute('data-dock'),'idle-island','en reposo está acoplada bajo la isla física');
   ok(Math.abs(idle.y-39)<=2&&Math.abs(idle.x+idle.width/2-196.5)<=1,'en reposo centrada justo bajo el hueco ('+Math.round(idle.x)+','+Math.round(idle.y)+')');
   eq(await p.locator('.vlive-txt').innerText(),'vive el hoy','en reposo: «vive el hoy»');eq(await p.locator('.vlive-ic').count(),0,'sin iconos en reposo');eq(await p.locator('.vlive-pill').count(),1,'una sola píldora (sin copia en el encabezado)');
   const sp=await p.evaluate(()=>{const e=document.getElementById('vlive-strip');if(!e)return null;const c=getComputedStyle(e),r=e.getBoundingClientRect();return {pos:c.position,w:r.width,h:r.height,top:r.top,pe:c.pointerEvents,clip:c.webkitBackgroundClip||c.backgroundClip}});
   ok(sp&&sp.pos==='fixed'&&sp.w===393&&sp.top===0&&sp.h>=11&&sp.pe==='none'&&/text/.test(sp.clip),'franja fija de ancho completo en el borde superior (regla de WebKit iOS 26 contra el desenfoque): '+JSON.stringify(sp));
   await p.evaluate(()=>window.__T.go('wallet'));await p.waitForTimeout(600);eq(await p.locator('body>.vlive-pill').count(),1,'también presente en Wallet (isla global)');
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(600);
   await p.evaluate(()=>window.ViveLive.push({kind:'sync',icon:'sync',priority:30,title:'Sincronizando…',key:'s1',ttl:3000}));await p.clock.runFor(600);await p.waitForTimeout(800);
   const d=await p.locator('.vlive-pill').boundingBox();eq(await p.locator('.vlive-pill').getAttribute('data-dock'),'island','con un evento sale desde la isla física');
   ok(Math.abs(d.y-11)<=1&&Math.abs(d.height-37)<=1,'alineada con el hueco (arriba '+d.y+', alto '+d.height+')');ok(Math.abs(d.x+d.width/2-196.5)<=1,'centrada');ok(d.x>=8&&d.x+d.width<=385,'respeta los bordes seguros');
   await p.evaluate(()=>window.ViveLive.push({kind:'applepay',icon:'card',priority:60,title:'Apple Pay · 2 importaciones',detail:'Revisa y clasifica.',key:'ap9'}));await p.clock.runFor(1500);await p.click('.vlive-main',{force:true});await p.clock.runFor(500);
   ok(await p.locator('.vlive-full').isVisible(),'ampliada muestra el título completo bajo la isla');
   await p.mouse.move(200,600);await p.evaluate(()=>{window.ViveLive._reset();window.ViveLive.mount();window.ViveLive.push({kind:'notify',icon:'bell',priority:55,title:'1 notificación nueva',key:'ret',ttl:1500})});await p.clock.runFor(1000);
   await p.waitForFunction(()=>document.querySelector('.vlive-pill')?.dataset.dock==='island',null,{timeout:4000});ok(true,'un evento nuevo vuelve a salir de la isla');await p.clock.runFor(1800);await p.clock.runFor(900);await p.waitForTimeout(800);
   eq(await p.locator('.vlive-txt').innerText(),'vive el hoy','regresa a «vive el hoy»');await p.waitForFunction(()=>document.querySelector('.vlive-pill')?.dataset.dock==='idle-island',null,{timeout:4000});ok(true,'y vuelve a la posición de reposo bajo la isla');
   await ctx.close()}
  /* 7c · Respaldo iOS 26: env(safe-area-inset-top) devuelve 0 en la PWA, pero el modelo (393×852) tiene isla */
  process.env.TOUCH='1';
  {const {p,ctx}=await open(b,393,852,async c=>{await CLOCK(c);await c.addInitScript('window.__vliveForce=true;window.__vliveScreen=[393,852]')});
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForSelector('body>.vlive-pill');await p.waitForTimeout(500);
   ok(['island','idle-island'].includes(await p.locator('.vlive-pill').getAttribute('data-dock')),'con área segura 0 se acopla igualmente por el modelo de iPhone');
   await p.evaluate(()=>{window.ViveLive.push({kind:'error',title:'Prueba',detail:'x',key:'fb',force:true})});await p.clock.runFor(500);await p.waitForTimeout(900);
   const d=await p.locator('.vlive-pill').boundingBox();ok(Math.abs(d.y-11)<=1,'el evento sale desde el hueco con el área segura de respaldo');
   await ctx.close()}
  /* 7d · iPhone sin isla (390×844) en PWA: no se acopla */
  {const {p,ctx}=await open(b,390,844,async c=>{await CLOCK(c);await c.addInitScript('window.__vliveForce=true;window.__vliveScreen=[390,844]')});
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForSelector('.vlive-pill');await p.waitForTimeout(400);eq(await p.locator('body>.vlive-pill').count(),0,'iPhone con notch: la píldora sigue en el encabezado');await ctx.close()}
  /* 8 · PC: no hay isla; las confirmaciones siguen usando el aviso de siempre */
  delete process.env.TOUCH;{const {p,ctx}=await open(b,1440,900,CLOCK);await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(500);
   eq(await p.locator('.vlive').count(),0,'PC: sin isla (la píldora es del encabezado móvil)');await p.evaluate(()=>window.__T.live.toast('Listo'));eq(await p.locator('#toast-root .toast').count(),1,'PC: la confirmación usa el aviso habitual');await ctx.close()}
  console.log('OK: viver Live — '+n+' comprobaciones');
 }finally{await b.close()}})().catch(e=>{console.error(e.message+' · tras: '+last);process.exitCode=1});
