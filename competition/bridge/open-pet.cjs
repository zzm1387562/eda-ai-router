// 打开桌宠 / 确保桌宠与看门狗存在。不再无差别结束所有桌宠进程。
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const root=__dirname;
const base=path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'eda-ai-router');
const state=path.join(base,'pet-0762');
const aliveFile=path.join(state,'alive');
const env={...process.env};
delete env.NODE_OPTIONS;
delete env.ELECTRON_RUN_AS_NODE;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function pidAlive(pid){try{if(!Number.isInteger(pid)||pid<=0)return false;process.kill(pid,0);return true}catch{return false}}
function petStatus(){
 try{
  const st=fs.statSync(aliveFile);
  const raw=fs.readFileSync(aliveFile,'utf8').trim();
  const pid=parseInt(raw,10);
  const age=Date.now()-st.mtimeMs;
  if(age>7000)return {healthy:false,age,pid:Number.isInteger(pid)?pid:null,reason:'stale'};
  if(Number.isInteger(pid)&&pid>1500&&!pidAlive(pid))return {healthy:false,age,pid,reason:'pid-dead'};
  return {healthy:true,age,pid:Number.isInteger(pid)?pid:null};
 }catch{return {healthy:false,age:-1,pid:null,reason:'missing'};}
}
function writeUtf16(file,body){
 const encoded=Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(body,'utf16le')]);
 const tmp=file+'.'+process.pid+'.tmp';
 fs.writeFileSync(tmp,encoded);
 try{fs.renameSync(tmp,file)}catch{try{fs.copyFileSync(tmp,file)}finally{try{fs.unlinkSync(tmp)}catch{}}}
}
function registerWatchTask(rootDir){
 try{
  const wscript=path.join(process.env.windir||process.env.SystemRoot||'C:\\Windows','System32','wscript.exe');
  const vbs=path.join(rootDir,'watch-pet.vbs');
  if(!fs.existsSync(wscript)||!fs.existsSync(vbs))return false;
  const q=s=>"'"+String(s).replace(/'/g,"''")+"'";
  const ps="$ErrorActionPreference='Stop'; $a=New-ScheduledTaskAction -Execute "+q(wscript)+" -Argument "+q('"'+vbs+'"')+"; $t=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1); $s=New-ScheduledTaskSettingsSet -Hidden -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries; Register-ScheduledTask -TaskName 'AI-Router-Pet-Watch' -Action $a -Trigger $t -Settings $s -Force | Out-Null";
  const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',ps],{windowsHide:true,timeout:20000});
  return r.status===0;
 }catch{return false;}
}
function registerAutostart(petExe){
 try{
  const dir=path.join(process.env.APPDATA||path.join(os.homedir(),'AppData','Roaming'),'Microsoft','Windows','Start Menu','Programs','Startup');
  fs.mkdirSync(dir,{recursive:true});
  const hub=path.join(dir,'AI-Router-Hub.vbs');
  const arg='"'+petExe+'" --service';
  writeUtf16(hub,'Set sh = CreateObject("WScript.Shell")\r\nsh.Run "'+arg.replace(/"/g,'""')+'", 0, False\r\n');
  const rootDir=path.resolve(path.dirname(petExe),'..');
  const watchScript=path.join(rootDir,'watch-pet.vbs');
  if(fs.existsSync(watchScript)){
   const watch=path.join(dir,'AI-Router-Watch.vbs');
   writeUtf16(watch,'Set sh = CreateObject("WScript.Shell")\r\nsh.Run "wscript.exe ""'+watchScript+'""", 0, False\r\n');
   if(!process.env.EDA_ROUTER_NO_TASK)registerWatchTask(rootDir);
  }
  return true;
 }catch{return false;}
}
function resolveRuntime(){
 let runtimeRoot=root;
 const installer=path.join(root,'..','install.cjs');
 if(fs.existsSync(installer)){
  try{
   const inst=require(installer);
   if(typeof inst.installPayload!=='function')throw Error('缺少部署入口');
   console.log('首次启动：正在核对并部署本机组件（0.88.1）…');
   const payload=inst.installPayload();
   runtimeRoot=path.dirname(payload.args[0]);
  }catch(e){throw Error('部署本机组件失败：'+e.message+'。请完整解压安装包后重试。');}
 }
 return runtimeRoot;
}
function ensureHubSync(runtimeRoot){
 try{
  const script=path.join(runtimeRoot,'start-mcp.mjs');
  if(!fs.existsSync(script))return false;
  spawnSync(process.execPath,[script,'--pet-hub'],{cwd:runtimeRoot,windowsHide:true,timeout:20000,env});
  return true;
 }catch{return false;}
}
function startWatcher(rootDir){
 try{
  const lock=path.join(state,'watch.pid');
  let pid=0;try{pid=parseInt(fs.readFileSync(lock,'utf8').trim(),10)}catch{}
  if(pidAlive(pid))return {started:false,pid};
  const script=path.join(rootDir,'watch-pet.cjs');
  if(!fs.existsSync(script))return {started:false};
  const child=spawn(process.execPath,[script,'--watch'],{cwd:rootDir,detached:process.platform!=='win32',stdio:'ignore',windowsHide:true,env});
  child.on('error',()=>{});
  child.unref();
  return {started:true,pid:child.pid};
 }catch{return {started:false};}
}
function ensurePet(petExe,show){
 if(show){fs.mkdirSync(state,{recursive:true});try{fs.unlinkSync(path.join(state,'off'))}catch{}fs.writeFileSync(path.join(state,'show-pet'),'show')}
 const st=petStatus();
 if(st.healthy){
  if(show){
   try{fs.unlinkSync(path.join(state,'off'));}catch{}
   try{fs.writeFileSync(path.join(state,'show-pet'),'show');}catch{}
  }
  return {started:false,pid:st.pid};
 }
 fs.mkdirSync(state,{recursive:true});
 const child=spawn(petExe,['--service'],{cwd:path.dirname(petExe),detached:true,stdio:'ignore',windowsHide:false,env});
 child.on('error',()=>{});
 child.unref();
 return {started:true,pid:child.pid};
}
if(process.argv[2]==='--keep'){
 process.exit(0);
}else{
 (async()=>{
  const ensure=process.argv.includes('--ensure');
  try{
   const runtimeRoot=resolveRuntime();
   const petExe=path.join(runtimeRoot,'pet','RouterPet.exe');
   if(!fs.existsSync(petExe))throw Error('缺少 '+petExe+'，请完整解压同版安装包。');
   registerAutostart(petExe);
   startWatcher(runtimeRoot);
   ensurePet(petExe,!ensure);
   ensureHubSync(runtimeRoot);
   if(!ensure){
    let ok=false;
    for(let i=0;i<40;i++){
     await sleep(150);
     if(petStatus().healthy){ok=true;break;}
    }
    if(!ok)throw Error('桌宠服务未启动。请完整解压 0.88.1 安装包后重试。');
    console.log('桌宠服务已启动并绑定嘉立创 EDA：打开 EDA 即自动显示，最小化随窗口隐藏；后台看门狗已登记。');
   }
  }catch(e){console.error('打开桌宠失败：'+e.message);process.exitCode=1;}
 })();
}
