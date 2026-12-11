import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const port=49635, host='127.0.0.1:'+port;
const secret=readFileSync(join(process.env.LOCALAPPDATA,'eda-ai-router','mcp-token'),'utf8').trim();
if(!/^[a-f0-9]{64}$/.test(secret))throw Error('连接器凭据无效');
const sessions=new Map();
function session(){
 const id=randomUUID(),pending=new Map(),child=spawn(process.execPath,[fileURLToPath(new URL('./eda-mcp.mjs',import.meta.url))],{stdio:['pipe','pipe','ignore'],windowsHide:true});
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
 child.on('error',close);child.on('exit',close);child.stdin.on('error',()=>child.kill());
 return [id,s];
}
setInterval(()=>{for(const s of sessions.values())if(!s.pending.size&&Date.now()-s.last>8*3600000)s.child.kill();},60000).unref();
const server=createServer(async(req,res)=>{
 const end=(code,msg)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(msg?JSON.stringify(msg):undefined);};
 if(req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)){end(403);return;}
 if(req.url!=='/mcp/'+secret){end(404);return;}
 if(req.method==='GET'){res.setHeader('Allow','POST, DELETE');end(405);return;}
 let id=req.headers['mcp-session-id'],s=sessions.get(id);
 if(req.method==='DELETE'){if(!s){end(404);return;}s.child.kill();end(200);return;}
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json'){end(415);return;}
 try{
  let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>2e6){end(413);return;}}
  const msg=JSON.parse(body);if(msg?.jsonrpc!=='2.0'||typeof msg.method!=='string'){end(400);return;}
  if(msg.method==='initialize'&&!id&&msg.id!=null){
   if(sessions.size>=24){end(429);return;}
   [id,s]=session();res.setHeader('Mcp-Session-Id',id);
  }else if(!s){end(id?404:400);return;}
  const reply=await s.send(msg);
  if(msg.method==='initialize'&&reply?.result)reply.result.protocolVersion='2025-03-26';
  end(reply?200:202,reply);
 }catch{end(400,{error:'请求失败，请核对连接器状态'});}
});
server.listen(port,'127.0.0.1');

