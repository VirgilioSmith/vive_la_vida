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
 const data={version:1,updated_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),snapshot:{
  date,theme:'system',accent:'#5555dd',patrimonio:{net:125000,delta:5000,variation:4.17,history:[null,100000,110000,115000,120000,125000]},
  wallet:{available:46000,util:54},intelligence:[{title:'Revisa el próximo pago',priority:'attention',explanation:'Vencimiento registrado',action:'Ver pagos',expires:date}],
  frases:[{date,text:'El tiempo también es patrimonio.'}]}};
 class Item{constructor(){this.labels=[];}addText(x){this.labels.push(x);return{};}addSpacer(){}addImage(){return{};}setPadding(){}}
 class Draw{addPath(){}setStrokeColor(){}setLineWidth(){}strokePath(){}getImage(){return{};}setFillColor(){}fillRect(){}}
 class Path{addLine(){}move(){}}
 class Color{constructor(x){this.value=x;}static dynamic(l,d){return l;}}
 class Request{constructor(url){assert.equal(url,'https://test.supabase.co/rest/v1/rpc/viver_widget_read');}
  async loadString(){requests++;assert.equal(this.method,'POST');assert.equal(JSON.parse(this.body).p_token,token);assert.ok(!this.headers.Authorization);
   this.response={statusCode:options.status||200};if(options.fail)throw Error('offline');return JSON.stringify(options.invalid?null:data);}}
 const context={args:{widgetParameter:mode},config:{runsInWidget:true,widgetFamily:'small'},Keychain:{contains:k=>storage.has(k),get:k=>storage.get(k),set:(k,v)=>storage.set(k,v),remove:k=>storage.delete(k)},
  ListWidget:Item,DrawContext:Draw,Path,Color,Font:{systemFont:x=>x,boldSystemFont:x=>x,semiboldSystemFont:x=>x},Size:class{},Rect:class{},Point:class{},Request,
  Script:{setWidget:x=>{w=x;},complete(){}},Date,Intl};
 return {storage,async run(){await vm.runInNewContext('(async()=>{'+source+'})()',context);return {labels:w.labels.join(' '),requests};}};
}
for(const [mode,expected] of [['patrimonio','Patrimonio neto'],['wallet','Crédito disponible'],['intelligence','Revisa el próximo pago'],['frases','El tiempo también es patrimonio.']]){
 test('widget '+mode,async()=>{const result=await environment(mode).run();assert.match(result.labels,new RegExp(expected.replace('.','\\.')));assert.equal(result.requests,1);});
}
test('los cuatro widgets comparten caché',async()=>{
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
