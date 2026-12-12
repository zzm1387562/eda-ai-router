const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const source=__dirname;
const release='0.64.3-contest.1';
const deploy=path.join(process.env.LOCALAPPDATA,'eda-ai-router','releases',release);
const entry='jlceda-competition';

function installPayload(){
 if(!fs.existsSync(deploy)){
  fs.mkdirSync(path.dirname(deploy),{recursive:true});
  const staging=fs.mkdtempSync(path.join(path.dirname(deploy),'.install-'));
  try {
   fs.cpSync(path.join(source,'bridge'),staging,{recursive:true});
   fs.cpSync(path.join(source,'DeepSeek-plugin'),path.join(staging,'DeepSeek-plugin'),{recursive:true});
   fs.renameSync(staging,deploy);
  }catch(e){if(!fs.existsSync(deploy))throw e;}
  finally{if(fs.existsSync(staging))fs.rmSync(staging,{recursive:true,force:true});}
 }
 return {command:path.join(deploy,'runtime','node.exe'),args:[path.join(deploy,'start-mcp.mjs')]};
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
 const next=old?.type==='http' && /^http:\/\/127\.0\.0\.1:496(?:3[3456789]|40)\/mcp\/[a-f0-9]{64}$/.test(old.url)
  ? {...old,url:fs.readFileSync(path.join(process.env.LOCALAPPDATA,'eda-ai-router','连接地址.txt'),'utf8').trim()}
  : {type:'stdio',...server,timeout:180000};
 if(JSON.stringify(config.mcpServers[entry])===JSON.stringify(next))return;
 config.mcpServers[entry]=next;
 const temporary=file+'.'+randomUUID()+'.tmp';
 fs.writeFileSync(temporary,JSON.stringify(config,null,2)+'\n',{flag:'wx'});
 try{
  if(original!==null){
   if(fs.readFileSync(file,'utf8')!==original)throw Error('配置刚被其他进程更新，请重试');
   fs.copyFileSync(file,file+'.'+Date.now()+'.bak',fs.constants.COPYFILE_EXCL);
  }
  fs.renameSync(temporary,file);
 }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
function main(){
 const platform=process.argv[2];
 if(!['WorkBuddy','DeepSeek'].includes(platform))throw Error('请使用对应平台的安装入口');
 const server=installPayload();
 const hub=spawnSync(server.command,[...server.args,'--hub-only'],{stdio:'inherit',windowsHide:true});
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
 console.log('自定义连接器可选 Streamable HTTP。本机专用 URL 位于 '+path.join(process.env.LOCALAPPDATA,'eda-ai-router','连接地址.txt'));
 console.log('在嘉立创 EDA 专业版导入同包的 AI布线助手.eext，点击「测试本地连接」。');
}
try{main();}catch(e){console.error('安装提示：'+e.message);process.exitCode=1;}
