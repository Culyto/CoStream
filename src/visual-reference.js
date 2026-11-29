import {setupScreenReference} from './screen-reference.js?v=099';
import {embedURL,watchURL,validateReference} from './reference-config.js?v=099';
const labels={twitch:'Twitch',kick:'Kick',youtube:'YouTube'};
const modes=['off','auto','capture','stream'];
export function setupVisualReference({role,toast,fit}){
 const monitor=document.querySelector('#reference-monitor'), image=document.querySelector('#screen-reference'), toggle=document.querySelector('#screen-view');
 const key='streamforge-visual-reference';let pref={mode:'off',opacity:85};
 try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v&&modes.includes(v.mode))pref={mode:v.mode,opacity:Math.min(100,Math.max(0,Number(v.opacity)||0))};}catch{}
 let source=null,config={platform:'auto',id:''},hasFrame=false,iframe=null,sourceKey='',alive=true,notice='',refreshing=false;
 const savePref=()=>{try{localStorage.setItem(key,JSON.stringify(pref));}catch{}};
 monitor.innerHTML='<div class="reference-head"><strong id="ref-player-title">Monitor de transmisión</strong><span class="muted">Referencia local · no sale en OBS</span><button id="ref-load">Cargar reproductor</button><a id="ref-external" target="_blank" rel="noopener noreferrer">Abrir plataforma ↗</a><button id="ref-hide">Cerrar</button></div><div id="ref-player" class="ref-player"><p id="ref-hint"></p></div>';
 const player=monitor.querySelector('#ref-player'),hint=monitor.querySelector('#ref-hint'),load=monitor.querySelector('#ref-load'),external=monitor.querySelector('#ref-external'),title=monitor.querySelector('#ref-player-title');
 const removePlayer=()=>{iframe?.remove();iframe=null;load.textContent='Cargar reproductor';hint.hidden=false;};
 const capture=setupScreenReference({role,toast,onFrame:next=>{hasFrame=next;render();}});
 function render(){
  image.style.opacity=String(pref.opacity/100);
  const showStream=(pref.mode==='stream'||(pref.mode==='auto'&&!hasFrame));
  const newKey=source?source.platform+':'+source.id:'';
  if(!showStream||newKey!==sourceKey){removePlayer();sourceKey=newKey;}
  const wasHidden=monitor.hidden;monitor.hidden=!showStream;
  title.textContent=source?`${labels[source.platform]} · ${source.id}`:'Monitor de transmisión';
  external.hidden=!source;if(source)external.href=watchURL(source);else external.removeAttribute('href');
  load.disabled=!source;
  hint.textContent=source?'Pulsa Cargar reproductor y utiliza los controles de la plataforma. El directo puede tener retraso.':'No hay canal de referencia. El propietario puede configurarlo en Referencia visual.';
  if(notice&&!source)hint.textContent=notice;
  toggle.classList.toggle('active',pref.mode!=='off');toggle.title=hasFrame&&['auto','capture'].includes(pref.mode)?'Captura directa activa':pref.mode==='capture'?'Esperando pantalla del propietario':'Referencia visual del editor';
  if(wasHidden!==monitor.hidden)requestAnimationFrame(fit);
 }
 function setMode(mode){if(!modes.includes(mode))return;pref.mode=mode;savePref();capture.setView(mode==='auto'||mode==='capture');render();if(mode==='capture'&&!hasFrame)toast('Esperando la captura del propietario.');if(mode!=='off')refresh();}
 async function refresh(){if(!alive||refreshing)return;refreshing=true;try{const r=await fetch('/api/reference',{cache:'no-store',signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error('Referencia no disponible');const d=await r.json();config=d.config;source=d.source;notice='';render();}catch{notice='No se pudo consultar la referencia. Vuelve a intentarlo.';if(!source)render();}finally{refreshing=false;}}
 load.onclick=()=>{if(iframe){removePlayer();return;}if(!source||monitor.hidden)return;const rect=player.getBoundingClientRect();if(rect.width<(source.platform==='twitch'?400:200)||rect.height<(source.platform==='twitch'?300:200)){toast('No hay espacio suficiente para el reproductor. Amplía la ventana o abre la plataforma.');return;}iframe=document.createElement('iframe');iframe.title='Directo de '+labels[source.platform];iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;iframe.src=embedURL(source,location.origin);hint.hidden=true;player.append(iframe);load.textContent='Descargar reproductor';};
 monitor.querySelector('#ref-hide').onclick=()=>setMode('off');
 const resize=new ResizeObserver(()=>{if(iframe&&source){const rect=player.getBoundingClientRect();if(rect.width<(source.platform==='twitch'?400:200)||rect.height<(source.platform==='twitch'?300:200))removePlayer();}});resize.observe(player);
 // Do not leave external players running in a hidden tab.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)removePlayer();});
 function open(){
  if(document.querySelector('#reference-dialog'))return;
  const d=document.createElement('dialog');d.id='reference-dialog';d.className='obs-dialog reference-dialog';
  d.innerHTML='<h2>Referencia visual</h2><p>Solo cambia tu editor. No se incluye en la salida de OBS.</p><label class="field">Modo<select id="ref-mode"><option value="off">Fondo transparente</option><option value="auto">Automático · captura / transmisión</option><option value="capture">Captura directa de pantalla / OBS</option><option value="stream">Transmisión de la plataforma</option></select></label><label class="field">Opacidad de la captura <output id="ref-opacity-value"></output><input id="ref-opacity" type="range" min="0" max="100"></label><p class="muted">El reproductor oficial se muestra junto al lienzo para mantener visibles sus controles. Se carga bajo demanda. La captura directa sí aparece detrás de los overlays.</p><div id="ref-owner" hidden><hr><h3>Canal de referencia del equipo</h3><label class="field">Plataforma<select id="ref-platform"><option value="auto">Usar canal conectado (Twitch primero)</option><option value="twitch">Twitch</option><option value="kick">Kick</option><option value="youtube">YouTube</option></select></label><label id="ref-id-row" class="field">Canal o ID del directo<input id="ref-id" maxlength="60" autocomplete="off"></label><button id="ref-save" class="primary">Guardar canal para el equipo</button><p class="muted" id="ref-result" role="status"></p></div><div class="row"><button id="ref-close">Cerrar</button></div>';
  document.body.append(d);const q=s=>d.querySelector(s),mode=q('#ref-mode'),opacity=q('#ref-opacity'),out=q('#ref-opacity-value');mode.value=pref.mode;opacity.value=pref.opacity;out.textContent=pref.opacity+'%';mode.onchange=()=>setMode(mode.value);opacity.oninput=()=>{pref.opacity=Number(opacity.value);out.textContent=pref.opacity+'%';savePref();render();};
  const owner=q('#ref-owner'),platform=q('#ref-platform'),id=q('#ref-id'),result=q('#ref-result'),save=q('#ref-save');owner.hidden=role!=='owner';
  const syncFields=()=>{q('#ref-id-row').hidden=platform.value==='auto';id.placeholder=platform.value==='youtube'?'ID del video (11 caracteres)':'Nombre del canal';};platform.value=config.platform;id.value=config.id;platform.onchange=syncFields;syncFields();
  if(role==='owner')save.onclick=async()=>{save.disabled=true;try{const next=validateReference({platform:platform.value,id:id.value});const r=await fetch('/api/reference',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(next),signal:AbortSignal.timeout(5000)});const data=await r.json();if(!r.ok)throw Error(data.error);config=data.config;source=data.source;render();result.textContent='Canal guardado para todo el equipo.';}catch(e){result.textContent=e.message;}finally{save.disabled=false;}};
  q('#ref-close').onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
 }
 const timer=setInterval(()=>{if(pref.mode!=='off')refresh();},5000);
 window.addEventListener('pagehide',()=>{alive=false;clearInterval(timer);resize.disconnect();removePlayer();});
 setMode(pref.mode);refresh();return {open,toggleShare:capture.toggleShare};
}
