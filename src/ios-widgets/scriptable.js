// viver · un script para los cuatro widgets de iOS.
// Las constantes de conexión se rellenan desde Configuración de viver.
// Nunca pegues aquí un token, contraseña o una clave service_role.
const API = "__VIVER_API__";
const PUBLIC_KEY = "__VIVER_PUBLIC_KEY__";
const APP = "__VIVER_APP__";
const TOKEN = "viver.widgets.token.v1";
const CACHE = "viver.widgets.snapshot.v1";
const TYPES = ["patrimonio","wallet","intelligence","frases"];
const TITLES = {patrimonio:"Patrimonio",wallet:"Wallet",intelligence:"Intelligence",frases:"Frases"};
const mode = String(args.widgetParameter || "patrimonio").trim().toLowerCase();
const family = config.widgetFamily || "small";
const now = () => Date.now();
const day = () => new Date(now()-4*3600000).toISOString().slice(0,10);
const remove = key => { if(Keychain.contains(key)) Keychain.remove(key); };
function reset(){remove(TOKEN);remove(CACHE);}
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
  try{raw=await req.loadString();}catch(e){const status=req.response?.statusCode;if(status===401||status===403)return null;throw e;}
  const status=req.response?.statusCode;
  if(status===401||status===403)return null;
  if(status!==200)throw Error("Servicio temporalmente no disponible");
  const data=JSON.parse(raw);
  return valid(data)?data:null;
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
async function getSnapshot(){
  if(!Keychain.contains(TOKEN))return {error:"Conecta en Scriptable"};
  const token=Keychain.get(TOKEN),old=cached();
  if(old&&valid(old.data)&&now()-old.received<5*60000)return {data:old.data};
  let data;
  try{data=await fetchSnapshot(token);}catch(_){
    if(old&&valid(old.data)&&now()-old.received<15*60000)return {data:old.data,offline:true};
    return {error:"Sin conexión"};
  }
  if(!data){reset();return {error:"Conexión revocada o caducada"};}
  Keychain.set(CACHE,JSON.stringify({received:now(),data}));
  return {data};
}
function colors(s){
  const black=s?.theme==="black";
  const dyn=(l,d)=>black?new Color(d):Color.dynamic(new Color(l),new Color(d));
  return {bg:dyn("#F4F5F8",black?"#000000":"#18191D"),ink:dyn("#171923","#F5F6FA"),muted:dyn("#596274","#A9AEBB"),
    track:dyn("#DCE1E9","#30323B"),green:dyn("#067B58","#67E0AD"),red:dyn("#B72C45","#FF8292"),
    amber:dyn("#9A5D09","#FFD18A"),accent:/^#[0-9a-f]{6}$/i.test(s?.accent||"")?new Color(s.accent):dyn("#5652CA","#AAA5FF")};
}
function line(w,content,size,color,weight="normal",limit=1){
  const t=w.addText(String(content));t.font=weight==="bold"?Font.boldSystemFont(size):weight==="semibold"?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=color;t.lineLimit=limit;t.minimumScaleFactor=.55;return t;
}
function money(x){
  if(typeof x!=="number"||!Number.isFinite(x))return "—";
  return (x<0?"−":"")+"RD$ "+Math.abs(x).toLocaleString("es-DO",{maximumFractionDigits:0});
}
function change(x){return typeof x==="number"&&Number.isFinite(x)?(x>0?"+":"")+x.toFixed(1)+"%":"Sin base comparable";}
function chart(w,history,p){
  if(!Array.isArray(history)||history.filter(v=>typeof v==="number"&&Number.isFinite(v)).length<2){line(w,"Historial insuficiente",10,p.muted);return;}
  const W=family==="small"?130:280,H=family==="large"?66:30,d=new DrawContext();
  d.size=new Size(W,H);d.opaque=false;d.respectScreenScale=true;
  const values=history.filter(v=>typeof v==="number"&&Number.isFinite(v)),lo=Math.min(...values),hi=Math.max(...values);
  let path=new Path(),started=false;
  history.forEach((v,i)=>{if(typeof v!=="number"||!Number.isFinite(v)){started=false;return;}const point=new Point(3+i*(W-6)/Math.max(1,history.length-1),hi===lo?H/2:3+(hi-v)*(H-6)/(hi-lo));if(started)path.addLine(point);else path.move(point);started=true;});
  d.addPath(path);d.setStrokeColor(p.accent);d.setLineWidth(2.4);d.strokePath();
  const img=w.addImage(d.getImage());img.imageSize=new Size(W,H);
}
function bar(w,util,p){
  if(typeof util!=="number"||!Number.isFinite(util)){line(w,"Sin límite registrado",10,p.muted);return;}
  const W=family==="small"?126:276,H=7,d=new DrawContext();d.size=new Size(W,H);d.opaque=false;d.respectScreenScale=true;
  d.setFillColor(p.track);d.fillRect(new Rect(0,0,W,H));
  const used=Math.min(100,Math.max(0,util));d.setFillColor(util>=90?p.red:util>=60?p.amber:p.green);if(used>0)d.fillRect(new Rect(0,0,W*used/100,H));
  const i=w.addImage(d.getImage());i.imageSize=new Size(W,H);
}
function render(result){
  const w=new ListWidget(),s=result.data?.snapshot,p=colors(s);w.backgroundColor=p.bg;w.setPadding(12,13,11,13);
  w.url=APP;w.refreshAfterDate=new Date(now()+30*60000);
  line(w,"viver  /  "+(TITLES[mode]||"Widgets"),11,p.muted,"semibold");w.addSpacer(5);
  if(!TYPES.includes(mode)){line(w,"Parámetro inválido",17,p.ink,"bold",2);line(w,TYPES.join(" · "),10,p.muted,"normal",4);return w;}
  if(!s){line(w,result.error||"No disponible",17,p.ink,"bold",3);w.addSpacer();line(w,"Abre viver o Scriptable",10,p.muted);return w;}
  const age=now()-Date.parse(result.data.updated_at),stale=age>48*3600000;
  if(mode==="patrimonio"||mode==="wallet"||mode==="intelligence"){
    if(stale){line(w,"Actualización pendiente",17,p.ink,"bold",2);w.addSpacer();line(w,"Abre viver para publicar un nuevo corte.",11,p.muted,"normal",3);return w;}
  }
  const small=family==="small";
  if(mode==="patrimonio"){
    const a=s.patrimonio||{};line(w,"Patrimonio neto",11,p.muted);
    line(w,money(a.net),small?24:34,p.ink,"bold");
    line(w,a.variation==null&&a.delta!=null?(a.delta>0?"+":"")+money(a.delta):change(a.variation),12,a.delta>0?p.green:a.delta<0?p.red:p.muted,"semibold");
    w.addSpacer(4);chart(w,a.history,p);
  }else if(mode==="wallet"){
    const a=s.wallet||{};line(w,"Crédito disponible",11,p.muted);line(w,money(a.available),small?23:34,p.green,"bold");
    w.addSpacer(7);line(w,a.util==null?"Utilización no disponible":"Utilización · "+a.util.toFixed(1)+"%",11,p.muted,"semibold");w.addSpacer(4);bar(w,a.util,p);
  }else if(mode==="intelligence"){
    const found=(s.intelligence||[]).filter(x=>x.expires>=day());
    const a=found[0];if(!a)line(w,"Sin hallazgos vigentes",17,p.ink,"semibold",3);
    else {const tone=a.priority==="critical"?p.red:a.priority==="attention"?p.amber:a.priority==="recognition"?p.green:p.accent;
      line(w,a.priority==="critical"?"ATENCIÓN PRIORITARIA":"HALLAZGO",10,tone,"semibold");
      line(w,a.title,small?15:21,p.ink,"bold",small?3:2);
      if(!small)line(w,a.explanation||"",12,p.muted,"normal",3);
      if(a.action)line(w,a.action,11,tone,"semibold",small?2:1);
      if(family==="large")for(const f of found.slice(1,3)){w.addSpacer(8);line(w,f.title,15,p.ink,"semibold",2);if(f.action)line(w,f.action,11,p.muted,"normal",2);}
    }
  }else{
    const a=(s.frases||[]).find(f=>f.date===day());line(w,"FRASE DEL DÍA",10,p.accent,"semibold");w.addSpacer(5);
    line(w,a?"«"+a.text+"»":"Abre viver para renovar las frases.",small?16:24,p.ink,"semibold",small?5:6);
  }
  w.addSpacer();line(w,mode==="frases"?day():(result.offline?"Sin conexión · ":"Corte · ")+String(s.date||"—"),9,p.muted);
  return w;
}
async function main(){
  if(!config.runsInWidget){
    const a=new Alert();a.title="viver · Widgets de iOS";a.message="Configura una sola conexión para los cuatro widgets.";
    a.addAction(Keychain.contains(TOKEN)?"Cambiar código":"Conectar");a.addAction("Vista previa");a.addDestructiveAction("Eliminar conexión local");a.addCancelAction("Cancelar");
    const choice=await a.presentAlert();if(choice<0)return;
    if(choice===2){reset();return;}if(choice===0){try{if(!await connect())return;}catch(e){const b=new Alert();b.title="No se pudo conectar";b.message=e.message;b.addAction("Aceptar");await b.presentAlert();return;}}
    const w=render(await getSnapshot());await w.presentSmall();return;
  }
  Script.setWidget(render(await getSnapshot()));
}
await main();Script.complete();
