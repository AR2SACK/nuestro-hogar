/* Nuestro Hogar 2.5: acceso privado y sincronización opcional; exige RLS en Supabase. */
(function(){
'use strict';
const C=window.NH_CLOUD_CONFIG||{},configured=!!(C.url||C.publishableKey||C.householdId);
const HOUSE=String(C.householdId||''),KEYS={budget:'nuestro-hogar-v2',tracking:'nuestro-hogar-v21-seguimiento'};
const kinds=['budget','tracking'],$=s=>document.querySelector(s);
let sb=null,user=null,member=null,active=false,conflict=false,starting=false,channel=null,poll=null,backupReady=false,sendingLink=false;
const revisions={budget:0,tracking:0},snapshots={budget:'',tracking:''},dirty={budget:false,tracking:false},writing={budget:false,tracking:false},timers={budget:null,tracking:null};
const localString=k=>localStorage.getItem(KEYS[k])||'';
const localObject=k=>{try{return JSON.parse(localString(k))}catch(e){return null}};
const linkKey=()=> 'nh-cloud-linked:'+HOUSE+':'+(user?.id||'?');
const appliedKey=()=> 'nh-cloud-applied:'+HOUSE+':'+(user?.id||'?');
const signature=rows=>kinds.map(k=>k+':'+(rows.find(x=>x.doc_key===k)?.revision||0)).join('|');
// Los enlaces OTP e invitaciones caducan o son de un solo uso.
// Un enlace inválido jamás debe impedir mostrar el formulario de acceso.
const redirectError=(()=>{
 try{
  const q=new URLSearchParams(location.search||'');
  const h=new URLSearchParams((location.hash||'').replace(/^#/,''));
  const hasError=q.has('error')||q.has('error_code')||h.has('error')||h.has('error_code');
  if(!hasError)return '';
  const code=q.get('error_code')||h.get('error_code')||'';
  const details=q.get('error_description')||h.get('error_description')||'';
  // Retirar únicamente el error consumido; no conservar enlaces de acceso inválidos.
  try{history.replaceState(null,document.title,location.pathname)}catch(e){}
  if(code==='otp_expired'||/expir|invalid/i.test(details))
   return 'El enlace de invitación ya caducó o fue utilizado. Solicita un enlace nuevo desde esta pantalla y utiliza solamente el más reciente.';
  return 'No se pudo validar el enlace del correo. Solicita un enlace de acceso nuevo.';
 }catch(e){return ''}
})();
function status(s,error=false){const x=$('#nh-cloud-message');if(x){x.textContent=s;x.classList.toggle('nh-error',error)}}
function state(s,error=false){const x=$('#nh-cloud-state');if(x){x.textContent=s;x.classList.toggle('nh-alert',error)}}
function hideSections(){for(const id of ['#nh-cloud-login','#nh-cloud-choice','#nh-cloud-denied'])$(id).hidden=true}
function authPage(msg){
 hideSections();$('#nh-cloud-login').hidden=false;$('#nh-cloud-logout').hidden=!user;
 status(msg||redirectError||'Escribe el correo autorizado. Recibirás un enlace de acceso de un solo uso.');
}
function blockPage(){
 active=false;document.documentElement.classList.add('nh-cloud-locked');
 document.documentElement.classList.remove('nh-cloud-ready');$('#nh-cloud-gate').hidden=false;
}
function markReady(){
 active=true;conflict=false;
 for(const k of kinds)snapshots[k]=localString(k);
 $('#nh-cloud-gate').hidden=true;document.documentElement.classList.remove('nh-cloud-locked');
 document.documentElement.classList.add('nh-cloud-ready');
 state('✓ Hogar privado sincronizado');watch();
}
function backup(){
 const payload={app:'Nuestro Hogar 2.5',exported:new Date().toISOString(),...(localObject('budget')||{}),tracking:localObject('tracking')};
 const link=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=link;a.download='nuestro-hogar-respaldo-'+new Date().toISOString().slice(0,10)+'.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(link),3000);
 backupReady=true;$('#nh-cloud-use').disabled=false;$('#nh-cloud-upload').disabled=false;
 status('Respaldo local descargado. Ahora puedes completar la vinculación.');
}
function layout(){
 const overlay=document.createElement('div');overlay.id='nh-cloud-gate';
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Acceso privado');
 overlay.innerHTML=[
 '<section class="nh-cloud-card">',
 '<img src="./icons/endless-knot.svg" alt="" width="51" height="51"><h1>Nuestro Hogar</h1>',
 '<p class="nh-cloud-sub">Información financiera compartida · acceso privado</p>',
 '<p id="nh-cloud-message" role="status">Comprobando seguridad…</p>',
 '<div id="nh-cloud-login" hidden>',
 '<form id="nh-cloud-email-form"><label for="nh-cloud-email">Correo autorizado</label><input id="nh-cloud-email" required type="email" autocomplete="email" placeholder="correo@ejemplo.com"><button id="nh-cloud-send-link" type="submit">Enviar enlace de acceso</button></form>',
 '<p class="nh-cloud-sub">Supabase enviará un enlace de un solo uso, no un código numérico. Abre únicamente el enlace más reciente desde el dispositivo en el que deseas entrar. No compartas el enlace.</p></div>',
 '<div id="nh-cloud-choice" hidden><p id="nh-cloud-choice-info"></p>',
 '<button type="button" id="nh-cloud-backup">1. Descargar respaldo local</button>',
 '<button type="button" id="nh-cloud-use" disabled>2. Utilizar los datos compartidos</button>',
 '<button type="button" id="nh-cloud-upload" disabled>2. Subir mis datos a la nube privada</button>',
 '<p class="nh-cloud-sub">La vinculación inicial siempre exige respaldo y confirmación antes de reemplazar datos locales.</p></div>',
 '<div id="nh-cloud-denied" hidden><p>Esta cuenta no pertenece al hogar. Solo el propietario puede autorizarla desde su base privada.</p></div>',
 '<button type="button" id="nh-cloud-logout" class="nh-secondary" hidden>Cerrar sesión / cambiar de correo</button>',
 '</section>'
 ].join('');
 document.body.append(overlay);
 const css=document.createElement('style');css.textContent=[
 'html.nh-cloud-locked .layout,html.nh-cloud-locked body>main{visibility:hidden!important}',
 '#nh-cloud-gate{position:fixed;inset:0;background:#f4f7f9;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}',
 '#nh-cloud-gate[hidden]{display:none!important}',
 '.nh-cloud-card{box-sizing:border-box;max-width:470px;width:100%;padding:25px;border:1px solid #dae6ec;border-radius:16px;background:#fff;box-shadow:0 12px 35px #112a3d20;color:#183044;text-align:center;font:14px/1.5 system-ui,sans-serif}',
 '.nh-cloud-card h1{margin:7px 0;font-size:25px}.nh-cloud-sub{font-size:12px;color:#607488;line-height:1.5}',
 '#nh-cloud-message{background:#eaf4f5;border-radius:9px;padding:13px;text-align:left;overflow-wrap:anywhere}',
 '#nh-cloud-message.nh-error,#nh-cloud-denied{background:#ffeeed;color:#963e44}',
 '.nh-cloud-card form{margin-top:17px;text-align:left}.nh-cloud-card label{font-size:12px;display:block;margin-bottom:5px;font-weight:750}',
 '.nh-cloud-card input{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #cddae1;border-radius:9px;padding:9px 10px;font:16px system-ui,sans-serif}',
 '.nh-cloud-card button{width:100%;min-height:43px;margin-top:10px;padding:9px 10px;border-radius:9px;border:0;background:#0c8377;color:#fff;font-weight:750;cursor:pointer;white-space:normal}',
 '.nh-cloud-card button:disabled{opacity:.4;cursor:not-allowed}.nh-cloud-card .nh-secondary,#nh-cloud-backup{background:#e5eff2;color:#163d49}',
 '#nh-cloud-choice-info{font-size:12px;color:#465e6e;text-align:left}',
 '#nh-cloud-state{display:none;position:fixed;z-index:800;bottom:12px;right:12px;padding:9px 13px;border-radius:10px;background:#e5f6ed;color:#18684d;font:11px/1.5 system-ui,sans-serif;max-width:330px;box-shadow:0 4px 18px #0002}',
 'html.nh-cloud-ready #nh-cloud-state{display:block}#nh-cloud-state.nh-alert{background:#fff1de;color:#865d18}'
 ].join('');
 document.head.append(css);
 const badge=document.createElement('div');badge.id='nh-cloud-state';badge.setAttribute('role','status');badge.textContent='Conectando a nube privada…';document.body.append(badge);
 $('#nh-cloud-email-form').addEventListener('submit',sendCode);
 $('#nh-cloud-backup').addEventListener('click',backup);
 $('#nh-cloud-use').addEventListener('click',useCloud);
 $('#nh-cloud-upload').addEventListener('click',upload);
 $('#nh-cloud-logout').addEventListener('click',signOut);
 const logoutTarget=$('#export-json')?.parentElement||$('#track-storage-status')?.parentElement;
 if(logoutTarget){
  const logoutButton=document.createElement('button');
  logoutButton.id='nh-logout';logoutButton.type='button';logoutButton.className='btn';
  logoutButton.textContent='Cerrar sesión privada';logoutTarget.append(logoutButton);
  logoutButton.addEventListener('click',signOut);
 }
}
function loadLibrary(){
 return new Promise((resolve,reject)=>{
  if(window.supabase?.createClient){resolve(window.supabase);return}
  const script=document.createElement('script');script.async=true;script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  script.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(Error('La biblioteca de acceso no se cargó.'));
  script.onerror=()=>reject(Error('No se pudo descargar la biblioteca de acceso; revisa tu conexión.'));
  document.head.append(script);
 });
}
async function sendCode(e){
 e.preventDefault();
 if(sendingLink)return;
 const email=$('#nh-cloud-email').value.trim().toLowerCase();if(!email)return;
 sendingLink=true;
 const button=$('#nh-cloud-send-link');
 if(button){button.disabled=true;button.textContent='Solicitando enlace…'}
 status('Solicitando un enlace de acceso…');
 const redirectTo=new URL('./index.html',location.href).href;
 try{
  const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:redirectTo}});
  if(error)throw error;
  status('Solicitud enviada. Revisa tu correo (y spam) y abre únicamente el enlace más reciente. No solicites otro si ya recibiste uno válido.');
 }catch(err){
  const code=String(err?.code||'').toLowerCase(),message=String(err?.message||'');
  if(/email rate limit exceeded|over_email_send_rate_limit|rate limit/i.test(message+' '+code)){
   status('Supabase alcanzó su límite de correos. El servicio de email predeterminado permite aproximadamente 2 envíos por hora para todo el proyecto. No sigas pulsando Enviar: utiliza un enlace válido ya recibido o vuelve a intentarlo cuando se restablezca la cuota. No se han modificado tus datos.',true);
  }else if(/email_address_not_authorized/i.test(code+' '+message)){
   status('Supabase no permite enviar a ese destinatario con su servicio de correo predeterminado. Revisa que sea una cuenta autorizada en el proyecto.',true);
  }else{
   status('No se pudo solicitar el enlace: '+message,true);
  }
 }finally{
  sendingLink=false;
  if(button){button.disabled=false;button.textContent='Enviar enlace de acceso'}
 }
}
async function readCloud(){
 const {data,error}=await sb.from('nh_documents').select('doc_key,payload,revision,updated_at').eq('household_id',HOUSE);
 if(error)throw Error('No se pudo consultar el hogar: '+error.message);
 return Array.isArray(data)?data:[];
}
async function storeCloud(key,payload,expected){
 const {data,error}=await sb.rpc('nh_save_document',{
  p_household_id:HOUSE,p_doc_key:key,p_payload:payload,p_expected_revision:expected
 });
 if(error)throw Error(error.message);
 const rev=Number(data);if(!Number.isSafeInteger(rev)||rev<1)throw Error('Revisión del servidor inválida.');
 return rev;
}
function choose(rows){
 backupReady=false;hideSections();$('#nh-cloud-choice').hidden=false;$('#nh-cloud-logout').hidden=false;
 const incomplete=rows.length<kinds.length;
 $('#nh-cloud-use').hidden=incomplete;
 $('#nh-cloud-upload').hidden=!(incomplete&&member.role==='owner');
 $('#nh-cloud-use').disabled=true;$('#nh-cloud-upload').disabled=true;
 if(incomplete&&member.role==='owner'){
  $('#nh-cloud-choice-info').textContent='Falta completar la carga inicial del hogar. Descarga el respaldo; se crearán solo los documentos que todavía no existen, sin sobrescribir los guardados.';
  status('Hogar privado pendiente de primera carga o de completar la importación.');
 }else if(incomplete){
  $('#nh-cloud-choice-info').textContent='El propietario debe realizar la primera carga desde su dispositivo.';
  status('Esperando que el propietario cargue los datos.');
 }else{
  $('#nh-cloud-choice-info').textContent='Ya hay datos compartidos. Descarga un respaldo local antes de utilizar la versión compartida; no reemplazarás el contenido de la nube.';
  status('Cuenta autorizada. Elige qué hacer con la información de este dispositivo.');
 }
}
async function upload(){
 if(!backupReady||member?.role!=='owner')return;
 if(!confirm('¿Confirmas que subirás los datos actuales de este dispositivo como primera versión compartida?'))return;
 $('#nh-cloud-upload').disabled=true;status('Subiendo datos de forma privada…');
 try{
  const values={budget:localObject('budget'),tracking:localObject('tracking')};
  if(!values.budget||!Array.isArray(values.budget.scenarios))throw Error('No hay presupuesto local válido para subir.');
  const existing=await readCloud();
  for(const key of kinds){
   const saved=existing.find(r=>r.doc_key===key);
   if(saved){revisions[key]=Number(saved.revision);continue}
   const payload=values[key]&&typeof values[key]==='object'?values[key]:{schema:2,flows:[],values:[]};
   revisions[key]=await storeCloud(key,payload,0);
  }
  localStorage.setItem(linkKey(),'1');sessionStorage.removeItem(appliedKey());await boot();
 }catch(err){status('Carga no completada. No borramos tus datos locales: '+err.message,true);$('#nh-cloud-upload').disabled=false}
}
async function useCloud(){
 if(!backupReady)return;
 if(!confirm('¿Usar los datos compartidos del hogar en este dispositivo? El respaldo previo ya está descargado.'))return;
 localStorage.setItem(linkKey(),'1');sessionStorage.removeItem(appliedKey());await boot();
}
function applyCloud(rows){
 const sig=signature(rows);
 if(sessionStorage.getItem(appliedKey())===sig)return false;
 let changed=false;
 for(const key of kinds){
  const row=rows.find(d=>d.doc_key===key);if(!row)continue;
  const raw=JSON.stringify(row.payload);
  if(localString(key)!==raw){localStorage.setItem(KEYS[key],raw);changed=true}
 }
 sessionStorage.setItem(appliedKey(),sig);return changed;
}
async function boot(){
 if(starting)return;starting=true;blockPage();
 try{
  const {data,error}=await sb.auth.getUser();
  if(error&&!data?.user){
   const missing=/auth session missing|session missing|session not found|refresh token|invalid jwt|jwt expired/i.test(error.message||'');
   if(missing){user=null;member=null;authPage();return}
   throw Error('Sesión no validada: '+error.message);
  }
  if(!data?.user){user=null;member=null;authPage();return}
  user=data.user;
  const res=await sb.from('nh_members').select('role').eq('household_id',HOUSE).eq('user_id',user.id).maybeSingle();
  if(res.error)throw Error('No se pudo comprobar tu autorización: '+res.error.message);
  if(!res.data){member=null;hideSections();$('#nh-cloud-denied').hidden=false;$('#nh-cloud-logout').hidden=false;status('Acceso denegado: cuenta no autorizada.',true);return}
  member=res.data;
  const rows=await readCloud();
  for(const k of kinds)revisions[k]=Number(rows.find(d=>d.doc_key===k)?.revision||0);
  if(!localStorage.getItem(linkKey())||rows.length<kinds.length){choose(rows);return}
  const refresh=applyCloud(rows);
  if(refresh){status('Cargando datos del hogar compartido…');location.reload();return}
  markReady();
 }catch(e){
  // Mostrar una salida recuperable en lugar de una pantalla sin controles.
  authPage('No se pudo completar la verificación: '+(e?.message||String(e))+'. Comprueba la conexión o solicita un nuevo código.');
  $('#nh-cloud-logout').hidden=!user;
 }
 finally{starting=false}
}
function onLocalChange(key){
 if(!kinds.includes(key)||!active||conflict)return;
 if(localString(key)===snapshots[key])return;
 dirty[key]=true;state('Guardando datos en el hogar privado…');
 clearTimeout(timers[key]);timers[key]=setTimeout(()=>save(key),900);
}
async function save(key){
 if(!active||conflict||!dirty[key]||writing[key])return;
 writing[key]=true;
 const raw=localString(key);
 try{
  const payload=JSON.parse(raw);
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('Documento inválido');
  const version=await storeCloud(key,payload,revisions[key]);
  revisions[key]=version;snapshots[key]=raw;dirty[key]=false;
  sessionStorage.setItem(appliedKey(),kinds.map(k=>k+':'+revisions[k]).join('|'));
  if(localString(key)!==raw)dirty[key]=true;
  state('✓ Datos sincronizados de forma privada');
 }catch(e){
  if(/conflict|conflicto|versi|revisi/i.test(e.message)){
   conflict=true;state('⚠ Cambios simultáneos. Exporta un respaldo y revisa antes de sobrescribir.',true);
  }else state('⚠ Sincronización pendiente: '+e.message,true);
 }finally{
  writing[key]=false;
  if(dirty[key]&&active&&!conflict)timers[key]=setTimeout(()=>save(key),5000);
 }
}
async function pollRemote(){
 if(!active||conflict||kinds.some(k=>writing[k]))return;
 try{
  const rows=await readCloud();
  if(!rows.length)return;
  if(kinds.some(k=>revisions[k]!==Number(rows.find(d=>d.doc_key===k)?.revision||0))){
   if(kinds.some(k=>dirty[k])){
    conflict=true;state('⚠ Hay cambios nuevos en otro dispositivo. Descarga un respaldo antes de recargar.',true);return;
   }
   for(const k of kinds)revisions[k]=Number(rows.find(d=>d.doc_key===k)?.revision||0);
   if(applyCloud(rows)){state('Recibiendo información compartida…');location.reload()}
  }
 }catch(e){state('⚠ Sin conexión a la nube. Revisa antes de editar en otro dispositivo.',true)}
}
function watch(){
 if(channel){sb.removeChannel(channel);channel=null}
 try{
  channel=sb.channel('nh-'+HOUSE).on('postgres_changes',{
   event:'*',schema:'public',table:'nh_documents',filter:'household_id=eq.'+HOUSE
  },()=>void pollRemote()).subscribe();
 }catch(e){}
 if(poll)clearInterval(poll);
 poll=setInterval(()=>{if(!document.hidden)void pollRemote()},30000);
}
async function signOut(){
 if(conflict||kinds.some(k=>dirty[k]||writing[k])){
  status('Hay cambios no sincronizados. Guarda primero un respaldo JSON de tus datos; no cerraremos la sesión para evitar pérdidas.',true);return;
 }
 if(!confirm('¿Cerrar sesión y borrar las copias locales de este hogar en este navegador? La nube conservará los datos.'))return;
 try{await sb.auth.signOut()}catch(e){}
 for(const key of kinds)localStorage.removeItem(KEYS[key]);
 sessionStorage.removeItem(appliedKey());location.reload();
}
window.NHCloud={configured,onLocalChange,isConnected:()=>active,refresh:()=>pollRemote(),signOut};
if(!configured)return;
document.documentElement.classList.add('nh-cloud-locked');layout();
const valid=/^https:\/\/[^/\s]+/.test(String(C.url||''))&&String(C.publishableKey||'').length>20
 &&/^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/.test(HOUSE)
 &&!String(C.publishableKey).startsWith('sb_secret_');
if(!valid){status('Configuración privada incompleta o insegura. No se habilita el acceso hasta conectar el proyecto Supabase con una clave pública. Nunca coloques claves secretas.',true);return}
loadLibrary().then(lib=>{
 sb=lib.createClient(C.url,C.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 void boot();
 sb.auth.onAuthStateChange((event)=>{
  if(event==='SIGNED_OUT'){blockPage();user=null;member=null;authPage('La sesión terminó. Solicita un enlace nuevo para entrar.')}
  else if(event==='SIGNED_IN'&&!active&&!starting)setTimeout(()=>void boot(),60);
 });
}).catch(e=>status('Error al iniciar el acceso privado: '+e.message,true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void pollRemote()});
window.addEventListener('online',()=>{for(const k of kinds)if(dirty[k])void save(k);void pollRemote()});
})();
