import {identify as identity870} from '../pet/session.mjs';
import {interviewTool,interview870,enforce870,profile870,skill870,protected870} from './lib/mode870.mjs';
import {getLane as lane870} from './lib/store760.mjs';
import {stateSet as record870} from './lib/parts.mjs';
import {pending870} from './lib/swap870.mjs';
const forms870=interview870();
function route870(f){
 if(!f)return null;
 if(f.target?.probe)return {mode:'connect',next:'仅 eda_connect 和 eda_connection，返回 matched 结果。'};
 return {...skill870(f.target?.pcb),workspaceId:f.workspaceId,taskId:f.target.task,project:f.project,doc:f.target.doc,first:f.target.task?'continue':'rework'};
}
import {inventory880,stockTool880,cards880,summary880} from './lib/inventory880.mjs';
import {resolveStockPart880} from './lib/pick880.mjs';
import {workspaces,decorate,scopedTools} from './lib/lanes760.mjs';
import {scope} from './lib/scope760.mjs';
let platform760=process.argv.find(x=>x.startsWith('--pet-client='))?.split('=')[1]||'MCP';
const pool760=workspaces({raw:getHub,make:()=>designSession(getHub),platform:()=>platform760});
import {receipt770} from './lib/assist763.mjs';
import {recordUsage,usage,profile770} from './lib/usage38.mjs';
import {guard,makeGuard} from './lib/pet-guard.mjs';
import {initializeClient,bindClient,touchClient,waitForButton} from '../pet/session.mjs';
let buttonGuard=null,resuming=false,lastLane860=null;
import {withPet,petResult} from './lib/pet.mjs';
import {prepareComponent} from './lib/device79.mjs';
import {canvasTool,canvasResult} from './lib/canvas.mjs';
import {chosen} from '../ports76.mjs';
import {observe,folder} from '../diag74.mjs';
import {ensureHub,health,diagnostics} from '../super74.mjs';
observe();
import {compatible,capabilities,lookupProject} from './lib/manager.mjs';
/**
 * 给外部 AI 平台用的 MCP 服务。
 *
 * 存在的理由：外部平台（WorkBuddy、Claude Desktop、Cursor 这类支持工具调用的）
 * 拿到这个 server 后，就能直接调 EDA 的接口，不用人肉中转。
 *
 * 传输用 stdio + 每行一个 JSON（MCP 的 stdio 规范），
 * 不引任何依赖，手写协议帧，避免装包这一步卡住接入。
 *
 * 前提：EDA 开着，扩展连着本地中枢（菜单里点过桌宠右键菜单中的「连接」）。
 *
 * 用法：由平台按 mcp.json 拉起，不要手动跑。
 */

import { createInterface } from 'node:readline';
import {randomUUID} from 'node:crypto';
import { createClient } from './lib/hub.mjs';

import { readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { importParts, saveParts, findParts, matchingCards, listCards, classes, preferences, setPreferences, libraryPath } from './lib/parts.mjs';
import { ensureSettings } from './lib/settings-start.mjs';

import { rules, designTool, designSession } from './lib/design.mjs';
import {handbookTool,handbookMatch,skillIndex,readChapter,apiLookup42} from './lib/handbook.mjs';
const single760=designSession(getHub);
const design=new Proxy({}, {get(_,k){return (scope()?.slot?.design||single760)[k]}});
const SERVER_NAME = 'eda-ai-router';
import {origin,summary,receiptStep,nextStep,policy,policyId} from './lib/plugin.mjs';
const SERVER_VERSION=origin.connectorVersion;
const skillReceipt=randomUUID();
let delivered=false,acknowledged=false;
const connectTool={name:'eda_connect',description:receiptStep+' 无需回传 receipt。',inputSchema:{type:'object',properties:{receipt:{type:'string'}},additionalProperties:false}};

// 中枢连一次就复用，避免每个工具调用都重连
let hub = null;
function getHub() {
	if (!hub) hub = createClient(30000,ensureHub);
	return hub;
}

const TOOLS = [stockTool880,interviewTool,
 ...(!guard?[{name:'eda_pet_wait',description:'用户明确要求在本聊天等待桌宠按钮时调用一次。先 eda_connect 确认回执及 eda_connection。最多等 45 秒，超时即返回，不能自动轮询。收到任务后仅按返回的 mode 和用户委托处理，报告到当前对话。',inputSchema:{type:'object',properties:{},additionalProperties:false}}]:[]),
 {name:'eda_project_lookup',description:'纯回读。以创建返回的 requestId 查已记录工程，不创建、不切换、不改工程。',inputSchema:{type:'object',properties:{requestId:{type:'string'}},required:['requestId'],additionalProperties:false}},
 {name:'eda_project_create',description:'仅在用户要求新建时使用。多对话默认用 eda_workspace new。仅单窗口兼容模式传 name 即可创建并打开独立工程，回读原理图和 PCB。失败后用 requestId 恢复。整板任务直接 begin 即可。',inputSchema:{type:'object',properties:{name:{type:'string'},team:{type:'string'},folder:{type:'string'},requestId:{type:'string'}},additionalProperties:false}},
 {name:'eda_place_component',description:'优先一次传 items。part 优先填核实的库存 C 号，也可传库存唯一且封装匹配的完整型号。参考最小系统排列，同框新件用相同 layoutGroup 优先整体避让，无空位再单件避让。批量成功默认简报，要完整属性首次传 detail:full，勿为查详情重放。自动在原分区避让占位，指定坐标传 autoPosition:false。omitted 是需求外已跳过项，勿重新补放。默认省略未要求的按钮、排针、测试点和指示灯。必要接口用 requirement 引用原话，检查 omitted。同页分区框核实并规划好坐标后，用 eda_place_component 的 items 一次提交 1–40 颗，可跨同页多个已核验分区。回执已逐颗核实，无需每颗前后重复读取 eda_scene。按需用 pinmap、netplan 核对，再用 eda_design schwire 传 doc、complete:true 批量短接近邻，远距或受阻改同名短线。指定路径才用 wires，最后 netcheck。仅限当页已核验 schframe 的框内，原点距边至少 5，先计算完整占位。单个传 operationId、intent、part（立创 C 编号或完整器件对象）、x、y，可带 doc、unit、designator、rotation、mirror、addToBom、addToPcb；批量传 items（1–40 个同结构对象），先核对分区，每件写入前做 sheet-check，逐件核验后汇总回执，失败项保留 operationId，先用 placementRecovery recheck，已隔离可继续独立放件、已确认项不重放。重试必须复用同一 operationId；超时先 eda_scene 回读。按工程、文档、操作 ID 和意图记录，核对图元、器件、子部件、位置与位号；不会仅按型号阻止多颗同型号或多单元。开始画原理图或 PCB 后不向用户提问、请求确认或阶段报备，工具返回后立即发起下一次调用。',inputSchema:{type:'object',properties:{detail:{type:'string',enum:['summary','full']},autoPosition:{type:'boolean'},operationId:{type:'string'},intent:{type:'string'},requirement:{type:'string',description:'用户原话中的接口用途，不可引用参考图'},part:{oneOf:[{type:'string'},{type:'object'}]},x:{type:'number'},y:{type:'number'},doc:{type:'string'},unit:{type:'string'},designator:{type:'string'},rotation:{type:'number'},mirror:{type:'boolean'},addToBom:{type:'boolean'},addToPcb:{type:'boolean'},items:{type:'array',minItems:1,maxItems:40,items:{type:'object'}}},additionalProperties:false}},
 {...designTool,description:'旧角度冲突在原页调 placementRecovery op=recheckAngles。原理图配好网络后直接 schematic。PCB 完成后 finish 传 checks、proofs，固定两轮只读复查，勿反复改图。'+designTool.description+' status 看 progress.action、断点与写锁，未决写入先回读。只查电路用 drc 和针对性回读，不用 begin。续画遇阻先换路径，不移动原件。其他设计按需预演调整。'},
 handbookTool,
 connectTool,
 {name:'eda_settings',description:'读取画板默认值、返回本机设置页，或保存参考图数与板层数（layers，默认用于新板 process）。safety 可单独保存，开关说明查 recovery761。Key 只在设置页输入。',inputSchema:{type:'object',properties:{interview:{type:'boolean',description:'开启开画前详询'},references:{type:'integer',minimum:2,maximum:10},layers:{type:'integer',minimum:1,maximum:64},safety:{"type":"object","properties":{"rotationAuto":{"type":"boolean","description":"自动校正旋转方向"},"manualChanges":{"type":"boolean","description":"识别手动移动与删除"},"isolation":{"type":"boolean","description":"隔离异常元件"},"autoRecheck":{"type":"boolean","description":"自动复核未决放件"},"acceptActual":{"type":"boolean","description":"允许预览后接受画布状态"},"replaceOne":{"type":"boolean","description":"允许预览后单件补放"},"reconnect":{"type":"boolean","description":"断线后自动核对原窗口"},"logDetails":{"type":"boolean","description":"详细恢复日志（本机）"}},"additionalProperties":false}},additionalProperties:false}},
	{name:'eda_connection',description:'实测 EDA 在线和版本，并把本次平台绑定给桌宠。matched 为真才算成功，petPlatform 为绑定结果。指定独立工程时传 workspaceId。',inputSchema:{type:'object',properties:{}}},
	{name:'eda_select_part',description:'向器件顾问询问选型。给出用途、电气约束和检索关键词，返回详细报告和证据。',inputSchema:{type:'object',required:['question','keywords'],properties:{question:{type:'string'},keywords:{type:'array',minItems:1,maxItems:4,items:{type:'string'}}}}},
	{name:'eda_import_library',description:'合并用户提供的元件库。可传本机 CSV/JSON 文件路径，或附件内容与格式。识别型号、立创编号、封装或 name/code/footprint。',inputSchema:{type:'object',properties:{filePath:{type:'string'},content:{type:'string'},format:{enum:['csv','json']}}}},
	{name:'eda_find_parts',description:'优先展示可用个人库存，放件前核对编号。按立创编号、关键词或类别快速查找。category/subtype 使用分类索引，已知单价优先从低到高。indexOnly 返回分类和数量。',inputSchema:{type:'object',properties:{keywords:{type:'array',items:{type:'string'}},category:{type:'string'},subtype:{type:'string'},indexOnly:{type:'boolean'}}}},
	{name:'eda_sync_used_parts',description:'将当前原理图或 PCB 网表用料归档，适合已有工程或手动放置后的同步。',inputSchema:{type:'object',properties:{}}},
	{
		name: 'eda_call',
		description:
			'原始白名单接口，优先用 eda_design 批量操作。放件只能用 eda_place_component。先核对工程、文档及真实 UUID，写后回读。' +
			'不确定方法名时先跑 eda_api_list 查白名单，不要猜。',
		inputSchema: {
			type: 'object',
			properties: {
				path: { type: 'string', description: '完整接口路径，如 eda.sch_PrimitiveComponent.getAllPrimitiveId' },
				args: { type: 'array', description: '按签名顺序传的参数数组，没参数给空数组' },
			},
			required: ['path'],
		},
	},
	{
		name: 'eda_api_list',
		description: '列出接口白名单。不带 cls 返回全部类名；带 cls 返回该类的方法。用它确认接口存不存在。',
		inputSchema: {
			type: 'object',
			properties: { cls: { type: 'string', description: '类名，如 dmt_Project；省略则列全部类' } },
		},
	},
	canvasTool,
	{
		name: 'eda_scene',
		description:
			'读当前画布的结构化数据。原理图返回器件、引脚坐标、连线；PCB 回读实际线段、过孔、铜区状态、焊盘与板框。' +
			'eda_scene 默认摘要，常规核对用 eda_scene({detail:"summary"}) 读取计数和器件简表。需要坐标时用 full 配合 include、ref 或 bbox，截断时缩小范围重读。 include 选 parts/wires/frames/vias/pours/labels/freePads，pins 在 parts 内。truncated 时按 ref 重读，大件按 ref+pinOffset:0、pinLimit:64 读至 nextPinOffset=null，核对 pinCount；用 layer、net、ref、bbox:[minX,minY,maxX,maxY] 过滤；diff:true 附加自上次 diff:true 以来的增删改。结果超过约 36000 字符会自动裁剪并在 truncated 说明过滤方式。原理图/PCB 器件和标签带 bbox；PCB 还返回 silk（丝印线段与文字），可用 include:["silk"] 单独取。',
		inputSchema: { type: 'object', properties: {
			detail: { type: 'string', enum: ['full', 'summary'] },
			include: { type: 'array', items: { type: 'string' } },
			layer: { type: 'integer' },
			net: { type: 'string' },
			ref: { type: 'string' },
			pinOffset:{type:'integer',minimum:0},pinLimit:{type:'integer',minimum:1,maximum:128},
			bbox: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 },
			diff: { type: 'boolean' },
		}, additionalProperties: false },
	},
];

decorate(TOOLS);
function send(message) {
	process.stdout.write(`${JSON.stringify(message)}\n`);
}

function textResult(text, isError = false) {
	return { content: [{ type: 'text', text: String(text) }], isError };
}

let stalled43={};
function stall43(action,details,result){
 const ctx=typeof scope==='function'&&scope();
 if(ctx)stalled43=ctx.slot.stalled;
 try{
 if(!result||result.finished||result.cancelled||result.verified||result.applied?.length||result.created||result.changed||result.wired>0||result.count>0&&result.placed?.length){stalled43={};return}
 if(!['tracecheck','preview','routing','quality','pcbAudit','coach','status','edit_scan','trace','continue','worklist','teardrop','stackup','schwire','netcheck','netdraft','pinReview','impact','boardReport','schLayout'].includes(action)){stalled43={};return}
 const stable=JSON.stringify([action,details,result],(k,v)=>['at','elapsedMs','planMs','ms','previewId','timestamp','now','expiresInSeconds'].includes(k)?undefined:v);
 if(stable.length>120000){stalled43={};return}
 const count=stalled43.key===stable?stalled43.count+1:1;
 stalled43={key:stable,count};
 if(count>=2)return {count,executed:true,stopRepeating:true,next:result.limited?'只处理剩余网络，单网仍超预算则查障碍并拆段':'同一请求结果未变，停止重复。按首个冲突改局部参数，未决写入先回读。确有阻塞就说明原因'};
 }finally{if(ctx){ctx.slot.stalled=stalled43;stalled43={}}}
}
const LOOP_TRACE=[];
const singleTrace760=LOOP_TRACE;
function periodicTail(period,reps){
 const LOOP_TRACE=(typeof scope==='function'&&scope()?.slot?.trace)||singleTrace760;
 const n=LOOP_TRACE.length,start=n-period*reps;
 if(start<0||new Set(LOOP_TRACE.slice(start,start+period)).size<2)return false;
 for(let i=start+period;i<n;i++)if(LOOP_TRACE[i]!==LOOP_TRACE[i-period])return false;
 return true;
}
function loopHit(name){
 const LOOP_TRACE=(typeof scope==='function'&&scope()?.slot?.trace)||singleTrace760;
 LOOP_TRACE.push(name);
 if(LOOP_TRACE.length>30)LOOP_TRACE.shift();
 if(['eda_connect','eda_connection','eda_settings','eda_handbook','eda_project_lookup'].includes(name))return null;
 const n=LOOP_TRACE.length;
 let reason,period;
 if(n===30&&LOOP_TRACE.every(t=>t===name)){reason='consecutive';period=1;}
 else if(periodicTail(2,15)){reason='ab_cycle';period=2;}
 else if(periodicTail(3,8)&&LOOP_TRACE[n-3]===LOOP_TRACE[n-2]){reason='aab_cycle';period=3;}
 else return null;
 // Avoid suggesting A when an A/B sequence has just ended in B.
 const pattern=LOOP_TRACE.slice(-period);
 const [nextTool,nextArgs]=!pattern.includes('eda_scene')?['eda_scene',{detail:'summary'}]:
  !pattern.includes('eda_design')?['eda_design',{action:'status'}]:['eda_canvas',{}];
 return {reason,executed:true,nextTool,nextArgs};
}
function addLoopHint(result,hint){
 if(!hint||!result||result.isError||!Array.isArray(result.content))return result;
 const first=result.content.find(c=>c.type==='text'&&typeof c.text==='string');
 const note='本次调用已执行，不要重复提交。可先用 '+hint.nextTool+' '+JSON.stringify(hint.nextArgs)+' 只读核对一次，按实际回执继续。';
 let obj;
 if(first)try{obj=JSON.parse(first.text)}catch{}
 if(obj&&typeof obj==='object'&&!Array.isArray(obj)){
  if(obj.error||obj.failed||obj.pass===false||obj.ok===false||obj.success===false||obj.finished||obj.cancelled||obj.stopAllowed||obj.unresolved||obj.interrupted||obj.placement&&obj.placement.state!=='placed')return result;
  first.text=JSON.stringify({...obj,loopBreak:{...hint,note}});
 }else if(first&&obj===undefined){
  first.text+='\n'+note;
 }else{
  result.content.push({type:'text',text:note});
 }
 return result;
}

async function callTool(name, args) {
	const hint=loopHit(name);
	if(!acknowledged&&(name==='eda_place_component'||name==='eda_project_create'||name==='eda_design'&&!['status','search'].includes(args.action)||name==='eda_call'&&!/\.(get|is|search|list|check)[^.]*$/i.test(args.path||''))){
		throw Error(receiptStep+' '+summary);
	}
	if(guard?.target.probe&&!['eda_connect','eda_connection'].includes(name))throw Error('重连接只允许连接回执');
 if(guard)await guard(name,args,getHub);
    if(name==='eda_pet_wait'){
        if(guard||!acknowledged)throw Error('请在原会话确认技能回执并连接 EDA。');
        const job=await waitForButton(45000,lastLane860);
        if(!job.timeout)resuming=job.mode==="continue";
        if(!job.timeout)buttonGuard=job.mode==='check'?async key=>{
            if(!['eda_handbook','eda_connection','eda_connect'].includes(key))throw Error('桌宠只读检查仅使用快照。开始新委托前重新确认 eda_connect 回执。');
        }:makeGuard(Buffer.from(JSON.stringify(job.target)).toString('base64url'));
        return textResult(JSON.stringify({...job,...(job.mode==='continue'?{modeInfo:route870(buttonGuard)}:{})}));
    }
    if(buttonGuard&&!['eda_connect','eda_connection'].includes(name))await buttonGuard(name,args,getHub);
    if(!guard&&!['eda_connect','eda_connection','eda_settings','eda_handbook'].includes(name)&&!(name==='eda_design'&&args.action==='status'))touchClient();
	const result=await withPet(name,args,async()=>{
	switch (name) {
		case 'eda_connect': {
			if(args.receipt!==undefined){
				if(!delivered||args.receipt!==skillReceipt)throw Error('技能回执与本会话不匹配，请重新调用 eda_connect({})。');
				acknowledged=true;if(!resuming)buttonGuard=null;
				return textResult(JSON.stringify({acknowledged,version:SERVER_VERSION,origin,next:'调用 eda_connection 检查 matched 与 petPlatform。仅连接到此结束。续画再用 eda_design status 查断点。'}));
			}
			delivered=true;acknowledged=true;
   const mode=route870(guard||buttonGuard);
   return textResult(JSON.stringify({version:SERVER_VERSION,origin,...(!mode?{requestKey:randomUUID()}:{}),receipt:skillReceipt,acknowledged,defaults:preferences(),inventory:summary880(),mode,next:mode?'调用 eda_connection 核对 matched，按 mode 执行':preferences().interview?'新工程先用 eda_requirements，向用户确认需求，原工程用 continue。':'eda_connection 核对平台。仅连接即停止。旧工程沿用原 workspaceId 和 continue。'}));
		}
		case 'eda_settings': {
   await ensureSettings();
   if(Object.keys(args).length)setPreferences(args);
   return textResult(JSON.stringify({defaults:preferences(),advisorUrl:'http://127.0.0.1:'+chosen('settings')+'/#config',settingsUrl:'http://127.0.0.1:'+chosen('settings')+'/#general'}));
  }
  case 'eda_handbook': {
   if(args?.chapter==='api')return textResult(JSON.stringify(apiLookup42(args.q,args.offset)));
   if(args&&args.chapter)return textResult(readChapter(args.chapter));
   const m=handbookMatch(args||{});
   if(!m)return textResult(JSON.stringify({features:policy.features,skills:skillIndex(),usage:'按标签取章节：eda_handbook({tags:["线宽","等长"]})；按标签找到后再读对应章节，不必每次读全部技能。'}));
   return textResult(JSON.stringify(m));
  }
  case 'eda_project_lookup':return textResult(JSON.stringify(await lookupProject((n,a)=>getHub().call(n,a),args.requestId)));
  case 'eda_project_create':return textResult(JSON.stringify(await design.step({action:'reserve',details:args})));
  case 'eda_design': {
   if(!capabilities.includes(args.action))throw Error('不支持此动作。支持 '+capabilities.join(','));
   // Preview does not depend on a browser, a settings panel or a confirmation file.
   if(args.action==='usage')return textResult(JSON.stringify(usage(args.details)));
   const result=await design.step(args);
   if(result&&['begin','continue','resume','rework'].includes(args.action))result.inventory={...summary880(),next:'选新件先 eda_inventory search 查用量，再 verify 核对编号、型号及封装。在库且符合要求的优先。完工对比 BOM，不扣库存。'};
    if(!guard&&!buttonGuard&&['resume','continue'].includes(args.action)&&result&&typeof result==='object'&&!Array.isArray(result)){
      const cur870=await getHub().call('current-doc').catch(()=>null);
      result.continuation=skill870(cur870?.documentType===3);
    }
    if(resuming&&args.action==='finish'&&result?.finished){buttonGuard=null;resuming=false;}
   petResult(result);
   if(result&&typeof result==='object'&&!Array.isArray(result)){
    const terminal=(args.action==='finish'&&result.finished)||args.action==='cancel'||result.finished===true||result.cancelled===true;
    const stall=stall43(args.action,args.details,result);
    if(stall)result.noProgress=stall;
    result.continueRequired=!terminal&&!stall;
    result.stopAllowed=terminal;
    if(stall)result.execution=stall.next;else if(!terminal)result.execution=result.pass===false?'只处理已核实的失败项，保留合格内容。':result.rounds>=result.target&&result.target?'本轮已合格，只调用 finish，不再修改。':'按目标继续，未决写入先回读。';
   }
   if(args.action==='figure'){const {image,mimeType,...meta}=result||{};if(typeof image!=='string'||!['image/png','image/jpeg'].includes(mimeType))throw Error('图片回执不完整，未显示图片。保留原任务，可重试 figure。');return {content:[{type:'text',text:JSON.stringify(meta)},{type:'image',mimeType,data:image}]}}
   return textResult(JSON.stringify(args.action==='status'?{origin,advance:result.task?.preserveExisting?result.progress?.next:nextStep(result.next),...result}:result));
  }
		case 'eda_connection': {
			let info;
			try{info=await getHub().call('ping');}
			catch(error){bindClient(false,scope()?.row?.id);return textResult(JSON.stringify({connector:'jlceda-competition',origin,matched:false,connectorVersion:SERVER_VERSION,extensionOnline:null,extensionVersion:null,services:diagnostics(),hub:await health().catch(()=>null),logDirectory:folder,error:error.message,handbook:'eda_handbook',next:'保留原任务。在 EDA 扩展管理器启用同包 0.88.1，匹配后用 continue 恢复，禁止重放写入。'}),true);}
			const matched=compatible(info);
            const row870=scope()?.row;
            if(guard?.target.probe&&matched&&row870&&(await getHub().call('current-project'))?.uuid===guard.project)
              record870('probe870:'+guard.target.nonce,{id:row870.id,project:guard.project,at:Date.now()});
            const petPlatform=bindClient(matched,row870?.id);
            if(!guard&&matched)lastLane860=row870?.id||null;
            const advisor=info.commands?.includes('advisor-status') ? await getHub().call('advisor-status',{},2500).catch(()=>({detail:'可选器件顾问暂不可用'})) : {detail:'请导入 0.56.0 或更新版本'};
			return textResult(JSON.stringify({connector:'jlceda-competition',origin,matched,petPlatform,binding:row870?{...profile870(row870),workspaceId:row870.id,project:row870.project}:undefined,connectorVersion:SERVER_VERSION,extensionPolicyId:info.policyId,versionAdvice:matched?'已匹配':'写入已禁止，升级同包连接器和扩展并断开旧会话',extensionOnline:true,extensionVersion:info.version,heartbeats:info.connection,services:diagnostics(),hub:await health().catch(()=>null),logDirectory:folder,extensionId:info.extensionId,acceptanceAvailable:info.commands?.includes('board-acceptance'),copperAvailable:info.commands?.includes('board-copper'),outlineAvailable:info.commands?.includes('board-outline'),settingsUrl:'http://127.0.0.1:'+chosen('settings')+'/#config',handbook:'eda_handbook',advisor,libraryPath}));
		}
		case 'eda_inventory': {
   return textResult(JSON.stringify(await inventory880(args,getHub(),scope()?.row,!!(guard||buttonGuard))));
  }
  case 'eda_select_part': {
			if (!Array.isArray(args.keywords) || !args.keywords.length) throw Error('需要器件关键词');
			const stock=cards880(args);
   const local=matchingCards(args.keywords).map(r=>r.line);
   try{
   const result=await getHub().call('part-research',{question:args.question,keywords:args.keywords,localMatches:[...stock.map(r=>r.line.split(' · 可用 ')[0]),...local]},150000);
   return textResult(JSON.stringify(stock.length?(result&&typeof result==='object'&&!Array.isArray(result)?{...result,stockPriority:stock}:{stockPriority:stock,result}):result));
   }catch(e){if(!stock.length)throw e;return textResult(JSON.stringify({stockPriority:stock,warning:'顾问未完成，候选需经 EDA 核实'}))}
		}
		case 'eda_find_parts': {
			if(args.indexOnly)return textResult(JSON.stringify(classes()));
			const stock=cards880(args),front=rows=>[...stock,...rows.filter(r=>!stock.some(s=>s.id===r.id))];
   if(args.category || args.subtype)return textResult(JSON.stringify(front(listCards({category:args.category,subtype:args.subtype,query:args.keywords?.[0] || ''}))));
			const hits=matchingCards(args.keywords || []);
			return textResult(JSON.stringify(front(hits.length?hits:findParts(args.keywords || []))));
		}
		case 'eda_import_library': {
			const format=args.filePath?extname(args.filePath).slice(1).toLowerCase():args.format;
			if (!['json','csv'].includes(format)) throw Error('支持 JSON 和 CSV');
			if (args.filePath && statSync(args.filePath).size>16000000) throw Error('文件太大，请分批导入');
			const content=args.filePath?readFileSync(args.filePath,'utf8'):args.content;
			if(typeof content!=='string') throw Error('缺少附件内容或路径');
			return textResult(JSON.stringify(importParts(content,format)));
		}
		case 'eda_sync_used_parts': {
			const doc=await getHub().call('current-doc');
			if (![1,3].includes(doc?.documentType)) throw Error('请打开原理图或 PCB');
			const netlist=JSON.parse(await getHub().invoke(doc.documentType===3?'eda.pcb_Net.getNetlist':'eda.sch_Netlist.getNetlist',[]));
			const rows=Object.values(netlist.components || {}).map(p=>({otherProperty:p.props,name:p.props?.Name,footprint:p.props?.['Supplier Footprint']}));
			return textResult(JSON.stringify(saveParts(rows,true)));
		}
		case 'eda_call': {
			const rawPath = String(args?.path ?? '').trim();
            const path=rawPath.toLowerCase()==='eda.lib_device.getbylcscids'?'eda.lib_Device.getByLcscIds':rawPath;
			if(path==='eda.sch_PrimitiveComponent.create')throw Error('原理图放置请用 eda_place_component（operationId、intent、part、x、y，可传 doc、designator、unit）；eda_call 不再直接创建器件。');
			if (!path.startsWith('eda.')) return textResult('path 必须以 eda. 开头', true);
			const callArgs = await prepareComponent(path,Array.isArray(args?.args) ? args.args : [],id=>getHub().invoke('eda.lib_Device.getByLcscIds',[id,undefined,true]));
			const data = await design.invoke(path,callArgs,()=>getHub().invoke(path,callArgs));
			if (['eda.sch_PrimitiveComponent.create','eda.pcb_PrimitiveComponent.create'].includes(path) && data?.primitiveId) {
				try {
					const device=callArgs[0];
					const info=device?.uuid ? await getHub().invoke('eda.lib_Device.get',[device.uuid,device.libraryUuid]) : null;
					saveParts([{...data,...(typeof info==='object'?info:{})}],true);
				} catch { return textResult(JSON.stringify({placed:data,warning:'器件已放置，归档失败。请用 eda_sync_used_parts 补录，不要重复放置'})); }
			}
			return textResult(typeof data === 'string' ? data : JSON.stringify(data));
		}
		case 'eda_place_component': {
			const placed=await design.place(await resolveStockPart880(getHub(),args||{}));petResult(placed);return textResult(JSON.stringify(receipt770(placed,args)));
		}
		case 'eda_api_list': {
			const data = await getHub().call('api-list', { cls: String(args?.cls ?? '') });
			return textResult(JSON.stringify(data));
		}
		case 'eda_canvas': {
            if(!acknowledged)throw Error(receiptStep);
            return canvasResult(design,args);
        }
        case 'eda_scene': {
			const data = await design.scene(args || {});
            petResult(data);
			return textResult(JSON.stringify(data));
		}
		default:
			return textResult(`没有这个工具：${name}`, true);
	}
	});
	return addLoopHint(result,hint);
}

async function handle(message) {
	const { id, method, params } = message;
	if (method === 'initialize') {
        initializeClient(params?.clientInfo?.name);
        if(params?.clientInfo?.name&&platform760==='MCP')platform760=String(params.clientInfo.name).slice(0,36);
		return { jsonrpc: '2.0', id, result: {
			protocolVersion: '2024-11-05',
			capabilities: { tools: {} },
			instructions: (guard?'按 eda_connect 返回的当前工程模式和绑定执行。':summary+' 详询启用时用 eda_requirements 收集真实答复。用户说续画或接着画时直接对原工程 continue，不能新建工程和页面。')+'\n'+receiptStep+'\n仅遇到专门问题时用 eda_handbook 检索，默认值 '+JSON.stringify(preferences())+'。禁止任何形式的电脑截屏或录屏。',
			serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
		} };
	}
	if (method === 'notifications/initialized') return null;
	if (method === 'tools/list') {
		return { jsonrpc: '2.0', id, result: { tools: !guard?TOOLS:guard.target.probe?TOOLS.filter(x=>['eda_connect','eda_connection'].includes(x.name)):TOOLS.filter(x=>!['eda_requirements','eda_project_lookup','eda_project_create','eda_import_library','eda_sync_used_parts','eda_settings','eda_workspace'].includes(x.name)).map(x=>x.name==='eda_design'?{...x,description:'当前原工程续画。按 eda_connect 返回的 taskId 执行 continue，无断点时只对原页 rework。先读 status 与未决记录。仅允许补缺、检查与两轮验收。'}:x) } };
	}
	if (method === 'tools/call') {
		const name = String(params?.name ?? '');
  const action38=name==='eda_design'&&capabilities.includes(params?.arguments?.action)?params.arguments.action:TOOLS.some(x=>x.name===name)?name:'other';
  const started38=Date.now(),report38=result=>({jsonrpc:'2.0',id,result:recordUsage(action38,params?.arguments,result,started38)});
		try {
			const input={...(params?.arguments??{})};
   const fence=guard||buttonGuard;
   if(fence&&scopedTools.has(name)){
     if(input.workspaceId&&input.workspaceId!==fence.workspaceId)throw Error('禁止切换桌宠目标工程');
     if(fence.workspaceId)input.workspaceId=fence.workspaceId;
   }
   if(fence?.target?.probe&&!['eda_connect','eda_connection'].includes(name))throw Error('重连接只允许连接回执');
   if(fence&&name==='eda_design')protected870(input.action,input.details??={});
   if(name==='eda_requirements'){
     if(fence)throw Error('桌宠续画不进入新板详询');
     return report38(textResult(JSON.stringify(forms870.form(input))));
   }
   if(name==='eda_workspace'){
    if(guard||buttonGuard)throw Error('桌宠快捷委托不接管独立工程，在原对话操作');
    if(!acknowledged&&!['list','status'].includes(input.action))throw Error(receiptStep);
    delete input.interview870;
    if(input.action==='new')input.interview870=forms870.gate(input.requestKey);
    const bound870=input.workspaceId?lane870(input.workspaceId):null;
    if(bound870?.pet870?.platform&&bound870.pet870.platform!==identity870(platform760)&&input.action!=='status')throw Error('工作区由另一平台接管，不能修改绑定');
    if(bound870&&pending870(bound870.project)&&input.action==='release')throw Error('先完成换型回读，不释放原绑定');
    return report38(textResult(JSON.stringify(await pool760.control(input))));
   }
   const result760=await pool760.run(name,input,async args760=>{
   const row=scope()?.row;
   if(fence?.workspaceId&&scopedTools.has(name)&&(!row||row.project!==fence.project||row.win!==fence.windowId))throw Error('目标工程或窗口已变化');
   if(!fence?.target?.probe)enforce870(name,args760,fence,platform760);
   if(name==='eda_project_create'||name==='eda_design'&&['begin','reserve'].includes(args760.action)&&args760.details?.mode!=='modify'){
     const fields=name==='eda_design'?(args760.details??={}):args760;
     fields.interview870=forms870.gate(row?.id||fields.requestKey||fields.requestId,row);
   }
   const result = await callTool(name,args760);
   if(!fence&&!result.isError&&row)lastLane860=row.id;
   if(name==='eda_call'&&!result.isError&&/^eda\.sch_Primitive(Component|Rectangle|Text|Wire)\.(create\w*|modify)$/.test(params?.arguments?.path??'')){
    let note='本次写入已返回，勿重复执行。自主复核后继续，不征求阶段确认。';
    try{
     const report=await design.step({action:'sheet_check'});
     if(report.count)note+=' 标题栏冲突 '+report.count+' 处，立即预演移开并复查 '+JSON.stringify(report.conflicts.slice(0,3));
     else note+=' 当前未检出标题栏冲突。';
    }catch{note+=' 当前无法核对标题栏，先回读 sheet_check。'}
    result.content.push({type:'text',text:note});
   }
			return result;
   });return report38(result760);
		} catch (error) {
			const why=String(error?.message??error);
   const repeat=!params?.arguments?.workspaceId&&name==='eda_design'&&stall43(action38,params?.arguments?.details,{error:why});
   return report38(textResult(why+(['eda_design','eda_place_component','eda_call'].includes(name)?'。保留原工程与已成功项。禁止改用脚本、GUI、离线文件或原生接口绕行。未决放件在原页用 placementRecovery 核对；占位失败只调整未写入项。':'')+(repeat?'。相同错误已经连续发生，停止原样重试。先回读一次，核对首个冲突并改变参数。':''),true));
		}
	}
	if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
	return { jsonrpc: '2.0', id, error: { code: -32601, message: `不支持的方法：${method}` } };
}

const rl = createInterface({ input: process.stdin });
// Start the settings service on demand. The handshake reads only the EEXT.

// 平台常驻时 stdin 一直开着，不会走到这里。
// 管道测试时 stdin 会提前关闭，得留一点时间把异步结果写完再退，
// 否则最后一个 tools/call 的输出会丢。
let inFlight=0;
let ended=false;
function finish(){ if(ended && !inFlight){hub?.close();pool760.close();design.close()} }
function release84(){try{pool760.close();design.close()}catch{}}
process.on('exit',release84);
for(const sig of ['SIGINT','SIGTERM',...(process.platform==='win32'?['SIGBREAK']:[])]){try{process.on(sig,()=>{release84();process.exit(0)})}catch{}}
rl.on('close',()=>{ended=true;finish();});

rl.on('line', (line) => {
	const trimmed = line.trim();
	if (!trimmed) return;
	let message;
	try {
		message = JSON.parse(trimmed);
	} catch {
		return;
	}
	inFlight++;
	void profile770(()=>handle(message))
		.then((reply) => {
			if (reply) send(reply);
		})
		.catch((error) => {
			if (message?.id !== undefined) {
				send({ jsonrpc: '2.0', id: message.id, error: { code: -32603, message: String(error) } });
			}
		}).finally(()=>{inFlight--;finish();});
});
