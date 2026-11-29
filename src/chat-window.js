// Non-modal chat window. Pointer capture prevents iframe from swallowing drag/resize events.
export function openChat(){
 const existing=document.getElementById('chat-window');if(existing){existing.querySelector('.chat-close').focus();return;}
 const panel=document.createElement('section');panel.id='chat-window';panel.className='chat-window';panel.setAttribute('aria-label','Chat en vivo');
 panel.innerHTML='<header><strong>Chat en vivo</strong><button type="button" class="chat-max" title="Maximizar chat" aria-label="Maximizar chat" aria-pressed="false">□</button><button type="button" class="chat-close" title="Cerrar chat" aria-label="Cerrar chat">×</button></header><iframe title="Chat en vivo" src="/streaming?embed=1"></iframe><footer><button class="chat-grip chat-grip-left" type="button" aria-label="Redimensionar desde la izquierda" title="Arrastra para cambiar tamaño desde la izquierda">◣</button><span>Arrastra la esquina para cambiar el tamaño</span><button class="chat-grip" type="button" aria-label="Cambiar tamaño del chat con las flechas" title="Arrastra para redimensionar; flechas para ajustar">◢</button></footer>';
 document.body.append(panel);const head=panel.querySelector('header'),close=panel.querySelector('.chat-close'),max=panel.querySelector('.chat-max'),grip=panel.querySelector('.chat-grip:not(.chat-grip-left)'),leftGrip=panel.querySelector('.chat-grip-left');let gesture=null,restore=null;
 const margin=8, clamp=(n,a,b)=>Math.max(a,Math.min(Math.max(a,b),n));
 const bounds=()=>({w:Math.max(1,innerWidth-margin*2),h:Math.max(1,innerHeight-margin*2)});
 const rect=()=>{const r=panel.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};};
 function place(r){const b=bounds(),w=clamp(r.w,Math.min(270,b.w),b.w),h=clamp(r.h,Math.min(220,b.h),b.h);Object.assign(panel.style,{right:'auto',left:clamp(r.x,margin,innerWidth-margin-w)+'px',top:clamp(r.y,margin,innerHeight-margin-h)+'px',width:w+'px',height:h+'px'});}
 function resize(w,h){const r=rect(),b=bounds();place({...r,w:clamp(w,Math.min(270,b.w),innerWidth-margin-r.x),h:clamp(h,Math.min(220,b.h),innerHeight-margin-r.y)});}
 function fit(){if(restore)place({x:margin,y:margin,...bounds()});else place(rect());}
 function toggleMax(){if(restore){const r=restore;restore=null;place(r);}else{restore=rect();place({x:margin,y:margin,...bounds()});}max.setAttribute('aria-pressed',String(!!restore));max.textContent=restore?'❐':'□';max.title=max.ariaLabel=restore?'Restaurar tamaño':'Maximizar chat';grip.disabled=leftGrip.disabled=!!restore;}
 max.onclick=toggleMax;head.ondblclick=e=>{if(!e.target.closest('button'))toggleMax();};
 close.onclick=()=>{window.removeEventListener('resize',fit);panel.remove();document.querySelector('[data-action=stream-connect]')?.focus();};
 function start(e,mode){if(restore||e.button!==0||(mode==='move'&&e.target.closest('button')))return;e.preventDefault();const target=e.currentTarget;gesture={mode,r:rect(),x:e.clientX,y:e.clientY,id:e.pointerId};target.setPointerCapture(e.pointerId);panel.classList.add('chat-gesturing');}
 function move(e){if(!gesture||gesture.id!==e.pointerId)return;const {mode,r,x,y}=gesture,dx=e.clientX-x,dy=e.clientY-y;if(mode==='move')place({...r,x:r.x+dx,y:r.y+dy});else if(mode==='size-left'){const b=bounds(),right=r.x+r.w,x=clamp(r.x+dx,margin,right-Math.min(270,b.w));place({x,y:r.y,w:right-x,h:clamp(r.h+dy,Math.min(220,b.h),innerHeight-margin-r.y)});}else resize(r.w+dx,r.h+dy);}
 function end(e){if(gesture?.id!==e.pointerId)return;gesture=null;panel.classList.remove('chat-gesturing');}
 for(const [target,mode] of [[head,'move'],[grip,'size'],[leftGrip,'size-left']]){target.addEventListener('pointerdown',e=>start(e,mode));target.addEventListener('pointermove',move);for(const event of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(event,end);}
 grip.onkeydown=leftGrip.onkeydown=e=>{if(restore||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const r=rect(),d=e.shiftKey?40:12;resize(r.w+(e.key==='ArrowRight'?d:e.key==='ArrowLeft'?-d:0),r.h+(e.key==='ArrowDown'?d:e.key==='ArrowUp'?-d:0));};
 window.addEventListener('resize',fit);fit();close.focus();
}
