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
import { createClient } from './lib/hub.mjs';

const SERVER_NAME = 'eda-ai-router';
const SERVER_VERSION = '1.0.0';

// 中枢连一次就复用，避免每个工具调用都重连
let hub = null;
function getHub() {
	if (!hub) hub = createClient(30000);
	return hub;
}

const TOOLS = [
	{
		name: 'eda_call',
		description:
			'调用嘉立创 EDA 的一个接口。path 必须以 eda. 开头，例如 eda.dmt_Project.createProject。' +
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
		description: '打开虚拟工作台窗口，让人在里边看布局、拖器件。',
		inputSchema: { type: 'object', properties: {} },
	},
];

function send(message) {
	process.stdout.write(`${JSON.stringify(message)}\n`);
}

function textResult(text, isError = false) {
	return { content: [{ type: 'text', text: String(text) }], isError };
}

async function callTool(name, args) {
	switch (name) {
		case 'eda_call': {
			const path = String(args?.path ?? '').trim();
			if (!path.startsWith('eda.')) return textResult('path 必须以 eda. 开头', true);
			const callArgs = Array.isArray(args?.args) ? args.args : [];
			const data = await getHub().invoke(path, callArgs);
			return textResult(typeof data === 'string' ? data : JSON.stringify(data));
		}
		case 'eda_api_list': {
			const data = await getHub().call('api-list', { cls: String(args?.cls ?? '') });
			return textResult(JSON.stringify(data));
		}
		case 'eda_scene': {
			const data = await getHub().call('scene');
			return textResult(JSON.stringify(data));
		}
		case 'eda_open_workbench': {
			const data = await getHub().call('open-workbench');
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

// 平台常驻时 stdin 一直开着，不会走到这里。
// 管道测试时 stdin 会提前关闭，得留一点时间把异步结果写完再退，
// 否则最后一个 tools/call 的输出会丢。
rl.on('close', () => {
	setTimeout(() => {
		if (hub) hub.close();
		process.exit(0);
	}, 1200);
});

rl.on('line', (line) => {
	const trimmed = line.trim();
	if (!trimmed) return;
	let message;
	try {
		message = JSON.parse(trimmed);
	} catch {
		return;
	}
	void handle(message)
		.then((reply) => {
			if (reply) send(reply);
		})
		.catch((error) => {
			if (message?.id !== undefined) {
				send({ jsonrpc: '2.0', id: message.id, error: { code: -32603, message: String(error) } });
			}
		});
});
