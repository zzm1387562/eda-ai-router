import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {basename,isAbsolute,join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {policyId} from './plugin.mjs';

const run=promisify(execFile);
function cli(){
 const bin=[process.env.JLCEDA_CLI,process.env.ProgramFiles&&join(process.env.ProgramFiles,'lceda-pro','lceda-pro.exe'),process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'Programs','lceda-pro','lceda-pro.exe')].find(p=>p&&isAbsolute(p)&&basename(p).toLowerCase()==='lceda-pro.exe'&&existsSync(p));
 if(!bin)throw Error('未找到 lceda-pro.exe，可设置 JLCEDA_CLI，或手动新开空编辑器并指定 windowId');
 return async args=>{
  const output=await run(bin,args,{windowsHide:true,timeout:15000,maxBuffer:1048576});
  const data=JSON.parse(output.stdout.trim());
  if(!data.ok)throw Error('命令行未返回成功');
  return data.value;
 };
}
export async function openWindow(headless,invoke=cli()){
 const answer=await invoke(['open',...(headless?['--headless','true']:[])]);
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(String(answer?.sessionId??'')))throw Error('缺少窗口会话 ID，不自动再开');
 return String(answer.sessionId);
}
// Only the extension loaded in this particular editor can answer the identity probe.
// No caller-provided script, clipboard, foreground-window guess or first-session fallback.
export async function identifyWindow(session,invoke=cli(),delay=wait,attempts=24){
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(session))throw Error('无效会话');
 const end=Date.now()+14500;
 for(let n=0;n<attempts&&Date.now()<end;n++){
  let v;
  try{v=await invoke(['invoke','--session',session,'--timeout','2500','--code','return await external.router760.identity()'])}catch{}
  if(v?.build===policyId&&/^[a-z0-9-]{3,40}$/.test(v.instance))return v.instance;
  if(v?.build&&v.build!==policyId)throw Error('该窗口中的扩展与连接器版本不符');
  await delay(480);
 }
 throw Error('窗口已打开，扩展身份待核实。启用同包扩展后用原 workspaceId recover，或 list 核对后显式指定 windowId');
}
