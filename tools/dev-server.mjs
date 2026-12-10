/**
 * 本地中枢服务。
 *
 * 两个角色都连到这里：
 *   - 扩展（EDA 里跑）发 identify role=extension，等待指令
 *   - 命令行工具发 identify role=cli，把代码送进去
 *
 * 中枢只做转发，不碰业务。指令最终由扩展用 Function 构造执行，
 * 所以能操作 eda 的全部接口：建工程、建板、放器件、画线、铺铜、跑 DRC。
 *
 *   node tools/dev-server.mjs
 */

import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const { WebSocketServer } = require('../extension/node_modules/ws');

const PORT = 49631;

const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });
console.log(`[hub] listening on ws://127.0.0.1:${PORT}`);

let extensionSocket = null;
const cliSockets = new Set();
const routes = new Map();

function finish(id, result) {
	const route = routes.get(id);
	if (!route) return;
	clearTimeout(route.timer);
	routes.delete(id);
	if (route.client.readyState === 1) {
		route.client.send(JSON.stringify({ ...result, type: 'command-result', id: route.originalId }));
	}
}

function stamp() {
	return new Date().toTimeString().slice(0, 8);
}

wss.on('connection', (socket, req) => {
	console.log(`[hub] ${stamp()} connection from ${req.socket.remoteAddress}`);

	socket.on('message', (raw) => {
		let message;
		try {
			message = JSON.parse(raw.toString());
		} catch {
			return;
		}

		if (message.type === 'identify') {
			if (message.role === 'extension') {
				if (extensionSocket && extensionSocket !== socket) extensionSocket.close();
				extensionSocket = socket;
				console.log(`[hub] ${stamp()} extension attached`);
				socket.send(JSON.stringify({ type: 'hub-ready', role: 'extension' }));
			} else {
				cliSockets.add(socket);
				console.log(`[hub] ${stamp()} cli attached`);
			}
			return;
		}

		if (message.type === 'command') {
			if (!cliSockets.has(socket)) return;
			console.log(`[hub] ${stamp()} command ${message.name} a0=${message.id}`);
			if (!extensionSocket || extensionSocket.readyState !== 1) {
				socket.send(
					JSON.stringify({
						type: 'command-result',
						id: message.id,
						ok: false,
						ms: 0,
						data: '扩展没有连上，先在 EDA 里点一次「测试本地连接」',
					}),
				);
				return;
			}
			const id = randomUUID();
			const timer = setTimeout(() => finish(id, { ok: false, data: '中枢等待扩展超时，请检查画布后再操作' }), 180000);
			routes.set(id, { client: socket, originalId: message.id, extension: extensionSocket, timer });
			extensionSocket.send(JSON.stringify({ ...message, id }));
			return;
		}

		if (message.type === 'command-result') {
			if (routes.get(message.id)?.extension !== socket) return;
			console.log(`[hub] ${stamp()} result a0=${message.id} ok=${message.ok} ${message.ms}ms`);
			finish(message.id, message);
			return;
		}

		if (message.type === 'pong') {
			return;
		}
	});

	socket.on('close', () => {
		for (const [id, route] of routes) {
			if (route.client === socket || route.extension === socket) finish(id, { ok: false, data: '连接已断开，请检查原任务状态' });
		}
		if (socket === extensionSocket) {
			extensionSocket = null;
			console.log(`[hub] ${stamp()} extension detached`);
		}
		cliSockets.delete(socket);
	});
});
