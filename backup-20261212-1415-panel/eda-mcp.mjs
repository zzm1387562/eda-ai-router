#!/usr/bin/env node
/**
 * 给外部 AI 平台用的 MCP 服务。
 *
 * 存在的理由：外部平台（WorkBuddy、Claude Desktop、Cursor 这类支持工具调用的）
 * 拿到这个 server 后，就能直接调 EDA 的接口，不用人肉中转。
 *
 * 传输用 stdio + 每行一个 JSON（MCP 的 stdio 规范），
 * 不引任何依赖，手写协议帧，避免装包这一步卡住接入。
 *
 * 前提：EDA 开着，扩展连着本地中枢（菜单里点过「测试本地连接」）。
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
import {guidance,handbookTool,readChapter} from './lib/handbook.mjs';
const design=designSession(getHub);
const SERVER_NAME = 'eda-ai-router';
const SERVER_VERSION = '0.64.0';
const skillReceipt=randomUUID();
let delivered=false,acknowledged=false;
const connectTool={name:'eda_connect',description:'接入必调。先空参数取完整工作流程与 receipt，再用 {receipt} 回传以启用本会话写板。无需 EDA 在线即可领取手册；随后用 eda_connection 检查扩展。',inputSchema:{type:'object',properties:{receipt:{type:'string'}},additionalProperties:false}};

// 中枢连一次就复用，避免每个工具调用都重连
let hub = null;
function getHub() {
	if (!hub) hub = createClient(30000);
	return hub;
}

const TOOLS = [
 {...designTool,description:designTool.description+' 开始前读 eda_handbook(workflow)。布局和布线分别查 layout、routing。'},
 handbookTool,
 connectTool,
 {name:'eda_settings',description:'读取画板默认值、返回本机设置页，或保存参考图数与复查轮数。Key 只在设置页输入。',inputSchema:{type:'object',properties:{references:{type:'integer',minimum:2,maximum:10},reviews:{type:'integer',minimum:1,maximum:10}},additionalProperties:false}},
	{name:'eda_connection',description:'首次接入调用，返回扩展状态、设计规则与手册入口。'+guidance,inputSchema:{type:'object',properties:{}}},
	{name:'eda_select_part',description:'向器件顾问询问选型。给出用途、电气约束和检索关键词，返回详细报告和证据。',inputSchema:{type:'object',required:['question','keywords'],properties:{question:{type:'string'},keywords:{type:'array',minItems:1,maxItems:4,items:{type:'string'}}}}},
	{name:'eda_import_library',description:'合并用户提供的元件库。可传本机 CSV/JSON 文件路径，或附件内容与格式。识别型号、立创编号、封装或 name/code/footprint。',inputSchema:{type:'object',properties:{filePath:{type:'string'},content:{type:'string'},format:{enum:['csv','json']}}}},
	{name:'eda_find_parts',description:'按立创编号、关键词或类别快速查找。category/subtype 使用分类索引，已知单价优先从低到高。indexOnly 返回分类和数量。',inputSchema:{type:'object',properties:{keywords:{type:'array',items:{type:'string'}},category:{type:'string'},subtype:{type:'string'},indexOnly:{type:'boolean'}}}},
	{name:'eda_sync_used_parts',description:'将当前原理图或 PCB 网表用料归档，适合已有工程或手动放置后的同步。',inputSchema:{type:'object',properties:{}}},
	{
		name: 'eda_call',
		description:
			'通过本连接器调用 EDA；先读当前工程及文档，按真实 UUID 操作。' +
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
	{
		name: 'eda_scene',
		description:
			'读当前画布的结构化数据。原理图返回器件、引脚坐标、连线；PCB 返回器件坐标与板范围。' +
			'判断布局、找重叠、确认画到哪一步，都先读这个，不要靠猜。',
		inputSchema: { type: 'object', properties: {} },
	},
	{
		name: 'eda_open_workbench',
		description: '主模型的虚拟工作台。open 打开当前布局，status 只读，返回同一草案的封装 ID、当前与拟定坐标/角度、锁定及批准状态。preview 传 moves，仅生成草案。用户点击链接确认后 apply 将草案同步至 PCB 并回读。保持同一 MCP 会话。',
		inputSchema: {type:'object',properties:{action:{type:'string',enum:['open','status','preview','apply']},moves:{type:'array',items:{type:'object',required:['id','x','y','rotation'],properties:{id:{type:'string'},x:{type:'number'},y:{type:'number'},rotation:{type:'number'}},additionalProperties:false}}},additionalProperties:false},
	},
];

function send(message) {
	process.stdout.write(`${JSON.stringify(message)}\n`);
}

function textResult(text, isError = false) {
	return { content: [{ type: 'text', text: String(text) }], isError };
}

async function callTool(name, args) {
	if(!acknowledged&&(name==='eda_design'&&!['status','search'].includes(args.action)||name==='eda_open_workbench'&&['preview','apply'].includes(args.action)||name==='eda_call'&&!/\.(get|is|search|list|check)[^.]*$/i.test(args.path||''))){
		throw Error('请先调用 eda_connect({}) 读取画板技能，再用 eda_connect({receipt: 返回值}) 确认同一会话收到规则。');
	}
	switch (name) {
		case 'eda_connect': {
			if(args.receipt!==undefined){
				if(!delivered||args.receipt!==skillReceipt)throw Error('技能回执与本会话不匹配，请重新调用 eda_connect({})。');
				acknowledged=true;
				return textResult(JSON.stringify({acknowledged,version:SERVER_VERSION,next:'eda_connection，然后 eda_design status'}));
			}
			delivered=true;
			return textResult(JSON.stringify({version:SERVER_VERSION,receipt:skillReceipt,acknowledged,rules,guidance,workflow:readChapter(),chapters:['workflow','layout','routing','diagnostics'],next:'用本次返回的 receipt 再调用 eda_connect。'}));
		}
		case 'eda_settings': {
   if(Object.keys(args).length)setPreferences(args);
   return textResult(JSON.stringify({defaults:preferences(),advisorUrl:'http://127.0.0.1:49632/#config',settingsUrl:'http://127.0.0.1:49632/#general'}));
  }
  case 'eda_handbook': return textResult(readChapter(args.chapter));
  case 'eda_design': {
   if(args.action==='preview')await ensureSettings();
   const result=await design.step(args);
   return textResult(JSON.stringify(args.action==='status'?{...result,guidance,handbook:['workflow','layout','routing','diagnostics']}:result));
  }
		case 'eda_connection': {
			let info;
			try{info=await getHub().call('ping');}
			catch(error){return textResult(JSON.stringify({connector:'jlceda-competition',extensionOnline:null,extensionVersion:null,error:error.message,guidance,handbook:'eda_handbook',next:'在 EDA 扩展菜单测试本地连接，再调用 eda_connection。'}),true);}
			const advisor=info.commands?.includes('advisor-status') ? await getHub().call('advisor-status') : {detail:'请导入 0.56.0 或更新版本'};
			return textResult(JSON.stringify({connector:'jlceda-competition',extensionOnline:true,extensionVersion:info.version,extensionId:info.extensionId,acceptanceAvailable:info.commands?.includes('board-acceptance'),copperAvailable:info.commands?.includes('board-copper'),outlineAvailable:info.commands?.includes('board-outline'),previewAutoOpenAvailable:info.commands?.includes('open-layout-preview'),settingsUrl:'http://127.0.0.1:49632/#config',rules,guidance,handbook:'eda_handbook',advisor,libraryPath}));
		}
		case 'eda_select_part': {
			if (!Array.isArray(args.keywords) || !args.keywords.length) throw Error('需要器件关键词');
			const result=await getHub().call('part-research',{question:args.question,keywords:args.keywords,localMatches:matchingCards(args.keywords).map(r=>r.line)},150000);
			return textResult(JSON.stringify(result));
		}
		case 'eda_find_parts': {
			if(args.indexOnly)return textResult(JSON.stringify(classes()));
			if(args.category || args.subtype)return textResult(JSON.stringify(listCards({category:args.category,subtype:args.subtype,query:args.keywords?.[0] || ''})));
			const hits=matchingCards(args.keywords || []);
			return textResult(JSON.stringify(hits.length?hits:findParts(args.keywords || [])));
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
			const path = String(args?.path ?? '').trim();
			if (!path.startsWith('eda.')) return textResult('path 必须以 eda. 开头', true);
			const callArgs = Array.isArray(args?.args) ? args.args : [];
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
		case 'eda_api_list': {
			const data = await getHub().call('api-list', { cls: String(args?.cls ?? '') });
			return textResult(JSON.stringify(data));
		}
		case 'eda_scene': {
			const data = await design.scene();
			return textResult(JSON.stringify(data));
		}
		case 'eda_open_workbench': {
			const action=args.action??'open';
			if(!['open','status','preview','apply'].includes(action))throw Error('未知工作台操作');
			if(action==='open'||action==='preview')await ensureSettings();
			const data = action==='preview'||action==='apply'
				? await design.step({action,details:{moves:args.moves}})
				: await design.workbench(action==='open');
			return textResult(JSON.stringify(data));
		}
		default:
			return textResult(`没有这个工具：${name}`, true);
	}
}

async function handle(message) {
	const { id, method, params } = message;
	if (method === 'initialize') {
		return { jsonrpc: '2.0', id, result: {
			protocolVersion: '2024-11-05',
			capabilities: { tools: {} },
			instructions: connectTool.description+'\n'+guidance+'\n'+rules+' 用户当前默认值：'+JSON.stringify(preferences())+'。\n'+readChapter('workflow'),
			serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
		} };
	}
	if (method === 'notifications/initialized') return null;
	if (method === 'tools/list') {
		return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
	}
	if (method === 'tools/call') {
		const name = String(params?.name ?? '');
		try {
			const result = await callTool(name, params?.arguments ?? {});
			return { jsonrpc: '2.0', id, result };
		} catch (error) {
			return { jsonrpc: '2.0', id, result: textResult(String(error?.message ?? error), true) };
		}
	}
	if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
	return { jsonrpc: '2.0', id, error: { code: -32601, message: `不支持的方法：${method}` } };
}

const rl = createInterface({ input: process.stdin });
void ensureSettings().catch(error=>console.error(error.message));

// 平台常驻时 stdin 一直开着，不会走到这里。
// 管道测试时 stdin 会提前关闭，得留一点时间把异步结果写完再退，
// 否则最后一个 tools/call 的输出会丢。
let inFlight=0;
let ended=false;
function finish(){ if(ended && !inFlight) hub?.close(); }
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
	void handle(message)
		.then((reply) => {
			if (reply) send(reply);
		})
		.catch((error) => {
			if (message?.id !== undefined) {
				send({ jsonrpc: '2.0', id: message.id, error: { code: -32603, message: String(error) } });
			}
		}).finally(()=>{inFlight--;finish();});
});
