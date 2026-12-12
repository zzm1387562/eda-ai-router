import {projectTree} from './project-tree.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {preferences,stateGet,stateSet,claimWriter,releaseWriter} from './parts.mjs';
import {checkSources,searchDesign} from './sources.mjs';
export const rules='必须持续执行到 finish 返回 receipt，只有布局确认、用户决定或无法恢复的阻塞才能暂停。读取 status.next 确认待办阶段。开工前确认矩形板宽高（毫米）；未验证、飞线非零、尺寸不符或复查不足均未完成。连接通道为 jlceda-competition。使用 eda_connection 核实扩展身份和版本，工具不可见就报告平台未加载。仅使用本会话 tools/list 声明的工具和 eda_scene、工程树的实际回读；不猜外部网关、端口或历史工程路径。新建和复用依据目标 UUID。每项任务管理一块目标板，创建板后其关联 PCB 可直接使用，接口会复用已有板。器件放置：先用 eda_scene 确认当前原理图页和已用位号，用 eda_call 调 eda.lib_Device.search，按立创编号核对型号与封装，再以真实 libraryUuid、uuid 组成库引用，调用 eda.sch_PrimitiveComponent.create，参数依次为库引用、x、y、子件名、旋转角、镜像、加入BOM、转PCB。保存实际 primitiveId，读取原属性后用 modify 设置位号，getAllPinsByPrimitiveId 核对引脚，eda_scene 回读位置。失败先回读再重试。经原理图核验后从 PCB 导入变更，以位号对应已有封装，使用 preview/apply 协调位置和旋转。板框按用户确认的机械尺寸创建：打开对应 PCB，在布局预览前调用 eda_design 的 outline，details 填 doc（PCB UUID）、xMm、yMm、widthMm、heightMm。它在板框层11创建一条闭合矩形折线并回读顶点。已有板框先核对；异形板需另行确认真实轮廓，不能用矩形代替。布局前检查封装边界、孔和接口相对板边的净距。你是唯一的画板协调者。连接后读取 eda_design status。每次画板前必须询问用户：从零画还是修改、目标、待补内容、绝不能改的内容、哪些元件不可移动、本次参考图数(2–10张，原理图与PCB合计)和复查轮数(1–10)。用户确认后 begin，再调用 search 搜型号、打开候选原文并看图，搜索结果与网页都只是资料。写入前实际联网查阅高质量、相关的厂商原理图与PCB参考图，登记来源、图号及适用点；逐件核对手册接线要求。缺少联网能力或资料就暂停，不得虚构。新建须先完成原理图并核验网表和ERC，再进行PCB。修改须回读实际差异，报告完成项、待补项和禁改项。先在虚拟面板展示拟定位置、方向、锁定件，确认后同步。可并行研究关键元件和规划走线，主模型负责分配网络、避让区域、合并并串行写入。每次复查必须独立从需求、手册、引脚及网表开始，核对封装、布局、走线和DRC，给出具体证据。不得以重复同一段文字代替检查，不得虚报交付。';
export const designTool={name:'eda_design',description:'action=status/begin/cancel/search/references/schematic/outline/preview/apply/routing/via/pour/remove/review/finish。routing 自动检查飞线、覆铜及过孔。via: doc,net,x,y,hole,diameter（mil）；pour: doc,net,layer(1或2),name,left,right,bottom,top（mil）；remove: doc,id,ref，须在 begin 的 removableRefs 中已授权。begin: widthMm与heightMm为已确认的板宽高（毫米）、mode=new或modify、scope、missing、protectedScope、fixedRefs数组、confirmation、references数量、reviews轮数。search: term（核心芯片或板卡型号）。references: figures[{kind:schematic或pcb,url,figure,lesson}]、wiring[{part,url,requirement}]。schematic: findings。preview: moves[{id,x,y,rotation}]，空数组预览现状。review: checks{requirements,wiring,footprints,layout,routing}。',inputSchema:{type:'object',required:['action'],properties:{action:{type:'string'},details:{type:'object',description:'本阶段的上述参数，保存在此对象'}}}};
function need(x,msg){if(!x)throw Error(msg);}
const text=s=>typeof s==='string'&&s.trim().length>0;
const range=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const anchors=s=>hash(s.parts.map(p=>[p.id,p.ref,p.x,p.y,p.rotation,p.layer,p.locked]).sort((a,b)=>a[0].localeCompare(b[0])));
function url(s){try{return ['https:','http:'].includes(new URL(s).protocol);}catch{return false;}}
export function designSession(hub,validateSources=checkSources,search=searchDesign){
 const owner=randomUUID();
 let job=null,busy=false;
 const inspectionIds=new Map();
 const call=(n,a)=>hub().call(n,a);
 const invoke=(n,a=[])=>hub().invoke('eda.'+n,a);
 const tree=projectTree(call,invoke);
 async function verify(kind){
  const doc=await call('current-doc');need(doc?.documentType===(kind==='pcb'?3:1),'请打开对应设计文档');
  const raw=await invoke(kind==='pcb'?'pcb_Net.getNetlist':'sch_Netlist.getNetlist');const net=typeof raw==='string'?JSON.parse(raw):raw;
  const count=Object.keys(net?.components||{}).length;need(count,'网表没有器件');
  const issues=await invoke(kind+'_Drc.check',[true,false,true]);need(Array.isArray(issues),'未取得规则检查明细');
  const components=Object.values(net.components).filter(p=>p.props?.['Convert to PCB']!=='no');
  const connections=components.flatMap(p=>Object.values(p.pinInfoMap||{}).filter(v=>v.net).map(v=>[p.props?.Designator,v.number,v.net].join('|'))).sort();
  const parts=components.map(p=>({ref:p.props?.Designator,model:p.props?.['Manufacturer Part'],code:p.props?.['Supplier Part'],name:p.props?.Name})); 
  need(connections.length,'网表没有已连接的引脚，请核对连线及网表格式');
  return {doc:doc.uuid,connectivity:hash(connections),parts,net:hash(net),count,issueCount:issues.length,issues:issues.slice(0,10)};
 }
 async function openDoc(uuid){
  if((await call('current-doc'))?.uuid===uuid)return;
  await tree.openDocument([uuid],()=>invoke('dmt_EditorControl.openDocument',[uuid]));
  for(let i=0;i<20;i++){if((await call('current-doc'))?.uuid===uuid)return;await new Promise(r=>setTimeout(r,100));}
  throw Error('无法切换至目标文档');
 }
 async function snapshot(){
  const doc=await call('current-doc');if(![1,3].includes(doc?.documentType))return null;
  const src=await invoke('sys_FileManager.getDocumentSource');need(typeof src==='string'&&src.length>9,'无法读取文档内容，不能验证修改');
  return {id:doc.uuid,hash:hash(src)};
 }
 function coverage(parts){
  const ids=new Set(job.wiring.map(w=>w.part.toLowerCase().trim()));
  const missing=parts.filter(p=>![p.ref,p.model,p.code,p.name].some(v=>typeof v==='string'&&ids.has(v.toLowerCase().trim())));need(!missing.length,'请为以下器件补充接线资料（位号、型号或编号）：'+missing.map(p=>p.ref).join('、'));
 }
 function dimensions(outline){
  need(outline&&['widthMm','heightMm'].every(k=>Number.isFinite(outline[k])&&Math.abs(outline[k]-job[k])<=0.01),'实测板框尺寸与任务确认值不符（容差 0.01 mm）');
 }
 async function evidence(v){
  const board=await call('board-acceptance',{doc:v.doc});
  dimensions(board?.outline);
  need(board.unrouted===0&&Number.isInteger(board.footprints)&&board.footprints>0,'未验证：缺少飞线或实际封装证据');
  const scene=await call('scene');
  need(scene.document?.uuid===v.doc&&scene.parts.length===board.footprints&&anchors(scene)===job.pose,'目标布局或实际封装已变化，请重新预览');
  const refs=new Set(scene.parts.map(p=>p.ref));
  need(v.parts.every(p=>refs.has(p.ref)),'网表位号与实际封装不一致');
  return board;
 }
 async function context(){need(job&&!job.finished,'须先确认任务并调用 begin');if(job.project)need((await call('current-project'))?.uuid===job.project,'工程已变化，请重新确认');}
 function retirePreview(){
  if(!job?.preview)return;
  const key='layout:'+job.preview, p=stateGet(key);
  if(p&&['pending','approved'].includes(p.status))stateSet(key,{...p,status:'superseded'});
  delete job.preview;
 }
 function layoutParts(s){
  return s.parts.map(p=>({...p,locked:!!p.locked||!!job?.fixedRefs.some(ref=>ref.toUpperCase()===p.ref.toUpperCase())}));
 }
 async function panel(id,p,open){
  const moves=new Map(p.moves.map(m=>[m.id,m]));
  const view={doc:p.doc,status:p.status,url:'http://127.0.0.1:49632/layout?id='+id,
   parts:p.parts.map(({id,ref,layer,x,y,rotation,locked})=>{
    const m=moves.get(id);
    return {id,ref,layer,locked,original:{x,y,rotation},proposed:m?{x:m.x,y:m.y,rotation:m.rotation}:{x,y,rotation}};
   })};
  if(open){
   try{await call('open-layout-preview',{id,doc:p.doc});view.openRequested=true;}
   catch{view.openRequested=false;}
  }
  return {...view,instruction:p.status==='pending'?'向用户展示 url，等待其在此页确认。用 eda_open_workbench status 读取结果。':p.status==='approved'?'用户已经确认，可调用 apply 并核对回读。':'当前页面仅供查看；更新位置需提交 preview。'};
 }
 async function workbench(open){
  const s=await call('scene');
  if(s.mode!=='pcb'){
   if(s.document?.documentType===1&&open)await call('open-workbench');
   return {mode:s.document?.documentType===1?'schematic':'no-board',scene:s,instruction:'PCB 布局需要打开目标 PCB。新建任务先完成原理图。'};
  }
  const draft=job?.preview&&stateGet('layout:'+job.preview);
  if(draft?.doc===s.document.uuid){
   if(['pending','approved'].includes(draft.status)&&anchors(s)!==draft.baseline){
    draft.status='stale';stateSet('layout:'+job.preview,draft);
   }
   return panel(job.preview,draft,open);
  }
  const p={doc:s.document.uuid,parts:layoutParts(s),moves:[],status:'readonly'};
  if(!inspectionIds.has(p.doc))inspectionIds.set(p.doc,randomUUID());
  const inspectionId=inspectionIds.get(p.doc);
  stateSet('layout:'+inspectionId,p);
  return panel(inspectionId,p,open);
 }
 async function step(action,a){
  if(action==='finish'&&job?.finished)return {finished:true,receipt:job.receipt};
  if(action==='status'){
   const next=!job?'begin':job.finished?'completed':job.readback?'eda_scene':!job.searches?.length?'search':!job.sources?'references':job.mode==='new'&&!job.sch?'schematic':!job.layout?(job.preview?'apply or preview':'outline or preview'):job.routingSupported&&!job.routingChecked?'routing':job.rounds.length<job.required?'review':'finish';
   return {defaults:preferences(),task:job,next,rules,work:['routing','review'].includes(next)?'先逐网布通。需要换层或回流连接就使用 via，按电源回流方案使用 pour，检查实际填充、剩余飞线及 DRC 后进入 review。':next==='outline or preview'?'先读目标 PCB 和板框层，缺框时主动调用 outline，然后排布封装并提交 preview。':'按当前阶段继续；已有任务范围内的操作无需用户逐项发令。'};
  }
  if(action==='cancel'){if(job){retirePreview();releaseWriter(owner);job=null;}return {cancelled:true};}
  if(action==='begin'){
   need(!job||job.finished,'当前设计尚在进行；请先完成或明确取消任务');
   need(['new','modify'].includes(a.mode)&&[a.scope,a.missing,a.protectedScope,a.confirmation].every(text)&&Array.isArray(a.fixedRefs)&&a.fixedRefs.every(text),'请先询问并记录任务类型、范围、待补项、禁改项及固定元件');
   need(range(a.references,2,10)&&range(a.reviews,1,10),'请确认参考图数 2–10 和复查轮数 1–10');
   need([a.widthMm,a.heightMm].every(n=>Number.isFinite(n)&&n>0),'先确认板框实际宽、高（毫米）');
   const info=await call('ping');need(info?.extensionId==='6f9852cc07e64c5098e663e711afbd7a'&&info.commands?.includes('board-acceptance'),'请连接支持交付验收的 AI 布线助手扩展（0.61.0 或更新）');
   const current=await call('current-project');need(a.mode==='new'||current?.uuid,'修改前请打开目标工程');
   need(a.removableRefs===undefined||(Array.isArray(a.removableRefs)&&a.removableRefs.every(text)),'removableRefs 应是已同意删除的位号数组');
   claimWriter(owner);
   job={id:randomUUID(),mode:a.mode,scope:a.scope,missing:a.missing,protectedScope:a.protectedScope,fixedRefs:a.fixedRefs,removableRefs:a.removableRefs||[],routingSupported:info.commands.includes('board-routing'),confirmation:a.confirmation,refs:a.references,required:a.reviews,project:current?.uuid,widthMm:a.widthMm,heightMm:a.heightMm,rounds:[],writes:0,baselines:{}};return job;
  }
  await context();need(!job.readback,'上次写入结果不明确，请先用 eda_scene 回读原文档');
  if(action==='search'){const results=await search(a.term);job.searches??=[];job.searches.push({term:a.term,at:new Date().toISOString()});return results;}
  if(action==='references'){
   need(job.searches?.length,'请先调用 search 实际联网检索参考图');
   const f=a.figures;need(Array.isArray(f)&&f.length===job.refs&&f.every(i=>url(i.url)&&text(i.figure)&&text(i.lesson)&&['pcb','schematic'].includes(i.kind))&&new Set(f.map(i=>new URL(i.url).href.split('#')[0]+'#'+i.figure.trim().toLowerCase())).size===f.length&&new Set(f.map(i=>i.kind)).size===2,'请登记足量且覆盖两类的参考图与借鉴点');
   need(Array.isArray(a.wiring)&&a.wiring.length&&a.wiring.every(w=>url(w.url)&&text(w.part)&&text(w.requirement)),'缺少器件接线资料');
   need(a.wiring.length<=500,'请按型号合并接线资料');
   job.online=await validateSources([...f,...a.wiring]);retirePreview();job.sources=f;job.wiring=a.wiring;job.routingChecked=false;job.rounds=[];job.sch=null;job.layout=false;return {registered:f.length};
  }
  need(job.sources,'先联网检索、查看图纸并登记证据');
  if(action==='outline'){
   need(job.mode==='modify'||job.sch,'先完成原理图核验');
   const before=await snapshot();need(before&&before.id===a.doc,'请打开指定 PCB');job.baselines[a.doc]??=before.hash;
   job.routingChecked=false;job.rounds=[];job.layout=false;
   dimensions(a);retirePreview();job.readback={doc:a.doc};const result=await call('board-outline',a);const end=await snapshot();need(end?.id===a.doc&&end.hash!==before.hash,'板框文档变化未验证');
   job.readback=null;job.writes++;return result;
  }
  if(action==='routing'){
   need(job.layout,'先确认布局');
   const doc=job.layout;const data=await call('board-routing',{doc});
   job.routingChecked=data.readyForReview===true;return data;
  }
  if(['via','pour','remove'].includes(action)){
   const s=await call('scene');
   need(a.doc&&s.document?.uuid===a.doc,'请核对目标文档 UUID');
   const pcb=s.mode==='pcb';
   if(action==='remove'){
    const part=s.parts.find(p=>p.id===a.id);
    need(part&&part.ref===a.ref&&job.removableRefs.includes(a.ref),'须为任务已授权删除的位号及当前图元 ID');
    need(!part.locked&&!job.fixedRefs.some(r=>r.toUpperCase()===a.ref.toUpperCase()),'不能删除固定件');
    if(pcb){
     need(job.sch&&!job.sch.parts.some(p=>p.ref===a.ref),'先在目标原理图移除并核验，再同步；只处理仍然残留的封装');
     const project=await call('project-tree',{project:job.project});
     const pages=project.boards.find(b=>b.pcb?.uuid===a.doc)?.schematic?.page;
     need(pages?.length===1&&pages[0].uuid===job.sch.doc,'无法用已核验的单页原理图证明该封装属于本板残件');
     try{await openDoc(job.sch.doc);const v=await verify('sch');need(v.net===job.sch.net&&!v.issueCount,'原理图已变化，请重新核验');}
     finally{await openDoc(a.doc);}
     const again=await call('scene');need(again.document?.uuid===a.doc&&anchors(again)===anchors(s),'目标封装已变化，请重新核对');
    }
   }else{
    need(pcb&&job.layout===a.doc&&anchors(s)===job.pose,'先确认目标 PCB 布局');
    need((await call('ping')).commands?.includes('board-copper'),'请在 EDA 导入支持覆铜与过孔的 0.64 扩展');
   }
   const before=await snapshot();need(before?.id===a.doc,'写入前目标文档已切换');
   job.baselines[a.doc]??=before.hash;job.routingChecked=false;job.rounds=[];job.readback={doc:a.doc};
   let result;
   if(action==='remove'){
    retirePreview();job.layout=false;if(!pcb)job.sch=null;
    await invoke((pcb?'pcb':'sch')+'_PrimitiveComponent.delete',[a.id]);
    const after=await call('scene');
    need(after.document?.uuid===a.doc&&!after.parts.some(p=>p.id===a.id)&&!(await invoke((pcb?'pcb':'sch')+'_PrimitiveComponent.getAllPrimitiveId')).includes(a.id),'删除后仍未验证');
    result={removed:a.id,ref:a.ref,doc:a.doc};
   }else result=await call('board-copper',{...a,action});
   const end=await snapshot();need(end?.id===a.doc,'操作后目标文档已变化');
   if(end.hash!==before.hash)job.writes++;
   job.readback=null;return result;
  }
  if(action==='schematic'){need(text(a.findings),'请提交逐网核查结论');const v=await verify('sch');coverage(v.parts);job.sch=v.issueCount?null:{...v,findings:a.findings};return v;}
  if(action==='preview'){
   need(job.mode==='modify'||job.sch,'先完成原理图核验');
   const s=await call('scene');need(s.mode==='pcb'&&s.parts.length,'请先同步封装并打开 PCB');need(Array.isArray(a.moves),'缺少布局数组');
   dimensions(await call('board-acceptance',{doc:s.document.uuid,outlineOnly:true}));
   const seen=new Set();for(const m of a.moves){const p=s.parts.find(p=>p.id===m.id);need(p&&!seen.has(m.id)&&[m.x,m.y,m.rotation].every(Number.isFinite),'无效或重复的封装');seen.add(m.id);need(!p.locked&&!job.fixedRefs.some(ref=>ref.toUpperCase()===p.ref.toUpperCase()),'不可移动固定元件');}
   const poses=new Set();
   for(const p of s.parts){const m=a.moves.find(m=>m.id===p.id)||p,key=[p.layer,m.x,m.y].join('/');need(!poses.has(key),'同层封装中心重合，请调整布局');poses.add(key);}
   const missing=job.fixedRefs.filter(ref=>!s.parts.some(p=>p.ref.toUpperCase()===ref.toUpperCase()));
   need(!missing.length,'当前 PCB 找不到已声明的固定位号：'+missing.join('、'));
   retirePreview();job.preview=randomUUID();job.layout=false;job.routingChecked=false;job.rounds=[];
   const p={doc:s.document.uuid,baseline:anchors(s),parts:layoutParts(s),moves:a.moves.map(({id,x,y,rotation})=>({id,x,y,rotation})),status:'pending'};
   stateSet('layout:'+job.preview,p);
   return panel(job.preview,p,true);
  }
  if(action==='apply'){
   need(job.mode==='modify'||job.sch,'先完成原理图核验');
   const p=stateGet('layout:'+job.preview);need(p?.status==='approved','请先在虚拟面板确认');
   const s=await call('scene');need(s.document.uuid===p.doc&&anchors(s)===p.baseline,'画布已变化，请重新预览');
   dimensions(await call('board-acceptance',{doc:p.doc,outlineOnly:true}));
   p.status='applying';stateSet('layout:'+job.preview,p);job.routingChecked=false;job.rounds=[];job.layout=false;
   const before=await snapshot();if(before)job.baselines[before.id]??=before.hash;
   job.readback={doc:p.doc};
   for(const m of p.moves){await invoke('pcb_PrimitiveComponent.modify',[m.id,{x:m.x,y:m.y,rotation:m.rotation}]);}
   const after=await call('scene');need(after.document.uuid===p.doc&&p.moves.every(m=>after.parts.some(q=>q.id===m.id&&q.x===m.x&&q.y===m.y&&(q.rotation-m.rotation)%360===0)),'坐标回读不符，请重新核对');
   const end=await snapshot();if(before&&end?.id===before.id&&end.hash!==before.hash)job.writes++;
   job.readback=null;p.status='applied';stateSet('layout:'+job.preview,p);job.layout=p.doc;job.pose=anchors(after);return {verified:p.moves.length,doc:p.doc};
  }
  if(action==='review'){
   if(job.routingSupported){const r=await call('board-routing',{doc:job.layout});need(r.readyForReview,'先处理 routing 返回的飞线或空覆铜区域');job.routingChecked=true;}
   const prior=job.rounds;job.rounds=[];
   need(job.layout&&['requirements','wiring','footprints','layout','routing'].every(k=>text(a.checks?.[k])),'需先确认布局并完整提交五项复查证据');
   need(!prior.some(r=>hash(r.checks)===hash(a.checks)),'请提供本轮独立复查证据');
   need((await call('current-doc'))?.uuid===job.layout,'请打开已确认的 PCB');need(anchors(await call('scene'))===job.pose,'布局已变化，请重新预览并确认');
   if(job.sch){
    try{await openDoc(job.sch.doc);const sch=await verify('sch');coverage(sch.parts);need(!sch.issueCount&&sch.net===job.sch.net,'原理图变化或 ERC 出错，请重新核验');}
    finally{await openDoc(job.layout);}
   }
   const v=await verify('pcb');coverage(v.parts);if(job.sch)need(v.connectivity===job.sch.connectivity,'原理图与 PCB 引脚网络不一致');need(v.doc===job.layout,'复查 PCB 与确认布局不一致');
   if(!v.issueCount){const board=await evidence(v);const stamp=await snapshot();need(stamp?.id===v.doc,'复查目标已变化');job.rounds=[...prior.filter(r=>r.stamp===stamp.hash),{...v,board,stamp:stamp.hash,checks:a.checks}];}
   return {...v,rounds:job.rounds.length,target:job.required};
  }
  if(action==='finish'){need(job.writes&&job.rounds.length>=job.required,'尚无实际写入或复查未达指定轮数');const v=await verify('pcb');need(!v.issueCount&&v.doc===job.layout&&v.net===job.rounds.at(-1).net,'最终网表或检查结果变化');need((await snapshot())?.hash===job.rounds.at(-1).stamp,'最后一次复查后 PCB 已变化，请重新复查');if(job.mode==='modify'){
    const target=job.layout;let changed=false;
    try{for(const [doc,start] of Object.entries(job.baselines)){await openDoc(doc);const end=await snapshot();need(end?.id===doc,'无法回读修改文档');if(end.hash!==start)changed=true;}}
    finally{await openDoc(target);}
    need(changed,'未检测到保留的文档修改');
   }
   if(job.sch){
    try{await openDoc(job.sch.doc);const sch=await verify('sch');need(!sch.issueCount&&sch.doc===job.sch.doc&&sch.net===job.sch.net,'原理图在复查后有变化');}
    finally{await openDoc(job.layout);}
   }
   const board=await evidence(v);
   const last=await snapshot();need(last?.id===v.doc&&last.hash===job.rounds.at(-1).stamp,'交付回读期间 PCB 已变化');
   job.receipt={taskId:job.id,project:job.project,pcb:v.doc,mode:job.mode,scope:job.scope,protectedScope:job.protectedScope,outline:board.outline,footprints:board.footprints,unrouted:board.unrouted,drcIssues:v.issueCount,reviews:job.rounds.length,required:job.required,documentHash:last.hash};
   job.finished=true;releaseWriter(owner);return {finished:true,receipt:job.receipt};}
  throw Error('未知设计阶段');
 }
 async function serial(fn){need(!busy,'已有设计操作正在进行');busy=true;try{return await fn();}finally{busy=false;}}
 async function scene(){
  const s=await call('scene');
  if(job?.readback){need(s?.document?.uuid===job.readback.doc,'请打开原文档后重新回读');job.readback=null;}
  return s;
 }
 return {workbench:open=>serial(()=>workbench(open)),scene:()=>serial(scene),step:x=>serial(()=>step(x.action,x.details||{})),invoke:(path,args,run)=>serial(async()=>{
  const suffix=path.split('.').at(-1);
  if(/^(get|is|list|search|check)/i.test(suffix))return run();
  if(path==='eda.dmt_EditorControl.openDocument')return tree.openDocument(args,run);
  if(path==='eda.dmt_Project.openProject')return tree.openProject(job,args[0],run);
  if(path==='eda.dmt_Project.createProject'&&job?.projectIntent&&!job.finished&&job.sources)return tree.createProject(job,args,run);
  await context();need(!job.readback,'上次写入结果不明确，须先用 eda_scene 回读原文档');need(job.sources,'写入前请完成参考图及接线资料登记');
  if(path==='eda.sch_PrimitiveComponent.delete')throw Error('使用 remove 按已授权的位号删除并回读');
  if(path==='eda.sch_PrimitiveComponent.modify'&&['x','y','rotation'].some(k=>Object.hasOwn(args[1]||{},k))){
   const s=await call('scene');const p=s.parts?.find(p=>p.id===args[0]);need(p&&!p.locked&&!job.fixedRefs.some(ref=>ref.toUpperCase()===p.ref.toUpperCase()),'原理图目标未找到或为固定件');
  }
  if(path==='eda.dmt_Project.createProject')return tree.createProject(job,args,run);
  if(path==='eda.dmt_Board.createBoard')return tree.ensureBoard(job,args,false);
  if(path==='eda.dmt_Pcb.createPcb'){need(job.mode==='modify'||job.sch,'先完成原理图核验');return tree.ensureBoard(job,args,true);}
  if(path.startsWith('eda.pcb_')||path.startsWith('eda.dmt_Pcb.')){
   need(job.mode==='modify'||job.sch,'必须先通过原理图核验');
   if(path.startsWith('eda.pcb_')&&path!=='eda.pcb_Document.importChanges'){need(job.layout&&(await call('current-doc'))?.uuid===job.layout,'先预览并确认当前 PCB 布局');}
   need(!/^eda\.pcb_PrimitiveComponent\.(modify|delete)/i.test(path),'元件位置、方向通过布局草案同步；直接删除或移动封装已拦截');
  }
  need(!['eda.sys_FileManager.setDocumentSource','eda.pcb_Document.importAutoLayoutJsonFile','eda.pcb_Primitive.delete','eda.pcb_Net.setNetlist'].includes(path),'该接口可能覆盖既有布局，须经受控流程修改');
  if(path==='eda.pcb_Document.importChanges'){const existing=await call('scene');need(existing.mode==='pcb'&&!(existing.parts||[]).some(p=>p.locked||job.fixedRefs.some(ref=>ref.toUpperCase()===p.ref.toUpperCase())),'已有固定封装，请保留当前布局，逐项更新');job.layout=false;}
  const boardWrite=/^eda\.(sch_|pcb_)/.test(path);
  const before=boardWrite?await snapshot():null;if(before)job.baselines[before.id]??=before.hash;
  if(path.startsWith('eda.sch_')){retirePreview();job.sch=null;job.layout=false;}
  job.routingChecked=false;job.rounds=[];
  if(before)job.readback={doc:before.id};
  const r=await run();if(before){const end=await snapshot();need(end?.id===before.id,'写入后文档变化，请回读');if(end.hash!==before.hash)job.writes++;job.readback=null;}

  return r;
 })};
}
