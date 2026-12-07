/* viver · Centro estratégico — la cápsula del dock muestra UNA sola información: la de mayor relevancia, urgencia e impacto.
   Motor sin DOM ni red: recibe el snapshot que arma app.js con datos ya cargados y devuelve el momento principal.
   Solo afirma lo que el snapshot demuestra. Sin rotaciones, colas ni reproductor. */
(function(root){
 'use strict';
 /* tono → [símbolo del icono] */
 const GLYPH={calm:'sparkles',amber:'calendar',red:'alert2',growth:'trend2'};
 const mk=(id,title,text,theme,priority,extra)=>Object.assign({id,title,text,theme,priority},extra||{});
 const when=n=>n<0?`vencido hace ${-n} día${n===-1?'':'s'}`:n===0?'vence hoy':n===1?'vence mañana':`vence en ${n} días`;
 const names=(l,max)=>{const a=l.slice(0,max||3).map(x=>x.name).filter(Boolean);return a.join(', ')+(l.length>(max||3)?` y ${l.length-(max||3)} más`:'')};
 /* Momentos financieros: solo afirman lo que el snapshot demuestra. */
 function financialMoments(s){
  if(!s||!s.verified)return [mk('unknown','Datos pendientes','No podemos confirmar tu situación financiera con los datos disponibles.','amber',100,{unverified:true})];
  const out=[];
  const over=(s.overdue||[]).slice().sort((a,b)=>a.days-b.days);
  if(over.length)out.push(mk('overdue','Atención requerida',`${over.length} compromiso${over.length===1?'':'s'} vencido${over.length===1?'':'s'}: ${names(over)}. Revisa tus pagos cuando puedas.`,'red',100,{critical:true,action:{label:'Ver compromisos',go:over.every(x=>x.go==='wallet')?'wallet':'pressure'}}));
  const up=(s.upcoming||[]).slice().sort((a,b)=>a.days-b.days);
  if(up.length)out.push(mk('payment','Pago pendiente',`${up.length===1?up[0].name+' '+when(up[0].days)+'.':up.length+' compromisos próximos: '+names(up)+'. El primero '+when(up[0].days)+'.'}`,'amber',90,{critical:true,action:{label:'Ver compromiso',go:'pressure'}}));
  const cuts=(s.cuts||[]).slice().sort((a,b)=>a.days-b.days);
  if(cuts.length)out.push(mk('cut','Pago de tarjeta',`${cuts.length===1?cuts[0].name+' '+when(cuts[0].days)+'.':cuts.length+' tarjetas con pago próximo: '+names(cuts)+'. La primera '+when(cuts[0].days)+'.'}`,'amber',80,{critical:true,action:{label:'Revisar tarjetas',go:'wallet'}}));
  const recv=(s.receivables||[]).slice().sort((a,b)=>a.days-b.days);
  if(recv.length)out.push(mk('receivable','Cobro pendiente',`${recv.length} cobro${recv.length===1?'':'s'} por recibir: ${names(recv)}. El primero ${when(recv[0].days)}.`,'amber',75,{critical:true,action:{label:'Ver cobros',go:'personal'}}));
  if(s.pressure)out.push(mk('pressure','Gastos elevados',`Este mes tus egresos (${s.pressure.expense}) superan tus ingresos registrados (${s.pressure.income}).`,'amber',70,{action:{label:'Ver egresos',go:'expenses'}}));
  if(s.improving)out.push(mk('growth','Vas mejorando',`Tu resultado neto de este mes (${s.improving.net}) supera al del mes anterior (${s.improving.prev}).`,'growth',60,{action:{label:'Ver flujo',go:'flow'}}));
  /* Descubrimientos de viver Intelligence: solo los seleccionados por relevancia; el texto es la evidencia, no una frase genérica. */
  (s.discoveries||[]).forEach((d,i)=>out.push(mk('disc-'+String(d.id).slice(0,40),d.kicker||'Mira esto',d.text,d.valence==='risk'?'amber':d.valence==='positive'?'growth':'calm',66-i,15,{action:{label:d.label,go:d.go}})));
  return out;
 }

 /* Prioridad: vencido > pago próximo > corte > presión de gastos > hallazgos de Intelligence > mejora. */
 /* Cierre coherente con la realidad: nunca "Todo tranquilo" con alertas críticas o sin datos verificados. */
 function closing(s,fin){
  if(!s||!s.verified)return null;
  if(fin.some(x=>x.critical))return mk('end','Sigue avanzando','Tienes compromisos por atender. Organízalos a tu ritmo.','amber',10);
  return mk('end','Todo tranquilo','Estás al día.','calm',10);
 }

 function pick(snapshot){
  const fin=financialMoments(snapshot),end=closing(snapshot,fin);
  const best=fin.slice().sort((a,b)=>b.priority-a.priority)[0]||end||mk('none','Todo tranquilo','Estás al día.','calm',0);
  return Object.assign({},best,{icon:GLYPH[best.theme]||'sparkles',tone:best.theme==='red'?'alert':best.theme==='amber'?'warn':best.theme==='growth'?'good':'calm'});
 }
 root.ViveMomentosEngine={financialMoments,closing,pick};
})(window);
