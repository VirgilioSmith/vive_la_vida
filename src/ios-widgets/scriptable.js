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
const DESIGN_VERSION=16;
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
function glassMode(s){return appearance==="glass"||appearance==="transparent"||(!appearance&&s?.theme!=="black");}
function colors(s){
  if(glassMode(s))return {glass:true,bg:new Color("#293F58"),end:new Color("#142436"),ink:new Color("#FFFFFF"),muted:new Color("#D5E1EE"),track:new Color("#FFFFFF",.19),edge:new Color("#FFFFFF",.30),green:new Color("#62E3A4"),red:new Color("#FF526B"),amber:new Color("#FFCF83"),accent:new Color("#A6C9FF"),cell:()=>new Color("#FFFFFF",.13),badge:new Color("#FFFFFF",.20),white:new Color("#FFFFFF"),redBg:new Color("#FFFFFF",.16),greenBg:new Color("#FFFFFF",.16),amberBg:new Color("#FFFFFF",.16),accentBg:new Color("#FFFFFF",.16)};
  const theme=["light","dark","black"].includes(appearance)?appearance:appearance==="transparent"?"system":s?.theme==="black"?"black":"system";
  const dyn=(l,d,a=1)=>theme==="light"?new Color(l,a):theme==="dark"||theme==="black"?new Color(d,a):Color.dynamic(new Color(l,a),new Color(d,a));
  return {bg:dyn("#FFFFFF",theme==="black"?"#000000":"#171717"),end:dyn("#FFFFFF",theme==="black"?"#000000":"#202020"),
    ink:dyn("#141414","#F6F6F6"),muted:dyn("#555B65","#B6B6BA"),track:dyn("#E4E5E8","#38383A"),
    edge:dyn("#D5D5D8","#4A4A4D",.48),green:dyn("#087E54","#69E6B1"),red:dyn("#E00022","#FF5267"),
    amber:dyn("#945C08","#FFD18A"),accent:dyn("#245EBD","#86BDFF"),
    cell:()=>dyn("#F5F5F7","#262628"),badge:dyn("#E7E7EA","#444448"),white:new Color("#FFFFFF"), redBg:dyn("#FCE5E8","#3C1C24"),greenBg:dyn("#E3F4EB","#18362B"),amberBg:dyn("#FFF0D9","#392D19"),accentBg:dyn("#E8F0FD","#202F48")};
}
// Conservative width estimate in points, not an actual measurement of the widget.
function dimensions(){
  let width=390,height=844;
  try{const d=Device.screenSize();width=Math.min(d.width,d.height)||390;height=Math.max(d.width,d.height)||844;}catch(_){}
  // Nominal iOS home-screen dimensions, in points; leave room for the system's margins.
  const small=width<=320?141:width<=375?(height<=667?148:155):width<=393?158:width<=414?169:170;
  const medium=width<=320?292:width<=375?(height<=667?321:329):width<=393?338:width<=414?360:364;
  const padding=width<=320?10:12;
  return {width:(family==="small"?small:medium)-padding*2,padding,height:small-20};
}
function contentWidth(){return dimensions().width;}
function narrow(){return family==="small"&&contentWidth()<=125;}
function symbol(w,name,size,color){
  if(typeof SFSymbol==="undefined")return false;
  try{const sf=SFSymbol.named(name);if(!sf?.image)return false;
    const img=w.addImage(sf.image);img.imageSize=new Size(size,size);img.tintColor=color;return true;
  }catch(_){return false;}
}
function heading(w,name,p,icon,size=12){
  const row=stack(w);row.centerAlignContent();
  if(symbol(row,icon,size+3,icon==="sparkle"?p.accent:p.ink))row.addSpacer(5);
  line(row,name,size,p.ink,"semibold");return row;
}
function pill(w,label,p,tone,bg,size=11){
  const row=stack(w);row.centerAlignContent();const a=stack(row);a.centerAlignContent();
  a.cornerRadius=10;a.backgroundColor=bg;a.setPadding(3,7,3,7);
  line(a,label,size,tone,"bold");row.addSpacer();return a;
}
function line(w,content,size,color,weight="normal",limit=1){
  const t=w.addText(String(content));t.font=weight==="bold"?Font.boldSystemFont(size):weight==="semibold"?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=color;t.lineLimit=limit;t.minimumScaleFactor=limit===1?.66:.85;return t;
}
const numeric=x=>typeof x==="number"&&Number.isFinite(x);
function money(x,currency="DOP"){
  if(!numeric(x))return "—";
  return (x<0?"−":"")+(currency==="USD"?"US$ ":"RD$ ")+Math.abs(x).toLocaleString("es-DO",{maximumFractionDigits:0});
}
function kpi(w,value,p,tone=p.ink,size=24){const valueText=money(value);const width=contentWidth();const fontSize=Math.min(size,Math.floor(width/(Math.max(7,valueText.length)*.48)));return line(w,valueText,Math.max(12,fontSize),tone,"bold");}
function patrimonyComparison(a){
  const isNumber=x=>typeof x==="number"&&Number.isFinite(x);
  const current=isNumber(a?.net)?a.net:null;
  // Only show the comparison actually published by the shared Inicio calculation.
  // An old snapshot uses another accounting model: never infer its comparison from the chart.
  if(a?.method!=="matriz-jobs-v1")return {net:current,previous:null,delta:null,variation:null,legacy:true};
  const previous=isNumber(a.previous)?a.previous:null;
  const delta=isNumber(a.delta)?a.delta:null;
  const variation=isNumber(a.variation)?a.variation:null;
  return {net:current,previous,delta,variation,label:a.comparisonLabel,date:a.comparisonDate};
}
function change(x){return numeric(x)?(x>0?"+":"")+x.toFixed(1)+"%":"Sin base comparable";}
function chart(w,history,p,tone,trend){
  if(!Array.isArray(history)||history.filter(numeric).length<2){line(w,"Historial insuficiente",10,p.muted);return;}
  const W=contentWidth(),H=family==="small"?(narrow()?37:45):family==="large"?108:51,d=new DrawContext();
  d.size=new Size(W,H);d.opaque=false;d.respectScreenScale=true;
  const first=history.findIndex(numeric),last=history.length-1-[...history].reverse().findIndex(numeric);
  const series=history.slice(first,last+1),values=series.filter(numeric),lo=Math.min(...values),hi=Math.max(...values);
  const segments=[];let points=[];
  series.forEach((v,i)=>{if(!numeric(v)){if(points.length)segments.push(points);points=[];return;}
    points.push({x:2+i*(W-4)/Math.max(1,series.length-1),y:hi===lo?H/2:3+(hi-v)*(H-10)/(hi-lo)});});
  if(points.length)segments.push(points);
  // Shade only actual contiguous observations. No interpolation across missing periods.
  for(const seg of segments){
    if(seg.length<2)continue;
    if(typeof d.fillPath==="function"){
      const hex=trend<0?"#ED1635":trend>0?"#15945D":"#888888";
      for(let layer=12;layer>=1;layer--){
        const fraction=layer/12,area=new Path();
        seg.forEach((q,i)=>{const pt=new Point(q.x,q.y);i?area.addLine(pt):area.move(pt);});
        [...seg].reverse().forEach(q=>area.addLine(new Point(q.x,q.y+(H-q.y)*fraction)));
        if(typeof area.closeSubpath==="function")area.closeSubpath();
        d.addPath(area);d.setFillColor(new Color(hex,.026));d.fillPath();
      }
    }
    const path=new Path();seg.forEach((q,i)=>{const pt=new Point(q.x,q.y);i?path.addLine(pt):path.move(pt);});
    d.addPath(path);d.setStrokeColor(tone);d.setLineWidth(2);d.strokePath();
    if(seg===segments[segments.length-1]&&typeof d.fillEllipse==="function"&&typeof d.strokeEllipse==="function"){const q=seg[seg.length-1],dot=new Rect(q.x-3,q.y-3,6,6);d.setFillColor(tone);d.fillEllipse(dot);d.setStrokeColor(p.white);d.setLineWidth(1.2);d.strokeEllipse(dot);}
  }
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
  const a=stack(w);a.centerAlignContent();if(!p.glass&&(mode==="compromisos"||mode==="wallet"||mode==="intelligence"))a.addSpacer();
  // Execution time is not a publication timestamp. A successful read can be newer than the data.
  const stamp=result.data?.updated_at;
  const date=stamp?new Date(stamp):null;
  const fmt={timeZone:'America/Santo_Domingo',hour:'2-digit',minute:'2-digit',hour12:false};
  if(family!=='small'||(date&&new Date(date.getTime()-4*3600000).toISOString().slice(0,10)!==day())){fmt.day='2-digit';fmt.month='2-digit';}
  const isToday=date&&!isNaN(date.getTime())&&new Date(date.getTime()-4*3600000).toISOString().slice(0,10)===day();
  const label=date&&!isNaN(date.getTime())?('↻ '+(isToday?'Hoy, ':'')+date.toLocaleString('es-DO',isToday?{timeZone:'America/Santo_Domingo',hour:'2-digit',minute:'2-digit',hour12:false}:fmt)):'↻ Actualizar';
  line(a,(result.offline?'Sin conexión · ': '')+label,9,result.offline?p.amber:p.muted);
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
  const small=family==="small",width=contentWidth(),gap=small?4:6;
  if(small){heading(w,"Compromisos",p,"square.3.layers.3d",11);w.addSpacer(2);kpi(w,data.total,p,p.ink,21);w.addSpacer(4);}
  else{
    const h=heading(w,"Compromisos",p,"square.3.layers.3d",17);h.addSpacer();
    const total=line(h,money(data.total),17,p.ink,"bold");total.rightAlignText();
    w.addSpacer(7);
  }
  const groups=[["card","Tarjetas","creditcard","wallet"],["loan","Préstamos","cylinder.split.1x2","loans"],["recurring","Servicios","wifi","recurring"],["personal",small?"Personas":"Entre personas","person.2","personal"]];
  for(let i=0;i<4;i+=2){
    const row=stack(w);row.spacing=gap;
    for(const [key,label,icon,target] of groups.slice(i,i+2)){
      const v=data.categories[key]||{},a=panel(row,p,p.cell(),Math.floor((width-gap)/2),small?(narrow()?30:33):family==="large"?76:45);
      a.borderWidth=p.glass?.7:.5;a.cornerRadius=small?9:13;
      if(small){
        a.layoutVertically();a.setPadding(3,4,3,4);
        const top=stack(a);top.centerAlignContent();line(top,label,8,p.ink,"semibold");top.addSpacer();
        const count=stack(top);count.cornerRadius=4;count.setPadding(1,3,1,3);count.backgroundColor=v.overdue>0?p.red:p.badge;
        line(count,numeric(v.overdue)?v.overdue:"—",8,v.overdue>0?p.white:p.ink,"bold");
        a.addSpacer(1);line(a,money(v.amount),11,p.ink,"bold");
      }else{
        a.url=route(target);a.setPadding(5,7,5,7);
        if(symbol(a,icon,19,v.overdue>0&&key==="recurring"?p.red:p.ink))a.addSpacer(6);
        const col=stack(a,true);line(col,label,10,p.ink,"semibold");col.addSpacer(1);line(col,money(v.amount),15,p.ink,"bold");
        a.addSpacer();const badge=stack(a);badge.size=new Size(21,21);badge.cornerRadius=6;badge.backgroundColor=v.overdue>0?p.red:p.badge;badge.centerAlignContent();badge.addSpacer();
        line(badge,numeric(v.overdue)?v.overdue:"—",11,v.overdue>0?p.white:p.ink,"bold");badge.addSpacer();
      }
    }
    if(i===0)w.addSpacer(gap);
  }
}
function upcoming(w,s,p){
  const data=s.proximos_pagos;if(!data||!Array.isArray(data.items)){line(w,"Actualiza los datos en la app",14,p.muted,"semibold",2);return;}
  const small=family==="small";
  const h=heading(w,"Próximo pago · 7 días",p,"calendar",small?10:13);
  if(!small){h.addSpacer();line(h,"Ver agenda ›",10,p.accent,"semibold").url=route("payments");}
  w.addSpacer(3);kpi(w,data.total,p,p.ink,small?25:30);w.addSpacer(4);
  const items=[...data.items].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||""))).slice(0,3);
  if(!items.length){line(w,"Sin pagos próximos",small?11:14,p.green,"semibold",2);return;}
  for(const [idx,x] of items.entries()){
    const row=stack(w);row.centerAlignContent();if(!small)row.url=route("payments");
    const width=contentWidth(),amountWidth=small?Math.floor(width*.40):94,dateWidth=small?0:45;
    const iconName=x.kind==="card"?"creditcard":x.kind==="loan"?"cylinder.split.1x2":x.kind==="personal"?"person.2":/music|spotify/i.test(x.name||"")?"music.note":"calendar";
    let iconWidth=0;
    if(typeof SFSymbol!=="undefined"){
      const tile=stack(row);tile.size=new Size(small?19:24,small?19:24);tile.backgroundColor=p.glass?(iconName==="music.note"?new Color("#D92B52"):iconName==="creditcard"?new Color("#167BE7"):p.cell()):p.cell();tile.cornerRadius=6;tile.centerAlignContent();tile.addSpacer();
      symbol(tile,iconName,small?12:15,p.glass?p.white:p.ink);tile.addSpacer();row.addSpacer(4);iconWidth=small?23:28;
    }
    const name=stack(row,true);name.size=new Size(Math.max(25,width-amountWidth-dateWidth-iconWidth-(small?4:12)),0);
    const display=small?String(x.name||"Pago").replace(/\bVisa Titanium Popular\b/i,"Visa Titanium"):String(x.name||"Pago");
    if(small){line(name,display,9,p.ink,"semibold");line(name,shortDate(x.date),8,p.muted);}
    else line(name,display,12,p.ink,"semibold");
    row.addSpacer(small?4:6);
    if(!small){const date=stack(row);date.size=new Size(dateWidth,0);line(date,shortDate(x.date),10,p.muted);row.addSpacer(6);}
    const price=stack(row);price.size=new Size(amountWidth,0);price.addSpacer();line(price,payMoney(x),small?10:13,p.ink,"bold");
    if(idx<items.length-1){
      w.addSpacer(small?1:3);
      if(small&&typeof SFSymbol!=="undefined"){const separator=stack(w);separator.size=new Size(width,0.5);separator.backgroundColor=p.edge;w.addSpacer(1);}
    }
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
  if(p.glass){heading(w,"Frases",p,"quote.opening",13);w.addSpacer(8);}else{const mark=line(w,"“",38,p.muted,"bold");mark.centerAlignText();w.addSpacer(2);}
  const text=quote||result.error||"Catálogo no disponible";
  const size=family==="small"?(text.length>150?12:text.length>90?14:19):text.length>180?19:25;
  const t=line(w,text,size,p.ink,"semibold",family==="small"?7:6);if(!p.glass)t.centerAlignText();
  if(quote&&typeof Font.italicSystemFont==="function")t.font=Font.italicSystemFont(size);
  w.addSpacer();w.url=refreshURL()||null;
}
function render(result){
  const w=new ListWidget(),s=result.data?.snapshot,p=colors(s);w.backgroundColor=p.bg;const pad=dimensions().padding;w.setPadding(10,pad,10,pad);w.spacing=0;
  if(p.glass&&"backgroundStyle" in w){
    // Native system glass; iOS owns wallpaper blur and outer highlights.
    w.backgroundStyle="transparent";
    w.backgroundColor=new Color("#000000",0);
  }else if(typeof LinearGradient!=="undefined"){const g=new LinearGradient();g.colors=[p.bg,p.end];g.locations=[0,1];w.backgroundGradient=g;}
  w.url=route(({patrimonio:"patrimony",wallet:"wallet",compromisos:"payments",proximos_pagos:"payments"})[mode]||"overview");w.refreshAfterDate=new Date(now()+REFRESH_INTERVAL);
  if(!TYPES.includes(mode)){line(w,"Parámetro inválido",17,p.ink,"bold",2);line(w,TYPES.join(" · "),10,p.muted,"normal",4);return w;}
  if(mode==="frases"){renderQuote(w,result,p);return w;}
  if(!s){line(w,TITLES[mode],12,p.muted,"semibold");w.addSpacer(4);line(w,result.error||"No disponible",15,p.ink,"bold",3);w.addSpacer();syncFooter(w,result,p);return w;}
  const age=now()-Date.parse(result.data.updated_at),stale=age>48*3600000;
  const isPayments=mode==="compromisos"||mode==="proximos_pagos",small=family==="small";
  if(mode!=="frases"&&(stale||(isPayments&&s.date!==day()))){line(w,TITLES[mode],13,p.ink,"bold");w.addSpacer();line(w,"Actualización pendiente",15,p.ink,"bold",2);line(w,"Último corte no vigente.",10,p.muted,"normal",2);w.addSpacer();syncFooter(w,result,p);return w;}
  if(mode==="patrimonio"){
    const a=s.patrimonio||{},comparison=patrimonyComparison(a),trend=comparison.delta,tone=trend>0?p.green:trend<0?p.red:p.muted;
    heading(w,"Patrimonio neto",p,"square.3.layers.3d",12);w.addSpacer(4);kpi(w,comparison.net,p,p.ink,small?26:34);
    w.addSpacer(3);
    if(numeric(trend)){
      const direction=trend<0?"↓ ":trend>0?"↑ ":"";
      const value=numeric(comparison.variation)?change(comparison.variation):(trend>0?"+":"")+money(trend);
      const row=stack(w);row.centerAlignContent();line(row,direction+value,small?11:14,tone,"bold");row.addSpacer(4);line(row,comparison.label==="año anterior"?"· Año":"· Mes",8,p.muted);
    }else line(w,comparison.legacy?"Actualiza corte en viver":"Sin base comparable",10,p.muted);
    w.addSpacer(3);chart(w,a.history,p,tone,trend);
  }else if(mode==="wallet"){
    const a=s.wallet||{};heading(w,"Crédito disponible",p,"wallet.pass",12);w.addSpacer(4);kpi(w,a.available,p,a.available<0?p.red:p.green,small?25:34);
    w.addSpacer(small?8:10);
    const debt=[a.used,a.debt,a.utilized,a.limit!=null&&numeric(a.limit)&&numeric(a.available)?a.limit-a.available:null].find(numeric);
    if(numeric(debt)){const row=stack(w);line(row,"Deuda utilizada",9,p.muted,"semibold");row.addSpacer();line(row,money(debt),10,p.ink,"bold");w.addSpacer(4);}
    const utilization=stack(w);utilization.centerAlignContent();line(utilization,"Utilización",11,p.muted,"semibold");utilization.addSpacer();
    line(utilization,numeric(a.util)?a.util.toFixed(1)+"%":"—",12,numeric(a.util)?a.util>=90?p.red:a.util>=60?p.amber:p.green:p.muted,"bold");
    w.addSpacer(5);bar(w,a.util,p);
  }else if(mode==="intelligence"){
    heading(w,"Intelligence",p,"sparkle",13);w.addSpacer(7);
    const rank={critical:0,attention:1,recognition:3};
    const a=(s.intelligence||[]).filter(x=>x.expires>=day()).sort((a,b)=>(rank[a.priority]??2)-(rank[b.priority]??2))[0];
    if(!a)line(w,"Sin hallazgos vigentes",15,p.ink,"semibold",3);
    else {const tone=a.priority==="critical"?p.red:a.priority==="attention"?p.amber:a.priority==="recognition"?p.green:p.accent;
      w.url=route(a.target);const title=String(a.title||"");const split=title.match(/^(.+?)\s+por\s+(RD\$\s*[\d.,]+)$/i);
      line(w,split?split[1]:title,small?17:22,p.ink,"bold",small?3:2);
      if(split){w.addSpacer(2);line(w,"Total: "+split[2],small?11:13,p.muted,"semibold");}
      else if(a.explanation&&a.explanation!==a.title){w.addSpacer(3);line(w,a.explanation,small?10:12,p.muted,"normal",2);}
      if(a.action){w.addSpacer();const action=stack(w);action.centerAlignContent();action.backgroundColor=a.priority==="critical"?p.redBg:a.priority==="attention"?p.amberBg:a.priority==="recognition"?p.greenBg:p.accentBg;action.cornerRadius=15;action.borderWidth=p.glass?.7:0;action.borderColor=p.edge;action.setPadding(7,5,7,5);action.addSpacer();if(p.glass&&symbol(action,"location.fill",11,p.ink))action.addSpacer(4);line(action,a.action+" ›",11,p.glass?p.ink:tone,"bold",2);action.addSpacer();if(!small)action.url=route(a.target);}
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
    appearance=["glass","transparent","light","dark","black"].includes(direct.appearance)?direct.appearance:undefined;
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
