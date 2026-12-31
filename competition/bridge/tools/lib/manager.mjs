import {scope,bookKey} from './scope760.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {stateGet,stateSet} from './parts.mjs';
import {origin,policy} from './plugin.mjs';
import {cliProject} from './project-cli.mjs';
export const capabilities=['status','pipeline','brief','schLayout','pinReview','impact','boardReport','journey','resume','continue','readback_resolve','track','library','calc','worklist','decision','study','netdraft','diagnose','coach','sheet_check','newSheet','edit_scan','edit','edit_apply','undo_move','trim','refill','drc','figure','pinmap','align','align_apply','netplan','schwire','netcheck','tracecheck','begin','cancel','project','search','references','schematic','quality','importChanges','rework','netRules','stageCheck','silkSpread','pcbAudit','antennaKeepout','region','stackup','planeFanout','teardrop','usage','copperPlan','placementRecovery','schframe','unframe','outline','preview','apply','revalidate','connectivity','routing','trace','via','stitch','pour','remove','review','finish'];
export function compatible(info){
 return !!info&&info.extensionId===policy.uuid&&info.version===origin.version&&info.policyId===origin.policyId&&['project-operation','board-acceptance','quality-check','manual-segment','coach','diagnose','schematic-tools','edit-scan','sheet-check','refill','inspect-scene','pcb-audit','placement-check','antenna-keepout','spread-labels'].every(k=>info.commands?.includes(k));
}
export async function requireVersion(call){
 const p=await call('ping');
 if(!compatible(p))throw Error('版本或能力不匹配，已阻止写入。MCP '+origin.version+' / EDA 扩展 '+(p?.version||'未知')+'。请使用同包安装入口并在 EDA 更新同包扩展，重新连接。');
}
const need=(b,m)=>{if(!b)throw Error(m)};
const sleep=n=>new Promise(r=>setTimeout(r,n));
const digest=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
const safe=s=>String(s||'').trim().normalize('NFKC').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,40);
export function manager(call,cli=cliProject,wait=sleep){
 const op=(op,a)=>call('project-operation',{...a,op});
 async function run(job,a={}){
  await requireVersion(call);
  need(!a.requestId||!job.requestId||a.requestId===job.requestId,'本任务已绑定其他 requestId，不切换工程');
  const request=a.requestId||job.requestId;
  if(request)need(typeof request==='string'&&/^[a-zA-Z0-9-]{6,80}$/.test(request),'无效的 requestId');
  const prior=request?stateGet('project65:'+request):null;
  if(request)need(prior&&(prior.workspace760||'')===bookKey(),'请求不属于本对话，不新建');
  const title=safe(a.name||prior?.title||job.projectName||job.scope);
  need(title,'请提供工程名称');
  const ctx=await op('context',{team:prior?.team||a.team,workspace:prior?.workspace});
  const folder=prior?.folder||a.folder||null;
  const idx='pending65:'+digest([...(bookKey()?[bookKey()]:[]),ctx.workspace,ctx.team,folder,title.replace(/\s/g,'').toLowerCase()]);
  const pending=stateGet(idx);
  let r=prior||(pending?stateGet('project65:'+pending):null);
  if(!prior&&pending)need(r&&r.requestId===pending,'旧请求索引需要核查，未创建。保留任务，用 eda_project_lookup 核对原 requestId');
  if(r&&r.index===idx&&r.title!==title){
   throw Error('工程名归一化后与原请求相同，未新建。不要 cancel 或改名重试。先 eda_project_lookup 核实 requestId='+r.requestId+'，核对原工程 UUID 和 status.checkpoints。仅同一目标使用原 requestId 或 continue 恢复。');
  }
  if(r)need(r.index===idx&&r.title===title&&(!a.team||a.team===r.team)&&(!a.folder||a.folder===r.folder),'工程请求与待恢复目标不一致，不重复建立');
  const save=()=>{r.workspace760=bookKey();stateSet('project65:'+r.requestId,r);if(scope()&&!scope().row.requestId)scope().patch({requestId:r.requestId});job.requestId=r.requestId;job.projectRequest={name:r.name,team:r.team,folder:r.folder,slug:r.slug};job.projectDiagnostic={phase:r.phase,before:r.ids.length,after:r.after,attempts:r.attempts,requestId:r.requestId};};
  if(!r){
   const requestId=randomUUID(),tag=requestId.replaceAll('-','').slice(0,10);
   const base={team:ctx.team,workspace:ctx.workspace,folder};
   let b=await op('list',{...base,name:title});
   const name=bookKey()||b.matches.length?title.slice(0,29)+'-'+tag:title;
   if(name!==title)b=await op('list',{...base,name});
   need(!b.matches.length,'目标工程重名，未写入');
   r={...base,index:idx,title,name,slug:'pcb'+tag,requestId,ids:b.ids,phase:'prepared',attempts:[]};
   save();stateSet(idx,requestId);
  }
  if(request)need(r.phase!=='prepared','未记录发起的创建请求，无法自动补发');
  need(!r.closed,'请求已结束，请勿再次绑定');
  need(!r.owner||r.owner===job.id,'此任务已开始写入，禁止通过重新建工程恢复。请核对原任务状态。');
  save();
  const args=()=>({name:r.name,slug:r.slug,team:r.team,folder:r.folder,workspace:r.workspace,id:r.id,ids:r.ids});
  async function recover(){
   if(r.id){
    need(!r.ids.includes(r.id),'返回 UUID 在基线中已存在');
    const v=await op('verify',args());need(v.verified,'工程身份未通过核验');
    if(r.folder)need((await op('list',args())).matches.includes(r.id),'文件夹归属待核实');
    return true;
   }
   const b=await op('list',args());r.after=b.ids.length;
   const matches=b.matches.filter(x=>!r.ids.includes(x));
   need(matches.length<=1,'存在多个同名新增工程，停止写入');
   if(matches.length===1){
    r.id=matches[0];save();
    return recover();
   }
   return false;
  }
  for(const channel of (request?[]:(bookKey()?['api','template']:['api','cli','template']))){
   if(r.id||['submitted','pending','failed'].includes(r.phase))break;
   if(r.attempts.some(t=>t.channel===channel))continue;
   if(channel!=='api'){
    need(r.phase==='confirmed-failure','尚未排除前次写入');
    if(await recover())break;
    need(JSON.stringify((await op('list',args())).ids)===JSON.stringify(r.ids),'工程列表已变动，不再提交');
   }
   r.phase='submitted';const attempt={channel,result:'pending'};r.attempts.push(attempt);save();
   let res;
   try{res=channel==='cli'?await cli(args()):await op(channel==='api'?'create':'template',args());}
   catch(e){res={result:'unknown'};attempt.message=String(e.message).slice(0,180)}
   attempt.result=res?.result||'unknown';
   if(res?.id&&typeof res.id==='string')r.id=res.id;
   r.phase='pending';save();
   if(r.id)break;
   const failed=['failed','unsupported','unavailable'].includes(attempt.result);
   for(const ms of [250,750,1500,2500]){await wait(ms);if(await recover())break}
   if(r.id||!failed)break;
   r.phase=channel==='template'?'failed':'confirmed-failure';save();
  }
  let verified=false;
  for(const ms of [0,350,900,1800,2700]){
   if(ms)await wait(ms);
   try{if(await recover()){verified=true;break}}catch(e){if(ms===2700)throw e}
  }
  save();
  need(verified,r.phase==='failed'?'所有受支持的创建方式均失败，保留诊断。':'创建结果待核实，不重复提交。用原 requestId 继续查询。');
  job.project=r.id;job.pendingOpen=true;
  let here=await op('context',args());
  if(here.current!==r.id){
   if(!r.openSent){
    r.phase='opening';r.openSent=true;save();
    const resp=await op('open',args()).catch(()=>({opened:null}));
    if(resp?.opened===false){r.openSent=false;r.phase='created';save();throw Error('工程已创建，打开失败。恢复时仅重试打开。')}
   }
   for(let i=0;i<18;i++){await wait(550);try{here=await op('context',args());if(here.current===r.id)break}catch(e){if(i===17)throw Error('切换工程时连接中断，按 requestId 只读恢复')}}
   need(here.current===r.id,'工程已创建，等待目标窗口连接，不重复建工程');
  }
  r.phase='opened';save();
  let tree;
  for(let i=0;i<10;i++){
   try{tree=await op('tree',args())}catch(e){if(i===9)throw e}
   if(tree?.boards?.length||tree?.schematics?.length||tree?.pcbs?.length)break;
   await wait(450);
  }
  need(tree?.project===r.id,'工程树未就绪');
  need(tree?.project===r.id&&Array.isArray(tree.boards)&&Array.isArray(tree.pcbs)&&Array.isArray(tree.schematics),'工程树不完整');
  if(!tree.boards.length&&!tree.schematics.length&&!tree.pcbs.length&&!r.boardSent){
   r.boardSent=true;save();await op('initialize',args());
  }
  for(let i=0;i<10&&(!tree.boards[0]?.pcb?.uuid||!tree.boards[0]?.schematic?.page?.length);i++){
   await wait(450);tree=await op('tree',args());
  }
  need(tree.project===r.id&&tree.boards.length===1&&tree.boards[0]?.pcb?.uuid&&tree.boards[0]?.schematic?.page?.length,'工程已打开，关联原理图或 PCB 未就绪，等待回读。');
  r.phase='ready';delete job.pendingOpen;save();
  return {...tree,requestId:r.requestId,name:r.name,phase:r.phase,attempts:r.attempts};
 }
 return run;
}
export async function lookupProject(call,requestId){
 need(typeof requestId==='string'&&/^[a-zA-Z0-9-]{6,80}$/.test(requestId),'必须提供创建时的 requestId');
 const r=stateGet('project65:'+requestId);
 need(r?.requestId===requestId&&(r.workspace760||'')===bookKey(),'请求不存在或不属于本对话');
 await requireVersion(call);
 const a={workspace:r.workspace,team:r.team,name:r.name,folder:r.folder};
 const listed=await call('project-operation',{...a,op:'list'});
 const candidates=listed.matches.filter(x=>!r.ids.includes(x));
 const id=r.id||(candidates.length===1?candidates[0]:null);
 const result={requestId,name:r.name,project:id,phase:r.phase,listed:!!id&&candidates.includes(id),active:!!id&&listed.current===id,candidateCount:candidates.length,attempts:r.attempts};
 if(!id)return result;
 need(!r.ids.includes(id),'UUID 已在创建前快照中');
 const check=await call('project-operation',{...a,id,op:'verify'});
 need(check.verified,'目标未核实');
 if(!result.active)return {...result,phase:'created'};
 const tree=await call('project-operation',{...a,id,op:'tree'});
 need(tree.project===id,'工程树不匹配');
 return {...result,...tree,phase:tree.boards?.length===1&&tree.boards[0]?.pcb?.uuid&&tree.boards[0]?.schematic?.page?.length?'ready':'opened'};
}
export function seal(job){
 if(!job?.requestId)return;
 const k='project65:'+job.requestId,r=stateGet(k);
 if(!r||r.phase!=='ready')return;
 if(!r.owner){r.owner=job.id;stateSet(k,r);if(stateGet(r.index)===job.requestId)stateSet(r.index,null)}
}
