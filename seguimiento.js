(() => {
'use strict';
const KEY='nuestro-hogar-v21-seguimiento';
const BASE_KEY='nuestro-hogar-v2';
const root=document.getElementById('view-seguimiento');
if(!root || root.dataset.ready==='1') return;
root.dataset.ready='1';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const fmt=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:0,maximumFractionDigits:2});
const usdFmt=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
const mx=v=>Number.isFinite(v)?fmt.format(v):'—';
const usd=v=>Number.isFinite(v)?usdFmt.format(v):'—';
const percentage=v=>Number.isFinite(v)?v.toFixed(1)+'%':'—';
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const round=v=>Math.round(v*100)/100;
const dateNow=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const nowMonth=()=>dateNow().slice(0,7);
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d+'T12:00:00').toISOString().slice(0,10)===d;
const fxCache=new Map(),fxMeta={flow:null,value:null},fxTokens={flow:0,value:0,current:0};
const fxStatus=(type,msg)=>{const el=document.querySelector(type==='current'?'#track-fx-status':'#track-'+type+'-fx-status');if(el)el.textContent=msg};
async function fetchFXProvider(date){
 const query=encodeURIComponent(date);
 const urls=[
  {source:'Frankfurter v2',url:'https://api.frankfurter.dev/v2/rate/usd/mxn?date='+query},
  {source:'Frankfurter v1',url:'https://api.frankfurter.dev/v1/'+query+'?base=USD&symbols=MXN'}
 ];
 const failures=[];
 for(const p of urls){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
   const response=await fetch(p.url,{cache:'no-store',signal:controller.signal,headers:{Accept:'application/json'}});
   if(!response.ok)throw new Error('HTTP '+response.status);
   const v=await response.json();
   const val=p.source==='Frankfurter v1'?v?.rates?.MXN:v?.rate;
   const sourceDate=v?.date;
   if(!Number.isFinite(+val)||+val<=0||!validDate(sourceDate))throw new Error('respuesta sin tasa o fecha');
   // La fecha observada puede ser anterior a la solicitada por días no hábiles.
   // Nunca etiquetar un dato futuro como histórico del día seleccionado.
   if(sourceDate>date)throw new Error('fecha de observación posterior a '+date);
   return {fx:+val,fxDate:sourceDate,fxSource:p.source};
  }catch(err){failures.push(p.source+': '+(err?.message||'error'))}
  finally{clearTimeout(timeout)}
 }
 throw new Error(failures.join(' · '));
}
let fxLastSuccess=0;
async function refreshFX(date,type){
 const token=++fxTokens[type];
 const field=document.querySelector(type==='current'?'#track-fx':'#track-'+type+'-fx');
 const dateField=type==='current'?null:document.querySelector('#track-'+type+'-month');
 if(!field||!validDate(date)||date>dateNow()){
  fxStatus(type,'Selecciona una fecha válida, hasta hoy.');return;
 }
 if(type!=='current'){field.value='';fxMeta[type]=null}
 fxStatus(type,'Consultando el tipo de cambio USD/MXN online para '+date+'…');
 try{
  let req=fxCache.get(date);
  if(!req){req=fetchFXProvider(date);fxCache.set(date,req)}
  const item=await req;
  if(fxTokens[type]!==token)return;
  if(dateField?.value!==undefined && dateField.value!==date)return;
  field.value=item.fx.toFixed(4);
  if(type==='current'){
   data.rate=item.fx;data.rateDate=item.fxDate;data.rateSource=item.fxSource;fxLastSuccess=Date.now();
   try{localStorage.setItem(KEY,JSON.stringify(data))}catch(err){}
   render();
  }else fxMeta[type]=item;
  fxStatus(type,'Actualizado: 1 USD = '+item.fx.toFixed(4)+' MXN · '+item.fxSource+' · fecha de tasa: '+item.fxDate+'.');
 }catch(err){
  fxCache.delete(date);
  if(type==='current'){fxLastSuccess=0;render()}
  if(type==='current'&&data.rate>0){
   field.value=data.rate.toFixed(4);
   fxStatus(type,'Sin actualización online. Última tasa guardada: '+data.rate.toFixed(4)+' ('+(data.rateDate||'fecha desconocida')+').');
  }else fxStatus(type,'No se obtuvo la tasa online. Puedes introducirla manualmente. Detalle: '+(err?.message||'consulta fallida').slice(0,160));
 }
}
function fxSnapshot(type,input,date){
 const fx=Number(input);if(!Number.isFinite(fx)||fx<=0||fx>1000)return null;
 const meta=fxMeta[type],same=meta&&Math.abs(meta.fx-fx)<.000051;
 return {fx,fxDate:same?meta.fxDate:date,fxSource:same?(meta.fxSource||'Frankfurter'):'Manual',capturedAt:new Date().toISOString()};
}

const validMonth=m=>typeof m==='string'&&/^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(m);
const clean=(v,max=1000000000)=>Math.max(0,Math.min(max,Number.isFinite(Number(v))?Number(v):0));
const ownerName={me:'Tú',partner:'Tu pareja'};
const normalizeAsset=v=>String(v??'').trim().toUpperCase().replace(/\s+/g,' ').slice(0,40);
const normalizePlatform=v=>String(v??'').trim().replace(/\s+/g,' ').slice(0,60);
const positionKey=(owner,asset,platform)=>[owner,normalizeAsset(asset),normalizePlatform(platform).toLocaleLowerCase('es-MX')].join('|');
const formatUnits=v=>Number.isFinite(v)?Number(v.toPrecision(12)).toLocaleString('es-MX',{maximumFractionDigits:12}):'—';
const empty=()=>({schema:2,rate:0,rateDate:'',rateSource:'',flows:[],values:[],rules:{loss:{enabled:true,threshold:10},goal:{enabled:false,threshold:100000},compliance:{enabled:false,threshold:80}}});
let data=empty();
let editFlowId=null;
let month=nowMonth();
let chartOwner='both';
let notice='';
let localOK=true;
function uniqueId(){return Math.random().toString(36).slice(2,10)+'_'+Date.now().toString(36)}
function validate(raw){
 const d=empty();
 if(!raw||typeof raw!=='object')return d;
 d.rate=clean(raw.rate,1000);d.rateDate=validDate(raw.rateDate)?raw.rateDate:'';d.rateSource=String(raw.rateSource||'Fuente no registrada').slice(0,60);
 if(Array.isArray(raw.flows)) d.flows=raw.flows.slice(0,1600).filter(e=>validMonth(e.month)&&['me','partner'].includes(e.owner)).map(e=>({
  id:String(e.id||uniqueId()).slice(0,70),month:e.month,date:validDate(e.date)?e.date:'',owner:e.owner,kind:e.kind==='retiro'?'retiro':'aporte',asset:normalizeAsset(e.asset),platform:normalizePlatform(e.platform),units:clean(e.units,1e18),currency:e.currency==='USD'?'USD':'MXN',amount:clean(e.amount),fx:clean(e.fx,1000),fxDate:validDate(e.fxDate)?e.fxDate:'',fxSource:String(e.fxSource||'Anterior').slice(0,35),capturedAt:String(e.capturedAt||'').slice(0,35)
 })).filter(e=>e.amount>=0&&(e.currency==='MXN'||e.fx>0));
 if(Array.isArray(raw.values)) d.values=raw.values.slice(0,400).filter(e=>validMonth(e.month)&&['me','partner'].includes(e.owner)).map(e=>({
  id:String(e.id||uniqueId()).slice(0,70),month:e.month,date:validDate(e.date)?e.date:'',owner:e.owner,asset:normalizeAsset(e.asset),platform:normalizePlatform(e.platform),currency:e.currency==='USD'?'USD':'MXN',amount:clean(e.amount),fx:clean(e.fx,1000),fxDate:validDate(e.fxDate)?e.fxDate:'',fxSource:String(e.fxSource||'Anterior').slice(0,35),capturedAt:String(e.capturedAt||'').slice(0,35)
 })).filter(e=>e.currency==='MXN'||e.fx>0);
 for(const key of Object.keys(d.rules)){const r=raw.rules?.[key];if(r){d.rules[key].enabled=r.enabled===true;d.rules[key].threshold=clean(r.threshold,key==='goal'?1000000000:100)}}
 return d;
}
try{const saved=localStorage.getItem(KEY);if(saved)data=validate(JSON.parse(saved))}catch(e){localOK=false}
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(data));localOK=true}catch(e){localOK=false}
 const status=$('#track-storage-status');if(status)status.textContent=localOK?'✓ Historial guardado en este navegador':'⚠ No se pudo guardar. Exporta un respaldo JSON.';
 if(localOK)window.NHCloud?.onLocalChange?.('tracking');
 render();
}
function toMXN(v){return v.currency==='USD'?v.amount*v.fx:v.amount}
function flowTotal(owner,until,kind){
 return data.flows.filter(e=>(owner==='both'||e.owner===owner)&&e.month<=until&&(!kind||e.kind===kind)).reduce((n,e)=>n+toMXN(e),0)
}
function flowMonth(owner,date,kind){
 return data.flows.filter(e=>(owner==='both'||e.owner===owner)&&e.month===date&&(!kind||e.kind===kind)).reduce((n,e)=>n+toMXN(e),0)
}
function planned(){
 try{
  const x=JSON.parse(localStorage.getItem(BASE_KEY)||'null');
  const s=x?.scenarios?.find(a=>a.id===x.selected)||x?.scenarios?.[0];
  const amount=p=>Number(p?.amount)||0;
  const factor=p=>p?.freq==='quincenal'?2:1;
  return {me:amount(s?.invest?.me)*factor(s?.invest?.me),partner:amount(s?.invest?.partner)*factor(s?.invest?.partner)};
 }catch(e){return {me:0,partner:0}}
}
function valuation(owner,date,asset='',platform=''){
 return data.values.find(e=>e.owner===owner&&e.month===date&&normalizeAsset(e.asset)===normalizeAsset(asset)&&normalizePlatform(e.platform).toLowerCase()===normalizePlatform(platform).toLowerCase());
}
function latestDate(){
 const dates=[...new Set(data.values.map(v=>v.month))].sort();
 return dates.length?dates[dates.length-1]:null;
}
function positions(owner,until){
 const map=new Map();
 for(const e of data.flows.filter(e=>e.month<=until&&(owner==='both'||e.owner===owner))){
  const key=positionKey(e.owner,e.asset,e.platform);
  if(!map.has(key))map.set(key,{key,owner:e.owner,asset:e.asset,platform:e.platform,units:0,bought:0,sold:0});
  const p=map.get(key),val=toMXN(e);
  if(e.kind==='aporte'){p.units+=e.units||0;p.bought+=val}
  else{p.units-=e.units||0;p.sold+=val}
 }
 return [...map.values()].map(p=>({...p,units:Number(p.units.toPrecision(13)),net:p.bought-p.sold}))
 .filter(p=>p.bought>0||p.sold>0||Math.abs(p.units)>1e-10)
 .sort((a,b)=>a.owner.localeCompare(b.owner)||a.asset.localeCompare(b.asset)||a.platform.localeCompare(b.platform));
}
function ownerValue(owner,date){
 const all=data.values.filter(v=>v.owner===owner&&v.month===date),detail=all.filter(v=>v.asset&&v.platform);
 const legacy=all.find(v=>!v.asset||!v.platform);
 const allPositions=positions(owner,date);
 const active=positions(owner,date).filter(p=>p.asset&&p.platform&&p.units>1e-10);
 const loose=allPositions.some(p=>!p.asset||!p.platform);
 const modern=allPositions.some(p=>p.asset&&p.platform&&p.units>1e-10);
 if(detail.length){
  const valuedKeys=new Set(detail.map(v=>positionKey(v.owner,v.asset,v.platform)));
  const missing=active.filter(p=>!valuedKeys.has(p.key)).length+(loose?1:0);
  const total=detail.reduce((a,v)=>a+toMXN(v),0);
  const dollars=detail.every(v=>v.fx>0)?detail.reduce((a,v)=>a+(v.currency==='USD'?v.amount:v.amount/v.fx),0):null;
  return {val:missing?null:total,partial:total,usd:missing?null:dollars,complete:missing===0,missing,source:'detail'};
 }
 if(legacy){
  const historical=toMXN(legacy),compatible=!modern;
  return {val:compatible?historical:null,partial:historical,usd:compatible&&legacy.fx>0?(legacy.currency==='USD'?legacy.amount:legacy.amount/legacy.fx):null,complete:compatible,missing:compatible?0:active.length,source:'legacy'};
 }
 if(!allPositions.length)return {val:0,partial:0,usd:0,complete:true,missing:0,source:'empty'};
 return {val:null,partial:null,usd:null,complete:false,missing:active.length+(loose?1:0),source:'none'};
}
function viewInfo(owner,date){
 const contributions=flowTotal(owner,date,'aporte'),withdrawals=flowTotal(owner,date,'retiro'),net=contributions-withdrawals;
 const detail=owner==='both'?[ownerValue('me',date),ownerValue('partner',date)]:[ownerValue(owner,date)];
 const isComplete=detail.every(v=>v.val!==null&&v.complete);
 const partial=detail.some(v=>v.partial!==null)?detail.reduce((a,v)=>a+(v.partial??0),0):null;
 const val=isComplete?detail.reduce((a,v)=>a+v.val,0):null;
 const usdValue=isComplete&&detail.every(v=>v.usd!==null)?detail.reduce((a,v)=>a+v.usd,0):null;
 const gain=val===null?null:val-net,growth=val!==null&&net>0?gain/net*100:null;
 return {contributions,withdrawals,net,val,gain,growth,partial,usdValue,missing:detail.reduce((a,v)=>a+v.missing,0),complete:isComplete};
}
function valuationUSD(owner,date){return viewInfo(owner,date).usdValue}
function setText(id,value){const el=$(id);if(el)el.textContent=value}
function alertText(msg,cls=''){const p=document.createElement('div');p.className='alert-item '+cls;p.textContent=msg;return p}
function drawSummary(){
 const latest=latestDate();
 const chosen=month;
 const cash=flowMonth('both',chosen,'aporte'),out=flowMonth('both',chosen,'retiro');
 const plan=planned(),target=plan.me+plan.partner;
 setText('#track-month-contrib',mx(cash));
 setText('#track-planned',mx(target));
 setText('#track-month-withdrawn',mx(out));
 setText('#track-month-status',target>0?percentage(cash/target*100)+' del plan activo (compras registradas)':(cash>0?'Compras registradas; plan $0':'Plan activo de $0'));
 const cards=$('#track-owner-cards');cards.replaceChildren();
 for(const owner of ['me','partner','both']){
  const info=viewInfo(owner,chosen);
  const usdAmount=valuationUSD(owner,chosen);
  const label=owner==='both'?'Conjunto':ownerName[owner];
  const el=document.createElement('article');el.className='track-owner-card';
  const header=document.createElement('h3');header.textContent=label;el.append(header);
  const body=document.createElement('div');
  body.className='track-owner-body';
  const content=[
   ['Aportaciones acumuladas',mx(info.contributions)],
   ['Retiros acumulados',mx(info.withdrawals)],
   ['Capital neto aportado',mx(info.net)],
   ['Cartera valorada',info.val===null?(info.partial===null?'Sin valoración':'Parcial: '+mx(info.partial)):mx(info.val)],
   ['Equivalente USD',info.val===null?'—':usdAmount!==null?usd(usdAmount):'Falta TC histórico'],
   ['Balance simple',info.gain===null?'—':mx(info.gain)+' ('+percentage(info.growth)+')']
  ];
  for(const [name,val] of content){
   const row=document.createElement('div');row.className='mini-row';
   const span=document.createElement('span');span.textContent=name;
   const strong=document.createElement('strong');strong.textContent=val;
   if(name==='Balance simple'&&info.gain!==null)strong.style.color=info.gain>=0?'var(--green)':'var(--red)';
   row.append(span,strong);body.append(row);
  }
  if(owner==='both'&&(!ownerValue('me',chosen).complete||!ownerValue('partner',chosen).complete)){
   const n=document.createElement('p');n.className='note';n.textContent='El valor conjunto requiere valoraciones completas de las posiciones de ambos en el mes consultado. Las cifras parciales no se presentan como patrimonio total.';body.append(n)
  }
  el.append(body);cards.append(el);
 }
 setText('#track-last-month',latest?'Último mes valorado: '+latest:'Todavía no hay valoraciones');
}
function currentRate(){const r=Number(data.rate);return Number.isFinite(r)&&r>0?r:null}
function usdAtCurrentRate(amountMXN){
 const r=currentRate();
 return r===null||!Number.isFinite(amountMXN)?'—':usd(amountMXN/r);
}
function updateConversionLabels(){
 const r=currentRate();
 const info=r===null
  ?'Equivalencias USD no disponibles: falta consultar o guardar una tasa USD/MXN. Los registros originales permanecen intactos.'
  :'Equivalencias en USD calculadas a 1 USD = '+r.toFixed(4)+' MXN · '+(fxLastSuccess?'Tasa consultada en esta sesión':'Última tasa almacenada; no verificada en esta sesión')+' · Fecha publicada: '+(data.rateDate||'no disponible')+' · '+(data.rateSource||'Fuente no registrada')+'. Son conversiones del monto registrado en MXN, no cotizaciones en vivo de los activos.';
 setText('#track-position-fx-note',info);
 setText('#track-asset-fx-note',info);
}
function drawPositions(){
 const owner=$('#track-positions-owner')?.value||'both',rows=$('#track-position-rows');if(!rows)return;
 const list=positions(owner,month);
 rows.replaceChildren();
 for(const p of list){
  const v=p.asset&&p.platform?valuation(p.owner,month,p.asset,p.platform):null;
  const columns=[ownerName[p.owner],p.asset||'Pendiente de clasificar',p.platform||'Sin plataforma',
   p.asset?formatUnits(p.units):'—',mx(p.bought),mx(p.sold),mx(p.net),usdAtCurrentRate(p.net),
   v?mx(toMXN(v)):'—',v?usdAtCurrentRate(toMXN(v)):'—',
   !p.asset||!p.platform?'Clasifica el registro':v?'Valorado':'Sin valoración'];
  const tr=document.createElement('tr');
  columns.forEach((c,i)=>{const td=document.createElement('td');td.textContent=c;if(i>2&&i<10)td.className='num';tr.append(td)});
  rows.append(tr);
 }
 if(!list.length){const tr=document.createElement('tr');const cell=document.createElement('td');cell.colSpan=11;cell.textContent='No hay operaciones registradas para este periodo.';tr.append(cell);rows.append(tr)}
 const unlabeled=list.filter(p=>!p.asset||!p.platform).length;
 setText('#track-position-note',unlabeled?unlabeled+' registro(s) anterior(es) necesitan activo, plataforma y unidades. Puedes editarlos en el historial sin perder sus importes originales.':'Los valores de mercado se introducen manualmente por activo y plataforma; el tipo de cambio USD/MXN conserva su fecha y fuente.');
}
function drawAssetTotals(){
 const holder=$('#track-asset-totals');if(!holder)return;
 holder.replaceChildren();
 const groups=new Map();
 for(const p of positions('both',month)){
  if(!p.asset)continue;
  if(!groups.has(p.asset))groups.set(p.asset,{asset:p.asset,platforms:new Set(),units:0,bought:0,sold:0,value:0,missing:0,hasValue:false});
  const q=groups.get(p.asset);
  q.platforms.add(p.platform||'Sin clasificar');
  q.units+=p.units;q.bought+=p.bought;q.sold+=p.sold;
  const v=valuation(p.owner,month,p.asset,p.platform);
  if(v){q.value+=toMXN(v);q.hasValue=true}
  else if(p.units>1e-10)q.missing++;
 }
 if(!groups.size){
  const tr=document.createElement('tr'),td=document.createElement('td');
  td.colSpan=9;td.textContent='Sin activos clasificados por el momento.';tr.append(td);holder.append(tr);return;
 }
 for(const v of [...groups.values()].sort((a,b)=>a.asset.localeCompare(b.asset))){
  const tr=document.createElement('tr');
  const valueMXN=!v.hasValue?'Sin valoración':v.missing?'Parcial: '+mx(v.value):mx(v.value);
  const valueUSD=v.hasValue?(v.missing?'Parcial: ':'')+usdAtCurrentRate(v.value):'Sin valoración';
  const vals=[v.asset,[...v.platforms].filter(Boolean).join(', '),formatUnits(Number(v.units.toPrecision(12))),mx(v.bought),mx(v.sold),mx(v.bought-v.sold),usdAtCurrentRate(v.bought-v.sold),valueMXN,valueUSD];
  vals.forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>=2)td.className='num';tr.append(td)});
  holder.append(tr);
 }
}
function drawTables(){
 const tbody=$('#track-flow-rows');tbody.replaceChildren();
 const ordered=[...data.flows].sort((a,b)=>(b.date||b.month).localeCompare(a.date||a.month)||b.id.localeCompare(a.id));
 if(!ordered.length){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=12;td.textContent='Todavía no hay operaciones registradas.';tr.append(td);tbody.append(tr)}
 for(const e of ordered.slice(0,160)){
  const tr=document.createElement('tr');
  const values=[e.date||e.month+' (sin día)',ownerName[e.owner],e.asset||'Sin clasificar',e.platform||'—',
  e.kind==='aporte'?'Compra':'Venta',e.units?formatUnits(e.units):'—',e.currency,
  e.currency==='USD'?usd(e.amount):mx(e.amount),mx(toMXN(e)),e.fx?e.fx.toFixed(4):'—',
  (e.fxSource||'Anterior')+' · '+(e.fxDate||'sin fecha')];
  values.forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if([5,7,8,9].includes(i))td.className='num';tr.append(td)});
  const td=document.createElement('td');
  const edit=document.createElement('button');edit.type='button';edit.className='btn small';edit.textContent='Editar';edit.dataset.trackEdit=e.id;
  const del=document.createElement('button');del.type='button';del.className='btn small danger';del.textContent='Borrar';del.dataset.trackDelete=e.id;
  td.append(edit,document.createTextNode(' '),del);tr.append(td);tbody.append(tr);
 }
 const vbody=$('#track-value-rows');vbody.replaceChildren();
 const vals=[...data.values].sort((a,b)=>(b.date||b.month).localeCompare(a.date||a.month)||a.owner.localeCompare(b.owner));
 if(!vals.length){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=10;td.textContent='Sin valoraciones mensuales.';tr.append(td);vbody.append(tr)}
 for(const v of vals.slice(0,160)){
  const tr=document.createElement('tr');
  const columns=[v.date||v.month+' (sin día)',ownerName[v.owner],v.asset||'Valor total anterior',v.platform||'—',
   v.currency==='USD'?usd(v.amount):mx(v.amount),v.currency==='USD'?mx(toMXN(v)):(v.fx>0?usd(v.amount/v.fx):'—'),
   mx(toMXN(v)),v.fx?v.fx.toFixed(4):'—',(v.fxSource||'Anterior')+' · '+(v.fxDate||'sin fecha')];
  columns.forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i>=4&&i<=7)td.className='num';tr.append(td)});
  const td=document.createElement('td'),del=document.createElement('button');
  del.type='button';del.className='btn small danger';del.dataset.valueDelete=v.id;del.textContent='Borrar';td.append(del);tr.append(td);vbody.append(tr);
 }
}
function chart(){
 const container=$('#track-chart');
 const dates=[...new Set(data.values.filter(v=>chartOwner==='both'||v.owner===chartOwner).map(v=>v.month))].sort().slice(-24);
 const points=dates.map(m=>({month:m,...viewInfo(chartOwner,m)})).filter(p=>p.val!==null);
 if(!points.length){container.innerHTML='<div class="status-box">Registra el valor de la cartera al menos un mes para visualizar su evolución. En el conjunto se necesitan las dos valoraciones de ese mes.</div>';return}
 const W=760,H=260,L=80,R=17,T=22,B=44,PW=W-L-R,PH=H-T-B;
 const max=Math.max(1,...points.map(p=>Math.max(p.val,p.net)))*1.1;
 const x=i=>L+(points.length===1?.5:i/(points.length-1))*PW;
 const y=v=>T+PH-Math.max(0,v)/max*PH;
 const line=(field,color)=>points.length===1?'<circle cx="'+x(0)+'" cy="'+y(points[0][field])+'" r="4" fill="'+color+'"/>':'<polyline points="'+points.map((p,i)=>x(i).toFixed(1)+','+y(p[field]).toFixed(1)).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';
 let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Evolución de capital neto aportado y valoraciones mensuales en MXN">';
 for(let j=0;j<=4;j++){const v=max*j/4, yy=y(v);svg+='<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#e6eef1"/><text x="'+(L-8)+'" y="'+(yy+4)+'" text-anchor="end" fill="#65798a" font-size="11">'+safe(Math.round(v/1000)+' mil')+'</text>'}
 svg+=line('net','#568bad')+line('val','#0c8377');
 const interval=Math.max(1,Math.ceil(points.length/7));
 points.forEach((p,i)=>{if(i%interval===0||i===points.length-1)svg+='<text x="'+x(i)+'" y="'+(H-13)+'" text-anchor="middle" font-size="11" fill="#65798a">'+safe(p.month.slice(2))+'</text>'});
 svg+='</svg>';
 container.innerHTML=svg;
 setText('#track-chart-description',chartOwner==='both'?'Conjunto: solo meses con valoración de ambos.':'Cartera individual: solo meses con valoración registrada.');
}
function rules(){
 const out=$('#track-rule-messages');out.replaceChildren();
 const info=viewInfo('both',month),plan=planned(),target=plan.me+plan.partner;
 const v=info.val,net=info.net;
 if(data.rules.loss.enabled&&v!==null&&net>0&&100*(net-v)/net>=data.rules.loss.threshold)out.append(alertText('El valor conjunto registrado está '+percentage(100*(net-v)/net)+' por debajo del capital neto aportado.','bad'));
 if(data.rules.goal.enabled&&v!==null&&v>=data.rules.goal.threshold)out.append(alertText('La cartera conjunta alcanzó el objetivo configurado de '+mx(data.rules.goal.threshold)+'.'));
 const prevDate=(()=>{const [year,mm]=nowMonth().split('-').map(Number);const d=new Date(Date.UTC(year,mm-2,1));return d.toISOString().slice(0,7)})();
 if(data.rules.compliance.enabled&&target>0){
  const cash=flowMonth('both',prevDate,'aporte');
  if(cash/target*100<data.rules.compliance.threshold)out.append(alertText('Las aportaciones registradas del último mes cerrado ('+prevDate+') equivalen al '+percentage(cash/target*100)+' del compromiso mensual del escenario activo.',''));
 }
 if(!out.children.length)out.append(alertText('No hay alertas del seguimiento activas para estos valores.','ok'));
 const badge=$('#track-alert-count');if(badge)badge.textContent=(out.querySelectorAll('.alert-item').length-(out.querySelector('.ok')?1:0))+' aviso(s)';
}
function render(){
 drawSummary();drawPositions();drawAssetTotals();updateConversionLabels();drawTables();chart();rules();
 const assets=$('#track-assets'),platforms=$('#track-platforms');
 if(assets){
  const choices=[...new Set(['BTC','ETH','CETES','VOO',...data.flows.map(x=>x.asset),...data.values.map(x=>x.asset)].filter(Boolean))].slice(0,90);
  assets.replaceChildren();for(const a of choices){const o=document.createElement('option');o.value=a;assets.append(o)}
 }
 if(platforms){
  const choices=[...new Set(['Kraken','Bitget','OKX','Banco','Casa de bolsa',...data.flows.map(x=>x.platform),...data.values.map(x=>x.platform)].filter(Boolean))].slice(0,90);
  platforms.replaceChildren();for(const p of choices){const o=document.createElement('option');o.value=p;platforms.append(o)}
 }
}
function prefValuation(){
 const owner=$('#track-value-owner').value,m=$('#track-value-month').value.slice(0,7);
 const asset=normalizeAsset($('#track-value-asset').value),platform=normalizePlatform($('#track-value-platform').value);
 const old=asset&&platform?valuation(owner,m,asset,platform):null;
 if(old)++fxTokens.value;
 const el=$('#track-value-amount');
 if(old){
  $('#track-value-currency').value=old.currency;el.value=old.amount;$('#track-value-fx').value=old.fx||'';
  fxMeta.value=String(old.fxSource||'').startsWith('Frankfurter')?{fx:old.fx,fxDate:old.fxDate,fxSource:old.fxSource}:null;
  fxStatus('value','TC guardado '+(old.fx||0).toFixed(4)+' · '+(old.fxSource||'Anterior')+' · '+(old.fxDate||'sin fecha'));
  setText('#track-value-submit','Actualizar valoración');
 }else{el.value='';$('#track-value-fx').value='';setText('#track-value-submit','Guardar valoración');refreshFX($('#track-value-month').value,'value')}
}
function clearFlow(){
 editFlowId=null;
 $('#track-flow-form').reset();
 $('#track-flow-month').value=dateNow();fxMeta.flow=null;refreshFX(dateNow(),'flow');
 $('#track-flow-fx').value='';
 setText('#track-flow-submit','Guardar movimiento');
 $('#track-flow-cancel').hidden=true;
}
$('#track-month').value=month;
$('#track-flow-month').value=dateNow();
$('#track-value-month').value=dateNow();
$('#track-fx').value=data.rate||'';
$('#track-flow-fx').value=data.rate||'';
$('#track-value-fx').value='';
$('#track-month').addEventListener('change',e=>{if(validMonth(e.target.value)){month=e.target.value;render()}});
$('#track-fx-refresh').addEventListener('click',()=>{fxCache.delete(dateNow());refreshFX(dateNow(),'current')});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-fxLastSuccess>60*60*1000){fxCache.delete(dateNow());refreshFX(dateNow(),'current')}});
$('#track-flow-month').addEventListener('change',e=>refreshFX(e.target.value,'flow'));
$('#track-value-month').addEventListener('change',prefValuation);
for(const type of ['flow','value'])$('#track-'+type+'-fx').addEventListener('input',()=>{++fxTokens[type];fxMeta[type]=null;fxStatus(type,'Tasa editada manualmente; se guardará con esa indicación.')});
$('#track-flow-currency').addEventListener('change',e=>{if(e.target.value==='USD'&&!$('#track-flow-fx').value)$('#track-flow-fx').value=data.rate||''});
$('#track-value-currency').addEventListener('change',e=>{if(e.target.value==='USD'&&!$('#track-value-fx').value)$('#track-value-fx').value=data.rate||''});
$('#track-flow-form').addEventListener('submit',e=>{
 e.preventDefault();
 const date=$('#track-flow-month').value,rate=fxSnapshot('flow',$('#track-flow-fx').value,date);
 const entry={id:editFlowId||uniqueId(),month:date.slice(0,7),date,
  owner:$('#track-flow-owner').value,kind:$('#track-flow-kind').value,
  asset:normalizeAsset($('#track-flow-asset').value),platform:normalizePlatform($('#track-flow-platform').value),
  units:Number($('#track-flow-units').value),currency:$('#track-flow-currency').value,
  amount:Number($('#track-flow-amount').value),fx:rate?.fx||0,fxDate:rate?.fxDate||'',
  fxSource:rate?.fxSource||'',capturedAt:rate?.capturedAt||''};
 if(!validDate(entry.date)||entry.date>dateNow()||!validMonth(entry.month)
    ||!['me','partner'].includes(entry.owner)||!['aporte','retiro'].includes(entry.kind)
    ||!['USD','MXN'].includes(entry.currency)||!Number.isFinite(entry.amount)
    ||entry.amount<=0||entry.amount>1000000000){window.alert('Revisa la fecha, propietario, moneda y el importe de la operación.');return}
 if(!entry.asset||!entry.platform||!Number.isFinite(entry.units)||entry.units<=0||entry.units>1e18){window.alert('Indica activo, plataforma y unidades mayores que cero.');return}
 if(!(entry.fx>0)){window.alert('Falta el tipo de cambio del registro. Usa la consulta online o captura la tasa manualmente.');return}
 if(data.flows.length>=1600&&!editFlowId){window.alert('Límite de movimientos alcanzado.');return}
 const rows=[...data.flows.filter(v=>v.id!==entry.id&&v.owner===entry.owner
  &&positionKey(v.owner,v.asset,v.platform)===positionKey(entry.owner,entry.asset,entry.platform)),entry]
  .sort((a,b)=>(a.date||a.month+'-01').localeCompare(b.date||b.month+'-01')
   ||(a.kind===b.kind?0:a.kind==='aporte'?-1:1));
 let available=0;
 for(const r of rows){available+=(r.kind==='aporte'?1:-1)*(r.units||0);if(available< -1e-9){
  window.alert('La venta excede las unidades disponibles a esa fecha. Registra la posición inicial o revisa el historial.');return
 }}
 const i=data.flows.findIndex(v=>v.id===entry.id);
 if(i>=0)data.flows[i]=entry;else data.flows.push(entry);
 month=entry.month;$('#track-month').value=month;clearFlow();save();
});
$('#track-flow-cancel').addEventListener('click',clearFlow);
$('#track-value-form').addEventListener('submit',e=>{
 e.preventDefault();
 const date=$('#track-value-month').value,rate=fxSnapshot('value',$('#track-value-fx').value,date);
 const v={id:uniqueId(),month:date.slice(0,7),date,
  owner:$('#track-value-owner').value,asset:normalizeAsset($('#track-value-asset').value),
  platform:normalizePlatform($('#track-value-platform').value),
  currency:$('#track-value-currency').value,amount:Number($('#track-value-amount').value),
  fx:rate?.fx||0,fxDate:rate?.fxDate||'',fxSource:rate?.fxSource||'',
  capturedAt:rate?.capturedAt||''};
 if(!validDate(v.date)||v.date>dateNow()||!validMonth(v.month)||!['me','partner'].includes(v.owner)
    ||!['USD','MXN'].includes(v.currency)||!Number.isFinite(v.amount)||v.amount<0||v.amount>1000000000){
  window.alert('Revisa la fecha, moneda y valor de la posición.');return}
 if(!v.asset||!v.platform){window.alert('Indica activo y plataforma de la valoración.');return}
 if(!(v.fx>0)){window.alert('Falta el tipo de cambio de la fecha de valoración.');return}
 const old=valuation(v.owner,v.month,v.asset,v.platform);
 if(!old&&data.values.length>=400){window.alert('Límite de valoraciones alcanzado.');return}
 if(old)v.id=old.id;
 data.values=data.values.filter(x=>x.id!==v.id);data.values.push(v);
 month=v.month;$('#track-month').value=month;save();prefValuation();
});
for(const id of ['#track-value-owner','#track-value-asset','#track-value-platform'])$(id).addEventListener('change',prefValuation);
$('#track-positions-owner').addEventListener('change',drawPositions);
$('#track-chart-owner').addEventListener('change',e=>{chartOwner=e.target.value;chart()});
for(const name of ['loss','goal','compliance']){
 const check=$('#track-rule-'+name),num=$('#track-limit-'+name);
 check.checked=data.rules[name].enabled;
 num.value=data.rules[name].threshold;
 check.addEventListener('change',()=>{data.rules[name].enabled=check.checked;save()});
 num.addEventListener('change',()=>{data.rules[name].threshold=clean(num.value,name==='goal'?1000000000:100);num.value=data.rules[name].threshold;save()});
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 if(el.dataset.trackEdit){
  const v=data.flows.find(x=>x.id===el.dataset.trackEdit);if(!v)return;
  ++fxTokens.flow;editFlowId=v.id;$('#track-flow-month').value=v.date||'';fxMeta.flow=String(v.fxSource||'').startsWith('Frankfurter')?{fx:v.fx,fxDate:v.fxDate,fxSource:v.fxSource}:null;fxStatus('flow','TC histórico: '+(v.fx||0).toFixed(4)+' · '+v.fxSource+' · '+(v.fxDate||'sin fecha'));$('#track-flow-owner').value=v.owner;$('#track-flow-kind').value=v.kind;$('#track-flow-asset').value=v.asset||'';$('#track-flow-platform').value=v.platform||'';$('#track-flow-units').value=v.units||'';$('#track-flow-currency').value=v.currency;$('#track-flow-amount').value=v.amount;$('#track-flow-fx').value=v.fx||'';
  setText('#track-flow-submit','Guardar cambios');$('#track-flow-cancel').hidden=false;
  $('#track-flow-form').scrollIntoView({behavior:'smooth',block:'center'});return
 }
 if(el.dataset.trackDelete){
  const v=data.flows.find(x=>x.id===el.dataset.trackDelete);
  if(v&&confirm('¿Eliminar este movimiento de '+mx(toMXN(v))+'?')){data.flows=data.flows.filter(x=>x.id!==v.id);if(editFlowId===v.id)clearFlow();save()}return
 }
 if(el.dataset.valueDelete){
  const target=data.values.find(v=>v.id===el.dataset.valueDelete);
  if(target&&confirm('¿Eliminar la valoración de '+(target.asset||'cartera histórica')+' de '+target.month+'?')){
   data.values=data.values.filter(v=>v.id!==target.id);save();prefValuation()
  }return
 }

});
document.addEventListener('nh-budget-updated',()=>{if($('#view-seguimiento').classList.contains('active'))render()});
document.addEventListener('nh-tracking-update',()=>{
 try{const v=localStorage.getItem(KEY);data=v?validate(JSON.parse(v)):empty()}catch(e){data=empty()}
 $('#track-fx').value=data.rate||'';refreshFX(dateNow(),'current');
 for(const name of ['loss','goal','compliance']){$('#track-rule-'+name).checked=data.rules[name].enabled;$('#track-limit-'+name).value=data.rules[name].threshold}
 render();
});
$('#track-value-owner').value='me';
$('#track-value-month').value=dateNow();
prefValuation();refreshFX(dateNow(),'flow');refreshFX(dateNow(),'current');
render();
})();
