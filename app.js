'use strict';
/* ================= Utilidades ================= */
const LOCKERS=71, KEY_FEE=800;
const METHODS=['Efectivo','Transferencia','Tarjeta'];
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD'}).format(n/100);
const pesos=n=>new Intl.NumberFormat('es-CO',{maximumFractionDigits:0}).format(n)+' COP';
const num=c=>(c/100).toFixed(2).replace('.',',');
const TZ='America/Guayaquil';
const day=d=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
const time=d=>new Intl.DateTimeFormat('es-EC',{timeZone:TZ,hour:'2-digit',minute:'2-digit'}).format(new Date(d));
const longDay=ymd=>{const t=new Intl.DateTimeFormat('es-EC',{timeZone:TZ,weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(ymd+'T12:00:00-05:00'));return t[0].toUpperCase()+t.slice(1)};
const today=()=>day(Date.now()), now=()=>new Date().toISOString();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
// Acepta "7", "7,50" o "7.50". Devuelve centavos (NaN si no es válido).
const parseUsd=s=>{const t=String(s).trim().replace(',','.');return /^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t)?Math.round(Number(t)*100):NaN};
// Acepta "50000" o "50.000".
const parseCop=s=>{const t=String(s).trim().replace(/[.,\s]/g,'');return /^\d+$/.test(t)?Number(t):NaN};

/* ================= Datos ================= */
function migrate(d){
  d.visits??=[];d.prices??={};d.extra??=[];d.noKey??=[];d.bandLog??=[];d.rate??=3500;d.names??={};d.users??=[];
  for(const b of d.bandLog)b.id??=uid();
  for(const v of d.visits){
    v.allKeys??=[...v.keys];v.lostKeys??=[];v.held??=[];
    for(const i of v.items){i.option??='';i.paid??=v.out?i.qty:0}
    if(!v.payments){
      v.payments=[];
      const pay=(type,at,total,method,lines)=>v.payments.push({id:uid(),at,user:'',type,total,lines,parts:total?[{method:METHODS.includes(method)?method:'Efectivo',currency:'USD',amount:total,usd:total}]:[]});
      pay('entry',v.in,v.entry,v.entryMethod,[]);
      if(v.out&&v.items.length)pay('account',v.out,v.items.reduce((s,i)=>s+i.price*i.qty,0),v.foodMethod,v.items.map(i=>({name:label(i),area:i.area,price:i.price,qty:i.qty})));
    }
  }
  d.version=2;return d;
}
const label=i=>i.name+(i.option?' · '+i.option:'');
let db=migrate({}),storageOK=true,loginUsers=[],booting=true,loginBusy=false;
// Los datos viven en la nube (Supabase). `save()` envía lo que cambió; ver cloud.js.
function save(){cloud.push()}

let userId=null;
const isAdmin=()=>me()?.role==='admin';
const me=()=>db.users.find(u=>u.id===userId);
const userName=id=>db.users.find(u=>u.id===id)?.name??'';

const active=()=>db.visits.filter(v=>!v.out);
const occupancy=()=>new Map(active().flatMap(v=>v.keys.map(k=>[k,v])));
const count=v=>v.adults+v.kids+v.free;
const food=(v,a)=>v.items.filter(i=>!a||i.area===a).reduce((s,i)=>s+i.price*i.qty,0);
const pending=(v,a)=>v.items.filter(i=>!a||i.area===a).reduce((s,i)=>s+i.price*(i.qty-i.paid),0);
const fees=v=>v.lostKeys.length*KEY_FEE;
const total=v=>v.entry+food(v)+fees(v);
const freeCount=()=>{const o=occupancy();return LOCKERS-o.size-db.noKey.filter(k=>!o.has(k)).length};
// Vuelto guardado: dinero que dejó el cliente y todavía no se ha usado ni devuelto.
const sumUsd=list=>list.reduce((s,p)=>s+p.usd,0);
const held=v=>sumUsd(v.held);
const balance=v=>held(v)-pending(v);
// Saca de una lista de dinero el valor pedido (en centavos de dólar) respetando forma y moneda.
function takeParts(list,value){
  const taken=[];
  while(value>0&&list.length){
    const p=list[0],use=Math.min(value,p.usd);
    const amount=use===p.usd?p.amount:Math.round(p.amount*use/p.usd);
    taken.push({method:p.method,currency:p.currency,amount,usd:use});
    p.usd-=use;p.amount-=amount;value-=use;
    if(p.usd<=0)list.shift();
  }
  return taken;
}
const balanceText=v=>{const b=balance(v);return b>0?'Devolver '+money(b):b<0?'Falta '+money(-b):'Al día'};
const balancePill=v=>'<span class="pill '+(balance(v)<0?'red':balance(v)>0?'orange':'gray')+'">'+balanceText(v)+'</span>';
function balanceBox(v){
  const b=balance(v);
  return '<div class="saldo '+(b<0?'owe':b>0?'give':'')+'">'+row('Dinero a favor del cliente',money(held(v)))+row('Consumo sin pagar',money(pending(v)))+'<div class="row result"><b>'+(b>0?'Hay que devolverle':b<0?'Le falta pagar':'Está al día')+'</b><strong>'+money(Math.abs(b))+'</strong></div>'+(b?'<small>En pesos: '+pesos(toCop(Math.abs(b)))+'</small>':'')+'</div>';
}
const catalog=()=>[...MENU,...db.extra].map(p=>({...p,name:db.names[p.id]??p.name,price:db.prices[p.id]??p.price}));

/* ================= Interfaz general ================= */
let page='home',search='',area='Kroky',category='Todas',menuSearch='',priceSearch='',selected=null;
let reportDay=today(),histFrom='',histTo='',historySearch='',draftKeys=new Set(),editId=null,marking=false,payDue=0;
const routes=[['home','Panel de control','<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],['visits','Clientes activos','<circle cx="10" cy="7" r="3"/><path d="M3 21v-3a7 7 0 0 1 14 0v3M17 4a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>'],['lockers','Casilleros','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18M8 8h1m7 8h1"/>'],['menu','Menús y pedidos','<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M20 3c-4 0-5 4-5 8h5m0-8v18"/>'],['cash','Cierre de caja','<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h1m10 0h1"/>'],['history','Historial','<path d="M8 3H4v18h16V3h-4M8 3v4h8V3M8 12h8m-8 4h8"/>'],['settings','Configuración','<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>']];
const svg=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>$('#toast').classList.remove('show'),3500)}
const btn=(text,action,extra='',cls='')=>'<button type="button" class="'+cls+'" data-action="'+action+'" '+extra+'>'+text+'</button>';
const submit=(text,extra='')=>'<button type="submit" class="primary" '+extra+'>'+text+'</button>';
const empty=(title,desc)=>'<div class="empty"><div class="empty-symbol">◇</div><strong>'+title+'</strong>'+desc+'</div>';
const stats=(l,value,sub,icon)=>'<div class="card"><div class="stat-top"><span class="stat-label">'+l+'</span><span class="stat-icon">'+icon+'</span></div><div class="stat-value">'+value+'</div><small>'+sub+'</small></div>';
const line=(a,b)=>'<div class="cash-line row"><span>'+a+'</span><b>'+b+'</b></div>';
const row=(a,b)=>'<div class="row"><span>'+a+'</span><b>'+b+'</b></div>';
const keyChips=keys=>'<div class="keys">'+keys.map(k=>'<span class="key">'+k+'</span>').join('')+'</div>';
function go(p){page=p;marking=false;render();window.scrollTo(0,0)}
function render(){
  const u=me();
  document.documentElement.dataset.theme=u?.theme??'light';
  document.body.classList.toggle('locked',!u);
  if(!u){renderLogin();return}
  $('#who').textContent=u.name;
  $('#nav').innerHTML=routes.map(([id,l,icon])=>'<button data-page="'+id+'" class="'+(page===id?'active':'')+'">'+svg(icon)+l+'</button>').join('');
  $('#page-title').textContent=routes.find(r=>r[0]===page)[1];
  $('#today').textContent=longDay(today());
  $('#content').innerHTML=({home,visits,lockers,menu,cash,history,settings})[page]();
  if(!storageOK)$('#content').insertAdjacentHTML('afterbegin','<div class="banner">Sin conexión con la nube. Los cambios se guardarán solos cuando vuelva la conexión; no cierres esta ventana.</div>');
}
function renderLogin(){
  if(!cloud.ready){$('#login').innerHTML='<div class="login-box"><form novalidate><h2>Falta conectar la base de datos</h2><p>Abre <b>config.js</b> y pega la URL y la clave de tu proyecto de Supabase. Los pasos están en LEEME.md.</p></form></div>';return}
  if(booting){$('#login').innerHTML='<div class="login-box"><form novalidate><h2>Conectando…</h2><p>Un momento.</p></form></div>';return}
  if(!loginUsers.length){$('#login').innerHTML='<div class="login-box"><form novalidate><h2>No hay usuarios</h2><p>Ejecuta supabase/schema.sql en Supabase después de crear los usuarios (ver LEEME.md).</p></form></div>';return}
  $('#login').innerHTML='<div class="login-box"><div class="login-art"><span class="logo">≈</span><div><h1>Piedras del Caribe</h1><p>Sauna · Administración</p></div><ul><li>Ingresos y casilleros</li><li>Pedidos de Kroky y Fortaleza</li><li>Caja en dólares y pesos</li></ul></div><form id="login-form" novalidate><div><h2>Bienvenido</h2><p>Elige tu usuario e ingresa la contraseña.</p></div><div class="users" role="radiogroup" aria-label="Usuario">'+loginUsers.map((u,n)=>'<label class="user-card"><input type="radio" name="login-user" value="'+esc(u.id)+'" '+(n?'':'checked')+'><span class="avatar">'+(u.id==='u4'?'★':n+1)+'</span><span>'+esc(u.name)+'</span></label>').join('')+'</div><label>Contraseña<div class="pass"><input id="login-pass" type="password" autocomplete="current-password" placeholder="••••">'+btn('Ver','show-pass')+'</div></label>'+submit('Ingresar')+'</form></div>';
}
function modal(html){$('#modal-body').innerHTML=html;if(!$('#modal').open)$('#modal').showModal()}
function closeModal(){if($('#modal').open)$('#modal').close();editId=null}
const modalHead=(title,sub='')=>'<div class="modal-head"><div><h2>'+title+'</h2><small>'+sub+'</small></div>'+btn('×','close','aria-label="Cerrar"','close')+'</div>';
// Muestra los errores dentro del formulario, sin ventanas emergentes.
function fail(form,msg){form.querySelector('.error')?.remove();form.insertAdjacentHTML('beforeend','<div class="error" role="alert">'+esc(msg)+'</div>');form.querySelector('.error').scrollIntoView({block:'nearest'})}

/* ================= Pagos (efectivo, transferencia, mixto, USD/COP) ================= */
const toCop=c=>Math.round(c*db.rate/10000)*100; // redondeado a 100 pesos
const fromCop=p=>Math.round(p/db.rate*100);
const options=list=>list.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('');
const CUR=[['USD','en dólares'],['COP','en pesos']];
const payRow=(id,title,extra='')=>'<div class="pay-row"><div class="pay-name"><label for="'+id+'">'+title+'</label>'+extra+'</div><div class="pay-value"><input id="'+id+'" inputmode="decimal" autocomplete="off" placeholder="0">'+btn('Completar','pay-fill','data-target="'+id+'"')+'</div></div>';
function payFields(){
  return '<div class="form-block" id="pay-box"><h3>Forma de pago</h3><small>Escribe cuánto paga en cada forma. Puedes usar una o varias.</small><div class="pay">'+payRow('pay-usd','Efectivo ($)')+payRow('pay-cop','Efectivo en pesos')+payRow('pay-transfer','Transferencia','<select id="pay-transfer-cur" aria-label="Moneda de la transferencia">'+options(CUR)+'</select>')+payRow('pay-card','Tarjeta ($)')+'</div><div class="banner" id="pay-info" role="status"></div></div>';
}
// Primero se aplica tarjeta y transferencia; el efectivo cubre el resto y puede dar cambio.
function readPayment(){
  if(payDue===0)return {parts:[],extra:[],rest:0};
  const raw=id=>$('#'+id).value.trim(),read=(id,parse)=>raw(id)?parse(raw(id)):0;
  const transferCur=$('#pay-transfer-cur').value;
  const card=read('pay-card',parseUsd),transfer=read('pay-transfer',transferCur==='COP'?parseCop:parseUsd),usd=read('pay-usd',parseUsd),cop=read('pay-cop',parseCop);
  if([card,transfer,usd,cop].some(isNaN))return {error:'Revisa los valores: solo números.',rest:payDue};
  const parts=[];let rest=payDue,changeUsd=0,changeCop=0;
  const copValue=p=>p===toCop(rest)?rest:fromCop(p);
  const add=(method,currency,amount,value)=>{if(value>0){parts.push({method,currency,amount,usd:value});rest-=value}};
  if(card>rest)return {error:'La tarjeta es mayor que el total.',rest};
  add('Tarjeta','USD',card,card);
  if(transfer){
    const value=transferCur==='COP'?copValue(transfer):transfer;
    if(value>rest)return {error:'La transferencia es mayor que lo que falta.',rest};
    add('Transferencia',transferCur,transfer,value);
  }
  const usedUsd=Math.min(usd,rest);changeUsd=usd-usedUsd;add('Efectivo','USD',usedUsd,usedUsd);
  if(cop){
    const value=copValue(cop);
    if(value>=rest){const used=Math.min(cop,toCop(rest));changeCop=cop-used;add('Efectivo','COP',used,rest)}
    else add('Efectivo','COP',cop,value);
  }
  // Diferencias de un centavo por el redondeo de los pesos.
  const last=parts[parts.length-1];
  if(rest>0&&rest<=2&&last?.currency==='COP'){last.usd+=rest;rest=0}
  if(rest>0)return {error:parts.length?'Falta '+money(rest)+' ('+pesos(toCop(rest))+').':'Escribe cuánto paga.',rest};
  const change=[changeUsd&&money(changeUsd),changeCop&&pesos(changeCop)].filter(Boolean).join(' y ');
  const extra=[];
  if(changeUsd)extra.push({method:'Efectivo',currency:'USD',amount:changeUsd,usd:changeUsd});
  if(changeCop&&fromCop(changeCop))extra.push({method:'Efectivo',currency:'COP',amount:changeCop,usd:fromCop(changeCop)});
  return {parts,extra,rest:0,info:'Pago completo'+(change?' · Vuelto: '+change:'')+'.'};
}
function updatePay(){
  if(!$('#pay-box'))return;
  $('#pay-box').hidden=payDue===0;
  const r=readPayment();
  $('#pay-info').textContent=(r.error||r.info||'')+' Total '+money(payDue)+' = '+pesos(toCop(payDue))+' (1 USD = '+pesos(db.rate)+')';
}
// Pone en una casilla exactamente lo que falta.
function fillPay(id){
  const input=$('#'+id);input.value='';
  const rest=readPayment().rest,inPesos=id==='pay-cop'||(id==='pay-transfer'&&$('#pay-transfer-cur').value==='COP');
  if(rest>0)input.value=inPesos?String(toCop(rest)):num(rest);
  input.dispatchEvent(new Event('input',{bubbles:true}));
}
function addPayment(v,type,amount,parts,lines,split=false){v.payments.push({id:uid(),at:now(),user:userId,type,total:amount,parts,lines,split})}
const partText=p=>p.method+' '+(p.currency==='COP'?pesos(p.amount):money(p.amount));

/* ================= Manillas ================= */
// Disponibles al final de una fecha: última cantidad guardada menos lo entregado después.
function bandsLeft(date=today()){
  const last=db.bandLog.filter(b=>day(b.at)<=date).pop();
  if(!last)return null;
  const sold=db.visits.filter(v=>v.in>last.at&&day(v.in)<=date);
  return {adults:last.adults-sold.reduce((s,v)=>s+v.adults,0),kids:last.kids-sold.reduce((s,v)=>s+v.kids,0)};
}
function bandsCard(){
  const b=bandsLeft(),box=(t,n)=>'<div class="band '+(n!==null&&n<=10?'low':'')+'"><small>'+t+'</small><strong>'+(n??'—')+'</strong></div>';
  return '<section class="card"><div class="section-top"><div><h2>Manillas disponibles</h2><small>Se descuentan con cada ingreso</small></div></div><div class="bands">'+box('Adultos',b?b.adults:null)+box('Niños',b?b.kids:null)+'</div>'+(b&&(b.adults<0||b.kids<0)?'<div class="error">Se entregaron más manillas de las registradas. Corrige la cantidad.</div>':'')+'<div class="buttons">'+btn('+ Llegaron más','bands','data-mode="add"','primary')+btn('Corregir cantidad','bands','data-mode="set"')+'</div></section>';
}
function editBands(mode){
  const b=bandsLeft()??{adults:0,kids:0},adding=mode==='add';
  const field=(id,t,value)=>'<label>'+t+'<input id="'+id+'" inputmode="numeric" value="'+value+'" placeholder="0"></label>';
  modal(modalHead(adding?'Agregar manillas':'Corregir cantidad',adding?'Escribe cuántas manillas nuevas recibieron.':'Escribe cuántas manillas tienen ahora.')+'<form id="bands-form" data-mode="'+mode+'" novalidate>'+(adding?'<div class="banner">Ahora hay '+b.adults+' de adultos y '+b.kids+' de niños.</div>':'')+'<div class="fields">'+field('bands-adults','Adultos',adding?'':b.adults)+field('bands-kids','Niños',adding?'':b.kids)+'</div><div class="dialog-actions">'+btn('Cancelar','close')+submit('Guardar')+'</div></form>');
}
function submitBands(f){
  const read=id=>{const t=$(id).value.trim();return t===''?0:/^\d{1,6}$/.test(t)?Number(t):NaN};
  const a=read('#bands-adults'),k=read('#bands-kids');
  if(isNaN(a)||isNaN(k))return fail(f,'Escribe solo números enteros.');
  const base=f.dataset.mode==='add'?bandsLeft()??{adults:0,kids:0}:{adults:0,kids:0};
  db.bandLog.push({at:now(),user:userId,adults:base.adults+a,kids:base.kids+k});
  save();closeModal();render();toast('Manillas actualizadas');
}

/* ================= Panel y clientes ================= */
function zoneBars(){
  const o=occupancy();
  return zones.map(([start,end],i)=>{let used=0,none=0;for(let k=start;k<=end;k++){if(o.has(k))used++;else if(db.noKey.includes(k))none++}const size=end-start+1;return '<div class="zone-bar"><div class="row"><b>Zona '+(i+1)+'</b><small>'+(size-used-none)+' libres de '+size+'</small></div><div class="bar"><span class="used" style="width:'+used/size*100+'%"></span><span class="none" style="width:'+none/size*100+'%"></span></div></div>'}).join('');
}
function home(){
  const a=active(),o=occupancy(),hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const hello=hour<12?'Buenos días':hour<19?'Buenas tardes':'Buenas noches';
  const quick=(icon,title,sub,action,extra='')=>'<button type="button" class="quick" data-action="'+action+'" '+extra+'><span>'+icon+'</span><b>'+title+'</b><small>'+sub+'</small></button>';
  return '<div class="hero"><div><div class="eyebrow">'+longDay(today())+'</div><h1>'+hello+', '+esc(me().name)+'</h1><p>Todo el sauna de un vistazo: ingresos, llaves, pedidos y manillas.</p></div>'+btn('+ Registrar ingreso','new')+'</div><div class="stats">'+stats('Personas dentro',a.reduce((s,v)=>s+count(v),0),a.length+' cuentas abiertas','👥')+stats('Casilleros libres',freeCount(),'de '+LOCKERS+' en total','🟢')+stats('En uso',o.size,'Llaves entregadas','🟡')+stats('Sin llave',db.noKey.length,'No disponibles','🔴')+'</div><div class="quick-grid">'+quick('➕','Nuevo ingreso','Registrar personas','new')+quick('🍔','Tomar pedido','Kroky y Fortaleza','goto','data-target="menu"')+quick('🔑','Casilleros','Ver el mapa','goto','data-target="lockers"')+quick('🧾','Cierre de caja','Reporte del día','goto','data-target="cash"')+'</div><div class="split"><div class="stack"><section class="card"><div class="section-top"><div><h2>Clientes activos</h2><small>Últimos ingresos</small></div>'+btn('Ver todos','goto','data-target="visits"')+'</div>'+visitTable(a.slice(-6).reverse())+'</section></div><div class="stack">'+bandsCard()+'<section class="card"><h2>Casilleros por zona</h2>'+zoneBars()+legend()+'</section><section class="card"><h2>Tarifas del sauna</h2>'+line('Adultos · 8 años o más','$7,00')+line('Adultos huéspedes','$5,00')+line('Niños · 3 a 7 años','$4,00')+line('Menores de 3 años','Gratis')+line('Llave no devuelta',money(KEY_FEE))+'</section></div></div>';
}
function visitTable(list){
  return list.length?'<div class="table-wrap"><table><thead><tr><th>N° llave / pedido</th><th>Nombre y apellido</th><th>Adultos</th><th>Niños</th><th>Entrada</th><th>Consumo</th><th>Saldo</th><th></th></tr></thead><tbody>'+list.map(v=>'<tr><td>'+keyChips(v.keys)+'</td><td><b>'+esc(v.name)+'</b><br><small>'+time(v.in)+'</small></td><td>'+v.adults+'</td><td>'+(v.kids+v.free)+'</td><td>'+money(v.entry)+'</td><td><b>'+money(pending(v))+'</b></td><td>'+balancePill(v)+'</td><td>'+btn('Abrir cuenta','account','data-id="'+esc(v.id)+'"')+'</td></tr>').join('')+'</tbody></table></div>':empty('No hay clientes activos','Registra un nuevo ingreso para comenzar.');
}
const matches=(v,q)=>v.name.toLowerCase().includes(q.trim().toLowerCase())||v.allKeys.includes(Number(q));
const visitResults=()=>visitTable(active().filter(v=>matches(v,search)).reverse());
function visits(){return '<div class="section-top"><div><h1>Clientes activos</h1><p>Solo las personas que están en el sauna.</p></div><span class="pill">'+active().length+' abiertas</span></div><section class="card"><div class="toolbar"><input id="visit-search" placeholder="Buscar por nombre o número de llave" value="'+esc(search)+'">'+btn('+ Registrar','new','','primary')+'</div><div id="visit-results">'+visitResults()+'</div></section>'}

/* ================= Casilleros ================= */
const zones=[[1,16,4],[17,41,5],[42,71,6]];
const legend=()=>'<div class="legend"><span><i style="background:#9fd6ab"></i>Disponible</span><span><i style="background:#ffe680"></i>En uso</span><span><i style="background:#e5534b"></i>Sin llave</span></div>';
function zoneMarkup(mode,mini=false){
  const o=occupancy(),pick=mode==='pick';
  return '<div class="'+(mini?'mini-zones':'zones')+'">'+zones.map(([start,end,cols],i)=>{
    let cells='',free=0;
    for(let k=start;k<=end;k++){
      const v=o.get(k),none=!v&&db.noKey.includes(k),mine=v&&v.id===editId;
      if(!v&&!none)free++;
      const cls=pick&&draftKeys.has(k)?'chosen':v?'occupied':none?'nokey':'';
      const state=v?'en uso por '+v.name:none?'sin llave':'disponible';
      const disabled=pick&&(none||(v&&!mine));
      cells+='<button type="button" class="locker '+cls+'" title="'+esc(state)+'" aria-label="Llave '+k+', '+esc(state)+'" data-action="'+(pick?'pick':'locker')+'" data-key="'+k+'" '+(disabled?'disabled':'')+'>'+k+'</button>';
    }
    return '<section class="'+(mini?'':'card ')+'zone"><h3>Zona '+(i+1)+'</h3><small>'+start+'–'+end+' · '+free+' libres</small><div class="locker-grid" style="grid-template-columns:repeat('+cols+',minmax(0,1fr))">'+cells+'</div></section>';
  }).join('')+'</div>';
}
function lockers(){
  const o=occupancy(),admin=isAdmin();
  return '<div class="section-top"><div><h1>Mapa de casilleros</h1><p>Toca una llave para ver al cliente o registrar un ingreso.</p></div>'+(admin?btn(marking?'Terminar de marcar':'Marcar sin llave','toggle-mark','',marking?'primary':''):'')+'</div>'+(marking?'<div class="banner">Toca un casillero verde para marcarlo en rojo (sin llave), o uno rojo para habilitarlo.</div>':'')+'<div class="stats">'+stats('Disponibles',freeCount(),'Listos para entregar','✓')+stats('En uso',o.size,'Asignados a clientes','●')+stats('Sin llave',db.noKey.length,admin?'Puedes marcarlos aquí':'Solo '+esc(userName('u1'))+' los modifica','✕')+'</div>'+legend()+zoneMarkup('view');
}

/* ================= Ingreso ================= */
function newVisit(key=null,existing=null){
  editId=existing?.id??null;draftKeys=new Set(existing?.keys??(key?[key]:[]));
  const dis=existing?'disabled':'';
  const field=(id,text,val)=>'<label>'+text+'<input id="'+id+'" type="number" inputmode="numeric" min="0" max="200" step="1" value="'+val+'" '+dis+'></label>';
  modal(modalHead(existing?'Editar datos':'Nuevo ingreso','Registra las personas, llaves y pago inicial.')+'<form id="visit-form" novalidate><label>Nombre del cliente<input id="client-name" maxlength="100" placeholder="Nombre y apellido" value="'+esc(existing?.name??'')+'"></label><div class="form-block fields">'+field('adults','Adultos (8+)',existing?.adults??1)+field('kids','Niños (3–7)',existing?.kids??0)+'</div><div class="form-block"><label class="check"><input type="checkbox" id="hotel" '+(existing?.hotel?'checked':'')+' '+dis+'> Huésped del hotel (adultos $5,00)</label></div><div class="form-block"><h3>Llaves seleccionadas: <span id="chosen-keys"></span></h3><small>Marca una o varias llaves disponibles.</small><div id="picker">'+zoneMarkup('pick',true)+'</div></div>'+(existing?'<small>La entrada ya está cobrada; aquí puedes cambiar nombre y llaves.</small>':payFields())+'<div class="total row"><span>Entrada '+(existing?'pagada':'a cobrar ahora')+'</span><strong id="entry-total"></strong></div>'+(existing?'':'<div id="entry-change" hidden><div class="saldo give"><div class="row result"><b>Vuelto pendiente del cliente</b><strong id="entry-change-value"></strong></div><small id="entry-change-cop"></small></div><label class="check form-block"><input type="checkbox" id="give-now"> Entregar el vuelto ahora (si no, queda guardado a su favor)</label></div>')+'<div class="dialog-actions">'+btn('Cancelar','close')+submit(existing?'Guardar cambios':'Confirmar ingreso y pago')+'</div></form>');
  updateDraft();
}
const entryPrice=(a,k,hotel)=>a*(hotel?500:700)+k*400;
function updateDraft(){
  const v=editId&&db.visits.find(v=>v.id===editId);
  const t=v?v.entry:entryPrice(Number($('#adults').value)||0,Number($('#kids').value)||0,$('#hotel').checked);
  $('#chosen-keys').textContent=[...draftKeys].sort((a,b)=>a-b).join(', ')||'Ninguna';
  $('#entry-total').textContent=money(t);
  payDue=v?0:t;updatePay();
  if(!v){
    const extra=readPayment().extra??[],value=sumUsd(extra);
    $('#entry-change').hidden=!value;$('#entry-change-value').textContent=money(value);
    $('#entry-change-cop').textContent=extra.map(p=>p.currency==='COP'?pesos(p.amount):money(p.amount)).join(' y ');
  }
}
function submitVisit(f){
  const name=$('#client-name').value.trim(),[adults,kids]=['#adults','#kids'].map(s=>Number($(s).value||0)),free=0;
  const keys=[...draftKeys].sort((a,b)=>a-b),o=occupancy();
  if(!name)return fail(f,'Escribe el nombre del cliente.');
  if(![adults,kids].every(n=>Number.isInteger(n)&&n>=0&&n<=200)||adults+kids===0)return fail(f,'Revisa el número de personas.');
  if(!keys.length)return fail(f,'Selecciona al menos una llave.');
  if(keys.some(k=>(o.has(k)&&o.get(k).id!==editId)||db.noKey.includes(k)))return fail(f,'Una de las llaves ya no está disponible. Elige otra.');
  if(editId){
    const v=active().find(v=>v.id===editId);if(!v)return closeModal();
    // Las llaves cambiadas por error se reemplazan; las ya devueltas se conservan en el registro.
    v.allKeys=[...new Set([...v.allKeys.filter(k=>!v.keys.includes(k)),...keys])].sort((a,b)=>a-b);
    Object.assign(v,{name,keys});save();closeModal();render();toast('Registro actualizado');return;
  }
  const hotel=$('#hotel').checked,entry=entryPrice(adults,kids,hotel);
  payDue=entry;const pay=readPayment();if(pay.error)return fail(f,pay.error);
  const v={id:uid(),name,adults,kids,free,hotel,entry,keys,allKeys:[...keys],lostKeys:[],notes:'',in:now(),out:null,items:[],payments:[],held:$('#give-now').checked?[]:pay.extra};
  addPayment(v,'entry',entry,pay.parts,[]);db.visits.push(v);save();closeModal();go('visits');toast(held(v)?'Ingreso registrado. Vuelto pendiente: '+money(held(v)):'Ingreso registrado y entrada cobrada');
}

/* ================= Cuenta ================= */
function account(id){
  const v=db.visits.find(v=>v.id===id);if(!v)return closeModal();
  const closed=!!v.out,d='data-id="'+esc(v.id)+'"';
  modal(modalHead(esc(v.name),'Llaves '+(closed?v.allKeys:v.keys).join(', ')+' · '+count(v)+' personas · '+day(v.in)+' '+time(v.in))+'<div class="fields"><div><small>Adultos / Niños</small><h3>'+v.adults+' / '+(v.kids+v.free)+'</h3></div><div><small>Tarifa</small><h3>'+(v.hotel?'Huésped del hotel':'General')+'</h3></div></div>'+line('Entrada <span class="pill">Pagada</span>',money(v.entry))+line('Kroky',money(food(v,'Kroky')))+line('Fortaleza',money(food(v,'Fortaleza')))+(v.lostKeys.length?line('Llaves no devueltas ('+v.lostKeys.join(', ')+')',money(fees(v))):'')+'<div class="form-block detail"><h3>Detalle de consumo</h3>'+orderItems(v,!closed)+'</div><div class="form-block"><h3>Pagos realizados</h3>'+v.payments.filter(p=>p.parts.length).map(p=>line((p.type==='entry'?'Entrada':p.split?'Pago separado':'Cuenta')+' · '+time(p.at)+' · '+p.parts.map(partText).join(' + '),money(p.total))).join('')+'</div><div class="total">'+row('Total de la visita','<strong>'+money(total(v))+'</strong>')+'</div>'+(closed?'':balanceBox(v)+(held(v)?'<div class="buttons">'+btn('Entregar vuelto ahora','give-back',d)+'</div>':''))+'<div class="dialog-actions">'+(closed?btn('Borrar','delete-visit',d,'danger')+btn('Modificar','fix-visit',d)+btn('Imprimir cuenta','print',d):btn('Editar datos','edit',d)+btn('Agregar consumo','order',d)+btn('Pagar por separado','split',d)+btn('Cobrar y liberar llaves','checkout',d,'primary'))+'</div>');
}
function orderItems(v,editable){
  if(!v.items.length)return '<small>Sin consumo registrado.</small>';
  return v.items.map((i,n)=>'<div class="order-line"><div><b>'+(n+1)+'. '+esc(label(i))+'</b><br><small>'+esc(i.area)+' · '+money(i.price)+' × '+i.qty+(i.paid?' · <b>'+i.paid+' pagado(s)</b>':'')+'</small></div><div style="text-align:right"><b>'+money(i.price*i.qty)+'</b>'+(editable?'<div class="counter">'+btn('−','qty','data-id="'+esc(v.id)+'" data-index="'+n+'" data-delta="-1" '+(i.qty<=i.paid?'disabled':''))+'<span>'+i.qty+'</span>'+btn('+','qty','data-id="'+esc(v.id)+'" data-index="'+n+'" data-delta="1"')+'</div>':'')+'</div></div>').join('');
}
// Pagar por separado: cada persona elige cantidades; al confirmar queda lo que sobra para la siguiente.
function splitPay(id){
  const v=active().find(v=>v.id===id);if(!v)return;
  const items=v.items.map((i,n)=>[i,n]).filter(([i])=>i.qty>i.paid);
  const done=v.payments.filter(p=>p.split),d='data-id="'+esc(id)+'"';
  const stepper=(i,n)=>'<div class="stepper">'+btn('−','step','data-delta="-1" aria-label="Quitar uno"')+'<input class="split-qty" data-index="'+n+'" data-max="'+(i.qty-i.paid)+'" inputmode="numeric" value="0" aria-label="Cantidad de '+esc(label(i))+'">'+btn('+','step','data-delta="1" aria-label="Agregar uno"')+btn('Todo','step','data-delta="all"')+'</div>';
  modal(modalHead('Pagar por separado · Persona '+(done.length+1),esc(v.name)+' · Llaves '+v.keys.join(', '))+(done.length?'<div class="banner">'+done.map((p,n)=>'<div class="row"><span>✓ Persona '+(n+1)+': '+p.lines.map(l=>l.qty+' '+esc(l.name)).join(', ')+'</span><b>'+money(p.total)+'</b></div>').join('')+'</div>':'')+'<form id="split-form" data-id="'+esc(id)+'" novalidate><div class="section-top"><div><h3>¿Qué paga esta persona?</h3><small>Elige la cantidad de cada producto.</small></div>'+(items.length?btn('Marcar todo lo que queda','split-all'):'')+'</div>'+(items.length?items.map(([i,n])=>'<div class="pick-line"><div><b>'+esc(label(i))+'</b><br><small>'+money(i.price)+' c/u · quedan '+(i.qty-i.paid)+'</small></div>'+stepper(i,n)+'<b class="line-total" data-index="'+n+'"></b></div>').join(''):'<small>No queda consumo pendiente.</small>')+'<div class="total"><div class="row"><b>Paga esta persona</b><strong id="due-total"></strong></div>'+row('Queda para después','<span id="split-rest"></span>')+'</div><div class="form-block"><h3>Llaves</h3><small>Si esta persona se va, indica qué pasó con su llave.</small>'+v.keys.map(k=>'<div class="pick-line two"><b>Llave '+k+'</b><select class="split-key" data-key="'+k+'" aria-label="Estado de la llave '+k+'">'+options([['use','Sigue en uso'],['back','Devolvió'],['lost','No devolvió (+$8)']])+'</select></div>').join('')+'</div>'+(held(v)?'<label class="check form-block"><input type="checkbox" id="use-held"> Usar el dinero a favor ('+money(held(v))+') en este cobro</label>':'')+payFields()+'<label class="check form-block"><input type="checkbox" id="give-now"> Entregar el vuelto ahora (si no, queda guardado)</label><div class="dialog-actions">'+btn('Volver','account',d)+submit('Cobrar a esta persona')+'</div></form>');
  updateSplit();
}
function splitSelection(v){
  const picks=$$('.split-qty').map(s=>({i:v.items[s.dataset.index],n:s.dataset.index,qty:Math.min(Number(s.dataset.max),Math.max(0,Math.floor(Number(s.value)||0)))})).filter(x=>x.qty>0);
  const keys=$$('.split-key').map(s=>({k:Number(s.dataset.key),state:s.value}));
  const lost=keys.filter(x=>x.state==='lost').map(x=>x.k),back=keys.filter(x=>x.state==='back').map(x=>x.k);
  const items=picks.reduce((s,x)=>s+x.i.price*x.qty,0);
  return {picks,lost,back,items,due:items+lost.length*KEY_FEE};
}
function updateSplit(){
  const v=db.visits.find(v=>v.id===$('#split-form').dataset.id);
  $$('.split-qty').forEach(s=>{if(Number(s.value)>Number(s.dataset.max))s.value=s.dataset.max});
  const sel=splitSelection(v);payDue=sel.due-($('#use-held')?.checked?Math.min(held(v),sel.due):0);
  $$('.line-total').forEach(el=>{const x=sel.picks.find(x=>x.n===el.dataset.index);el.textContent=money(x?x.i.price*x.qty:0)});
  $('#due-total').textContent=money(sel.due);$('#split-rest').textContent=money(pending(v)-sel.items);updatePay();
}
function checkout(id){
  const v=active().find(v=>v.id===id);if(!v)return;
  modal(modalHead('Cobrar y liberar llaves',esc(v.name))+'<form id="checkout-form" data-id="'+esc(id)+'" novalidate>'+line('Entrada (ya pagada)',money(v.entry))+line('Kroky pendiente',money(pending(v,'Kroky')))+line('Fortaleza pendiente',money(pending(v,'Fortaleza')))+'<div class="form-block"><h3>Marca las llaves que devolvieron</h3><small>Cada llave sin marcar se cobra '+money(KEY_FEE)+' y el casillero queda en rojo.</small>'+v.keys.map(k=>'<div class="cash-line"><label class="check"><input type="checkbox" class="returned" value="'+k+'"> Devolvió la llave '+k+'</label></div>').join('')+'<div class="gap"></div>'+btn('Devolvieron todas','all-keys')+'</div>'+line('Cargo por llaves no devueltas','<span id="key-fee"></span>')+'<div id="checkout-result"></div>'+payFields()+'<div class="dialog-actions">'+btn('Volver','account','data-id="'+esc(id)+'"')+submit('Confirmar pago y salida')+'</div></form>');
  updateCheckout();
}
const lostFromCheckout=()=>$$('.returned').filter(c=>!c.checked).map(c=>Number(c.value));
function updateCheckout(){
  const v=db.visits.find(v=>v.id===$('#checkout-form').dataset.id),fee=lostFromCheckout().length*KEY_FEE;
  const due=pending(v)+fee,saved=held(v),diff=saved-due;
  payDue=Math.max(0,-diff);$('#key-fee').textContent=money(fee);updatePay();
  const give=diff>0?diff:sumUsd(readPayment().extra??[]);
  $('#checkout-result').innerHTML='<div class="saldo '+(payDue?'owe':give?'give':'')+'">'+row('Consumo y llaves',money(due))+row('Dinero a favor del cliente',money(saved))+'<div class="row result"><b>'+(payDue?'Le falta pagar':'Hay que devolverle')+'</b><strong>'+money(payDue||Math.max(0,diff))+'</strong></div>'+(payDue&&give?row('<b>Vuelto de este pago</b>','<b>'+money(give)+'</b>'):'')+(payDue||give?'<small>En pesos: '+pesos(toCop(payDue||give))+'</small>':'')+'</div>';
}
// Registra el pago, libera las llaves y cierra la cuenta si ya no queda nada.
function settle(f,v,picks,lost,back,close){
  const remaining=v.keys.filter(k=>!lost.includes(k)&&!back.includes(k));
  const items=picks.reduce((s,x)=>s+x.i.price*x.qty,0),amount=items+lost.length*KEY_FEE;
  const left=pending(v)-items,done=close||!remaining.length;
  if(!remaining.length&&left>0)return fail(f,'Queda consumo sin pagar: deja al menos una llave en uso o usa "Cobrar y liberar llaves".');
  const fromHeld=close||$('#use-held')?.checked?Math.min(held(v),amount):0;
  payDue=amount-fromHeld;const pay=readPayment();if(pay.error)return fail(f,pay.error);
  const parts=[...takeParts(v.held,fromHeld),...pay.parts];
  const lines=picks.map(x=>({name:label(x.i),area:x.i.area,price:x.i.price,qty:x.qty}));
  for(const k of lost){lines.push({name:'Llave '+k+' no devuelta',area:'Llaves',price:KEY_FEE,qty:1});v.lostKeys.push(k);if(!db.noKey.includes(k))db.noKey.push(k)}
  for(const x of picks)x.i.paid+=x.qty;
  if(lines.length)addPayment(v,'account',amount,parts,lines,!close);
  v.keys=remaining;
  let give=0;
  if(done){give=held(v)+sumUsd(pay.extra);v.held=[];v.out=now()}
  else if($('#give-now')?.checked)give=sumUsd(pay.extra);
  else v.held.push(...pay.extra);
  save();render();
  const giveText=give?' Devuelva '+money(give)+' al cliente.':'';
  if(done){closeModal();go('visits');toast('Cuenta cerrada.'+giveText)}else{pending(v)>0?splitPay(v.id):account(v.id);$('#modal').scrollTop=0;toast('Pago registrado: '+money(amount)+'.'+giveText)}
}

/* ================= Modificar o borrar del historial ================= */
function fixVisit(id){
  const v=db.visits.find(v=>v.id===id);if(!v||!v.out)return;
  const field=(fid,t,val,mode='numeric')=>'<label>'+t+'<input id="'+fid+'" inputmode="'+mode+'" value="'+esc(val)+'"></label>';
  modal(modalHead('Modificar registro',longDay(day(v.out)))+'<form id="fix-form" data-id="'+esc(id)+'" novalidate><label>Nombre del cliente<input id="fix-name" maxlength="100" value="'+esc(v.name)+'"></label><div class="form-block fields">'+field('fix-adults','Adultos',v.adults)+field('fix-kids','Niños',v.kids)+'</div><label class="form-block">N° de llaves (separadas por coma)<input id="fix-keys" value="'+v.allKeys.join(', ')+'"></label><label class="check form-block"><input type="checkbox" id="fix-hotel" '+(v.hotel?'checked':'')+'> Huésped del hotel</label>'+(v.items.length?'<div class="form-block"><h3>Consumo</h3><small>Pon 0 para quitar un producto.</small>'+v.items.map((i,n)=>'<div class="pick-line two"><div><b>'+esc(label(i))+'</b><br><small>'+money(i.price)+' c/u</small></div><input class="fix-qty" data-index="'+n+'" inputmode="numeric" value="'+i.qty+'" aria-label="Cantidad de '+esc(label(i))+'"></div>').join('')+'</div>':'')+(v.lostKeys.length?'<div class="form-block"><h3>Cargos de llaves</h3>'+v.lostKeys.map(k=>'<label class="check"><input type="checkbox" class="fix-lost" value="'+k+'" checked> Cobrar llave '+k+' no devuelta</label>').join('')+'</div>':'')+'<div class="total">'+row('Total anterior',money(total(v)))+row('Total nuevo','<strong id="fix-total"></strong>')+'</div><label class="check form-block"><input type="checkbox" id="fix-pay"> Corregir la forma de pago</label>'+payFields()+'<div class="dialog-actions">'+btn('Cancelar','close')+submit('Guardar cambios')+'</div></form>');
  updateFix();
}
function fixValues(v){
  const whole=t=>/^\d{1,3}$/.test(String(t).trim())?Number(t):NaN;
  const adults=whole($('#fix-adults').value),kids=whole($('#fix-kids').value),hotel=$('#fix-hotel').checked;
  const qty=$$('.fix-qty').map(i=>whole(i.value)),lost=$$('.fix-lost').filter(c=>c.checked).map(c=>Number(c.value));
  const samePeople=adults===v.adults&&kids===v.kids&&hotel===v.hotel;
  const entry=samePeople?v.entry:entryPrice(adults,kids,hotel);
  const items=v.items.map((i,n)=>({...i,qty:qty[n],paid:qty[n]}));
  const newTotal=entry+items.reduce((s,i)=>s+i.price*i.qty,0)+lost.length*KEY_FEE;
  const valid=![adults,kids,...qty].some(isNaN);
  const moneyChanged=entry!==v.entry||lost.length!==v.lostKeys.length||items.some((i,n)=>i.qty!==v.items[n].qty);
  return {adults,kids,hotel,entry,items,lost,newTotal,valid,moneyChanged};
}
function updateFix(){
  const v=db.visits.find(v=>v.id===$('#fix-form').dataset.id),x=fixValues(v);
  $('#fix-total').textContent=x.valid?money(x.newTotal):'—';
  payDue=x.valid&&($('#fix-pay').checked||x.newTotal!==total(v))?x.newTotal:0;updatePay();
}
function submitFix(f){
  const v=db.visits.find(v=>v.id===f.dataset.id);if(!v)return closeModal();
  const x=fixValues(v),name=$('#fix-name').value.trim();
  const keys=[...new Set($('#fix-keys').value.split(',').map(s=>s.trim()).filter(Boolean).map(Number))].sort((a,b)=>a-b);
  if(!name)return fail(f,'Escribe el nombre del cliente.');
  if(!x.valid||x.adults+x.kids+v.free===0)return fail(f,'Revisa las cantidades: solo números enteros.');
  if(!keys.length||!keys.every(k=>Number.isInteger(k)&&k>=1&&k<=LOCKERS))return fail(f,'Las llaves deben ser números del 1 al '+LOCKERS+'.');
  const rebuildPay=$('#fix-pay').checked||x.newTotal!==total(v);
  let pay=null;
  if(rebuildPay){payDue=x.newTotal;pay=readPayment();if(pay.error)return fail(f,pay.error)}
  if(rebuildPay||x.moneyChanged){
    const parts=(pay?pay.parts:v.payments.flatMap(p=>p.parts)).map(p=>({...p}));
    const items=x.items.filter(i=>i.qty>0);
    const lines=[...items.map(i=>({name:label(i),area:i.area,price:i.price,qty:i.qty})),...x.lost.map(k=>({name:'Llave '+k+' no devuelta',area:'Llaves',price:KEY_FEE,qty:1}))];
    v.payments=[];
    v.payments.push({id:uid(),at:v.in,user:userId,type:'entry',total:x.entry,parts:takeParts(parts,x.entry),lines:[]});
    if(lines.length)v.payments.push({id:uid(),at:v.out,user:userId,type:'account',total:x.newTotal-x.entry,parts,lines});
    v.items=items;v.lostKeys=x.lost;v.entry=x.entry;
  }
  Object.assign(v,{name,adults:x.adults,kids:x.kids,hotel:x.hotel,allKeys:keys});
  save();closeModal();render();toast('Registro modificado');
}
function deleteVisit(id){
  const v=db.visits.find(v=>v.id===id);if(!v||!v.out)return;
  if(!confirm('¿Borrar el registro de '+v.name+'? Se quitará también de la caja y no se puede deshacer.'))return;
  db.visits=db.visits.filter(x=>x.id!==id);save();closeModal();render();toast('Registro borrado');
}

/* ================= Menú ================= */
function menu(){
  const a=active();let v=a.find(v=>v.id===selected);
  if(!v){v=a[0];selected=v?.id??null}
  const cats=['Todas',...new Set(catalog().filter(p=>p.area===area).map(p=>p.cat))];
  return '<div class="section-top"><div><h1>Menús y pedidos</h1><p>Elige un cliente y añade productos de cualquiera de las dos cartas.</p></div>'+(isAdmin()?btn('+ Nuevo producto','new-product'):'')+'</div><div class="card" style="margin-bottom:16px"><label>Cuenta del cliente (N° de llave)<select id="account-select">'+(a.length?a.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===selected?'selected':'')+'>N° '+c.keys.join(', ')+' · '+esc(c.name)+'</option>').join(''):'<option value="">No hay clientes activos</option>')+'</select></label>'+(a.length?'':'<div class="banner">Puedes consultar y editar precios. Para agregar un pedido, registra primero un cliente.</div>')+'</div><div class="split"><section class="card"><div class="tabs">'+['Kroky','Fortaleza'].map(n=>btn(n,'area','data-area="'+n+'"',area===n?'active':'')).join('')+'</div><div class="toolbar"><input id="menu-search" placeholder="Buscar plato o bebida..." value="'+esc(menuSearch)+'"><select id="category">'+cats.map(c=>'<option '+(c===category?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></div><div id="products">'+productList()+'</div></section><section class="card order-wrap" id="order-summary">'+orderSummary(v)+'</section></div>';
}
function productList(){
  const items=catalog().filter(p=>p.area===area&&(category==='Todas'||category===p.cat)&&(p.name+' '+p.options.join(' ')).toLowerCase().includes(menuSearch.toLowerCase()));
  return items.length?[...new Set(items.map(p=>p.cat))].map(c=>'<h3 class="menu-category">'+esc(c)+'</h3><div class="menu-grid">'+items.filter(p=>p.cat===c).map(p=>'<div class="product"><span class="tag '+(p.area==='Fortaleza'?'f':'')+'">'+esc(p.area)+'</span><strong>'+esc(p.name)+'</strong>'+(p.options.length?'<label><small>'+(p.name==='Jugos naturales'?'Sabor':'Variante')+'</small><select id="opt-'+esc(p.id)+'">'+p.options.map(o=>'<option>'+esc(o)+'</option>').join('')+'</select></label>':'')+'<div class="row"><span class="price">'+money(p.price)+'</span>'+btn('+','add','aria-label="Agregar '+esc(p.name)+'" data-product="'+esc(p.id)+'"','primary')+'</div>'+(isAdmin()?btn('Editar','price','data-product="'+esc(p.id)+'"'):'')+'</div>').join('')+'</div>').join(''):empty('Sin resultados','Prueba con otro término.');
}
function orderSummary(v){
  return '<div class="section-top"><h2>Consumo actual</h2><span class="pill orange">Por cobrar</span></div>'+(v?'<b>'+esc(v.name)+'</b><br>'+keyChips(v.keys)+orderItems(v,true)+line('Kroky pendiente',money(pending(v,'Kroky')))+line('Fortaleza pendiente',money(pending(v,'Fortaleza')))+balanceBox(v)+'<div class="gap"></div>'+btn('Ver cuenta completa','account','data-id="'+esc(v.id)+'"','primary'):empty('Sin cliente seleccionado','Registra un ingreso para tomar pedidos.'));
}
function editPrice(pid){
  const p=catalog().find(p=>p.id===pid);if(!p)return;
  modal(modalHead('Editar producto',esc(p.area)+' · '+esc(p.cat))+'<form id="price-form" data-product="'+esc(p.id)+'" novalidate><label>Nombre<input id="new-name" maxlength="100" value="'+esc(p.name)+'"></label><label>Precio ($)<input id="new-price" inputmode="decimal" value="'+num(p.price)+'"></label><small>Los cambios de nombre y precio no afectan los consumos ya registrados.</small><div class="dialog-actions">'+btn('Cancelar','close')+submit('Guardar')+'</div></form>');
}
function addProduct(){
  const cats=[...new Set(catalog().map(p=>p.cat))];
  modal(modalHead('Nuevo producto')+'<form id="product-form" novalidate><div class="fields"><label>Área<select id="product-area"><option>Kroky</option><option>Fortaleza</option></select></label><label>Categoría<input id="product-cat" list="cats" placeholder="Escribe o elige"></label><datalist id="cats">'+cats.map(c=>'<option value="'+esc(c)+'">').join('')+'</datalist><label>Nombre<input id="product-name" maxlength="100"></label><label>Precio ($)<input id="product-price" inputmode="decimal"></label><label class="wide">Sabores o variantes (opcional, separados por coma)<input id="product-options"></label></div><div class="dialog-actions">'+btn('Cancelar','close')+submit('Guardar producto')+'</div></form>');
}

/* ================= Cierre de caja ================= */
// Agrupa llaves: [29,30,31,32,33] -> "29 al 33" (evita que Excel lo lea como fecha).
function keyRanges(keys){
  const k=[...keys].sort((a,b)=>a-b),out=[];
  for(let i=0;i<k.length;i++){let j=i;while(k[j+1]===k[j]+1)j++;if(j-i>=2){out.push(k[i]+' al '+k[j]);i=j}else out.push(String(k[i]))}
  return out.join(', ');
}
function register(date){
  const list=db.visits.filter(v=>day(v.in)===date);
  const rows=list.map(v=>({n:keyRanges(v.allKeys),name:v.name,entry:num(v.entry)+'$',adults:v.adults,kids:v.kids+v.free,items:v.items.map(i=>i.qty+' '+label(i)).join('\n'),other:v.notes}));
  const adults=rows.reduce((s,r)=>s+r.adults,0),kids=rows.reduce((s,r)=>s+r.kids,0);
  return {rows,adults,kids,title:longDay(date)+' · '+adults+' adultos y '+kids+(kids===1?' niño':' niños')};
}
function closing(date){
  const entries=db.visits.filter(v=>day(v.in)===date);
  const pays=db.visits.flatMap(v=>v.payments).filter(p=>day(p.at)===date);
  const band=(text,qty,price)=>({text,qty,value:qty*price});
  const sum=(list,f)=>list.reduce((s,x)=>s+f(x),0);
  const normal=sum(entries.filter(v=>!v.hotel),v=>v.adults),hotel=sum(entries.filter(v=>v.hotel),v=>v.adults),kids=sum(entries,v=>v.kids);
  const bands=[band('Manillas adultos',normal,700),...(hotel?[band('Manillas adultos huéspedes',hotel,500)]:[]),band('Manillas niños',kids,400)];
  const group=a=>{const m=new Map();for(const l of pays.flatMap(p=>p.lines).filter(l=>l.area===a)){const x=m.get(l.name)??{text:l.name,qty:0,value:0};x.qty+=l.qty;x.value+=l.price*l.qty;m.set(l.name,x)}const list=[...m.values()];return {list,total:sum(list,x=>x.value)}};
  const parts=pays.flatMap(p=>p.parts),by=(m,c)=>parts.filter(p=>p.method===m&&(!c||p.currency===c));
  const all=sum(pays,p=>p.total),transfers=by('Transferencia'),transferTotal=sum(transfers,p=>p.usd),card=sum(by('Tarjeta'),p=>p.usd);
  return {bands,bandTotal:sum(bands,b=>b.value),kroky:group('Kroky'),fortaleza:group('Fortaleza'),keys:group('Llaves'),transfers,transferTotal,card,total:all,cash:all-transferTotal-card,cashUsd:sum(by('Efectivo','USD'),p=>p.amount),cashCop:sum(by('Efectivo','COP'),p=>p.amount),leftover:bandsLeft(date)??{adults:'—',kids:'—'},...pendingChange(date)};
}
function pendingChange(date){
  const list=active().filter(v=>day(v.in)===date).flatMap(v=>v.held);
  const of=c=>list.filter(p=>p.currency===c).reduce((s,p)=>s+p.amount,0);
  return {heldUsd:of('USD'),heldCop:of('COP'),heldTotal:sumUsd(list)};
}
const transferText=p=>num(p.usd)+(p.currency==='COP'?' ('+pesos(p.amount)+')':'');
function cash(){
  const r=register(reportDay),c=closing(reportDay),owed=active().reduce((s,v)=>s+pending(v),0);
  const block=(title,g)=>'<h3>'+title+'</h3>'+(g.list.length?g.list.map(x=>row(x.qty+' '+esc(x.text),num(x.value))).join(''):'<small>Sin cobros</small>')+row('<b>Subtotal</b>',num(g.total));
  return '<div class="section-top"><div><h1>Cierre de caja</h1><p>'+longDay(reportDay)+'</p></div></div><div class="toolbar"><label>Fecha <input class="date-filter" type="date" id="report-day" value="'+reportDay+'"></label>'+btn('Descargar registro de ingresos (CSV)','export-register','','primary')+btn('Descargar caja final (CSV)','export-cash','','primary')+'</div>'+(owed?'<div class="banner">Hay <b>'+money(owed)+'</b> en cuentas abiertas que todavía no entran en caja.</div>':'')+bandsCard()+'<div class="gap"></div><section class="card"><h2>1. Registro de ingresos</h2><small>'+r.title+'</small>'+(r.rows.length?'<div class="table-wrap"><table><thead><tr><th>N°</th><th>Nombre y apellido</th><th>Adulto</th><th>Niño</th><th>Consumo</th><th>Otros</th></tr></thead><tbody>'+r.rows.map(x=>'<tr><td class="multi">'+x.n+'</td><td class="multi">'+esc(x.name)+'\n'+x.entry+'</td><td>'+x.adults+'</td><td>'+x.kids+'</td><td class="multi">'+esc(x.items)+'</td><td class="multi">'+esc(x.other)+'</td></tr>').join('')+'<tr><td></td><td><b>TOTAL</b></td><td><b>'+r.adults+'</b></td><td><b>'+r.kids+'</b></td><td></td><td></td></tr></tbody></table></div>':empty('Sin ingresos','No hay registros para esta fecha.'))+'</section><div class="gap"></div><section class="card"><h2>2. Caja final</h2><div class="report"><div><h3>Manillas</h3>'+c.bands.map(b=>row(b.qty+' '+b.text,num(b.value))).join('')+'<h3>Manillas sobrantes</h3>'+row('Manillas adultos',c.leftover.adults)+row('Manillas niños',c.leftover.kids)+'<h3>Transferencias</h3>'+(c.transfers.length?c.transfers.map(p=>row('Transferencia',transferText(p))).join(''):'<small>Sin transferencias</small>')+row('<b>Total transferencias</b>',num(c.transferTotal))+(c.card?row('<b>Total tarjeta</b>',num(c.card)):'')+'</div><div>'+block('Kroky',c.kroky)+block('Fortaleza',c.fortaleza)+(c.keys.list.length?block('Llaves no devueltas',c.keys):'')+'</div></div><div class="total">'+row('Total',money(c.total))+row('Total efectivo','<strong>'+money(c.cash)+'</strong>')+row('Efectivo en dólares',money(c.cashUsd))+row('Efectivo en pesos',pesos(c.cashCop))+'</div>'+(c.heldTotal?'<div class="saldo give">'+row('Vueltos sin entregar (clientes dentro)',money(c.heldUsd)+' y '+pesos(c.heldCop))+row('<b>Debe haber en caja, en dólares</b>','<b>'+money(c.cashUsd+c.heldUsd)+'</b>')+row('<b>Debe haber en caja, en pesos</b>','<b>'+pesos(c.cashCop+c.heldCop)+'</b>')+'</div>':'')+'</section>';
}
const csvCell=x=>'"'+String(x??'').replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
const csv=rows=>'﻿'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n');
function download(name,content,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csvRegister(){
  const r=register(reportDay);
  download('registro-ingresos-'+reportDay+'.csv',csv([[r.title],[],['N°','Nombre y Apellido','Adulto','Niño','Consumo','Otros'],...r.rows.map(x=>[x.n,x.name+'\n'+x.entry,x.adults,x.kids,x.items,x.other]),['','TOTAL',r.adults,r.kids,'','']]),'text/csv;charset=utf-8');
}
// Dos columnas lado a lado, como en el cuaderno.
function csvCash(){
  const c=closing(reportDay);
  const left=[['Manillas','',''],...c.bands.map(b=>[b.qty,b.text,num(b.value)]),['','Total manillas',num(c.bandTotal)],[],['Manillas sobrantes','',''],[c.leftover.adults,'Manillas adultos',''],[c.leftover.kids,'Manillas niños',''],[],['Transferencias','',''],...c.transfers.map(p=>['','',transferText(p)]),['','Total transferencias',num(c.transferTotal)],...(c.card?[['','Total tarjeta',num(c.card)]]:[])];
  const section=(title,g)=>[[title,'',''],...g.list.map(x=>[x.qty,x.text,num(x.value)]),['','Subtotal',num(g.total)],[]];
  const right=[...section('Kroky',c.kroky),...section('Fortaleza',c.fortaleza),...(c.keys.list.length?section('Llaves no devueltas',c.keys):[])];
  const body=Array.from({length:Math.max(left.length,right.length)},(_,i)=>{const l=left[i]?.length?left[i]:['','',''],r=right[i]?.length?right[i]:['','',''];return [...l,'',...r]});
  download('caja-final-'+reportDay+'.csv',csv([['Caja final · '+longDay(reportDay)],[],...body,[],['','TOTAL',num(c.total)],['','TOTAL EFECTIVO',num(c.cash)],['','Efectivo en dólares',num(c.cashUsd)],['','Efectivo en pesos (COP)',c.cashCop],...(c.heldTotal?[['','Vueltos sin entregar en dólares',num(c.heldUsd)],['','Vueltos sin entregar en pesos',c.heldCop],['','Debe haber en caja en dólares',num(c.cashUsd+c.heldUsd)],['','Debe haber en caja en pesos',c.cashCop+c.heldCop]]:[]),[],['','Entrega: '+me().name,''],['','Recibe: ______________','']]),'text/csv;charset=utf-8');
}

/* ================= Historial (cuentas que ya salieron) ================= */
const historyList=()=>db.visits.filter(v=>v.out&&(!histFrom||day(v.out)>=histFrom)&&(!histTo||day(v.out)<=histTo)&&matches(v,historySearch)).sort((a,b)=>b.out.localeCompare(a.out));
function historyResults(){
  const all=historyList();
  if(!all.length)return empty('Sin registros','No hay cuentas cerradas para esta búsqueda.');
  return [...new Set(all.map(v=>day(v.out)))].map(d=>{
    const list=all.filter(v=>day(v.out)===d);
    return '<div class="row day-head"><h2>'+longDay(d)+'</h2><span class="pill">'+list.length+(list.length===1?' cuenta · ':' cuentas · ')+money(list.reduce((s,v)=>s+total(v),0))+'</span></div><div class="table-wrap"><table><thead><tr><th>N°</th><th>Cliente</th><th>Entrada</th><th>Salida</th><th>Sauna</th><th>Kroky</th><th>Fortaleza</th><th>Llaves perdidas</th><th>Total</th><th></th></tr></thead><tbody>'+list.map(v=>'<tr><td>'+keyChips(v.allKeys)+'</td><td><b>'+esc(v.name)+'</b></td><td>'+(day(v.in)===d?'':day(v.in)+' ')+time(v.in)+'</td><td>'+time(v.out)+'</td><td>'+money(v.entry)+'</td><td>'+money(food(v,'Kroky'))+'</td><td>'+money(food(v,'Fortaleza'))+'</td><td>'+money(fees(v))+'</td><td><b>'+money(total(v))+'</b></td><td><div class="actions">'+btn('Ver','account','data-id="'+esc(v.id)+'"')+btn('Modificar','fix-visit','data-id="'+esc(v.id)+'"')+btn('Borrar','delete-visit','data-id="'+esc(v.id)+'"','danger')+'</div></td></tr>').join('')+'</tbody></table></div>';
  }).join('');
}
function history(){return '<div class="section-top"><div><h1>Historial de salidas</h1><p>Cuentas cerradas, agrupadas por día.</p></div>'+btn('Exportar CSV','export-history')+'</div><section class="card"><div class="toolbar"><input id="history-search" placeholder="Buscar nombre o llave" value="'+esc(historySearch)+'"><label>Desde <input class="date-filter" type="date" id="hist-from" value="'+histFrom+'"></label><label>Hasta <input class="date-filter" type="date" id="hist-to" value="'+histTo+'"></label>'+btn('Todas las fechas','all-dates')+'</div><div id="history-results">'+historyResults()+'</div></section>'}
function csvHistory(){
  download('historial.csv',csv([['Fecha salida','Hora salida','Entrada','N°','Cliente','Adultos','Niños','Sauna','Kroky','Fortaleza','Llaves perdidas','Total','Detalle'],...historyList().map(v=>[longDay(day(v.out)),time(v.out),day(v.in)+' '+time(v.in),keyRanges(v.allKeys),v.name,v.adults,v.kids+v.free,num(v.entry),num(food(v,'Kroky')),num(food(v,'Fortaleza')),num(fees(v)),num(total(v)),v.items.map(i=>i.qty+' '+label(i)).join(' | ')])]),'text/csv;charset=utf-8');
}

/* ================= Configuración ================= */
const priceRows=()=>catalog().filter(p=>p.name.toLowerCase().includes(priceSearch.toLowerCase())).map(p=>'<tr><td>'+esc(p.area)+'</td><td>'+esc(p.name)+'</td><td>'+money(p.price)+'</td><td>'+(isAdmin()?btn('Editar','price','data-product="'+esc(p.id)+'"'):'')+'</td></tr>').join('');
function settings(){
  const u=me();
  return '<h1>Configuración</h1><p>Tu usuario, tipo de cambio, precios y respaldo.</p><div class="gap"></div><section class="card"><h2>Mi usuario</h2><form id="user-form" novalidate><div class="fields"><label>Nombre de usuario<input id="user-name" maxlength="40" value="'+esc(u.name)+'"></label><label>Apariencia<select id="user-theme"><option value="light">Modo claro</option><option value="dark" '+(u.theme==='dark'?'selected':'')+'>Modo oscuro</option></select></label><label>Nueva contraseña<input id="user-pass" type="password" autocomplete="new-password" placeholder="Dejar vacío para no cambiar"></label><label>Repetir contraseña<input id="user-pass2" type="password" autocomplete="new-password"></label></div><div class="dialog-actions">'+submit('Guardar usuario')+'</div></form></section><div class="gap"></div><section class="card"><h2>Tipo de cambio</h2><form id="rate-form" novalidate><label>¿Cuántos pesos colombianos es 1 dólar?<input id="rate" inputmode="numeric" value="'+db.rate+'"></label><div class="dialog-actions">'+submit('Guardar tipo de cambio')+'</div></form></section><div class="gap"></div><section class="card"><div class="section-top"><div><h2>Precios de las cartas</h2><small>'+(isAdmin()?'Solo el Admin puede cambiar nombres y precios. No alteran consumos ya registrados.':'Solo el Admin puede cambiar nombres y precios.')+'</small></div>'+(isAdmin()?btn('+ Nuevo producto','new-product','','primary'):'')+'</div><div class="toolbar"><input id="price-search" placeholder="Buscar producto" value="'+esc(priceSearch)+'"></div><div class="table-wrap"><table><thead><tr><th>Área</th><th>Producto</th><th>Precio</th><th></th></tr></thead><tbody id="price-rows">'+priceRows()+'</tbody></table></div></section><div class="gap"></div><section class="card"><h2>Respaldo</h2><p>Los datos se guardan en la nube y se comparten entre todos los equipos. Aun así, descarga un respaldo de vez en cuando.</p><div class="gap"></div><div class="buttons">'+btn('Descargar respaldo','backup','','primary')+(isAdmin()?btn('Restaurar respaldo','import'):'')+'</div></section><div class="gap"></div><section class="card"><h2>Empezar en cero</h2><p>Borra clientes, llaves ocupadas, casilleros sin llave, caja, historial y manillas. Conserva usuarios, precios y tipo de cambio.</p><div class="gap"></div>'+(isAdmin()?btn('Borrar todos los registros','reset','','danger'):'<small>Solo el Admin puede borrar registros.</small>')+'</section>';
}
function printVisit(v){
  const w=window.open('','_blank');if(!w){toast('Permite las ventanas emergentes para imprimir.');return}
  w.document.write('<html><head><title>Cuenta Piedras del Caribe</title><style>body{font:16px system-ui;margin:30px}table{width:100%;border-collapse:collapse}td{padding:6px;border-bottom:1px solid #ddd}</style></head><body><h1>Piedras del Caribe</h1><p>'+esc(v.name)+'<br>'+day(v.in)+' '+time(v.in)+' · Llaves '+v.allKeys.join(', ')+'</p><p>Entrada: '+money(v.entry)+'</p><table>'+v.items.map(i=>'<tr><td>'+esc(i.area+' · '+label(i))+'</td><td>'+i.qty+'</td><td>'+money(i.price*i.qty)+'</td></tr>').join('')+'</table>'+(v.lostKeys.length?'<p>Llaves no devueltas: '+money(fees(v))+'</p>':'')+'<h2>Total: '+money(total(v))+'</h2><p>Cuenta '+(v.out?'pagada':'abierta')+'</p></body></html>');
  w.document.close();w.print();
}

/* ================= Eventos ================= */
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.action==='show-pass'){const i=$('#login-pass'),show=i.type==='password';i.type=show?'text':'password';b.textContent=show?'Ocultar':'Ver';return}
  if(!me())return;
  if(b.dataset.page){go(b.dataset.page);return}
  const a=b.dataset.action,id=b.dataset.id,v=db.visits.find(v=>v.id===id),k=Number(b.dataset.key);
  switch(a){
    case'goto':go(b.dataset.target);break;
    case'pay-fill':fillPay(b.dataset.target);break;
    case'bands':editBands(b.dataset.mode);break;
    case'step':{const i=b.parentElement.querySelector('input'),max=Number(i.dataset.max);i.value=b.dataset.delta==='all'?max:Math.min(max,Math.max(0,(Number(i.value)||0)+Number(b.dataset.delta)));updateSplit();break}
    case'fix-visit':fixVisit(id);break;
    case'delete-visit':deleteVisit(id);break;
    case'give-back':if(v&&held(v)){const value=held(v);if(confirm('¿Ya entregó '+money(value)+' al cliente?')){v.held=[];save();render();account(id);toast('Vuelto entregado')}}break;
    case'split-all':$$('.split-qty').forEach(i=>i.value=i.dataset.max);updateSplit();break;
    case'reset':if(isAdmin()&&confirm('Se borrarán clientes, caja, historial y manillas DE TODOS LOS EQUIPOS. Esto no se puede deshacer. ¿Continuar?')){db.visits=[];db.noKey=[];db.bandLog=[];selected=null;save();go('home');toast('Registros en cero')}break;
    case'logout':logout();break;
    case'new':newVisit();break;
    case'close':closeModal();break;
    case'toggle-mark':if(isAdmin()){marking=!marking;render()}break;
    case'locker':{
      const owner=occupancy().get(k);
      if(marking&&isAdmin()){
        if(owner){toast('Esa llave está en uso. Libérala primero.');break}
        db.noKey=db.noKey.includes(k)?db.noKey.filter(x=>x!==k):[...db.noKey,k];save();render();
      }else if(owner)account(owner.id);
      else if(db.noKey.includes(k))toast('El casillero '+k+' no tiene llave.');
      else newVisit(k);
      break;
    }
    case'pick':draftKeys.has(k)?draftKeys.delete(k):draftKeys.add(k);$('#picker').innerHTML=zoneMarkup('pick',true);updateDraft();break;
    case'account':account(id);break;
    case'edit':newVisit(null,v);break;
    case'order':closeModal();selected=id;go('menu');break;
    case'split':splitPay(id);break;
    case'checkout':checkout(id);break;
    case'all-keys':$$('.returned').forEach(c=>c.checked=true);updateCheckout();break;
    case'area':area=b.dataset.area;category='Todas';menuSearch='';render();break;
    case'add':{
      const p=catalog().find(p=>p.id===b.dataset.product),client=active().find(v=>v.id===selected);
      if(!p)return;
      if(!client){toast('Primero registra un cliente para agregar el pedido.');return}
      const option=document.getElementById('opt-'+p.id)?.value||'';
      const item=client.items.find(i=>i.product===p.id&&i.option===option&&i.price===p.price);
      if(item)item.qty++;else client.items.push({product:p.id,name:p.name,area:p.area,price:p.price,option,qty:1,paid:0});
      save();$('#order-summary').innerHTML=orderSummary(client);toast(p.name+(option?' · '+option:'')+' agregado');break;
    }
    case'qty':{
      if(!v||v.out)break;
      const n=Number(b.dataset.index),i=v.items[n],delta=Number(b.dataset.delta);
      if(!i||i.qty+delta<i.paid)break;
      if(i.qty+delta===0&&!confirm('¿Retirar este producto de la cuenta?'))break;
      i.qty+=delta;if(i.qty===0)v.items.splice(n,1);
      save();render();if($('#modal').open)account(id);break;
    }
    case'price':if(!isAdmin())return toast('Solo el Admin puede modificar productos.');editPrice(b.dataset.product);break;
    case'new-product':if(!isAdmin())return toast('Solo el Admin puede agregar productos.');addProduct();break;
    case'all-dates':histFrom=histTo='';render();break;
    case'export-history':csvHistory();break;
    case'export-register':csvRegister();break;
    case'export-cash':csvCash();break;
    case'backup':download('respaldo-piedras-'+today()+'.json',JSON.stringify(db,null,2),'application/json');break;
    case'import':$('#import-file').click();break;
    case'print':printVisit(v);break;
  }
});
document.addEventListener('input',e=>{
  const t=e.target,id=t.id;
  t.closest('form')?.querySelector('.error')?.remove();
  if(t.closest('#visit-form')){if(['adults','kids','hotel'].includes(id)||id.startsWith('pay-'))updateDraft()}
  else if(t.closest('#split-form'))updateSplit();
  else if(t.closest('#checkout-form'))updateCheckout();
  else if(t.closest('#fix-form'))updateFix();
  if(id==='visit-search'){search=t.value;$('#visit-results').innerHTML=visitResults()}
  if(id==='menu-search'){menuSearch=t.value;$('#products').innerHTML=productList()}
  if(id==='price-search'){priceSearch=t.value;$('#price-rows').innerHTML=priceRows()}
  if(id==='history-search'){historySearch=t.value;$('#history-results').innerHTML=historyResults()}
});
document.addEventListener('change',e=>{
  const t=e.target;
  switch(t.id){
    case'account-select':selected=t.value;$('#order-summary').innerHTML=orderSummary(active().find(v=>v.id===selected));break;
    case'category':category=t.value;$('#products').innerHTML=productList();break;
    case'report-day':reportDay=t.value||today();render();break;
    case'hist-from':histFrom=t.value;$('#history-results').innerHTML=historyResults();break;
    case'hist-to':histTo=t.value;$('#history-results').innerHTML=historyResults();break;
  }
});
document.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target;
  if(f.id==='login-form'){doLogin(f);return}
  if(!me())return;
  switch(f.id){
    case'visit-form':submitVisit(f);break;
    case'bands-form':submitBands(f);break;
    case'fix-form':submitFix(f);break;
    case'split-form':{
      const v=active().find(v=>v.id===f.dataset.id);if(!v)return closeModal();
      const s=splitSelection(v);
      if(!s.picks.length&&!s.lost.length&&!s.back.length)return fail(f,'Elige al menos un producto o una llave.');
      settle(f,v,s.picks,s.lost,s.back,false);break;
    }
    case'checkout-form':{
      const v=active().find(v=>v.id===f.dataset.id);if(!v)return closeModal();
      const lost=lostFromCheckout();
      settle(f,v,v.items.filter(i=>i.qty>i.paid).map(i=>({i,qty:i.qty-i.paid})),lost,v.keys.filter(k=>!lost.includes(k)),true);break;
    }
    case'price-form':{
      if(!isAdmin())return fail(f,'Solo el Admin puede modificar productos.');
      const price=parseUsd($('#new-price').value),name=$('#new-name').value.trim();
      if(!name)return fail(f,'Escribe el nombre del producto.');
      if(isNaN(price))return fail(f,'Escribe un precio válido, por ejemplo 2,50.');
      db.prices[f.dataset.product]=price;db.names[f.dataset.product]=name;save();closeModal();render();toast('Producto actualizado');break;
    }
    case'product-form':{
      if(!isAdmin())return fail(f,'Solo el Admin puede agregar productos.');
      const name=$('#product-name').value.trim(),cat=$('#product-cat').value.trim(),price=parseUsd($('#product-price').value);
      if(!name||!cat||isNaN(price))return fail(f,'Completa categoría, nombre y un precio válido.');
      db.extra.push({id:'extra-'+uid(),area:$('#product-area').value,cat,name,price,options:$('#product-options').value.split(',').map(s=>s.trim()).filter(Boolean)});
      save();closeModal();render();toast('Producto agregado');break;
    }
    case'user-form':{
      const name=$('#user-name').value.trim(),p=$('#user-pass').value,u=me();
      if(!name)return fail(f,'Escribe un nombre de usuario.');
      if(db.users.some(x=>x.id!==u.id&&x.name.toLowerCase()===name.toLowerCase()))return fail(f,'Ese nombre ya lo usa otro usuario.');
      if(p!==$('#user-pass2').value)return fail(f,'Las contraseñas no coinciden.');
      if(p&&p.length<6)return fail(f,'La contraseña debe tener al menos 6 caracteres.');
      u.name=name;u.theme=$('#user-theme').value;save();
      if(p)cloud.setPassword(p).then(()=>toast('Contraseña actualizada')).catch(()=>toast('No se pudo cambiar la contraseña.'));
      render();toast('Usuario actualizado');break;
    }
    case'rate-form':{
      const r=parseCop($('#rate').value);
      if(!(r>=100&&r<=100000))return fail(f,'Escribe un tipo de cambio válido, por ejemplo 3500.');
      db.rate=r;save();render();toast('Tipo de cambio actualizado');break;
    }
  }
});
// Comprueba un respaldo (de la versión anterior o de esta) antes de reemplazar los datos.
function validBackup(d){
  const int=n=>Number.isInteger(n)&&n>=0,keys=a=>Array.isArray(a)&&a.every(k=>int(k)&&k>=1&&k<=LOCKERS),date=s=>!isNaN(Date.parse(s));
  if(!d||!Array.isArray(d.visits)||!d.prices||typeof d.prices!=='object'||!Array.isArray(d.extra))return false;
  if(d.noKey&&!keys(d.noKey))return false;
  if(d.bandLog&&!(Array.isArray(d.bandLog)&&d.bandLog.every(b=>date(b.at)&&Number.isInteger(b.adults)&&Number.isInteger(b.kids))))return false;
  if(d.rate!==undefined&&!(int(d.rate)&&d.rate>0))return false;
  const ok=d.visits.every(v=>/^[\w-]+$/.test(v.id)&&typeof v.name==='string'&&keys(v.keys)&&(!v.allKeys||keys(v.allKeys))&&(!v.lostKeys||keys(v.lostKeys))&&(!v.held||Array.isArray(v.held)&&v.held.every(x=>x.method==='Efectivo'&&['USD','COP'].includes(x.currency)&&int(x.amount)&&int(x.usd)))&&[v.entry,v.adults,v.kids,v.free].every(int)&&date(v.in)&&(!v.out||date(v.out))&&Array.isArray(v.items)&&v.items.every(i=>['Kroky','Fortaleza'].includes(i.area)&&int(i.price)&&int(i.qty)&&i.qty>0&&(i.paid===undefined||int(i.paid)&&i.paid<=i.qty))&&(!v.payments||v.payments.every(p=>date(p.at)&&int(p.total)&&p.lines.every(l=>int(l.price)&&int(l.qty))&&p.parts.every(x=>METHODS.includes(x.method)&&['USD','COP'].includes(x.currency)&&int(x.amount)&&int(x.usd)))));
  const open=ok?d.visits.filter(v=>!v.out).flatMap(v=>v.keys):[];
  return ok&&new Set(open).size===open.length;
}
$('#import-file').addEventListener('change',async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const d=JSON.parse(await file.text());
    if(!validBackup(d))throw Error();
    if(!isAdmin())throw Error();
    if(confirm('Restaurar reemplazará TODOS los datos en la nube, para todos los equipos. ¿Continuar?')){d.users=db.users;db=migrate(d);save();go('home');toast('Respaldo restaurado')}
  }catch{alert('Archivo de respaldo no válido.')}
  e.target.value='';
});
$('#modal').addEventListener('close',()=>{editId=null});

/* ================= Sesión y nube ================= */
async function enter(session){
  const d=await cloud.load();
  db=migrate(d);
  userId=db.users.find(u=>u.authId===session.user.id)?.id??null;
  if(!userId){await cloud.signOut();throw Error('Este usuario no tiene perfil. Ejecuta supabase/schema.sql.')}
  storageOK=true;
  cloud.attach(()=>db,userId,{
    norm:d=>migrate(d),
    remote:n=>{db=n;cloud.rebase();if(!$('#modal').open)render();toast('Datos actualizados desde otro equipo')},
    ok:()=>{if(!storageOK){storageOK=true;if(!$('#modal').open)render()}},
    error:()=>{if(storageOK){storageOK=false;if(!$('#modal').open)render()}}
  });
}
async function doLogin(f){
  if(loginBusy)return;
  const key=$('input[name=login-user]:checked')?.value,pass=$('#login-pass').value;
  loginBusy=true;f.querySelector('button[type=submit]').disabled=true;
  try{
    if(!await cloud.signIn(key,pass))return fail(f,'Contraseña incorrecta.');
    await enter(await cloud.session());
    page='home';render();
  }catch(e){console.error(e);fail(f,'No se pudo conectar: '+(e.message||'revisa tu conexión')+'.')}
  finally{loginBusy=false;f.isConnected&&(f.querySelector('button[type=submit]').disabled=false)}
}
async function logout(){
  closeModal();page='home';
  try{await cloud.flush()}catch(e){}
  await cloud.signOut();userId=null;db=migrate({});
  try{loginUsers=(await cloud.listUsers()).map(u=>({id:u.user_key,name:u.name}))}catch(e){}
  render();
}
async function boot(){
  render();
  if(!cloud.ready){booting=false;render();return}
  try{
    const s=await cloud.session();
    if(s){try{await enter(s)}catch(e){console.error(e)}}
    if(!userId)loginUsers=(await cloud.listUsers()).map(u=>({id:u.user_key,name:u.name}));
  }catch(e){console.error(e)}
  booting=false;render();
}
boot();
