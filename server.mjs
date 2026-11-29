import {atomicWrite, readLive} from './reliability.mjs';
import {validateReference,resolveReference} from './src/reference-config.js';
import {createStreaming} from './streaming.mjs';
import {createReadStream} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,rename,stat,unlink,readdir,copyFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes,timingSafeEqual,createHash} from 'node:crypto';
const root=dirname(fileURLToPath(import.meta.url));
const onRailway=Boolean(process.env.RAILWAY_PROJECT_ID||process.env.RAILWAY_ENVIRONMENT_ID);
const mounted=process.env.RAILWAY_VOLUME_MOUNT_PATH;
if(onRailway&&!mounted)throw Error('Adjunta un volumen persistente a Railway antes de iniciar CoStream Studio (mount /data).');
const runtime=resolve(process.env.STREAMFORGE_DATA_DIR||mounted||resolve(root,'.runtime'));
if(onRailway&&runtime!==resolve(mounted))throw Error('STREAMFORGE_DATA_DIR debe coincidir con la ruta del volumen Railway.');
const stateFile=resolve(runtime,'live.json');
const port=Number(process.env.PORT||5173), LIMIT=64*1024*1024;
const publicOrigin=process.env.STREAMFORGE_PUBLIC_ORIGIN || (process.env.RAILWAY_PUBLIC_DOMAIN?'https://'+process.env.RAILWAY_PUBLIC_DOMAIN:'');
if(publicOrigin && !/^https:\/\/[^/]+$/.test(publicOrigin))throw Error('STREAMFORGE_PUBLIC_ORIGIN debe ser un origen HTTPS sin barra final');
const publicHost=publicOrigin?new URL(publicOrigin).host:'';
const credentialsFile=resolve(runtime,'access.json');
await mkdir(runtime,{recursive:true});
const streaming=await createStreaming(runtime,port,publicOrigin);
const referenceFile=resolve(runtime,'reference.json');let referenceConfig={platform:'auto',id:''},referenceQueue=Promise.resolve();
try{referenceConfig=validateReference(JSON.parse(await readFile(referenceFile,'utf8')));}catch(e){if(e.code!=='ENOENT')console.warn('Referencia guardada no válida; se usará el canal conectado.');}
function saveReference(next){const job=referenceQueue.then(async()=>{await atomicWrite(referenceFile,JSON.stringify(next));referenceConfig=next;});referenceQueue=job.catch(()=>{});return job;}

let credentials;
try{credentials=JSON.parse(await readFile(credentialsFile,'utf8'));if(!['owner','moderator','obs'].every(k=>typeof credentials[k]==='string'&&credentials[k].length>=32))throw Error('access.json inválido');}catch(e){if(e.code!=='ENOENT')throw e;credentials=Object.fromEntries(['owner','moderator','obs'].map(k=>[k,randomBytes(24).toString('base64url')]));const bootstrap=process.env.STREAMFORGE_OWNER_CODE;if(onRailway&&!bootstrap)throw Error('Configura STREAMFORGE_OWNER_CODE antes del primer inicio.');if(bootstrap){if(!/^[A-Za-z0-9_-]{32,128}$/.test(bootstrap))throw Error('STREAMFORGE_OWNER_CODE debe tener 32 a 128 caracteres alfanuméricos, guion o guion bajo.');credentials.owner=bootstrap;}await writeFile(credentialsFile,JSON.stringify(credentials),{mode:0o600,flag:'wx'});}
const sessions=new Map(), SESSION_TTL=30*24*60*60*1000, sessionsFile=resolve(runtime,'sessions.json');
const tokenHash=t=>typeof t==='string'?createHash('sha256').update(t).digest('hex'):'';
try{const rows=JSON.parse(await readFile(sessionsFile,'utf8'));for(const [key,v] of rows)if(/^[a-f0-9]{64}$/.test(key)&&v.expires>Date.now()&&['owner','moderator'].includes(v.role))sessions.set(key,v);}catch(e){if(e.code!=='ENOENT')throw e;}
const permissionDefaults={edit:true,sound:true,library:true,presets:true};
const permissionKeys=Object.keys(permissionDefaults), seen=new Map();
for(const v of sessions.values()){v.id=v.id||randomUUID();v.permissions={...permissionDefaults,...v.permissions};}
function permissions(v){return v.role==='owner'?{...permissionDefaults}:{...permissionDefaults,...v.permissions};}
function online(key){return !!editorStreams.get(key)?.size||Date.now()-(seen.get(key)||0)<15000;}
function team(){
 const rows=[...sessions].filter(([,v])=>v.expires>Date.now()).map(([key,v])=>({id:v.id,name:v.name,role:v.role,online:online(key),permissions:permissions(v),expires:v.expires}));
 const owners=rows.filter(v=>v.role==='owner');
 const latest=owners.filter(v=>v.online).at(-1)||owners.at(-1);
 return [...(latest?[{...latest,id:'workspace-owner',online:owners.some(v=>v.online),expires:Math.max(...owners.map(v=>v.expires))}]:[]),...rows.filter(v=>v.role==='moderator')];
}
let sessionQueue=Promise.resolve();
function saveSessions(){const data=JSON.stringify([...sessions]);const task=sessionQueue.then(async()=>{await atomicWrite(sessionsFile,data);});sessionQueue=task.catch(()=>{});return task;}
await saveSessions();
function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('=')).filter(x=>x.length===2));}
function session(req){const token=tokenHash(cookies(req).sf_session),entry=sessions.get(token);if(entry&&entry.expires>Date.now())return entry;if(entry)sessions.delete(token);return null;}
function obsAccess(req){return equal(cookies(req).sf_obs,credentials.obs);}
function originFor(host){return publicHost&&host===publicHost?publicOrigin:'http://'+host;}
function oauthOrigin(host){return publicHost&&host===publicHost?publicOrigin:!onRailway&&host==='localhost:'+port?'http://localhost:'+port:null;}
function sameOrigin(req,host){return req.headers.origin===originFor(host);}
function cookie(name,value,age,host){return `${name}=${value}; Path=/; HttpOnly; SameSite=${name==='sf_session'?'Lax':'Strict'}; Max-Age=${age}${publicHost&&host===publicHost?'; Secure':''}`;}
let attempts=0,attemptWindow=Date.now();

const assetPath=/^\/media\/[a-f0-9-]{36}$/;
const files={'/src/navigation.js':'src/navigation.js','/src/tutorial.js':'src/tutorial.js','/src/logo.svg':'src/logo.svg','/src/splash.js':'src/splash.js','/src/reference-config.js':'src/reference-config.js','/src/visual-reference.js':'src/visual-reference.js','/src/placement.js':'src/placement.js','/src/screen-reference.js':'src/screen-reference.js','/streaming':'streaming.html','/src/streaming.js':'src/streaming.js','/src/platform-settings.js':'src/platform-settings.js','/src/chat-window.js':'src/chat-window.js','/src/studio.js':'src/studio.js','/':'dashboard.html','/editor':'index.html','/overlay':'index.html','/src/dashboard.js':'src/dashboard.js','/index.html':'index.html','/src/app.js':'src/app.js','/src/style.css':'src/style.css'};
const mime={svg:'image/svg+xml',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
let state={revision:randomUUID(),publishedAt:null,project:{version:1,name:'Salida vacía',width:1920,height:1080,elements:[]}};
function validate(p){
 if(!p||typeof p!=='object'||typeof p.name!=='string'||!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<100||p.width>7680||p.height<100||p.height>7680||!Array.isArray(p.elements)||p.elements.length>500)throw Error('Composición no válida');
 const ids=new Set();
 for(const e of p.elements){if(!e||!['text','shape','image','video','audio','drawing'].includes(e.type)||typeof e.id!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(e.id)||ids.has(e.id)||!['x','y','w','h','rotation','opacity'].every(k=>Number.isFinite(e[k]))||e.w<10||e.h<10||e.opacity<0||e.opacity>100)throw Error('Elemento no válido');ids.add(e.id);if(['image','video','audio'].includes(e.type)&&e.src&&!(typeof e.src==='string'&&(new RegExp('^data:'+e.type+'/','i').test(e.src)||assetPath.test(e.src))))throw Error('Multimedia no válida');if(e.type==='drawing'&&(!Array.isArray(e.points)||e.points.length<1||e.points.length>1500||!e.points.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000))||!Number.isFinite(e.pathWidth)||e.pathWidth<10||!Number.isFinite(e.pathHeight)||e.pathHeight<10||!Number.isFinite(e.strokeWidth)||e.strokeWidth<1||e.strokeWidth>100||!/^#[0-9a-f]{6}$/i.test(e.color||'')))throw Error('Dibujo no válido');}
 return p;
}
const recovered=await readLive(stateFile, saved=>{validate(saved.project);if(typeof saved.revision!=='string'||!(saved.publishedAt===null||typeof saved.publishedAt==='string'))throw Error('Estado live inválido');});
if(recovered.value)state=recovered.value;
let persistedRevision=recovered.value?.revision??null,lastSavedAt=recovered.value?.publishedAt??null,lastSaveError=false,lastCheckpoint=0,checkpointRevision=null, recoveryPending=recovered.recovered;
async function checkpointLive(next,data=JSON.stringify(next)){if(checkpointRevision===next.revision)return;try{await atomicWrite(stateFile+'.checkpoint',data);lastCheckpoint=Date.now();checkpointRevision=next.revision;}catch(e){console.warn('No se pudo guardar el punto de recuperación:',e.code||e.message);}}
async function persistLive(next){try{const data=JSON.stringify(next);await atomicWrite(stateFile,data);persistedRevision=next.revision;lastSavedAt=new Date().toISOString();lastSaveError=false;if(Date.now()-lastCheckpoint>=30000)await checkpointLive(next,data);}catch(e){lastSaveError=true;throw e;}}
// SSE: snapshots on connect/commit; small transform deltas during gestures.
const clients=new Set(), obsClients=new Map(), soundRequests=new Map(), editorStreams=new Map();

const gainReceipts=new Map(), textReceipts=new Map();
function sendSound(payload){const frame=`event: sound\ndata: ${JSON.stringify(payload)}\n\n`;for(const [id,res] of obsClients){if(res.destroyed||res.writableLength>1024*1024){obsClients.delete(id);res.destroy();}else res.write(frame);}}
function emit(event,data){const frame=`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;for(const res of clients){if(res.destroyed||res.writableLength>1024*1024){res.destroy();clients.delete(res);continue;}res.write(frame);}}
const heartbeat=setInterval(()=>{for(const res of clients){if(res.destroyed||res.writableLength>1024*1024){res.destroy();clients.delete(res);}else res.write(': heartbeat\n\n');}},15000);heartbeat.unref();
const cleanPresence=setInterval(()=>{for(const [key,t] of seen)if(Date.now()-t>60000||!sessions.has(key))seen.delete(key);},60000);cleanPresence.unref();
let queue=Promise.resolve();
const revisions=new Map([[state.revision,0]]), lastChanged=new Map();let sequence=0;
function recordRevision(previous,next,ids){sequence++;for(const id of ids)lastChanged.set(id,sequence);revisions.set(next,sequence);while(revisions.size>6000)revisions.delete(revisions.keys().next().value);}
function ensureFresh(revision,ids){const base=revisions.get(revision);if(base===undefined||ids.some(id=>(lastChanged.get(id)||0)>base))throw Object.assign(Error('Otro moderador cambió la misma capa o configuración. Carga la salida antes de continuar.'),{status:409});}
function ensureLayerBases(body,ids){for(const id of ids)ensureFresh(body.bases&&Object.hasOwn(body.bases,id)?body.bases[id]:body.revision,[id]);}
function differences(a,b){const old=new Map(a.elements.map(e=>[e.id,e])),next=new Map(b.elements.map(e=>[e.id,e]));const ids=[...new Set([...old.keys(),...next.keys()])].filter(id=>JSON.stringify(old.get(id))!==JSON.stringify(next.get(id)));if(a.name!==b.name||a.width!==b.width||a.height!==b.height)ids.push('@meta');if(a.elements.map(e=>e.id).join()!==b.elements.map(e=>e.id).join())ids.push('@order');return ids;}
// Volume-only commits persist normally but use a tiny delta, so no media is reconstructed.
function volumeDelta(before,after){if(before.name!==after.name||before.width!==after.width||before.height!==after.height||before.elements.length!==after.elements.length)return null;const updates=[];const stable=e=>JSON.stringify(Object.keys(e).filter(k=>k!=='volume').sort().map(k=>[k,e[k]]));for(let i=0;i<before.elements.length;i++){const a=before.elements[i],b=after.elements[i];if(a.id!==b.id||stable(a)!==stable(b))return null;if(a.volume!==b.volume){if(!['video','audio'].includes(b.type)||!Number.isFinite(b.volume)||b.volume<0||b.volume>100)return null;updates.push({id:b.id,volume:b.volume});}}return updates.length?updates:null;}
function textDelta(before,after){if(before.name!==after.name||before.width!==after.width||before.height!==after.height||before.elements.length!==after.elements.length)return null;const updates=[];const stable=e=>JSON.stringify(Object.keys(e).filter(k=>k!=='text').sort().map(k=>[k,e[k]]));for(let i=0;i<before.elements.length;i++){const a=before.elements[i],b=after.elements[i];if(a.id!==b.id||stable(a)!==stable(b))return null;if(a.text!==b.text){if(a.type!=='text'||b.type!=='text'||typeof b.text!=='string')return null;updates.push({id:b.id,text:b.text});}}return updates.length?updates:null;}
function geometryDelta(before,after){if(before.name!==after.name||before.width!==after.width||before.height!==after.height||before.elements.length!==after.elements.length)return null;const keys=['x','y','w','h','rotation','opacity'];const stable=e=>JSON.stringify(Object.keys(e).filter(k=>!keys.includes(k)).sort().map(k=>[k,e[k]]));const out=[];for(let i=0;i<before.elements.length;i++){const a=before.elements[i],b=after.elements[i];if(a.id!==b.id||stable(a)!==stable(b))return null;if(keys.some(k=>a[k]!==b[k]))out.push({id:b.id,...Object.fromEntries(keys.map(k=>[k,b[k]]))});}return out.length?out:null;}
function checkAssetReferences(p){for(const e of p.elements)if(assetPath.test(e.src||'')&&!catalog.assets.some(a=>a.src===e.src))throw err('Un archivo de la composición fue eliminado de la biblioteca. Quita esa capa o vuelve a importar el archivo.',409);}
async function commitProject(p){checkAssetReferences(p);const previous=state.revision;const delta=volumeDelta(state.project,p)||textDelta(state.project,p)||geometryDelta(state.project,p);const next={revision:randomUUID(),publishedAt:new Date().toISOString(),project:p};await persistLive(next);recordRevision(previous,next.revision,differences(state.project,p));state=next;if(delta)emit('transform',{previous,revision:state.revision,elements:delta});else emit('snapshot',state);return state;}
function patch(body){const task=queue.then(async()=>{if(!body||!Array.isArray(body.upserts)||!Array.isArray(body.removes)||body.upserts.length+body.removes.length>1000)throw Object.assign(Error('Cambios no válidos'),{status:400});const ids=[...body.upserts.map(e=>e?.id),...body.removes];if(ids.some(id=>typeof id!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(id))||new Set(ids).size!==ids.length)throw Object.assign(Error('Identificadores no válidos'),{status:400});ensureLayerBases(body,[...ids,...(body.meta?['@meta']:[]),...(body.order?['@order']:[])]);const replacements=new Map(body.upserts.map(e=>[e.id,e]));const removed=new Set(body.removes);let elements=state.project.elements.filter(e=>!removed.has(e.id)).map(e=>{const next=replacements.get(e.id);replacements.delete(e.id);return next||e;});elements.push(...replacements.values());if(body.order){if(!Array.isArray(body.order)||body.order.some(id=>typeof id!=='string')||new Set(body.order).size!==body.order.length)throw Object.assign(Error('Orden no válido'),{status:400});const byId=new Map(elements.map(e=>[e.id,e]));const ordered=body.order.flatMap(id=>byId.has(id)?[byId.get(id)]:[]);const known=new Set(ordered.map(e=>e.id));elements=[...ordered,...elements.filter(e=>!known.has(e.id))];}let p={...state.project,...(body.meta?{name:body.meta.name,width:body.meta.width,height:body.meta.height}:{}),elements};try{validate(p);}catch(e){throw Object.assign(e,{status:400});}return commitProject(p);});queue=task.catch(()=>{});return task;}

function save(p,expected){const task=queue.then(async()=>{if(expected!==state.revision)throw Object.assign(Error('Otro moderador actualizó la salida. Carga la salida actual antes de volver a publicar.'),{status:409});return commitProject(p);});queue=task.catch(()=>{});return task;}
const geometryKeys=['x','y','w','h','rotation'];
function transform(body){const task=queue.then(()=>{
 if(!body)throw Object.assign(Error('Transformación no válida'),{status:400});
 if(!Array.isArray(body.elements)||!body.elements.length||body.elements.length>500)throw Object.assign(Error('Transformación no válida'),{status:400});
 const byId=new Map(state.project.elements.map(e=>[e.id,e])),updates=new Map();
 ensureLayerBases(body,body.elements.map(e=>e?.id));
 for(const e of body.elements){if(e?.type==='drawing'){if(updates.has(e.id)||byId.has(e.id)&&byId.get(e.id).type!=='drawing')throw Object.assign(Error('Dibujo no válido'),{status:400});try{validate({...state.project,elements:[e]});}catch(err){throw Object.assign(err,{status:400});}updates.set(e.id,e);continue;}if(!e||!byId.has(e.id)||updates.has(e.id)||!geometryKeys.every(k=>Number.isFinite(e[k]))||e.w<10||e.h<10)throw Object.assign(Error('Transformación no válida'),{status:400});if(e.opacity!==undefined&&(!Number.isFinite(e.opacity)||e.opacity<0||e.opacity>100))throw err('Opacidad no válida');updates.set(e.id,{id:e.id,...Object.fromEntries(geometryKeys.map(k=>[k,e[k]])),...(e.opacity===undefined?{}:{opacity:e.opacity})});}
 const previous=state.revision;const elements=state.project.elements.map(e=>updates.has(e.id)?{...e,...updates.get(e.id)}:e);for(const [id,e] of updates)if(!byId.has(id))elements.push(e);if(elements.length>500)throw Object.assign(Error('Máximo 500 capas'),{status:400});const revision=randomUUID();recordRevision(previous,revision,[...updates.keys(),...(elements.length!==state.project.elements.length?['@order']:[])]);state={...state,revision,project:{...state.project,elements}};
 emit('transform',{previous,revision:state.revision,elements:[...updates.values()]});scheduleLivePersist(1000);return summary();
 });queue=task.catch(()=>{});return task;}
// Gain changes never rebuild the composition or reset the media player.
function setLayerVolume(body){const task=queue.then(async()=>{
 if(!body||!Array.isArray(body.elements)||!body.elements.length||body.elements.length>500)throw err('Volumen no válido');
 const ids=body.elements.map(e=>e?.id);if(new Set(ids).size!==ids.length)throw err('Capas duplicadas');
 ensureLayerBases(body,ids);const byId=new Map(state.project.elements.map(e=>[e.id,e]));
 const updates=body.elements.map(e=>{const old=byId.get(e.id);if(!old||!['video','audio'].includes(old.type)||old.locked||!Number.isFinite(e.volume)||e.volume<0||e.volume>100)throw err('Volumen no válido o capa bloqueada');return {id:e.id,volume:e.volume};});
 const gains=new Map(updates.map(e=>[e.id,e.volume]));const previous=state.revision;
 const next={...state,revision:randomUUID(),publishedAt:new Date().toISOString(),project:{...state.project,elements:state.project.elements.map(e=>gains.has(e.id)?{...e,volume:gains.get(e.id)}:e)}};
 if(body.persist===true){await persistLive(next);}else scheduleLivePersist(1000);
 recordRevision(previous,next.revision,ids);state=next;const commandId=randomUUID(); if(body.persist===true){gainReceipts.set(commandId,{expires:Date.now()+30000,ids:new Set(ids),receipts:[]});for(const [key,value] of gainReceipts)if(value.expires<Date.now()||gainReceipts.size>300)gainReceipts.delete(key);}sendSound({action:'layer-volume',elements:updates,commandId,confirm:body.persist===true});emit('transform',{previous,revision:next.revision,elements:updates});return {...summary(),commandId,receivers:obsClients.size};
 });queue=task.catch(()=>{});return task;}
// Text typing uses small deltas; disk persistence is coalesced independently.
let textPersistTimer=null;
function scheduleLivePersist(delay=250){if(textPersistTimer!==null)return;textPersistTimer=setTimeout(()=>{textPersistTimer=null;const task=queue.then(async()=>{if(persistedRevision!==state.revision)await persistLive(state);});queue=task.catch(e=>console.error('Guardar salida:',e.message));},delay);}
function scheduleTextPersist(){scheduleLivePersist(250);}
function setLayerText(body){const task=queue.then(()=>{
 if(!body||!Array.isArray(body.elements)||!body.elements.length||body.elements.length>500)throw err('Texto no válido');
 const ids=body.elements.map(e=>e?.id);if(new Set(ids).size!==ids.length)throw err('Capas duplicadas');
 ensureLayerBases(body,ids);const byId=new Map(state.project.elements.map(e=>[e.id,e]));
 const updates=body.elements.map(e=>{const old=byId.get(e.id);if(!old||old.type!=='text'||old.locked||typeof e.text!=='string'||e.text.length>50000)throw err('Texto no válido o capa bloqueada');return {id:e.id,text:e.text};});
 const texts=new Map(updates.map(e=>[e.id,e.text])),previous=state.revision,revision=randomUUID();
 state={...state,revision,publishedAt:new Date().toISOString(),project:{...state.project,elements:state.project.elements.map(e=>texts.has(e.id)?{...e,text:texts.get(e.id)}:e)}};
 recordRevision(previous,revision,ids);
 const commandId=randomUUID();textReceipts.set(commandId,{expires:Date.now()+15000,texts:new Map(updates.map(e=>[e.id,e.text])),receipts:[]});for(const [key,value] of textReceipts)if(value.expires<Date.now()||textReceipts.size>500)textReceipts.delete(key);
 // Dedicated text event reaches the output even if its transform dispatcher is stale.
 emit('layer-text',{revision,commandId,elements:updates});emit('transform',{previous,revision,elements:updates});scheduleTextPersist();return {...summary(),commandId,receivers:obsClients.size};
 });queue=task.catch(()=>{});return task;}
function json(res,code,data){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
function summary(){return {revision:state.revision,publishedAt:state.publishedAt,width:state.project.width,height:state.project.height,name:state.project.name};}
// Media and project catalog; independent from live-state and transform queues.
const catalogFile=resolve(runtime,'catalog.json'), mediaDir=resolve(runtime,'media');
let catalog={assets:[],scenes:[],presets:[],pads:[],masterVolume:100}, catalogQueue=Promise.resolve();
try{const c=JSON.parse(await readFile(catalogFile,'utf8'));if(!c||!['assets','scenes','presets'].every(k=>Array.isArray(c[k])))throw Error('Formato inválido');catalog={...c,pads:Array.isArray(c.pads)?c.pads:[],masterVolume:Number.isFinite(c.masterVolume)?Math.max(0,Math.min(100,c.masterVolume)):100};}catch(e){if(e.code!=='ENOENT')throw Error('Catálogo no válido: se detiene el inicio para proteger los datos. Restaura una copia.',{cause:e});}
if(recoveryPending){checkAssetReferences(state.project);for(const e of state.project.elements){if(assetPath.test(e.src||''))await stat(resolve(mediaDir,e.src.slice(7)));}try{await copyFile(stateFile,stateFile+'.corrupt-'+randomUUID());}catch(e){if(e.code!=='ENOENT')throw e;}await persistLive(state);console.warn('Estado live recuperado desde punto de recuperación. Revisa el diagnóstico antes de transmitir.');}else if(recovered.value){await checkpointLive(state);}
const checkpointTimer=setInterval(()=>{if(persistedRevision!==state.revision||!persistedRevision||checkpointRevision===state.revision)return;const task=queue.then(async()=>{if(persistedRevision===state.revision)await checkpointLive(state);});queue=task.catch(()=>{});},30000);checkpointTimer.unref();
// In-memory gains for immediate playback; persist only the final slider value.
let masterGain=catalog.masterVolume;const padGains=new Map();
const padGain=pad=>padGains.get(pad.id)??pad.volume;
function soundMix(){return {action:'mix',master:masterGain/100,pads:Object.fromEntries(catalog.pads.map(p=>[p.id,padGain(p)/100]))};}
function catalogWrite(fn){const task=catalogQueue.then(async()=>{const next=structuredClone(catalog);const result=await fn(next);await mkdir(runtime,{recursive:true});
await atomicWrite(catalogFile,JSON.stringify(next));catalog=next;return result;});catalogQueue=task.catch(()=>{});return task;}
const allowedMime=/^(image\/(png|jpeg|gif|webp|svg\+xml|avif|bmp)|video\/(mp4|webm|ogg|quicktime)|audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4|aac|flac|x-flac))$/i;
async function bodyBytes(req,max){const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>max)throw Object.assign(Error('Archivo o composición demasiado grande'),{status:413});chunks.push(c);}return Buffer.concat(chunks);}
const err=(message,status=400)=>Object.assign(Error(message),{status});
function tidy(v,limit=100){return String(v||'').trim().slice(0,limit);}
function safeId(v){return typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);}
// Editor-only compatibility proxies. Original media and OBS playback remain unchanged.
const proxyPath=/^\/media-preview\/([a-f0-9-]{36})\/(mp4|webm|gif)$/;
const proxyJobs=new Map(), proxyDir=resolve(runtime,'video-preview');
const runFile=promisify(execFile);
async function ffmpegExecutable(){if(process.env.STREAMFORGE_FFMPEG)return process.env.STREAMFORGE_FFMPEG;const candidates=[resolve(root,'tools',process.platform==='win32'?'ffmpeg.exe':'ffmpeg')];if(process.platform==='win32'&&process.env.LOCALAPPDATA){const base=resolve(process.env.LOCALAPPDATA,'Microsoft','WinGet');candidates.push(resolve(base,'Links','ffmpeg.exe'));try{for(const dir of await readdir(resolve(base,'Packages'))){if(!dir.startsWith('Gyan.FFmpeg'))continue;const pkg=resolve(base,'Packages',dir);for(const child of await readdir(pkg)){candidates.push(resolve(pkg,child,'bin','ffmpeg.exe'));}candidates.push(resolve(pkg,'bin','ffmpeg.exe'));}}catch{}}for(const candidate of candidates){try{if((await stat(candidate)).isFile())return candidate;}catch{}}return 'ffmpeg';}

async function preparePreview(id,format){
 const asset=catalog.assets.find(a=>a.id===id&&a.type==='video');if(!asset)throw err('Video no encontrado',404);
 const output=resolve(proxyDir,id+'.v2.'+format), key=id+':'+format;
 try{if((await stat(output)).size>0)return output;}catch(e){if(e.code!=='ENOENT')throw e;}
 if(proxyJobs.has(key))return proxyJobs.get(key);
 if(proxyJobs.size>=2)throw err('Hay dos conversiones en curso. Reintenta en unos segundos.',429);
 const task=(async()=>{await mkdir(proxyDir,{recursive:true});const temp=output+'.tmp.'+format;try{
 const codecs=format==='gif'?['-an','-loop','0','-fs','33554432']:format==='mp4'?['-c:v','libx264','-preset','veryfast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','+faststart']:['-c:v','libvpx','-deadline','realtime','-cpu-used','5','-b:v','900k','-pix_fmt','yuv420p','-c:a','libvorbis','-q:a','3'];
 await runFile(await ffmpegExecutable(),['-nostdin','-v','error','-y','-protocol_whitelist','file,pipe','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg','-i',resolve(mediaDir,id),'-map','0:v:0',...(format==='gif'?[]:['-map','0:a:0?']),'-vf',format==='gif'?"fps=10,scale='min(480,iw)':-1:flags=lanczos":"scale='max(2,trunc(min(960,iw)/2)*2)':-2",'-r',format==='gif'?'10':'30','-threads','2',...codecs,temp],{timeout:120000,maxBuffer:1024*1024,windowsHide:true});
 const bytes=(await stat(temp)).size;if(!bytes||format==='gif'&&bytes>=33554432)throw Error('Vista previa vacía o demasiado grande');await rename(temp,output);return output;
 }catch(e){await unlink(temp).catch(()=>{});if(e.code==='ENOENT')throw err('FFmpeg no está instalado. Instálalo en el servidor o abre el editor en Chrome/Edge y recarga.',503);console.warn('Preview:',e.message);throw err('No se pudo convertir el video para la vista previa.',422);}})();proxyJobs.set(key,task);try{return await task;}finally{proxyJobs.delete(key);}
}
async function serveMedia(req,res,file,contentType){
 let size;try{size=(await stat(file)).size;}catch{return json(res,404,{error:'Archivo no encontrado'});}
 const headers={'Content-Type':contentType,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff',...(contentType==='image/svg+xml'?{'Content-Security-Policy':"sandbox; default-src 'none'"}:{}),'Cache-Control':'no-cache'};
 const range=req.headers.range;if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);let start=m&&m[1]?Number(m[1]):m&&m[2]?Math.max(0,size-Number(m[2])):NaN,end=m&&m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size){res.writeHead(416,{'Content-Range':`bytes */${size}`});return res.end();}res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);return;}
 res.writeHead(200,{...headers,'Content-Length':size});createReadStream(file).on('error',()=>res.destroy()).pipe(res);
}
async function studioApi(req,res,path,host){
 if(req.method==='GET'&&path==='/api/sound')return json(res,200,{receivers:obsClients.size});
 if(req.method==='GET'&&path==='/api/catalog')return json(res,200,{...catalog,masterVolume:masterGain,pads:catalog.pads.map(p=>({...p,volume:padGain(p)}))});
 if(req.method==='GET'&&assetPath.test(path)){
  const id=path.split('/').pop(),a=catalog.assets.find(x=>x.id===id);if(!a)return json(res,404,{error:'Archivo no encontrado'});
  return serveMedia(req,res,resolve(mediaDir,id),a.mime);
 }
 if(req.method!=='POST')return json(res,405,{error:'Método no permitido'});
 if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});
 try{
  if(path==='/api/catalog/upload'){
   const mime=String(req.headers['content-type']||'').toLowerCase();if(!allowedMime.test(mime))throw err('Formato multimedia no compatible');
   const bytes=await bodyBytes(req,15*1024*1024);if(!bytes.length)throw err('Archivo vacío');
   const name=tidy(decodeURIComponent(String(req.headers['x-file-name']||'Archivo')),180)||'Archivo',folder=tidy(decodeURIComponent(String(req.headers['x-folder']||'')),80);
   const item={id:randomUUID(),name,folder,mime,type:mime.split('/')[0],size:bytes.length,createdAt:new Date().toISOString(),archived:false};item.src='/media/'+item.id;
   await catalogWrite(async c=>{await mkdir(mediaDir,{recursive:true});await writeFile(resolve(mediaDir,item.id),bytes);c.assets.push(item);});return json(res,201,item);
  }
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw err('JSON requerido',415);
  const b=JSON.parse((await bodyBytes(req,LIMIT)).toString('utf8'));
  if(path==='/api/catalog/pad'){
   const item=await catalogWrite(c=>{const existing=c.pads.find(x=>x.id===b.id);if(b.action==='delete'){if(!existing)throw err('Botón no encontrado',404);c.pads=c.pads.filter(x=>x.id!==b.id);return {ok:true};}if(b.id&&!existing)throw err('Botón no encontrado',404);if(!c.assets.some(x=>x.id===b.assetId&&x.type==='audio'&&!x.archived))throw err('Selecciona un audio disponible');const name=tidy(b.name,60);if(!name)throw err('Nombre requerido');if(!existing&&c.pads.length>=100)throw err('Máximo 100 botones');const item={id:existing?.id||randomUUID(),assetId:b.assetId,name,volume:Math.max(0,Math.min(100,Number.isFinite(b.volume)?b.volume:100)),color:/^#[a-f0-9]{6}$/i.test(b.color||'')?b.color:'#7954e5'};if(existing)c.pads[c.pads.indexOf(existing)]=item;else c.pads.push(item);return item;});if(b.action==='delete')padGains.delete(b.id);else{padGains.delete(item.id);sendSound({action:'volume',padId:item.id,volume:item.volume/100});}return json(res,200,item);
  }
  if(path==='/api/sound/ack'){
   const r=soundRequests.get(b.commandId);if(r&&r.expected.has(b.clientId)){r.expected.delete(b.clientId);if(b.ok===true)r.finish({ok:true,played:true});else{r.errors.push(tidy(b.error,160)||'No se pudo reproducir');if(!r.expected.size)r.finish({ok:false,error:r.errors.join('; ')});}}return json(res,200,{ok:true});
  }
  if(path==='/api/sound'){
   if(b.action==='volume'){
    if(!Number.isFinite(b.volume)||b.volume<0||b.volume>100)throw err('Volumen no válido');
    const value=Math.round(b.volume),id=b.padId;if(id!==undefined&&!catalog.pads.some(p=>p.id===id))throw err('Botón no encontrado',404);
    if(id===undefined)masterGain=value;else padGains.set(id,value);
    sendSound({action:'volume',...(id===undefined?{}:{padId:id}),volume:value/100});
    if(b.persist===true)await catalogWrite(c=>{if(id===undefined)c.masterVolume=value;else{const p=c.pads.find(p=>p.id===id);if(p)p.volume=value;}});
    return json(res,200,{ok:true,volume:value,receivers:obsClients.size});
   }
   if(!obsClients.size)throw err('No hay una salida OBS de audio conectada. Actualiza la URL de OBS.',409);
   if(b.action==='stop'){sendSound({action:'stop'});return json(res,200,{ok:true});}
   const pad=catalog.pads.find(x=>x.id===b.padId),a=catalog.assets.find(x=>x.id===pad?.assetId&&x.type==='audio'&&!x.archived);if(!a)throw err('Asigna un audio disponible al botón',404);
   const commandId=randomUUID();const result=await new Promise(resolve=>{const r={expected:new Set(obsClients.keys()),errors:[],finish(value){clearTimeout(timer);soundRequests.delete(commandId);resolve(value);}};const timer=setTimeout(()=>r.finish({ok:false,error:'OBS no confirmó la reproducción. Revisa la fuente, el audio y la conexión.'}),5000);soundRequests.set(commandId,r);sendSound({action:'play',commandId,src:a.src,padId:pad.id,volume:padGain(pad)/100,master:masterGain/100});});return json(res,result.ok?200:409,result);
  }
  if(path==='/api/catalog/asset'){
   if(b.action==='delete'){
    if(!safeId(b.id))throw err('Identificador inválido');
    const task=queue.then(async()=>{
     const result=await catalogWrite(c=>{
      const a=c.assets.find(x=>x.id===b.id);if(!a)throw err('Archivo no encontrado',404);
      const uses=p=>p?.elements?.some(e=>e.src===a.src);
      if(uses(state.project))throw err('El archivo está en la salida compartida. Quita la capa y publica antes de eliminarlo.',409);
      if(c.presets.some(x=>uses(x.project))||c.scenes.some(x=>uses(x.project)))throw err('El archivo está en elementos guardados. Elimina primero esas referencias.',409);
      if(c.pads.some(x=>x.assetId===a.id))throw err('El archivo está asignado al Soundboard. Elimina primero el botón.',409);
      if([...proxyJobs.keys()].some(k=>k.startsWith(a.id)))throw err('Se está generando una vista previa. Intenta nuevamente.',409);
      c.assets=c.assets.filter(x=>x.id!==a.id);return {ok:true};
     });
     // The catalog is committed first, so a failed disk cleanup cannot break references.
     for(const file of [resolve(mediaDir,b.id),...['mp4','webm','gif'].map(f=>resolve(proxyDir,b.id+'.v2.'+f))])await unlink(file).catch(e=>{if(e.code!=='ENOENT')console.warn('Limpieza de archivo:',e.message);});
     return result;
    });queue=task.catch(()=>{});return json(res,200,await task);
   }
   const item=await catalogWrite(c=>{const a=c.assets.find(x=>x.id===b.id);if(!a)throw err('Archivo no encontrado',404);if(typeof b.name==='string')a.name=tidy(b.name,180)||a.name;if(typeof b.folder==='string')a.folder=tidy(b.folder,80);if(typeof b.archived==='boolean')a.archived=b.archived;return a;});return json(res,200,item);
  }
  if(path==='/api/catalog/scene')throw err('El módulo de escenas está desactivado',410);
  if(path==='/api/catalog/preset'){
   const type='presets';
   const item=await catalogWrite(c=>{const list=c[type];if(b.action==='delete'){const i=list.findIndex(x=>x.id===b.id);if(i<0)throw err('No encontrado',404);list.splice(i,1);return {ok:true};}
    const name=tidy(b.name);if(!name)throw err('Nombre requerido');const project=validate(b.project);checkAssetReferences(project);const existing=b.id?list.find(x=>x.id===b.id):null;if(b.id&&!existing)throw err('No encontrado',404);const record={id:existing?.id||randomUUID(),name,project,updatedAt:new Date().toISOString()};if(existing)list[list.indexOf(existing)]=record;else list.push(record);return record;});return json(res,200,item);
  }
  return json(res,404,{error:'No encontrado'});
 }catch(e){return json(res,e.status||(e instanceof SyntaxError||e instanceof URIError?400:500),{error:e.message||'Error de catálogo'});}
}
// Screen reference is never included in project snapshots, OBS SSE or on-disk data.
let screen=null;
const perfCounters={screenFrames:0,screenBytes:0,screenUnchanged:0,chatUnchanged:0,chatBytes:0};
function currentScreen(){if(screen&&(!sessions.has(screen.key)||sessions.get(screen.key).expires<=Date.now()||Date.now()-screen.updated>8000))screen=null;return screen;}
const screenCleanup=setInterval(currentScreen,1000);screenCleanup.unref();
async function screenApi(req,res,path,host,editor){
 if(!editor)return json(res,401,{error:'Acceso requerido'});
 const key=tokenHash(cookies(req).sf_session);
 if(path==='/api/screen/frame'&&req.method==='GET'){
  const live=currentScreen();const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'};
  if(!live?.bytes){res.writeHead(204,headers);return res.end();}
  const tag='"'+live.id+'-'+live.frame+'"';
  if(req.headers['if-none-match']===tag){perfCounters.screenUnchanged++;res.writeHead(304,{...headers,ETag:tag});return res.end();}
  perfCounters.screenBytes+=live.bytes.length;res.writeHead(200,{...headers,ETag:tag,'Content-Type':'image/jpeg','Content-Length':live.bytes.length});return res.end(live.bytes);
 }
 if(req.method!=='POST')return json(res,405,{error:'Método no permitido'});
 if(editor.role!=='owner'||!sameOrigin(req,host))return json(res,403,{error:'Solo el propietario puede compartir pantalla'});
 try{
  if(path==='/api/screen/start'){
   await bodyBytes(req,1024);const existing=currentScreen();if(existing)throw err('Ya hay una pantalla compartida. Detén la anterior o espera a que expire.',409);
   screen={key,id:randomUUID(),updated:Date.now(),bytes:null,frame:0};return json(res,200,{id:screen.id});
  }
  if(path==='/api/screen/stop'){
   const b=JSON.parse((await bodyBytes(req,1024)).toString());if(screen?.key===key&&screen.id===b.id)screen=null;return json(res,200,{ok:true});
  }
  if(path==='/api/screen/frame'){
   const live=currentScreen();if(!live||live.key!==key||live.id!==req.headers['x-screen-id'])throw err('La captura ya no está activa',409);
   if(req.headers['content-type']!=='image/jpeg')throw err('JPEG requerido',415);
   const bytes=await bodyBytes(req,1024*1024);if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw err('JPEG inválido');
   if(currentScreen()!==live)throw err('La captura ya no está activa',409);
   if(Date.now()-live.updated>=60||!live.bytes){live.bytes=bytes;live.updated=Date.now();live.frame++;perfCounters.screenFrames++;}return json(res,200,{ok:true});
  }
  return json(res,404,{error:'No encontrado'});
 }catch(e){return json(res,e.status||400,{error:e.message});}
}
const server=createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','SAMEORIGIN');
 if(shuttingDown)return json(res,503,{error:'Servidor cerrando. Reintenta al reiniciar.'});
 const host=req.headers.host||'';
 // Railway healthchecks use their own Host header. No secrets or state are returned.
 if(req.method==='GET'&&req.url==='/health')return json(res,200,{ok:true});
 if(onRailway&&!publicHost)return json(res,503,{error:'Configura el dominio HTTPS del servicio'});
 if (!(publicHost && host === publicHost) && (onRailway || !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host))){return json(res,403,{error:'Host no autorizado'});}
 const url=new URL(req.url,'http://localhost'),path=url.pathname;
 const editor=session(req), obs=obsAccess(req);
 if(path==='/api/access/join'&&req.method==='POST'){
  if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});
  if(Date.now()-attemptWindow>60000){attemptWindow=Date.now();attempts=0;}
  if(++attempts>60)return json(res,429,{error:'Demasiados intentos; vuelve a probar en un minuto'});
  try{const b=JSON.parse((await bodyBytes(req,8192)).toString());const role=equal(b.code,credentials.owner)?'owner':equal(b.code,credentials.moderator)?'moderator':null;const name=tidy(b.name,60);if(!role||!name)return json(res,401,{error:'Alias o código incorrecto'});const token=randomBytes(32).toString('base64url');for(const [k,v] of sessions)if(v.expires<=Date.now())sessions.delete(k);if(sessions.size>=1000)return json(res,429,{error:'Demasiadas sesiones'});sessions.set(tokenHash(token),{id:randomUUID(),role,name,permissions:{...permissionDefaults},expires:Date.now()+SESSION_TTL});await saveSessions();res.setHeader('Set-Cookie',cookie('sf_session',token,SESSION_TTL/1000,host));return json(res,200,{role,name});}catch{return json(res,400,{error:'Solicitud inválida'});}
 }
 if(path==='/api/access/logout'&&req.method==='POST'){if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});const key=tokenHash(cookies(req).sf_session);sessions.delete(key);seen.delete(key);for(const stream of editorStreams.get(key)||[])stream.end();editorStreams.delete(key);try{await saveSessions();}catch{return json(res,500,{error:'No se pudo guardar la salida de sesión'});}res.setHeader('Set-Cookie',cookie('sf_session','',0,host));return json(res,200,{ok:true});}
 if(path==='/api/access'&&req.method==='GET'){if(!editor)return json(res,401,{error:'Acceso requerido'});return json(res,200,{role:editor.role,name:editor.name,permissions:permissions(editor),...(editor.role==='owner'?{invite:credentials.moderator,overlayURL:(onRailway?originFor(host):'http://localhost:'+port)+'/overlay?obs=1&v=099&key='+credentials.obs}:{}),obsReceivers:obsClients.size});}
 if(path==='/api/team'&&req.method==='GET'){
  if(!editor)return json(res,401,{error:'Acceso requerido'});
  seen.set(tokenHash(cookies(req).sf_session),Date.now());
  const members=team();return json(res,200,{online:members.filter(v=>v.online).map(({name,role})=>({name,role})),permissions:permissions(editor),...(editor.role==='owner'?{members,invite:credentials.moderator}:{})});
 }
 if(path==='/api/team'&&req.method==='POST'){
  if(!editor||editor.role!=='owner'||!sameOrigin(req,host))return json(res,403,{error:'Solo el propietario puede administrar el equipo'});
  try{const b=JSON.parse((await bodyBytes(req,8192)).toString());
   if(b.action==='rotate'){const next={...credentials,moderator:randomBytes(24).toString('base64url')};await atomicWrite(credentialsFile,JSON.stringify(next));credentials=next;return json(res,200,{invite:credentials.moderator});}
   const pair=[...sessions].find(([,v])=>v.id===b.id&&v.role==='moderator');if(!pair)return json(res,404,{error:'Moderador no encontrado'});const [key,v]=pair;
   if(b.action==='revoke'){sessions.delete(key);seen.delete(key);for(const stream of editorStreams.get(key)||[])stream.end();editorStreams.delete(key);}
   else if(b.action==='permissions'){if(!b.permissions||!permissionKeys.every(k=>typeof b.permissions[k]==='boolean'))return json(res,400,{error:'Permisos inválidos'});v.permissions=Object.fromEntries(permissionKeys.map(k=>[k,b.permissions[k]]));}
   else return json(res,400,{error:'Acción inválida'});
   await saveSessions();return json(res,200,{ok:true});
  }catch(e){return json(res,400,{error:e.message||'Solicitud inválida'});}
 }
 if(path==='/overlay'&&req.method==='GET'&&url.searchParams.has('key')){if(!equal(url.searchParams.get('key'),credentials.obs))return json(res,403,{error:'URL OBS inválida'});url.searchParams.delete('key');res.writeHead(302,{'Set-Cookie':cookie('sf_obs',credentials.obs,31536000,host),'Location':url.pathname+url.search,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});return res.end();}
 if((path==='/editor'||path==='/index.html'||path==='/streaming')&&!editor){res.writeHead(302,{Location:'/'});return res.end();}
 if(path==='/streaming'&&!url.searchParams.has('embed')){res.writeHead(302,{Location:'/editor?chat=1'});return res.end();}
 if(path==='/overlay'&&!editor&&!obs)return json(res,403,{error:'URL privada requerida'});
 if(path==='/api/sound/ack'||path==='/api/live/volume-ack'||path==='/api/live/text-ack'){if(!obs)return json(res,403,{error:'Acceso OBS requerido'});}
 else if(path.startsWith('/api/')||assetPath.test(path)){
  const readOutput=req.method==='GET'&&(['/api/events','/api/live','/api/status','/api/live/text-state'].includes(path)||assetPath.test(path));
  if(!editor&&!(obs&&readOutput))return json(res,401,{error:'Acceso requerido'});
 }

 if(path==='/api/diagnostics'&&req.method==='GET'){
  if(editor?.role!=='owner')return json(res,403,{error:'Solo el propietario consulta el diagnóstico'});
  const mem=process.memoryUsage(),live=currentScreen();
  return json(res,200,{uptimeSeconds:Math.floor(process.uptime()),rssBytes:mem.rss,heapBytes:mem.heapUsed,editors:[...editorStreams.values()].reduce((n,set)=>n+set.size,0),obsReceivers:obsClients.size,eventStreams:clients.size,layers:state.project.elements.length,screenActive:!!live?.bytes,screenFrameBytes:live?.bytes?.length||0,screenAgeMs:live?.bytes?Date.now()-live.updated:null,...perfCounters,storage:{savedAt:lastSavedAt,pending:persistedRevision!==state.revision,error:lastSaveError,recovered:recoveryPending,checkpointAt:lastCheckpoint?new Date(lastCheckpoint).toISOString():null}});
 }
 if(path==='/api/reference'){
  if(!editor)return json(res,401,{error:'Acceso requerido'});
  if(req.method==='GET')return json(res,200,{config:referenceConfig,source:resolveReference(referenceConfig,streaming.snapshot())});
  if(req.method==='POST'){
   if(editor.role!=='owner'||!sameOrigin(req,host))return json(res,403,{error:'Solo el propietario configura la referencia'});
   try{const next=validateReference(JSON.parse((await bodyBytes(req,4096)).toString()));await saveReference(next);return json(res,200,{config:referenceConfig,source:resolveReference(referenceConfig,streaming.snapshot())});}catch(e){return json(res,400,{error:e.message});}
  }
  return json(res,405,{error:'Método no permitido'});
 }
 if(path.startsWith('/api/screen/'))return screenApi(req,res,path,host,editor);
 if(path.startsWith('/api/streaming/')){
  if(!editor)return json(res,401,{error:'Acceso requerido'});
  if(path==='/api/streaming/status'&&req.method==='GET'){
   const data={...streaming.snapshot(),role:editor.role,...(editor.role==='owner'?{authorizationAvailable:!!oauthOrigin(host),authorizationOrigin:oauthOrigin(host),authorizationUrl:(publicOrigin||'http://localhost:'+port)+'/?platforms=1'}:{})};
   const body=JSON.stringify(data),tag='"'+createHash('sha256').update(body).digest('hex')+'"';
   const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',ETag:tag};
   if(req.headers['if-none-match']===tag){perfCounters.chatUnchanged++;res.writeHead(304,headers);return res.end();}
   perfCounters.chatBytes+=Buffer.byteLength(body);res.writeHead(200,headers);return res.end(body);
  }
  if(editor.role!=='owner')return json(res,403,{error:'Solo el propietario configura plataformas'});
  try{
   if(path==='/api/streaming/begin'&&req.method==='POST'){const origin=oauthOrigin(host);if(!sameOrigin(req,host)||!origin)return json(res,403,{error:'Origen de autorización no permitido'});const b=JSON.parse((await bodyBytes(req,8192)).toString());return json(res,200,{url:streaming.begin(b.platform,editor.id,origin)});}
   if(path.startsWith('/api/streaming/callback/')&&req.method==='GET'){const origin=oauthOrigin(host);if(!origin)return json(res,403,{error:'Origen de retorno no autorizado'});await streaming.complete(path.split('/').pop(),editor.id,url.searchParams.get('code'),url.searchParams.get('state'),origin);res.writeHead(303,{Location:'/?platforms=1','Referrer-Policy':'no-referrer','Cache-Control':'no-store'});return res.end();}
   if(path==='/api/streaming/command'&&req.method==='POST'){if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});await streaming.command(JSON.parse((await bodyBytes(req,8192)).toString()));return json(res,200,{ok:true});}
   return json(res,404,{error:'No encontrado'});
  }catch(e){return json(res,400,{error:e.message});}
 }
 // Permissions are authoritative on the server, not just in the dashboard.
 if(editor&&req.method==='POST'&&editor.role==='moderator'&&!['/api/sound/ack','/api/live/volume-ack','/api/live/text-ack'].includes(path)){
  const required=path.startsWith('/api/live')?'edit':path==='/api/sound'||path==='/api/catalog/pad'?'sound':path==='/api/catalog/upload'||path==='/api/catalog/asset'?'library':path==='/api/catalog/preset'?'presets':null;
  if(required&&!permissions(editor)[required])return json(res,403,{error:'El propietario no te ha autorizado esta función'});
 }
 if(path.startsWith('/media-preview/')){if(!editor)return json(res,401,{error:'Acceso requerido'});const match=proxyPath.exec(path);if(!match)return json(res,404,{error:'Vista previa no encontrada'});try{if(req.method==='POST'){if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});await preparePreview(match[1],match[2]);return json(res,200,{url:path});}if(req.method==='GET'){if(!catalog.assets.some(a=>a.id===match[1]&&a.type==='video'))return json(res,404,{error:'Video no encontrado'});return serveMedia(req,res,resolve(proxyDir,match[1]+'.v2.'+match[2]),match[2]==='gif'?'image/gif':'video/'+match[2]);}return json(res,405,{error:'Método no permitido'});}catch(e){return json(res,e.status||500,{error:e.message});}}
 if(path.startsWith('/api/catalog')||path.startsWith('/api/sound')||assetPath.test(path))return studioApi(req,res,path,host);
 if(req.method==='GET'&&path==='/api/status')return json(res,200,summary());
 if(req.method==='GET'&&path==='/api/events'){
  res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
  res.flushHeaders();res.write(`retry: 500\nevent: snapshot\ndata: ${JSON.stringify(state)}\n\n`);clients.add(res);const isObsStream=obs&&url.searchParams.get('role')==='obs';const editorKey=editor&&!isObsStream?tokenHash(cookies(req).sf_session):null;if(editorKey){if(!editorStreams.has(editorKey))editorStreams.set(editorKey,new Set());editorStreams.get(editorKey).add(res);}const clientId=url.searchParams.get('client');if(obs&&url.searchParams.get('role')==='obs'&&safeId(clientId)){obsClients.set(clientId,res);res.write(`event: sound\ndata: ${JSON.stringify(soundMix())}\n\n`);}const expiry=editorKey?setTimeout(()=>res.end(),Math.min(2147483647,Math.max(1,editor.expires-Date.now()))):null;expiry?.unref();res.on('close',()=>{if(expiry)clearTimeout(expiry);clients.delete(res);if(editorKey){editorStreams.get(editorKey)?.delete(res);if(!editorStreams.get(editorKey)?.size)editorStreams.delete(editorKey);}if(obsClients.get(clientId)===res)obsClients.delete(clientId);});return;
 }
 if(req.method==='POST'&&path==='/api/live/patch'){
  if(!sameOrigin(req,host)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,403,{error:'Origen no autorizado'});
  try{return json(res,200,await patch(JSON.parse((await bodyBytes(req,LIMIT)).toString())));}catch(e){return json(res,e.status||(e instanceof SyntaxError?400:500),{error:e.message});}
 }
 if(req.method==='POST'&&path==='/api/live/volume-ack'){
  if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});
  try{const b=JSON.parse((await bodyBytes(req,8192)).toString()),entry=gainReceipts.get(b.commandId);if(entry&&entry.expires>Date.now()&&obsClients.has(b.clientId)&&entry.ids.has(b.id)&&Number.isFinite(b.volume)&&b.volume>=0&&b.volume<=100){entry.receipts=entry.receipts.filter(r=>r.clientId!==b.clientId||r.id!==b.id);entry.receipts.push({clientId:b.clientId,id:b.id,volume:b.volume,engine:b.engine==='web-audio'?'web-audio':'native',ok:b.ok===true,paused:b.paused===true,muted:b.muted===true,time:Number.isFinite(b.time)?b.time:0});}return json(res,200,{ok:true});}catch{return json(res,400,{error:'Confirmación inválida'});}
 }
 if(req.method==='GET'&&path==='/api/live/volume-status'){
  const entry=gainReceipts.get(url.searchParams.get('command'));return json(res,200,{receivers:obsClients.size,receipts:entry&&entry.expires>Date.now()?entry.receipts:[]});
 }
 if(req.method==='POST'&&path==='/api/live/volume'){
  if(!sameOrigin(req,host)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,403,{error:'Origen no autorizado'});
  try{return json(res,200,await setLayerVolume(JSON.parse((await bodyBytes(req,65536)).toString())));}catch(e){return json(res,e.status||(e instanceof SyntaxError?400:500),{error:e.message});}
 }
 if(req.method==='GET'&&path==='/api/live/text-state')return json(res,200,{revision:state.revision,elements:state.project.elements.filter(e=>e.type==='text').map(e=>({id:e.id,text:String(e.text??'')}))});
 if(req.method==='POST'&&path==='/api/live/text-ack'){
  if(!sameOrigin(req,host))return json(res,403,{error:'Origen no autorizado'});
  try{const b=JSON.parse((await bodyBytes(req,LIMIT)).toString()),entry=textReceipts.get(b.commandId);if(entry&&entry.expires>Date.now()&&obsClients.has(b.clientId)&&entry.texts.has(b.id)&&entry.texts.get(b.id)===b.text){entry.receipts=entry.receipts.filter(r=>r.clientId!==b.clientId||r.id!==b.id);entry.receipts.push({id:b.id,clientId:b.clientId,ok:b.ok===true});}return json(res,200,{ok:true});}catch{return json(res,400,{error:'Confirmación inválida'});}
 }
 if(req.method==='GET'&&path==='/api/live/text-status'){const entry=textReceipts.get(url.searchParams.get('command'));return json(res,200,{receivers:obsClients.size,receipts:entry&&entry.expires>Date.now()?entry.receipts:[]});}
 if(req.method==='POST'&&path==='/api/live/text'){
  if(!sameOrigin(req,host)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,403,{error:'Origen no autorizado'});
  try{return json(res,200,await setLayerText(JSON.parse((await bodyBytes(req,LIMIT)).toString())));}catch(e){return json(res,e.status||(e instanceof SyntaxError?400:500),{error:e.message});}
 }
 if(req.method==='POST'&&path==='/api/live/transform'){
  if(!sameOrigin(req,host)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,403,{error:'Origen no autorizado'});
  try{let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>256*1024){json(res,413,{error:'Transformación demasiado grande'});return;}chunks.push(c);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json(res,400,{error:'JSON no válido'});}return json(res,200,await transform(body));}catch(e){return json(res,e.status||500,{error:e.message});}
 }
 if(req.method==='GET'&&path==='/api/live'){
  const tag='"'+state.revision+'"';if(req.headers['if-none-match']===tag){res.writeHead(304,{'ETag':tag,'Cache-Control':'no-cache'});return res.end();}
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-cache','ETag':tag});return res.end(JSON.stringify(state));
 }
 if(req.method==='POST'&&path==='/api/live'){
  if(!sameOrigin(req,host)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,403,{error:'Origen no autorizado'});
  if(Number(req.headers['content-length'])>LIMIT)return json(res,413,{error:'La composición supera 64 MB'});
  try{let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>LIMIT){json(res,413,{error:'La composición supera 64 MB'});return;}chunks.push(c);}let p;try{p=validate(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch(e){return json(res,400,{error:e.message});}await save(p,req.headers['x-live-revision']);return json(res,200,summary());}catch(e){if(!res.headersSent)return json(res,e.status||500,{error:e.status?e.message:'No se pudo guardar la salida'});return;}
 }
 if(req.method==='GET'&&Object.hasOwn(files,path)){try{const f=files[path],data=await readFile(resolve(root,f));res.writeHead(200,{'Content-Type':mime[f.split('.').pop()],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(data);}catch{}}
 return json(res,404,{error:'No encontrado'});
});
server.listen(port,onRailway?'0.0.0.0':'127.0.0.1',()=>{
 if(process.env.COSTREAM_MANAGED==='1'&&typeof process.send==='function'&&process.connected)process.send('costream-ready',()=>{});
 console.log(`CoStream Studio V0.9.11\nDashboard: ${publicOrigin||(onRailway?'pendiente de dominio HTTPS':'http://localhost:'+port+'/')}`);
 if(!onRailway)console.log(`Código de propietario (privado): ${credentials.owner}\nCódigo de invitación: ${credentials.moderator}\nNo compartas el código de propietario.`);
 else console.log('Acceso privado activo. Usa el código de propietario configurado; invita desde el dashboard.');
});
// Flush text persistence on a normal container shutdown. End SSE connections so exit is not blocked.
let shuttingDown=false;
async function shutdown(){if(shuttingDown)return;shuttingDown=true;streaming.close();server.close();for(const res of clients)res.end();clearInterval(heartbeat);clearInterval(cleanPresence);clearInterval(checkpointTimer);const timeout=setTimeout(()=>process.exit(1),8000);timeout.unref();try{await queue;await catalogQueue;await sessionQueue;await referenceQueue;if(textPersistTimer!==null){clearTimeout(textPersistTimer);textPersistTimer=null;}if(persistedRevision!==state.revision&&state.publishedAt!==null)await persistLive(state);if(persistedRevision===state.revision)await checkpointLive(state);await streaming.flush();process.exit(0);}catch(e){console.error('Error al cerrar:',e.message);process.exit(1);}}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);

// Local launcher uses a private parent-child IPC channel for graceful shutdown.
if(process.env.COSTREAM_MANAGED==='1'&&typeof process.send==='function'){process.on('message',m=>{if(m==='costream-stop')shutdown();});process.on('disconnect',shutdown);}
