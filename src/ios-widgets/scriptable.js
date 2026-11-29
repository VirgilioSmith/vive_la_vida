// viver · un script para los seis widgets de iOS.
// Las constantes de conexión se rellenan desde Configuración de viver.
// Nunca pegues aquí un token, contraseña o una clave service_role.
const API = "__VIVER_API__";
const PUBLIC_KEY = "__VIVER_PUBLIC_KEY__";
const APP = "__VIVER_APP__";
const TOKEN = "viver.widgets.token.v1";
const CACHE = "viver.widgets.snapshot.v1";
const QUOTES="viver.widgets.quotes.v1";
const LOCAL_QUOTES = []; // Filled by the viver installer from the existing catalogue.
const REFRESH_INTERVAL=60000, SHARED_WINDOW=15000, OFFLINE_LIMIT=15*60000;
const TYPES = ["patrimonio","wallet","intelligence","frases","compromisos","proximos_pagos"];
const TITLES = {patrimonio:"Patrimonio",wallet:"Wallet",intelligence:"Intelligence",frases:"Frases",compromisos:"Compromisos",proximos_pagos:"Próximos pagos"};
let [mode,appearance] = String(args.widgetParameter || "patrimonio").trim().toLowerCase().split("|").map(x=>x.trim());
let family = config.widgetFamily || "small";
const now = () => Date.now();
const day = () => new Date(now()-4*3600000).toISOString().slice(0,10);
const remove = key => { if(Keychain.contains(key)) Keychain.remove(key); };
function reset(){remove(TOKEN);remove(CACHE);remove(QUOTES);}
function cached(){try{return Keychain.contains(CACHE)?JSON.parse(Keychain.get(CACHE)):null;}catch(_){remove(CACHE);return null;}}
function valid(x){return x && x.version===1 && x.snapshot && Number.isFinite(Date.parse(x.updated_at)) && Date.parse(x.expires_at)>now();}
async function fetchSnapshot(token){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(API)||PUBLIC_KEY.startsWith("__"))throw Error("Copia el script desde Configuración de viver.");
  const req=new Request(API+"/rest/v1/rpc/viver_widget_read");
  req.method="POST";
  req.headers={"apikey":PUBLIC_KEY,"Content-Type":"application/json","Accept":"application/json","Cache-Control":"no-store"};
  req.body=JSON.stringify({p_token:token});
  req.timeoutInterval=10;
  let raw;
  raw=await req.loadString();
  const status=req.response?.statusCode;
  if(status!==200)throw Error("Servicio temporalmente no disponible");
  const data=JSON.parse(raw);
  if(data===null)return null; // Only an explicit empty read means the capability was revoked/expired.
  if(!valid(data))throw Error("Respuesta de sincronización inválida");
  return data;
}
async function connect(){
  const a=new Alert();a.title="Conectar viver";a.message="Pega el código de acceso de Widgets de iOS. Se guarda únicamente en Keychain.";
  a.addSecureTextField("Código de 64 caracteres");a.addAction("Conectar");a.addCancelAction("Cancelar");
  if(await a.presentAlert()!==0)return false;
  const token=a.textFieldValue(0).trim();
  if(!/^[a-f0-9]{64}$/.test(token))throw Error("Código no válido");
  const data=await fetchSnapshot(token);
  if(!data)throw Error("Código inválido, caducado o revocado");
  reset();Keychain.set(TOKEN,token);Keychain.set(CACHE,JSON.stringify({received:now(),data}));return true;
}
async function getSnapshot(force=false){
  if(!Keychain.contains(TOKEN))return {error:"Conecta en Scriptable"};
  const token=Keychain.get(TOKEN),old=cached();
  const usable=old&&valid(old.data)&&Number.isFinite(old.received)&&old.received<=now();
  const sameToken=()=>Keychain.contains(TOKEN)&&Keychain.get(TOKEN)===token;
  // Reuse only a very recent read shared by the six widgets; never renew its timestamp on a cache hit.
  if(!force&&usable&&now()-old.received<SHARED_WINDOW&&!old.failedAt)return {data:old.data,cached:true,checkedAt:old.received};
  if(!force&&usable&&old.failedAt&&now()-old.failedAt<SHARED_WINDOW&&now()-old.received<OFFLINE_LIMIT)return {data:old.data,offline:true,cached:true,checkedAt:old.received};
  let data;
  try{data=await fetchSnapshot(token);}catch(_){
    if(!sameToken())return {error:"Conexión modificada"};
    if(usable&&now()-old.received<OFFLINE_LIMIT){
      const latest=cached();
      if(latest&&valid(latest.data)&&latest.received>old.received)return {data:latest.data,cached:true,checkedAt:latest.received};
      Keychain.set(CACHE,JSON.stringify({...old,failedAt:now()}));
      return {data:old.data,offline:true,cached:true,checkedAt:old.received};
    }
    return {error:"Sin conexión"};
  }
  if(!sameToken())return {error:"Conexión modificada"};
  if(!data){reset();return {error:"Conexión revocada o caducada"};}
  const latest=cached();
  if(latest&&valid(latest.data)&&Date.parse(latest.data.updated_at)>Date.parse(data.updated_at))return {data:latest.data,cached:true,checkedAt:latest.received};
  const checkedAt=now();Keychain.set(CACHE,JSON.stringify({received:checkedAt,data}));
  return {data,checkedAt};
}
function colors(s){
  const theme=["light","dark","black"].includes(appearance)?appearance:appearance==="transparent"?"system":s?.theme==="black"?"black":"system";
  const dyn=(l,d,a=1)=>theme==="light"?new Color(l,a):theme==="dark"||theme==="black"?new Color(d,a):Color.dynamic(new Color(l,a),new Color(d,a));
  return {bg:dyn("#FFFFFF",theme==="black"?"#000000":"#171717"),end:dyn("#FFFFFF",theme==="black"?"#000000":"#202020"),
    ink:dyn("#141414","#F6F6F6"),muted:dyn("#555B65","#B6B6BA"),track:dyn("#E4E5E8","#38383A"),
    edge:dyn("#D5D5D8","#4A4A4D",.48),green:dyn("#087E54","#69E6B1"),red:dyn("#B4233C","#FF8795"),
    amber:dyn("#945C08","#FFD18A"),accent:dyn("#245EBD","#86BDFF"),
    cell:()=>dyn("#F5F5F7","#262628"),badge:dyn("#E7E7EA","#444448"),white:new Color("#FFFFFF")};
}
// Conservative width estimate in points, not an actual measurement of the widget.
function contentWidth(){
  let width=390;
  try{const d=Device.screenSize();width=Math.min(d.width,d.height)||390;}catch(_){}
  const small=width<=320?117:width<=375?124:width<=393?134:width<=414?141:146;
  return family==="small"?small:Math.min(310,small*2+30);
}
function narrow(){return family==="small"&&contentWidth()<=124;}
function line(w,content,size,color,weight="normal",limit=1){
  const t=w.addText(String(content));t.font=weight==="bold"?Font.boldSystemFont(size):weight==="semibold"?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=color;t.lineLimit=limit;t.minimumScaleFactor=limit===1?.66:.85;return t;
}
const numeric=x=>typeof x==="number"&&Number.isFinite(x);
function money(x,currency="DOP"){
  if(!numeric(x))return "—";
  return (x<0?"−":"")+(currency==="USD"?"US$ ":"RD$ ")+Math.abs(x).toLocaleString("es-DO",{maximumFractionDigits:0});
}
function kpi(w,value,p,tone=p.ink,size=24){const valueText=money(value);const width=contentWidth();const fontSize=Math.min(size,Math.floor(width/(Math.max(7,valueText.length)*.53)));return line(w,valueText,Math.max(12,fontSize),tone,"bold");}
function change(x){return numeric(x)?(x>0?"+":"")+x.toFixed(1)+"%":"Sin base comparable";}
function chart(w,history,p,tone){
  if(!Array.isArray(history)||history.filter(numeric).length<2){line(w,"Historial insuficiente",10,p.muted);return;}
  const W=contentWidth(),H=family==="small"?(narrow()?40:48):family==="large"?100:49,d=new DrawContext();
  d.size=new Size(W,H);d.opaque=false;d.respectScreenScale=true;
  const first=history.findIndex(numeric),last=history.length-1-[...history].reverse().findIndex(numeric);
  const series=history.slice(first,last+1),values=series.filter(numeric),lo=Math.min(...values),hi=Math.max(...values);
  const path=new Path();let started=false;
  series.forEach((v,i)=>{if(!numeric(v)){started=false;return;}const point=new Point(3+i*(W-6)/Math.max(1,series.length-1),hi===lo?H/2:3+(hi-v)*(H-6)/(hi-lo));if(started)path.addLine(point);else path.move(point);started=true;});
  d.addPath(path);d.setStrokeColor(tone);d.setLineWidth(2.4);d.strokePath();
  const img=w.addImage(d.getImage());img.imageSize=new Size(W,H);
}
function bar(w,util,p){
  if(!numeric(util)){line(w,"Sin límite registrado",10,p.muted);return;}
  const W=contentWidth(),H=family==="small"?9:10,d=new DrawContext();d.size=new Size(W,H);d.opaque=false;d.respectScreenScale=true;
  d.setFillColor(p.track);d.fillRect(new Rect(0,0,W,H));
  const used=Math.min(100,Math.max(0,util));d.setFillColor(util>=90?p.red:util>=60?p.amber:p.green);if(used>0)d.fillRect(new Rect(0,0,W*used/100,H));
  const i=w.addImage(d.getImage());i.imageSize=new Size(W,H);i.cornerRadius=4;
}
const routes=["overview","patrimony","wallet","payments","pressure","banks","accounts","loans","recurring","personal","income","expenses","categories","budget","register","settings","certificates","transactions","benefits","analytics","projection","score","flow","annual"];
function route(target){return APP+(APP.includes("?")?"&":"?")+"open="+encodeURIComponent(routes.includes(target)?target:"overview");}
function refreshURL(){
  if(typeof URLScheme==='undefined'||typeof URLScheme.forRunningScript!=='function')return null;
  const base=URLScheme.forRunningScript();return base+(base.includes('?')?'&':'?')+'refresh=1&mode='+encodeURIComponent(mode)+'&family='+encodeURIComponent(family)+'&appearance='+encodeURIComponent(appearance||'');
}
function syncFooter(w,result,p){
  const a=stack(w);a.centerAlignContent();a.addSpacer();
  // Execution time is not a publication timestamp. A successful read can be newer than the data.
  const stamp=result.data?.updated_at;
  const date=stamp?new Date(stamp):null;
  const fmt={timeZone:'America/Santo_Domingo',hour:'2-digit',minute:'2-digit',hour12:false};
  if(family!=='small'||(date&&new Date(date.getTime()-4*3600000).toISOString().slice(0,10)!==day())){fmt.day='2-digit';fmt.month='2-digit';}
  const label=date&&!isNaN(date.getTime())?('↻ '+date.toLocaleString('es-DO',fmt)):'↻ Actualizar';
  line(a,(result.offline?'Sin conexión · ': '')+label,8,result.offline?p.amber:p.muted);
  const url=refreshURL();
  // Small widgets have only one URL target. Never let a navigation URL win.
  if(family==='small')w.url=url||null;
  if(typeof a.setAction==='function'){
    try{a.setAction('Actualizar datos',{id:'viver-refresh'});return;}catch(_){}
  }
  if(url&&family!=='small')a.url=url;
}
function stack(w,vertical=false){const a=w.addStack();vertical?a.layoutVertically():a.layoutHorizontally();a.spacing=0;return a;}
function panel(w,p,tone,width,height){
  const a=stack(w);a.size=new Size(width,height);a.cornerRadius=12;a.borderWidth=.6;a.borderColor=p.edge;a.backgroundColor=tone;a.setPadding(7,8,7,8);a.centerAlignContent();return a;
}
function header(w,title,p,right,link){
  const a=stack(w);a.centerAlignContent();line(a,title,14,p.ink,"bold");a.addSpacer();
  if(right){const t=line(a,right,14,p.ink,"bold");t.rightAlignText();if(link)t.url=link;}
}
function shortDate(d){return /^\d{4}-\d{2}-\d{2}$/.test(d||"")?d.slice(8,10)+" "+["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"][Number(d.slice(5,7))-1]:"—";}
function payMoney(x){return numeric(x.amount)?money(x.amount):money(x.original,x.currency);}
function commitments(w,s,p){
  const data=s.compromisos;if(!data?.categories){line(w,"Actualiza los datos en la app",14,p.muted,"semibold",2);return;}
  const small=family==="small";
  if(small){line(w,"Compromisos",11,p.muted,"semibold");w.addSpacer(2);kpi(w,data.total,p,p.ink,21);w.addSpacer(4);}
  else {header(w,"Compromisos",p,money(data.total));w.addSpacer(6);}
  const groups=[["card","Tarjetas","#7861D6","#8566F0","wallet"],["loan","Préstamos","#BA5D95","#DF77BC","loans"],["recurring","Servicios","#159876","#17B99B","recurring"],["personal",small?"Personas":"Entre personas","#397FDC","#398CF0","personal"]];
  for(let i=0;i<4;i+=2){
    const row=stack(w);row.spacing=small?4:6;
    for(const [key,label,l,d,target] of groups.slice(i,i+2)){
      const v=data.categories[key]||{},a=panel(row,p,p.cell(),Math.floor((contentWidth()-(small?4:6))/2),small?(narrow()?29:32):43);
      if(!small)a.url=route(target);
      if(small){
        a.layoutVertically();a.setPadding(3,4,3,4);
        const top=stack(a);top.centerAlignContent();line(top,label,8,p.ink,"semibold");top.addSpacer();
        const count=stack(top);count.cornerRadius=3;count.setPadding(1,3,1,3);count.backgroundColor=v.overdue>0?p.red:p.badge;
        line(count,numeric(v.overdue)?v.overdue:"—",8,v.overdue>0?p.white:p.ink,"bold");
        a.addSpacer(1);line(a,money(v.amount),10,p.ink,"bold");
      }else{
        a.setPadding(5,8,5,8);
        const col=stack(a,true);line(col,label,11,p.ink,"semibold");col.addSpacer(2);line(col,money(v.amount),13,p.ink,"bold");
        a.addSpacer();
        const badge=stack(a);badge.size=new Size(23,23);badge.cornerRadius=7;badge.backgroundColor=v.overdue>0?new Color("#B4233C"):p.badge;badge.centerAlignContent();badge.addSpacer();
        line(badge,numeric(v.overdue)?v.overdue:"—",12,v.overdue>0?p.white:p.ink,"bold");badge.addSpacer();
      }
    }
    if(i===0)w.addSpacer(small?4:6);
  }
}
function upcoming(w,s,p){
  const data=s.proximos_pagos;if(!data||!Array.isArray(data.items)){line(w,"Actualiza los datos en la app",14,p.muted,"semibold",2);return;}
  const small=family==="small";
  const h=stack(w);h.centerAlignContent();
  line(h,"Próximo pago · 7 días",small?10:13,p.muted,"semibold");
  if(!small){h.addSpacer();line(h,"Ver agenda ›",10,p.accent,"semibold").url=route("payments");}
  w.addSpacer(2);kpi(w,data.total,p,p.ink,small?23:27);w.addSpacer(small?3:5);
  const items=[...data.items].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||""))).slice(0,3);
  if(!items.length){line(w,"Sin pagos próximos",small?11:14,p.green,"semibold",2);return;}
  for(const [idx,x] of items.entries()){
    const row=stack(w);row.centerAlignContent();if(!small)row.url=route("payments");
    const width=contentWidth(),amountWidth=small?Math.floor(width*.46):92,dateWidth=small?0:45;
    const name=stack(row,true);name.size=new Size(width-amountWidth-dateWidth-(small?4:12),0);
    if(small){line(name,x.name,10,p.ink,"semibold");line(name,shortDate(x.date),8,p.muted);}
    else{line(name,x.name,12,p.ink,"semibold",1);}
    row.addSpacer(small?4:6);
    if(!small){const date=stack(row);date.size=new Size(dateWidth,0);line(date,shortDate(x.date),10,p.muted);row.addSpacer(6);}
    const price=stack(row);price.size=new Size(amountWidth,0);price.addSpacer();line(price,payMoney(x),small?10:13,p.ink,"bold");
    if(idx<items.length-1)w.addSpacer(small?1:4);
  }
  if(!small&&data.count>3){w.addSpacer(3);line(w,"+"+(data.count-3)+" más en agenda",9,p.muted);}
}
// Persist only the phrase catalogue already supplied by viver, never invent a quote.
function nextQuote(result){
  if(!Keychain.contains(TOKEN))return null;
  let state={items:[],seen:[],last:null,expires:0};
  try{if(Keychain.contains(QUOTES))state=JSON.parse(Keychain.get(QUOTES));}catch(_){}
  const incoming=result.data?.snapshot?.frases;
  if(Array.isArray(incoming)){
    const items=[...new Set([...LOCAL_QUOTES,...incoming].map(f=>typeof f==="string"?f:f?.text).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()))];
    if(items.length){state.items=items;state.expires=Date.parse(result.data.expires_at);}
  }
  if(!Array.isArray(state.items)||!state.items.length||!(state.expires>now()))return null;
  let seen=Array.isArray(state.seen)?state.seen.filter(x=>state.items.includes(x)):[];
  let remaining=state.items.filter(x=>!seen.includes(x));
  if(!remaining.length){seen=[];remaining=state.items.slice();}
  const quote=remaining.find(x=>x!==state.last)||remaining[0];
  Keychain.set(QUOTES,JSON.stringify({...state,seen:[...seen,quote],last:quote}));
  return quote;
}
function renderQuote(w,result,p){
  const quote=nextQuote(result);
  w.addSpacer();
  const mark=line(w,"“",32,p.muted,"bold");mark.centerAlignText();
  w.addSpacer(2);
  const text=quote||result.error||"Catálogo no disponible";
  const size=family==="small"?(text.length>150?12:text.length>90?14:17):text.length>180?19:25;
  const t=line(w,text,size,p.ink,"semibold",family==="small"?7:6);t.centerAlignText();
  if(quote&&typeof Font.italicSystemFont==="function")t.font=Font.italicSystemFont(size);
  w.addSpacer();w.url=refreshURL()||null;
}
function render(result){
  const w=new ListWidget(),s=result.data?.snapshot,p=colors(s);w.backgroundColor=p.bg;w.setPadding(10,12,10,12);w.spacing=0;
  if(appearance==="transparent"){w.backgroundColor=new Color("#000000",0);if("backgroundStyle" in w)w.backgroundStyle="transparent";}
  else if(typeof LinearGradient!=="undefined"){const g=new LinearGradient();g.colors=[p.bg,p.end];g.locations=[0,1];w.backgroundGradient=g;}
  w.url=route(({patrimonio:"patrimony",wallet:"wallet",compromisos:"payments",proximos_pagos:"payments"})[mode]||"overview");w.refreshAfterDate=new Date(now()+REFRESH_INTERVAL);
  if(!TYPES.includes(mode)){line(w,"Parámetro inválido",17,p.ink,"bold",2);line(w,TYPES.join(" · "),10,p.muted,"normal",4);return w;}
  if(mode==="frases"){renderQuote(w,result,p);return w;}
  if(!s){line(w,TITLES[mode],12,p.muted,"semibold");w.addSpacer(4);line(w,result.error||"No disponible",15,p.ink,"bold",3);w.addSpacer();syncFooter(w,result,p);return w;}
  const age=now()-Date.parse(result.data.updated_at),stale=age>48*3600000;
  const isPayments=mode==="compromisos"||mode==="proximos_pagos",small=family==="small";
  if(mode!=="frases"&&(stale||(isPayments&&s.date!==day()))){line(w,TITLES[mode],13,p.ink,"bold");w.addSpacer();line(w,"Actualización pendiente",15,p.ink,"bold",2);line(w,"Último corte no vigente.",10,p.muted,"normal",2);w.addSpacer();syncFooter(w,result,p);return w;}
  if(mode==="patrimonio"){
    const a=s.patrimonio||{},trend=numeric(a.variation)?a.variation:a.delta,tone=trend>0?p.green:trend<0?p.red:p.muted;
    line(w,"Patrimonio neto",12,p.muted,"semibold");w.addSpacer(3);kpi(w,a.net,p,p.ink,small?25:34);
    w.addSpacer(2);line(w,change(a.variation),13,tone,"semibold");w.addSpacer(small?6:9);chart(w,a.history,p,tone);
  }else if(mode==="wallet"){
    const a=s.wallet||{};line(w,"Crédito disponible",12,p.muted,"semibold");w.addSpacer(4);kpi(w,a.available,p,a.available<0?p.red:p.green,small?25:34);
    w.addSpacer(small?4:8);
    const debt=[a.used,a.debt,a.utilized,a.limit!=null&&numeric(a.limit)&&numeric(a.available)?a.limit-a.available:null].find(numeric);
    if(numeric(debt)){const row=stack(w);line(row,"Deuda utilizada",9,p.muted,"semibold");row.addSpacer();line(row,money(debt),10,p.ink,"bold");w.addSpacer(4);}
    const utilization=stack(w);utilization.centerAlignContent();line(utilization,"Utilización",11,p.muted,"semibold");utilization.addSpacer();
    line(utilization,numeric(a.util)?a.util.toFixed(1)+"%":"—",12,numeric(a.util)?a.util>=90?p.red:a.util>=60?p.amber:p.green:p.muted,"bold");
    w.addSpacer(5);bar(w,a.util,p);
  }else if(mode==="intelligence"){
    line(w,"Intelligence",12,p.muted,"semibold");w.addSpacer(5);
    const rank={critical:0,attention:1,recognition:3};
    const a=(s.intelligence||[]).filter(x=>x.expires>=day()).sort((a,b)=>(rank[a.priority]??2)-(rank[b.priority]??2))[0];
    if(!a)line(w,"Sin hallazgos vigentes",15,p.ink,"semibold",3);
    else {const tone=a.priority==="critical"?p.red:a.priority==="attention"?p.amber:a.priority==="recognition"?p.green:p.accent;
      w.url=route(a.target);line(w,a.title,small?15:20,p.ink,"bold",small?3:2);
      if(a.explanation&&a.explanation!==a.title){w.addSpacer(4);line(w,a.explanation,small?10:11,p.muted,"normal",small?2:3);}
      if(a.action){w.addSpacer(6);const action=line(w,a.action+" ›",11,tone,"semibold",2);if(!small)action.url=route(a.target);}
    }
  }else if(mode==="compromisos")commitments(w,s,p);
  else if(mode==="proximos_pagos")upcoming(w,s,p);
 
  // A single discreet source-publication timestamp, never advanced by a cache hit.
  w.addSpacer();
  w.addSpacer(2);syncFooter(w,result,p);
  return w;
}
async function main(){
  const direct=args.queryParameters;
  if(args.widgetAction?.id==="viver-refresh"){Script.setWidget(render(await getSnapshot(true)));return;}
  if(!config.runsInWidget&&direct?.refresh==="1"){
    if(TYPES.includes(direct.mode))mode=direct.mode;
    if(["small","medium","large"].includes(direct.family))family=direct.family;
    appearance=["transparent","light","dark","black"].includes(direct.appearance)?direct.appearance:undefined;
    const w=render(await getSnapshot(true));Script.setWidget(w);
    if(family==="large")await w.presentLarge();else if(family==="medium")await w.presentMedium();else await w.presentSmall();
    return;
  }
  if(!config.runsInWidget){
    const a=new Alert();a.title="viver · Widgets de iOS";a.message="Configura una sola conexión para los seis widgets.";
    a.addAction(Keychain.contains(TOKEN)?"Cambiar código":"Conectar");a.addAction("Vista previa");a.addAction("Actualizar ahora");a.addDestructiveAction("Eliminar conexión local");a.addCancelAction("Cancelar");
    const choice=await a.presentAlert();if(choice<0)return;
    if(choice===3){reset();return;}if(choice===0){try{if(!await connect())return;}catch(e){const b=new Alert();b.title="No se pudo conectar";b.message=e.message;b.addAction("Aceptar");await b.presentAlert();return;}}
    const data=await getSnapshot(choice===2);
    const selector=new Alert();selector.title="Vista previa";for(const type of TYPES)selector.addAction(TITLES[type]);selector.addCancelAction("Cancelar");const picked=await selector.presentSheet();if(picked<0)return;
    const sizes=new Alert();sizes.title="Tamaño";for(const label of ["Pequeño","Mediano","Grande"])sizes.addAction(label);sizes.addCancelAction("Cancelar");const size=await sizes.presentSheet();if(size<0)return;
    mode=TYPES[picked];family=["small","medium","large"][size];
    const w=render(data);if(choice===2)Script.setWidget(w);
    if(family==="large")await w.presentLarge();else if(family==="medium")await w.presentMedium();else await w.presentSmall();
    return;
  }
  Script.setWidget(render(await getSnapshot()));
}
await main();Script.complete();
