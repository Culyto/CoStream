import {open,rename,unlink,readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
// Callers serialize writes to each store. Flush the temp file before replacing the original.
export async function atomicWrite(file,data){
 const tmp=file+'.tmp-'+randomUUID();let handle;
 try{handle=await open(tmp,'wx',0o600);await handle.writeFile(data);await handle.sync();await handle.close();handle=null;await rename(tmp,file);}
 catch(e){await handle?.close().catch(()=>{});await unlink(tmp).catch(()=>{});throw e;}
}
// Only live content is eligible for automatic recovery, never credentials or sessions.
export async function readLive(file,validate){
 const read=async path=>{const value=JSON.parse(await readFile(path,'utf8'));validate(value);return value;};
 let primary;
 try{return {value:await read(file),recovered:false};}catch(e){primary=e;}
 try{return {value:await read(file+'.checkpoint'),recovered:true};}catch(e){if(primary.code==='ENOENT'&&e.code==='ENOENT')return {value:null,recovered:false};throw Error('No se pudo recuperar live.json. Conserva .runtime y restaura una copia antes de iniciar.',{cause:primary});}
}
