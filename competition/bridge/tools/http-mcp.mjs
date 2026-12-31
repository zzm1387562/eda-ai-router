import {instance,serveProbe} from '../ports76.mjs';
import {observe,log,detail} from '../diag74.mjs';
import {watch} from '../super74.mjs';
observe();
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {origin} from './lib/plugin.mjs';
const port=instance('http'), host='127.0.0.1:'+port;
const secret=readFileSync(join(process.env.LOCALAPPDATA,'eda-ai-router','mcp-token'),'utf8').trim();
if(!/^[a-f0-9]{64}$/.test(secret))throw Error('连接器凭据无效');
const sessions=new Map();
function session(workbuddy){
 const id=randomUUID(),pending=new Map(),child=spawn(process.execPath,[fileURLToPath(new URL('./eda-mcp.mjs',import.meta.url)),...(workbuddy?['--pet-client=workbuddy']:[])],{stdio:['pipe','pipe','ignore'],windowsHide:true});
 const s={child,pending,last:Date.now(),send(msg){
  this.last=Date.now();
  if(msg.id===undefined){child.stdin.write(JSON.stringify(msg)+'\n');return;}
  if(pending.has(msg.id))throw Error('重复的请求编号');
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{child.kill();reject(Error('请求超时，请重新连接并核对设计状态'));},180000);
   pending.set(msg.id,{resolve,reject,timer});child.stdin.write(JSON.stringify(msg)+'\n');
  });
 }};
 sessions.set(id,s);
 createInterface({input:child.stdout}).on('line',line=>{let msg;try{msg=JSON.parse(line);}catch{return;}const p=pending.get(msg.id);if(p){clearTimeout(p.timer);pending.delete(msg.id);p.resolve(msg);}});
 function close(){sessions.delete(id);for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('连接器已退出'));}pending.clear();}
 log('session-start',{child:child.pid});
 child.on('error',e=>{log('session-error',detail(e));close()});child.on('exit',(code,signal)=>{log('session-exit',{child:child.pid,code,signal});close()});child.stdin.on('error',()=>child.kill());child.stdout.on('error',()=>child.kill());
 return [id,s];
}
function dropSession(id,s){
 try{s.child.kill()}catch{}
 sessions.delete(id);
 for(const p of s.pending.values()){clearTimeout(p.timer);try{p.reject(Error('连接器会话已清理，请重新开会话'))}catch{}}
 s.pending.clear();
}
function pruneSessions(){
 const now=Date.now();
 for(const [id,s] of [...sessions])if(s.child.exitCode!==null||(!s.pending.size&&now-s.last>30*60*1000))dropSession(id,s);
}
setInterval(pruneSessions,60000).unref();
const server=createServer(async(req,res)=>{
 if(serveProbe('http',port,req,res))return;
 const end=(code,msg)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(msg?JSON.stringify(msg):undefined);};
 if(req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)){end(403);return;}
 const workbuddy=req.url==='/mcp/'+secret+'/workbuddy';
 if(!workbuddy&&req.url!=='/mcp/'+secret){end(404);return;}
 if(req.method==='GET'){res.setHeader('X-EDA-Policy',origin.policyId);res.setHeader('Allow','POST, DELETE');end(405);return;}
 let id=req.headers['mcp-session-id'],s=sessions.get(id);
 if(req.method==='DELETE'){if(!s){end(404);return;}dropSession(id,s);end(200);return;}
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json'){end(415);return;}
 try{
  let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>2e6){end(413);return;}}
  const msg=JSON.parse(body);if(msg?.jsonrpc!=='2.0'||typeof msg.method!=='string'){end(400);return;}
  if(msg.method==='initialize'&&!id&&msg.id!=null){
   pruneSessions();
   if(sessions.size>=32){end(429,{error:'会话过多，请关闭旧会话后重试'});return;}
   [id,s]=session(workbuddy);res.setHeader('Mcp-Session-Id',id);
  }else if(!s){end(id?404:400);return;}
  const reply=await s.send(msg);
  if(msg.method==='initialize'&&reply?.result)reply.result.protocolVersion='2025-03-26';
  end(reply?200:202,reply);
 }catch{end(400,{error:'请求失败，请核对连接器状态'});}
});
server.on('error',e=>{log('http-error',detail(e));process.exitCode=1;server.close()});
server.listen({port,host:'127.0.0.1',exclusive:true},()=>{if(process.env.EDA_MANAGED_HTTP==='74')watch(false)});

