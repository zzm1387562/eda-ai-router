import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {isAbsolute,basename,join} from 'node:path';
import {existsSync} from 'node:fs';
const exec=promisify(execFile);
// Fixed scripts only. No user-controlled CLI paths, commands or code in tool arguments.
export async function cliProject(a){
 const bin=[process.env.JLCEDA_CLI,process.env.ProgramFiles&&join(process.env.ProgramFiles,'lceda-pro','lceda-pro.exe'),process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'Programs','lceda-pro','lceda-pro.exe')].find(p=>p&&isAbsolute(p)&&basename(p).toLowerCase()==='lceda-pro.exe'&&existsSync(p));
 if(!bin)return {result:'unavailable'};
 async function run(args){
  const res=await exec(bin,args,{windowsHide:true,timeout:16000,maxBuffer:1024*1024});
  const o=JSON.parse(res.stdout.trim());if(o.ok!==true)throw Error('官方 CLI 未返回成功');return o.value;
 }
 const sessions=(await run(['session','list'])).filter(s=>s.status==='alive'&&!s.headless);
 if(sessions.length!==1)return {result:'unavailable'};
 const code="const a=__CLI__.args;const w=await eda.dmt_Workspace.getCurrentWorkspaceInfo();if(w?.uuid!==a.workspace||!(await eda.dmt_Team.getAllTeamsInfo()).some(t=>t.uuid===a.team))return {result:'unavailable'};const p=eda.dmt_Project;const ids=await p.getAllProjectsUuid(a.folder?undefined:a.team,a.folder||undefined,a.workspace);if(JSON.stringify([...new Set(ids)].sort())!==JSON.stringify(a.ids))return {result:'unknown'};const id=await p.createProject(a.name,a.slug,a.team,a.folder||undefined);return {result:id===undefined?'failed':id?'uuid':'unknown',id};";
 const args=JSON.stringify(a);
 if(args.length>18000)return {result:'unavailable'};
 return await run(['invoke','--session',sessions[0].sessionId,'--code',code,'--args',args]);
}
