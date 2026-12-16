/* Auditoría del % de utilización de crédito: una sola regla en Inicio, Patrimonio, Bancos y cada tarjeta (datos ficticios).
   Utilización = deuda ÷ límite de tarjetas vigentes; las cerradas no cuentan; el saldo a favor no resta deuda. */
async function exerciseUsage() {
 const T=window.__T;
 const near=(a,b,label,tol=0.011)=>{if(a===null||Math.abs(a-b)>tol)throw Error(label+' · esperado '+b+', obtenido '+a)};
 const check=(a,b,label)=>{if(a!==b)throw Error(label+' · esperado '+b+', obtenido '+a)};
 const db=T.dbg(),date=T.fn.today(),tpl=db.cards[0];
 db.settings.fx=60;db.banks=[{id:'b1',name:'Banco Uno',archived:false}];
 db.accounts=[{id:'a',bankId:'b1',kind:'savings',name:'Cuenta',currency:'DOP',opening:100000,opened:'2020-01-01',archived:false}];
 const base={...tpl,bankId:'b1',network:'Visa',opened:'2020-01-01',openingDOP:0,openingUSD:0,archived:false,annualFeeAmount:0,annualFeeDOP:0,annualFeeUSD:0};
 db.cards=[{...base,id:'A',name:'Tarjeta A',last4:'1111',limitDOP:100000,limitUSD:1000},{...base,id:'B',name:'Tarjeta B',last4:'2222',limitDOP:50000,limitUSD:0},{...base,id:'C',name:'Cerrada',last4:'3333',limitDOP:80000,limitUSD:0,archived:true}];
 db.loans=[];db.certificates=[];db.recurring=[];db.personalLoans=[];db.statements=[];
 db.transactions=[
  {id:'t1',cardId:'A',type:'card_charge',amount:30000,currency:'DOP',category:'Hogar'},
  {id:'t2',cardId:'A',type:'card_charge',amount:300,currency:'USD',category:'Hogar',fxRateSnapshot:60},
  {id:'t3',cardId:'B',type:'card_charge',amount:10000,currency:'DOP',category:'Hogar'},
  {id:'t4',cardId:'B',type:'card_reward',amount:15000,currency:'DOP'},
  {id:'t5',cardId:'C',type:'card_charge',amount:20000,currency:'DOP',category:'Hogar'}
 ].map(x=>({...x,date,created:date+'T12:00:00Z'}));
 T.inv();const d=T.dbg();
 // Esperado: A = 30000 + 300×60 = 48000; B = 0 (el saldo a favor no resta); límite = 100000 + 1000×60 + 50000 = 210000.
 const u=T.usage();
 near(u.debt,48000,'Deuda de tarjetas vigentes');near(u.limit,210000,'Límite de tarjetas vigentes');
 near(u.pct,100*48000/210000,'Utilización combinada');
 near(u.pctDOP,100*30000/150000,'Utilización en pesos');near(u.pctUSD,100*300/1000,'Utilización en dólares');
 // La tarjeta cerrada no entra ni en deuda ni en límite (naive con ella: 68000/290000 = 23.4%).
 check(Math.abs(u.pct-100*68000/290000)>0.3,true,'La tarjeta cerrada no diluye el porcentaje');
 // Inicio y Compromisos.
 const home=T.picture('utilization').value;check(home,u.pct.toFixed(1)+'%','Inicio muestra la misma utilización');
 // Patrimonio (por moneda).
 const html=T.exposure(0);
 check(html.includes(u.pctDOP.toFixed(1)+'%'),true,'Patrimonio: pesos');check(html.includes(u.pctUSD.toFixed(1)+'%'),true,'Patrimonio: dólares');
 // Bancos (tarjetas visibles).
 const pos=T.pos({cards:d.cards.filter(c=>!c.archived),accounts:[],loans:[],certificates:[]});near(pos.usage,u.pct,'Bancos: utilización');
 // Por tarjeta (ambas monedas): A = (30000 + 18000) / (100000 + 60000) = 30%.
 near(T.v85(d.cards[0]),30,'Tarjeta A');check(T.v85(d.cards[1]),0,'Tarjeta B con saldo a favor: 0%');
 // Gráfico histórico (móvil): el punto de hoy coincide con la utilización actual, también con una tarjeta cerrada con deuda.
 const model=T.crModel();const last=T.crUtil(model,'ALL','3m',null).points.at(-1);
 check(Boolean(last),true,'El gráfico histórico tiene un punto de hoy');
 near(last.pct,u.pct,'Gráfico histórico: punto actual = utilización actual',0.02);
 // Sin límite no se inventa porcentaje.
 d.cards.forEach(c=>{c.limitDOP=0;c.limitUSD=0});T.inv();check(T.usage().pct,null,'Sin límite: sin porcentaje');
}
if(typeof module!=='undefined')module.exports=exerciseUsage;
if(typeof require!=='undefined'&&require.main===module){
 const open=require('./harness');
 const engine=process.env.USAGE_BROWSER||'chromium';
 process.env.EXTRA_T='usage:creditUsage,picture:v=>widgetPicture(v)[v]||widgetPicture(v),exposure:vPatrimonyExposure,pos:vBanksPosition,v85:v85CreditUtilization,crModel:vCrModel,crUtil:vCrUtilModel';
 (async()=>{
  const browser=await require('playwright')[engine].launch();
  try{
   for(const [width,theme] of [[390,'black'],[1440,'light']]){
    process.env.TOUCH=width===390?'1':'';process.env.THEME=theme;
    const {ctx,p}=await open(browser,width,900);
    try{await p.evaluate(exerciseUsage);console.log('Utilización de tarjetas · '+engine+' · '+width+' px · OK')}finally{await ctx.close()}
   }
  }finally{await browser.close()}
 })().catch(error=>{console.error(error);process.exitCode=1});
}
