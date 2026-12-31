const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync,spawn}=require('node:child_process');
const {randomUUID,createHash}=require('node:crypto');
const source=__dirname;
const VERSION='0.88.1';
const {installPayload,checkBundle,registerHubAutostart,deploy,release,expectedFiles}=require('./codex-setup.cjs');
const base=path.join(process.env.LOCALAPPDATA,'eda-ai-router');
const doubaoDir=path.join(base,'doubao');
const entry='jlceda-competition';
const EEXT_SHA='EEXT_HASH';
function shaFile(file){
 try{return createHash('sha256').update(fs.readFileSync(file)).digest('hex')}catch{return null}
}
function checkEext(file,label){
 if(shaFile(file)!==EEXT_SHA)throw Error((label||'已部署插件')+'与安装包不符，请检查同版本文件。');
}
function placeFrom(src,dst,sha){
 if(shaFile(dst)===sha)return false;
 fs.mkdirSync(path.dirname(dst),{recursive:true});
 const tmp=dst+'.'+randomUUID()+'.tmp';
 try{
  let linked=false;
  try{fs.linkSync(src,tmp);linked=true}catch{}
  if(!linked)fs.copyFileSync(src,tmp);
  try{fs.renameSync(tmp,dst)}catch(e){
   throw e;
  }
  return true;
 }finally{try{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}catch{}}
}
function writeAtomic(file,text){
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const tmp=file+'.'+randomUUID()+'.tmp';
 try{fs.writeFileSync(tmp,text,{encoding:'utf8',flag:'wx'});fs.renameSync(tmp,file)}
 finally{try{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}catch{}}
}
function syncDoubaoStable(){
 try{
  for(const [rel,sha] of Object.entries(expectedFiles)){
   const src=path.join(deploy,rel),dst=path.join(doubaoDir,rel);
   if(shaFile(src)!==sha)throw Error('部署文件与校验表不符：'+rel);
   placeFrom(src,dst,sha);
  }
  placeFrom(path.join(deploy,'AI布线助手.eext'),path.join(doubaoDir,'AI布线助手.eext'),EEXT_SHA);
 }catch(e){
  if(/EBUSY|EPERM|EACCES/.test(String(e.code||e.message)))
   throw Error('更新豆包固定目录失败。请先完全退出豆包（含任务栏图标）后重试，原有配置没有被改动。');
  throw e;
 }
 checkBundle(doubaoDir,false);
 checkEext(path.join(doubaoDir,'AI布线助手.eext'),'豆包固定目录插件');
 const command=path.join(doubaoDir,'runtime','node.exe');
 const args=[path.join(doubaoDir,'start-mcp.mjs'),'--pet-client=doubao'];
 const info=[
  'AI布线助手 '+VERSION+' · 豆包自定义连接器填写信息',
  '',
  '在豆包电脑版：左侧「插件 · 技能 · 连接器」→ 右上角 + 添加 →「新建自定义连接器」',
  '按下面内容填写并保存（填一次即可；以后运行新版「安装到豆包.cmd」会原地更新固定目录，不用重填）：',
  '',
  '服务器名称：'+entry,
  '传输类型：STDIO',
  '命令：'+command,
  '参数：'+args.join(' '),
  '环境变量：留空',
  '',
  '若首次保存提示运行失败，到连接器列表点「重新启动」。',
  '固定目录：'+doubaoDir+'（当前版本 '+VERSION+'）',
  ''
 ].join('\r\n');
 const infoFile=path.join(doubaoDir,'豆包连接器填写信息.txt');
 writeAtomic(infoFile,info);
 return {command,args,infoFile};
}
function findDoubaoExe(){
 const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const script="[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='SilentlyContinue'; (Get-Process Doubao | Select-Object -First 1 -ExpandProperty Path); Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object { $_.DisplayName -match 'Doubao|豆包' } | Select-Object -First 1 -ExpandProperty DisplayIcon";
 const r=spawnSync(ps,['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',windowsHide:true,timeout:15000});
 for(const raw of (r.stdout||'').split(/\r?\n/).map(s=>s.trim().replace(/^"+|"+$/g,''))){
  if(!raw)continue;
  const cands=[];
  if(/\.exe$/i.test(raw))cands.push(raw);
  const dir=path.dirname(raw);
  cands.push(path.join(dir,'Doubao.exe'),path.join(dir,'app','Doubao.exe'),path.join(dir,'Doubao','app','Doubao.exe'));
  for(const c of cands)if(/\.exe$/i.test(c)&&fs.existsSync(c))return c;
 }
 return null;
}
function openDoubao(){
 try{
  const exe=findDoubaoExe();
  if(!exe)return false;
  const child=spawn(exe,[],{detached:true,stdio:'ignore',windowsHide:false});
  child.on('error',()=>{});
  child.unref();
  return true;
 }catch{return false}
}
function configureWorkBuddy(server){
 const dir=path.join(os.homedir(),'.workbuddy');
 const file=path.join(dir,'mcp.json');
 fs.mkdirSync(dir,{recursive:true});
 const original=fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;
 const config=original===null?{}:JSON.parse(original.replace(/^\uFEFF/,''));
 if(!config || typeof config!=='object' || Array.isArray(config))throw Error('现有 WorkBuddy 配置格式无法合并');
 config.mcpServers??={};
 if(typeof config.mcpServers!=='object'||Array.isArray(config.mcpServers))throw Error('mcpServers 格式无法合并');
 const old=config.mcpServers[entry];
 const known=old&&old.type==='stdio'&&isKnownReleaseServer(old.command,old.args);
 if(old&&!known&&!knownHttp(old))throw Error('已保留同名的自定义连接器，未覆盖用户配置');
 const next=old?.type==='http'
  ? {...old,url:fs.readFileSync(path.join(base,'local',VERSION,'连接地址.txt'),'utf8').trim()+'/workbuddy'}
  : {type:'stdio',timeout:180000,...(old||{}),...server,args:[...server.args,'--pet-client=workbuddy']};
 if(next.type==='http'&&!knownHttp(next))throw Error('本机地址未核实，保留原配置');
 if(JSON.stringify(config.mcpServers[entry])===JSON.stringify(next))return;
 config.mcpServers[entry]=next;
 const temporary=file+'.'+randomUUID()+'.tmp';
 fs.writeFileSync(temporary,JSON.stringify(config,null,2)+'\n',{flag:'wx'});
 try{
  if(original!==null){
   if(fs.readFileSync(file,'utf8')!==original)throw Error('配置刚被其他进程更新，请重试');
   fs.copyFileSync(file,file+'.'+Date.now()+'.bak',fs.constants.COPYFILE_EXCL);
  }
  if(original===null)fs.copyFileSync(temporary,file,fs.constants.COPYFILE_EXCL);
  else fs.renameSync(temporary,file);
 }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
function isKnownReleaseServer(cmd,args){
 if(typeof cmd!=='string'||!Array.isArray(args)||!args.length)return false;
 const dir=path.dirname(cmd);
 if(path.basename(cmd).toLowerCase()!=='node.exe'||path.basename(dir).toLowerCase()!=='runtime')return false;
 const rel=path.dirname(dir),name=path.basename(rel);
 if(!/^\d+\.\d+\.\d+-(?:portable|codex|portable-pet|codex-pet|contest|personal)\.1$/.test(name))return false;
 if(path.resolve(path.dirname(rel))!==path.resolve(base,'releases'))return false;
 if(path.resolve(args[0])!==path.resolve(rel,'start-mcp.mjs'))return false;
 return args.length===1||args.length===2&&/^--pet-client=(?:workbuddy|deepseek|doubao)$/.test(args[1]);
}
function knownHttp(v){return v?.type==='http'&&/^http:\/\/127\.0\.0\.1:(?:4(?:2[2-9]|3[0-2])[5678]5|496(?:3[3456789]|4[0-9]|5[012345])|386[567]5|387[5678]5|388[5678]5|389[5678]5|390[5678]5|391[5678]5|392[5678]5|393[5678]5|394[5678]5|395[5678]5|396[5678]5|397[5678]5|398[5678]5|399[5678]5|400[5678]5|401[5678]5|402[5678]5|403[5678]5|404[5678]5|405[5678]5|406[5678]5|407[5678]5|408[5678]5|409[5678]5|410[5678]5|411[5678]5|412[5678]5|413[5678]5|414[5678]5|415[5678]5|416[5678]5|417[5678]5|418[5678]5|419[5678]5|420[5678]5|421[5678]5)\/mcp\/[a-f0-9]{64}(?:\/workbuddy)?$/.test(v.url)}
function startPetService(server){
 try{
  const rootDir=path.dirname(server.args[0]);
  const pet=path.join(rootDir,'pet','RouterPet.exe');
  if(!fs.existsSync(pet))return false;
  const env={...process.env};delete env.NODE_OPTIONS;delete env.ELECTRON_RUN_AS_NODE;
  const openPet=path.join(rootDir,'open-pet.cjs');
  if(fs.existsSync(openPet)){
   const r=spawnSync(server.command,[openPet,'--ensure'],{cwd:rootDir,windowsHide:true,timeout:30000,env});
   return r.status===0;
  }
  const child=spawn(pet,['--service'],{cwd:path.dirname(pet),detached:true,stdio:'ignore',windowsHide:false,env});
  child.on('error',()=>{});child.unref();return true;
 }catch{return false;}
}
function main(){
 const platform=process.argv[2];
 if(!['WorkBuddy','DeepSeek','Doubao'].includes(platform))throw Error('请使用对应平台的安装入口');
 if(shaFile(path.join(source,'AI布线助手.eext'))!==EEXT_SHA)throw Error('请使用未更改的同包 EEXT。');
 const server=installPayload();
 console.log('AI 布线助手 '+VERSION+' · '+platform+' · 已核验 '+release);
 registerHubAutostart(server);
 startPetService(server);
 if(platform==='Doubao'){
  const doubao=syncDoubaoStable();
  const hub=spawnSync(doubao.command,[...doubao.args,'--hub-only'],{stdio:'inherit',windowsHide:true,timeout:50000});
  if(hub.status!==0)throw Error('本机服务启动失败。可运行包内“连接自检.cmd”排查，或重启豆包后再试。');
  const opened=openDoubao();
  console.log('\n豆包连接器（只需填一次，后续升级不用重填）');
  console.log('1. 在豆包电脑版左侧打开「插件 · 技能 · 连接器」→ 右上角 + 添加 →「新建自定义连接器」');
  console.log('2. 按下面内容填写并保存：');
  console.log('   服务器名称：'+entry);
  console.log('   传输类型：STDIO');
  console.log('   命令：'+doubao.command);
  console.log('   参数：'+doubao.args.join(' '));
  console.log('   环境变量：留空');
  console.log('\n完整信息已保存：'+doubao.infoFile);
  console.log(opened?'已尝试打开豆包；若未弹出请手动打开豆包电脑版。':'请手动打开豆包电脑版完成上面的填写。');
  console.log('若首次提示运行失败，到连接器列表点「重新启动」。');
  console.log('在嘉立创 EDA 专业版导入同包的 AI布线助手.eext，然后可在豆包新对话里说“连接上立创 EDA”。');
  return;
 }
 const cfg=path.join(os.homedir(),'.workbuddy','mcp.json');
 const http=platform==='WorkBuddy'&&fs.existsSync(cfg)&&knownHttp(JSON.parse(fs.readFileSync(cfg,'utf8').replace(/^\uFEFF/,''))?.mcpServers?.[entry]);
 const hub=spawnSync(server.command,[...server.args,'--hub-only',...(http?['--require-http']:[])],{stdio:'inherit',windowsHide:true,timeout:50000});
 if(hub.status!==0)throw Error('连接器启动失败。可以重新运行本安装入口。');

 if(platform==='WorkBuddy'){
  configureWorkBuddy(server);
  console.log('WorkBuddy 连接器已写入当前用户配置。请重新打开 WorkBuddy 并启用 jlceda-competition。');
 }else{
  const folder=path.join(deploy,'DeepSeek-plugin');
  const clip=spawnSync('clip.exe',[],{input:Buffer.from('\ufeff'+folder,'utf16le'),windowsHide:true});
  console.log('在 DeepSeek Harness 桌面端的「插件 → 添加插件」中选择或粘贴此本地目录，然后启用：\n'+folder);
  if(clip.status===0)console.log('插件目录已复制到剪贴板。');
 }
 console.log('如使用自定义 HTTP，核验成功后本机专用 URL 位于 '+path.join(base,'local',VERSION,'连接地址.txt'));
 console.log('在嘉立创 EDA 专业版导入同包的 AI布线助手.eext，点击桌宠右键菜单中的「连接」。');
}
if(require.main===module){try{main();}catch(e){console.error('安装提示：'+e.message);process.exitCode=1;}}
module.exports={installPayload,syncDoubaoStable,configureWorkBuddy,isKnownReleaseServer,knownHttp,findDoubaoExe,registerHubAutostart,startPetService};
