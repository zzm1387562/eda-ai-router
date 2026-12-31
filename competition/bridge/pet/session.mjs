// The binding is a local session identity, never an executable, key or model name from the client.
import {readFileSync,writeFileSync,mkdirSync,renameSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer,createConnection} from 'node:net';
import {tmpdir} from 'node:os';
const dir=join(process.env.LOCALAPPDATA||'.','eda-ai-router','pet-0762');
const file=join(dir,'platform.json'),id=randomUUID();
const labels={codex:'Codex',workbuddy:'WorkBuddy',deepseek:'DeepSeek',doubao:'豆包',other:'其他 MCP 客户端'};
const validId=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
const alive=pid=>{try{if(!Number.isSafeInteger(pid)||pid<1)return false;process.kill(pid,0);return true}catch{return false}};
const channel870=key=>{if(!key)return file;if(!validId(key))throw Error('无效工程标识');return join(dir,'platform-'+key+'.json')};
function put(data,key){
 mkdirSync(dir,{recursive:true});
 const tmp=join(dir,randomUUID()+'.tmp');
 try{writeFileSync(tmp,JSON.stringify(data),{flag:'wx'});renameSync(tmp,channel870(key))}finally{try{unlinkSync(tmp)}catch{}}
}
function epoch40(){try{return Number(readFileSync(join(dir,'epoch40'),'utf8'))||0}catch{return 0}}
function lastPlatform(){
 try{const a=JSON.parse(readFileSync(file,'utf8'));if(Object.hasOwn(labels,a.platform))return a.platform}catch{}
 try{const x=readFileSync(join(dir,'preferred-platform'),'utf8');if(Object.hasOwn(labels,x))return x}catch{}
 return 'codex';
}
export function choose860(row=null){
 const live=readActive(row?.id);
 if(!row&&live){
   if(live.listening&&live.workspaceId)throw Error('原会话正在等待另一个工程，未发送请求');
   return live;
 }
 const key=row?row.pet870?.platform||identify(row.platform):lastPlatform();
 if(!key||key==='other')throw Error('当前工程的平台没有独立任务入口。请在原平台连接并等待桌宠请求。');
 if(row&&live?.listening&&live.platform===key&&live.workspaceId===row.id)return live;
 return {platform:key,label:labels[key],automatic:true,workspaceId:row?.id||null};
}
export function unchanged860(active){
 const live=readActive(active.workspaceId);
 if(!active.automatic)return live?.id===active.id&&live?.listening===active.listening&&live?.pipe===active.pipe;
 if(active.workspaceId)return true;
 return !live&&lastPlatform()===active.platform;
}
export function readActive(key){
 try{
  const a=JSON.parse(readFileSync(channel870(key),'utf8')),age=Date.now()-a.at;
  if(a.at>=epoch40()&&validId(a.id)&&Object.hasOwn(labels,a.platform)&&alive(a.pid)&&age>=-2000&&age<7200000)
    return {...a,label:labels[a.platform],listening:validId(a.pipe)&&a.until>Date.now()};
 }catch{}
 return null;
}
export function identify(name,hint=''){
 name=String(name||'').trim().toLowerCase();
 if(!name||/eda-check|self.?test|inspector|diagnostic|health.?check/.test(name))return null;
 if(['workbuddy','codex','deepseek','doubao'].includes(hint))return hint;
 if(/workbuddy|codebuddy|code-buddy|work-buddy/.test(name))return 'workbuddy';
 if(/codex/.test(name))return 'codex';
 if(/deepseek|\bdsh\b/.test(name))return 'deepseek';
 if(/doubao|豆包/.test(name))return 'doubao';
 return ['workbuddy','codex','deepseek','doubao'].includes(hint)?hint:'other';
}
let platform=null,waiting=false;
export function initializeClient(name){
 const hint=process.argv.find(x=>x.startsWith('--pet-client='))?.split('=')[1]||
  (import.meta.url.includes('codex-pet.1/')?'codex':'');
 platform=process.argv.some(x=>x.startsWith('--pet-resume='))?null:identify(name,process.argv.some(x=>x.startsWith('--pet-client='))?hint:'');
 if(platform==='other'&&hint)platform=identify(name,hint);
}
export function bindClient(matched,key=null){
 if(!platform)return null;
 try{
  if(!matched){if(readActive(key)?.id===id)put({},key);return null}
  if(!waiting){
   put({id,pid:process.pid,at:Date.now(),platform,workspaceId:key},key);
   if(!key)writeFileSync(join(dir,'preferred-platform'),platform);
  }
  return labels[platform];
 }catch{return null}
}
export function touchClient(){
 if(!platform||waiting)return;
 const a=readActive();
 if(a?.id===id&&Date.now()-a.at>60000)bindClient(true);
}
export function exclusiveButton(workspaceId=''){
 if(workspaceId&&!validId(workspaceId))throw Error('工程编号无效');
 mkdirSync(dir,{recursive:true});
 const f=join(dir,workspaceId?'action-'+workspaceId+'.lock':'action.lock');
 for(let i=0;i<2;i++){
   try{writeFileSync(f,JSON.stringify({pid:process.pid,id}),{flag:'wx'});
     return ()=>{try{if(JSON.parse(readFileSync(f)).id===id)unlinkSync(f)}catch{}};
   }catch(e){
     if(e.code!=='EEXIST')throw e;
     let other;try{other=JSON.parse(readFileSync(f))}catch{}
     if(!other?.pid||alive(other.pid))break;
     try{renameSync(f,join(dir,randomUUID()+'.stale'))}catch{}
   }
 }
 throw Error('已有桌宠任务在执行，请勿重复提交。');
}
const address=key=>process.platform==='win32'?'\\\\.\\pipe\\eda-router-'+key:join(tmpdir(),'eda-router-'+key);
export function waitForButton(ms=45000,workspaceId=null){
 if(!platform||readActive(workspaceId)?.id!==id||waiting)throw Error('本会话未连接、已在等待或另一平台已接管。请先完成 eda_connection。');
 waiting=true;
 return new Promise((resolve,reject)=>{
  const pipe=randomUUID(),until=Date.now()+ms;
  let closed=false;
  const server=createServer(socket=>{
   let body='';socket.setEncoding('utf8');socket.setTimeout(3000,()=>socket.destroy());socket.on('error',()=>{});
   socket.on('data',chunk=>{
    body+=chunk;if(body.length>130000){socket.destroy();return}
    if(!body.endsWith('\n'))return;
    try{
     const job=JSON.parse(body);
     if(!closed&&Date.now()<until&&job.id===id&&(!workspaceId||job.workspaceId===workspaceId)&&readActive(workspaceId)?.pipe===pipe&&['check','continue'].includes(job.mode)&&typeof job.prompt==='string'){
       socket.end('accepted\n');finish(null,{mode:job.mode,prompt:job.prompt,target:job.target});return;
     }
    }catch{}
    socket.destroy();
   });
  });
  const timer=setTimeout(()=>finish(null,{timeout:true}),ms);
  function finish(error,result){
    if(closed)return;
    closed=true;clearTimeout(timer);waiting=false;server.close();
    if(readActive(workspaceId)?.pipe===pipe)bindClient(true,workspaceId);
    if(error)reject(error);else resolve(result);
  }
  server.on('error',e=>finish(e));
  server.listen(address(pipe),()=>{
    if(readActive(workspaceId)?.id!==id)return finish(Error('已切换连接平台'));
    try{put({id,pid:process.pid,at:Date.now(),platform,pipe,until,workspaceId},workspaceId)}catch(e){finish(e)}
  });
 });
}
export async function dispatch(active,prompt,target){
 if(!active?.listening||readActive(active.workspaceId)?.pipe!==active.pipe)throw Error('原会话等待已结束，请重新发起。');
 await new Promise((resolve,reject)=>{
  const s=createConnection(address(active.pipe));
  s.setTimeout(4000,()=>s.destroy());s.setEncoding('utf8');
  s.on('connect',()=>s.write(JSON.stringify({id:active.id,workspaceId:active.workspaceId,mode:target?'continue':'check',prompt,target})+'\n'));
  let answer='';s.on('data',d=>answer+=d);s.on('error',()=>{});
  s.on('close',()=>answer==='accepted\n'?resolve():reject(Error('未确认原会话是否收到请求，请先核对原平台，未自动重发。')));
 });
 return active.label+' 原会话已接收请求，请在该对话查看结果。此提示只表示送达。';
}
