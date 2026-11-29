const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/ios-widgets/scriptable.js'),'utf8')
 .replace('"__VIVER_API__"','"https://test.supabase.co"').replace('"__VIVER_PUBLIC_KEY__"','"sb_publishable_test"').replace('"__VIVER_APP__"','"https://example.test/"');
const token='a'.repeat(64);
function environment(mode,options={}){
 const storage=options.storage||new Map([['viver.widgets.token.v1',token]]);
 let requests=0,images=0,fills=0,w;const stacks=[],symbols=[];
 const date=new Date(Date.now()-4*3600000).toISOString().slice(0,10);
 const net=options.net??125000,history=options.history||[null,100000,110000,115000,120000,net];
 const previous=Object.hasOwn(options,'previous')?options.previous:history.at(-2),delta=Number.isFinite(previous)?net-previous:null;
 const variation=Number.isFinite(delta)&&Math.abs(previous)>.005?100*delta/Math.abs(previous):null;
 const data={version:1,updated_at:new Date(Date.now()-(options.age||0)).toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),snapshot:{
  date,theme:options.theme||'system',accent:'#5555dd',patrimonio:options.patrimonio||{net,delta,variation,history,previous,method:'matriz-jobs-v1',comparisonLabel:options.comparisonLabel||'mes anterior'},
  wallet:{available:options.available??46000,util:54},intelligence:options.intelligence||[{title:'Revisa el próximo pago',priority:'attention',explanation:'Vencimiento registrado',action:'Ver pagos',expires:date}],
  frases:options.phrases||[{date,text:'El tiempo también es patrimonio.'}],compromisos:{total:2594,categories:{card:{amount:0,overdue:0},loan:{amount:0,overdue:0},recurring:{amount:2594,overdue:4},personal:{amount:0,overdue:0}}},proximos_pagos:options.payments||{total:988,count:2,items:[{name:'Netflix',date,amount:599,currency:'DOP'},{name:'Spotify',date,amount:389,currency:'DOP'}]}}};
 class Item{constructor(labels=[]){this.labels=labels;if(options.nativeGlass||mode.includes('|transparent'))this.backgroundStyle='default';}addText(x){this.labels.push(x);return{centerAlignText(){},rightAlignText(){}};}addStack(){const a=new Item(this.labels);stacks.push(a);return a;}addSpacer(){}addImage(){images++;return{};}setPadding(...values){this.padding=values;}layoutVertically(){}layoutHorizontally(){}centerAlignContent(){}presentSmall(){w=this;}presentMedium(){w=this;}presentLarge(){w=this;}}
 class Draw{addPath(){}setStrokeColor(){}setLineWidth(){}strokePath(){}getImage(){return{};}setFillColor(){}fillRect(){}fillPath(){fills++;}}
 class Path{addLine(){}move(){}closeSubpath(){}}
 class Color{constructor(x,alpha=1){this.value=x;this.alpha=alpha;}static dynamic(l,d){return l;}}
 class Request{constructor(url){assert.equal(url,'https://test.supabase.co/rest/v1/rpc/viver_widget_read');}
  async loadString(){requests++;assert.equal(this.method,'POST');assert.equal(JSON.parse(this.body).p_token,token);assert.ok(!this.headers.Authorization);
   this.response={statusCode:options.status||200};if(options.fail)throw Error('offline');return JSON.stringify(options.invalid?null:data);}}
 class Alert{addAction(){}addDestructiveAction(){}addCancelAction(){}presentAlert(){return 2;}presentSheet(){return 1;}}
 const context={args:{widgetParameter:mode,widgetAction:options.action?{id:'viver-refresh'}:undefined,queryParameters:options.query},config:{runsInWidget:!options.manual,widgetFamily:options.family||'small'},Keychain:{contains:k=>storage.has(k),get:k=>storage.get(k),set:(k,v)=>storage.set(k,v),remove:k=>storage.delete(k)},
  ListWidget:Item,LinearGradient:class{},DrawContext:Draw,Path,Color,Font:{systemFont:x=>x,boldSystemFont:x=>x,semiboldSystemFont:x=>x},Size:class{constructor(width,height){this.width=width;this.height=height;}},Rect:class{},Point:class{},Device:{screenSize:()=>({width:options.width||390,height:844})},Request,
  SFSymbol:options.symbols?{named(name){symbols.push(name);return {image:{}};}}:undefined,
  Script:{setWidget:x=>{w=x;},complete(){}},URLScheme:{forRunningScript:()=> 'scriptable:///run/viver'},Alert,Date,Intl};
 return {storage,async run(){await vm.runInNewContext('(async()=>{'+source+'})()',context);return {labels:w.labels.join(' '),requests,images,fills,symbols,cells:stacks.filter(a=>a.borderWidth&&a.size).map(a=>({size:a.size,color:a.backgroundColor?.value})),filledStacks:stacks.filter(a=>a.backgroundColor&&a.backgroundColor.alpha!==0).length,url:w.url,background:w.backgroundColor,backgroundStyle:w.backgroundStyle,gradient:w.backgroundGradient,padding:w.padding,refreshAfterDate:w.refreshAfterDate,stacks:stacks.map(a=>a.size).filter(Boolean)};}};
}
for(const [mode,expected] of [['patrimonio','Patrimonio neto'],['wallet','Crédito disponible'],['intelligence','Revisa el próximo pago'],['frases','El tiempo también es patrimonio.']]){
 test('widget '+mode,async()=>{const result=await environment(mode).run();assert.match(result.labels,new RegExp(expected.replace('.','\\.')));assert.equal(result.requests,1);});
}
test('los seis widgets comparten caché',async()=>{
 const one=environment('wallet');await one.run();
 const two=environment('patrimonio',{storage:one.storage});assert.equal((await two.run()).requests,0);
});
test('revocación limpia credenciales y caché',async()=>{
 const a=environment('wallet',{invalid:true});const result=await a.run();
 assert.match(result.labels,/revocada/);assert.equal(a.storage.size,0);
});
test('sin credenciales no se consulta la red',async()=>{
 const a=environment('frases',{storage:new Map()});const result=await a.run();
 assert.match(result.labels,/Conecta en Scriptable/);assert.equal(result.requests,0);
});

test('compromisos muestra cuatro categorías y saldo exigible',async()=>{
 const result=await environment('compromisos',{family:'medium'}).run();
 for(const label of ['Compromisos','Tarjetas','Préstamos','Servicios','Entre personas','2,594']) assert.ok(result.labels.includes(label),result.labels);
 assert.match(result.url,/open=payments/);
});
test('próximos pagos muestra agenda y próximo pago',async()=>{
 const result=await environment('proximos_pagos',{family:'medium'}).run();
 assert.match(result.labels,/Próximo pago · 7 días/);assert.match(result.labels,/Netflix/);assert.match(result.labels,/Spotify/);assert.match(result.labels,/988/);
});
for(const family of ['small','medium','large'])for(const theme of ['light','dark','black','system','transparent']){
 test('composición original en '+family+' / '+theme,async()=>{
  for(const mode of ['patrimonio','wallet','intelligence','frases','compromisos','proximos_pagos']){
   const transparent=theme==='transparent';
   const result=await environment(mode+(theme==='system'?'':'|'+theme),{family,theme}).run();
   assert.equal(result.requests,1,mode);
   assert.ok(result.labels.length>0,mode);
   assert.doesNotMatch(result.labels,/undefined|NaN/);
   assert.doesNotMatch(result.labels,/tamaño mediano/);
   assert.deepEqual(Array.from(result.padding),[10,12,10,12]);
   assert.equal(result.images,['patrimonio','wallet'].includes(mode)?1:0,mode);
   assert.ok(result.refreshAfterDate.getTime()-Date.now()<=60000);
   if(theme==='black')assert.equal(result.background.value,'#000000');
   if(transparent){assert.equal(result.background.alpha,0);assert.equal(result.gradient,undefined);}
   else assert.equal(result.gradient,undefined);
  }
 });
}
test('la frase en modo claro muestra encabezado y no añade marca ni fecha',async()=>{
 const result=await environment('frases|light').run();assert.equal(result.labels,'Frases El tiempo también es patrimonio.');
});
test('proyección de pagos usa obligaciones pendientes, no saldos totales',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8');
 const start=app.indexOf('function vIOSPaymentProjection('),end=app.indexOf('async function vIOSWidgetSnapshot()',start);
 assert.ok(start>=0&&end>start);
 const project=new Function('periodEnd','addDays','rnd','fx',app.slice(start,end)+';return vIOSPaymentProjection;')(
  ()=> '2026-11-30',(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10),n=>Math.round(n*100)/100,(n,c)=>c==='USD'?n*60:n);
 const rows=[{kind:'card',id:'a',date:'2026-11-28',amount:100,currency:'DOP'},{kind:'loan',id:'b',date:'2026-11-30',amount:250,currency:'DOP'},{kind:'recurring',id:'c',date:'2026-12-01',amount:10,currency:'USD'},{kind:'personal_recv',id:'d',date:'2026-11-30',amount:999,currency:'DOP'}];
 const result=project('2026-11-29',[...rows,rows[0]],60);
 assert.equal(result.compromisos.total,350);assert.equal(result.compromisos.categories.card.overdue,1);
 assert.equal(result.proximos_pagos.total,850);assert.equal(result.proximos_pagos.count,2);
 assert.equal(result.proximos_pagos.items[0].date,'2026-11-30');
 assert.equal(project('2026-11-29',rows,0).proximos_pagos.total,null);
 assert.equal(project('2026-11-29',[],60).compromisos.total,0);
});

test('los seis widgets solicitan actualizarse en 60 segundos',async()=>{
 for(const type of ['patrimonio','wallet','intelligence','frases','compromisos','proximos_pagos']){
  const result=await environment(type).run(),delay=result.refreshAfterDate.getTime()-Date.now();
  assert.ok(delay>59000&&delay<=60000,type);
 }
});
test('actualización manual ignora caché compartida',async()=>{
 const one=environment('wallet');await one.run();
 const two=await environment('wallet',{storage:one.storage,manual:true,available:51000}).run();
 assert.equal(two.requests,1);
 assert.match(two.labels,/51,000/);
});
test('caché sin conexión no se presenta como un dato fresco',async()=>{
 const one=environment('wallet');await one.run();const cached=JSON.parse(one.storage.get('viver.widgets.snapshot.v1'));cached.received-=2*60000;one.storage.set('viver.widgets.snapshot.v1',JSON.stringify(cached));
 const result=await environment('wallet',{storage:one.storage,fail:true}).run();assert.match(result.labels,/Sin conexión/);assert.equal(result.requests,1);
});
test('consulta posterior a ventana compartida vuelve a la red',async()=>{
 const one=environment('wallet');await one.run();const cached=JSON.parse(one.storage.get('viver.widgets.snapshot.v1'));cached.received-=61000;one.storage.set('viver.widgets.snapshot.v1',JSON.stringify(cached));
 const result=await environment('wallet',{storage:one.storage,available:52000}).run();
 assert.equal(result.requests,1);
 assert.match(result.labels,/52,000/);
});

test('cada revisión confirmada se publica sin esperar un minuto',async()=>{
 let clock=100000, revision=1;
 const timers=new Map(),published=[];
 let nextTimer=0;
 const client={async rpc(name,params){
  assert.equal(name,'viver_widget_publish');
  published.push(params.p_revision);
  return {data:true};
 }};
 const window={addEventListener(){}};
 const host=fs.readFileSync(path.join(__dirname,'../src/ios-widgets/host.js'),'utf8');
 vm.runInNewContext(host,{window,document:{hidden:false,addEventListener(){},querySelector(){return null;}},
  localStorage:{getItem(){return '1';}},Date:{now:()=>clock},
  setTimeout(fn,delay){timers.set(++nextTimer,{fn,delay});return nextTimer;},
  clearTimeout(id){timers.delete(id);}});
 const widgets=window.ViverIOSWidgets.create(()=>({uid:'test',client,ready:true,clean:true,revision,day:'2026-11-29',theme:'black'}),()=>({wallet:{available:revision}}));
 const runTimer=async expected=>{
  assert.equal(timers.size,1);
  const [id,{fn,delay}]=timers.entries().next().value;
  assert.equal(delay,expected);
  clock+=delay;
  timers.delete(id);
  fn();
  await new Promise(resolve=>setImmediate(resolve));
 };
 widgets.schedule();
 await runTimer(1500);
 clock+=5000;
 revision=2;
 widgets.schedule();
 widgets.schedule();
 await runTimer(1500);
 assert.deepEqual(published,[1,2]);
 widgets.schedule();
 assert.equal(timers.size,0);
});

test('la acción interactiva fuerza la consulta y actualiza el widget',async()=>{
 const one=environment('wallet');await one.run();
 const result=await environment('wallet',{storage:one.storage,action:true,available:53000}).run();
 assert.equal(result.requests,1);assert.match(result.labels,/53,000/);
});
test('un error de autorización del servicio no borra la conexión',async()=>{
 const env=environment('wallet',{status:401});const result=await env.run();
 assert.equal(env.storage.get('viver.widgets.token.v1'),token);
 assert.match(result.labels,/Sin conexión/);
});
test('publicación fallida se reintenta aun sin nuevo render',async()=>{
 let clock=100000, attempts=0, id=0;
 const timers=new Map();
 const client={async rpc(name){assert.equal(name,'viver_widget_publish');if(++attempts===1)throw Error('red');return {data:true};}};
 const window={addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ios-widgets/host.js'),'utf8'),{window,document:{hidden:false,addEventListener(){},querySelector(){return null;}},localStorage:{getItem(){return '1';}},Date:{now:()=>clock},setTimeout(fn,delay){timers.set(++id,{fn,delay});return id;},clearTimeout(key){timers.delete(key);}});
 const widgets=window.ViverIOSWidgets.create(()=>({uid:'test',client,ready:true,clean:true,revision:1,day:'2026-11-29',theme:'black'}),()=>({wallet:{available:1}}));
 widgets.schedule();
 for(const expected of [1500,3000]){assert.equal(timers.size,1);const [key,{fn,delay}]=timers.entries().next().value;assert.equal(delay,expected);timers.delete(key);clock+=delay;fn();await new Promise(resolve=>setImmediate(resolve));}
 assert.equal(attempts,2);assert.equal(timers.size,0);
});

test('los widgets pequeños reservan el toque general para actualizar',async()=>{
 for(const type of ['patrimonio','wallet','intelligence','frases','compromisos','proximos_pagos']){
  const result=await environment(type+'|transparent').run();
  assert.match(result.url,/^scriptable:/);
  assert.ok(result.url.includes('refresh=1&mode='+type+'&family=small&appearance=transparent'));
 }
});
test('el toque de un widget pequeño abre el mismo tipo actualizado sin menú',async()=>{
 const one=environment('wallet');await one.run();
 const result=await environment('patrimonio',{storage:one.storage,manual:true,query:{refresh:'1',mode:'wallet',family:'small'},available:54000}).run();
 assert.equal(result.requests,1);assert.match(result.labels,/54,000/);
});
test('acción interactiva ejecutada fuera del contexto de widget no abre el menú',async()=>{
 const one=environment('wallet');await one.run();
 const result=await environment('wallet',{storage:one.storage,manual:true,action:true,available:55000}).run();
 assert.equal(result.requests,1);assert.match(result.labels,/55,000/);
});

test('próximos pagos pequeño: total completo, tres filas cronológicas y ningún pago duplicado',async()=>{
 const payments={total:18055,count:4,items:[
  {name:'Pago C',date:'2026-12-03',amount:15065,currency:'DOP'},
  {name:'Pago A',date:'2026-12-01',amount:212,currency:'DOP'},
  {name:'Pago D',date:'2026-12-04',amount:183,currency:'DOP'},
  {name:'Pago B',date:'2026-12-02',amount:2595,currency:'DOP'}]};
 for(const family of ['small','medium','large']){
  const r=await environment('proximos_pagos',{family,payments}).run();
  assert.match(r.labels,/Próximo pago · 7 días.*18,055.*Pago A.*Pago B.*Pago C/);
  assert.equal((r.labels.match(/Pago A/g)||[]).length,1);assert.doesNotMatch(r.labels,/Pago D/);
  assert.equal(r.images,0);
 }
});
test('compromisos pequeño presenta los cuatro bloques y total',async()=>{
 const r=await environment('compromisos').run();
 for(const label of ['Compromisos','2,594','Tarjetas','Préstamos','Servicios','Personas'])assert.ok(r.labels.includes(label),r.labels);
 assert.match(r.url,/refresh=1&mode=compromisos/);
});
test('patrimonio negativo conserva el signo, porcentaje y gráfico',async()=>{
 const r=await environment('patrimonio',{net:-750053,variation:-103.6}).run();
 assert.match(r.labels,/−RD\$ 750,053 ↓ -725\.0%/);assert.equal(r.images,1);
});
test('intelligence pequeño incluye contexto y acción',async()=>{
 const r=await environment('intelligence').run();
 assert.match(r.labels,/Revisa el próximo pago.*Vencimiento registrado.*Ver pagos/);
});

test('cuadrícula de compromisos cabe en pantallas estrechas y amplias',async()=>{
 for(const width of [320,375,390,414,430]){
  const r=await environment('compromisos',{width}).run();
  const cells=r.stacks.filter(s=>s.height>=30&&s.height<=33);
  assert.equal(cells.length,4);
  assert.ok(cells[0].width*2+4<=(width<=320?121:width<=375?131:width<=393?134:width<=414?145:146));
 }
});
test('pagos pequeños alinean importes en una columna de ancho uniforme',async()=>{
 const r=await environment('proximos_pagos',{width:320}).run();
 const columns=r.stacks.filter(s=>s.height===0);
 assert.equal(columns.length,4);
 assert.equal(columns[1].width,columns[3].width);
 assert.equal(columns[0].width+columns[1].width+4,121);
});

test('Frases recorre el catálogo sin repetición consecutiva, incluso sin red',async()=>{
 const phrases=[{text:'Primera'},{text:'Segunda'},{text:'Tercera'}];
 const first=environment('frases',{phrases});assert.match((await first.run()).labels,/Primera/);
 const second=await environment('frases',{storage:first.storage,phrases}).run();assert.match(second.labels,/Segunda/);
 const cache=JSON.parse(first.storage.get('viver.widgets.snapshot.v1'));cache.received-=16*60000;first.storage.set('viver.widgets.snapshot.v1',JSON.stringify(cache));
 const third=await environment('frases',{storage:first.storage,fail:true}).run();assert.match(third.labels,/Tercera/);
 const fourth=await environment('frases',{storage:first.storage,fail:true}).run();assert.match(fourth.labels,/Primera/);
});
test('Patrimonio en modo claro tiene fondo blanco',async()=>{
 const r=await environment('patrimonio|light').run();assert.equal(r.background.value,'#FFFFFF');
});

test('diseño 13: patrimonio usa icono y área de evolución sin cambiar los datos',async()=>{
 const r=await environment('patrimonio',{symbols:true,net:-750053,variation:-103.6}).run();
 assert.ok(r.symbols.includes('square.3.layers.3d'));assert.ok(r.fills>0);assert.match(r.labels,/−RD\$ 750,053 ↓ -725\.0%/);
});
test('diseño 13: compromisos medianos usan todo el ancho y cuatro superficies neutras',async()=>{
 for(const width of [320,375,390,414,430]){
  const r=await environment('compromisos|light',{family:'medium',width,symbols:true}).run();
  const cells=r.cells.filter(c=>c.size.height===45);
  assert.equal(cells.length,4);assert.ok(cells.every(c=>c.color===undefined));
  const available=width<=320?272:width<=375?305:width<=393?314:width<=414?336:340;
  assert.ok(available-(cells[0].size.width*2+6)<=1);
  assert.ok(r.symbols.includes('creditcard')&&r.symbols.includes('wifi'));
 }
});
test('diseño 13: intelligence separa importe del hallazgo y conserva acción',async()=>{
 const expires=new Date(Date.now()+86400000).toISOString().slice(0,10);
 const r=await environment('intelligence',{symbols:true,intelligence:[{title:'3 pagos vencidos por RD$994',explanation:'Detalle largo',priority:'critical',action:'Ver compromisos',expires}]}).run();
 assert.match(r.labels,/3 pagos vencidos Total: RD\$994 Ver compromisos/);assert.doesNotMatch(r.labels,/Detalle largo/);
});
test('diseño 13: próximos pagos muestra iconografía y cifras sin duplicaciones',async()=>{
 const r=await environment('proximos_pagos',{symbols:true}).run();
 assert.ok(r.symbols.includes('calendar'));assert.ok(r.symbols.includes('music.note'));assert.match(r.labels,/Netflix.*Spotify/);
});

test('patrimonio muestra el porcentaje de Inicio incluso con base negativa',async()=>{
 const cases=[
  {net:125000,history:[90000,100000,125000],expected:/↑ \+25\.0%/},
  {net:75000,history:[90000,100000,75000],expected:/↓ -25\.0%/},
  {net:0,history:[100000,0],expected:/↓ -100\.0%/},
  {net:-50000,history:[100000,-50000],expected:/↓ -150\.0%/},
  {net:-50000,history:[-100000,-50000],expected:/↑ \+50\.0%/},
  {net:50000,history:[-100000,50000],expected:/↑ \+150\.0%/},
  {net:10000,history:[0,10000],expected:/↑ \+RD\$ 10,000/},
  {net:10000,history:[100000,null,10000],expected:/Sin base comparable/}
 ];
 for(const c of cases){const r=await environment('patrimonio',c).run();assert.match(r.labels,c.expected);}
});
test('widget usa comparación publicada y no deduce la base del gráfico',async()=>{
 const r=await environment('patrimonio',{net:-180700,history:[-70000,-180700],previous:-100000}).run();
 assert.match(r.labels,/↓ -80\.7% · Mes/);
 const year=await environment('patrimonio',{net:-180700,history:[-70000,-180700],previous:-100000,comparisonLabel:'año anterior'}).run();
 assert.match(year.labels,/↓ -80\.7% · Año/);
 const old=await environment('patrimonio',{patrimonio:{net:-180700,history:[-70000,-180700],variation:-158}}).run();
 assert.match(old.labels,/Actualiza corte en viver/);assert.doesNotMatch(old.labels,/-158/);
});
test('Inicio y snapshot iOS usan exactamente la misma función de patrimonio',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8');
 const start=app.indexOf('function v985PatrimonyMetrics(){'),end=app.indexOf('function v985SimplificationWidget(',start);
 assert.ok(start>=0&&end>start);
 assert.ok(app.slice(end,end+400).includes('v985PatrimonyMetrics()'));
 const widget=app.slice(app.indexOf('async function vIOSWidgetSnapshot(){'));
 assert.ok(widget.slice(0,400).includes('v985PatrimonyMetrics()'));
 const helper=new Function('totalLiquid','totalCardDebt','totalLoanDebt','personalTotals','totalCertificates','today','dateObj','periodEnd','historicalPosition','v64PositionComparison',app.slice(start,end)+';return v985PatrimonyMetrics')(
  ()=>19300,()=>100000,()=>100000,()=>({payable:0,receivable:0}),()=>0,()=> '2026-11-29',d=>new Date(d+'T12:00:00'),(y,m)=> y+'-'+String(m).padStart(2,'0')+'-28',()=>({net:-70000}),()=>({valid:true,prior:'2026-10-31',label:'mes anterior',position:{net:-100000}}));
 const p=helper();assert.equal(p.net,-180700);assert.equal(p.previous,-100000);assert.equal(p.variation,-80.7);assert.equal(p.method,'matriz-jobs-v1');
});

test('Liquid Glass nativo explícito para los seis widgets, sin fondo artificial',async()=>{
 for(const type of ['patrimonio','wallet','intelligence','frases','compromisos','proximos_pagos']){
  const r=await environment(type+'|transparent',{nativeGlass:true,symbols:true}).run();
  assert.equal(r.backgroundStyle,'transparent');assert.equal(r.background.alpha,0);assert.equal(r.gradient,undefined);
 }
});
test('Liquid Glass usa degradado legible si la transparencia nativa no existe',async()=>{
 const r=await environment('patrimonio|glass').run();
 assert.equal(r.background.value,'#293F58');assert.deepEqual(Array.from(r.gradient.locations),[0,1]);
});
test('regresión patrimonial con base negativa y caída superior al cien por ciento',async()=>{
 const r=await environment('patrimonio',{net:-200000,history:[-90000,-200000],previous:-90000}).run();
 assert.match(r.labels,/↓ -122\.2% · Mes/);
});

 test("diseño 17: sistema adaptativo y modo transparente sin superficies internas sólidas",async()=>{for(const theme of ["system","light","dark","black","transparent"])for(const mode of ["compromisos","proximos_pagos","intelligence"]){const r=await environment(mode+(theme==="system"?"":"|"+theme),{family:"medium",symbols:true,nativeGlass:true}).run();assert.equal(r.filledStacks,0);if(theme==="system")assert.equal(r.backgroundStyle,"default");if(theme==="light")assert.equal(r.background.value,"#FFFFFF");if(theme==="black")assert.equal(r.background.value,"#000000");if(theme==="transparent")assert.equal(r.backgroundStyle,"transparent");}});
