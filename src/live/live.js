/* viver Live · isla dinámica sobre la píldora del encabezado móvil.
   Un solo controlador con cola de eventos y prioridades. Estado habitual: «vive el hoy». Los iconos solo aparecen cuando hay un acontecimiento real.
   Las fuentes (sincronización, movimientos, notificaciones, pagos, Intelligence, Wrapped, Time Machine) llaman a ViveLive.push(); no hay datos propios. */
(function(){'use strict';
 const IDLE='vive el hoy',MAX_QUEUE=6,GAP=420;
 const SVG=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
 const ICONS={
  sync:SVG('<path d="M21 12a9 9 0 0 0-15.5-6.2L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15.5 6.2L21 16"/><path d="M16 16h5v5"/>'),
  ok:SVG('<path d="m5 12.5 4.2 4.2L19 7"/>'),
  card:SVG('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/>'),
  bell:SVG('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>'),
  calendar:SVG('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M8 3v4m8-4v4M3.5 10h17"/>'),
  alert:SVG('<path d="M12 3.5 2.8 19.5h18.4Z"/><path d="M12 10v4.5M12 17.4v.1"/>'),
  sparkles:SVG('<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 3v4M17 5h4"/>'),
  chart:SVG('<path d="M5 20V10m5 10V4m5 16v-7m5 7V8"/>'),
  history:SVG('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>'),
  clock:SVG('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  error:SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7.5V13M12 16.4v.1"/>')
 };
 let active=null,queue=[],expanded=false,timer=0,gapTimer=0,hoverAt=0;const seen=new Map();let epoch=0;
 const reduce=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const now=()=>Date.now();
 const HW={w:126,h:37};
 let dock={key:'',on:false,safe:0};
 /* Acopla la píldora a la isla física solo en PWA (pantalla completa) de un iPhone con isla: allí el área segura superior ≥ 47 px y la página se dibuja bajo la barra de estado. */
 function detectDock(){
  const key=innerWidth+'x'+innerHeight;if(dock.key===key)return dock;
  let safe=window.__vliveSafeTop||0;
  if(!safe){const pr=document.createElement('div');pr.style.cssText='position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';document.body.append(pr);safe=pr.getBoundingClientRect().height;pr.remove()}
  const standalone=window.__vliveForce===true||navigator.standalone===true||!!window.matchMedia?.('(display-mode: standalone)').matches;
  /* Respaldo: WebKit (iOS 26) puede devolver 0 en env(safe-area-inset-top) dentro de una PWA. Los iPhone con isla se reconocen por su pantalla en puntos
     (14 Pro/15/16: 393×852 · Plus/Pro Max: 430×932 · 16 Pro/17: 402×874 · 16/17 Pro Max: 440×956 · Air: 420×912) y su área segura superior nominal. */
  if(safe<47&&standalone){
   const sc=window.__vliveScreen||[Math.min(screen.width,screen.height),Math.max(screen.width,screen.height)],fb={'393x852':59,'430x932':59,'402x874':62,'440x956':62,'420x912':62}[sc[0]+'x'+sc[1]];
   if(fb)safe=fb;
  }
  dock={key,safe,on:standalone&&safe>=47&&innerHeight>innerWidth&&innerWidth<=520};
  return dock;
 }
 const pill=()=>document.querySelector('.vlive-pill');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 /* Una sola píldora: la misma que muestra «vive el hoy» crece para mostrar el acontecimiento y sus acciones; no existe ningún panel externo. */
 function markup(){
  const ev=active,open=!!(ev&&expanded);
  return '<div class="vlive-pill" data-state="'+(ev?ev.kind:'idle')+'" data-tone="'+(ev?ev.tone||'':'')+'" data-open="'+(open?1:0)+'">'
   +'<button type="button" class="vlive-main"'+(ev?'':' data-v119-open="1"')+' aria-label="'+esc(ev?'viver Live · '+ev.title:'vive el hoy · abrir El costo de mañana')+'"'+(ev?' aria-expanded="'+open+'"':'')+'>'
   +(ev?'<i class="vlive-ic'+(ev.kind==='sync'?' is-spin':'')+'">'+(ICONS[ev.icon]||ICONS.sparkles)+'</i>':'')+'<span class="vlive-txt">'+esc(ev?ev.title:IDLE)+'</span></button>'
   +(open?'<div class="vlive-more"><strong class="vlive-full">'+esc(ev.title)+'</strong>'+(ev.detail?'<p>'+esc(ev.detail)+'</p>':'')+'<div class="vlive-act">'+(ev.action?'<button type="button" class="vlive-go" data-vlive-go>'+esc(ev.action.label||'Ver')+'</button>':'')+'<button type="button" class="vlive-close" data-vlive-close>'+(ev.sticky?'Entendido':'Cerrar')+'</button></div></div>':'')
   +'</div>';
 }
 function html(){return detectDock().on?'':'<span id="vlive-sr" class="vlive-sr" role="status" aria-live="polite"></span>'+markup()}
 function ensureRoot(){
  let el=document.querySelector('body>.vlive-pill');
  if(!el){const sr=document.getElementById('vlive-sr')||(()=>{const s=document.createElement('span');s.id='vlive-sr';s.className='vlive-sr';s.setAttribute('role','status');s.setAttribute('aria-live','polite');document.body.append(s);return s})();void sr;const t=document.createElement('div');t.innerHTML=markup();el=t.firstChild;document.body.append(el);}
  return el;
 }
 function announce(){const live=document.getElementById('vlive-sr');if(live)live.textContent=active?active.title+(active.detail?'. '+active.detail:''):''}
 /* Transición orgánica del ancho y el alto de la propia píldora. La ranura conserva la huella original, por eso el encabezado no se mueve. */
 function paint(){
  const el=pill();if(!el)return;
  const r0=el.getBoundingClientRect(),w0=r0.width,h0=r0.height,focused=el.contains(document.activeElement)?document.activeElement.className:'';
  const d=detectDock(),docked=!!d.on;
  const tmp=document.createElement('div');tmp.innerHTML=markup();const n=tmp.firstChild;
  el.dataset.state=n.dataset.state;el.dataset.tone=n.dataset.tone;el.dataset.open=n.dataset.open;el.innerHTML=n.innerHTML;
  if(docked){const top=Math.round((d.safe-HW.h)/2);el.dataset.dock=active?'island':'idle-island';el.style.setProperty('--vl-top',top+'px');el.style.setProperty('--vl-top-idle',(top+HW.h-9)+'px');
   if(active){const side=Math.max(60,Math.min(118,(Math.min(innerWidth-24,HW.w+236)-HW.w)/2)),W=HW.w+2*side;el.style.setProperty('--vl-w',W+'px');el.style.setProperty('--vl-side',side+'px');el.style.setProperty('--vl-left',Math.round((innerWidth-W)/2)+'px');el.style.setProperty('--vl-h',HW.h+'px')}}else{delete el.dataset.dock;for(const k of ['--vl-w','--vl-side','--vl-left','--vl-top','--vl-h'])el.style.removeProperty(k)}
  if(focused){const f=el.querySelector('.'+String(focused).split(' ')[0]);f?.focus({preventScroll:true})}
  if(!reduce()&&w0>0&&typeof el.animate==='function'){
   el.style.width='';el.style.height='';const r1=el.getBoundingClientRect();
   if(Math.abs(r1.width-w0)>1||Math.abs(r1.height-h0)>1||Math.abs(r1.left-r0.left)>1||Math.abs(r1.top-r0.top)>1){
    const a=el.animate([{transform:'translate('+(r0.left-r1.left)+'px,'+(r0.top-r1.top)+'px)',width:w0+'px',height:h0+'px'},{transform:'none',width:r1.width+'px',height:r1.height+'px'}],{duration:420,easing:'cubic-bezier(.2,.9,.25,1)'});
    el.style.width=r1.width+'px';el.style.height=r1.height+'px';
    const done=()=>{el.style.width='';el.style.height=''};a.finished.then(done,done);
   }
  }
  announce();
 }
 function clearTimers(){clearTimeout(timer);timer=0}
 function show(ev){
  active=ev;expanded=false;const my=++epoch;ev.shownAt=now();paint();
  clearTimers();
  if(!ev.sticky&&!ev.hold){timer=setTimeout(()=>{if(epoch===my)contract()},ev.ttl||3200)}
 }
 function contract(force){
  if(!force&&((now()-hoverAt<6000)||(expanded&&!active?.sticky))){timer=setTimeout(contract,1500);return}
  const done=active;active=null;expanded=false;paint();clearTimers();
  clearTimeout(gapTimer);gapTimer=setTimeout(next,reduce()?0:GAP);
  return done;
 }
 function next(){if(active||!queue.length)return;queue.sort((a,b)=>b.priority-a.priority||a.at-b.at);show(queue.shift())}
 /* push: dedupe por clave (sin repetir), prioridad y cola acotada. Los errores son persistentes hasta que el usuario los revisa. */
 function push(ev){
  if(!ev||!ev.title)return false;
  const e={kind:'info',priority:40,icon:'sparkles',ttl:3200,...ev,at:now()};
  if(e.kind==='error'){e.sticky=true;e.priority=Math.max(e.priority,90);e.icon='error';e.tone='error'}
  const key=e.key||e.kind+':'+e.title;let last=seen.get(key);
  const long=(e.cooldown||0)>=3600000;if(long&&!last){try{last=Number(localStorage.getItem('vlive.'+key))||0}catch(_){}}
  if(!e.force&&last&&now()-last<(e.cooldown||12000)&&!(active&&active.key===key))return false;
  seen.set(key,now());e.key=key;if(long){try{localStorage.setItem('vlive.'+key,String(now()))}catch(_){}}
  if(active&&active.key===key){Object.assign(active,e,{shownAt:active.shownAt});paint();if(!active.sticky&&!active.hold){clearTimers();const my=epoch;timer=setTimeout(()=>{if(epoch===my)contract()},e.ttl||3200)}return true}
  const ix=queue.findIndex(q=>q.key===key);if(ix>=0)queue.splice(ix,1);
  queue.push(e);if(queue.length>MAX_QUEUE){queue.sort((a,b)=>b.priority-a.priority||a.at-b.at);queue.length=MAX_QUEUE}
  /* Solo interrumpe lo que se está mostrando si es claramente más importante y lo actual no es un error sin revisar. */
  if(active&&!active.sticky&&e.priority>=active.priority+25&&now()-active.shownAt>900){const prev=active;queue.push({...prev,hold:false});active=null;expanded=false;clearTimers();show(queue.splice(queue.indexOf(e),1)[0]);return true}
  if(!active)next();
  return true;
 }
 function dismiss(){if(!active)return;active.sticky=false;expanded=false;contract(true)}
 function collapse(){expanded=false;paint();if(active&&!active.sticky){const my=epoch;clearTimeout(timer);timer=setTimeout(()=>{if(epoch===my)contract()},1800)}}
 function toggle(){if(!active)return false;if(expanded){collapse();return true}expanded=true;clearTimers();paint();return true}
 function mounted(){return !!pill()}
 /* Confirmaciones: con la isla visible reemplazan al aviso flotante; sin isla (otras pantallas, PC) se usa el aviso de siempre. */
 function confirm(message,kind){if(!mounted()||document.hidden)return false;const m=String(message||'').trim();if(!m)return false;
  const mov=/movimiento/i.test(m),upd=/actualiz|edit|modific/i.test(m);
  push({kind:kind||'confirm',icon:'ok',tone:'ok',priority:50,ttl:2600,title:mov?(upd?'Movimiento actualizado':'Movimiento registrado'):m.length>34?m.slice(0,33)+'…':m,detail:m.length>34||mov?m:'',key:'confirm:'+m,cooldown:1500});
  return true;
 }
 function error(message){if(!mounted())return false;const m=String(message||'').trim();if(!m)return false;push({kind:'error',title:'No se completó',detail:m,key:'error:'+m,cooldown:3000});return true}
 document.addEventListener('click',e=>{
  const m=e.target.closest?.('.vlive-main');
  if(m&&active){e.preventDefault();e.stopImmediatePropagation();toggle();return}
  if(e.target.closest?.('[data-vlive-close]')){e.preventDefault();e.stopPropagation();dismiss();return}
  const go=e.target.closest?.('[data-vlive-go]');
  if(go){e.preventDefault();e.stopPropagation();const a=active&&active.action;dismiss();try{a&&a.run&&a.run()}catch(_){}return}
  if(expanded&&!e.target.closest?.('.vlive-pill'))collapse();
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&expanded)collapse()});
 document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&e.target.closest?.('.vlive-pill'))hoverAt=now()});
 document.addEventListener('pointerout',e=>{if(e.target.closest?.('.vlive-pill'))hoverAt=0});
 /* El encabezado se reconstruye en cada render: se vuelve a pintar el estado vigente. */
 /* iOS 26 (WebKit) desenfoca el borde superior de una PWA instalada salvo que un elemento fixed de ANCHO COMPLETO lo cubra: un elemento fijo estrecho arriba al centro (la píldora)
    impide reconocer la barra. Esta franja invisible (color declarado, recortado a texto; sin pintar ni capturar toques) cumple la regla documentada y deja la píldora intacta. */
 function strip(){
  const st=navigator.standalone===true||window.__vliveForce===true;let el=document.getElementById('vlive-strip');
  if(!st){el?.remove();return}
  if(!el){el=document.createElement('div');el.id='vlive-strip';el.setAttribute('aria-hidden','true');document.body.append(el)}
  const d=detectDock(),dark=/theme-(black|dark)/.test(document.body.className);
  el.style.cssText='position:fixed;top:0;left:0;right:0;height:'+Math.max(11,Math.round(d.safe||0))+'px;z-index:2147483647;pointer-events:none;background-color:'+(dark?'#000':'#f1effb')+';-webkit-background-clip:text;background-clip:text';
 }
 function mount(){
  strip();
  const d=detectDock();
  if(d.on){ensureRoot();paint();return}
  document.querySelector('body>.vlive-pill')?.remove();
  if(pill())paint();
 }
 window.ViveLive=Object.freeze({push,dismiss,toggle,confirm,error,mount,html,state:()=>({active:active&&{kind:active.kind,title:active.title,detail:active.detail,sticky:!!active.sticky,expanded},queue:queue.map(q=>q.title)}),idle:IDLE,dock:()=>({...dock}),_reset:()=>{dock.key='';hoverAt=0;active=null;queue=[];expanded=false;clearTimers();seen.clear()}});
})();
