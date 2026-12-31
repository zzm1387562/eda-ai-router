import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,unlinkSync,mkdtempSync,rmdirSync,readdirSync,existsSync} from 'node:fs';
import {join,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {unchanged860,dispatch} from './session.mjs';

const entry=fileURLToPath(new URL('../tools/eda-mcp.mjs',import.meta.url));
const encode=target=>'--pet-resume='+Buffer.from(JSON.stringify(target)).toString('base64url');
export function buddyArgs(cli,target){
 const tools=['eda_connect','eda_connection','eda_handbook','eda_scene','eda_canvas','eda_design','eda_place_component','eda_api_list','eda_call','eda_select_part','eda_find_parts'];
 const servers=target?{'jlceda-competition':{command:process.execPath,args:[entry,encode(target)]}}:{};
 return [cli,'-p','--output-format','json','--no-session-persistence','--tools','','--strict-mcp-config','--mcp-config',JSON.stringify({mcpServers:servers}),
 ...(target?['--allowedTools',...tools.map(t=>'mcp__jlceda-competition__'+t)]:[])];
}
export function workBuddy(){
 const ps=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const scan=spawnSync(ps,['-NoProfile','-NonInteractive','-Command',
  "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); Get-Process -Name WorkBuddy -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Path -Unique; $w=New-Object -ComObject WScript.Shell; Get-ChildItem -LiteralPath ([Environment]::GetFolderPath('Programs')),([Environment]::GetFolderPath('CommonPrograms')) -Filter 'WorkBuddy.lnk' -Recurse -ErrorAction SilentlyContinue | ForEach-Object { $w.CreateShortcut($_.FullName).TargetPath }"],
  {encoding:'utf8',windowsHide:true,timeout:6500});
 const paths=new Set((scan.stdout||'').split(/\r?\n/).map(s=>s.trim()).filter(p=>isAbsolute(p)&&/\\WorkBuddy\.exe$/i.test(p)).map(dirname));
 for(const root of [process.env.LOCALAPPDATA,process.env.ProgramFiles])if(root)for(const rel of ['WorkBuddy','Programs/WorkBuddy'])paths.add(join(root,rel));
 for(const base of paths){
   const roots=[base];
   try{for(const name of readdirSync(join(base,'versions')).filter(n=>/^\d+(\.\d+)+$/.test(n)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true})))roots.push(join(base,'versions',name))}catch{}
   for(const root of roots){
     const cli=join(root,'resources/app.asar.unpacked/cli/dist/codebuddy-lite-wb.mjs');
     if(existsSync(cli))return cli;
   }
 }
 throw Error('未找到 WorkBuddy 的任务入口。请启动并登录 WorkBuddy，或在原对话中说“等待桌宠按钮”。');
}
export function parseBuddy(stdout){
 let v;
 try{v=JSON.parse(stdout)}catch{
  for(const row of stdout.trim().split(/\r?\n/).reverse()){
    try{const o=JSON.parse(row);if(o.type==='result'||o.result){v=o;break}}catch{}
  }
 }
 if(v?.is_error||v?.subtype&&v.subtype!=='success'||v?.permission_denials?.length||typeof v?.result!=='string'||!v.result.trim())
  throw Error('WorkBuddy 未返回有效报告。请检查登录、工具授权及原工程断点。');
 return v.result.trim();
}
export function deepPlan(dir,target){
 if(target)throw Error('DeepSeek 续画需在原对话先说“等待桌宠按钮”，然后在 45 秒内点击继续画图。不会改用其他平台。');
 const root=join(process.env.LOCALAPPDATA,'Programs/DeepSeek Harness');
 const exe=join(root,'DeepSeek Harness.exe');
 if(!existsSync(exe))throw Error('未找到 DeepSeek Harness。请在原对话说“等待桌宠按钮”。');
 const patch=join(dir,'check.yml');
 const deny='tool-web tool-plugin-manager tool-bash tool-pwsh tool-jobs tool-fs tool-fs-search tool-skill tool-agent-team tool-subagent-control tool-subagent tool-subagent-fork tool-workflow tool-todo tool-goal agent-instructions mcp-resources'.split(' ');
 writeFileSync(patch,JSON.stringify(deny.map(id=>({id,disabled:true}))));
 return {exe,args:['--expose-internals',join(root,'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js'),'headless','--patch',patch,'--permission-mode','read-only','-'],env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}};
}
export function invoke(plan,dir,prompt,label){
 return new Promise((resolve,reject)=>{
  const child=spawn(plan.exe,plan.args,{cwd:dir,windowsHide:true,env:plan.env||process.env,stdio:['pipe','pipe','pipe']});
  let stdout='',log='';
  child.stdin.on('error',()=>{});child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
  child.stdout.on('data',b=>{stdout=(stdout+b).slice(-2000000)});
  child.stderr.on('data',b=>{log=(log+b).slice(-4000)});
  child.on('error',()=>reject(Error(label+' 无法启动。')));
  child.on('close',code=>{
   if(code===0)return resolve(stdout.trim());
   reject(Error(label+(/401|unauthorized|not logged in|authentication/i.test(log)?' 需要登录或授权。':/quota|usage limit/i.test(log)?' 额度不足。':' 任务中断。请检查登录、工具权限及断点。未自动重发。')));
  });
  child.stdin.end(prompt,'utf8');
 });
}
export async function runSelected(active,prompt,target,codex,cliArgs){
 if(!active||!unchanged860(active))throw Error('平台已切换，请重新核对后点击。');
 if(active.listening)return dispatch(active,prompt,target);
 const dir=mkdtempSync(join(tmpdir(),'eda-ai-')),output=join(dir,'report.txt');
 try{
  let plan;
  if(active.platform==='codex')plan={exe:codex(),args:cliArgs(target,output)};
  else if(active.platform==='workbuddy')plan={exe:process.execPath,args:buddyArgs(workBuddy(),target)};
  else if(active.platform==='deepseek')plan=deepPlan(dir,target);
  else throw Error('该平台无法直接启动独立任务。请在原对话说“等待桌宠按钮”，再于 45 秒内点击。');
  if(!unchanged860(active))throw Error('平台状态已变化，未发送图纸。请重新点击。');
  const out=await invoke(plan,dir,prompt,active.label);
  const text=active.platform==='codex'?readFileSync(output,'utf8').trim():active.platform==='workbuddy'?parseBuddy(out):out;
  if(!text)throw Error(active.label+' 未返回报告，请先核实原工程状态。');
  return active.label+' · 独立任务\n\n'+text;
 }finally{
  for(const f of [output,join(dir,'check.yml')])try{unlinkSync(f)}catch{}
  try{rmdirSync(dir)}catch{}
 }
}
