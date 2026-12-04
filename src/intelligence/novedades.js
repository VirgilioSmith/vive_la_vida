/* viver Intelligence · Novedades para ti.
   Generador DETERMINISTA de descubrimientos a partir del snapshot real de Intelligence (db → vIntelSnapshot). No inventa cifras, no llama a modelos:
   cada descubrimiento declara su fuente, su metodología y sus supuestos. Las proyecciones y simulaciones se marcan como estimación.
   API: ViveNovedades.build(snapshot, extra) → descubrimientos | simulate(item, pct) | MILESTONES | life(item, state, today) (ciclo de vida). */
(function(){
 'use strict';
 const num=v=>Number.isFinite(Number(v))?Number(v):0;
 const R=v=>Math.round(num(v));
 const nf=new Intl.NumberFormat('es-DO',{maximumFractionDigits:0});
 const money=n=>(n<0?'−':'')+'RD$'+nf.format(Math.abs(Math.round(n)));
 /* Importe protagonista: hasta cinco cifras completo; desde 1 MM en millones con dos decimales. */
 const big=n=>{const a=Math.abs(n);return a>=1e6?(n<0?'−':'')+'RD$'+(a/1e6).toFixed(2)+' MM':money(n)};
 const MON=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
 const monthName=ym=>MON[Number(ym.slice(5,7))-1]+' '+ym.slice(0,4);
 const addMonths=(ym,n)=>{const y=Number(ym.slice(0,4)),m=Number(ym.slice(5,7))-1+n;return new Date(Date.UTC(y,m,1)).toISOString().slice(0,7)};
 const MILESTONES=[100000,250000,500000,1000000,2000000,5000000,10000000,25000000];
 const FIXED=new Set(['Vivienda','Deudas e intereses','Impuestos y comisiones','Ahorro previsional','Salud']);
 const KINDS={prediccion:'PREDICCIÓN',oportunidad:'OPORTUNIDAD',comportamiento:'COMPORTAMIENTO',invisible:'DINERO INVISIBLE',salud:'SALUD FINANCIERA',logro:'LOGROS',simulacion:'SIMULACIÓN',wrapped:'WRAPPED'};
 const TTL={logro:21,comportamiento:30,oportunidad:30,simulacion:45,prediccion:45,invisible:60,salud:45,wrapped:35};
 const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;

 function build(s,extra){
  if(!s||!Array.isArray(s.months))return [];
  extra=extra||{};
  const out=[],today=String(s.today||'').slice(0,10),ym=today.slice(0,7);
  const closed=s.months.filter(m=>!m.partial&&num(m.txCount)>0&&String(m.ym)<ym);
  const last3=closed.slice(-3),avgInc=avg(last3.map(m=>num(m.income))),avgExp=avg(last3.map(m=>num(m.expense)));
  const saving=avgInc-avgExp,pos=s.position||{},net=num(pos.net),liquid=num(pos.liquid);
  const enough=last3.length>=2;
  const baseSrc=['Movimientos registrados','Cierres mensuales: '+last3.map(m=>monthName(m.ym)).join(', ')];
  const add=o=>{o.tag=KINDS[o.kind];o.ttl=TTL[o.kind]||45;o.period=o.period||ym;out.push(o)};

  /* 1 · Camino al próximo hito de patrimonio (predicción). */
  if(enough&&saving>0&&Number.isFinite(net)&&net>0){
   const goal=MILESTONES.find(g=>g>net);
   if(goal){
    const months=Math.ceil((goal-net)/saving);
    if(months>=1&&months<=600){
     const when=addMonths(ym,months);
     const series=(pos.series||[]).map(x=>num(x.net)).slice(-8);
     add({id:'camino-hito',improve:['Cada '+money(saving*0.1)+' adicionales al mes (10 % de tu ahorro actual) acortan el camino; usa la simulación de ahorro para medirlo.','Revisa en Categorías qué gastos variables puedes ajustar sin afectar lo esencial.'],kind:'prediccion',title:'Tu camino a '+big(goal)+'.',
      desc:'Si mantienes tu ahorro mensual actual, lo alcanzarías en '+monthName(when)+'.',
      metric:{label:'Patrimonio actual',value:big(net)},relevance:72,key:goal*1000+months,estimate:true,
      viz:{type:'path',data:series,goal:goal,from:net},page:'patrimony',
      indicators:[['Patrimonio neto',money(net)],['Siguiente hito',money(goal)],['Ahorro mensual promedio',money(saving)],['Meses estimados',String(months)]],
      method:'Faltante = hito − patrimonio neto actual. Meses = faltante ÷ ahorro mensual promedio (ingresos − egresos) de los últimos '+last3.length+' cierres.',
      assumptions:['Supone que el ahorro mensual se mantiene igual.','No incluye rendimientos, inflación ni gastos extraordinarios.'],
      source:baseSrc.concat(['Patrimonio neto de Intelligence']),
      ask:'Explícame cómo llegaste a estimar que alcanzaré '+big(goal)+' en '+monthName(when)+'.'});
    }
   }
  }

  /* 2 · Cómo cerrará el año/período (predicción). */
  if(enough&&Number.isFinite(net)){
   const m=Number(ym.slice(5,7)),left=m<12?12-m:12,end=m<12?ym.slice(0,4):String(Number(ym.slice(0,4))+1);
   const proj=net+saving*left;
   add({id:'cierre-anual',improve:['Aumentar el ahorro mensual mejora directamente esta proyección.','Registra tus ingresos extraordinarios cuando los recibas: la proyección actual no los anticipa.'],kind:'prediccion',title:m<12?'Tu próximo diciembre.':'Tu próximo año.',
    desc:'Tu patrimonio al cierre de '+end+' si mantienes el ritmo actual.',
    metric:{label:'Patrimonio proyectado',value:big(proj)},relevance:66,key:Math.round(proj/1000),estimate:true,
    viz:{type:'path',data:(pos.series||[]).map(x=>num(x.net)).slice(-8),goal:proj,from:net},page:'patrimony',
    indicators:[['Patrimonio actual',money(net)],['Ahorro mensual promedio',money(saving)],['Meses restantes',String(left)],['Proyección '+end,money(proj)]],
    method:'Proyección = patrimonio neto actual + ahorro mensual promedio × meses hasta diciembre de '+end+'.',
    assumptions:['Estimación lineal: no anticipa bonificaciones, impuestos ni compras grandes.','Resultado hipotético; no es un dato real.'],
    source:baseSrc.concat(['Patrimonio neto de Intelligence']),
    ask:'Explícame cómo calculaste mi patrimonio proyectado para diciembre de '+end+'.'});
  }

  /* 3 · Oportunidad: categorías variables que crecen frente a su promedio. */
  if(closed.length>=4){
   const latest=closed[closed.length-1],base=closed.slice(-4,-1),rows=[];
   for(const [cat,v] of Object.entries(latest.expenseBy||{})){
    if(FIXED.has(cat))continue;
    const b=avg(base.map(m=>num((m.expenseBy||{})[cat])));
    if(b>0&&num(v)>b*1.15&&num(v)-b>=500)rows.push({cat,excess:num(v)-b,now:num(v),base:b});
   }
   rows.sort((a,b)=>b.excess-a.excess);
   const potential=rows.reduce((t,r)=>t+r.excess,0);
   if(rows.length&&potential>=1000)add({id:'oportunidad-ahorro',improve:['Empieza por '+rows[0].cat+': es donde más se separó de su promedio ('+money(rows[0].excess)+').','Define un límite en Presupuesto para las categorías que crecieron.'],kind:'oportunidad',title:'Tu dinero puede hacer más.',
    desc:rows.slice(0,2).map(r=>r.cat).join(' y ')+' crecieron frente a su promedio reciente.',
    metric:{label:'Potencial de ahorro mensual',value:money(potential)},relevance:84,key:Math.round(potential/100),
    viz:{type:'bars',data:rows.slice(0,4).map(r=>({label:r.cat,a:r.base,b:r.now}))},page:'categories',
    indicators:rows.slice(0,5).map(r=>[r.cat,money(r.now)+' vs '+money(r.base)+' (prom.)']),
    method:'Para cada categoría variable (sin vivienda, deudas, impuestos, salud ni ahorro previsional): exceso = gasto de '+monthName(latest.ym)+' − promedio de los 3 cierres anteriores, solo si crece más de 15 % y al menos RD$500. Potencial = suma de excesos.',
    assumptions:['Supone que volver al promedio es posible; no distingue gastos puntuales justificados.'],
    source:['Gasto por categoría de los cierres mensuales'],
    ask:'¿En qué categorías puedo reducir gasto? Explícame el potencial de ahorro de '+money(potential)+'.'});
  }

  /* 4 · Dinero invisible: costo anual de suscripciones. */
  const subsMonthly=num(s.recurringMonthlyDop),subs=(s.recurring||[]).filter(r=>num(r.monthlyDop)>0);
  if(subsMonthly>0&&subs.length){
   const top=subs.slice().sort((a,b)=>num(b.monthlyDop)-num(a.monthlyDop)).slice(0,5);
   add({id:'invisible-suscripciones',improve:['Revisa en Suscripciones cuáles usas realmente; pausar la de mayor costo ('+top[0].name+') libera '+money(num(top[0].monthlyDop)*12)+' al año.'],kind:'invisible',title:'El dinero que no ves.',
    desc:'El impacto anual de tus '+subs.length+(subs.length===1?' suscripción activa.':' suscripciones activas.'),
    metric:{label:'Gastos recurrentes anuales',value:money(subsMonthly*12)},relevance:62,key:Math.round(subsMonthly),
    viz:{type:'ring',data:top.map(r=>num(r.monthlyDop))},page:'recurring',
    indicators:top.map(r=>[r.name,money(num(r.monthlyDop))+' / mes']),
    method:'Costo anual = costo mensual equivalente de todas las suscripciones activas × 12 (las anuales se prorratean por mes).',
    assumptions:['Supone que se mantienen activas todo el año con el mismo importe.'],
    source:['Suscripciones activas'],
    ask:'¿Qué suscripciones merecen una revisión? Explícame el costo anual de '+money(subsMonthly*12)+'.'});
  }

  /* 5 · Salud financiera: autonomía con fondos líquidos. */
  if(enough&&avgExp>0&&liquid>0){
   const months=liquid/avgExp;
   add({id:'salud-autonomia',improve:['Mantener o aumentar tus fondos líquidos y reducir el gasto mensual extiende esta autonomía.','Para dos meses más de autonomía necesitarías '+money(avgExp*2)+' adicionales.'],kind:'salud',title:'¿Cuánto tiempo puedes vivir sin trabajar?',
    desc:'Tu autonomía con el dinero disponible y tu gasto promedio.',
    metric:{label:'Autonomía estimada',value:months.toFixed(1)+' meses'},relevance:70,key:Math.round(months*10),
    viz:{type:'meter',data:[Math.min(1,months/12)],max:12},page:'accounts',
    indicators:[['Fondos líquidos',money(liquid)],['Gasto mensual promedio',money(avgExp)],['Cierres usados',String(last3.length)]],
    method:'Autonomía = fondos líquidos (cuentas) ÷ egreso mensual promedio de los últimos cierres.',
    assumptions:['Usa el gasto total, no solo el esencial.','No incluye ingresos futuros ni cobros pendientes.'],
    source:baseSrc.concat(['Saldos de cuentas']),
    ask:'Explícame mi autonomía financiera de '+months.toFixed(1)+' meses y cómo mejorarla.'});
  }

  /* 6 · Comportamiento: últimos cierres vs los anteriores. */
  const n=Math.min(3,Math.floor(closed.length/2));
  if(n>=2){
   const cur=closed.slice(-n),prev=closed.slice(-2*n,-n),a=avg(cur.map(m=>num(m.expense))),b=avg(prev.map(m=>num(m.expense)));
   const cats=new Set([...cur,...prev].flatMap(m=>Object.keys(m.expenseBy||{})));
   const rows=[...cats].map(c=>({c,d:avg(cur.map(m=>num((m.expenseBy||{})[c])))-avg(prev.map(m=>num((m.expenseBy||{})[c])))})).filter(x=>!FIXED.has(x.c)).sort((x,y)=>y.d-x.d);
   const pct=b>0?(a-b)/b*100:0,top=rows[0];
   if(b>0&&(Math.abs(pct)>=3||top&&top.d>=500)){
    add({id:'comportamiento-90',improve:['Si el cambio no era intencional, revisa la categoría que más creció en Movimientos.','Compara con el mes anterior en Egresos para confirmar si es un patrón o un gasto puntual.'],kind:'comportamiento',title:'¿En qué se está convirtiendo tu dinero?',
     desc:(pct>=0?'Tu gasto mensual subió ':'Tu gasto mensual bajó ')+Math.abs(pct).toFixed(1)+' %'+(top&&top.d>=500?'; '+top.c+' crece en silencio.':'.'),
     metric:{label:'Gasto mensual promedio',value:money(a)},relevance:68,key:Math.round(pct*10),
     viz:{type:'bars',data:[{label:'Antes',a:b,b:b},{label:'Ahora',a:a,b:a}],single:true},page:'expenses',
     indicators:[['Últimos '+n+' cierres',money(a)],[''+n+' cierres anteriores',money(b)],['Variación',(pct>=0?'+':'')+pct.toFixed(1)+' %']].concat(top&&top.d>=500?[[top.c+' (cambio mensual)',(top.d>=0?'+':'−')+money(Math.abs(top.d))]]:[]),
     method:'Compara el egreso mensual promedio de los últimos '+n+' cierres con el de los '+n+' anteriores. La categoría que más crece se elige entre las variables.',
     assumptions:['Un cambio temporal no es una tendencia permanente.'],
     source:['Cierres mensuales y gasto por categoría'],
     ask:'Explícame cómo ha cambiado mi comportamiento de gasto en los últimos '+n+' meses.'});
   }
  }

  /* 7 · Dinero futuro ya comprometido. */
  const commit=num(s.nextMonthObligations);
  if(commit>0&&avgInc>0){
   const pct=commit/avgInc*100;
   add({id:'invisible-comprometido',improve:['Un porcentaje alto reduce tu margen: adelantar o refinanciar compromisos caros libera ingreso futuro.','Consulta Compromisos y pagos para ver cuáles vencen primero.'],kind:'invisible',title:'Dinero que ya tiene dueño.',
    desc:'Compromisos del próximo mes frente a tus ingresos promedio.',
    metric:{label:'Comprometido el próximo mes',value:money(commit)},relevance:64,key:Math.round(pct),
    viz:{type:'meter',data:[Math.min(1,pct/100)],max:100,pct:true},page:'payments',
    indicators:[['Compromisos próximo mes',money(commit)],['Ingreso mensual promedio',money(avgInc)],['Porcentaje comprometido',pct.toFixed(1)+' %']],
    method:'Porcentaje = obligaciones conocidas del próximo mes (tarjetas, préstamos, suscripciones) ÷ ingreso mensual promedio de los últimos cierres.',
    assumptions:['Solo incluye compromisos ya registrados.'],
    source:['Compromisos y vencimientos','Cierres mensuales'],
    ask:'¿Cómo están mis compromisos del próximo mes? Explícame el '+pct.toFixed(1)+' % comprometido.'});
  }

  /* 8 · Dinero pendiente de recibir. */
  const rec=num(s.personal&&s.personal.receivableDop);
  if(rec>0)add({id:'invisible-por-cobrar',improve:['Da seguimiento a los pendientes en Entre personas para convertirlos en liquidez.'],kind:'invisible',title:'Dinero que viene en camino.',
   desc:'Lo que otras personas te deben y aún no has cobrado.',metric:{label:'Pendiente de recibir',value:money(rec)},relevance:50,key:Math.round(rec/100),
   viz:{type:'none'},page:'personal',indicators:[['Por cobrar',money(rec)]],
   method:'Suma de los préstamos entre personas que te deben, convertidos a RD$.',assumptions:['No garantiza la fecha de cobro.'],source:['Entre personas'],
   ask:'Explícame cuánto dinero tengo pendiente de recibir entre personas.'});

  /* 9 · Dependencia de una sola fuente de ingreso. */
  if(last3.length>=2){
   const by={};for(const m of last3)for(const [k,v] of Object.entries(m.incomeBy||{}))by[k]=(by[k]||0)+num(v);
   const tot=Object.values(by).reduce((t,v)=>t+v,0),top=Object.entries(by).sort((a,b)=>b[1]-a[1])[0];
   if(tot>0&&top&&top[1]/tot>=.75&&Object.keys(by).length>=1)add({id:'salud-dependencia',improve:['Registrar y desarrollar una segunda fuente reduce la dependencia; este indicador solo mide lo que ya registraste.'],kind:'salud',title:'¿Cuánto dependes de una sola fuente?',
    desc:top[0]+' aporta la mayor parte de lo que ingresa.',metric:{label:'Concentración de ingresos',value:(top[1]/tot*100).toFixed(0)+' %'},relevance:58,key:Math.round(top[1]/tot*100),
    viz:{type:'meter',data:[top[1]/tot],max:100,pct:true},page:'income',
    indicators:Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>[k,money(v/last3.length)+' / mes']),
    method:'Participación de la fuente principal en el ingreso acumulado de los últimos '+last3.length+' cierres.',assumptions:['Un solo origen no implica riesgo por sí mismo; indica menor diversificación.'],
    source:['Ingresos por origen'],ask:'Explícame mi dependencia de '+top[0]+' como fuente de ingresos.'});
  }

  /* 10 · Logros: nuevo máximo de patrimonio y mejor mes. */
  const ser=(pos.series||[]).filter(x=>Number.isFinite(num(x.net)));
  if(ser.length>=4){
   const last=num(ser[ser.length-1].net),prevMax=Math.max(...ser.slice(0,-1).map(x=>num(x.net))),before=num(ser[ser.length-2].net);
   if(last>prevMax&&last>before)add({id:'logro-patrimonio',improve:['Mantén el ritmo: revisa la proyección de tu próximo hito en Patrimonio.'],kind:'logro',title:'Estás construyendo algo grande.',
    desc:'Tu patrimonio neto marca un nuevo máximo.',metric:{label:'Nuevo máximo',value:big(last)},relevance:78,key:Math.round(last/1000),
    viz:{type:'path',data:ser.map(x=>num(x.net)).slice(-8)},page:'patrimony',
    indicators:[['Patrimonio neto',money(last)],['Máximo anterior',money(prevMax)],['Aumento',money(last-prevMax)]],
    method:'Se compara el patrimonio neto del último cierre con el máximo de los cierres anteriores.',assumptions:['Los cierres reconstruyen saldos históricos con los registros disponibles.'],
    source:['Patrimonio neto por cierre'],ask:'Explícame por qué mi patrimonio alcanzó un nuevo máximo.'});
  }
  if(closed.length>=4){
   const nets=closed.map(m=>({ym:m.ym,v:num(m.income)-num(m.expense)})),l=nets[nets.length-1],mx=Math.max(...nets.slice(0,-1).map(x=>x.v));
   if(l.v>mx&&l.v>0)add({id:'logro-mejor-mes',improve:['Identifica qué hizo distinto a ese mes (ingresos o gastos) para repetirlo.'],kind:'logro',title:'Tu mejor mes financiero.',
    desc:monthName(l.ym)+' fue tu mayor resultado entre los cierres registrados.',metric:{label:'Resultado neto',value:money(l.v)},relevance:74,key:Math.round(l.v/100),
    viz:{type:'bars',data:nets.slice(-6).map(x=>({label:x.ym.slice(5),a:x.v,b:x.v})),single:true},page:'income',
    indicators:[['Resultado de '+monthName(l.ym),money(l.v)],['Mejor mes anterior',money(mx)]],
    method:'Resultado neto = ingresos − egresos de cada cierre mensual; se compara el último con todos los anteriores.',assumptions:['Solo considera meses cerrados con movimientos.'],
    source:['Cierres mensuales'],ask:'Explícame por qué '+monthName(l.ym)+' fue mi mejor mes.'});
  }

  /* 11 · Simulación: ahorro adicional (hipotética; siempre con porcentaje editable). */
  if(enough&&avgInc>0){
   const base=simulate({avgInc,net},10);
   add({id:'simulacion-ahorro',improve:['Elige un porcentaje alcanzable y define un límite equivalente en Presupuesto.'],kind:'simulacion',title:'¿Qué pasaría si…?',
    desc:'…ahorraras un 10 % más de tus ingresos cada mes.',metric:{label:'Ahorro adicional en 12 meses',value:money(base.year1)},relevance:60,key:Math.round(avgInc/100),
    viz:{type:'path',data:[0,base.year1/2,base.year1],goal:base.year1,from:0},page:'budget',sim:{avgInc,net,pct:10},
    indicators:[['Ingreso mensual promedio',money(avgInc)],['Ahorro adicional por mes',money(base.monthly)],['En 12 meses',money(base.year1)],['En 5 años',money(base.year5)]],
    method:'Ahorro adicional = % elegido × ingreso mensual promedio. Acumulado = ahorro mensual × meses.',assumptions:['Escenario hipotético, no un dato real.','Sin rendimientos ni inflación.','No indica de dónde saldría ese ahorro.'],
    source:['Ingresos de los últimos cierres'],ask:'Simula conmigo qué pasaría si ahorrara un 10 % más de mis ingresos.'});
  }

  /* 12 · Wrapped disponible (reutiliza el motor Wrapped; no lo duplica). */
  for(const w of (extra.wrapped||[]).filter(x=>x.kind!=='day').slice(0,1))add({id:'wrapped-'+w.id,kind:'wrapped',title:w.title||'Tu resumen financiero',
   desc:'Tu resumen narrativo ya está listo.',metric:null,relevance:58,key:String(w.id).length,viz:{type:'none'},wrapped:{kind:w.kind,date:w.date},improve:[],
   indicators:[],method:'Resumen generado por viver Wrapped con tus movimientos del período.',assumptions:[],source:['viver Wrapped'],ask:'Cuéntame lo más importante de mi resumen financiero.'});

  return out;
 }

 function simulate(p,pct){
  const monthly=num(p.avgInc)*pct/100;
  return {monthly,year1:monthly*12,year5:monthly*60};
 }

 /* Ciclo de vida de una novedad según su estado persistido. Devuelve {status:'new'|'updated'|'current'|'expired', first, updated}. */
 function life(item,st,today){
  if(!st)return {status:'new',first:today,updated:today,key:item.key};
  const prev=num(st.key),cur=num(item.key),changed=prev!==cur&&Math.abs(cur-prev)/Math.max(Math.abs(prev),1)>=.05;
  const updated=changed?today:st.updated;
  const age=Math.round((Date.parse(today)-Date.parse(updated))/864e5);
  if(changed)return {status:'updated',first:st.first,updated,key:cur};
  return {status:age>item.ttl?'expired':'current',first:st.first,updated,key:st.key};
 }

 window.ViveNovedades=Object.freeze({build,simulate,life,money,big,KINDS,MILESTONES});
})();
