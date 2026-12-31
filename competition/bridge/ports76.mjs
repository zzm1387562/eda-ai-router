import {readFileSync,writeFileSync,mkdirSync,linkSync,unlinkSync,renameSync,copyFileSync,constants} from 'node:fs';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {get} from 'node:http';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {policyId} from './tools/lib/plugin.mjs';
import {launch,log,folder} from './diag74.mjs';
export const ports={hub:[43256,43266,43276,43286],settings:[43257,43267,43277,43287],http:[43255,43265,43275,43285]};
export const base=join(process.env.LOCALAPPDATA,'eda-ai-router');
const paths={hub:'./tools/dev-server.mjs',http:'./tools/http-mcp.mjs',settings:'./tools/settings-server.mjs'};
const runtime=join(base,'local','0.88.1');
const selected=k=>join(runtime,k+'.port');
const prefix='/_eda_local_v1/';
const keys=new Map();
export function key(health=false){
 if(keys.has(health))return keys.get(health);
 let secret;mkdirSync(runtime,{recursive:true});const name=health?join(runtime,'service.key'):join(base,'mcp-token');
 try{secret=readFileSync(name,'utf8').trim()}catch(e){
  if(e.code!=='ENOENT')throw e;
  const tmp=name+'.'+randomUUID();writeFileSync(tmp,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
  try{
   try{linkSync(tmp,name)}catch(e){
    if(!['EPERM','ENOTSUP','ENOSYS','EACCES'].includes(e.code))throw e;
    copyFileSync(tmp,name,constants.COPYFILE_EXCL);
   }
  }catch(err){if(err.code!=='EEXIST')throw err}finally{unlinkSync(tmp)}
  secret=readFileSync(name,'utf8').trim();
 }
 if(!/^[a-f0-9]{64}$/.test(secret)){secret=undefined;throw Error('本机服务凭据格式不正确，保留原文件')}
 keys.set(health,secret);return secret;
}
function put(name,value){
 try{if(readFileSync(name,'utf8')===value)return}catch(e){if(e.code!=='ENOENT')throw e}
 const scratch=name+'.'+randomUUID()+'.tmp';
 writeFileSync(scratch,value,{flag:'wx',mode:0o600});
 try{renameSync(scratch,name)}catch(e){try{unlinkSync(scratch)}catch{}throw e}
}
export function chosen(k){
 try{const n=Number(readFileSync(selected(k),'utf8'));if(ports[k].includes(n))return n}catch{}
 return ports[k][0];
}
export function instance(k){
 const arg=process.argv.find(x=>x.startsWith('--eda-port='));
 const port=arg?Number(arg.split('=')[1]):chosen(k);
 if(!ports[k].includes(port))throw Error('端口超出本机服务范围');
 key(true);return port;
}
const sign=(k,port,n)=>createHmac('sha256',key(true)).update([policyId,k,port,n].join('|')).digest('hex');
export function serveProbe(k,port,req,res){
 if(req.method!=='GET'||!req.url?.startsWith(prefix))return false;
 const nonce=req.url.slice(prefix.length);
 if(req.headers.host!=='127.0.0.1:'+port||!/^[a-f0-9]{32}$/.test(nonce)){res.writeHead(400).end();return true}
 res.writeHead(204,{'Cache-Control':'no-store','X-Local-Proof':sign(k,port,nonce),'X-EDA-Policy':policyId,'X-EDA-Pet':'1','X-EDA-Settings':'870'}).end();
 return true;
}
export async function identify(k,port,timeout=850){
 if(!ports[k].includes(port))throw Error('未知服务端口');
 const nonce=randomBytes(16).toString('hex'),proof=sign(k,port,nonce);
 return new Promise(resolve=>{
  let settled=false;
  const done=status=>{if(!settled){settled=true;clearTimeout(timer);resolve(status)}};
  const timer=setTimeout(()=>{done('slow');req.destroy()},timeout);
  const req=get({host:'127.0.0.1',port,path:prefix+nonce,agent:false,maxHeaderSize:8192},res=>{
   done(res.statusCode===204&&res.headers['x-local-proof']===proof&&(k!=='settings'||res.headers['x-eda-settings']==='870')&&(k!=='http'||res.headers['x-eda-pet']==='1')?'ready':'foreign');res.destroy();
  });
  req.on('error',e=>done(e.code==='ECONNREFUSED'?'free':e.code==='ECONNRESET'||e.code==='ETIMEDOUT'?'slow':'foreign'));
 });
}
function publish(k,p){
 mkdirSync(runtime,{recursive:true});put(selected(k),String(p));
 if(k==='http'){
  const url='http://127.0.0.1:'+p+'/mcp/'+key()+'\n';
  put(join(runtime,'连接地址.txt'),url);
 }
 return p;
}
export async function ensureLocal(k){
 const first=chosen(k),options=[first,...ports[k].filter(n=>n!==first)],idle=[];
 const probe=async p=>{
  let state=await identify(k,p);
  if(state==='slow'){await delay(160);state=await identify(k,p,1500)}
  return state;
 };
 const initial=await probe(first);
 if(initial==='ready')return publish(k,first);
 if(initial==='slow'){
  try{if(Number(readFileSync(selected(k),'utf8'))===first)throw Error(k+' 已登记端口响应慢，保留会话等待恢复')}
  catch(e){if(e.code!=='ENOENT')throw e}
 }
 const states=[initial,...await Promise.all(options.slice(1).map(probe))];
 for(let i=0;i<options.length;i++){
  if(states[i]==='ready')return publish(k,options[i]);
  if(states[i]==='free')idle.push(options[i]);
 }
 for(const p of idle){
  if(k==='http')key();
  const c=await launch(new URL(paths[k],import.meta.url),p);
  const deadline=Date.now()+4000;
  let state;
  for(let n=0;Date.now()<deadline;n++){
   await delay(Math.min(280,75+n*45));state=await identify(k,p,500);
   if(state==='ready'){
    if(p!==first)log('port-fallback',{service:k,first,port:p});
    return publish(k,p);
   }
   if(c.exitCode!==null||c.signalCode||state==='foreign')break;
  }
  if(c.exitCode!==null&&c.exitCode!==98&&state!=='foreign')throw Error(k+' 子进程启动失败，检查本版日志');
  if(c.exitCode===null&&state!=='foreign')throw Error(k+' 正在启动，避免重复拉起');
 }
 throw Error(k+' 本机候选端口均未通过核验，保留现有程序并稍后重查');
}
