// Private stdio bridge: the native tray does not expose a new network service.
import {createInterface} from 'node:readline';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launcherIdentity,rendezvousStore,launchOrReopen,createLauncher} from './launcher.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const root=dirname(fileURLToPath(import.meta.url));
export function trayClient(connection,{openConfig,fetcher=fetch}={}){
 const {base,secret}=connection;
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)||!/^[a-f0-9]{64}$/.test(secret))throw Error('Conexión de control inválida.');
 async function api(path,post=false){const r=await fetcher(base+'/api/'+path,{method:post?'POST':'GET',headers:{'X-CoStream-Launcher':secret,...(post?{Origin:base,'Content-Type':'application/json'}:{})},...(post?{body:'{}'}:{}),redirect:'error',signal:AbortSignal.timeout(path==='start'?90000:25000)});const d=await r.json();if(!r.ok)throw Error(d.error||'No se pudo completar la operación.');return d;}
 return async action=>{
  if(action==='status')return {state:await api('status')};
  if(action==='config'){await openConfig(base+'/#'+secret);return {state:await api('status')};}
  if(action==='start'){const state=await api('start',true);if(state.firstAccessPending){try{await openConfig(base+'/#'+secret);}catch{return {state,message:'Servidor listo. Abre Configuración avanzada para completar el primer acceso.'};}}return {state};}
  if(action==='dashboard'){const s=await api('status');if(s.firstAccessPending){await openConfig(base+'/#'+secret);return {state:s,message:'Completa el primer acceso desde Configuración.'};}return {state:await api('open',true)};}
  if(action==='owner'){const d=await api('owner',true);return {code:d.code};}
  if(action==='stop'||action==='check')return {state:await api(action,true)};
  if(action==='exit'){await api('exit',true);return {exited:true};}
  throw Error('Acción no reconocida.');
 };
}
async function openConfig(url){await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Process -FilePath $env:COSTREAM_OPEN_URL'],{windowsHide:true,timeout:10000,env:{...process.env,COSTREAM_OPEN_URL:url}});}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const send=d=>process.stdout.write(JSON.stringify(d)+'\n');
 try{
  if(process.platform!=='win32'||Number(process.versions.node.split('.')[0])<22)throw Error('Se requiere Windows y Node.js 22 o superior.');
  const runtime=resolve(process.env.STREAMFORGE_DATA_DIR||resolve(root,'.runtime'));const identity=launcherIdentity(runtime);
  let result, action, disconnected=false;
  async function attach(){result=await launchOrReopen({controlPort:identity.port,record:rendezvousStore(identity.id),headless:true,create:opts=>createLauncher(opts)});const connection=result.reopened?result.connection:{base:result.launcher.base,secret:result.launcher.secret};action=trayClient(connection,{openConfig});disconnected=false;}
  await attach();
  send({id:0,...await action('status')});
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  for await(const line of lines){let id=0;try{const d=JSON.parse(line);id=d.id;if(disconnected&&['config','start','exit'].includes(d.action))await attach();const reply=await action(d.action);if(d.action==='status')disconnected=false;send({id,...reply});if(reply.exited){lines.close();break;}}catch(e){if(e instanceof TypeError||e.name==='TimeoutError')disconnected=true;send({id,error:e.message});}}
  if(!result.reopened){try{const {state}=await action('status');if(state.phase==='stopped'&&!state.busy)await result.launcher.close();}catch{}}
  // Closing the tray unexpectedly must not terminate an active stream. The controller can be reattached on the next start.
 }catch(e){send({id:0,error:e.message});process.exitCode=1;}
}
