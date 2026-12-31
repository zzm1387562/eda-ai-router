// Visual observer only. No additional EDA requests, tool arguments or result bodies on disk.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(process.env.LOCALAPPDATA || '.', 'eda-ai-router', 'pet-0762');
const state = join(dir,'state.json');
const exe = fileURLToPath(new URL('../../pet/RouterPet.exe', import.meta.url));
const context = new AsyncLocalStorage();
const table = new Map();
function group(stage, labels) {
  for (const [key,detail] of Object.entries(labels)) table.set(key,{stage,detail});
}
group(0,{brief:'整理需求与约束',journey:'核对流程进度',begin:'建立设计任务',reserve:'准备工程',project:'打开工程',eda_project_create:'创建工程',eda_project_lookup:'定位工程'});
group(1,{eda_select_part:'比对器件参数',eda_find_parts:'搜索元器件',eda_import_library:'导入元件库',eda_sync_used_parts:'整理已用元件',
  library:'查阅器件资料',search:'检索参考资料',references:'核对参考资料',study:'研读参考设计',figure:'查看资料插图',calc:'核算器件参数',device:'查询元件库'});
group(2,{schLayout:'最小系统分组排版',pinReview:'核对引脚与供电',newSheet:'新建图页',sheet_check:'核对图框与标题栏',schframe:'绘制分区框',netdraft:'起草网络连接',pinmap:'核对器件引脚',
  netplan:'规划电路连接',eda_place_component:'放置原理图元件',align:'预览元件对齐',align_apply:'对齐元件',schwire:'绘制原理图连线',
  netcheck:'检查引脚连接',quality:'核对原理图质量',schematic:'核验原理图',sch:'编辑原理图'});
group(3,{importChanges:'同步原理图到 PCB',netRules:'设置布线规则',outline:'绘制板框',preview:'预览元件布局',apply:'应用元件布局',
  revalidate:'复核元件布局',tracecheck:'预检走线路径',trace:'绘制 PCB 走线',via:'放置过孔',stitch:'添加接地过孔',pour:'绘制覆铜',refill:'重铺铜区',
  stackup:'核对铜层与用途',teardrop:'检查泪滴铜填充',antennaKeepout:'核对天线禁铜区',trim:'修整走线',pcb:'编辑 PCB'});
group(4,{boardReport:'检查电源与实铜',impact:'核对局部影响',pcbAudit:'检查丝印与净距',routing:'核查飞线与回流',connectivity:'检查网络连通性',review:'复核设计与检查项',finish:'核对最终验收回执',completed:'已通过最终验收'});
const flexible = new Map(Object.entries({diagnose:'诊断图纸',silkSpread:'整理位号与丝印',unframe:'整理分区框',rework:'准备修改图纸',edit_scan:'分析元件位置',edit:'预览图纸修改',edit_apply:'应用图纸修改',
  undo_move:'撤回移动',remove:'移除旧对象',coach:'分析设计约束',stageCheck:'核验当前阶段',drc:'检查设计规则',eda_canvas:'查看设计画布',eda_scene:'回读图纸状态',
  readback_resolve:'核实写入结果',decision:'记录设计依据',worklist:'核对待办项',track:'更新问题记录'}));
function epoch40(){try{return Number(readFileSync(join(dir,'epoch40'),'utf8'))||0}catch{return 0}}
let prior40=epoch40();let lastStage = 0;
function classify(key, kind, previous=lastStage) {
  if(table.has(key)) return table.get(key);
  if(!flexible.has(key)) return null;
  const check = key==='drc'||key==='stageCheck';
  const change = ['rework','edit_scan','edit','edit_apply','undo_move','remove'].includes(key);
  const stage = kind==='schematic' ? 2 : check ? 4 : kind==='pcb'||change ? (!change&&previous===4?4:3) : previous;
  return {stage,detail:flexible.get(key)};
}
function action(name,args) {
  if(name==='eda_design') return args.action;
  if(name!=='eda_call') return name;
  const p=String(args.path??'');
  if(/^eda\.lib_/.test(p))return 'device';
  if(/^eda\.(sch|pcb)_Drc\./i.test(p))return 'drc';
  if(/^eda\.(sch|pcb)_/.test(p))return /\.(get|is|list|check)/i.test(p)?'eda_scene':p.slice(4,7);
}
let lastAttempt=0;
function launch(){
  if(process.platform!=='win32'||process.env.EDA_PET_NO_WINDOW==='1'||Date.now()-lastAttempt<4000)return;
  lastAttempt=Date.now();
  if(existsSync(join(dir,'off')))return;
  try{if(Date.now()-statSync(join(dir,'alive')).mtimeMs<5000)return}catch{}
  const child=spawn(exe,['--service'],{detached:true,stdio:'ignore',cwd:fileURLToPath(new URL('../../pet/', import.meta.url))});
  child.on('error',()=>{});child.unref();
}
function publish(event,phase,initial=false){
  try{
    if(!event.info||event.started40<epoch40())return;
    mkdirSync(dir,{recursive:true});
    // A delayed response must not overwrite another client's more recent step.
    if(!initial&&JSON.parse(readFileSync(state,'utf8')).token!==event.token)return;
    const data={...event.info,phase,token:event.token,at:Date.now(),pid:process.pid};
    const temp=join(dir,event.token+'.tmp');
    try{writeFileSync(temp,JSON.stringify(data),{flag:'wx'});renameSync(temp,state)}
    catch{try{unlinkSync(temp)}catch{}return}
    lastStage=data.stage;
    // Window lifetime follows EDA activation, even when no design tool is running.
  }catch{} // Display failures never affect a design operation.
}
export function petStart(){
  const e=context.getStore();
  if(!e||e.started||!e.info)return;
  e.started=true;
  publish(e,'run',true);
  // A per-operation lease also covers long-running DRC and overlapping clients.
  e.busy=join(dir,e.token+'.busy');
  const pulse=()=>{if(e.started40<epoch40())return;try{writeFileSync(e.busy,String(process.pid))}catch{}};
  pulse();e.lease=setInterval(pulse,4000);e.lease.unref();
}
export function petDocument(doc){
  const e=context.getStore();
  if(e?.started&&e.key==='quality'&&[1,3].includes(doc?.documentType)){
    const updated=doc.documentType===3?{stage:4,detail:'核对 PCB 质量'}:table.get('quality');
    if(updated.stage!==e.info.stage){e.info=updated;publish(e,'run')}
  }
  if(e?.started&&flexible.has(e.key)&&[1,3].includes(doc?.documentType)){
    const updated=classify(e.key,doc.documentType===1?'schematic':'pcb');
    if(updated.stage!==e.info.stage){e.info=updated;publish(e,'run')}
  }
  return doc;
}
export function petResult(r){
  const e=context.getStore();
  if(e)e.result=r;
}
function done(e,failed){
  const r=e.result||{};
  if(['status','resume','continue'].includes(e.key)){
    if(failed||r.busy)return;
    const p=r.progress||r;
    if(!p.taskId)return;
    const complete=p.action==='completed'&&!!p.receipt;
    if(e.key==='status'&&!complete){
     try{const st=JSON.parse(readFileSync(state,'utf8'));if(st.phase==='run'&&Date.now()-st.at<30000)return}catch{}
     e.info=classify(p.action)||{stage:lastStage,detail:'已读取任务断点'};
     publish(e,'next',true);return;
    }
    e.info=complete?table.get('completed'):classify(p.action);
    if(e.info)publish(e,complete?'done':'next',true);
    return;
  }
  if(e.key==='cancel'){
    if(!failed&&r.cancelled){e.info={stage:0,detail:'任务已取消'};publish(e,'cancel',true)}
    return;
  }
  if(!e.started)return;
  if(r.stage==='schematic'||r.pcb===false||r.document?.documentType===1)petDocument({documentType:1});
  if(r.stage==='pcb'||r.pcb===true||r.document?.documentType===3)petDocument({documentType:3});
  if(failed||r.error||r.ok===false){publish(e,'error');return}
  if(e.key==='finish'&&r.finished===true&&r.receipt){
    e.info=table.get('completed');publish(e,'done');return;
  }
  const issue=!!r.failed||r.settled===false||r.pass===false||r.report?.pass===false||r.readyForReview===false||r.issueCount>0||r.drc?.issueCount>0||
    r.quality?.pass===false||r.netcheck?.pass===false||r.routing?.readyForReview===false||(e.key==='sheet_check'&&r.count>0);
  if(e.key==='review'&&Number.isInteger(r.rounds)&&Number.isInteger(r.target)&&r.target>0){
    e.info={stage:4,detail:'已通过复查 '+r.rounds+' / '+r.target+' 轮'};
  }
  publish(e,issue?'issue':'step');
}
export async function withPet(name,args,run){
  const stamp40=epoch40();if(stamp40!==prior40){prior40=stamp40;lastStage=0;}
  const key=action(name,args);
  if(key==='worklist')return run();
  if(['resume','continue'].includes(key)&&!args.details?.taskId&&!args.taskId&&name!=='eda_design')return run();
  const kind=name==='eda_call'?(String(args.path).startsWith('eda.sch_')?'schematic':'pcb'):args.details?.kind||args.kind;
  const info=classify(key,kind);
  if(!info&&!['cancel','status','resume','continue'].includes(key))return run();
  const e={key,info,token:randomUUID(),started40:Date.now()};
  return context.run(e,async()=>{
    // For serialized calls the queue itself signals when actual execution begins.
    if(!['eda_design','eda_project_create','eda_scene','eda_canvas','eda_place_component','eda_call'].includes(name))petStart();
    let failed=true;
    try{const result=await run();failed=!!result?.isError;return result}
    finally{
      if(e.lease){clearInterval(e.lease);try{unlinkSync(e.busy)}catch{}}
      try{done(e,failed)}catch{}
    }
  });
}

// Only a live, version-matched EDA extension owns the pet.
let sessionOpen=false,allowThisSession=false,releaseTimer;
const prefPath=join(dir,'eda-auto.json');
export function petPreference(incoming){
 let local={enabled:true,at:0};
 try{
   const p=JSON.parse(readFileSync(prefPath,'utf8'));
   if(typeof p.enabled==='boolean'&&Number.isSafeInteger(p.at))local=p;
 }catch{}
 if(typeof incoming?.enabled==='boolean'&&Number.isSafeInteger(incoming.at)&&incoming.at>local.at&&incoming.at<=Date.now()+60000){
   try{
     mkdirSync(dir,{recursive:true});
     const tmp=join(dir,randomUUID()+'.tmp');
     const next={enabled:incoming.enabled,at:incoming.at};
     writeFileSync(tmp,JSON.stringify(next),{flag:'wx'});renameSync(tmp,prefPath);
     local=next;
   }catch{}
 }
 return local;
}
function clearMarker(name){try{unlinkSync(join(dir,name))}catch{}}
export function petLost(){
 if(!sessionOpen)return;
 clearTimeout(releaseTimer);
 releaseTimer=setTimeout(()=>{
   sessionOpen=false;allowThisSession=false;lastAttempt=0;
   clearMarker('attached');clearMarker('show-pet');clearMarker('off');
 },1100);
 releaseTimer.unref();
}
export function petLink(request,preference){
 try{
   clearTimeout(releaseTimer);
   mkdirSync(dir,{recursive:true});
   const pref=petPreference(preference);
   const active=join(dir,'..','active-pet-version');
   try{const v=readFileSync(active,'utf8').trim().split('.').map(Number);if(v[1]>76||v[1]===76&&v[2]>2)return 'disabled'}catch{}
   if(!sessionOpen){
    writeFileSync(join(dir,'activated'),'1');
    writeFileSync(active,'0.88.1');
   }
   if(!sessionOpen){
     sessionOpen=true;allowThisSession=pref.enabled;
     clearMarker('off');
   }
   if(request==='show'||request==='settings'){
     allowThisSession=true;clearMarker('off');
     writeFileSync(join(dir,'show-pet'),request);
     lastAttempt=0;
   }
   if(!allowThisSession)return 'disabled';
   if(existsSync(join(dir,'off')))return 'hidden';
   writeFileSync(join(dir,'attached'),'1');
   const stamp=statSync(join(dir,'alive'),{throwIfNoEntry:false})?.mtimeMs||0;
   if(Date.now()-stamp<4500)return 'ready';
   launch();return 'missing';
 }catch{return 'missing'}
}
