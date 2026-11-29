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
 let requests=0,w;
 const date=new Date(Date.now()-4*3600000).toISOString().slice(0,10);
 const data={version:1,updated_at:new Date(Date.now()-(options.age||0)).toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),snapshot:{
  date,theme:'system',accent:'#5555dd',patrimonio:{net:125000,delta:5000,variation:4.17,history:[null,100000,110000,115000,120000,125000]},
  wallet:{available:46000,util:54},intelligence:[{title:'Revisa el próximo pago',priority:'attention',explanation:'Vencimiento registrado',action:'Ver pagos',expires:date}],
  frases:[{date,text:'El tiempo también es patrimonio.'}],compromisos:{total:2594,categories:{card:{amount:0,overdue:0},loan:{amount:0,overdue:0},recurring:{amount:2594,overdue:4},personal:{amount:0,overdue:0}}},proximos_pagos:{total:988,count:2,items:[{name:'Netflix',date,amount:599,currency:'DOP'},{name:'Spotify',date,amount:389,currency:'DOP'}]}}};
 class Item{constructor(labels=[]){this.labels=labels;}addText(x){this.labels.push(x);return{centerAlignText(){},rightAlignText(){}};}addStack(){return new Item(this.labels);}addSpacer(){}addImage(){return{};}setPadding(){}layoutVertically(){}layoutHorizontally(){}centerAlignContent(){}}
 class Draw{addPath(){}setStrokeColor(){}setLineWidth(){}strokePath(){}getImage(){return{};}setFillColor(){}fillRect(){}}
 class Path{addLine(){}move(){}}
 class Color{constructor(x){this.value=x;}static dynamic(l,d){return l;}}
 class Request{constructor(url){assert.equal(url,'https://test.supabase.co/rest/v1/rpc/viver_widget_read');}
  async loadString(){requests++;assert.equal(this.method,'POST');assert.equal(JSON.parse(this.body).p_token,token);assert.ok(!this.headers.Authorization);
   this.response={statusCode:options.status||200};if(options.fail)throw Error('offline');return JSON.stringify(options.invalid?null:data);}}
 const context={args:{widgetParameter:mode,widgetAction:options.manual?{id:"refresh"}:undefined},config:{runsInWidget:true,widgetFamily:options.family||'small'},Keychain:{contains:k=>storage.has(k),get:k=>storage.get(k),set:(k,v)=>storage.set(k,v),remove:k=>storage.delete(k)},
  ListWidget:Item,DrawContext:Draw,Path,Color,Font:{systemFont:x=>x,boldSystemFont:x=>x,semiboldSystemFont:x=>x},Size:class{},Rect:class{},Point:class{},Request,
  Script:{setWidget:x=>{w=x;},complete(){}},Date,Intl};
 return {storage,async run(){await vm.runInNewContext('(async()=>{'+source+'})()',context);return {labels:w.labels.join(' '),requests,url:w.url,backgroundStyle:w.backgroundStyle,refreshAfterDate:w.refreshAfterDate};}};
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
 assert.match(result.labels,/Próximos pagos/);assert.match(result.labels,/Netflix/);assert.match(result.labels,/Spotify/);assert.match(result.labels,/988/);
});
test('tamaño pequeño orienta a mediano y transparencia es opt-in',async()=>{
 const result=await environment('compromisos|transparent').run();
 assert.match(result.labels,/tamaño mediano/);assert.equal(result.backgroundStyle,'transparent');
});
test('la frase no muestra marca, fecha ni encabezado',async()=>{
 const result=await environment('frases').run();assert.equal(result.labels,'«El tiempo también es patrimonio.»');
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

test('finanzas solicitan refresco cada quince minutos',async()=>{
 const result=await environment('wallet').run();const diff=result.refreshAfterDate.getTime()-Date.now();assert.ok(diff>14*60000&&diff<=15*60000);
});
test('frases solicita el siguiente día dominicano',async()=>{
 const result=await environment('frases').run();const day=new Date(Date.now()-4*3600000).toISOString().slice(0,10);
 assert.equal(result.refreshAfterDate.getTime(),Date.parse(day+'T04:00:00Z')+86400000);
});
test('actualización manual ignora caché compartida',async()=>{
 const one=environment('wallet');await one.run();const two=environment('wallet',{storage:one.storage,manual:true});assert.equal((await two.run()).requests,1);
});
test('corte antiguo se identifica aun cuando la consulta fue exitosa',async()=>{
 const result=await environment('wallet',{age:16*60000}).run();assert.match(result.labels,/Corte desactualizado/);
});
test('caché sin conexión no se presenta como un dato fresco',async()=>{
 const one=environment('wallet');await one.run();const cached=JSON.parse(one.storage.get('viver.widgets.snapshot.v1'));cached.received-=2*60000;one.storage.set('viver.widgets.snapshot.v1',JSON.stringify(cached));
 const result=await environment('wallet',{storage:one.storage,fail:true}).run();assert.match(result.labels,/Sin conexión · último corte/);assert.equal(result.requests,1);
});
test('consulta posterior a ventana compartida vuelve a la red',async()=>{
 const one=environment('wallet');await one.run();const cached=JSON.parse(one.storage.get('viver.widgets.snapshot.v1'));cached.received-=61000;one.storage.set('viver.widgets.snapshot.v1',JSON.stringify(cached));
 assert.equal((await environment('wallet',{storage:one.storage}).run()).requests,1);
});
