import {readChapter} from './handbook.mjs';
const tags=[
 '任务 拆分 评估','验收 需求 追踪','电容 去耦 旁路 decoupling','开关 buck boost dc-dc emi','线性 ldo 发热 降压 电源','充电 锂电 电池 供电 powerpath','i2c iic 上拉 scl sda','usb usb-c type-c typec cc 供电','高速 回流 走线 阻抗 差分','stm32 stm32f103 复位','晶振 晶体 osc 时钟','esp32 天线 射频 rf','gnss 北斗 gps 天线','485 rs485','esd tvs 静电 保护','制造 线距 阻抗 叠层 线宽','同步 导入 层数 叠层','drc erc 网表','bom 装配 坐标','电平 接口 容限 电压域 logic','spi 时钟 模式 片选','spi 建立 保持 时序 timing','can canfd 总线','以太网 phy ethernet rj45','ddr ddr4 dqs 存储','adc sar 模拟 采样 rc','触摸 电极 触控 touch','传感器 气压 温湿度 开孔 通风','散热 裸焊盘 qfn 焊接','fpc ffc 屏幕 显示 排线','上电 关断 时序 电源','usb dfu boot 烧录 下载 stm32','测试点 工装 夹具 dft','变更 改版 基线','端口 连接','重试 断线 退避','互斥 进程','握手 恢复 会话'
];
export function library(a={}){
 const term=String(a.term||'').trim().toLowerCase().slice(0,120),terms=term.split(/[\s,，、/]+/u).filter(Boolean);
 const groups=readChapter('evidence').split(/^## /m).slice(1).map((v,i)=>{
  const [heading,scope]=v.trim().split(/\r?\n\r?\n/);
  const sources=[...v.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g)].map(m=>({title:m[1],url:m[2]}));
  return {topic:i+1,heading,scope,sources};
 });
 if(!terms.length&&!a.topic)return {topics:groups.map(g=>g.heading),next:'library 传 topic 序号或 term 关键词'};
 const ranked=groups.map((g,i)=>{
  const tokens=tags[i].split(' '),text=[g.heading,g.scope,...g.sources.map(x=>x.title)].join(' ').toLowerCase();
  let score=0;
  for(const part of terms){
   if(tokens.includes(part))score+=10;
   else if(tokens.some(k=>k.length>=2&&part.includes(k)))score+=5;
   if(text.includes(part))score+=3;
  }
  return {g,score};
 }).filter(x=>a.topic?x.g.topic===a.topic:x.score>0).sort((a,b)=>b.score-a.score);
 return {results:ranked.slice(0,5).map(x=>x.g),next:ranked.length?'逐份打开并核对适用条件，再查本板具体型号，目录不能作为已读证明':'换用较短的协议、工艺或模块关键词，或不传参数查看主题表'};
}
const need=(ok,m)=>{if(!ok)throw Error(m)};
const line=(s,k)=>{need(typeof s==='string'&&s.trim().length>=4&&s.length<=460,'请具体写明 '+k);return s.trim()};
export function track(j,a){
 need(typeof a.id==='string'&&/^[\p{L}0-9_-]{1,40}$/u.test(a.id),'问题 id 使用短名称或编号');
 const log=j.issues76||[],prior=log.find(v=>v.id===a.id);
 need(['open','fixed'].includes(a.state),'state 用 open 或 fixed');
 const v={id:a.id,state:a.state,updated:new Date().toISOString()};
 if(a.state==='fixed'){
  need(prior,'先登记实际问题');Object.assign(v,{target:prior.target,problem:prior.problem,solution:line(a.solution,'修复动作'),proof:line(a.proof,'复测结果')});
  need(v.proof.includes(v.target)&&v.solution!==v.proof,'复测需提及目标，并分别描述修复动作和结果');
 }else{
  need(typeof a.target==='string'&&a.target.trim()&&a.target.length<=100,'填写位号、网名、模块或任务目标');
  Object.assign(v,{target:a.target.trim(),problem:line(a.problem,'问题'),next:line(a.next,'下一步检查或修复')});
 }
 if(!prior)need(log.length<400,'按模块合并记录');
 j.issues76=[...log.filter(x=>x.id!==v.id),v];j.rounds=[];return v;
}
export function openIssues(j){return (j?.issues76||[]).filter(x=>x.state==='open')}
export function forward(j,next,w){
 if(!j)return {action:next,next:next==='inspect-checkpoints'?'核实原工程，调用 continue，禁止新建重复工程':'只读不建工程，设计任务按范围开始'};
 const issues=openIssues(j),base={taskId:j.id,project:j.project,rounds:j.rounds.length,required:j.required,openCount:issues.length,open:issues.slice(0,8),missing:w.missing,unread:w.unread};
 if(j.finished)return {...base,action:'completed',receipt:j.receipt};
 if(j.readback)return {...base,action:'eda_scene',doc:j.readback.doc,operation:j.readback.operation,next:'先核对此文档已写入的结果和对象 ID，不重放写入'};
 if(j.preserveExisting){
  base.preserveExisting=true;
  if(j.mode==='rework')return {...base,action:j.writes?'finish':'eda_scene',next:j.writes?'回读原件、网络和坐标，复核改动，finish 传 checks 和 proofs，固定两轮验收':'只补确定的缺口。核实原图坐标，原理图用 pinmap，PCB 查 routing。禁止删改原件或覆盖重画'};
  if(next==='importChanges')return {...base,action:'eda_scene',next:'核实目标板。续画不做整板导入或覆盖。核对现有网络后再补线'};
  if(['apply','outline or preview'].includes(next))return {...base,action:'coach',next:'先核实板框及原件。原件保持不动，可用空 moves 复核现状，避免移动或重复放置'};
  if(['begin','project','search','references','newSheet','schframe'].includes(next))return {...base,action:'eda_scene',schematicGuide:'保留原有分区、位置和接线，只对明确新增的外围参考原生最小系统。',next:'先按原断点核实本页和已有器件，按需补全缺口。缺资料先核实，不重走新板流程'};
  if(next==='routing')return {...base,action:'routing',next:'按飞线和孤岛补线，先 tracecheck complete:true，遇阻改路径，禁止移动原件'};
 }
 if(j.mode==='rework')return {...base,action:j.writes?'finish':'rework',next:'按原方案修改：不调用 begin、search、references、pinmap、outline。edit_scan 后 edit/edit_apply、trace、via、pour 直接改；改完 drc 或 stageCheck；需要交付时由 finish 传 checks 和 proofs，固定两轮验收'};
 if(j.mode==='new'&&['search','references','schframe','pinmap'].includes(next)&&!j.sch)
  base.schematicGuide=j.preserveExisting?'仅新增部分借鉴最小系统，保留原有分区、位置和接线。':'优先看嘉立创 EDA 同型号原生最小系统。核对封装与实脚，沿用相对布局，新增外设分区。';
 if(['project','search','references'].includes(next))return {...base,action:next};
 if((j.mode==='new'||j.sheetTouched)&&!j.sch){
  if(next==='schframe')return {...base,action:'schframe',next:'全量回读并计算坐标，先 sheet_check 排除标题栏和保留区，空页一次 schframe 核实全部框和左下角标题，再框内放件。旧图不得事后套框'};
  if(!j.plan)return {...base,action:'pinmap',next:'先核实本页是否已按分区完成放件。缺件按门禁补齐，重读 pinmap，按真实脚键 netdraft、netplan'};
  if(j.mode==='new'&&w.missing.includes('电路 decision'))return {...base,action:'decision',next:'按网名登记电路双来源证据'};
  return {...base,action:'netcheck',doc:j.plan.doc,next:'先 schwire complete:true 按问题脚批量补齐，用短线和必要标签避开符号，再检查 sheet_check、drc、quality，提交 schematic'};
 }
 if(w.unread.length)return {...base,action:'study',source:w.unread[0],next:'查看图，登记本板目标及具体应用'};
 if(!j.decisions?.length||w.missing.includes('process'))return {...base,action:'decision',next:'补齐真实目标的决定，核实板厂工艺'};
 if((j.mode==='new'||j.sheetTouched)&&j.sch&&!(j.pcbSynced&&j.pcbSynced.schNet===j.sch.net))return {...base,action:'importChanges',next:'打开目标 PCB 后调用 eda_design importChanges：把原理图变更应用修改到 PCB（force=true 自动导入并回读器件），再登记工艺与 outline、preview'};
 if(!j.layout)return {...base,action:j.preview?'apply':'coach',next:'核对 PCB 导入、板框、固定件和回流。预览通过就自行 apply'};
 const p=j.decisions.find(d=>d.process)?.process;
 if(p&&p.layers!==j.fabricationLayers)return {...base,action:'stackup',next:'核对铜层类型和实际回流。四层见 four-layer。核对后重新 preview、apply'};
 if(j.mode==='new'&&j.layout&&next==='routing'&&j.netRulesDoc!==j.layout)return {...base,action:'netRules',next:'核实主干和回流的载流参数，登记 powerPaths，查 design762'};
 if(j.mode==='new'&&j.layout&&next==='routing'&&j.fabricationLayers===4&&!j.copper762)return {...base,action:'copperPlan',next:'先预览内一地、内二主电源，完成走线后核对顶底覆铜'};
 if(next==='routing')return {...base,action:'routing',next:'查飞线和回流，trace complete:true 批量补缺口。受阻先重排'};
 if(issues.length)return {...base,action:'track',next:'先完成可做的修复与复测，再将已解决项记为 fixed。未解决项不能放行'};
 if(next==='review')return {...base,action:'finish',next:'finish 传 checks 五项及各决策 proofs，固定两轮复查，逐轮读取当前图纸。只修复实际失败项'};return {...base,action:next,next:next==='finish'?'立即核验 finish 真实回执':'独立核对 drc、飞线、五项 checks、逐决定 proofs 后 review'};
}
