const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync,spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const source=__dirname;
const release='0.88.1-contest.1';
const deploy=path.join(process.env.LOCALAPPDATA,'eda-ai-router','releases',release);
const expectedExtension='EEXT_HASH';
const entry='jlceda-competition';

const expectedFiles=/*MANIFEST*/{};
function checkBundle(root,installed){
 for(const [rel,sha] of Object.entries(expectedFiles)){
  const file=path.join(root,rel);
  if(installed&&!fs.existsSync(file)){
   const src=path.join(source,'bridge',rel);
   fs.mkdirSync(path.dirname(file),{recursive:true});
   try{fs.copyFileSync(src,file,fs.constants.COPYFILE_EXCL)}catch(e){if(e.code!=='EEXIST')throw e}
  }
  if(!fs.existsSync(file)||require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==sha)
   throw Error('连接器文件缺失或内容有变化，未覆盖原有文件。请核对 '+rel);
 }
}
function installPayload(){
 if(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(source,'AI布线助手.eext'))).digest('hex')!==expectedExtension)throw Error('扩展和安装器不匹配，请完整解压同一版本。');
 checkBundle(path.join(source,'bridge'),false);
 if(!fs.existsSync(deploy)){
  fs.mkdirSync(path.dirname(deploy),{recursive:true});
  const staging=fs.mkdtempSync(path.join(path.dirname(deploy),'.install-'));
  try {
   fs.cpSync(path.join(source,'bridge'),staging,{recursive:true});
   fs.copyFileSync(path.join(source,'AI布线助手.eext'),path.join(staging,'AI布线助手.eext'));
   checkBundle(staging,false);
   try{fs.renameSync(staging,deploy)}catch(e){if(!fs.existsSync(deploy))throw e}
  }catch(e){if(!fs.existsSync(deploy))throw e;}
  finally{if(fs.existsSync(staging))fs.rmSync(staging,{recursive:true,force:true});}
 }
 if(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(deploy,'AI布线助手.eext'))).digest('hex')!==expectedExtension)throw Error('已部署插件与安装包不符，请检查同版本文件。');
 checkBundle(deploy,true);
 return {command:path.join(deploy,'runtime','node.exe'),args:[path.join(deploy,'start-mcp.mjs')]};
}function cli(){
 const search=spawnSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
 ['-NoProfile','-NonInteractive','-Command',"[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.InstallLocation 'app\\resources\\codex.exe' }; (Get-Command codex.exe -CommandType Application -ErrorAction SilentlyContinue).Source"],
 {encoding:'utf8',windowsHide:true,timeout:20000});
 const list=[...(search.stdout||'').split(/\r?\n/),path.join(process.env.ProgramFiles,'WindowsApps','OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0','app','resources','codex.exe')];
 for(const x of list){
  const p=x.trim();
  if(!path.isAbsolute(p)||!fs.existsSync(p))continue;
  const res=spawnSync(p,['mcp','--help'],{encoding:'utf8',windowsHide:true,timeout:10000});
  if(res.status===0&&/mcp/i.test(res.stdout)&&/add/i.test(res.stdout))return p;
 }
 throw Error('未找到支持 MCP 的 Codex 命令行。请检查 Codex 桌面版是否已安装。');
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
function registerHubAutostart(server){
 try{
  const dir=path.join(process.env.APPDATA||path.join(os.homedir(),'AppData','Roaming'),'Microsoft','Windows','Start Menu','Programs','Startup');
  fs.mkdirSync(dir,{recursive:true});
  const rootDir=path.dirname(server.args[0]);
  const file=path.join(dir,'AI-Router-Hub.vbs');
  const pet=path.join(rootDir,'pet','RouterPet.exe');
  if(!fs.existsSync(pet))throw Error('缺少桌宠程序');
  const arg='"'+pet+'" --service';
  const body='Set sh = CreateObject("WScript.Shell")\r\nsh.Run "'+arg.replace(/"/g,'""')+'", 0, False\r\n';
  const encoded=Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(body,'utf16le')]);
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,encoded);
  try{fs.renameSync(tmp,file)}catch{try{fs.copyFileSync(tmp,file)}finally{try{fs.unlinkSync(tmp)}catch{}}}
  const watchScript=path.join(rootDir,'watch-pet.vbs');
  if(fs.existsSync(watchScript)){
   const watch=path.join(dir,'AI-Router-Watch.vbs');
   const wbody='Set sh = CreateObject("WScript.Shell")\r\nsh.Run "wscript.exe ""'+watchScript+'""", 0, False\r\n';
   const wenc=Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(wbody,'utf16le')]);
   const wtmp=watch+'.'+process.pid+'.tmp';
   fs.writeFileSync(wtmp,wenc);
   try{fs.renameSync(wtmp,watch)}catch{try{fs.copyFileSync(wtmp,watch)}finally{try{fs.unlinkSync(wtmp)}catch{}}}
   if(!process.env.EDA_ROUTER_NO_TASK)registerWatchTask(rootDir);
  }
 }catch{}
}
function main(){
 console.log('正在查找 Codex 并检查本地 MCP 配置…');
 const exe=cli();
 function run(...a){
  const r=spawnSync(exe,['mcp',...a],{encoding:'utf8',windowsHide:true,timeout:25000,maxBuffer:4194304});
  if(r.status!==0)throw Error('Codex MCP '+a[0]+' 命令执行失败，请检查 Codex 设置和配置文件权限。');
  return r.stdout;
 }
 const list=JSON.parse(run('list','--json'));
 if(!Array.isArray(list))throw Error('无法确认已有配置，停止注册。');
 const server=installPayload();
 console.log("已部署 "+release+"，正在核实 Codex 注册路径。");
 
 for(const f of [server.command,...server.args])if(!fs.existsSync(f))throw Error('缺少连接器文件，请完整解压后重试。');
 function verify(){
  const d=JSON.parse(run('get',entry,'--json'));
  const transport=d.transport||d;
  const norm=v=>path.normalize(String(v||'')).toLowerCase();
  if(norm(transport.command)!==norm(server.command)||transport.args?.length!==1||norm(transport.args[0])!==norm(server.args[0]))throw Error('已有同名连接器使用其他路径，已保留原配置。请在 Codex 设置的 MCP 服务器中核对 jlceda-competition。');
  if(d.enabled===false)throw Error('已注册但未启用，请在 Codex 的 MCP 服务器设置中启用 jlceda-competition。');
 }
 if(!list.some(v=>v.name===entry))run('add',entry,'--',server.command,...server.args);
 else{
  const d=JSON.parse(run('get',entry,'--json')),t=d.transport||d;
  const known=['0.88.0-codex-pet.1','0.87.0-codex-pet.1','0.86.0-codex-pet.1','0.85.0-codex-pet.1','0.77.0-codex-pet.1','0.76.4-codex-pet.1','0.76.3-codex-pet.1','0.76.2-codex-pet.1','0.76.2-portable-pet.1','0.76.1-codex-pet.1','0.76.1-portable-pet.1','0.76.0-codex-pet.1','0.76.0-portable-pet.1','0.75.44-codex-pet.1','0.75.44-portable-pet.1','0.75.43-codex-pet.1','0.75.43-portable-pet.1','0.75.42-codex-pet.1','0.75.42-portable-pet.1','0.75.41-codex-pet.1','0.75.41-portable-pet.1','0.75.40-codex-pet.1','0.75.40-portable-pet.1','0.75.39-codex-pet.1','0.75.39-portable-pet.1','0.75.38-codex-pet.1','0.75.38-portable-pet.1','0.75.37-codex-pet.1','0.75.37-portable-pet.1','0.75.36-codex-pet.1','0.75.36-portable-pet.1','0.75.35-codex-pet.1','0.75.35-portable-pet.1','0.75.34-codex-pet.1','0.75.34-portable-pet.1','0.75.33-codex-pet.1','0.75.33-portable-pet.1','0.75.32-codex-pet.1','0.75.32-portable-pet.1','0.75.31-codex-pet.1','0.75.31-portable-pet.1','0.75.30-codex-pet.1','0.75.30-portable-pet.1','0.75.29-codex-pet.1','0.75.29-portable-pet.1','0.75.28-codex-pet.1','0.75.28-portable-pet.1','0.75.27-codex-pet.1','0.75.27-portable-pet.1','0.75.26-codex-pet.1','0.75.26-portable-pet.1','0.75.25-codex-pet.1','0.75.25-portable-pet.1','0.75.24-codex-pet.1','0.75.24-portable-pet.1','0.75.23-codex-pet.1','0.75.22-codex-pet.1','0.75.22-portable-pet.1','0.75.21-codex-pet.1','0.75.21-portable-pet.1','0.75.20-codex-pet.1','0.75.20-portable-pet.1','0.75.19-codex-pet.1','0.75.19-portable-pet.1','0.75.18-codex-pet.1','0.75.18-portable-pet.1','0.75.17-codex-pet.1','0.75.17-portable-pet.1','0.75.16-codex.1','0.75.16-portable.1','0.75.23-portable-pet.1','0.75.15-codex.1','0.75.15-portable.1','0.75.14-codex.1','0.75.14-portable.1','0.75.13-codex.1','0.75.13-portable.1','0.75.12-codex.1','0.75.12-portable.1','0.75.11-codex.1','0.75.11-portable.1','0.75.10-codex.1','0.75.10-portable.1','0.75.9-codex.1','0.75.9-portable.1','0.75.8-codex.1','0.75.8-portable.1','0.75.7-codex.1','0.75.7-portable.1','0.75.6-codex.1','0.75.6-portable.1','0.75.5-codex.1','0.75.5-portable.1','0.75.4-codex.1','0.75.4-portable.1','0.75.3-codex.1','0.75.3-portable.1','0.75.2-codex.1','0.75.2-portable.1','0.75.1-codex.1','0.75.1-portable.1','0.75.0-codex.1','0.75.0-portable.1','0.74.1-codex.1','0.74.1-portable.1','0.74.0-codex.1','0.74.0-portable.1','0.73.0-codex.1','0.73.0-portable.1'].some(n=>{
   const prev=path.join(path.dirname(deploy),n);
   return t.command===path.join(prev,'runtime','node.exe')&&t.args?.length===1&&t.args[0]===path.join(prev,'start-mcp.mjs');
  });
  if(known&&d.enabled!==false&&!t.cwd&&!Object.keys(t.env||{}).length&&!t.env_vars?.length&&!d.enabled_tools&&!d.disabled_tools&&!d.tool_timeout_sec&&!d.startup_timeout_sec){
   console.log('升级已有标准连接器…');
   run('add',entry,'--',server.command,...server.args);
  }
 }
 verify();
 registerHubAutostart(server);
 try{const dir=path.dirname(server.args[0]);const env={...process.env};delete env.NODE_OPTIONS;delete env.ELECTRON_RUN_AS_NODE;spawnSync(server.command,[path.join(dir,'open-pet.cjs'),'--ensure'],{cwd:dir,windowsHide:true,timeout:30000,env});}catch{}
 const pet=spawnSync(server.command,[...server.args,'--pet-hub'],{windowsHide:true,timeout:30000});
 if(pet.status!==0)console.warn('启动本机中枢失败，请重启客户端或运行连接自检。');
 console.log('注册成功，已核对 jlceda-competition 配置。\nCodex 注册路径已更新至 0.88.1。请务必重新导入同包 AI布线助手.eext 以启用点选换件和库存选型。保存工作后注销并重新登录 Windows，即可切换到新桌宠。\n完全退出并重新打开 Codex，在新对话中检查 EDA 连接。');
}
module.exports={installPayload,checkBundle,registerHubAutostart,deploy,release,expectedFiles};
if(require.main===module)try{main()}catch(e){console.error('未完成。'+(e instanceof SyntaxError?'无法读取 Codex 配置。':e.message));process.exitCode=1}
