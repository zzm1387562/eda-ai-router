import {createHash} from 'node:crypto';
import {stateGet,stateSet} from './parts.mjs';

const key=(op,values)=>'tree:'+op+':'+createHash('sha256').update(JSON.stringify(values)).digest('hex');
const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
const valid=id=>typeof id==='string'&&id.trim().length>0;
const pause=()=>new Promise(resolve=>setTimeout(resolve,150));

// A stored intent precedes each create. A timeout or an incomplete tree leaves the intent
// in place, including across MCP reconnects. Only an observed EDA identity resolves it.
export function projectTree(call,invoke){
 const tabs=new Map(), pendingTabs=new Set();
 async function openDocument(args,run){
  const [uuid,split]=args;
  const active=await call('current-doc');
  if(!split&&active?.uuid===uuid&&valid(active.tabId)){pendingTabs.delete(uuid);tabs.set(uuid,active.tabId);return active.tabId;}
  if(!split&&active?.uuid&&active.tabId)tabs.set(active.uuid,active.tabId);
  if(!split&&tabs.has(uuid)){
   const tab=tabs.get(uuid);
   if(await invoke('dmt_EditorControl.activateDocument',[tab])){
    for(let i=0;i<12;i++){if((await call('current-doc'))?.uuid===uuid)return tab;await pause();}
    throw Error('页签已激活，文档信息仍在刷新，请先读取当前文档');
   }
   tabs.delete(uuid);
  }
  if(!split){
   requireValue(!pendingTabs.has(uuid),'此前已请求打开此文档，请先在 EDA 中确认并激活目标页签');
   pendingTabs.add(uuid);
  }
  const tab=await run();if(!split&&valid(tab)){pendingTabs.delete(uuid);tabs.set(uuid,tab);}
  return tab;
 }
 async function openProject(job,uuid,run){
  requireValue(valid(uuid)&&uuid===job?.project&&!job.finished,'只允许打开本任务绑定的工程');
  if((await call('current-project'))?.uuid===uuid){delete job.opening;return true;}
  if(job.opening!==uuid){
   job.opening=uuid;
   const opened=await run();
   if(opened===false){delete job.opening;throw Error('EDA 拒绝打开目标工程');}
  }
  for(let i=0;i<15;i++){if((await call('current-project'))?.uuid===uuid){delete job.opening;return true;}await pause();}
  throw Error('打开工程请求已发出，等待工程切换；请查看目标工程所在的 EDA 窗口');
 }
 async function createProject(job,args,run){
  requireValue(job.mode==='new'&&valid(args[0]),'修改任务不得创建新工程；新建须提供工程名');
  const [name,slug,team,folder]=args;
  const k=key('project',[name.trim(),slug||'',team||'',folder||'']);
  requireValue(!job.projectIntent||job.projectIntent===k,'本任务已经绑定另一个工程创建请求');
  job.projectIntent=k;
  const previous=stateGet(k);
  if(previous?.id){
   const info=await invoke('dmt_Project.getProjectInfo',[previous.id]);
   requireValue(info?.uuid===previous.id,'先前工程 UUID 暂不能核实，请检查工程树');
   job.project=previous.id;return previous.id;
  }
  const ids=await invoke('dmt_Project.getAllProjectsUuid',folder?[team??null,folder]:team?[team]:[]);
  requireValue(Array.isArray(ids),'无法读取工程列表');
  if(previous){
   const added=ids.filter(id=>!previous.ids.includes(id));
   const matches=[];
   for(const id of added){const p=await invoke('dmt_Project.getProjectInfo',[id]);if(p?.friendlyName===name&&(!team||p.teamUuid===team)&&(!folder||p.folderUuid===folder))matches.push(id);}
   requireValue(matches.length===1,'创建结果待核实，暂不再创建工程；请检查新增工程的名称和 UUID');
   stateSet(k,{id:matches[0]});job.project=matches[0];return job.project;
  }
  const current=await call('current-project');
  requireValue(!job.boardName&&!job.writes&&!job.sch,'当前任务已经操作了目标工程，不能再切换到新建工程');
  requireValue(current?.friendlyName!==name,'已经打开同名工程；请确认复用当前工程或选择不同的新工程名');
  stateSet(k,{ids});const id=await run();
  requireValue(valid(id),'未返回新工程 UUID，请回读列表');stateSet(k,{id});job.project=id;return id;
 }
 async function ensureBoard(job,args,asPcb){
  const project=job.project;requireValue(valid(project),'请先绑定目标工程');
  const read=()=>call('project-tree',{project});
  const tree=await read(), k=key('board',[project]);
  const [schematic,pcb]=asPcb?[]:args;
  const named=asPcb?args[0]:null;
  const matching=tree.boards.filter(b=>(!named||b.name===named)&&(!schematic||b.schematic?.uuid===schematic)&&(!pcb||b.pcb?.uuid===pcb)&&(!job.boardName||b.name===job.boardName));
  function reuse(b){
   requireValue(b?.name&&b?.pcb?.uuid,'板子或 PCB 仍在刷新，请重新读取工程树');
   job.boardName=b.name;if(stateGet(k))stateSet(k,null);return asPcb?b.pcb.uuid:b.name;
  }
  if(matching.length===1)return reuse(matching[0]);
  requireValue(!tree.boards.length,'存在多块板或关联冲突，请指定现有板名或关联 UUID');
  requireValue(!named,'指定板名尚不存在，请核对板名');
  const orphan=(items,id)=>{if(id){requireValue(items.some(i=>i.uuid===id),'指定文档不在目标工程');return id;}requireValue(items.length<=1,'存在多个未关联文档，请明确 UUID');return items[0]?.uuid;};
  const schId=orphan(tree.schematics,schematic),pcbId=orphan(tree.pcbs,pcb);
  requireValue(!stateGet(k),'此前已请求建板，工程树暂未确认；请等待或核对，不重复写入');
  stateSet(k,{pending:true});
  const name=await invoke('dmt_Board.createBoard',pcbId?[schId??null,pcbId]:schId?[schId]:[]);
  const after=await read();
  const created=after.boards.filter(b=>(!name||b.name===name)&&(!schId||b.schematic?.uuid===schId)&&(!pcbId||b.pcb?.uuid===pcbId));
  requireValue(created.length===1,'建板结果待回读，请检查工程树');return reuse(created[0]);
 }
 return {openDocument,openProject,createProject,ensureBoard};
}

