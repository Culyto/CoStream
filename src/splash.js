// Decorative intro only; never blocks application initialization.
export function initBrandSplash(){
  if(location.pathname!=='/'||new URLSearchParams(location.search).has('preview')||window.top!==window.self)return;
  try{if(sessionStorage.getItem('costream.intro.seen'))return;sessionStorage.setItem('costream.intro.seen','1');}catch{if(document.referrer.startsWith(location.origin+'/'))return;}
  const existing=document.getElementById('brand-splash');
  if(existing)return existing;
  const overlay=document.createElement('div');
  overlay.id='brand-splash';
  overlay.className='brand-splash';
  overlay.setAttribute('aria-label','Presentación de CoStream Studio');
  overlay.innerHTML=`<div class="brand-splash__content">
    <div class="brand-splash__logo"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M51 14A26 26 0 1 0 51 50" stroke="#f7f7ff" stroke-width="8" stroke-linecap="round"/><path d="M28 21.5Q28 19 30.5 20.5L46.5 30Q50 32 46.5 34L30.5 43.5Q28 45 28 42.5Z" fill="#9060ff"/></svg></div>
    <h1 class="brand-splash__title">CoStream <span>Studio</span></h1>
    <p class="brand-splash__credit">Creado por Culyto_</p>
  </div><button type="button" class="brand-splash__sound" hidden>Activar sonido</button>`;
  document.body.append(overlay);
  // CSS fades the full overlay from 4.5 to 5 seconds. Remove even if animations fail.
  const stopAudio=setupIntroAudio(overlay.querySelector('.brand-splash__sound'));
  const cleanup=()=>{stopAudio();overlay.remove();window.removeEventListener('pagehide',cleanup);};
  window.addEventListener('pagehide',cleanup,{once:true});
  window.setTimeout(cleanup,5000);
  return overlay;
}

// Original, quiet synthesized cues. No media files, network requests or OBS audio.
function setupIntroAudio(button){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return ()=>{};
  const start=performance.now();
  const cues=[{at:.12,notes:[[220,0,.50,.14,'sine'],[440,.08,.35,.07,'triangle']]},
    {at:1.2,notes:[[440,0,.30,.10,'sine'],[659.25,.09,.42,.09,'sine']]},
    {at:2.6,notes:[[523.25,0,.38,.09,'sine'],[783.99,.11,.48,.065,'sine'],[1046.5,.20,.55,.035,'sine']]}];
  let context,master,closed=false,scheduled=false;
  function label(){button.hidden=context?.state==='running';button.textContent='Activar sonido';}
  function schedule(){
    if(closed||scheduled||context?.state!=='running')return;
    scheduled=true;
    const elapsed=(performance.now()-start)/1000;
    for(const cue of cues){if(cue.at<elapsed-.12)continue;
      for(const [frequency,offset,length,level,type] of cue.notes){
        const t=context.currentTime+Math.max(.015,cue.at-elapsed+offset);
        const osc=context.createOscillator(),gain=context.createGain();osc.type=type;osc.frequency.value=frequency;
        gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(level,t+.045);gain.gain.exponentialRampToValueAtTime(.0001,t+length);
        osc.connect(gain);gain.connect(master);osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.start(t);osc.stop(t+length+.02);
      }
    }
  }
  function activate(){
    if(closed)return;
    try{
      if(!context){context=new Audio();master=context.createGain();master.gain.value=.48;master.connect(context.destination);context.onstatechange=()=>{if(closed)return;label();schedule();};}
      master.gain.setTargetAtTime(.48,context.currentTime,.02);
      if(context.state==='running'){label();schedule();}else{context.resume().then(()=>{if(!closed){label();schedule();}}).catch(()=>{if(!closed)label();});}
    }catch{label();}
  }
  button.onclick=()=>{if(!closed)activate();};
  label();activate();
  return ()=>{closed=true;if(context){context.onstatechange=null;context.close().catch(()=>{});}};
}
