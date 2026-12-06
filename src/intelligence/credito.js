/* ============================================================================
   viver · INTELLIGENCE — Evolución crediticia y viver Estratega (solo Tarjetas).
   Local, determinista y sin red. Analiza EXCLUSIVAMENTE límites, categorías, antigüedad,
   posicionamiento entre entidades y el historial de negociaciones. No mira deuda, consumo,
   utilización, intereses, balances, préstamos ni cuentas (la fecha de apertura de otros
   productos solo se usa para medir la antigüedad de la relación bancaria).
   Fuentes y su nivel de confianza:
     registro    vigencias que viver guarda al editar una tarjeta (tarjeta.condiciones) → confirmado
     categoria   cambios de categoría tomados del registro de auditoría                    → confirmado
     manual      historial incorporado por el titular (confirmado o aproximado, lo declara él)
     declarado   aumentos de límite declarados en VIVE Score (anterior → nuevo, mes y año)
     apertura    el primer límite conocido se extiende hasta el mes de adquisición de la tarjeta → aproximado
     cierre      tarjeta cancelada: su límite deja de contar desde la fecha de cancelación
   DOP y USD se analizan por separado; «ALL» suma ambas convirtiendo US$ a RD$ con la tasa vigente de viver.
   Los límites compartidos cuentan una sola vez.
   No inventa historia, condiciones bancarias ni probabilidades de aprobación.
   ========================================================================== */
(function(root){
 'use strict';
 const CUR=['DOP','USD'];
 const SYM={DOP:'RD$',USD:'US$',ALL:'RD$'};
 const TIER_RANK={classic:1,gold:2,titanium:2,platinum:3,business:3,signature:4,world:4,black:5,worldelite:6,infinite:6,diamond:6,other:0};
 const TIER_NAME={classic:'Clásica',gold:'Gold',platinum:'Platinum',black:'Black',infinite:'Infinite',signature:'Signature',world:'World',worldelite:'World Elite',diamond:'Diamond',business:'Business',titanium:'Titanium',other:'Otra'};
 const PERIODS={'3m':3,'6m':6,'1y':12,'3y':36,'5y':60,all:null};
 const NEG_TYPES={incremento:'Incremento de límite',categoria:'Mejora de categoría',antiguedad:'Negociación por antigüedad',condiciones:'Condiciones de otra entidad',oferta:'Oferta recibida',otra:'Otra gestión'};
 const NEG_STATUS={pending:'Pendiente',approved:'Aprobada',partial:'Aprobada parcialmente',counter:'Contrapropuesta',rejected:'Rechazada',offer:'Oferta confirmada'};

 const isNum=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
 const num=x=>isNum(x)?Number(x):0;
 const cents=x=>Math.round(num(x)*100)/100;           /* precisión monetaria: siempre a centavos */
 const sum=a=>cents(a.reduce((s,x)=>s+Math.round(num(x)*100),0)/100);
 const day=s=>{const t=String(s||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(t))return t;if(/^\d{4}-\d{2}$/.test(t))return t+'-01';return ''};
 const ym=d=>String(d||'').slice(0,7);
 const monthsBetween=(a,b)=>{if(!a||!b)return null;const A=a.split('-').map(Number),B=b.split('-').map(Number);let m=(B[0]-A[0])*12+(B[1]-A[1]);if((B[2]||1)<(A[2]||1))m--;return Math.max(0,m)};
 const addMonths=(d,n)=>{const [y,m]=d.split('-').map(Number);const t=new Date(Date.UTC(y,m-1+n,1));return t.toISOString().slice(0,10)};
 const monthEnd=d=>{const [y,m]=d.split('-').map(Number);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
 const fmt=(v,cur)=>(SYM[cur]||'RD$')+Math.round(num(v)).toLocaleString('en-US');
 const pct=v=>(Math.round(v*10)/10).toLocaleString('es-DO',{maximumFractionDigits:1})+' %';
 const yearsTxt=m=>{if(m===null||m===undefined)return 'sin fecha';const y=Math.floor(m/12),r=m%12;return y?(y+(y===1?' año':' años')+(r?' y '+r+(r===1?' mes':' meses'):'')):(r+(r===1?' mes':' meses'))};
 const monthName=d=>{const M=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];const [y,m]=String(d).split('-');return (M[+m-1]||'')+' '+y};
 const tierRank=t=>TIER_RANK[t]??0;
 const tierName=t=>TIER_NAME[t]||'Sin categoría';

 /* ----------------------------------------------------------------------------
    1) LÍNEA DE TIEMPO POR TARJETA Y MONEDA
    ---------------------------------------------------------------------------- */
 function timeline(card,cur,ctx){
  const key='limit'+cur,today=ctx.today,pts=[];
  const rules=(ctx.rules||[]).filter(r=>r.subject===card.id&&r.valor&&isNum(r.valor[key])).sort((a,b)=>String(a.desde).localeCompare(String(b.desde)));
  rules.forEach((r,i)=>{
   const undated=!r.desde||r.desde<='2000-01-01';
   let date=day(r.desde);
   if(undated){
    /* primera vigencia sin fecha: el valor existía antes del primer cambio; se ubica en el mes de adquisición (aproximada) */
    const next=rules[i+1]&&day(rules[i+1].desde);date=day(card.acquiredOn)||day(card.opened)||next||today;
    if(next&&date>=next){const t=new Date(Date.parse(next+'T00:00:00Z')-86400000);date=t.toISOString().slice(0,10)}  /* «antes del» primer cambio */
   }
   pts.push({date,value:cents(r.valor[key]),source:undated?'aprox':'registro',confirmed:!undated});
  });
  for(const e of ctx.events||[]){
   if(e.cardId!==card.id||e.currency!==cur||!isNum(e.limit))continue;
   const d=day(e.date);if(!d||d>today)continue;
   pts.push({date:d,value:cents(e.limit),source:'manual',confirmed:e.status!=='approx',eventId:e.id,note:e.note||''});
  }
  for(const e of ctx.declared||[]){
   if(e.cardId!==card.id||e.currency!==cur)continue;
   const d=day(e.date);if(!d||d>today)continue;
   if(isNum(e.next)&&num(e.next)>0)pts.push({date:d,value:cents(e.next),source:'declarado',confirmed:true});
   if(isNum(e.prev)&&num(e.prev)>0){const t=new Date(Date.parse(d+'T00:00:00Z')-86400000).toISOString().slice(0,10);pts.push({date:t,value:cents(e.prev),source:'declarado',confirmed:true})}
  }
  if(!pts.length&&num(card[key])>0)pts.push({date:day(card.acquiredOn)||day(card.opened)||today,value:cents(card[key]),source:'aprox',confirmed:false});
  /* orden y deduplicación: mismo mes y mismo valor = un solo punto (gana la fuente confirmada) */
  const rank=p=>p.source==='registro'||p.source==='declarado'?0:p.confirmed?1:2;
  pts.sort((a,b)=>a.date.localeCompare(b.date)||rank(a)-rank(b));
  const out=[];
  for(const p of pts){
   const dup=out.find(q=>ym(q.date)===ym(p.date)&&q.value===p.value);
   if(dup){if(rank(p)<rank(dup))Object.assign(dup,p);continue}
   const same=out.find(q=>q.date===p.date);
   if(same){if(rank(p)<rank(same))Object.assign(same,p);continue}  /* misma fecha y distinto valor: prevalece la fuente más confiable */
   out.push({...p});
  }
  if(!out.length)return [];
  /* la tarjeta existe desde su adquisición: el primer límite conocido rige desde ese mes (aproximado) */
  const start=day(card.acquiredOn);
  if(start&&start<out[0].date)out.unshift({date:start,value:out[0].value,source:'apertura',confirmed:false});
  const closed=card.archived?day(card.closedOn):'';
  if(closed){
   const keep=out.filter(p=>p.date<closed);if(!keep.length)return [];
   keep.push({date:closed,value:0,source:'cierre',confirmed:true,closure:true});return keep;
  }
  /* el valor vigente de la ficha es la verdad actual */
  const curVal=cents(card[key]);
  if(out[out.length-1].value!==curVal&&curVal>0)out.push({date:today,value:curVal,source:'registro',confirmed:true,current:true});
  return out;
 }
 function valueAt(tl,d){let v=null;for(const p of tl){if(p.date<=d)v=p.value;else break}return v}
 function changesOf(tl){
  const ch=[];
  for(let i=1;i<tl.length;i++){const a=tl[i-1],b=tl[i];if(a.value===b.value||b.closure)continue;   /* la cancelación no es una reducción */
   ch.push({date:b.date,from:a.value,to:b.value,delta:cents(b.value-a.value),pct:a.value>0?(b.value-a.value)/a.value*100:null,up:b.value>a.value,confirmed:a.confirmed&&b.confirmed,source:b.source})}
  return ch;
 }

 /* ----------------------------------------------------------------------------
    2) MODELO COMPLETO
    ---------------------------------------------------------------------------- */
 function build(input){
  const today=day(input.today)||new Date().toISOString().slice(0,10);
  const ctx={today,rules:input.rules||[],events:(input.events||[]).filter(e=>e&&!e.deleted),declared:input.declared||[]};
  const fx=num(input.fx)>0?num(input.fx):0;
  const KS=fx?[...CUR,'ALL']:CUR.slice();
  const bankName=id=>((input.banks||[]).find(b=>b.id===id)||{}).name||'Entidad sin nombre';
  const cards=(input.cards||[]).filter(c=>c&&c.id&&!c.archived);
  /* tarjetas canceladas con fecha de cancelación: forman parte de la historia, no de la capacidad actual */
  const closedCards=(input.cards||[]).filter(c=>c&&c.id&&c.archived&&day(c.closedOn));
  const byId=new Map(cards.map(c=>[c.id,c]));
  /* límites compartidos: una tarjeta marcada como «comparte límite con» otra no suma capacidad propia */
  const sharedOf=c=>{const t=c.sharedWith&&byId.get(c.sharedWith);return t&&t.id!==c.id&&!(t.sharedWith===c.id&&t.id>c.id)?t.id:null};
  const tierHist=id=>(input.tierChanges||[]).filter(t=>t.cardId===id&&t.date).sort((a,b)=>a.date.localeCompare(b.date));
  const manualTier=id=>ctx.events.filter(e=>e.cardId===id&&e.tier&&day(e.date)).map(e=>({cardId:id,date:day(e.date),from:null,to:e.tier,source:'manual'}));

  /* línea combinada: RD$ + US$ convertidos a la tasa vigente */
  function combined(a,b){
   const ds=[...new Set([...(a||[]),...(b||[])].map(p=>p.date))].sort();
   return ds.map(d=>{const va=a?valueAt(a,d):null,vb=b?valueAt(b,d):null,src=[...(a||[]),...(b||[])].filter(p=>p.date===d);
    return {date:d,value:cents(num(va)+num(vb)*fx),source:src[0]?src[0].source:'registro',confirmed:src.every(p=>p.confirmed),closure:src.length>0&&src.every(p=>p.closure)}});
  }
  const modelOf=(c,closed)=>{
   const acquired=day(c.acquiredOn),start=acquired||day(c.opened)||today;
   const tenure=acquired?monthsBetween(acquired,closed?day(c.closedOn):today):null;
   const cur={};
   for(const k of KS){
    const tl=k==='ALL'?((cur.DOP||cur.USD)?combined(cur.DOP&&cur.DOP.timeline,cur.USD&&cur.USD.timeline):[]):timeline(c,k,ctx);
    if(!tl.length||(!closed&&tl.every(p=>p.value<=0)&&!(num(k==='ALL'?num(c.limitDOP)+num(c.limitUSD):c['limit'+k])>0))){cur[k]=null;continue}  /* sin línea en esa moneda */
    const ch=changesOf(tl),ups=ch.filter(x=>x.up),downs=ch.filter(x=>!x.up);
    const live=k==='ALL'?cents(num(c.limitDOP)+num(c.limitUSD)*fx):cents(c['limit'+k]);
    const initial=tl[0].value,current=closed?0:(live||tl[tl.length-1].value),max=Math.max(...tl.map(p=>p.value),current);
    const lastUp=ups.length?ups[ups.length-1].date:null;
    const span=monthsBetween(tl[0].date,today)||0;
    cur[k]={timeline:tl,changes:ch,initial,current,max,growth:cents(current-initial),growthPct:initial>0?(current-initial)/initial*100:null,multiple:initial>0?current/initial:null,
     increases:ups.length,decreases:downs.length,avgIncreasePct:ups.filter(u=>u.pct!==null).length?ups.filter(u=>u.pct!==null).reduce((s,u)=>s+u.pct,0)/ups.filter(u=>u.pct!==null).length:null,
     lastIncrease:lastUp,monthsSinceIncrease:lastUp?monthsBetween(lastUp,today):null,firstDate:tl[0].date,spanMonths:span,
     perYear:span>=6?ups.length/(span/12):null,
     /* el tramo de apertura es una extensión del primer límite conocido: no rebaja la evidencia de los cambios registrados */
     confirmed:tl.every(p=>p.confirmed||p.source==='apertura'),hasApprox:tl.some(p=>!p.confirmed&&p.source!=='apertura'),fromOpening:tl.some(p=>p.source==='apertura'),hasManual:tl.some(p=>p.source==='manual'),hasDeclared:tl.some(p=>p.source==='declarado')};
   }
   const th=[...tierHist(c.id),...manualTier(c.id)].sort((a,b)=>a.date.localeCompare(b.date));
   return {id:c.id,name:c.name||'Tarjeta',bankId:c.bankId||'',bank:bankName(c.bankId),tier:c.tier||'classic',tierRank:tierRank(c.tier),network:c.network||'',acquired,start,tenure,sharedWith:closed?null:sharedOf(c),cur,tierHistory:th,closed:!!closed,closedOn:closed?day(c.closedOn):null,past:!!c.past};
  };
  const cardModels=cards.map(c=>modelOf(c,false));
  const closedModels=closedCards.map(c=>modelOf(c,true));
  const history=[...cardModels,...closedModels];

  /* antigüedad de la relación bancaria: el producto más antiguo registrado en esa entidad */
  const relStart={};
  for(const p of input.relationships||[]){const d=day(p.date);if(!p.bankId||!d)continue;if(!relStart[p.bankId]||d<relStart[p.bankId])relStart[p.bankId]=d}
  for(const c of history)if(c.acquired&&(!relStart[c.bankId]||c.acquired<relStart[c.bankId]))relStart[c.bankId]=c.acquired;

  /* serie del portafolio por moneda (sin duplicar límites compartidos) */
  function portfolioAt(k,d,bankId){
   let t=0,known=0;
   for(const c of history){if(c.sharedWith||(bankId&&c.bankId!==bankId))continue;const m=c.cur[k];if(!m)continue;const v=valueAt(m.timeline,d);if(v!==null){t+=Math.round(v*100);known++}}
   return {value:cents(t/100),known};
  }
  const firstDate=(k,bankId)=>{const ds=history.filter(c=>!c.sharedWith&&c.cur[k]&&(!bankId||c.bankId===bankId)).map(c=>c.cur[k].firstDate);return ds.length?ds.sort()[0]:null};
  function series(k,period,bankId){
   const f=firstDate(k,bankId);if(!f)return [];
   const n=PERIODS[period];let from=n?addMonths(today,-n):f;if(from<f)from=f;
   const months=Math.max(1,monthsBetween(from.slice(0,7)+'-01',today.slice(0,7)+'-01')+1);
   const step=months>72?12:months>36?3:1,out=[];
   for(let i=0;i<months;i+=step){const m=addMonths(from.slice(0,7)+'-01',i);const d=i===0?from:m.slice(0,7)===today.slice(0,7)?today:monthEnd(m);out.push({date:d,...portfolioAt(k,d,bankId)})}  /* el primer punto es la fecha exacta de inicio */
   if(out[out.length-1].date!==today)out.push({date:today,...portfolioAt(k,today,bankId)});
   /* cada apertura, cambio de límite o cancelación entra en su fecha exacta (la rejilla mensual o anual no los desplaza) */
   const have=new Set(out.map(p=>p.date));
   for(const c of history){if(c.sharedWith||!c.cur[k]||(bankId&&c.bankId!==bankId))continue;
    for(const p of c.cur[k].timeline){if(p.date>from&&p.date<=today&&!have.has(p.date)){have.add(p.date);out.push({date:p.date,...portfolioAt(k,p.date,bankId)})}}}
   out.sort((a,b)=>a.date.localeCompare(b.date));
   return out;
  }
  /* desde cuándo el portafolio es comparable: antes de esa fecha existían tarjetas cuyo límite no está registrado */
  function completeFrom(k){
   let d=null;
   for(const c of history){if(c.sharedWith||!c.cur[k])continue;const known=c.cur[k].firstDate,exists=c.acquired||known;
    if(ym(exists)<ym(known)&&(!d||known>d))d=known}
   return d;
  }
  function periodGrowth(k,period){
   const s=series(k,period);if(s.length<2)return null;
   const a=s[0].value,b=s[s.length-1].value;
   const cf=completeFrom(k);
   return {from:s[0].date,to:s[s.length-1].date,start:a,end:b,delta:cents(b-a),pct:a>0?(b-a)/a*100:null,multiple:a>0?b/a:null,partial:!!cf&&s[0].date<cf,completeFrom:cf};
  }
  function monthlyAnnual(k){
   const now=portfolioAt(k,today).value,m1=portfolioAt(k,monthEnd(addMonths(today,-1))).value,y1=portfolioAt(k,addMonths(today,-12)).value;
   const f=firstDate(k),first=f?portfolioAt(k,f).value:0;
   return {current:now,monthly:cents(now-m1),annual:cents(now-y1),cumulative:cents(now-first),firstDate:f,first};
  }

  /* entidades */
  const bankIds=[...new Set(cardModels.map(c=>c.bankId))];
  const banks=bankIds.map(id=>{
   const cs=cardModels.filter(c=>c.bankId===id),rel=relStart[id]||null,tenure=rel?monthsBetween(rel,today):null;
   const per={};
   for(const k of KS){
    const own=cs.filter(c=>c.cur[k]&&!c.sharedWith);if(!own.length){per[k]=null;continue}
    const current=sum(own.map(c=>c.cur[k].current)),initial=sum(own.map(c=>c.cur[k].initial));
    const ups=own.flatMap(c=>c.cur[k].changes.filter(x=>x.up));
    const last=ups.map(u=>u.date).sort().pop()||null;
    const first=own.map(c=>c.cur[k].firstDate).sort()[0];
    const spanM=monthsBetween(first,today)||0;
    per[k]={current,initial,growth:cents(current-initial),growthPct:initial>0?(current-initial)/initial*100:null,increases:ups.length,lastIncrease:last,monthsSinceIncrease:last?monthsBetween(last,today):null,
     maxCard:Math.max(...own.map(c=>c.cur[k].current)),perYearOfRelationship:tenure&&tenure>=6?current/(tenure/12):null,observedMonths:spanM,
     confirmed:own.every(c=>c.cur[k].confirmed),firstDate:firstDate(k,id),startValue:(()=>{const f=firstDate(k,id);return f?portfolioAt(k,f,id).value:0})(),
     closedCards:closedModels.filter(c=>c.bankId===id&&c.cur[k]).length};
   }
   const top=cs.reduce((b,c)=>c.tierRank>b.tierRank?c:b,cs[0]);
   return {id,name:cs[0].bank,cards:cs.map(c=>c.id),cardCount:cs.length,relationshipStart:rel,tenure,topTier:top.tier,topTierRank:top.tierRank,per};
  });
  for(const k of KS){
   const tot=sum(banks.map(b=>b.per[k]?b.per[k].current:0)),gr=sum(banks.map(b=>b.per[k]?Math.max(0,b.per[k].growth):0));
   for(const b of banks)if(b.per[k]){b.per[k].share=tot>0?b.per[k].current/tot*100:0;b.per[k].growthShare=gr>0?Math.max(0,b.per[k].growth)/gr*100:null}
  }
  const ranking=k=>banks.filter(b=>b.per[k]).sort((a,b)=>b.per[k].current-a.per[k].current);
  /* entidades con las que ya no tienes tarjetas: forman parte de tu historia, no del ranking ni de las estrategias */
  const formerBanks=[...new Set(closedModels.map(c=>c.bankId))].filter(id=>!bankIds.includes(id)).map(id=>{
   const cs=closedModels.filter(c=>c.bankId===id),rel=relStart[id]||null,end=cs.map(c=>c.closedOn).sort().pop();
   const per={};
   for(const k of KS){const own=cs.filter(c=>c.cur[k]);if(!own.length){per[k]=null;continue}
    const f=firstDate(k,id),pts=series(k,'all',id),ups=own.flatMap(c=>c.cur[k].changes.filter(x=>x.up)),last=ups.map(u=>u.date).sort().pop()||null;
    per[k]={current:0,startValue:f?portfolioAt(k,f,id).value:0,firstDate:f,peak:pts.length?Math.max(...pts.map(p=>p.value)):0,increases:ups.length,lastIncrease:last,closedCards:own.length,share:0}}
   return {id,name:bankName(id)!=='Entidad sin nombre'?bankName(id):cs[0].bank,former:true,cards:[],cardCount:0,closedCount:cs.length,relationshipStart:rel,relationshipEnd:end,tenure:rel&&end?monthsBetween(rel,end):null,per};
  });

  /* hitos: aperturas, aumentos, reducciones, categorías */
  const milestones=[];
  for(const c of history){
   if(c.closed)milestones.push({date:c.closedOn,kind:'close',cardId:c.id,bank:c.bank,title:'Cancelación de '+c.name,detail:c.bank+' · su límite deja de contar',confirmed:true});
   if(c.acquired)milestones.push({date:c.acquired,kind:'open',cardId:c.id,bank:c.bank,title:'Apertura de '+c.name,detail:c.bank+' · '+tierName(c.tier),confirmed:true});
   for(const k of CUR){const m=c.cur[k];if(!m)continue;
    for(const x of m.changes)milestones.push({date:x.date,kind:x.up?'up':'down',cardId:c.id,bank:c.bank,currency:k,title:(x.up?'Aumento':'Reducción')+' de límite · '+c.name,detail:fmt(x.from,k)+' → '+fmt(x.to,k)+(x.pct!==null?' ('+(x.up?'+':'')+pct(x.pct)+')':''),confirmed:x.confirmed,delta:x.delta});
   }
   for(const t of c.tierHistory)milestones.push({date:t.date,kind:'tier',cardId:c.id,bank:c.bank,title:'Categoría · '+c.name,detail:(t.from?tierName(t.from)+' → ':'')+tierName(t.to),confirmed:t.source!=='manual'});
  }
  /* productos declarados en VIVE Score que ya no existen en viver (cancelados antes de usar la app): solo hitos, sin capacidad inventada */
  for(const x of input.declaredProducts||[]){
   const o=day(x.opened),cl=day(x.closed);
   if(o)milestones.push({date:o,kind:'open',bank:x.bank||'',title:'Apertura · '+(x.name||'producto declarado'),detail:'Declarado en VIVE Score',confirmed:false,declared:true});
   if(cl)milestones.push({date:cl,kind:'close',bank:x.bank||'',title:'Cancelación · '+(x.name||'producto declarado'),detail:'Declarado en VIVE Score',confirmed:false,declared:true});
  }
  milestones.sort((a,b)=>b.date.localeCompare(a.date));

  /* negociaciones */
  const negs=(input.negotiations||[]).filter(n=>n&&!n.deleted).map(n=>({...n,date:day(n.date)})).filter(n=>n.date).sort((a,b)=>b.date.localeCompare(a.date));
  const negStats=negotiationStats(negs,bankName);

  const coverage={cards:cardModels.length,withAcquired:cardModels.filter(c=>c.acquired).length,
   withHistory:cardModels.filter(c=>CUR.some(k=>c.cur[k]&&c.cur[k].timeline.length>1)).length,
   approxOnly:cardModels.filter(c=>CUR.some(k=>c.cur[k])&&CUR.every(k=>!c.cur[k]||c.cur[k].timeline.every(p=>!p.confirmed))).length,
   shared:cardModels.filter(c=>c.sharedWith).length};
  const model={today,fx,currencies:KS,closedCards:closedModels,history,formerBanks,cards:cardModels,banks,ranking,series,periodGrowth,completeFrom,monthlyAnnual,milestones,negotiations:negs,negStats,coverage,bankName,valueAt,portfolioAt};
  model.insights=insights(model);
  model.strategies=strategies(model);
  return model;
 }

 function negotiationStats(negs,bankName){
  const closed=negs.filter(n=>['approved','partial','rejected','counter'].includes(n.status));
  const ok=closed.filter(n=>n.status==='approved'||n.status==='partial');
  const byType={},byBank={};
  for(const n of closed){
   const t=byType[n.type||'otra']??={total:0,ok:0};t.total++;if(n.status==='approved'||n.status==='partial')t.ok++;
   const b=byBank[n.bankId]??={bankId:n.bankId,name:bankName(n.bankId),total:0,ok:0,rejected:0,lastRejected:null,lastApproved:null};b.total++;
   if(n.status==='approved'||n.status==='partial'){b.ok++;if(!b.lastApproved||n.date>b.lastApproved)b.lastApproved=n.date}
   if(n.status==='rejected'){b.rejected++;if(!b.lastRejected||n.date>b.lastRejected)b.lastRejected=n.date}
  }
  const ratio=closed.filter(n=>isNum(n.requestedLimit)&&num(n.requestedLimit)>0&&isNum(n.approvedLimit)&&(n.status==='approved'||n.status==='partial'));
  const best=Object.entries(byType).filter(([,v])=>v.total>=2).sort((a,b)=>b[1].ok/b[1].total-a[1].ok/a[1].total)[0];
  return {total:negs.length,pending:negs.filter(n=>n.status==='pending').length,closed:closed.length,approved:ok.length,rejected:closed.filter(n=>n.status==='rejected').length,
   rate:closed.length?ok.length/closed.length*100:null,
   avgObtained:ratio.length?ratio.reduce((s,n)=>s+num(n.approvedLimit)/num(n.requestedLimit),0)/ratio.length*100:null,
   byType,byBank,bestType:best?{type:best[0],label:NEG_TYPES[best[0]]||best[0],rate:best[1].ok/best[1].total*100,total:best[1].total}:null,
   followUps:negs.filter(n=>n.status==='pending'&&n.followUp).sort((a,b)=>String(a.followUp).localeCompare(String(b.followUp)))};
 }

 /* ----------------------------------------------------------------------------
    3) viver Intelligence · conclusiones (cada una con su evidencia)
    ---------------------------------------------------------------------------- */
 function evidenceOf(confirmed,n){return confirmed&&n>=2?'alta':confirmed||n>=2?'media':'baja'}
 function insights(M){
  const out=[];let curK=null;const add=x=>out.push({cur:curK,...x});
  for(const k of CUR){curK=k;
   const bs=M.banks.filter(b=>b.per[k]);if(!bs.length)continue;
   const cf=M.completeFrom(k),gAll=M.periodGrowth(k,'all');
   let g=gAll;
   if(gAll&&cf&&gAll.from<cf){const a=M.portfolioAt(k,cf).value,b=gAll.end;g=a>0?{from:cf,to:gAll.to,start:a,end:b,multiple:b/a}:null}
   if(g&&g.multiple&&g.multiple>=1.5&&monthsBetween(g.from,g.to)>=6){
    const span=monthsBetween(g.from,g.to);
    add({id:'mult-'+k,kind:'evolucion',tone:'good',title:`Tu capacidad crediticia en ${SYM[k]} se ha multiplicado por ${(Math.round(g.multiple*10)/10).toLocaleString('es-DO')} en ${yearsTxt(span)}`,
     body:`Pasó de ${fmt(g.start,k)} a ${fmt(g.end,k)} desde ${monthName(g.from)}, sin contar dos veces los límites compartidos${cf?'; se mide desde que todas tus tarjetas tienen límite registrado':''}.`,evidence:evidenceOf(bs.every(b=>b.per[k].confirmed),bs.length),score:70});
   }
   /* entidad joven con más capacidad que la relación antigua */
   const dated=bs.filter(b=>b.tenure!==null);
   for(const old of dated)for(const young of dated){
    if(old.id===young.id)continue;
    if(old.tenure-young.tenure>=12&&young.per[k].current>=old.per[k].current*1.2)
     add({id:`young-${k}-${young.id}-${old.id}`,group:`young-${young.id}-${old.id}`,kind:'posicion',tone:'warn',title:`${young.name}, con menos antigüedad, te otorga más capacidad que ${old.name}`,
      body:`${young.name}: ${fmt(young.per[k].current,k)} en ${yearsTxt(young.tenure)} de relación. ${old.name}: ${fmt(old.per[k].current,k)} en ${yearsTxt(old.tenure)}.`,evidence:evidenceOf(old.per[k].confirmed&&young.per[k].confirmed,2),score:85,bankId:old.id});
   }
   for(const b of bs){
    const p=b.per[k];
    if(p.monthsSinceIncrease!==null&&p.monthsSinceIncrease>=12)
     add({id:`stall-${k}-${b.id}`,group:'stall-'+b.id,kind:'temporal',tone:'warn',title:`Llevas ${p.monthsSinceIncrease} meses sin incrementos en ${b.name} (${SYM[k]})`,body:`Último aumento registrado: ${monthName(p.lastIncrease)}. Límite actual: ${fmt(p.current,k)}.`,evidence:evidenceOf(p.confirmed,p.increases),score:60+Math.min(20,p.monthsSinceIncrease-12),bankId:b.id});
    else if(p.lastIncrease===null&&b.tenure!==null&&b.tenure>=12&&p.observedMonths>=12)
     add({id:`noinc-${k}-${b.id}`,group:'noinc-'+b.id,kind:'temporal',tone:'warn',title:`No hay aumentos registrados en ${b.name} en ${yearsTxt(p.observedMonths)} de historial (${SYM[k]})`,body:`Si hubo aumentos que no están en viver, incorpóralos al historial para que el análisis sea exacto.`,evidence:'baja',score:45,bankId:b.id});
   }
   if(bs.length>=2){
    const top=bs.filter(b=>b.per[k].growthShare!==null).sort((a,b)=>b.per[k].growthShare-a.per[k].growthShare)[0];
    if(top&&top.per[k].growthShare>=50)add({id:'gconc-'+k,kind:'riesgo',tone:'info',title:`El ${Math.round(top.per[k].growthShare)} % de tu crecimiento crediticio en ${SYM[k]} proviene de ${top.name}`,body:`Tu trayectoria depende en buena parte de una sola relación bancaria.`,evidence:evidenceOf(top.per[k].confirmed,bs.length),score:55,bankId:top.id});
    const conc=M.ranking(k)[0];
    if(conc&&conc.per[k].share>=60)add({id:'conc-'+k,kind:'riesgo',tone:'info',title:`${conc.name} concentra el ${Math.round(conc.per[k].share)} % de tus límites en ${SYM[k]}`,body:`Si esa entidad redujera su línea, tu capacidad total se vería afectada en la misma proporción.`,evidence:'alta',score:50,bankId:conc.id});
    const dyn=bs.filter(b=>b.per[k].growthPct!==null&&b.per[k].observedMonths>=6&&b.per[k].growth>0).map(b=>({b,rate:b.per[k].growthPct/(b.per[k].observedMonths/12)})).sort((x,y)=>y.rate-x.rate)[0];
    if(dyn)add({id:'dyn-'+k,group:'dyn-'+dyn.b.id,kind:'posicion',tone:'good',title:`${dyn.b.name} presenta el mayor dinamismo crediticio de tu portafolio (${SYM[k]})`,body:`Crecimiento de ${pct(dyn.b.per[k].growthPct)} en ${yearsTxt(dyn.b.per[k].observedMonths)} de historial (${pct(dyn.rate)} anual).`,evidence:evidenceOf(dyn.b.per[k].confirmed,dyn.b.per[k].increases),score:50,bankId:dyn.b.id});
    const oldest=dated.slice().sort((a,b)=>b.tenure-a.tenure)[0];
    const recent=dated.filter(b=>oldest&&b.id!==oldest.id&&b.per[k].growthPct!==null);
    if(oldest&&oldest.per[k].growthPct!==null&&recent.length&&recent.every(b=>b.per[k].growthPct>oldest.per[k].growthPct+10))
     add({id:'oldslow-'+k,group:'oldslow',kind:'posicion',tone:'warn',title:`Tu relación bancaria más antigua (${oldest.name}) crece menos que tus relaciones recientes`,body:`${oldest.name}: ${pct(oldest.per[k].growthPct)} acumulado frente a ${recent.map(b=>b.name+' '+pct(b.per[k].growthPct)).join(', ')}.`,evidence:evidenceOf(oldest.per[k].confirmed,recent.length+1),score:65,bankId:oldest.id});
   }
  }
  curK=null;
  /* trayectoria que respalda una solicitud (sin garantizar resultados) */
  for(const c of M.cards){const m=c.cur.DOP||c.cur.USD;const k=c.cur.DOP?'DOP':'USD';if(!m||c.sharedWith)continue;
   if(m.increases>=2&&(m.monthsSinceIncrease===null||m.monthsSinceIncrease>=6))
    add({id:'support-'+c.id,kind:'oportunidad',tone:'good',title:`Tu evolución en ${c.name} podría respaldar una solicitud de aumento`,body:`${m.increases} aumentos registrados (${fmt(m.initial,k)} → ${fmt(m.current,k)}); el último hace ${m.monthsSinceIncrease} meses. No garantiza la aprobación.`,evidence:evidenceOf(m.confirmed,m.increases),score:58,bankId:c.bankId});
  }
  /* calidad de los datos: reconocer lo que falta */
  const cv=M.coverage;
  if(cv.cards&&cv.withAcquired<cv.cards)add({id:'data-acq',kind:'datos',tone:'info',title:`${cv.cards-cv.withAcquired} de ${cv.cards} tarjetas no tienen mes de adquisición`,body:'Sin esa fecha no es posible medir su antigüedad ni compararla con otras entidades.',evidence:'alta',score:30});
  if(cv.cards&&cv.withHistory===0&&!M.history.some(c=>c.closed&&CUR.some(k=>c.cur[k]&&c.cur[k].changes.length)))add({id:'data-hist',kind:'datos',tone:'info',title:'Aún no hay cambios de límite registrados',body:'viver guarda cada cambio de límite desde ahora. Puedes incorporar aumentos anteriores como historial manual.',evidence:'alta',score:28});
  return mergeCurrencies(out).sort((a,b)=>b.score-a.score);
 }
 /* memoria: la misma conclusión en RD$ y US$ se comunica una sola vez (la segunda moneda se añade como detalle) */
 function mergeCurrencies(list){
  const seen=new Set(),by=new Map(),out=[];
  for(const x of list){
   if(seen.has(x.id))continue;seen.add(x.id);
   const g=x.group&&by.get(x.group);
   if(g){if(x.body!==g.body)g.body+=` En ${SYM[x.cur]||''}: ${x.body}`;g.title=g.title.replace(/\((RD\$|US\$)\)$/,'(RD$ y US$)').replace(' en RD$ ',' en RD$ y US$ ');if(g.cards&&x.cards)g.cards.push(...x.cards.map(c=>(SYM[x.cur]||'')+' · '+c));g.score=Math.max(g.score,x.score);continue}
   if(x.group)by.set(x.group,x);out.push(x);
  }
  return out;
 }

 /* ----------------------------------------------------------------------------
    4) viver Estratega · motor de estrategia
    ---------------------------------------------------------------------------- */
 const priorityOf=s=>s>=75?'alta':s>=55?'media':'baja';
 function timingFor(M,bankId,base){
  const st=M.negStats.byBank[bankId],pend=M.negotiations.find(n=>n.bankId===bankId&&n.status==='pending');
  if(pend)return {when:'Después de cerrar la solicitud pendiente',why:`Tienes una gestión pendiente con esta entidad desde ${monthName(pend.date)}${pend.followUp?' (seguimiento '+pend.followUp+')':''}. Abrir otra en paralelo debilita la conversación.`,ready:false};
  if(st&&st.lastRejected&&monthsBetween(st.lastRejected,M.today)<6){const d=addMonths(st.lastRejected,6);return {when:'A partir de '+monthName(d),why:`Registraste un rechazo en ${monthName(st.lastRejected)}. viver sugiere, como criterio prudente, esperar seis meses y llegar con un argumento nuevo.`,ready:false}}
  return {when:'Ahora es un momento razonable',why:base||'No hay solicitudes pendientes ni rechazos recientes registrados con esta entidad.',ready:true};
 }
 function strategies(M){
  const out=[];
  const add=s=>{s.priority=priorityOf(s.score);out.push(s)};
  for(const k of CUR){
   const bs=M.banks.filter(b=>b.per[k]);if(!bs.length)continue;
   const best=bs.slice().sort((a,b)=>b.per[k].current-a.per[k].current)[0];
   for(const b of bs){
    const p=b.per[k];
    /* Negociación por antigüedad + condiciones de otra entidad */
    const peers=bs.filter(o=>o.id!==b.id&&o.per[k].current>p.current*1.2);
    const peer=peers.sort((x,y)=>y.per[k].current-x.per[k].current)[0];
    if(peer&&b.tenure!==null){
     const older=peer.tenure===null||b.tenure>peer.tenure;
     const cards=[`${yearsTxt(b.tenure)} de relación con ${b.name}${older?' — más que con '+peer.name:''}.`,
      `${peer.name} te otorga ${fmt(peer.per[k].current,k)}${peer.tenure!==null?' con '+yearsTxt(peer.tenure)+' de relación':''}.`];
     if(p.increases)cards.push(`${p.increases} aumento${p.increases>1?'s':''} registrado${p.increases>1?'s':''} con ${b.name}: tu trayectoria con la entidad es verificable.`);
     if(peer.topTierRank>b.topTierRank)cards.push(`${peer.name} te asignó categoría ${tierName(peer.topTier)}; tu mejor tarjeta en ${b.name} es ${tierName(b.topTier)}.`);
     const tm=timingFor(M,b.id);
     const ev=evidenceOf(p.confirmed&&peer.per[k].confirmed,(older?1:0)+1+(p.increases?1:0));
     const st=M.negStats.byBank[b.id];
     add({id:`ant-${k}-${b.id}`,type:older?'antiguedad':'condiciones',typeLabel:older?'Negociación por antigüedad bancaria':'Negociación por condiciones de otra entidad',
      bankId:b.id,entity:b.name,currency:k,
      situation:older?`${b.name} te otorga ${fmt(p.current,k)} pese a ${yearsTxt(b.tenure)} de relación, mientras ${peer.name} te otorga ${fmt(peer.per[k].current,k)}${peer.tenure!==null?' con '+yearsTxt(peer.tenure):''}.`:`${b.name} te otorga ${fmt(p.current,k)}; ${peer.name} ya te otorga ${fmt(peer.per[k].current,k)}.`,
      opportunity:older?`Usar tu antigüedad y las condiciones que ya obtuviste en ${peer.name} para pedir a ${b.name} una revisión de límite${peer.topTierRank>b.topTierRank?' y de categoría':''}.`:`Usar las condiciones que ya obtuviste en ${peer.name} como referencia para pedir a ${b.name} una revisión de límite${peer.topTierRank>b.topTierRank?' y de categoría':''}.`,
      cards,
      move:`Solicita a tu ejecutivo de ${b.name} una revisión formal de tu línea en ${SYM[k]}: presenta ${older?'tu antigüedad, ':''}tu historial con la entidad y el límite vigente en ${peer.name} como referencia (solo la información que quieras compartir).`,
      timing:tm.when,timingWhy:tm.why,
      target:`Acercar el límite a ${fmt(peer.per[k].current,k)} (referencia real de ${peer.name}).`,targetValue:peer.per[k].current,
      alternatives:[`Si ofrecen menos: acepta una mejora parcial y pacta por escrito una revisión en seis meses.`,
       peer.topTierRank>b.topTierRank?`Si no pueden mover el límite: pide migrar a una categoría superior (${tierName(peer.topTier)} o equivalente).`:`Si no pueden mover el límite: pregunta qué condiciones internas te acercarían a ese monto.`,
       `Si lo rechazan: registra el resultado; tu relación con ${peer.name} sigue siendo tu mejor posición en ${SYM[k]}.`],
      evidence:ev,evidenceWhy:ev==='alta'?'Límites y antigüedad confirmados en tus registros.':'Parte del historial es aproximado o manual.',
      score:60+Math.min(20,Math.round((peer.per[k].current/p.current-1)*20))+(older?8:0)+(tm.ready?5:-15)+(st&&st.ok?3:0)-(st&&st.rejected?5:0),
      facts:{current:p.current,peer:peer.name,peerLimit:peer.per[k].current,tenure:b.tenure,peerTenure:peer.tenure}});
    }
    /* Períodos prolongados sin incrementos */
    const since=p.monthsSinceIncrease!==null?p.monthsSinceIncrease:(p.observedMonths>=12?p.observedMonths:null);
    if(since!==null&&since>=12&&!peer){
     const own=M.cards.filter(c=>c.bankId===b.id&&c.cur[k]&&c.cur[k].avgIncreasePct!==null).map(c=>c.cur[k].avgIncreasePct);
     const avg=own.length?own.reduce((s,x)=>s+x,0)/own.length:null;
     const tm=timingFor(M,b.id,`Han pasado ${since} meses desde tu último aumento registrado.`);
     add({id:`stall-${k}-${b.id}`,type:'incremento',typeLabel:'Negociación ante período prolongado sin incrementos',bankId:b.id,entity:b.name,currency:k,
      situation:`${p.lastIncrease?'Tu último aumento en '+b.name+' fue en '+monthName(p.lastIncrease):'No hay aumentos registrados en '+b.name}; han pasado ${since} meses.`,
      opportunity:`Solicitar una revisión periódica del límite en ${SYM[k]}.`,
      cards:[b.tenure!==null?`${yearsTxt(b.tenure)} de relación con la entidad.`:'Relación vigente con la entidad.',p.increases?`Historial de ${p.increases} aumento${p.increases>1?'s':''} (promedio ${avg!==null?pct(avg):'sin dato'}).`:'Sin reducciones de límite registradas.',b.id===best.id?`Es tu entidad con mayor capacidad en ${SYM[k]}.`:`Tu mejor referencia en ${SYM[k]} es ${best.name} (${fmt(best.per[k].current,k)}).`],
      move:`Pide una revisión de límite indicando el tiempo transcurrido desde el último ajuste y tu antigüedad.`,
      timing:tm.when,timingWhy:tm.why,
      target:avg!==null?`Un ajuste en línea con tu historial: alrededor de ${fmt(p.maxCard*(1+avg/100),k)} en tu tarjeta principal (+${pct(avg)}, tu promedio real).`:'Un ajuste moderado; no hay historial suficiente para cuantificarlo con evidencia.',targetValue:avg!==null?cents(p.maxCard*(1+avg/100)):null,
      alternatives:['Si la respuesta es «aún no»: pregunta cuándo es la próxima revisión y anótala como seguimiento.','Si lo rechazan: espera seis meses y vuelve con un argumento nuevo (por ejemplo, una mejora obtenida en otra entidad).'],
      evidence:evidenceOf(p.confirmed,p.increases),evidenceWhy:p.lastIncrease?'Basado en tus aumentos registrados.':'No hay aumentos registrados: la evidencia es limitada.',
      score:50+Math.min(20,since-12)+(tm.ready?5:-15)});
    }
   }
   /* Diversificación de relaciones (sin promover más crédito: reducir dependencia) */
   const conc=bs.length>=2?M.ranking(k)[0]:null;
   if(conc&&conc.per[k].share>=75){
    const second=M.ranking(k)[1];
    add({id:'div-'+k,type:'diversificacion',typeLabel:'Diversificación de relaciones bancarias',bankId:second.id,entity:second.name,currency:k,
     situation:`${conc.name} concentra el ${Math.round(conc.per[k].share)} % de tu capacidad en ${SYM[k]}.`,opportunity:`Fortalecer tu segunda relación (${second.name}) para depender menos de una sola entidad, sin abrir productos que no necesitas.`,
     cards:[`${second.name}: ${fmt(second.per[k].current,k)}${second.tenure!==null?' · '+yearsTxt(second.tenure)+' de relación':''}.`,`Tu posición en ${conc.name} (${fmt(conc.per[k].current,k)}) es una referencia real.`],
     move:`Cuando tengas una necesidad concreta, prioriza la revisión de tu línea en ${second.name} antes de buscar una entidad nueva.`,timing:timingFor(M,second.id).when,timingWhy:timingFor(M,second.id).why,
     target:'Reducir la concentración por debajo del 60 % sin aumentar tu capacidad total más de lo que necesitas.',targetValue:null,
     alternatives:['Si no necesitas más capacidad, la mejor estrategia es no hacer nada: la concentración solo es un riesgo si esa entidad reduce tu línea.'],
     evidence:'alta',evidenceWhy:'Calculado con tus límites vigentes.',score:52});
   }
  }
  /* Migración de categoría */
  const allBanks=M.banks;const topTier=allBanks.reduce((m,b)=>Math.max(m,b.topTierRank),0);
  for(const b of allBanks){
   const better=allBanks.filter(o=>o.id!==b.id&&o.topTierRank>b.topTierRank).sort((x,y)=>y.topTierRank-x.topTierRank)[0];
   if(!better||out.some(s=>s.bankId===b.id&&(s.type==='antiguedad'||s.type==='condiciones')&&s.cards.some(c=>c.includes('categoría'))))continue;  /* ya se negocia la categoría en esa estrategia */
   const tm=timingFor(M,b.id);
   add({id:'tier-'+b.id,type:'categoria',typeLabel:'Migración a una categoría superior',bankId:b.id,entity:b.name,currency:null,
    situation:`Tu mejor tarjeta en ${b.name} es ${tierName(b.topTier)}; ${better.name} ya te asignó ${tierName(better.topTier)}.`,
    opportunity:`Solicitar a ${b.name} la migración a una categoría equivalente a la que ya tienes en otra entidad.`,
    cards:[b.tenure!==null?`${yearsTxt(b.tenure)} de relación con ${b.name}.`:'Relación vigente con la entidad.',`Categoría ${tierName(better.topTier)} vigente en ${better.name}.`],
    move:`Pide la evaluación para migrar a ${tierName(better.topTier)} (o la categoría equivalente de ${b.name}) conservando tu antigüedad.`,timing:tm.when,timingWhy:tm.why,
    target:`Categoría ${tierName(better.topTier)} o equivalente.`,targetValue:null,
    alternatives:['Si la categoría superior tiene anualidad mayor, compara beneficios antes de aceptar: una categoría más alta solo conviene si la vas a aprovechar.','Si lo rechazan: pregunta qué requisitos faltan y regístralo.'],
    evidence:'media',evidenceWhy:'Categorías tomadas de tus fichas de tarjeta.',score:55+(better.topTierRank-b.topTierRank)*4+(tm.ready?0:-15)});
  }
  /* Aprovechar ofertas confirmadas */
  for(const n of M.negotiations.filter(x=>x.status==='offer'&&monthsBetween(x.date,M.today)<=6)){
   const others=M.banks.filter(b=>b.id!==n.bankId);if(!others.length)continue;
   const k=n.currency||'DOP',target=others.filter(b=>b.per[k]).sort((a,b)=>(b.tenure||0)-(a.tenure||0))[0];if(!target)continue;
   add({id:'offer-'+n.id,type:'oferta',typeLabel:'Aprovechamiento de una oferta confirmada',bankId:target.id,entity:target.name,currency:k,
    situation:`${M.bankName(n.bankId)} te confirmó una oferta${isNum(n.approvedLimit)?' de '+fmt(n.approvedLimit,k):''}${n.tierObtained?' ('+tierName(n.tierObtained)+')':''} en ${monthName(n.date)}.`,
    opportunity:`Usar esa oferta como referencia frente a ${target.name}, tu relación más antigua.`,
    cards:[`Oferta confirmada y registrada en tu historial de negociaciones.`,target.tenure!==null?`${yearsTxt(target.tenure)} de relación con ${target.name}.`:'Relación vigente.'],
    move:`Comenta a ${target.name} que recibiste una oferta concreta y pregunta si pueden igualar o mejorar sus condiciones.`,timing:'Mientras la oferta siga vigente',timingWhy:'Una oferta tiene valor de negociación solo mientras puedas aceptarla.',
    target:isNum(n.approvedLimit)?`Igualar ${fmt(n.approvedLimit,k)}.`:'Igualar las condiciones ofrecidas.',targetValue:isNum(n.approvedLimit)?num(n.approvedLimit):null,
    alternatives:['Si no igualan: decide con calma si la oferta realmente te conviene; aceptar crédito que no necesitas no mejora tu posición.'],
    evidence:'alta',evidenceWhy:'Oferta registrada por ti como confirmada.',score:72});
  }
  /* Aprendizaje de tu historial: lo que mejor te ha funcionado */
  const bt=M.negStats.bestType;
  for(const s of out)if(bt&&s.type===bt.type){s.score+=6;s.cards.push(`Tus gestiones de tipo «${bt.label.toLowerCase()}» han tenido éxito en el ${Math.round(bt.rate)} % de los casos (${bt.total} registradas).`)}
  for(const s of out)s.priority=priorityOf(s.score);
  const seen=new Set(),by=new Map(),res=[];
  for(const s of out){if(seen.has(s.id))continue;seen.add(s.id);const key=s.type+'|'+s.bankId,g=by.get(key);
   if(g&&g.currency!==s.currency&&s.currency){g.currencies=[...(g.currencies||[g.currency]),s.currency];g.cards.push(`En ${SYM[s.currency]}: ${s.situation}`);g.target+=` En ${SYM[s.currency]}: ${s.target}`;continue}
   by.set(key,s);res.push(s)}
  return res.sort((a,b)=>b.score-a.score);
 }

 /* ----------------------------------------------------------------------------
    5) Simulador (escenarios hipotéticos — nunca aprobaciones)
    ---------------------------------------------------------------------------- */
 function simulate(M,q){
  const k=CUR.includes(q.currency)?q.currency:'DOP',b=M.banks.find(x=>x.id===q.bankId);
  if(!b||!b.per[k])return {error:'Elige una entidad con tarjetas en '+SYM[k]+'.'};
  const p=b.per[k],target=isNum(q.limit)&&num(q.limit)>0?cents(q.limit):null,tierT=q.tier&&TIER_RANK[q.tier]!==undefined?q.tier:'';
  const total=M.portfolioAt(k,M.today).value;
  const others=M.banks.filter(o=>o.id!==b.id&&o.per[k]);
  const bestPeer=others.slice().sort((x,y)=>y.per[k].current-x.per[k].current)[0]||null;
  const real=[
   `Límite vigente en ${b.name}: ${fmt(p.current,k)}.`,
   b.tenure!==null?`Antigüedad con ${b.name}: ${yearsTxt(b.tenure)}.`:`La antigüedad con ${b.name} no está registrada.`,
   `Aumentos registrados con ${b.name}: ${p.increases}${p.lastIncrease?' (último en '+monthName(p.lastIncrease)+')':''}.`,
   `Capacidad total en ${SYM[k]}: ${fmt(total,k)}.`];
  if(bestPeer)real.push(`Mejor referencia en otra entidad: ${bestPeer.name}, ${fmt(bestPeer.per[k].current,k)}${bestPeer.tenure!==null?' con '+yearsTxt(bestPeer.tenure):''}.`);
  const pros=[],cons=[];
  if(b.tenure!==null&&bestPeer&&bestPeer.tenure!==null&&b.tenure>bestPeer.tenure)pros.push(`Tienes más antigüedad con ${b.name} que con ${bestPeer.name}.`);
  if(bestPeer&&bestPeer.per[k].current>p.current)pros.push(`${bestPeer.name} ya te otorga ${fmt(bestPeer.per[k].current,k)}: es una referencia verificable.`);
  if(p.increases)pros.push(`Tu historial con ${b.name} incluye ${p.increases} aumento${p.increases>1?'s':''}.`);
  if(p.monthsSinceIncrease!==null&&p.monthsSinceIncrease>=12)pros.push(`Han pasado ${p.monthsSinceIncrease} meses desde tu último aumento.`);
  const st=M.negStats.byBank[b.id];
  if(st&&st.ok)pros.push(`${st.ok} gestión${st.ok>1?'es':''} aprobada${st.ok>1?'s':''} antes con esta entidad.`);
  if(st&&st.lastRejected&&monthsBetween(st.lastRejected,M.today)<6)cons.push(`Registraste un rechazo reciente (${monthName(st.lastRejected)}).`);
  if(b.tenure===null)cons.push('Sin mes de adquisición no puedes argumentar antigüedad con precisión.');
  let scenario=null;
  if(target){
   const ratio=target/p.current,newTotal=cents(total-p.current+target);
   const rankNow=M.ranking(k).findIndex(x=>x.id===b.id)+1;
   const rankAfter=[...others.map(o=>o.per[k].current),target].sort((x,y)=>y-x).indexOf(target)+1;
   const peakEver=Math.max(...M.banks.filter(o=>o.per[k]).map(o=>o.per[k].current));
   if(target>peakEver)cons.push(`El monto supera el mayor límite que te ha otorgado cualquier entidad (${fmt(peakEver,k)}): no hay una referencia propia que lo respalde.`);
   const ownAvg=M.cards.filter(c=>c.bankId===b.id&&c.cur[k]&&c.cur[k].avgIncreasePct!==null).map(c=>c.cur[k].avgIncreasePct);
   const avg=ownAvg.length?ownAvg.reduce((s,x)=>s+x,0)/ownAvg.length:null;
   if(avg!==null&&(ratio-1)*100>avg*2)cons.push(`Pides +${pct((ratio-1)*100)}; tus aumentos con esta entidad han promediado +${pct(avg)}.`);
   scenario={target,ratio,deltaBank:cents(target-p.current),newTotal,shareAfter:newTotal>0?target/newTotal*100:0,shareNow:p.share,rankNow,rankAfter,
    multipleAfter:(()=>{const f=M.monthlyAnnual(k).first;return f>0?newTotal/f:null})()};
  }
  if(tierT){
   const peerTier=M.banks.filter(o=>o.id!==b.id).sort((x,y)=>y.topTierRank-x.topTierRank)[0];
   if(peerTier&&peerTier.topTierRank>=tierRank(tierT))pros.push(`Ya tienes categoría ${tierName(peerTier.topTier)} en ${peerTier.name}.`);
   else cons.push(`Ninguna entidad te ha asignado todavía una categoría ${tierName(tierT)} o equivalente.`);
   if(tierRank(tierT)<=b.topTierRank)cons.push(`Ya tienes ${tierName(b.topTier)} en ${b.name}: no sería una mejora de categoría.`);
  }
  const alternatives=[];
  if(bestPeer&&bestPeer.per[k].current>p.current)alternatives.push(`Si ${b.name} rechaza: tu mejor posición sigue siendo ${bestPeer.name} (${fmt(bestPeer.per[k].current,k)}); no necesitas cambiar nada si tu capacidad actual cubre tus necesidades.`);
  else alternatives.push(`Si ${b.name} rechaza: conservas tu línea actual de ${fmt(p.current,k)}, que ya es tu mayor referencia; registra la respuesta y vuelve con un argumento nuevo más adelante.`);
  alternatives.push('Si hacen una contrapropuesta: acepta solo si responde a una necesidad real y pide por escrito la fecha de la próxima revisión.');
  if(target&&bestPeer&&target>bestPeer.per[k].current)alternatives.push(`Plantea un monto intermedio anclado en tu referencia real: ${fmt(bestPeer.per[k].current,k)}.`);
  /* ¿con qué entidad tendría mejores argumentos? */
  const leverage=M.banks.filter(o=>o.per[k]).map(o=>{const s=M.negStats.byBank[o.id];const gap=bestPeer&&o.id!==(M.ranking(k)[0]||{}).id?M.ranking(k)[0].per[k].current/o.per[k].current:1;
   const score=(o.tenure||0)/12*6+Math.min(40,(gap-1)*40)+Math.min(20,(o.per[k].monthsSinceIncrease||0)/2)+(s?s.ok*4-s.rejected*6:0);return {id:o.id,name:o.name,score:Math.round(score)}}).sort((a,b)=>b.score-a.score);
  return {currency:k,bank:b.name,bankId:b.id,real,pros,cons,scenario,tier:tierT,alternatives,leverage,disclaimer:'Escenario hipotético basado en tus datos. No es una aprobación ni una probabilidad: la decisión es de cada entidad.'};
 }

 /* Borradores de comunicación: solo hechos verificables del titular */
 function drafts(M,sim,opts){
  if(!sim||sim.error)return null;
  const k=sim.currency,b=M.banks.find(x=>x.id===sim.bankId),p=b.per[k];
  const wantLimit=sim.scenario?fmt(sim.scenario.target,k):null,wantTier=sim.tier?tierName(sim.tier):null;
  const ask=[wantLimit?`una revisión de mi límite en ${SYM[k]} hasta ${wantLimit}`:'',wantTier?`la evaluación para migrar a categoría ${wantTier}`:''].filter(Boolean).join(' y ')||`una revisión de mi línea de crédito en ${SYM[k]}`;
  const facts=[];
  if(b.tenure!==null)facts.push(`mantengo una relación de ${yearsTxt(b.tenure)} con ${b.name}`);
  if(p.increases)facts.push(`he recibido ${p.increases} aumento${p.increases>1?'s':''} de límite con ustedes${p.lastIncrease?', el último en '+monthName(p.lastIncrease):''}`);
  const peer=M.banks.filter(o=>o.id!==b.id&&o.per[k]).sort((x,y)=>y.per[k].current-x.per[k].current)[0];
  const usePeer=opts&&opts.mentionPeer&&peer&&peer.per[k].current>p.current;
  if(usePeer)facts.push(`otra entidad financiera me ha otorgado un límite de ${fmt(peer.per[k].current,k)}`);
  const factsTxt=facts.length?facts.join('; ')+'.':'';
  const email=`Asunto: Solicitud de revisión de mi tarjeta de crédito\n\nBuen día,\n\nMe gustaría solicitar ${ask}.\n\n${factsTxt?'Como referencia, '+factsTxt+'\n\n':''}Mi límite vigente con ${b.name} es de ${fmt(p.current,k)}. Agradezco que evalúen la solicitud y me indiquen si requieren alguna documentación adicional.\n\nQuedo atento(a) a su respuesta.\n\nSaludos cordiales,`;
  const chat=`Hola, ¿cómo estás? Quisiera solicitar ${ask}. ${factsTxt?factsTxt.charAt(0).toUpperCase()+factsTxt.slice(1)+' ':''}Mi límite actual es ${fmt(p.current,k)}. ¿Me ayudas a evaluarlo? Gracias.`;
  const args=[...sim.pros];
  return {email,chat,args,note:'Revisa y ajusta el texto antes de enviarlo. viver no envía nada ni comparte tus datos.'};
 }

 const api={build,simulate,drafts,timeline,changesOf,valueAt,TIER_RANK,TIER_NAME,PERIODS,NEG_TYPES,NEG_STATUS,tierName,fmt,monthName,yearsTxt,cents,sum,monthsBetween};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ViveCredito=api;
})(typeof window!=='undefined'?window:globalThis);
