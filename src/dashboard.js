import {setPlatformOwner} from './platform-settings.js?v=099';
const $=id=>document.getElementById(id);
async function request(path,body){const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Error de conexión');return data;}
let role,teamTimer,teamBusy=false,activeAccess, introReady=Promise.resolve();
function openTutorial(manual=false){const a=activeAccess;if(!a)return;return introReady.then(()=>import('./tutorial.js?v=099')).then(m=>m.launchTutorial({access:a,page:'dashboard',manual})).catch(e=>console.warn('Tutorial no disponible',e));}
$('tutorial-dashboard').onclick=()=>openTutorial(true);
async function load(){try{const a=await request('/api/access');role=a.role;activeAccess=a;$('login').hidden=true;$('workspace').hidden=false;setPlatformOwner(role==='owner');$('welcome').textContent='Hola, '+a.name;$('role').textContent=a.role==='owner'?'Propietario del espacio':'Moderador del espacio';$('owner').hidden=a.role!=='owner';if(a.role==='owner'){$('address').value=location.origin;$('invite').value=a.invite;}openTutorial();await refreshTeam();clearInterval(teamTimer);teamTimer=setInterval(refreshTeam,5000);}catch{activeAccess=null;setPlatformOwner(false);$('workspace').hidden=true;$('login').hidden=false;}}
$('join').onsubmit=async e=>{e.preventDefault();$('error').textContent='';const b=e.submitter;b.disabled=true;try{await request('/api/access/join',{name:$('alias').value,code:$('code').value.trim()});$('code').value='';await load();}catch(err){$('error').textContent=err.message;}finally{b.disabled=false;}};
$('logout').onclick=async()=>{try{await request('/api/access/logout',{});location.reload();}catch(e){alert(e.message);}};
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{const i=$(b.dataset.copy);try{await navigator.clipboard.writeText(i.value);b.textContent='Copiado';}catch{i.select();}});

const permissionNames={edit:'Publicar y editar el lienzo (incl. Paint y audio de video)',sound:'Usar y configurar Soundboard',library:'Subir y organizar biblioteca',presets:'Administrar elementos guardados'};
function element(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;}
function renderTeam(data){
 $('team-count').textContent=data.online.length+' conectado(s)';$('team-owner').hidden=role!=='owner';
 if(role==='owner'&&data.invite)$('invite').value=data.invite;
 const list=$('team-list');
 // Preserve in-progress checkbox edits while refreshing presence.
 const old=new Map([...list.querySelectorAll('[data-member]')].map(el=>[el.dataset.member,el]));
 const members=role==='owner'?data.members:data.online;
 if(role!=='owner'){list.replaceChildren();const own=element('p','Tus permisos: '+Object.keys(permissionNames).filter(k=>data.permissions[k]).map(k=>permissionNames[k]).join(' · '),'muted');list.append(own);for(const m of members){const row=element('div',m.name+' · '+(m.role==='owner'?'Propietario':'Moderador'),'member');list.append(row);}return;}
 for(const m of members){let row=old.get(m.id);if(row){old.delete(m.id);row.querySelector('strong').textContent=m.name+' · '+(m.role==='owner'?'Propietario':'Moderador');row.querySelector('.state').textContent=m.online?'● Conectado':'○ Desconectado';row.querySelector('.state').classList.toggle('online',m.online);if(row.dataset.dirty!=='1')for(const input of row.querySelectorAll('[data-permission]'))input.checked=m.permissions[input.dataset.permission];continue;}
 row=element('div',null,'member');row.dataset.member=m.id;const header=element('div',null,'row');header.append(element('strong',m.name+' · '+(m.role==='owner'?'Propietario':'Moderador')),element('span',m.online?'● Conectado':'○ Desconectado','state'+(m.online?' online':'')));row.append(header);
 if(m.role==='moderator'){const grid=element('div',null,'permission-grid');for(const [key,title] of Object.entries(permissionNames)){const label=element('label'),input=element('input');input.type='checkbox';input.dataset.permission=key;input.checked=m.permissions[key];input.onchange=()=>{row.dataset.dirty='1';save.disabled=false;};label.append(input,document.createTextNode(title));grid.append(label);}row.append(grid);const save=element('button','Guardar permisos','primary');save.disabled=true;save.onclick=async()=>{const perms=Object.fromEntries([...grid.querySelectorAll('input')].map(input=>[input.dataset.permission,input.checked]));save.disabled=true;try{await request('/api/team',{action:'permissions',id:m.id,permissions:perms});row.dataset.dirty='0';$('team-error').textContent='Permisos guardados.';}catch(e){save.disabled=false;$('team-error').textContent=e.message;}};const revoke=element('button','Revocar acceso','danger'),confirm=element('button','Confirmar revocación','danger'),cancel=element('button','Cancelar');confirm.hidden=cancel.hidden=true;revoke.onclick=()=>{revoke.hidden=true;confirm.hidden=cancel.hidden=false;};cancel.onclick=()=>{revoke.hidden=false;confirm.hidden=cancel.hidden=true;};confirm.onclick=async()=>{confirm.disabled=true;try{await request('/api/team',{action:'revoke',id:m.id});row.remove();$('team-error').textContent='Acceso revocado. Cambia el código si no debe volver a entrar.';await refreshTeam();}catch(e){confirm.disabled=false;$('team-error').textContent=e.message;}};row.append(save,revoke,confirm,cancel);}
 list.append(row);
 }for(const row of old.values())row.remove();
}
async function refreshTeam(){if(teamBusy)return;teamBusy=true;try{const data=await request('/api/team');renderTeam(data);}catch(e){$('team-error').textContent=e.message;}finally{teamBusy=false;}}
$('rotate-invite').onclick=()=>{$('rotate-confirm').hidden=false;};$('rotate-no').onclick=()=>{$('rotate-confirm').hidden=true;};$('rotate-yes').onclick=async()=>{try{const r=await request('/api/team',{action:'rotate'});$('invite').value=r.invite;$('rotate-confirm').hidden=true;$('team-error').textContent='Código actualizado. Las sesiones vigentes se mantienen.';}catch(e){$('team-error').textContent=e.message;}};

load();
introReady=import('./splash.js?v=099').then(m=>m.initBrandSplash()).catch(e=>console.warn('Animación de inicio no disponible',e));

$('toggle-team').onclick=()=>{const panel=$('team-panel'),open=panel.hidden;panel.hidden=!open;$('toggle-team').setAttribute('aria-expanded',String(open));$('toggle-team').textContent=open?'Cerrar mi equipo':'Abrir mi equipo →';if(open)panel.scrollIntoView({block:'nearest'});};
