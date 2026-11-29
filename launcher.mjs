import {createServer} from 'node:http';
import {createConnection} from 'node:net';
import {fork,spawn,execFile} from 'node:child_process';
import {readFile,mkdir,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {atomicWrite} from './reliability.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const exec=promisify(execFile);
const fields=['STREAMFORGE_PUBLIC_ORIGIN',...['TWITCH','YOUTUBE','KICK'].flatMap(p=>['STREAMFORGE_'+p+'_CLIENT_ID','STREAMFORGE_'+p+'_CLIENT_SECRET'])];
const initial=()=>Object.fromEntries(fields.map(k=>[k,process.env[k]||'']));
export function validateConfig(old,input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Configuración inválida.');
 const next={...old};for(const k of fields){if(!Object.hasOwn(input,k))continue;const v=input[k];if(typeof v!=='string'||v.length>2048||/[\x00-\x1f\x7f]/.test(v))throw Error('Valor inválido.');if(v.trim()||k==='STREAMFORGE_PUBLIC_ORIGIN')next[k]=v.trim();}
 const origin=next.STREAMFORGE_PUBLIC_ORIGIN;if(origin){let u;try{u=new URL(origin);}catch{throw Error('Introduce una dirección HTTPS válida.');}if(u.protocol!=='https:'||u.origin!==origin||u.username||u.password)throw Error('Usa el dominio HTTPS sin ruta ni barra final.');}
 return next;
}
// DPAPI binds the encrypted configuration to the current Windows user. No secret in command-line arguments.
async function dpapi(value,protect){
 if(process.platform!=='win32')throw Error('El guardado cifrado requiere Windows.');
 const command=`$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); $r=[Security.Cryptography.ProtectedData]::${protect?'Protect':'Unprotect'}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Write([Convert]::ToBase64String($r))`;
 return await new Promise((ok,fail)=>{const p=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='';const timer=setTimeout(()=>{p.kill();fail(Error('No se pudo acceder al almacén cifrado.'));},12000);p.stdout.on('data',b=>out+=b);p.stderr.resume();p.on('error',()=>{clearTimeout(timer);fail(Error('No se pudo iniciar el almacén cifrado de Windows.'));});p.on('close',code=>{clearTimeout(timer);if(code===0&&out.trim())ok(Buffer.from(out.trim(),'base64'));else fail(Error('No se pudo acceder al almacén cifrado de Windows.'));});p.stdin.on('error',()=>{});p.stdin.end(Buffer.from(value).toString('base64'));});
}
function windowsStore(){const path=resolve(process.env.LOCALAPPDATA||root,'CoStreamStudio','launcher.dpapi');return {async load(){try{return JSON.parse((await dpapi(await readFile(path),false)).toString('utf8'));}catch(e){if(e.code==='ENOENT')return {};throw e;}},async save(config){await mkdir(dirname(path),{recursive:true});await atomicWrite(path,await dpapi(JSON.stringify(config),true));}};}
async function portInUse(port){return new Promise(ok=>{const s=createConnection({host:'127.0.0.1',port});s.setTimeout(800);const done=v=>{s.destroy();ok(v);};s.once('connect',()=>done(true));s.once('error',()=>done(false));s.once('timeout',()=>done(false));});}
async function health(port){try{return (await fetch(`http://127.0.0.1:${port}/health`,{signal:AbortSignal.timeout(900)})).ok;}catch{return false;}}
async function findCommand(name,paths,args){for(const executable of [name,...paths]){try{return (await exec(executable,args,{timeout:3000,windowsHide:true,maxBuffer:1024*1024})).stdout;}catch{}}return null;}
async function environment(){const win=process.platform==='win32',pf=process.env.ProgramFiles||'C:\\Program Files',local=process.env.LOCALAPPDATA||'';const [ts,ff]=await Promise.all([findCommand('tailscale',win?[resolve(pf,'Tailscale','tailscale.exe')]:[],['status','--json']),findCommand(process.env.STREAMFORGE_FFMPEG||'ffmpeg',win?[resolve(root,'tools','ffmpeg.exe'),...(local?[resolve(local,'Microsoft','WinGet','Links','ffmpeg.exe')]:[])]:[],['-version'])]);let tailscale='No detectado',suggestedOrigin='';if(ts!==null){try{const j=JSON.parse(ts);tailscale=j.BackendState==='Running'?'Conectado':'No conectado';const dns=j.Self?.DNSName?.replace(/\.$/,'');if(dns&&/^[a-z0-9.-]+\.ts\.net$/i.test(dns))suggestedOrigin='https://'+dns;}catch{tailscale='No disponible';}}return {tailscale,ffmpeg:ff!==null?'Detectado':'No detectado en PATH / rutas habituales',suggestedOrigin};}
function safeOpen(url){if(process.platform!=='win32'){console.log('Abre manualmente la dirección del lanzador.');return;}return exec('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Process -FilePath $env:COSTREAM_OPEN_URL'],{windowsHide:true,timeout:10000,env:{...process.env,COSTREAM_OPEN_URL:url}});}
// Use an isolated Chrome data directory. Never change the user's regular profile or registry.
export function chromeCandidates(env=process.env){
 return [...new Set([env.ProgramFiles,env['ProgramFiles(x86)'],env.ProgramW6432,env.LOCALAPPDATA].filter(Boolean).map(dir=>resolve(dir,'Google','Chrome','Application','chrome.exe')))];
}
export function chromeDashboardArgs(url,profile){
 const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Dirección de dashboard inválida.');
 return [`--user-data-dir=${profile}`,'--autoplay-policy=no-user-gesture-required','--no-first-run','--no-default-browser-check','--new-window',u.href];
}
function startChrome(executable,args){
 // Do not pass CoStream credentials to Chrome, even when started from a configured terminal.
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>! /^(STREAMFORGE_|COSTREAM_)/i.test(k)));
 return new Promise((ok,fail)=>{const p=spawn(executable,args,{env,detached:true,stdio:'ignore',shell:false,windowsHide:false});p.once('error',fail);p.once('spawn',()=>{p.unref();ok();});});
}
export async function openDedicatedDashboard(url,{platform=process.platform,env=process.env,exists=async file=>(await stat(file)).isFile(),makeProfile=dir=>mkdir(dir,{recursive:true}),launch=startChrome,fallback=safeOpen}={}){
 if(platform==='win32'&&env.LOCALAPPDATA){
  const profile=resolve(env.LOCALAPPDATA,'CoStreamStudio','chrome-profile');
  for(const executable of chromeCandidates(env)){
   try{if(!await exists(executable))continue;await makeProfile(profile);await launch(executable,chromeDashboardArgs(url,profile));return 'chrome';}catch{/* Try the next installed Chrome or the normal browser. */}
  }
 }
 await fallback(url);return 'default';
}
export async function createLauncher({store=windowsStore(),port=Number(process.env.PORT||5173),runtime=resolve(process.env.STREAMFORGE_DATA_DIR||resolve(root,'.runtime')),openBrowser=safeOpen,openDashboard=url=>openDedicatedDashboard(url,{fallback:openBrowser}),envCheck=environment,backupParent=resolve(root,'.backups'),controlPort=0}={}){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Puerto del servidor inválido.');
 let config=initial(),configError='';try{config=validateConfig(config,await store.load());}catch{configError='No se pudo leer la configuración guardada. Vuelve a introducir las credenciales antes de guardar.';}
 let browserMode='not-opened',child=null,phase='stopped',busy=false,last='Servidor detenido.',closed=false,diagnostics={tailscale:'Comprobando…',ffmpeg:'Comprobando…',suggestedOrigin:''};
 const secret=randomBytes(32).toString('hex');let base;
 const childEnv=()=>{const env={...process.env,...config,PORT:String(port),STREAMFORGE_DATA_DIR:runtime,COSTREAM_MANAGED:'1'};for(const k of Object.keys(env))if(k.startsWith('RAILWAY_'))delete env[k];return env;};
 const firstAccessFile=resolve(runtime,'launcher-first-access.json');
 async function firstAccessPending(){try{return JSON.parse(await readFile(firstAccessFile,'utf8')).pending===true;}catch(e){if(e.code==='ENOENT')return false;throw Error('No se pudo leer el estado del primer acceso.');}}
 async function prepareFirstAccess(){try{await readFile(resolve(runtime,'access.json'));}catch(e){if(e.code!=='ENOENT')throw e;await mkdir(runtime,{recursive:true});await atomicWrite(firstAccessFile,JSON.stringify({pending:true}));}}
 const dashboard=()=>config.STREAMFORGE_PUBLIC_ORIGIN||`http://localhost:${port}`;
 async function refreshEnvironment(){diagnostics=await envCheck().catch(()=>({tailscale:'No disponible',ffmpeg:'No disponible',suggestedOrigin:''}));}
 void refreshEnvironment();
 async function state(){let external=!child&&await portInUse(port);let authorized=false;try{const d=JSON.parse(await readFile(resolve(runtime,'streaming-private.json'),'utf8'));authorized=Boolean(d.twitch?.access_token);}catch{}return {phase:external?'external':phase,firstAccessPending:phase==='running'&&await firstAccessPending(),busy,browserMode,message:last,configError,origin:config.STREAMFORGE_PUBLIC_ORIGIN,configured:Object.fromEntries(['TWITCH','YOUTUBE','KICK'].map(p=>[p,Boolean(config[`STREAMFORGE_${p}_CLIENT_ID`]&&config[`STREAMFORGE_${p}_CLIENT_SECRET`])])),twitchAuthorized:authorized,node:process.version,...diagnostics,dashboard:dashboard(),port};}
 async function exclusive(fn){if(busy)throw Error('Hay otra operación en curso.');busy=true;try{return await fn();}finally{busy=false;}}
 async function start(){if(child)throw Error('El servidor ya está iniciado.');if(await portInUse(port))throw Error('El puerto está ocupado. Detén primero el servidor anterior; el lanzador no lo cerrará.');if(configError)throw Error(configError);await prepareFirstAccess();phase='starting';last='Iniciando servidor…';const p=fork(resolve(root,'server.mjs'),[],{cwd:root,env:childEnv(),stdio:['ignore','pipe','pipe','ipc'],windowsHide:true});child=p;let ready=false;p.on('message',m=>{if(m==='costream-ready')ready=true;});p.stdout.resume();p.stderr.resume();p.on('error',()=>{last='No se pudo iniciar Node.js.';});p.on('exit',(code)=>{if(child===p){child=null;phase='stopped';last=code===0?'Servidor detenido correctamente.':'El servidor se cerró con un error (código '+code+'). Revisa el puerto y la configuración.';}});p.on('close',()=>{if(child===p&&p.pid===undefined){child=null;phase='stopped';}});for(let i=0;i<60&&child===p;i++){if(ready&&await health(port)){phase='running';last='Servidor listo.';return;}await new Promise(r=>setTimeout(r,200));}if(child===p){last='El servidor todavía no responde. Puedes detenerlo y volver a intentar.';throw Error(last);}throw Error(last);}
 async function stop(){const p=child;if(!p){if(await portInUse(port))throw Error('El servidor fue iniciado fuera del lanzador. Ciérralo desde su propia terminal.');return;}phase='stopping';last='Guardando y cerrando…';const exit=new Promise(ok=>p.once('close',ok));if(p.connected)p.send('costream-stop',()=>{});else throw Error('No se pudo solicitar un cierre seguro.');let timer;try{await Promise.race([exit,new Promise((_,fail)=>timer=setTimeout(()=>fail(Error('El cierre aún no termina. No se forzó la salida.')),12000))]);}finally{clearTimeout(timer);}}
 async function backup(){if(child||await portInUse(port))throw Error('Detén el servidor antes de crear un respaldo.');try{const r=await exec(process.execPath,[resolve(root,'maintenance.mjs'),'backup','--offline',backupParent],{cwd:root,env:childEnv(),windowsHide:true,timeout:0,maxBuffer:128*1024});last=r.stdout.trim();}catch{throw Error('No se pudo completar el respaldo. Comprueba que existe .runtime y tienes espacio en disco.');}}
 function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
 const http=createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");try{
  if(req.headers.host!==new URL(base).host)return send(res,403,{error:'Host no autorizado.'});const path=req.url;
  const staticFiles={'/':'index.html','/ui.js':'ui.js','/style.css':'style.css','/logo.svg':'../src/logo.svg'};
  if(req.method==='GET'&&Object.hasOwn(staticFiles,path)){const f=staticFiles[path];res.writeHead(200,{'Content-Type':path==='/'?'text/html; charset=utf-8':path.endsWith('.js')?'text/javascript; charset=utf-8':path.endsWith('.svg')?'image/svg+xml':'text/css; charset=utf-8','Cache-Control':'no-store'});return res.end(await readFile(resolve(root,'launcher',f)));}
  const provided=String(req.headers['x-costream-launcher']||'');if(provided.length!==secret.length||!timingSafeEqual(Buffer.from(provided),Buffer.from(secret)))return send(res,401,{error:'Abre el lanzador desde el archivo de inicio.'});
  if(req.method==='GET'&&path==='/api/status')return send(res,200,await state());
  if(req.method!=='POST'||req.headers.origin!==base||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(res,403,{error:'Solicitud no autorizada.'});
  let raw='',size=0;for await(const b of req){size+=b.length;if(size>16384)return send(res,413,{error:'Solicitud demasiado grande.'});raw+=b;}const body=JSON.parse(raw||'{}');
  if(path==='/api/config')await exclusive(async()=>{if(child||await portInUse(port))throw Error('Detén el servidor antes de guardar la configuración.');const next=validateConfig(config,body);await store.save(next);config=next;configError='';last='Configuración guardada.';});
  else if(path==='/api/start')await exclusive(start);
  else if(path==='/api/stop')await exclusive(stop);
  else if(path==='/api/backup')await exclusive(backup);
  else if(path==='/api/check')await exclusive(refreshEnvironment);
  else if(path==='/api/open'||path==='/api/open-local'){if(!child||phase!=='running'||!await health(port))throw Error('Inicia CoStream Studio desde el lanzador.');browserMode=await openDashboard((path==='/api/open-local'?`http://localhost:${port}`:dashboard())+'/');last=browserMode==='chrome'?'Dashboard abierto en Chrome de CoStream.':'Dashboard abierto en el navegador habitual; puede solicitar activar sonido.';}
  else if(path==='/api/first-access-complete'){await exclusive(async()=>{if(!child||phase!=='running'||!await health(port))throw Error('Inicia el servidor desde el lanzador.');if(await firstAccessPending()){await atomicWrite(firstAccessFile,JSON.stringify({pending:false}));}last='Acceso inicial preparado. Puedes abrir el dashboard.';});}
  else if(path==='/api/owner'){if(phase!=='running'||!child)throw Error('Inicia el servidor desde el lanzador.');const d=JSON.parse(await readFile(resolve(runtime,'access.json'),'utf8'));return send(res,200,{code:d.owner});}
  else if(path==='/api/exit'){await exclusive(async()=>{if(child)await stop();});send(res,200,{ok:true});setTimeout(()=>void close(),150).unref();return;}
  else return send(res,404,{error:'No encontrado.'});return send(res,200,await state());
 }catch(e){return send(res,400,{error:e.message||'No se pudo completar la operación.'});}});
 await new Promise((ok,fail)=>{http.once('error',fail);http.listen(controlPort,'127.0.0.1',ok);});base=`http://127.0.0.1:${http.address().port}`;
 async function close(){if(closed)return;if(child)await stop();closed=true;http.closeAllConnections?.();await new Promise(ok=>http.close(ok));}
 return {base,secret,close,open:()=>openBrowser(base+'/#'+secret)};
}
// A stable loopback listener arbitrates concurrent launches of this installation.
// Only the same Windows user can decrypt the rendezvous token. Never expose it through an unauthenticated route.
export function launcherIdentity(runtime,platform=process.platform){
 const key=platform==='win32'?resolve(runtime).toLowerCase():resolve(runtime);
 const digest=createHash('sha256').update(key).digest('hex');
 return {id:digest,port:20000+parseInt(digest.slice(0,8),16)%20000};
}
export function rendezvousStore(id){
 const path=resolve(process.env.LOCALAPPDATA||root,'CoStreamStudio','instances',id+'.dpapi');
 return {async load(){return JSON.parse((await dpapi(await readFile(path),false)).toString('utf8'));},async save(data){await mkdir(dirname(path),{recursive:true});await atomicWrite(path,await dpapi(JSON.stringify(data),true));}};
}
export async function launchOrReopen({controlPort,record,create=opts=>createLauncher(opts),openBrowser=safeOpen,attempts=40,headless=false}={}){
 const base=`http://127.0.0.1:${controlPort}`;
 async function existing(){
  try{const r=await record.load();if(r.base!==base||typeof r.secret!=='string'||! /^[a-f0-9]{64}$/.test(r.secret))return null;
   const response=await fetch(base+'/api/status',{headers:{'X-CoStream-Launcher':r.secret},signal:AbortSignal.timeout(800),redirect:'error'});
   if(!response.ok)return null;const state=await response.json();if(!['stopped','running','starting','stopping','external'].includes(state.phase)||typeof state.node!=='string')return null;
   return r;
  }catch{return null;}
 }
 let launcher;
 try{launcher=await create({controlPort,openBrowser});}
 catch(e){if(e.code!=='EADDRINUSE')throw e;
  // A second invocation may arrive while the first is writing its token.
  for(let i=0;i<attempts;i++){const r=await existing();if(r){if(!headless)await openBrowser(base+'/#'+r.secret);return {reopened:true,connection:r};}await new Promise(ok=>setTimeout(ok,150));}
  throw Error('El puerto de control del lanzador está ocupado. No se ha cerrado ningún proceso.');
 }
 try{await record.save({base:launcher.base,secret:launcher.secret});}catch(e){await launcher.close();throw e;}
 return {reopened:false,launcher};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(Number(process.versions.node.split('.')[0])<22){console.error('Instala Node.js 22 o superior.');process.exit(1);}
 if(process.platform!=='win32'){console.error('El lanzador está diseñado para Windows.');process.exit(1);}
 const desktop=process.argv.includes('--desktop');const runtime=resolve(process.env.STREAMFORGE_DATA_DIR||resolve(root,'.runtime'));const identity=launcherIdentity(runtime);const result=await launchOrReopen({controlPort:identity.port,record:rendezvousStore(identity.id)});if(result.reopened){process.exit(0);}const {launcher}=result;if(!desktop){console.log('CoStream Studio Launcher. Mantén esta ventana abierta. Cierra desde el botón Salir del lanzador.');console.log('Si no se abre automáticamente: '+launcher.base+'/#'+launcher.secret);}try{await launcher.open();}catch{if(desktop){await launcher.close();process.exitCode=1;}else console.log('No se pudo abrir el navegador automáticamente.');}
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>launcher.close().catch(()=>console.error('El servidor no terminó el cierre seguro.')));
}
