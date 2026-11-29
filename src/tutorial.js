// Read-only, role-aware guided tour. No actions are dispatched to the application.
const prefix='costream.tutorial.v1.';
export function tutorialKey(access,page){return prefix+access.role+'.'+encodeURIComponent(String(access.name||'').trim().toLowerCase())+'.'+page;}
export function tutorialDecision({access,page,manual=false,continuation=false,storage}){
 if(!access||!['owner','moderator'].includes(access.role)||!['dashboard','editor'].includes(page))return false;
 if(manual||continuation)return true;
 try{return storage.getItem(tutorialKey(access,page))!=='seen';}catch{return true;}
}
export function markTutorial(storage,access,page,skipAll=false){
 for(const part of skipAll?['dashboard','editor']:[page])try{storage.setItem(tutorialKey(access,part),'seen');}catch{}
}
const step=(title,text,...targets)=>({title,text,targets});
export function tutorialSteps(access,page){
 const owner=access.role==='owner', p=access.permissions||{};
 if(page==='dashboard')return [
  step('Bienvenido a CoStream Studio',owner?'Desde aquí puedes preparar tus transmisiones, organizar tu equipo y conectar tus cuentas de streaming.':'Desde aquí puedes acceder al editor y colaborar con el streamer y su equipo.','#welcome'),
  step('Editor de overlays','Abre el editor para añadir imágenes, videos, textos y otros elementos a la pantalla de la transmisión.','.home-cards article:first-child'),
  step('Mi equipo',owner?'Invita moderadores, consulta quién está conectado y decide qué herramientas puede usar cada persona. También puedes retirar su acceso.':'Consulta quién está conectado y qué herramientas tienes disponibles. El propietario se encarga de las invitaciones y los permisos.','#toggle-team'),
  ...(owner?[step('Plataformas de streaming','Conecta tus cuentas de Twitch o YouTube para consultar el chat desde el editor. También puedes consultar la información de tu canal de Kick; su chat aún no está disponible.','#platform-card')]:[]),
  step('Tutorial y acceso','Usa el botón Tutorial cuando quieras repasar las herramientas. Para cerrar tu sesión, selecciona Salir. Ahora conozcamos el editor.','#tutorial-dashboard')
 ];
 return [
  step('Conoce el editor','A la izquierda encontrarás los recursos y las capas, en el centro la composición y a la derecha sus ajustes. En pantallas pequeñas, usa los botones Capas y Ajustes para abrir los paneles.','.top'),
  step('Preparación y En directo',p.edit===false?'Tu acceso no tiene permiso para publicar. Puedes trabajar en Preparación, pero las opciones En directo y Publicar están reservadas a quienes tengan ese permiso.':'En Preparación puedes organizar los elementos antes de mostrarlos. Pulsa Publicar cuando estén listos. En directo, tus cambios se reflejan en la transmisión.','.live-mode'),
  step('Estado de la transmisión','Consulta la conexión y quién está trabajando contigo. Ver salida muestra lo que ya se publicó; Vista previa muestra lo que estás preparando.','#live-connection','.livebar'),
  step('Publicación segura',owner?'Pulsa Publicar para enviar tu composición a OBS. Si quieres volver a lo que está publicado, utiliza Cargar salida.':'En directo, los elementos nuevos aparecen fuera del lienzo. Prepáralos allí y llévalos a la pantalla cuando estén listos. Recuerda que el pincel dibuja directamente sobre la salida.','.live-actions'),
  ...(owner?[step('Conectar OBS','Copia la URL OBS y agrégala como fuente de navegador en OBS Studio. Usa la misma resolución que tu composición y mantén el enlace en privado.','[data-action=obs-link]')]:[]),
  step('Biblioteca',p.library===false?'Puedes usar los recursos disponibles, pero no administrar la biblioteca.':'Sube y organiza tus imágenes, GIF, videos y audios. Desde la biblioteca puedes añadir recursos visuales al lienzo y preparar sonidos para el Soundboard.','[data-action=studio-assets]','[data-action=left]'),
  step('Elementos guardados',p.presets===false?'Puedes consultar y reutilizar los elementos disponibles, pero no administrar los guardados.':'Guarda los elementos que utilices con frecuencia para añadirlos a otras composiciones sin tener que crearlos de nuevo.','[data-action=studio-presets]','[data-action=left]'),
  step('Soundboard',p.sound===false?'El propietario no ha habilitado el Soundboard para tu acceso.':'Asigna sonidos a los botones, ajusta su volumen y reprodúcelos durante la transmisión. Comprueba primero que se escuchen en OBS.','[data-action=studio-sound]','[data-action=left]'),
  step('Chat en vivo','Consulta los mensajes de las plataformas conectadas. Puedes mover el panel, cambiar su tamaño, maximizarlo y filtrar los mensajes. Las cuentas se administran desde Inicio.','[data-action=stream-connect]','[data-action=left]'),
  ...(owner?[step('Compartir pantalla','Comparte la ventana de tu juego o la vista de OBS para que el equipo sepa dónde colocar los elementos. Solo se comparte la imagen con el equipo, no el audio.','[data-action=screen-reference]','[data-action=left]')]:[]),
  step('Referencia visual','Usa la pantalla compartida o consulta la transmisión mientras editas. Puedes cambiar la referencia o desactivarla en cualquier momento sin afectar lo que ve el público.','[data-action=screen-view]','[data-action=left]'),
  step('Insertar y organizar capas','Añade textos, figuras, imágenes o videos. Desde la lista de capas puedes cambiar su orden, duplicarlos, ocultarlos, bloquearlos o eliminarlos.','[data-action=text]','[data-action=left]'),
  step('Lienzo y navegación','Arrastra los elementos para colocarlos donde quieras. Usa el zoom y la cuadrícula para trabajar con mayor precisión. Lo que quede fuera del lienzo no aparecerá en OBS.','#viewport'),
  step('Dibujo y borrador','Dibuja sobre el lienzo y ajusta el color, el grosor y la opacidad del pincel. Puedes borrar trazos o deshacer cambios. En directo, los dibujos aparecen en la transmisión.','[data-action=brush]','.toolbar'),
  step('Propiedades y resolución','Selecciona un elemento para ajustar su tamaño, posición, rotación y apariencia. Configura la resolución de la composición para que coincida con la de tu fuente en OBS.','.right','[data-action=right]'),
  step('Proyectos y vista previa','Crea una composición nueva, abre un proyecto guardado o exporta tu trabajo. Usa Vista previa para comprobar cómo se verá antes de publicarlo.','.top-actions'),
  ...(owner?[step('Diagnóstico y respaldos','En Diagnóstico puedes revisar la conexión y el estado del servidor. Es recomendable guardar copias de seguridad de tus proyectos y recursos antes de actualizar el programa.','#diagnostics-button')]:[]),
  step('Atajos y ayuda','Consulta los atajos de teclado en el panel de capas para trabajar más rápido. Si necesitas repasar alguna herramienta, puedes volver a abrir el tutorial.','#tutorial-editor'),
  step('Todo listo','Ya puedes empezar a preparar tu composición. Prueba las herramientas en Preparación antes de publicar tu trabajo.','#tutorial-editor')
 ];
}

function storage(){try{return window.localStorage;}catch{return null;}}
function continuationFlag(){const url=new URL(location.href);if(url.searchParams.get('tutorial')!=='1')return false;url.searchParams.delete('tutorial');try{history.replaceState(history.state,'',url.pathname+url.search+url.hash);}catch{}return true;}
let opening=false;
async function waitForSplash(){const splash=document.getElementById('brand-splash');if(!splash)return;await new Promise(resolve=>{const obs=new MutationObserver(()=>{if(!splash.isConnected){clearTimeout(timer);obs.disconnect();resolve();}});const timer=setTimeout(()=>{obs.disconnect();resolve();},5100);obs.observe(document.body,{childList:true});});}
export async function launchTutorial({access,page,manual=false}){
 if(opening||document.querySelector('dialog.costream-tutorial[open]')||window.top!==window.self)return false;
 if((page==='dashboard'&&location.pathname!=='/')||(page==='editor'&&location.pathname!=='/editor')||new URLSearchParams(location.search).has('preview'))return false;
 const store=storage(),continuation=page==='editor'&&continuationFlag();
 if(!tutorialDecision({access,page,manual,continuation,storage:store}))return false;
 opening=true;
 try{
  if(page==='dashboard')await waitForSplash();
  if(document.querySelector('dialog[open]')||(page==='dashboard'&&document.getElementById('workspace')?.hidden))return false;
  showTour(access,page,store);return true;
 }finally{opening=false;}
}
function showTour(access,page,store){
 const steps=tutorialSteps(access,page), previousFocus=document.activeElement;let index=0,frame=0,closing=false;
 const d=document.createElement('dialog');d.className='costream-tutorial';d.setAttribute('aria-labelledby','cs-tour-title');d.setAttribute('aria-describedby','cs-tour-description');
 d.innerHTML='<div class="cs-tour-spot" hidden></div><div class="cs-tour-card"><div class="cs-tour-meta"><span class="cs-tour-chapter"></span><span class="cs-tour-count"></span></div><div class="cs-tour-track" aria-hidden="true"><span></span></div><div aria-live="polite" aria-atomic="true"><h2 id="cs-tour-title"></h2><p id="cs-tour-description"></p></div><div class="cs-tour-actions"><button type="button" class="cs-tour-skip">Omitir tutorial</button><span class="cs-tour-spacer"></span><button type="button" class="cs-tour-prev">Anterior</button><button type="button" class="primary cs-tour-next">Siguiente</button></div></div>';
 const find=q=>d.querySelector(q),card=find('.cs-tour-card'),spot=find('.cs-tour-spot'),next=find('.cs-tour-next'),prev=find('.cs-tour-prev');
 function target(){for(const selector of steps[index].targets){const el=document.querySelector(selector);if(!el||!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue;const r=el.getBoundingClientRect();if(r.width>0&&r.height>0)return el;}return null;}
 function layout(){cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(!d.open)return;const w=window.innerWidth,h=window.innerHeight,margin=12,gap=16;const el=target(),r=el?.getBoundingClientRect();const cw=card.offsetWidth,ch=card.offsetHeight;const clamp=(n,min,max)=>Math.min(Math.max(n,min),Math.max(min,max));let x=(w-cw)/2,y=(h-ch)/2;spot.hidden=true;
  if(r&&r.bottom>0&&r.top<h&&r.right>0&&r.left<w){const left=clamp(r.left-5,2,w-2),top=clamp(r.top-5,2,h-2),right=clamp(r.right+5,2,w-2),bottom=clamp(r.bottom+5,2,h-2);if(right-left>4&&bottom-top>4){spot.hidden=false;Object.assign(spot.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});if(w-right>=cw+gap+margin){x=right+gap;y=top;}else if(left>=cw+gap+margin){x=left-cw-gap;y=top;}else if(h-bottom>=ch+gap+margin){x=left;y=bottom+gap;}else if(top>=ch+gap+margin){x=left;y=top-ch-gap;}else{x=w-cw-margin;y=h-ch-margin;}}}
  card.style.left=clamp(x,margin,w-cw-margin)+'px';card.style.top=clamp(y,margin,h-ch-margin)+'px';});}
 function render(){const s=steps[index];find('.cs-tour-chapter').textContent=(page==='dashboard'?'01 / Dashboard':'02 / Editor')+' · Tutorial';find('.cs-tour-count').textContent=`${index+1} de ${steps.length}`;find('.cs-tour-track span').style.width=`${(index+1)/steps.length*100}%`;find('#cs-tour-title').textContent=s.title;find('#cs-tour-description').textContent=s.text;prev.disabled=index===0;next.textContent=index===steps.length-1?(page==='dashboard'?'Continuar al editor':'Finalizar'):'Siguiente';const el=target();if(el){const r=el.getBoundingClientRect();if(r.top<0||r.bottom>window.innerHeight||r.left<0||r.right>window.innerWidth)el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});}layout();}
 function cleanup(){cancelAnimationFrame(frame);window.removeEventListener('resize',layout);document.removeEventListener('scroll',layout,true);d.remove();if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});}
 function finish(skip=false){if(closing)return;closing=true;markTutorial(store,access,page,skip);d.close();cleanup();if(!skip&&page==='dashboard')location.assign('/editor?tutorial=1');}
 next.onclick=()=>{if(index===steps.length-1)finish();else{index++;render();}};
 prev.onclick=()=>{if(index>0){index--;render();}};
 find('.cs-tour-skip').onclick=()=>finish(true);d.addEventListener('cancel',e=>{e.preventDefault();finish(true);});
 d.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){e.preventDefault();next.click();}if(e.key==='ArrowLeft'){e.preventDefault();prev.click();}});
 d.addEventListener('close',()=>{if(!closing){closing=true;cleanup();}},{once:true});
 document.body.append(d);d.showModal();window.addEventListener('resize',layout);document.addEventListener('scroll',layout,true);render();next.focus();
}
