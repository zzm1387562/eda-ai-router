import {scope} from './scope760.mjs';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {chosen,identify} from '../../ports76.mjs';
const WebSocket=createRequire(import.meta.url)('../../extension/node_modules/ws');
export function createClient(timeoutMs=60000,repair=null,verifiedPort=null){
 let opening,connection,closed=false;
 const pending=new Map();
 async function open(){
  let port=verifiedPort||chosen('hub');
  if(!verifiedPort&&await identify('hub',port)!=='ready'){
   if(!repair)throw Error('本机中枢暂不可用');
   port=(await repair()).port;
  }
  if(closed)throw Error('客户端已关闭');
  const socket=new WebSocket('ws://127.0.0.1:'+port,{handshakeTimeout:2400});
  connection=socket;
  return new Promise((resolve,reject)=>{
   const fail=e=>{
    if(connection===socket)connection=null;
    reject(e);for(const item of pending.values())if(item.socket===socket)item.finish(e);
   };
   socket.on('error',e=>fail(Error('本机连接失败 '+(e.code||'断开')+'，操作若已发出须先回读')));
   socket.once('close',()=>fail(Error('中枢连接中断，操作结果待回读')));
   socket.on('message',raw=>{
    let m;try{m=JSON.parse(raw.toString())}catch{return}
    const q=pending.get(m?.id);
    if(q?.socket===socket&&m.type==='command-result')q.finish(m.ok?null:Error(String(m.data)),m.data);
   });
   socket.once('open',()=>{
    if(closed){socket.close();return}
    socket.send(JSON.stringify({type:'identify',role:'cli'}),e=>e?fail(e):resolve(socket));
   });
  });
 }
 function connect(){
  if(closed)throw Error('客户端已关闭');
  if(opening)return opening;
  if(connection?.readyState===1)return Promise.resolve(connection);
  opening=open().finally(()=>{opening=null});
  return opening;
 }
 async function once(name,args,timeout){
  const socket=await connect(),id=randomUUID();
  const current=scope();
   const lane=current?{id:current.row.id,ticket:current.ticket}:undefined;
   const message=JSON.stringify({type:'command',id,name,args,lane});
  return new Promise((resolve,reject)=>{
   function finish(err,data){
    clearTimeout(timer);if(!pending.delete(id))return;
    if(err)reject(err);else resolve(data);
   }
   const timer=setTimeout(()=>finish(Error('命令超时 '+name+'，先核对已写入内容')),timeout);
   pending.set(id,{socket,finish});
   try{socket.send(message,e=>{if(e)finish(e)})}catch(e){finish(e)}
  });
 }
 async function call(name,args={},override){
  const timeout=override??timeoutMs;
  if(name!=='ping'||!repair)return once(name,args,timeout);
  const end=Date.now()+Math.min(25500,timeout);
  let last;
  for(let i=0;!closed&&i<23&&Date.now()<end;i++){
   try{return await once(name,args,Math.max(200,Math.min(3500,end-Date.now())))}
   catch(e){
    last=e;
    if(!/中枢|断开|连接失败|未连接|超时|ECONNREFUSED|正在退避|连接中断/.test(e.message))throw e;
    const ms=Math.min(1700,240*2**Math.min(3,i))+Math.floor(Math.random()*140);
    if(Date.now()+ms>=end)break;
    await delay(ms);
   }
  }
  throw last||Error('连接尚未恢复');
 }
 return {call,invoke:(path,args=[],limit)=>call('call',{path,args},limit),close(){closed=true;connection?.close()}};
}
