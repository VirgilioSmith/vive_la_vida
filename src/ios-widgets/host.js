/* viver · Configuración de widgets iOS. Publica únicamente una proyección
   derivada y opt-in. Sin listeners Realtime ni cambios al libro financiero. */
(()=>{'use strict';
 function patrimonyComparison(a){
  const isNumber=x=>typeof x==="number"&&Number.isFinite(x);
  const history=Array.isArray(a?.history)?a.history:[];
  const current=isNumber(a?.net)?a.net:null;
  const previous=history.length>=2&&isNumber(history[history.length-2])?history[history.length-2]:null;
  // Same comparability rule as Time Machine: current >= 0, reference > 0.
  const delta=current!==null&&previous!==null?current-previous:null;
  const variation=delta!==null&&current>=0&&previous>0?100*delta/previous:null;
  return {net:current,previous,delta:isNumber(delta)?delta:null,variation:isNumber(variation)?variation:null};
}
 window.ViverIOSWidgets={create(ctx,snapshot){
  const PREFIX='viver.ios-widgets.enabled.';
  let audit=null;
  let uid=null,enabled=false,busy=false,lastAttempt=0,lastKey='',pending=false,retryAt=0,failures=0,statusRetryAt=0,timer=0,code='',message='',script='',statusLoaded=false;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function account(){
   const c=ctx();
   if(c.uid!==uid){audit=null;clearTimeout(timer);timer=0;pending=false;uid=c.uid;enabled=false;lastAttempt=0;lastKey='';retryAt=0;failures=0;statusRetryAt=0;code='';message='';script='';statusLoaded=false;
    if(uid)try{enabled=localStorage.getItem(PREFIX+uid)==='1';}catch(_){}}
   return c;
  }
  function setEnabled(v){enabled=!!v;try{if(uid){if(enabled)localStorage.setItem(PREFIX+uid,'1');else localStorage.removeItem(PREFIX+uid);}}catch(_){}}
  function state(){const c=account();return c.ready&&c.uid&&c.client?c:null;}
  const clean=c=>c&&c.clean&&Number.isSafeInteger(c.revision)&&c.revision>=0;
  async function rpc(c,name,params={}){
   const {data,error}=await c.client.rpc(name,params);if(error)throw Error(error.message||'Servicio no disponible');return data;
  }
  function auditText(){if(!audit)return '';const fmt=v=>Number.isFinite(v)?new Intl.NumberFormat('es-DO',{style:'currency',currency:'DOP'}).format(v):'No disponible';return 'Patrimonio · actual '+fmt(audit.net)+' · cierre anterior '+fmt(audit.previous)+' · cambio '+fmt(audit.delta)+(Number.isFinite(audit.variation)?' ('+audit.variation.toFixed(1)+' %)':' · porcentaje no comparable');}
  function update(){
   const el=document.querySelector('[data-vios-panel]');
   if(!el)return;el.querySelector('[data-vios-status]').textContent=message||(enabled?'Conexión habilitada':'Sin conexión configurada');
   el.querySelector('[data-vios-pair]').textContent=enabled?'Renovar código':'Generar código de conexión';
   el.querySelector('[data-vios-revoke]').disabled=!enabled;
   const auditBox=el.querySelector('[data-vios-audit]');if(auditBox){auditBox.textContent=auditText();auditBox.hidden=!audit;}
   const codeBox=el.querySelector('[data-vios-code-box]');codeBox.hidden=!code;codeBox.querySelector('input').value=code;
   const scriptBox=el.querySelector('[data-vios-script-box]');if(scriptBox)scriptBox.value=script;
   for(const b of el.querySelectorAll('button')){if(b.dataset.vios!=='revoke')b.disabled=busy;else b.disabled=busy||!enabled;}
  }
  async function loadScript(c){
   if(script)return script;
   const response=await fetch('./src/ios-widgets/scriptable.js?v=15',{cache:'no-cache'});
   if(!response.ok)throw Error('No se pudo cargar el script');
   const source=await response.text();
   if(!source.includes('__VIVER_PUBLIC_KEY__'))throw Error('Script no válido');
   const bank=window.__vivePhrases?.bank?.()?.presente;
   const quotes=Array.isArray(bank)?[...new Set(bank.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))]:[];
   script=source.replace('const LOCAL_QUOTES = [];',()=> 'const LOCAL_QUOTES = '+JSON.stringify(quotes)+';').replace('"__VIVER_API__"',JSON.stringify(c.apiUrl)).replace('"__VIVER_PUBLIC_KEY__"',JSON.stringify(c.publicKey)).replace('"__VIVER_APP__"',JSON.stringify(new URL('./',location.href).href));
   return script;
  }
  async function refreshStatus(){
   const c=state();if(!c||busy||statusLoaded||Date.now()<statusRetryAt)return;
   busy=true;update();
   try{const value=await rpc(c,'viver_widget_status');if(account().uid!==c.uid)return;setEnabled(value===true);statusLoaded=true;statusRetryAt=0;message='';}
   catch(_){statusRetryAt=Date.now()+30000;message='Widgets no disponibles. Se reintentará la conexión.';}
   finally{busy=false;update();schedule();}
  }
  async function projection(c){
   if(!clean(c))throw Error('Primero confirma la sincronización financiera de viver.');
   const payload=await snapshot();
   const latest=state();
   if(!clean(latest)||latest.uid!==c.uid||latest.revision!==c.revision)throw Error('Los datos cambiaron durante el cálculo; vuelve a intentar.');
   if(payload?.patrimonio){const {previous,delta,variation}=patrimonyComparison(payload.patrimonio);return {...payload,patrimonio:{...payload.patrimonio,previous,delta,variation}};}
   return payload;
  }
  function retry(){failures++;retryAt=Date.now()+Math.min(60000,3000*2**Math.min(failures-1,5));}
  async function publish(force=false){
   const c=state();if(!clean(c)||!enabled||busy){if(force){message='Conecta los widgets y confirma la sincronización financiera primero.';update();}return;}
   const key=c.revision+'|'+c.day+'|'+c.theme;
   if(!force&&key===lastKey)return;
   if(timer){clearTimeout(timer);timer=0;}
   lastAttempt=Date.now();busy=true;update();
   try{const payload=await projection(c);const ok=await rpc(c,'viver_widget_publish',{p_snapshot:payload,p_revision:c.revision});
    if(account().uid!==c.uid)return;
    if(ok===true){audit=payload.patrimonio||null;lastKey=key;failures=0;retryAt=0;message='Último corte publicado correctamente.';}
    else {
     const active=await rpc(c,'viver_widget_status');
     if(account().uid!==c.uid)return;
     if(active===false){setEnabled(false);statusLoaded=true;message='Conexión caducada o revocada. Renueva el código.';}
     else {retry();message='Corte no confirmado; se reintentará sin desactivar la conexión.';}
    }
   }catch(_){if(account().uid===c.uid){retry();message='No se pudo publicar el corte. Se reintentará automáticamente.';}}
   finally{busy=false;pending=false;update();schedule();}
  }
  function schedule(){
   const c=state();
   if(!c)return;
   if(busy){pending=true;return;}
   if(!enabled&&!statusLoaded){
    if(timer)return;
    const delay=Math.max(0,statusRetryAt-Date.now());
    if(delay){timer=setTimeout(()=>{timer=0;void refreshStatus();},delay);}
    else void refreshStatus();
    return;
   }
   if(!clean(c)||!enabled||timer||c.revision+'|'+c.day+'|'+c.theme===lastKey)return;
   const delay=Math.max(1500,retryAt-Date.now());
   timer=setTimeout(()=>{timer=0;void publish();},delay);
  }
  async function copy(value,fallback){
   if(!value)throw Error('Todavía no está disponible');
   try{await navigator.clipboard.writeText(value);message='Copiado.';}
   catch(_){fallback?.focus();fallback?.select();message='Selecciona y copia el texto manualmente.';}
  }
  async function action(e){
   const b=e.target.closest?.('[data-vios]');if(!b)return;
   e.preventDefault();e.stopImmediatePropagation();
   const c=state();if(!c||busy){message='Inicia sesión y confirma la sincronización.';update();return;}
   const act=b.dataset.vios;
   if(act==='publish'){await publish(true);return;}
   busy=true;update();
   try{
    if(act==='pair'){
     if(enabled&&!confirm('El nuevo código revocará la conexión anterior en todos los widgets. ¿Continuar?'))return;
     const bytes=crypto.getRandomValues(new Uint8Array(32));
     const next=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(next))),x=>x.toString(16).padStart(2,'0')).join('');
     const payload=await projection(c);
     if(await rpc(c,'viver_widget_pair',{p_hash:hash,p_snapshot:payload,p_revision:c.revision})!==true)throw Error('No se pudo conectar');
     if(account().uid!==c.uid)return;
     audit=payload.patrimonio||null;code=next;setEnabled(true);statusLoaded=true;lastAttempt=Date.now();lastKey=c.revision+'|'+c.day+'|'+c.theme;failures=0;retryAt=0;
     message='Código creado. Cópialo a Scriptable; no se volverá a mostrar al salir.';
    }else if(act==='revoke'){
     if(!confirm('¿Revocar la lectura de los seis widgets?'))return;
     if(await rpc(c,'viver_widget_revoke')!==true)throw Error('No se pudo revocar');
     if(account().uid!==c.uid)return;
     audit=null;code='';setEnabled(false);statusLoaded=true;message='Acceso revocado. Los widgets dejarán de actualizarse.';
    }else if(act==='copy-code'){await copy(code,document.querySelector('[data-vios-code-box] input'));}
    else if(act==='copy-script'){await loadScript(c);await copy(script,document.querySelector('[data-vios-script-box]'));}
   }catch(err){message=err.message||'No se pudo completar la operación.';}
   finally{busy=false;pending=false;update();schedule();}
  }
  document.addEventListener('click',action,true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){code='';update();}schedule();});
  window.addEventListener('online',schedule);
  return {
   panel(){
    account();
    queueMicrotask(refreshStatus);
    return '<section class="panel section" data-vios-panel><div class="panel-head"><h3>Widgets de iOS · diseño 15 · Liquid Glass</h3></div>'+
    '<p class="form-note">Consulta Patrimonio, Wallet, Intelligence, Frases, Compromisos y Próximos pagos desde la pantalla de inicio de tu iPhone mediante Scriptable. Los widgets solo leen un resumen privado; no pueden cambiar saldos ni movimientos.</p>'+
    '<p role="status" data-vios-status>'+esc(message||(enabled?'Conexión habilitada':'Sin conexión configurada'))+'</p>'+
    '<p class="form-note" data-vios-audit '+(!audit?'hidden':'')+'>'+esc(auditText())+'</p>'+
    '<div class="hstack" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn" data-vios="pair" data-vios-pair>'+ (enabled?'Renovar código':'Generar código de conexión')+'</button><button type="button" class="btn ghost" data-vios="revoke" data-vios-revoke '+(!enabled?'disabled':'')+'>Revocar acceso</button><button type="button" class="btn ghost" data-vios="publish">Actualizar corte</button></div>'+
    '<div data-vios-code-box '+(!code?'hidden':'')+'><label class="filter-label">Código privado de conexión</label><input class="field" type="password" autocomplete="off" readonly value="'+esc(code)+'"><button type="button" class="btn soft" data-vios="copy-code">Copiar código</button></div>'+
    '<div class="mini-divider"></div><h3>Instalación</h3><ol><li>Instala <a href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener noreferrer">Scriptable</a> desde App Store.</li><li>Copia el script y crea un script nuevo llamado viver.</li><li>Ejecuta el script y selecciona Conectar. Pega el código de acceso.</li><li>En la pantalla de inicio, añade un widget de Scriptable y selecciona el script viver.</li><li>En Parámetro escribe <b>patrimonio</b>, <b>wallet</b>, <b>intelligence</b>, <b>frases</b>, <b>compromisos</b> o <b>proximos_pagos</b>. Los seis widgets admiten tamaño pequeño, mediano o grande. Compromisos y Próximos pagos tienen una composición compacta para el tamaño pequeño. Repite para cada widget.</li></ol>'+
    '<button type="button" class="btn soft" data-vios="copy-script">Copiar script JavaScript</button><details><summary>Ver script</summary><textarea class="field" rows="5" readonly data-vios-script-box>'+esc(script)+'</textarea></details>'+
    '<p class="form-note">Compromisos incluye pagos pendientes hasta fin de mes y vencidos anteriores; Próximos pagos comprende hoy y los seis días siguientes. Liquid Glass es el diseño predeterminado (transparencia nativa en iOS 27.2 o posterior con Scriptable compatible; fondo azul oscuro en versiones anteriores). Usa <code>|light</code> para blanco, <code>|dark</code> para oscuro o <code>|black</code> para negro. Puedes agrupar los widgets del mismo tamaño en una pila inteligente. Si ya instalaste los widgets, reemplaza el contenido del script viver existente con el nuevo código (diseño 15); conserva tu conexión y los seis parámetros. Actualizar corte no reemplaza el JavaScript instalado en Scriptable. El código vence a los 90 días. Los datos confirmados se publican cuando viver sincroniza; Scriptable consulta el último corte del servidor. Frases rota el catálogo recibido incluso sin conexión. Los seis widgets solicitan actualizarse a partir de 60 segundos; iOS decide cuándo ejecutarlos. En los widgets pequeños, tocar el widget solicita una consulta sin caché en lugar de abrir viver. En los medianos y grandes, toca el indicador de sincronización; en versiones compatibles se actualiza el widget directamente. También puedes ejecutar viver en Scriptable y seleccionar Actualizar ahora. En versiones antiguas se abre una vista previa actualizada y iOS decide cuándo renovar la pantalla de inicio. No es información en tiempo real. Los importes pueden quedar visibles en la pantalla de inicio. Revocar impide futuras lecturas; iOS puede conservar temporalmente la última imagen.</p></section>';
   },
   schedule,
   onRender(){if(!document.querySelector('[data-vios-panel]')){code='';}else queueMicrotask(update);schedule();}
  };
 }};
})();
