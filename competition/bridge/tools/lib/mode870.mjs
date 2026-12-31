import {scope} from './scope760.mjs';
import {preferences,checkpoints74,stateGet,stateSet} from './parts.mjs';
import {readChapter} from './handbook.mjs';
import {pending870} from './swap870.mjs';
import {identify} from '../../pet/session.mjs';
const modes=['design','continue','check'];
const need=(ok,m)=>{if(!ok)throw Error(m)};
const questions={
 goal:'用途、工作场景、必须实现和明确排除的功能？',
 supply:'输入电压范围、输出电压、电源接口、供电方式？',
 current:'各路持续和峰值电流、峰值持续时间、启动浪涌？',
 core:'主芯片型号、封装、指定器件和可替代范围？',
 signals:'通信接口、逻辑电平、速率、阻抗及外接负载？',
 size:'板框尺寸、限高、孔位、固定件、接插件朝向？',
 process:'层数、铜厚、最小线宽线距、过孔和板厂工艺？',
 protection:'温升、散热、反接、过流、静电和隔离要求？',
 test:'调试口、烧录、测试点和验收标准？',
 cost:'预算、批量、贴装方式和采购限制？'
};
export const interviewTool={name:'eda_requirements',description:'开画前详询。无参取问题，向用户集中提问，缺项追问。仅记录用户实际答复，未决定项明确写待确认。新工程使用同一 requestKey，已绑定用 workspaceId。',inputSchema:{type:'object',properties:{workspaceId:{type:'string'},requestKey:{type:'string'},answers:{type:'object',properties:Object.fromEntries(Object.keys(questions).map(k=>[k,{type:'string'}])),additionalProperties:false},confirmed:{type:'boolean'}},additionalProperties:false}};
export function interview870(){
 const data=new Map();
 function form(a={}){
  const id=a.workspaceId||a.requestKey;
  if(!id||!a.answers)return {enabled:preferences().interview,questions,next:'请让用户确认需求后提交 answers 和 confirmed'};
  need(typeof id==='string'&&/^[A-Za-z0-9_-]{12,100}$/.test(id),'缺少目标工程或请求标识');
  const answers={...data.get(id)?.answers};
  for(const k of Object.keys(questions))if(typeof a.answers[k]==='string')answers[k]=a.answers[k].trim().slice(0,800);
  const missing=Object.keys(questions).filter(k=>!answers[k]||/^(待确认|未知|不清楚|未定)$/.test(answers[k]));
  const ok=!missing.length&&a.confirmed===true;
  data.set(id,{answers,ok});return {ok,missing,questions:Object.fromEntries(missing.map(k=>[k,questions[k]])),next:ok?'仅用于本工程':'补齐答复并确认'};
 }
 const gate=(key,row)=>{
  if(!preferences().interview)return;
  const record=data.get(key)||row?.interview870;
  need(key&&record?.ok,'开画前详询开启，请调用 eda_requirements 并向用户核对，再带原标识继续。'+JSON.stringify(questions));
  return record;
 };
 return {form,gate,consume:key=>data.delete(key)};
}
export function skill870(pcb){
 const base=readChapter('continue-drawing').split('\n').filter(x=>x.trim()&&!x.startsWith('#')&&!x.includes('已注入')&&!x.includes('握手')).join('\n');
 const parts=readChapter('coordinate-rules').split(/\n(?=## )/);
 const names=['元件保护','验收',...(pcb?['PCB 增量工作']:['原理图接线与标签'])];
 const selected=parts.filter(x=>names.includes(x.split('\n')[0].slice(3)));
 need(selected.length===names.length,'续画技能缺失');
 return {mode:'continue',chapters:['continue-drawing',...names],guide:[base,'补放新件优先查询 eda_inventory 的在库编号并 verify。保留原有器件，禁止自动出库。',...selected].join('\n'),next:'按断点继续，只补现有图页可确定的缺口。禁止创建工程、图页或改动原有器件。明确换件走桌宠单件更改。'};
}
export function profile870(row){
 const p=row?.pet870;
 return {mode:modes.includes(p?.mode)?p.mode:'design',platform:p?.platform||identify(row?.platform)||'other',rev:p?.rev||0};
}
export function protected870(action,a={}){
 if(['begin','newSheet','project','reserve','remove','edit_apply','undo_move','align_apply','outline','importChanges','unframe','trim','apply','silkSpread','teardrop','planeFanout'].includes(action))throw Error('续画只补原工程已有页面，禁止新建、全量同步和改动原件');
 if(action==='rework')a.preserveExisting=true;
}
export function enforce870(name,a,fence,client){
 const row=scope()?.row;
 if(!row)return;
 const p=profile870(row),action=name==='eda_design'?a.action:'';
 if(fence?.rev!=null&&p.rev!==fence.rev)throw Error('此工程连接或模式已变更，旧按钮任务已停止');
 if(!fence&&row.pet870?.platform&&identify(client)!==p.platform&&name!=='eda_connection')throw Error('此工程已绑定另一平台，请从对应桌宠重新连接');
 const read=name==='eda_inventory'&&['status','search','verify','bom'].includes(a.action)||['eda_connect','eda_connection','eda_scene','eda_canvas','eda_api_list','eda_handbook','eda_find_parts'].includes(name)||['status','usage','journey','brief','impact','boardReport','pinReview','sheet_check','diagnose','drc','netcheck','edit_scan','routing','connectivity','quality','pcbAudit','tracecheck'].includes(action);
 if((p.mode==='check'||pending870(row.project))&&!read)throw Error('工程处于只读检查或换型未核实状态，写入已停止');
 if(p.mode==='continue'){
  if(action)protected870(action,a.details??={});
  if(name==='eda_call'&&!/^eda\.[A-Za-z0-9_]+\.(get|is|list|check|search)/.test(a.path)&&a.path!=='eda.dmt_EditorControl.openDocument')throw Error('续画禁止直接写入');
  if(name==='eda_project_create')throw Error('续画禁止新建工程');
  if(action==='rework'&&checkpoints74().length)throw Error('已有断点，请先 continue');
 }
}
