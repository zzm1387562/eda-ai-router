import {createHash} from 'node:crypto';
import {stateGet,stateSet} from './parts.mjs';

const key=(op,values)=>'tree:'+op+':'+createHash('sha256').update(JSON.stringify(values)).digest('hex');
const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
const valid=id=>typeof id==='string'&&id.trim().length>0&&!['undefined','null'].includes(id.trim().toLowerCase());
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
  if((await call('current-project'))?.uuid===uuid){delete job.opening;delete job.pendingOpen;return true;}
  if(job.opening!==uuid){
   job.opening=uuid;
   const opened=await run();
   if(opened===false){delete job.opening;throw Error('EDA 拒绝打开目标工程');}
  }
  for(let i=0;i<15;i++){if((await call('current-project'))?.uuid===uuid){delete job.opening;delete job.pendingOpen;return true;}await pause();}
  throw Error('打开工程请求已发出，等待工程切换；请查看目标工程所在的 EDA 窗口');
 }
 async function defaultTeam(){
  try{
   const teams=await invoke('dmt_Team.getAllTeamsInfo');
   if(!Array.isArray(teams))return undefined;
   return teams.find(t=>t?.identity===0)?.uuid;
  }catch{return undefined;}
 }
 async function projectInfo(id){
  try{return await invoke('dmt_Project.getProjectInfo',[id]);}catch{return null;}
 }
 async function candidates(request){
  const {name,team,folder}=request;
  const ids=await invoke('dmt_Project.getAllProjectsUuid',folder?[team,folder]:[team]);
  requireValue(Array.isArray(ids)&&ids.every(valid),'无法读取完整工程列表');
  const matches=[];
  for(const id of new Set(ids)){
   const info=await projectInfo(id);
   requireValue(info?.uuid===id&&valid(info.friendlyName),'工程元数据仍在刷新，稍后重试 project；不要再次创建');
   if(info.friendlyName.trim()===name.trim()&&info.teamUuid===team&&(!folder||info.folderUuid===folder))matches.push(id);
  }
  return {ids,matches};
 }
 async function recoverProject(job){
  const previous=stateGet(job.projectIntent);
  requireValue(previous?.task===job.id&&Array.isArray(previous.ids),'未取得本任务的创建前快照');
  const {matches}=await candidates(job.projectRequest);
  const added=matches.filter(id=>!previous.ids.includes(id));
  requireValue(added.length===1&&(!previous.id||previous.id===added[0]),'尚未核实唯一新增工程。稍后再次调用 project 只回读，不会再次创建。');
  job.project=added[0];
  job.pendingOpen=true;
  return job.project;
 }
 async function createProject(job,args){
  requireValue(job.mode==='new'&&!job.writes&&!job.sch&&!job.boardName,'只允许在新建任务开始时创建工程');
  if(job.project)return job.project;
  if(job.projectRequest)return recoverProject(job);
  const [title,,rawTeam,folder,...options]=args;
  const team=rawTeam||await defaultTeam();
  requireValue(valid(team),'请提供目标团队 UUID');
  const base=(valid(title)?title:job.scope).trim().replace(/[\/:*?"<>|]/g,'-').slice(0,40);
  let {ids,matches}=await candidates({name:base,team,folder});
  const tag=job.id.slice(0,8);
  const name=matches.length?base+'-'+tag:base;
  if(matches.length){
   const check=await candidates({name,team,folder});
   requireValue(!check.matches.length,'新工程后缀冲突，请提供另一个名称');
   ids=check.ids;
  }
  const slug='pcb-'+job.id.replaceAll('-','').slice(0,16);
  job.projectIntent=key('project',[job.id]);
  stateSet(job.projectIntent,{ids,task:job.id});
  job.projectRequest={name,team,folder,slug};
  const params=[name,slug,team];
  if(folder||options.length)params.push(folder,...options);
  let id;
  try{id=await invoke('dmt_Project.createProject',params);}
  catch(error){job.creationError=error.message;}
  if(valid(id))stateSet(job.projectIntent,{ids,task:job.id,id});
  for(let i=0;i<6;i++){
   try{return await recoverProject(job);}
   catch(error){if(i===5)throw Error(error.message+(job.creationError||''));await new Promise(resolve=>setTimeout(resolve,400));}
  }
 }
 async function bindProject(job,a){
  if(job.mode==='new'){
   requireValue(!a.confirmedUuid,'新建任务不能绑定已有工程，修改请使用 modify');
   await createProject(job,[a.name||job.projectName,null,a.team,a.folder]);
  }
  const id=job.project;
  requireValue(!a.confirmedUuid||a.confirmedUuid===id,'任务已绑定其他工程');
  await openProject(job,id,()=>invoke('dmt_Project.openProject',[id]));
  const tree=await call('project-tree',{project:id});
  requireValue(tree?.project===id,'工程树尚未就绪，重试 project');
  return {project:id,boards:tree.boards,schematics:tree.schematics,pcbs:tree.pcbs};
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
 return {openDocument,openProject,createProject,bindProject,ensureBoard};
}

