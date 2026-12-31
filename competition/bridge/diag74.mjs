import {mkdirSync,appendFileSync,statSync,renameSync} from 'node:fs';
import {join,basename} from 'node:path';
import {homedir} from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export const folder=join(process.env.LOCALAPPDATA||homedir(),'eda-ai-router','logs','0.88.1');
const role=basename(process.argv[1]||'main').replace(/[^\w.-]/g,'_');
const started=new Date().toISOString();
const file=join(folder,role+'.jsonl');
const counts={};
export function launches(service){return counts[service]||0}
function safe(v){
 return String(v).replace(/(?:https?|wss?):\/\/\S+/gi,'[url]').replace(/[0-9a-f]{32,}/gi,'[id]').replace(/(token|authorization|api[-_]?key|password)\s*[:=]\s*\S+/ig,'$1=[hidden]').replace(/([A-Z]:[\\/]Users[\\/])[^\\/]+/ig,'$1[user]').slice(0,1600);
}
export function log(event,data={}){
 try{
  mkdirSync(folder,{recursive:true});
  if(statSync(file,{throwIfNoEntry:false})?.size>1024*1024)renameSync(file,file+'.1');
  appendFileSync(file,JSON.stringify({at:new Date().toISOString(),role,pid:process.pid,event,...data},(_,v)=>typeof v==='string'?safe(v):v)+'\n',{mode:0o600});
 }catch{}
}
export function detail(e){return {code:e?.code||'error',stack:safe(e?.stack||e)}}
let observing=false;
export function observe(){
 if(observing)return;
 observing=true;
 log('start',{started,parent:process.ppid});
 process.on('uncaughtExceptionMonitor',(e,origin)=>log('crash',{origin,...detail(e)}));
 process.once('exit',code=>log('exit',{code}));
}
export async function launch(url,port){
 const service=basename(url.pathname);
 const c=spawn(process.execPath,[fileURLToPath(url),'--eda-port='+port],{stdio:'ignore',detached:process.platform!=='win32',windowsHide:true,env:{...process.env,EDA_MANAGED_HTTP:'74'}});
 c.on('error',e=>log('child-error',{service,...detail(e)}));
 c.once('exit',(code,signal)=>log('child-exit',{service,child:c.pid,code,signal}));
 await new Promise((res,rej)=>{c.once('spawn',res);c.once('error',rej)});
 counts[service]=(counts[service]||0)+1;
 log('child-start',{service,child:c.pid,launchNumber:counts[service]});c.unref();return c;
}
