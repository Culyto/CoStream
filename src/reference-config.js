// Only supported provider IDs, never arbitrary iframe URLs.
export function validateReference(value){
 if(!value||typeof value!=='object')throw Error('Referencia inválida');
 const platform=value.platform;
 if(platform==='auto')return {platform:'auto',id:''};
 if(!['twitch','kick','youtube'].includes(platform))throw Error('Plataforma inválida');
 const id=String(value.id??'').trim();
 const pattern=platform==='youtube'?/^[A-Za-z0-9_-]{11}$/:platform==='twitch'?/^[A-Za-z0-9_]{1,25}$/:/^[A-Za-z0-9_-]{1,60}$/;
 if(!pattern.test(id))throw Error(platform==='youtube'?'Introduce el ID de 11 caracteres del directo de YouTube':'Introduce el nombre del canal, sin URL');
 return {platform,id};
}
export function embedURL(value,origin){
 const {platform,id}=validateReference(value);const page=new URL(origin);
 if(platform==='auto')throw Error('No hay canal seleccionado');
 if(platform==='twitch')return 'https://player.twitch.tv/?'+new URLSearchParams({channel:id,parent:page.hostname,autoplay:'false',muted:'true'});
 if(platform==='kick')return 'https://player.kick.com/'+encodeURIComponent(id)+'?autoplay=false&muted=true';
 return 'https://www.youtube.com/embed/'+encodeURIComponent(id)+'?'+new URLSearchParams({autoplay:'0',origin:page.origin});
}
export function watchURL(value){const {platform,id}=validateReference(value);return platform==='twitch'?'https://www.twitch.tv/'+id:platform==='kick'?'https://kick.com/'+id:platform==='youtube'?'https://www.youtube.com/watch?v='+id:'';}
export function resolveReference(config,snapshot){
 if(config.platform!=='auto')return config;
 const candidates=[{platform:'twitch',id:snapshot?.platforms?.twitch?.channel},{platform:'youtube',id:snapshot?.video},{platform:'kick',id:snapshot?.platforms?.kick?.channel}];
 for(const c of candidates)try{return validateReference(c);}catch{}
 return null;
}
