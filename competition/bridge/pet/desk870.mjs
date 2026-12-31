import {randomUUID} from 'node:crypto';
import {getLane,lease,info,lanes,edit} from '../tools/lib/store760.mjs';
import {scoped} from '../tools/lib/scope760.mjs';
import {workspaces} from '../tools/lib/lanes760.mjs';
import {designSession} from '../tools/lib/design.mjs';
import {requireVersion} from '../tools/lib/manager.mjs';
import {checkpoints74} from '../tools/lib/parts.mjs';
import {replace870,pending870} from '../tools/lib/swap870.mjs';
import {profile870} from '../tools/lib/mode870.mjs';
import {choose860,readActive} from './session.mjs';
const must=(ok,m)=>{if(!ok)throw Error(m)};
export async function desk870(hub,id,expected,a,probe){
 const call=(n,args)=>hub.call(n,args);
 if(a.op==='windows'){
  const used=lanes(),all=await call('workspace-windows');
  return {windows:all.filter(w=>w.online&&w.projectUuid&&!used.some(r=>r.win===w.windowId||r.project===w.projectUuid)).map(w=>({id:w.windowId,project:w.projectUuid,title:w.projectName||w.title||w.projectUuid}))};
 }
 const platforms=['codex','workbuddy','deepseek','doubao'];
 if(a.op==='attach'){
  must(platforms.includes(a.platform)&&a.window&&a.project,'先选定已打开的工程和平台');
  must(!checkpoints74().length,'有旧单窗口断点，请先恢复原任务，不能把它分离到新绑定');
  const target=(await call('workspace-windows')).filter(w=>w.online&&w.windowId===a.window&&w.projectUuid===a.project);
  must(target.length===1,'候选窗口已切换，请刷新');
  const pool=workspaces({raw:()=>hub,make:()=>designSession(()=>hub),platform:()=>a.platform});
  try{
   const r=await pool.control({action:'attach',windowId:a.window,confirmedUuid:a.project,name:target[0].projectName||target[0].title||'已有工程 '+a.project.slice(0,8),requestKey:randomUUID()});
   id=r.workspaceId;expected=r.projectUuid;
   edit(id,row=>{row.pet870={mode:'continue',rev:1,platform:a.platform}});
  }finally{pool.close()}
  a={...a,op:'reconnect',mode:'continue'};
 }
 must(id&&getLane(id)?.project===expected,'请先用“连接已打开的工程”绑定目标窗口');
 const ctx=lease(id);
 let release=false;
 const unlock=()=>{if(!release){release=true;ctx.end()}};
 try{return await scoped(ctx,async()=>{
  const row=ctx.row,p=profile870(row);
  must(row.ready&&row.project===expected&&!row.closed&&!info(row).paused,'请先核对该工程的绑定和暂停状态');
  await requireVersion(call);
  must((await call('current-project'))?.uuid===row.project,'窗口已切换工程，禁止连接');
  if(a.op==='profile')return {...p,name:row.name,id:row.id,project:expected,pending:!!pending870(row.project)};
  if(a.op==='commit'&&p.mode==='check')throw Error('此工程为只读检查模式，不能换型');
  if(['plan','commit','audit'].includes(a.op))return replace870(hub,row,a.op,a);
  must(!pending870(row.project),'换型未核实，请先在原绑定回读');
  must(['mode','reconnect'].includes(a.op),'未知操作');
  const mode=a.mode||p.mode,platform=a.op==='mode'?p.platform:a.platform||p.platform;
  must(['continue','check','design'].includes(mode)&&platforms.includes(platform),'请选择已支持的平台及模式');
  const change={mode,platform,rev:p.rev+1};
  if(a.op==='mode'){
   ctx.patch({pet870:change});
   return {...change,summary:'本工程已切换为'+({design:'设计',continue:'续画保护',check:'只读检查'})[mode]+'，其他工程保持原设置。'};
  }
  const live=readActive(row.id);
  if(platform==='deepseek'||platform==='doubao'){
   must(live?.platform===platform,'此平台没有独立连接入口，请在原会话对指定工程执行 eda_connection 后再连接。工程编号 '+row.id);
  }else{
   const doc=await call('current-doc');
   const target={project:row.project,doc:doc?.uuid||'connection',workspaceId:row.id,windowId:row.win,probe:true,rev:p.rev,nonce:randomUUID()};
   unlock();
   await probe({platform,label:platform==='codex'?'Codex':'WorkBuddy',automatic:true,workspaceId:row.id},target);
   const next=lease(id);
   try{
    const r=next.row;
    must(r.project===expected&&r.win===row.win&&profile870(r).rev===p.rev&&!info(r).paused&&!pending870(expected),'连接期间目标已变更');
    await scoped(next,async()=>must((await call('current-project'))?.uuid===expected,'连接后目标变化'));
    next.patch({pet870:change});
   }finally{next.end()}
   return {...change,summary:row.name+' 已核实 '+platform+' 的连接回执。仅本工程更新，未启动绘图。'};
  }
  ctx.patch({pet870:change});
  return {...change,summary:row.name+' 已核实原平台会话。未启动绘图。'};
 })}finally{unlock()}
}
