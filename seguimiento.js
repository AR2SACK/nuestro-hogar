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
const nowMonth=()=>new Date().toISOString().slice(0,7);
const validMonth=m=>typeof m==='string'&&/^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(m);
const clean=(v,max=1000000000)=>Math.max(0,Math.min(max,Number.isFinite(Number(v))?Number(v):0));
const ownerName={me:'Tú',partner:'Tu pareja'};
const empty=()=>({schema:1,rate:0,flows:[],values:[],rules:{loss:{enabled:true,threshold:10},goal:{enabled:false,threshold:100000},compliance:{enabled:false,threshold:80}}});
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
 d.rate=clean(raw.rate,1000);
 if(Array.isArray(raw.flows)) d.flows=raw.flows.slice(0,1600).filter(e=>validMonth(e.month)&&['me','partner'].includes(e.owner)).map(e=>({
  id:String(e.id||uniqueId()).slice(0,70),month:e.month,owner:e.owner,kind:e.kind==='retiro'?'retiro':'aporte',currency:e.currency==='USD'?'USD':'MXN',amount:clean(e.amount),fx:clean(e.fx,1000)
 })).filter(e=>e.amount>=0&&(e.currency==='MXN'||e.fx>0));
 if(Array.isArray(raw.values)) d.values=raw.values.slice(0,400).filter(e=>validMonth(e.month)&&['me','partner'].includes(e.owner)).map(e=>({
  month:e.month,owner:e.owner,currency:e.currency==='USD'?'USD':'MXN',amount:clean(e.amount),fx:clean(e.fx,1000)
 })).filter(e=>e.currency==='MXN'||e.fx>0);
 for(const key of Object.keys(d.rules)){const r=raw.rules?.[key];if(r){d.rules[key].enabled=r.enabled===true;d.rules[key].threshold=clean(r.threshold,key==='goal'?1000000000:100)}}
 return d;
}
try{const saved=localStorage.getItem(KEY);if(saved)data=validate(JSON.parse(saved))}catch(e){localOK=false}
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(data));localOK=true}catch(e){localOK=false}
 const status=$('#track-storage-status');if(status)status.textContent=localOK?'✓ Historial guardado en este navegador':'⚠ No se pudo guardar. Exporta un respaldo JSON.';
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
function valuation(owner,date){return data.values.find(e=>e.owner===owner&&e.month===date)}
function latestDate(){
 const dates=[...new Set(data.values.map(v=>v.month))].sort();
 return dates.length?dates[dates.length-1]:null;
}
function viewInfo(owner,date){
 const contributions=flowTotal(owner,date,'aporte'),withdrawals=flowTotal(owner,date,'retiro'),net=contributions-withdrawals;
 let val=null;
 if(owner==='both'){
  const a=valuation('me',date),b=valuation('partner',date);
  if(a&&b)val=toMXN(a)+toMXN(b);
 }else{const a=valuation(owner,date);if(a)val=toMXN(a)}
 const gain=val===null?null:val-net;
 const growth=val!==null&&net>0?gain/net*100:null;
 return {contributions,withdrawals,net,val,gain,growth};
}
function getConversionRate(owner,date){
 const v=owner==='both'?null:valuation(owner,date);
 return data.rate>0?data.rate:(v?.fx>0?v.fx:0);
}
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
 setText('#track-month-status',target>0?percentage(cash/target*100)+' del plan activo':(cash>0?'Aportaciones registradas; plan $0':'Plan activo de $0'));
 const cards=$('#track-owner-cards');cards.replaceChildren();
 for(const owner of ['me','partner','both']){
  const info=viewInfo(owner,chosen);
  const rate=getConversionRate(owner,chosen);
  const label=owner==='both'?'Conjunto':ownerName[owner];
  const el=document.createElement('article');el.className='track-owner-card';
  const header=document.createElement('h3');header.textContent=label;el.append(header);
  const body=document.createElement('div');
  body.className='track-owner-body';
  const content=[
   ['Aportaciones acumuladas',mx(info.contributions)],
   ['Retiros acumulados',mx(info.withdrawals)],
   ['Capital neto aportado',mx(info.net)],
   ['Cartera valorada',info.val===null?'Sin valoración':mx(info.val)],
   ['Equivalente USD',info.val===null?'—':rate>0?usd(info.val/rate):'Falta tipo de cambio'],
   ['Balance simple',info.gain===null?'—':mx(info.gain)+' ('+percentage(info.growth)+')']
  ];
  for(const [name,val] of content){
   const row=document.createElement('div');row.className='mini-row';
   const span=document.createElement('span');span.textContent=name;
   const strong=document.createElement('strong');strong.textContent=val;
   if(name==='Balance simple'&&info.gain!==null)strong.style.color=info.gain>=0?'var(--green)':'var(--red)';
   row.append(span,strong);body.append(row);
  }
  if(owner==='both'&&!valuation('me',chosen)||owner==='both'&&!valuation('partner',chosen)){
   const n=document.createElement('p');n.className='note';n.textContent='El valor conjunto solo aparece cuando ambos registran su valoración del mismo mes.';body.append(n)
  }
  el.append(body);cards.append(el);
 }
 setText('#track-last-month',latest?'Último mes valorado: '+latest:'Todavía no hay valoraciones');
}
function drawTables(){
 const tbody=$('#track-flow-rows');tbody.replaceChildren();
 const ordered=[...data.flows].sort((a,b)=>b.month.localeCompare(a.month)||b.id.localeCompare(a.id));
 if(!ordered.length){const tr=document.createElement('tr');tr.innerHTML='<td colspan="7" class="muted">Todavía no hay aportaciones registradas.</td>';tbody.append(tr)}
 for(const e of ordered.slice(0,140)){
  const tr=document.createElement('tr');
  const values=[e.month,ownerName[e.owner],e.kind==='aporte'?'Aporte':'Retiro',e.currency, e.currency==='USD'?usd(e.amount):mx(e.amount),mx(toMXN(e))];
  for(let i=0;i<values.length;i++){const td=document.createElement('td');td.textContent=values[i];if(i>=4)td.className='num';tr.append(td)}
  const actions=document.createElement('td');
  const edit=document.createElement('button');edit.type='button';edit.className='btn small';edit.textContent='Editar';edit.dataset.trackEdit=e.id;
  const del=document.createElement('button');del.type='button';del.className='btn small danger';del.textContent='Borrar';del.dataset.trackDelete=e.id;
  actions.append(edit,document.createTextNode(' '),del);tr.append(actions);tbody.append(tr);
 }
 const vbody=$('#track-value-rows');vbody.replaceChildren();
 const vals=[...data.values].sort((a,b)=>b.month.localeCompare(a.month)||a.owner.localeCompare(b.owner));
 if(!vals.length){const tr=document.createElement('tr');tr.innerHTML='<td colspan="6" class="muted">Sin valoraciones mensuales.</td>';vbody.append(tr)}
 for(const v of vals.slice(0,100)){
  const tr=document.createElement('tr');
  const cells=[v.month,ownerName[v.owner],v.currency==='USD'?usd(v.amount):mx(v.amount),v.currency==='USD'?mx(toMXN(v)):(v.fx>0?usd(v.amount/v.fx):'—'),mx(toMXN(v))];
  for(let i=0;i<cells.length;i++){const td=document.createElement('td');td.textContent=cells[i];if(i>=2)td.className='num';tr.append(td)}
  const td=document.createElement('td'),del=document.createElement('button');del.type='button';del.className='btn small danger';del.dataset.valueDelete=v.owner+'|'+v.month;del.textContent='Borrar';td.append(del);tr.append(td);vbody.append(tr);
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
 drawSummary();drawTables();chart();rules();
}
function prefValuation(){
 const owner=$('#track-value-owner').value,m=$('#track-value-month').value;
 const old=valuation(owner,m);
 const el=$('#track-value-amount');
 if(old){$('#track-value-currency').value=old.currency;el.value=old.amount;$('#track-value-fx').value=old.fx||'';setText('#track-value-submit','Actualizar valoración');}
 else{el.value='';$('#track-value-fx').value=data.rate||'';setText('#track-value-submit','Guardar valoración')}
}
function clearFlow(){
 editFlowId=null;
 $('#track-flow-form').reset();
 $('#track-flow-month').value=month;
 $('#track-flow-fx').value=data.rate||'';
 setText('#track-flow-submit','Guardar movimiento');
 $('#track-flow-cancel').hidden=true;
}
$('#track-month').value=month;
$('#track-flow-month').value=month;
$('#track-value-month').value=month;
$('#track-fx').value=data.rate||'';
$('#track-flow-fx').value=data.rate||'';
$('#track-value-fx').value=data.rate||'';
$('#track-month').addEventListener('change',e=>{if(validMonth(e.target.value)){month=e.target.value;render()}});
$('#track-fx').addEventListener('change',e=>{data.rate=clean(e.target.value,1000);save();});
$('#track-flow-currency').addEventListener('change',e=>{if(e.target.value==='USD'&&!$('#track-flow-fx').value)$('#track-flow-fx').value=data.rate||''});
$('#track-value-currency').addEventListener('change',e=>{if(e.target.value==='USD'&&!$('#track-value-fx').value)$('#track-value-fx').value=data.rate||''});
$('#track-flow-form').addEventListener('submit',e=>{
 e.preventDefault();
 const f=$('#track-flow-form');
 const entry={id:editFlowId||uniqueId(),month:$('#track-flow-month').value,owner:$('#track-flow-owner').value,kind:$('#track-flow-kind').value,currency:$('#track-flow-currency').value,amount:Number($('#track-flow-amount').value),fx:Number($('#track-flow-fx').value)||0};
 if(!validMonth(entry.month)||!['me','partner'].includes(entry.owner)||!['aporte','retiro'].includes(entry.kind)||!['USD','MXN'].includes(entry.currency)||!Number.isFinite(entry.amount)||entry.amount<=0||entry.amount>1000000000){window.alert('Revisa los datos de la aportación o retiro. La cantidad debe ser mayor que cero.');return}
 if(entry.currency==='USD'&&(!Number.isFinite(entry.fx)||entry.fx<=0)){window.alert('Para importes en USD introduce el tipo de cambio MXN por USD correspondiente a esa aportación.');return}
 if(data.flows.length>=1600&&!editFlowId){window.alert('Límite de movimientos alcanzado; exporta un respaldo antes de continuar.');return}
 const index=data.flows.findIndex(x=>x.id===editFlowId);
 if(index>=0)data.flows[index]=entry;else data.flows.push(entry);
 month=entry.month;$('#track-month').value=month;
 clearFlow();save();
});
$('#track-flow-cancel').addEventListener('click',clearFlow);
$('#track-value-form').addEventListener('submit',e=>{
 e.preventDefault();
 const v={month:$('#track-value-month').value,owner:$('#track-value-owner').value,currency:$('#track-value-currency').value,amount:Number($('#track-value-amount').value),fx:Number($('#track-value-fx').value)||0};
 if(!validMonth(v.month)||!['me','partner'].includes(v.owner)||!['USD','MXN'].includes(v.currency)||!Number.isFinite(v.amount)||v.amount<0||v.amount>1000000000){window.alert('Revisa el mes, la cartera y el importe de la valoración.');return}
 if(v.currency==='USD'&&v.fx<=0){window.alert('Indica el tipo de cambio MXN por USD de esta valoración.');return}
 if(!valuation(v.owner,v.month)&&data.values.length>=400){window.alert('Límite de valoraciones alcanzado.');return}
 data.values=data.values.filter(x=>!(x.month===v.month&&x.owner===v.owner));data.values.push(v);
 month=v.month;$('#track-month').value=month;
 save();prefValuation();
});
for(const id of ['#track-value-owner','#track-value-month'])$(id).addEventListener('change',prefValuation);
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
  editFlowId=v.id;$('#track-flow-month').value=v.month;$('#track-flow-owner').value=v.owner;$('#track-flow-kind').value=v.kind;$('#track-flow-currency').value=v.currency;$('#track-flow-amount').value=v.amount;$('#track-flow-fx').value=v.fx||'';
  setText('#track-flow-submit','Guardar cambios');$('#track-flow-cancel').hidden=false;
  $('#track-flow-form').scrollIntoView({behavior:'smooth',block:'center'});return
 }
 if(el.dataset.trackDelete){
  const v=data.flows.find(x=>x.id===el.dataset.trackDelete);
  if(v&&confirm('¿Eliminar este movimiento de '+mx(toMXN(v))+'?')){data.flows=data.flows.filter(x=>x.id!==v.id);if(editFlowId===v.id)clearFlow();save()}return
 }
 if(el.dataset.valueDelete){
  const [who,m]=el.dataset.valueDelete.split('|');
  if(confirm('¿Eliminar la valoración de '+ownerName[who]+' de '+m+'?')){data.values=data.values.filter(v=>v.owner!==who||v.month!==m);save();prefValuation()}return
 }
});
document.addEventListener('nh-budget-updated',()=>{if($('#view-seguimiento').classList.contains('active'))render()});
document.addEventListener('nh-tracking-update',()=>{
 try{const v=localStorage.getItem(KEY);data=v?validate(JSON.parse(v)):empty()}catch(e){data=empty()}
 $('#track-fx').value=data.rate||'';
 for(const name of ['loss','goal','compliance']){$('#track-rule-'+name).checked=data.rules[name].enabled;$('#track-limit-'+name).value=data.rules[name].threshold}
 render();
});
$('#track-value-owner').value='me';
$('#track-value-month').value=month;
prefValuation();
render();
})();
