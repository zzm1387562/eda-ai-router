import {verifyRoute} from './lib/store760.mjs';
import {petLink,petLost,petPreference} from './lib/pet.mjs';
import {createServer} from 'node:http';
import {policyId} from './lib/plugin.mjs';
import {instance,chosen,serveProbe,identify} from '../ports76.mjs';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {observe,log,detail} from '../diag74.mjs';
observe();
const {WebSocketServer}=createRequire(import.meta.url)('../extension/node_modules/ws');
const port=instance('hub');
let settings=0;
async function refresh(){const p=chosen('settings');settings=await identify('settings',p)==='ready'?p:0}
void refresh().catch(()=>{});setInterval(()=>{void refresh().catch(()=>{settings=0})},2800).unref();
const serviceInfo=()=>({type:'service-info',build:policyId,port,settings});
const server=createServer((req,res)=>{if(!serveProbe('hub',port,req,res))res.writeHead(404).end()});
server.headersTimeout=8000;server.requestTimeout=12000;
const wss=new WebSocketServer({server,verifyClient:({origin})=>!origin||/^(?:null|(?:https?:\/\/(?:[a-z0-9-]+\.)*(?:lceda\.cn|easyeda\.com)|file:\/\/))$/i.test(origin)});
const windows=new Map();
let lastDisconnect=null;
const healthy=s=>s?.readyState===1 && Date.now()-s.lastBeat<26000;
const stamp=s=>({instance:s?.instance||'',active:windows.get(s?.instance)===s});
const routes=new Map();
wss.on('listening',()=>log('listening',{port}));
wss.on('error',e=>{log('server-error',detail(e));process.exitCode=['EADDRINUSE','EACCES'].includes(e.code)?98:1;for(const c of wss.clients)c.terminate();wss.close();if(server.listening)server.close()});
function send(s,p){
 if(s?.readyState!==1)return false;
 try{s.send(JSON.stringify(p),err=>{if(err)s.terminate()});return true}catch{s.terminate();return false}
}
function finish(id,response){
 const r=routes.get(id);if(!r)return;
 routes.delete(id);clearTimeout(r.timer);
 if(r.resolve){r.resolve(response.ok?response.data:null);return}
 send(r.client,{...response,type:'command-result',id:r.original});
}
function lost(s){
 if(windows.get(s.instance)===s){
  windows.delete(s.instance);if(!windows.size)petLost();
 }
 for(const [id,r] of routes)if(r.client===s||r.extension===s)finish(id,{ok:false,data:'连接中断，写入结果未知，先回读，禁止重发'});
}
function beat(s){
 s.lastBeat=Date.now();
 if(!s.lastLog||s.lastBeat-s.lastLog>60000){s.lastLog=s.lastBeat;log('extension-heartbeat',{lastBeat:s.lastBeat,...stamp(s)})}
}
const interval=setInterval(()=>{
 let petSent=false;
 for(const ext of windows.values()){
  if(ext.readyState!==1)continue;
  const age=Date.now()-ext.lastBeat;
  if(age>26000&&(Date.now()-ext.transportAt>25000||age>95000)){
   log('extension-timeout',{...stamp(ext),lastBeat:ext.lastBeat,transportAt:ext.transportAt});
   lost(ext);ext.terminate();continue;
  }
  if(ext.pet&&healthy(ext)){
   const status=petSent?'attached':petLink('attach');petSent=true;
   send(ext,{type:'pet-info',status,enabled:petPreference()});
  }
  try{ext.ping(err=>{if(err)ext.terminate()})}catch{ext.terminate()}
  send(ext,serviceInfo());send(ext,{type:'ping'});
 }
},5000);interval.unref();
function windowInfo(ext){
 return new Promise(resolve=>{
  const id=randomUUID(),timer=setTimeout(()=>finish(id,{ok:false}),3000);
  routes.set(id,{timer,resolve,extension:ext});
  if(!healthy(ext)||!send(ext,{type:'command',id,name:'window-info760',args:{}}))finish(id,{ok:false});
 }).then(value=>({windowId:ext.instance,online:!!value&&value.instance===ext.instance,projectUuid:value?.project||null,title:value?.title||''}));
}
wss.on('connection',s=>{
 const deadline=setTimeout(()=>{if(!s.role)s.terminate()},6000);
 s.on('pong',()=>{if(windows.get(s.instance)===s)s.transportAt=Date.now()});
 s.on('error',e=>{log('socket-error',{peer:s.role,...detail(e)});lost(s);s.terminate()});
 s.on('close',(code,reason)=>{
  clearTimeout(deadline);
  const msg=reason.toString(),why=/^retry:[a-z-]+$/.test(msg)?msg.slice(0,54):'';
  if(windows.get(s.instance)===s)lastDisconnect={at:Date.now(),code,reason:why,lastBeat:s.lastBeat};
  if(s.role==='extension'||code!==1000&&code!==1005)log('socket-close',{peer:s.role,code,reason:why,...stamp(s)});
  lost(s);
 });
 s.on('message',raw=>{
  let m;try{m=JSON.parse(raw.toString())}catch{return}
  if(!m||typeof m!=='object')return;
  if(m.type==='identify'&&!s.role){
   if(!['cli','extension'].includes(m.role))return;
   s.role=m.role;clearTimeout(deadline);
   if(s.role==='extension'){
    s.instance=typeof m.instance==='string'&&/^[a-z0-9-]{3,40}$/.test(m.instance)?m.instance:'';
    send(s,serviceInfo());
    if(m.build!==policyId||!s.instance){s.close(1000,'build mismatch');return}
    const prior=windows.get(s.instance);
    if(prior&&prior.readyState===1){
     send(s,{type:'hub-busy'});s.close(1000,'other instance active');return;
    }
    if(prior)lost(prior);
    windows.set(s.instance,s);s.transportAt=Date.now();beat(s);
    log('extension-attached',{...stamp(s),port,reconnect:Number(m.reconnect)||0});
    send(s,{type:'hub-ready',role:'extension'});
   }
   return;
  }
  if(windows.get(s.instance)===s){
   if(m.type==='pet-state'&&['show','attach','settings'].includes(m.request)){
    s.pet=true;const status=petLink(m.request,m.preference);
    send(s,{type:'pet-info',status,enabled:petPreference()});
    if(status==='missing'&&!s.petUpdate)s.petUpdate=setTimeout(()=>{
      s.petUpdate=null;
      if(windows.get(s.instance)===s&&healthy(s))send(s,{type:'pet-info',status:petLink('attach'),enabled:petPreference()});
    },950);
    return;
   }
   if(m.type==='pong'||m.type==='heartbeat'){
    beat(s);if(m.type==='heartbeat')send(s,{type:'heartbeat-ok'});
   }else if(m.type==='command-result'&&routes.get(m.id)?.extension===s){beat(s);finish(m.id,m)}
   return;
  }
  if(s.role!=='cli'||m.type!=='command')return;
  const back=(ok,data)=>send(s,{type:'command-result',id:m.id,ok,data});
  const live=[...windows.values()],first=live.find(healthy);
  if(m.name==='hub-health'){
   back(true,{protocol:74,pid:process.pid,attached:!!first,lastBeat:first?.lastBeat||0,inFlight:routes.size,port,lastDisconnect,transportAt:first?.transportAt||0,windows:live.length});return;
  }
  if(m.name==='workspace-windows'){
   Promise.all(live.map(windowInfo)).then(rows=>back(true,rows),()=>back(false,'无法读取窗口列表'));return;
  }
  let target;
  try{target=verifyRoute(m.lane,m.name,m.args||{})}catch(e){back(false,e.message);return}
  if(!target&&live.length>1&&!['ping','advisor-status','api-list'].includes(m.name)){
   back(false,'检测到多个 EDA 窗口。用 eda_workspace 指定目标，禁止猜测窗口');return;
  }
  const ext=target?windows.get(target.instance):first||live[0];
  if(ext?.readyState===1&&!healthy(ext)){
   send(ext,{type:'ping'});back(false,'扩展尚未连接就绪，正在等待应用心跳，本次未转发');return;
  }
  if(ext?.readyState!==1){back(false,target?'原窗口未连接。保留工程并核实后 recover，禁止换窗重试':'中枢在线，扩展尚未连接。等待扩展自动重连或在 EDA 中启用同包扩展');return}
  const id=randomUUID();
  const timer=setTimeout(()=>finish(id,{ok:false,data:'扩展响应超时，先回读，不得重发写入'}),180000);
  routes.set(id,{timer,original:m.id,client:s,extension:ext});
  if(!send(ext,{type:'command',name:m.name,args:m.args,id,target}))finish(id,{ok:false,data:'连接中断，请先回读'}); 
 });
});

server.listen({port,host:'127.0.0.1',exclusive:true});
if(process.env.EDA_MANAGED_HTTP==='74'){
 const monitor=setInterval(()=>{
  if([...windows.values()].some(healthy)){
   void import('../super74.mjs').then(m=>m.checkAll(true)).catch(e=>log('peer-check-failed',detail(e)));
  }
 },9300);
 monitor.unref();
}
