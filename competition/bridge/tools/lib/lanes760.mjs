import {scoped} from './scope760.mjs';
import {getLane,retire762,summary,info,lanes,lease,allocate,createQueue,capacity,setLimit,toggle} from './store760.mjs';
import {openWindow,identifyWindow} from './window760.mjs';
import {preferences,checkpoints74,stateGet} from './parts.mjs';
import {requireVersion} from './manager.mjs';
import {setTimeout as wait} from 'node:timers/promises';

export const workspaceTool={name:'eda_workspace',description:'新设计先 new，传 name 和本对话新生成的随机 requestKey，自动开独立窗口并建工程。后续所有读写用返回的 workspaceId，begin 自动沿用该工程。仅首次调用 new，响应丢失用同 key 取回。list 看窗口，attach 须指定 windowId + confirmedUuid。status 查进度，recover 原任务重连，pause / resume 暂停恢复，release 结束占用。',inputSchema:{
 type:'object',required:['action'],additionalProperties:false,properties:{
  action:{type:'string',enum:['new','attach','list','status','recover','pause','resume','release','limit']},
  workspaceId:{type:'string'},name:{type:'string'},requestKey:{type:'string',description:'new 或 attach 必填。每个聊天随机生成独立 UUID，重试沿用，禁止从工程名推断。'},
  windowId:{type:'string',description:'手动选择已经核实的扩展窗口。new 仅可指向空白编辑器。'},
  confirmedUuid:{type:'string'},team:{type:'string'},folder:{type:'string'},headless:{type:'boolean',description:'实验性后台窗口，默认关闭'},limit:{type:'integer',minimum:1,maximum:8}
 }}};
export const scopedTools=new Set(['eda_inventory','eda_design','eda_place_component','eda_scene','eda_canvas','eda_connection','eda_call','eda_api_list','eda_select_part','eda_project_lookup','eda_project_create','eda_sync_used_parts']);
export function decorate(tools){
 for(const t of tools)if(scopedTools.has(t.name)){
  t.inputSchema.properties.workspaceId={type:'string',description:'本聊天 eda_workspace 返回的独立任务 ID，放顶层。'};
 }
 tools.unshift(workspaceTool);
}
const must=(ok,msg)=>{if(!ok)throw Error(msg)};
const stages={brief:'需求核对',impact:'局部变更',schLayout:'原理图编排',pinReview:'引脚约束',boardReport:'工程检查',begin:'设计准备',project:'工程核对',search:'选型与资料',pinmap:'引脚核对',netplan:'网络规划',schwire:'原理图接线',schframe:'原理图分区',preview:'布局预览',apply:'布局',trace:'PCB 走线',via:'过孔',teardrop:'泪滴',pour:'铺铜',drc:'规则检查',review:'设计复核',eda_place_component:'放置器件',eda_scene:'核对图纸',finish:'交付检查',rework:'返工',continue:'续画',resume:'恢复断点'};
export function workspaces({raw,make,platform,open=openWindow,identify=identifyWindow}){
 const sessions=new Map();
 function slot(id){
  let s=sessions.get(id);
  if(!s){s={design:make(),trace:[],stalled:{}};sessions.set(id,s)}
  return s;
 }
 async function locked(id,fn){
  if(!id)throw Error('请提供本次对话返回的 workspaceId');
  const ctx=lease(id);
  try{ctx.slot=slot(id)}catch(e){ctx.end();throw e}
  return scoped(ctx,async()=>{
   try{return await fn(ctx)}finally{ctx.end()}
  });
 }
 function close(){
  for(const [id,s] of sessions)try{
   const row=getLane(id);
   if(row)scoped({row},()=>s.design.close());
  }catch{}
  sessions.clear();
 }
 async function windows(){return raw().call('workspace-windows',{},6000)}
 async function setup(ctx,a,isNew){
  let r=ctx.row;
  const call=(n,args)=>raw().call(n,args);
  let win=a.windowId||r.win||r.inputWin;
  if(a.windowId&&r.win&&r.win!==a.windowId){
   const expected=r.project||stateGet('project65:'+(r.requestId||''))?.id;
   must(expected&&a.confirmedUuid===expected,'重绑必须核对原工程 UUID，未确定身份不能换窗');
   must(!(await windows()).some(x=>x.windowId===r.win),'原窗口仍连接，请先核对原窗口');
  }
  if(!win){
   if(!r.session){
    must(isNew,'避免重复开窗。请 list 核对已开窗口，显式指定空白 windowId 再 recover');
    ctx.patch({stage:'正在开窗'});
    const session=await open(r.headless);r=ctx.patch({session});
   }
   win=await identify(r.session);
  }
  let editor;
  for(let n=0;n<12;n++){
   editor=(await windows()).find(w=>w.windowId===win&&w.online);
   if(editor)break;await wait(300);
  }
  must(editor,'目标窗口尚未连接，请启用同包扩展，保留 workspaceId');
  const pending=r.requestId?stateGet('project65:'+r.requestId):null;
  const expected=r.project||r.expected||pending?.id;
  if(r.ready||r.mode==='attach'||a.windowId&&r.win&&r.win!==win)
   must(expected&&editor.projectUuid===expected,'窗口工程与绑定 UUID 不符，禁止写入');
  else must(!editor.projectUuid||expected===editor.projectUuid||r.requestId&&win===r.win,'仅可使用新开空白编辑器，已有工程请明确 attach');
  r=ctx.patch({win,session:r.win&&r.win!==win?null:r.session,stage:'核对窗口'});
  await requireVersion(call);
  if(r.ready||r.mode==='attach'){
   const p=await call('current-project');
   must(p?.uuid===expected,'工程已切换，绑定失败');
   ctx.patch({project:expected,title:p.friendlyName||p.name,ready:true,stage:'已核对工程'});
  }else{
   await createQueue(async()=>{
    const live=await call('current-project');
    must(!live?.uuid||r.requestId,'新窗口中已有工程，未执行创建');
    ctx.patch({stage:'新建工程'});
    const result=await ctx.slot.design.step({action:'reserve',details:{name:r.name,team:r.team,folder:r.folder,requestId:r.requestId}});
    must(result?.project&&result.requestId&&result.phase==='ready','工程未就绪，禁止重复建立');
    ctx.patch({project:result.project,title:result.name,requestId:result.requestId,ready:true,stage:'工程就绪'});
   });
  }
  const records=checkpoints74();
  return {...info(ctx.row),next:records.length?'eda_design continue，沿用 workspaceId 与原断点':ctx.row.mode==='new'?'带 workspaceId 执行 eda_design begin，不重复建工程':'核对原图后按授权 rework 或只读检查'};
 }
 async function control(a){
  if(['list','new','attach'].includes(a.action))for(const k of retire762())sessions.delete(k);
  if(a.action==='list'){
   const rows=lanes();
   return {limit:capacity(),active:rows.map(summary),windows:(await windows()).map(w=>({...w,occupied:rows.some(r=>r.win===w.windowId||r.project&&w.projectUuid===r.project)}))};
  }
  if(a.action==='limit')return setLimit(a.limit);
  const fresh=['new','attach'].includes(a.action);
  let id=a.workspaceId;
  if(fresh){
   must(!id,'新任务不能携带已有的 workspaceId');
   if(a.action==='attach')must(a.windowId&&a.confirmedUuid&&!a.headless,'attach 需要 windowId + confirmedUuid');
   else must(!a.confirmedUuid&&!(a.windowId&&a.headless),'新工程不接管现有项目，手选空窗不能指定后台模式');
   const r=allocate(a,platform());id=r.id;
   if(r.reused)return {...info(r),reused:true,next:r.closed?'任务已释放':r.ready?'核对 status 继续原任务':'先核对 status，必要时 recover，不重复创建'};
  }
  const r=id&&getLane(id);
  must(r,'需要本对话有效 workspaceId');
  if(r.closed&&a.action==='release')return {released:true,alreadyReleased:true,projectUuid:r.project,note:'已释放任务，保留原窗口和文件'};
  if(a.action==='status'){
   let live=null;
   if(r.win&&!r.closed)try{live=(await windows()).find(w=>w.windowId===r.win&&w.online)}catch{}
   if(!live&&r.ready&&r.win&&r.session&&r.project&&!r.busy&&!r.closed&&!info(r).paused&&preferences().safety.reconnect){
    try{
     const win=await identify(r.session,undefined,undefined,1);
     const found=await windows();
     if(win!==r.win&&!found.some(q=>q.windowId===r.win)&&found.filter(q=>q.projectUuid===r.project&&q.online).length===1&&found.some(q=>q.windowId===win&&q.online&&q.projectUuid===r.project)){
      return await locked(id,async ctx=>{
       must(ctx.row.win===r.win&&ctx.row.ready&&!ctx.row.closed&&!info(ctx.row).paused&&ctx.row.session===r.session&&ctx.row.project===r.project,'绑定已更新');
       await setup(ctx,{windowId:win,confirmedUuid:r.project},false);
       const row=ctx.patch({session:r.session,stage:'原会话已重连，请核对未决操作'});
       return {...info(row),online:true,matched:true,reconnected:true,replayed:false};
      });
     }
    }catch(err){return {...info(getLane(id)),online:false,matched:false,reconnectError:String(err.message).slice(0,160)}}
   }
   return {...info(r),busy:!!r.busy,online:!!live,matched:!!live&&!!r.project&&r.project===live.projectUuid};
  }
  if(a.action==='pause'||a.action==='resume')return toggle(id,a.action==='pause');
  try{return await locked(id,async ctx=>{
   if(a.action==='release'){
    must(!checkpoints74().length,'有未结束的设计断点，先在原对话继续或按明确授权取消，保留图纸');
    if(!ctx.row.ready&&ctx.row.requestId){
     const request=stateGet('project65:'+ctx.row.requestId);
     must(!['submitted','pending','opening'].includes(request?.phase),'创建或打开结果尚未核实。请用原 workspaceId recover，勿重新创建');
    }
    ctx.slot.design.close();sessions.delete(id);
    ctx.patch({closed:true,busy:null,stage:'已释放'});
    return {released:true,projectUuid:ctx.row.project,note:'仅释放绑定，窗口和工程保留'};
   }
   must(fresh||a.action==='recover','未知任务动作');
   must(!info(ctx.row).paused,'先恢复该任务');
   return setup(ctx,a,fresh);
  })}catch(e){
   const row=getLane(id);
   if(row&&!row.closed&&!row.busy&&fresh&&row.mode==='attach'&&!row.ready){
    const ctx=lease(id);ctx.patch({closed:true,busy:null});sessions.delete(id);
   }else if(row&&!row.closed&&!row.busy&&!row.ready){
    const ctx=lease(id);try{ctx.patch({stage:'待核实窗口或工程'})}finally{ctx.end()}
   }
   throw Error(JSON.stringify({error:e.message,...info(getLane(id)),next:'保留原编号，先查 status 和 list，未确认时不得重放'}));
  }
 }
 async function run(name,args,dispatch){
  const {workspaceId,...rest}=args;
  if(!workspaceId){
   if(scopedTools.has(name)&&!['eda_connection','eda_api_list'].includes(name)&&!(name==='eda_inventory'&&!['verify','prefer'].includes(args.action))&&lanes().length)
    throw Error('独立任务必须携带本对话 workspaceId，新对话请 eda_workspace new。禁止猜测其他窗口。');
   return dispatch(rest);
  }
  must(scopedTools.has(name),'此工具无需 workspaceId');
  return locked(workspaceId,async ctx=>{
   const r=ctx.row;
   must(r.ready&&!info(r).paused,'请先查 eda_workspace status，待恢复绑定或解除暂停');
   if(ctx.slot.design.isStale760()){
    sessions.delete(r.id);
    throw Error('原设计会话已交接，已丢弃旧缓存。请在持有任务的对话查 status 后继续');
   }
   const action=name==='eda_design'?rest.action:name;
   must(!['eda_project_create','reserve'].includes(action),'已绑定工程，直接 begin，勿重复建工程');
   if(rest.requestId||rest.details?.requestId)must((rest.requestId||rest.details.requestId)===r.requestId,'requestId 不属于当前对话');
   if(['begin','rework'].includes(action)){
    must(!checkpoints74().length,'本对话已有断点，先 continue，禁止重复启动');
    if(action==='begin'&&rest.details?.mode!=='modify'){
     must(r.mode==='new'&&r.requestId,'当前绑定为已有工程，请核实原图后 rework');
     rest.details={...rest.details,requestId:r.requestId,projectName:r.name};
    }
   }
   if(name==='eda_call'&&/\.(openProject|createProject|closeProject|deleteProject|switchWorkspace|openProjectInEditor)$/i.test(rest.path||''))throw Error('独立窗口禁止改绑或重建工程');
   if(name==='eda_call'&&/^eda\.dmt_(Project|Workspace|Team|Folder)\./i.test(rest.path||'')&&!/\.(get|list|is|check|wait)/i.test(rest.path))throw Error('独立对话不允许修改其他工程、工作区或团队');
   if(name==='eda_design'&&rest.details?.confirmedUuid)must(rest.details.confirmedUuid===r.project,'指定工程与当前对话不符');
   if(stages[action])ctx.patch({stage:stages[action]});
   try{
    const result=await dispatch(rest);
    const record=checkpoints74()[0];
    const elapsed=record?.started850?Math.max(0,Math.floor((Date.now()-record.started850)/60000)):null;
    const overview850=record?'已放 '+record.placed850+' 件  ·  待核 '+record.pending850+' 件  ·  复查 '+record.rounds+'/2'+(elapsed==null?'':'  ·  '+elapsed+' 分钟')+(record.score850!=null?'  ·  '+record.score850+' 分':''):undefined;
    ctx.patch({task:record?.taskId||null,overview850,stage:result.isError?'需核对':action==='finish'&&!record?'已完成':action==='cancel'&&!record?'已取消':ctx.row.stage});
    if(!result.isError&&['finish','cancel'].includes(action)&&!record&&ctx.row.ready){
     ctx.slot.design.close();sessions.delete(r.id);
     ctx.patch({closed:true,busy:null,stage:action==='finish'?'已完成':'已取消'});
    }
    return result;
   }catch(e){ctx.patch({stage:'需核对'});throw e}
  });
 }
 return {run,control,close};
}
