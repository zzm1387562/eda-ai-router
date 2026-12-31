// 桌宠与中枢看门狗：桌宠心跳超时或中枢端口不在时自动拉起，只补缺失，不结束健康进程。
const fs=require('node:fs');
const os=require('node:os');

const path=require('node:path');
const {spawn}=require('node:child_process');
const root=__dirname;
const VERSION='0.88.1';
const petExe=path.join(root,'pet','RouterPet.exe');
const nodeExe=path.join(root,'runtime','node.exe');
const startScript=path.join(root,'start-mcp.mjs');
const base=path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'eda-ai-router');
const state=path.join(base,'pet-0762');
const aliveFile=path.join(state,'alive');
const logFile=path.join(state,'watch.log');
const lockFile=path.join(state,'watch.pid');
const env={...process.env};
delete env.NODE_OPTIONS;
delete env.ELECTRON_RUN_AS_NODE;
function log(msg){
 try{
  fs.mkdirSync(state,{recursive:true});
  try{if(fs.statSync(logFile).size>131072)fs.writeFileSync(logFile,'');}catch{}
  const d=new Date();
  const t=[d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':');
  fs.appendFileSync(logFile,t+' '+msg+'\n');
 }catch{}
}
function pidAlive(pid){try{if(!Number.isInteger(pid)||pid<=0)return false;process.kill(pid,0);return true}catch{return false}}
function petStatus(){
 try{
  const st=fs.statSync(aliveFile);
  const raw=fs.readFileSync(aliveFile,'utf8').trim();
  const pid=parseInt(raw,10);
  const age=Date.now()-st.mtimeMs;
  if(age>7000)return {ok:false,reason:'stale',age,pid:Number.isInteger(pid)?pid:null};
  if(Number.isInteger(pid)&&pid>1500&&!pidAlive(pid))return {ok:false,reason:'pid-dead',age,pid};
  return {ok:true,age,pid:Number.isInteger(pid)?pid:null};
 }catch{return {ok:false,reason:'missing',age:-1,pid:null};}
}
function readPorts(){
 const dir=path.join(base,'local',VERSION);
 const read=(name,fallback)=>{try{const v=parseInt(fs.readFileSync(path.join(dir,name),'utf8').trim(),10);return Number.isFinite(v)&&v>1024&&v<65536?v:fallback}catch{return fallback}};
 return {hub:read('hub.port',43256),settings:read('settings.port',43257),http:read('http.port',43255)};
}
function retired(){try{const v=fs.readFileSync(path.join(base,'active-pet-version'),'utf8').trim();return /^0\.\d+\.\d+$/.test(v)&&(Number(v.split('.')[1])>76||Number(v.split('.')[1])===76&&Number(v.split('.')[2])>2)}catch{return false}}
function ensurePet(){
 if(retired())return {launched:false,reason:'newer-version'};
 const st=petStatus();
 if(st.ok)return {launched:false,reason:'alive',pid:st.pid};
 if(fs.existsSync(path.join(state,'off')))return {launched:false,reason:'hidden-off'};
 if(!fs.existsSync(petExe)){log('missing pet exe '+petExe);return {launched:false,reason:'missing-exe'};}
 if(process.env.EDA_WATCH_DRY==='1'){log('pet-launch-dry reason='+st.reason);return {launched:true,dry:true,reason:st.reason};}
 try{
  const child=spawn(petExe,['--service'],{cwd:path.dirname(petExe),detached:true,stdio:'ignore',windowsHide:false,env});
  child.on('error',e=>log('pet spawn error '+e.message));
  child.unref();
  log('pet-launch pid='+child.pid+' reason='+st.reason);
  return {launched:true,pid:child.pid,reason:st.reason};
 }catch(e){log('pet-launch failed '+e.message);return {launched:false,reason:'error',error:e.message};}
}
let lastHubAttempt=0;
async function ensureHub(force=false){
 const ports=readPorts();
 const api=await import('./ports76.mjs');
 const open=await Promise.all(['hub','settings','http'].map(async role=>{try{return (await api.identify(role,ports[role]))==='ready'}catch{return false}}));
 if(open.every(Boolean))return {ok:true,ports};
 if(!force&&Date.now()-lastHubAttempt<9000)return {ok:false,throttled:true,ports,open};
 lastHubAttempt=Date.now();
 if(!fs.existsSync(nodeExe)||!fs.existsSync(startScript)){log('missing hub files');return {ok:false,reason:'missing-files'};}
 if(process.env.EDA_WATCH_DRY==='1'){log('hub-launch-dry open='+JSON.stringify(open)+' ports='+JSON.stringify(ports));return {ok:false,dry:true,ports,open};}
 try{
  // Reuse the running watchdog. No periodic console process just to check local services.
  const {checkAll}=await import('./super74.mjs');
  const status=await checkAll();
  if(status.some(x=>x.status==='rejected'))log('hub-launch partial open='+JSON.stringify(open));
  return {ok:status.every(x=>x.status==='fulfilled'),launched:true,ports,open};
 }catch(e){log('hub-launch failed '+e.message);}
 return {ok:false,launched:true,ports,open};
}
function acquireLock(){
 try{
  fs.mkdirSync(state,{recursive:true});
  try{const old=parseInt(fs.readFileSync(lockFile,'utf8').trim(),10);if(old!==process.pid&&pidAlive(old))return false;}catch{}
  fs.writeFileSync(lockFile,String(process.pid));
  return true;
 }catch{return false;}
}
function releaseLock(){
 try{if(parseInt(fs.readFileSync(lockFile,'utf8').trim(),10)===process.pid)fs.unlinkSync(lockFile);}catch{}
}
async function watch(){
 if(!acquireLock()){log('watch already running');return;}
 log('watch-start pid='+process.pid+' root='+root);
 let stopping=false;
 const stop=()=>{if(stopping)return;stopping=true;releaseLock();log('watch-stop pid='+process.pid);process.exit(0);};
 for(const sig of ['SIGINT','SIGTERM','SIGBREAK']){try{process.on(sig,stop);}catch{}}
 process.on('uncaughtException',e=>log('watch-uncaught '+e.message));
 process.on('unhandledRejection',e=>log('watch-rejection '+String(e)));
 let misses=0;
 while(!stopping){
  if(retired())return stop();
  try{const legacyActive=['36','37','38','39','40','41','42','43','44'].some(n=>{try{return Date.now()-fs.statSync(path.join(base,'pet-075'+n,'alive')).mtimeMs<6500}catch{return false}});
   const pending=legacyActive&&!fs.existsSync(path.join(state,'attached'))&&!fs.existsSync(path.join(state,'activated'));
   const r=pending?{launched:false}:ensurePet();misses=r.launched?Math.min(5,misses+1):0;await ensureHub();}catch(e){log('watch-err '+e.message);}
  await new Promise(r=>setTimeout(r,Math.min(45000,3000*2**misses)));
 }
}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args.includes('--watch'))watch();
 else if(args.includes('--status')){
  console.log(JSON.stringify({pet:petStatus(),ports:readPorts()}));
 }else{
  (async()=>{
   const r={pet:ensurePet(),hub:await ensureHub(true)};
   console.log(JSON.stringify(r));
  })();
 }
}
module.exports={petStatus,ensurePet,ensureHub,readPorts};
